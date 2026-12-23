"use client";

import { useCallback, useEffect, useState } from "react";
import { PageFrame } from "@/app/_components/PageFrame";
import { Button, SegmentedTabs, type SegmentedTabItem } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { SfPlusTab } from "../sf-commissions/SfPlusTab";
import { ConsignmentsTab } from "./ConsignmentsTab";

export type ConsignmentsTabKey = "out" | "in" | "sf";

const CTA_BY_TAB: Record<ConsignmentsTabKey, string> = {
  out: "+ ฝากออก",
  in: "+ รับฝากเข้า",
  sf: "+ รับบิล SF",
};

// Merged page (ADR 0024): consignment out / in and SF+ share one header; the CTA follows the active tab.
export default function ConsignmentsClient({
  initialTab,
  initialOpenOut = false,
  initialImei,
}: {
  initialTab: ConsignmentsTabKey;
  initialOpenOut?: boolean;
  initialImei?: string;
}) {
  const supabase = createClient();
  const [tab, setTab] = useState<ConsignmentsTabKey>(initialTab);
  const [isDialogOpen, setIsDialogOpen] = useState(initialOpenOut && initialTab === "out");
  const [prefillImei, setPrefillImei] = useState<string | undefined>(initialImei);
  const [counts, setCounts] = useState<{
    out?: number;
    in?: number;
    sf?: number;
  }>({});

  const refreshCounts = useCallback(async () => {
    const [rOut, rIn, rSf] = await Promise.all([
      supabase
        .from("v_pos_consignments")
        .select("id", { count: "exact", head: true })
        .eq("direction", "out")
        .in("status", ["placed", "reported_sold"]),
      supabase
        .from("v_pos_consignments")
        .select("id", { count: "exact", head: true })
        .eq("direction", "in")
        .in("status", ["placed", "sold_unpaid"]),
      supabase
        .from("v_sf_pending")
        .select("device_unit_id", { count: "exact", head: true }),
    ]);
    setCounts({
      out: rOut.count ?? undefined,
      in: rIn.count ?? undefined,
      sf: rSf.count ?? undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => refreshCounts());
  }, [refreshCounts]);

  const tabItems: SegmentedTabItem<ConsignmentsTabKey>[] = [
    { value: "out", label: "ฝากออก", badge: counts.out, testId: "consignments-tab-out" },
    { value: "in", label: "ฝากเข้า", badge: counts.in, testId: "consignments-tab-in" },
    { value: "sf", label: "SF+", badge: counts.sf, testId: "consignments-tab-sf" },
  ];

  return (
    <PageFrame
      page="consignments"
      title="ฝากขาย & SF+"
      description="ติดตามเครื่องฝากออก ฝากเข้า และบิล SF+ แยกการส่งเครื่อง การขาย และการรับ–จ่ายเงิน"
      actions={
        <Button
          variant="primary"
          onClick={() => setIsDialogOpen(true)}
          data-testid={tab === "sf" ? "open-sf-intake" : "open-consignment-dialog"}
        >
          {CTA_BY_TAB[tab]}
        </Button>
      }
    >
      <SegmentedTabs
        items={tabItems}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setIsDialogOpen(false);
          setPrefillImei(undefined);
        }}
        ariaLabel="ประเภท"
      />
      {tab === "sf" ? (
        <SfPlusTab
          isCreateOpen={isDialogOpen}
          onCreateClose={() => setIsDialogOpen(false)}
          onCountsChanged={refreshCounts}
        />
      ) : (
        <ConsignmentsTab
          key={tab}
          direction={tab}
          isOpenDialog={isDialogOpen}
          initialImei={tab === "out" ? prefillImei : undefined}
          onOpenDialogClose={() => {
            setIsDialogOpen(false);
            setPrefillImei(undefined);
          }}
          onCountsChanged={refreshCounts}
        />
      )}
    </PageFrame>
  );
}
