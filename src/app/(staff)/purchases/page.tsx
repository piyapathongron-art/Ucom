import PurchasesClient from "./PurchasesClient";

export default async function PurchasesPage({ searchParams }: PageProps<"/purchases">) {
  const { tab } = await searchParams;
  return <PurchasesClient initialTab={tab === "accounts" ? "accounts" : "bills"} />;
}
