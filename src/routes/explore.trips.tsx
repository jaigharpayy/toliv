import { createFileRoute } from '@tanstack/react-router';
import { TripsPage } from '@/features/explore/account-pages';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/explore/trips')({
head: () => exploreHead('My stay plans', 'Review unsent stay and tour plans saved on this device and continue with official Gharpayy contact.'),
component: TripsPage
});

