import ConsignmentsClient, { type ConsignmentsTabKey } from "./ConsignmentsClient";

export default async function ConsignmentsPage({ searchParams }: PageProps<"/consignments">) {
  const { tab, action, imei } = await searchParams;
  const tabParam = Array.isArray(tab) ? tab[0] : tab;
  const actionParam = Array.isArray(action) ? action[0] : action;
  const imeiParam = Array.isArray(imei) ? imei[0] : imei;

  const initialTab: ConsignmentsTabKey =
    actionParam === "out"
      ? "out"
      : tabParam === "sf"
        ? "sf"
        : tabParam === "in"
          ? "in"
          : "out";

  return (
    <ConsignmentsClient
      initialTab={initialTab}
      initialOpenOut={actionParam === "out"}
      initialImei={typeof imeiParam === "string" ? imeiParam : undefined}
    />
  );
}
