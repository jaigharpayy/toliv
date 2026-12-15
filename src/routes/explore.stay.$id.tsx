import { createFileRoute } from "@tanstack/react-router";
import { StayPage } from "@/features/explore/stay-and-booking";
import { exploreHead } from "@/lib/explore-meta";
import { allStays } from "@/features/explore/inventory";
import { getCatalogueState } from "@/features/explore/catalogue";
import { validateSearch as staySearch } from "@/features/explore/inventory";
export const Route = createFileRoute("/explore/stay/$id")({
  validateSearch: staySearch,
  head: ({ params }) => {
    const stay = allStays().find((s) => s.id === params.id);
    const loaded = getCatalogueState().status === "ready";
    return exploreHead(
      stay?.name ?? (loaded ? "Stay not in catalogue" : "TOLIV stay"),
      stay
        ? `${stay.name} in ${stay.locality}: official photographs, published room options and a direct TOLIV stay request.`
        : "Choose a current TOLIV property or ask for availability in your preferred area.",
    );
  },
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  return <StayPage key={id} id={id} search={search} />;
}
