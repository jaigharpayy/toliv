import { createFileRoute } from "@tanstack/react-router";
import { QuotesPage } from "@/features/operations/quotes-page";
export const Route = createFileRoute("/staff/quotes")({ component: QuotesPage });
