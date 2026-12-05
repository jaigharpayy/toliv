import { createFileRoute } from '@tanstack/react-router';
import { StayRequestPage } from '@/features/stay-request/landing';
import { safeUtm } from '@/features/stay-request/requirement';
import { localityGuide } from '@/features/explore/inventory';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/stay-request')({
  validateSearch: (raw: Record<string, unknown>) => {
    const area = typeof raw['area'] === 'string' && localityGuide.some(l => l.name === raw['area']) ? raw['area'] : '';
    const purpose = typeof raw['purpose'] === 'string' && /^[a-z-]{1,40}$/.test(raw['purpose']) ? raw['purpose'] : '';
    return { ...safeUtm(raw), ...(area ? { area } : {}), ...(purpose ? { purpose } : {}) };
  },
  head: () => exploreHead('Find a furnished stay in Bengaluru', 'Furnished stays for 5–28 nights. Tell us what you need and the Gharpayy team will help you find the right fit.'),
  component: Page,
});
function Page() { const { area, purpose, ...utm } = Route.useSearch(); return <StayRequestPage utm={utm as Record<string, string>} initialArea={area ?? ""} initialPurpose={purpose ?? ""} />; }
