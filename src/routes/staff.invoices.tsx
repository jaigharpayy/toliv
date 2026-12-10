import { createFileRoute } from "@tanstack/react-router";
import { StaffInvoicesPage } from "@/features/operations/portal-pages";
export const Route = createFileRoute("/staff/invoices")({ component: StaffInvoicesPage });
