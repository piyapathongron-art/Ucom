import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { UserFacingError } from "@/lib/errors";
import {
  cashMeta,
  cashWrite,
  getReceivingDevice,
  getReceivingDeviceToken,
  receiptDevice,
} from "@/lib/cash/client";
import type { Action, ActionValues, Direction, OpenValues } from "./consignTypes";

export async function runOpenConsignment(
  supabase: SupabaseClient<Database>,
  direction: Direction,
  values: OpenValues,
) {
  if (direction === "out") {
    const stock = await supabase
      .from("v_pos_stock")
      .select("id, acquisition, cost")
      .eq("kind", "device")
      .eq("code", values.imei)
      .eq("status", "in_stock")
      .single();
    if (
      stock.error ||
      !stock.data?.id ||
      stock.data.acquisition !== "purchased" ||
      stock.data.cost === null
    ) {
      throw new UserFacingError("ไม่พบเครื่องซื้อขาดที่มีต้นทุนและอยู่ในคลังสำหรับ IMEI นี้");
    }
    const result = await supabase.rpc("rpc_consignment_open_out", {
      p_device_id: stock.data.id,
      p_counterparty: values.counterparty,
      p_listed_price: values.listedPrice,
    });
    if (result.error) throw result.error;
    return;
  }

  const result = await supabase.rpc("rpc_consignment_open_in", {
    p_imei: values.imei,
    p_model_name: values.modelName,
    p_counterparty: values.counterparty,
    p_listed_price: values.listedPrice,
  });
  if (result.error) throw result.error;
}

export async function runConsignmentAction(
  supabase: SupabaseClient<Database>,
  caseId: string,
  action: Action,
  values: ActionValues,
) {
  const { salePrice, partnerShare, paymentMethod } = values;
  const account = values.receivingAccount || null;
  const cash = action === "return" || action === "report" ? null : await cashMeta();
  const device = cash && action !== "pay" ? receiptDevice(cash) : getReceivingDevice();

  const result =
    action === "return"
      ? await supabase.rpc("rpc_consignment_return", { p_id: caseId })
      : action === "report"
        ? await supabase.rpc("rpc_consignment_report_out", {
            p_id: caseId,
            p_sale_price: salePrice,
            p_partner_share: partnerShare,
          })
        : action === "settle"
          ? await cashWrite(
              `consign_settle:${caseId}`,
              "consign_settle",
              {
                id: caseId,
                method: paymentMethod,
                account,
                device,
                deviceToken: getReceivingDeviceToken(),
              },
              () =>
                supabase.rpc("rpc_consignment_settle_out", {
                  p_id: caseId,
                  p_payment_method: paymentMethod,
                  p_receiving_account: account,
                }),
              values.operationId,
            )
          : action === "sell"
            ? await cashWrite(
                `consign_sell:${caseId}`,
                "consign_sell",
                {
                  id: caseId,
                  amount: values.amountText,
                  share: values.shareText,
                  method: paymentMethod,
                  account,
                  device,
                  deviceToken: getReceivingDeviceToken(),
                },
                () =>
                  supabase.rpc("rpc_consignment_sell_in", {
                    p_id: caseId,
                    p_sale_price: salePrice,
                    p_partner_share: partnerShare,
                    p_payment_method: paymentMethod,
                    p_receiving_account: account,
                  }),
                values.operationId,
              )
            : await cashWrite(
                `consign_pay:${caseId}`,
                "consign_pay",
                { id: caseId, fund: values.fund },
                () =>
                  supabase.rpc("rpc_consignment_pay_in", {
                    p_id: caseId,
                    p_payment_method: paymentMethod,
                  }),
                values.operationId,
              );

  if (result.error) throw result.error;
}
