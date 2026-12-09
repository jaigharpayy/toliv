import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy URL: the shared login panel with this role preselected. */
export const Route = createFileRoute("/corporate_/login")({
  beforeLoad: () => {
    throw redirect({ to: "/login", search: { as: "corporate" }, replace: true });
  },
});
