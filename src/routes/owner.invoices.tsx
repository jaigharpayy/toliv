import { createFileRoute } from "@tanstack/react-router";
import { OwnerInvoicesPage } from "@/features/portals/owner";
export const Route = createFileRoute("/owner/invoices")({ component: OwnerInvoicesPage });
