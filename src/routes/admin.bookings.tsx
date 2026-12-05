import { createFileRoute } from '@tanstack/react-router';
import { BookingsPage } from '@/features/admin/pipeline';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/admin/bookings')({
 head:()=>({...exploreHead('Reservation operations — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.'), meta:[...exploreHead('Reservation operations — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.').meta,{name:'robots',content:'noindex, nofollow'}]}),
 component:BookingsPage,
});
