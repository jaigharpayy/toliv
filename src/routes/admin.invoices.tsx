import { createFileRoute } from "@tanstack/react-router";
import { ActualInvoicesPage } from "@/features/operations/dashboard-page";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/admin/invoices")({
  head: () => ({
    meta: [
      ...exploreHead(
        "Training invoices & collections",
        "TOLIV local training documents, receivables and refundable deposit ledger. No real payment or tax-compliance claim.",
      ).meta,
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ActualInvoicesPage,
});
