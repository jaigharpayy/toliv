import { createFileRoute } from '@tanstack/react-router';
import { StayPage } from '@/features/explore/stay-and-booking';
import { exploreHead } from '@/lib/explore-meta';
import { inventory } from '@/features/explore/inventory';
import { validateSearch as staySearch } from '@/features/explore/inventory';
export const Route = createFileRoute('/explore/stay/$id')({
validateSearch: staySearch,
head: ({params}) => { const stay=inventory.find(s=>s.id===params.id); return exploreHead(stay?.name ?? 'Stay not in catalogue', stay ? `${stay.name} in ${stay.locality}: official photographs, published room options and a direct xplore stay request.` : 'Choose a current Gharpayy property or ask for availability in your preferred area.'); },
component: Page
});
function Page(){const {id}=Route.useParams();const search=Route.useSearch();return <StayPage key={id} id={id} search={search}/>;}
