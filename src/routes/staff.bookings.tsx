import { createFileRoute } from "@tanstack/react-router";
import { BookingsPage } from "@/features/operations/bookings-page";
export const Route = createFileRoute("/staff/bookings")({ component: BookingsPage });
