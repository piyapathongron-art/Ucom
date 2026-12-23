"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { PageFrame, PageSection } from "@/app/_components/PageFrame";
import { Button, formatBaht } from "@/app/_components/ui";
import { useSession } from "@/lib/auth/SessionProvider";
import { withReceivingMeta } from "@/lib/cash/client";
import { prepareReceipt, sendReceipt } from "@/lib/cash/receipt";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { pageRange } from "@/lib/supabase/pagination";
import type { Tables } from "@/lib/types/database";
import { TopupHistorySection } from "./TopupHistorySection";
import { TopupSaleForm } from "./TopupSaleForm";
import { TopupWalletCards } from "./TopupWalletCards";
import { WalletFundDialog } from "./WalletFundDialog";

type Wallet = Tables<"v_pos_topup_wallet_balance">;
type TopupSale = Tables<"v_pos_topup_history">;

export default function TopupPage() {
  const supabase = createClient();
  const { role } = useSession();
  const isOwner = role === "owner";

  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [walletsLoading, setWalletsLoading] = useState(true);
  const [walletsError, setWalletsError] = useState<string | null>(null);
  const [carrierRates, setCarrierRates] = useState<Record<string, number>>({});

  const [history, setHistory] = useState<TopupSale[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(20);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const historyRequestRef = useRef(0);

  const [selectedCarrier, setSelectedCarrier] = useState("");
  const [amount, setAmount] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [openingAmounts, setOpeningAmounts] = useState<Record<string, string>>({});
  const [openingCarrier, setOpeningCarrier] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer">("cash");
  const [receivingAccount, setReceivingAccount] = useState("");
  const [clientUuid, setClientUuid] = useState(() => crypto.randomUUID());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFundOpen, setIsFundOpen] = useState(false);
  const [pendingOpening, setPendingOpening] = useState<{ carrierId: string; value: number } | null>(null);

  const loadWallets = useCallback(async () => {
    setWalletsLoading(true);
    try {
      const walletPromise = supabase.from("v_pos_topup_wallet_balance").select("*").order("name");
      const ratesPromise = isOwner
        ? supabase.from("topup_carriers").select("id, commission_rate")
        : Promise.resolve({ data: null, error: null });
      const [walletResult, ratesResult] = await Promise.all([walletPromise, ratesPromise]);
      if (walletResult.error) throw walletResult.error;
      if (ratesResult.error) throw ratesResult.error;

      const nextWallets = walletResult.data ?? [];
      setWallets(nextWallets);
      setSelectedCarrier((current) => current || nextWallets[0]?.carrier_id || "");
      if (isOwner && ratesResult.data) {
        setCarrierRates(Object.fromEntries(ratesResult.data.map((c) => [c.id, c.commission_rate])));
      }
      setWalletsError(null);
    } catch (loadError) {
      setWalletsError(toSafeUserError(loadError, "โหลดข้อมูลวอลเล็ตไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
    } finally {
      setWalletsLoading(false);
    }
  }, [supabase, isOwner]);

  const loadHistory = useCallback(
    async (page = historyPage, pageSize = historyPageSize) => {
      const requestId = ++historyRequestRef.current;
      setHistoryLoading(true);
      try {
        const { from, to } = pageRange(page, pageSize);
        const result = await supabase
          .from("v_pos_topup_history")
          .select("*", { count: "exact" })
          .order("sold_at", { ascending: false })
          .order("sale_item_id", { ascending: false })
          .range(from, to);
        if (result.error) throw result.error;
        if (requestId !== historyRequestRef.current) return;
        setHistory(result.data ?? []);
        setHistoryTotal(result.count ?? 0);
        setHistoryError(null);
      } catch (loadError) {
        if (requestId !== historyRequestRef.current) return;
        setHistoryError(toSafeUserError(loadError, "โหลดประวัติเติมเงินไม่สำเร็จ"));
      } finally {
        if (requestId === historyRequestRef.current) setHistoryLoading(false);
      }
    },
    [supabase, historyPage, historyPageSize],
  );

  useEffect(() => { Promise.resolve().then(() => void loadWallets()); }, [loadWallets]);
  useEffect(() => { Promise.resolve().then(() => void loadHistory(historyPage, historyPageSize)); }, [loadHistory, historyPage, historyPageSize]);

  const currentWallet = wallets.find((wallet) => wallet.carrier_id === selectedCarrier);

  async function submitTopup() {
    if (!currentWallet?.is_initialized) {
      setFormError("ยังไม่ตั้งยอดวอลเล็ตค่ายนี้ กรุณาให้เจ้าของร้านตั้งยอดก่อนขาย");
      return;
    }
    const trimmed = amount.trim();
    const value = Number(trimmed);
    if (!selectedCarrier || !Number.isFinite(value) || value <= 0 || !/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      setFormError("กรุณาเลือกค่ายและกรอกยอดเติมเงินมากกว่า 0 บาท (ทศนิยมไม่เกิน 2 ตำแหน่ง)");
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    try {
      const result = await withReceivingMeta(async (meta) => {
        const payload = prepareReceipt(
          {
            client_uuid: clientUuid,
            sold_at: new Date().toISOString(),
            payment_method: paymentMethod,
            receiving_account: paymentMethod === "transfer" ? receivingAccount.trim() || null : null,
            bill_discount: 0,
            items: [{ kind: "topup", topup_carrier_id: selectedCarrier, unit_price: trimmed }],
          },
          meta,
        );
        return sendReceipt(payload, meta);
      });

      if (result.error) {
        const message = toSafeUserError(result.error, "ปิดบิลเติมเงินไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองอีกครั้ง");
        setFormError(message);
        toast.error(message, { duration: Infinity });
        return;
      }

      setClientUuid(crypto.randomUUID());
      setAmount("");
      setPaymentMethod("cash");
      setReceivingAccount("");
      toast.success(`ขายเติมเงินสำเร็จ ${formatBaht(value)}`);

      setHistoryPage(1);
      await Promise.all([loadWallets(), loadHistory(1, historyPageSize)]);
    } catch (submitError) {
      const message = toSafeUserError(submitError, "ยังยืนยันผลการขายไม่ได้ กรุณาตรวจการเชื่อมต่อแล้วลองบิลเดิมอีกครั้ง");
      setFormError(message);
      toast.error(message, { duration: Infinity });
    } finally {
      setIsSubmitting(false);
    }
  }

  function requestOpenWallet(carrierId: string) {
    const raw = openingAmounts[carrierId]?.trim() ?? "";
    const value = Number(raw);
    if (!/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isFinite(value)) {
      toast.error("กรุณากรอกยอดจริงตั้งต้นตั้งแต่ 0 บาท (ทศนิยมไม่เกิน 2 ตำแหน่ง)", { duration: Infinity });
      return;
    }
    setPendingOpening({ carrierId, value });
  }

  async function confirmOpening() {
    if (!pendingOpening) return;
    const { carrierId, value } = pendingOpening;
    setPendingOpening(null);
    setOpeningCarrier(carrierId);
    try {
      const { error: openError } = await supabase.rpc("rpc_open_topup_wallet", { p_carrier_id: carrierId, p_amount: value });
      if (openError) throw openError;
      setOpeningAmounts((current) => ({ ...current, [carrierId]: "" }));
      toast.success("ตั้งยอดวอลเล็ตสำเร็จ");
      await loadWallets();
    } catch (err) {
      toast.error(toSafeUserError(err, "ตั้งยอดไม่สำเร็จ กรุณาตรวจว่ายอดค่ายนี้ยังไม่เคยตั้ง แล้วโหลดหน้าใหม่"), { duration: Infinity });
    } finally {
      setOpeningCarrier(null);
    }
  }

  return (
    <PageFrame
      page="topup"
      title="เติมเงิน"
      description="ขายเติมเงินจากวอลเล็ตค่ายและดูรายการล่าสุด"
      actions={
        isOwner ? (
          <Button variant="primary" onClick={() => setIsFundOpen(true)} data-testid="open-wallet-fund">
            + เติมเงินเข้าวอลเล็ต
          </Button>
        ) : undefined
      }
    >
      {walletsError && <ErrorPanel message={walletsError} onRetry={() => void loadWallets()} />}

      <PageSection title="ยอดวอลเล็ต" description="ยอดจริงตั้งต้น + เงินเติมหลังตั้งยอด − ต้นทุนขายหลังตั้งยอด (แตะการ์ดเพื่อเลือกค่าย)">
        <TopupWalletCards
          wallets={wallets} isLoading={walletsLoading} isOwner={isOwner}
          selectedCarrier={selectedCarrier} openingAmounts={openingAmounts} openingCarrier={openingCarrier}
          onSelectCarrier={(id) => { setSelectedCarrier(id); setFormError(null); }}
          onChangeOpeningAmount={(carrierId, value) => setOpeningAmounts((current) => ({ ...current, [carrierId]: value }))}
          onOpenWallet={requestOpenWallet}
        />
      </PageSection>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <PageSection title="เติมเงินให้ลูกค้า">
          <TopupSaleForm
            wallets={wallets} currentWallet={currentWallet} selectedCarrier={selectedCarrier}
            onSelectCarrier={(id) => { setSelectedCarrier(id); setFormError(null); }}
            amount={amount} onAmountChange={(val) => { setAmount(val); if (formError) setFormError(null); }}
            isOwner={isOwner} carrierRates={carrierRates}
            paymentMethod={paymentMethod} receivingAccount={receivingAccount}
            onPaymentChange={({ paymentMethod: pm, receivingAccount: acc }) => { setPaymentMethod(pm); setReceivingAccount(acc); }}
            formError={formError} isLoading={walletsLoading} isSubmitting={isSubmitting}
            onSubmit={() => void submitTopup()}
          />
        </PageSection>

        <PageSection title="รายการเติมเงินล่าสุด">
          <TopupHistorySection
            history={history} isOwner={isOwner} isLoading={historyLoading} error={historyError}
            page={historyPage} pageSize={historyPageSize} total={historyTotal}
            onRetry={() => void loadHistory(historyPage, historyPageSize)}
            onPageChange={setHistoryPage}
            onPageSizeChange={(size) => { setHistoryPageSize(size); setHistoryPage(1); }}
          />
        </PageSection>
      </div>

      {isFundOpen && <WalletFundDialog wallets={wallets} onClose={() => setIsFundOpen(false)} onSaved={() => void loadWallets()} />}

      <ConfirmDialog
        open={pendingOpening !== null} title="ยืนยันตั้งยอดวอลเล็ต" confirmLabel="ยืนยันตั้งยอด"
        onClose={() => setPendingOpening(null)} onConfirm={() => void confirmOpening()}
      >
        <p className="num text-sm font-semibold text-ink">ยอดจริง {formatBaht(pendingOpening?.value ?? 0)}</p>
        <p className="text-sm text-ink-muted">ตั้งได้เพียงครั้งเดียวและแก้ผ่านหน้านี้ไม่ได้</p>
      </ConfirmDialog>
    </PageFrame>
  );
}
