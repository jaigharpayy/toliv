import { createFileRoute } from "@tanstack/react-router";
import { StaffQuotesPage } from "@/features/operations/portal-pages";
export const Route = createFileRoute("/staff/quotes")({ component: StaffQuotesPage });
