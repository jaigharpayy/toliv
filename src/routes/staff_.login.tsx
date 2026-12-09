import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy URL: the shared login panel with this role preselected. */
export const Route = createFileRoute("/staff_/login")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/login", search: { as: "staff" }, replace: true });
  },
});
