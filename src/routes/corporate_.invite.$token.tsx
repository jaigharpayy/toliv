import { createFileRoute } from "@tanstack/react-router";
import { CorporateInvitePage } from "@/features/portals/corporate";
import { exploreHead } from "@/lib/explore-meta";

const headMeta = exploreHead("Accept invitation", "Set up your TOLIV corporate employee account.");

export const Route = createFileRoute("/corporate_/invite/$token")({
  head: () => ({
    ...headMeta,
    meta: [
      ...headMeta.meta,
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: InviteRoute,
});

function InviteRoute() {
  const { token } = Route.useParams();
  return <CorporateInvitePage token={token} />;
}
