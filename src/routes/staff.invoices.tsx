import { createFileRoute } from "@tanstack/react-router";
import { ActualInvoicesPage } from "@/features/operations/dashboard-page";
export const Route = createFileRoute("/staff/invoices")({ component: ActualInvoicesPage });
