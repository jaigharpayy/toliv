import { createFileRoute } from "@tanstack/react-router";
import { StaffBookingsPage } from "@/features/operations/portal-pages";
export const Route = createFileRoute("/staff/bookings")({ component: StaffBookingsPage });
