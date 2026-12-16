import { createFileRoute } from "@tanstack/react-router";
import { OwnerEnquiriesPage } from "@/features/admin/owner-enquiries-page";
export const Route = createFileRoute("/admin/owner-enquiries")({ component: OwnerEnquiriesPage });
