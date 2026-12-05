import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '@/features/admin/operations';
import { exploreHead } from '@/lib/explore-meta';
export const Route = createFileRoute('/admin/settings')({
 head:()=>({...exploreHead('Operations configuration — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.'), meta:[...exploreHead('Operations configuration — local training','Isolated xplore operations training workspace. No live operational data or staff authentication.').meta,{name:'robots',content:'noindex, nofollow'}]}),
 component:SettingsPage,
});
