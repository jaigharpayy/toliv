import { createFileRoute } from '@tanstack/react-router';
import { EnquiriesPage } from '@/features/admin/pipeline';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/admin/enquiries')({
 head:()=>({...exploreHead('Enquiry operations — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.'), meta:[...exploreHead('Enquiry operations — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.').meta,{name:'robots',content:'noindex, nofollow'}]}),
 component:EnquiriesPage,
});
