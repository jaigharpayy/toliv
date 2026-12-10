import { createFileRoute } from "@tanstack/react-router";
import { OwnerBookingsPage } from "@/features/portals/owner";
export const Route = createFileRoute("/owner/bookings")({ component: OwnerBookingsPage });
