import { createFileRoute } from "@tanstack/react-router";
import { StayRequestPage } from "@/features/stay-request/landing";
import { safeUtm } from "@/features/stay-request/requirement";
import { exploreHead } from "@/lib/explore-meta";
export const Route = createFileRoute("/stay-request")({
  validateSearch: (raw: Record<string, unknown>) => {
    // This is a free-text requirement, not a catalogue filter. Keep it usable
    // when the published catalogue changes and never validate against stale UI data.
    const area =
      typeof raw["area"] === "string" && raw["area"].trim().length <= 100 ? raw["area"].trim() : "";
    const purpose =
      typeof raw["purpose"] === "string" && /^[a-z-]{1,40}$/.test(raw["purpose"])
        ? raw["purpose"]
        : "";
    return { ...safeUtm(raw), ...(area ? { area } : {}), ...(purpose ? { purpose } : {}) };
  },
  head: () =>
    exploreHead(
      "Find a furnished stay in Bengaluru",
      "Furnished stays for 5–28 nights. Tell us what you need and the TOLIV team will help you find the right fit.",
    ),
  component: Page,
});
function Page() {
  const { area, purpose, ...utm } = Route.useSearch();
  return (
    <StayRequestPage
      utm={utm as Record<string, string>}
      initialArea={area ?? ""}
      initialPurpose={purpose ?? ""}
    />
  );
}
