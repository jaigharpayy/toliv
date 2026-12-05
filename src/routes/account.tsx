import { createFileRoute } from '@tanstack/react-router';
import { LocalProfilePage } from '@/features/explore/local-profile';
import { exploreHead } from '@/lib/explore-meta';

export const Route = createFileRoute('/account')({
 head: () => exploreHead('Your account on this device', 'Edit or clear the profile preferences saved only in this browser.'),
 component: () => <LocalProfilePage mode="account" />,
});
