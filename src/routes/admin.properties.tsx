import { createFileRoute } from '@tanstack/react-router';
import { PropertiesPage } from '@/features/admin/properties-inventory';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/admin/properties')({
 head:()=>({...exploreHead('Property catalogue — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.'), meta:[...exploreHead('Property catalogue — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.').meta,{name:'robots',content:'noindex, nofollow'}]}),
 component:PropertiesPage,
});
