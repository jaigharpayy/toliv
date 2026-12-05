import { createFileRoute } from '@tanstack/react-router';
import { LocalProfilePage } from '@/features/explore/local-profile';
import { exploreHead } from '@/lib/explore-meta';

export const Route = createFileRoute('/login')({
 head: () => exploreHead('Your local profile', 'Save your name, phone, preferred area and monthly budget on this device only.'),
 component: () => <LocalProfilePage mode="login" />,
});
