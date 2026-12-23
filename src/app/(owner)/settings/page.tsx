"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageFrame, PageSection } from "@/app/_components/PageFrame";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { Button, InlineAlert, Input } from "@/app/_components/ui";
import { useSession } from "@/lib/auth/SessionProvider";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/types/database";
import { BackupSection } from "./BackupSection";

const ROLE_LABEL: Record<string, string> = {
  owner: "เจ้าของร้าน",
  staff: "พนักงาน",
};

type Carrier = Pick<Tables<"topup_carriers">, "id" | "name" | "commission_rate">;

export default function SettingsPage() {
  const supabase = createClient();
  const session = useSession();
  const [isExporting, setIsExporting] = useState(false);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [carriersLoading, setCarriersLoading] = useState(true);
  const [rates, setRates] = useState<Record<string, string>>({});
  const [rateError, setRateError] = useState<string | null>(null);
  const [savingCarrier, setSavingCarrier] = useState<string | null>(null);

  useEffect(() => {
    let isStale = false;
    supabase
      .from("topup_carriers")
      .select("id, name, commission_rate")
      .order("name")
      .then(({ data, error: loadError }) => {
        if (isStale) return;
        if (loadError) {
          setRateError(toSafeUserError(loadError, "โหลดอัตราค่าคอมมิชชันไม่สำเร็จ"));
          setCarriersLoading(false);
          return;
        }
        setCarriers(data ?? []);
        setRates(
          Object.fromEntries(
            (data ?? []).map((carrier) => [carrier.id, (carrier.commission_rate * 100).toFixed(2)]),
          ),
        );
        setCarriersLoading(false);
      });
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveRate = async (carrier: Carrier) => {
    const input = rates[carrier.id]?.trim() ?? "";
    const percent = Number(input);
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(input) || !Number.isFinite(percent) || percent >= 100) {
      setRateError("กรอกอัตรา 0–99.99% ทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    setRateError(null);
    setSavingCarrier(carrier.id);
    try {
      const { data, error: saveError } = await supabase
        .from("topup_carriers")
        .update({ commission_rate: percent / 100 })
        .eq("id", carrier.id)
        .select("id, name, commission_rate")
        .single();
      if (saveError || !data) throw saveError ?? new Error("update returned no row");
      setCarriers((current) => current.map((item) => (item.id === carrier.id ? data : item)));
      setRates((current) => ({ ...current, [carrier.id]: (data.commission_rate * 100).toFixed(2) }));
      toast.success(`บันทึกอัตรา ${carrier.name} แล้ว มีผลกับรายการขายใหม่เท่านั้น`);
    } catch (saveErr) {
      setRateError(toSafeUserError(saveErr, "บันทึกอัตราไม่สำเร็จ กรุณาลองใหม่"));
    } finally {
      setSavingCarrier(null);
    }
  };

  return (
    <PageFrame
      page="settings"
      title="ตั้งค่า"
      description="จัดการและสำรองข้อมูลระบบโดยไม่เปลี่ยนข้อมูลต้นทาง"
      dataLoading={isExporting || carriersLoading}
    >
      <PageSection title="ข้อมูลร้าน" className="max-w-2xl">
        <div className="ucom-surface space-y-1 border border-border-subtle p-4 md:p-6">
          <div className="flex justify-between border-b border-border-subtle py-2.5 text-sm">
            <span className="text-ink-muted">ผู้ใช้งาน</span>
            <span className="font-medium text-ink">{session.displayName}</span>
          </div>
          <div className="flex justify-between py-2.5 text-sm">
            <span className="text-ink-muted">สิทธิ์</span>
            <span className="font-medium text-ink">{ROLE_LABEL[session.role] ?? session.role}</span>
          </div>
        </div>
      </PageSection>

      <PageSection
        title="ค่าคอมมิชชันเติมเงิน"
        description="กำหนดแยกตามค่าย มีผลกับยอดขายใหม่ ไม่เปลี่ยนต้นทุนรายการเดิม"
        className="max-w-2xl"
      >
        <div className="ucom-surface space-y-4 border border-border-subtle p-4 md:p-6">
          {rateError && <InlineAlert tone="danger">{rateError}</InlineAlert>}
          {carriersLoading ? (
            <SkeletonRows cols={2} rows={3} />
          ) : (
            <div className="divide-y divide-border-subtle">
              {carriers.map((carrier) => (
                <form
                  key={carrier.id}
                  className="flex flex-wrap items-end gap-3 py-3 first:pt-0 last:pb-0"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveRate(carrier);
                  }}
                >
                  <label className="flex-1 space-y-1.5 text-xs font-semibold text-ink-muted">
                    <span>{carrier.name} (%)</span>
                    <Input
                      numeric
                      className="font-mono"
                      type="number"
                      min="0"
                      max="99.99"
                      step="0.01"
                      value={rates[carrier.id] ?? ""}
                      onChange={(event) =>
                        setRates((current) => ({ ...current, [carrier.id]: event.target.value }))
                      }
                      disabled={savingCarrier !== null}
                      required
                    />
                  </label>
                  <Button
                    variant="primary"
                    type="submit"
                    isLoading={savingCarrier === carrier.id}
                    loadingLabel="กำลังบันทึก..."
                    disabled={
                      savingCarrier !== null ||
                      rates[carrier.id] === (carrier.commission_rate * 100).toFixed(2)
                    }
                  >
                    บันทึก
                  </Button>
                </form>
              ))}
            </div>
          )}
        </div>
      </PageSection>

      <BackupSection onBusyChange={setIsExporting} />
    </PageFrame>
  );
}
