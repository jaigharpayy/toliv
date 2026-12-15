import { createFileRoute } from "@tanstack/react-router";
import { BookingsPage } from "@/features/operations/bookings-page";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/admin/bookings")({
  head: () => ({
    ...exploreHead(
      "Reservation operations — local training",
      "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
    ),
    meta: [
      ...exploreHead(
        "Reservation operations — local training",
        "Isolated TOLIV operations training workspace. No live operational data or staff authentication.",
      ).meta,
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: BookingsPage,
});
