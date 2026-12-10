import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { fetchRevenueReport } from "./dashboard-api";

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export { ActualInvoicesPage } from "./invoices-page";

export function ActualReportsPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchRevenueReport>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { fetchRevenueReport().then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return <p className="text-destructive p-4">{error}</p>;
  if (!data) return <p className="p-4">Loading reports…</p>;
  const csv = () => { const body = ["invoice,property,status,invoiced,paid,refunded", ...data.invoices.map((i: any) => `${i.number},${i.propertyId},${i.status},${i.pricing?.grandTotal ?? 0},${i.paidPaise},${i.refundedPaise}`)].join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" })); a.download = "toliv-revenue-report.csv"; a.click(); URL.revokeObjectURL(a.href); };
  return <section className="ops-card"><div className="flex justify-between"><div><h1>Reports</h1><p>Live revenue report from persisted invoices.</p></div><Button onClick={csv}>Export CSV</Button></div><div className="ops-metrics mt-4"><div><span>Invoiced</span><strong>{inr(data.totalInvoiced)}</strong></div><div><span>Collected</span><strong>{inr(data.totalCollected)}</strong></div><div><span>Refunded</span><strong>{inr(data.totalRefunded)}</strong></div><div><span>Outstanding</span><strong>{inr(data.outstanding)}</strong></div></div></section>;
}
