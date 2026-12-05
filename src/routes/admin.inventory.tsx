import { createFileRoute } from '@tanstack/react-router';
import { InventoryPage } from '@/features/admin/properties-inventory';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/admin/inventory')({
 head:()=>({...exploreHead('Room and bed inventory — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.'), meta:[...exploreHead('Room and bed inventory — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.').meta,{name:'robots',content:'noindex, nofollow'}]}),
 component:InventoryPage,
});
