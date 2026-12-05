import { createFileRoute } from '@tanstack/react-router';
import { ReportsPage } from '@/features/admin/operations';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/admin/reports')({
 head:()=>({...exploreHead('Training reports — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.'), meta:[...exploreHead('Training reports — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.').meta,{name:'robots',content:'noindex, nofollow'}]}),
 component:ReportsPage,
});
