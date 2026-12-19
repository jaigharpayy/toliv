// Clients for the authoritative inventory and enquiry APIs used by the Admin, Staff and
// Owner portals. All access control is enforced by the backend.
import { apiJson } from "@/features/admin/auth-api";
import type { RoomOption } from "@/features/admin/properties-api";
import type { EnquiryStage } from "@/features/enquiries/api";

export type UnitKind = "ROOM" | "BED";
export type AvailabilityStatus = "AVAILABLE" | "PARTIAL" | "FULL" | "INACTIVE";
export type BlockState = "BLOCKED" | "CONFIRMED_OPEN";

export interface CalendarCell {
  date: string;
  status: AvailabilityStatus;
  capacity: number;
  monthlyRent: number | null;
  dailyRate: number | null;
  allocatedQuantity: number;
  blockedQuantity: number;
  availableQuantity: number;
}
export interface UnitBlock {
  id: string;
  unitId: string;
  state: BlockState;
  from: string;
  to: string;
  blockedQuantity: number;
  reason: string;
  archived: boolean;
}
export interface InventoryUnit {
  id: string;
  propertyId: string;
  property: {
    id: string;
    name: string;
    locality: string;
    zone: string;
    monthlyMin?: number | null;
    monthlyMax?: number | null;
  };
  name: string;
  roomOption: RoomOption;
  kind: UnitKind;
  capacity: number;
  monthlyRent?: number | null;
  dailyRate?: number | null;
  isActive: boolean;
  /** Active unit on a published, non-archived property. */
  sellable: boolean;
  revision: number;
  blocks?: UnitBlock[];
  calendar: CalendarCell[];
}
export interface InventoryResponse {
  from: string;
  windowEnd: string;
  dates: string[];
  units: InventoryUnit[];
}

export function inventoryPath(
  scope: "admin" | "owner",
  params: { propertyId?: string; from: string; days: number },
) {
  const query = new URLSearchParams({ from: params.from, days: String(params.days) });
  if (params.propertyId) query.set("propertyId", params.propertyId);
  return `${scope === "owner" ? "/api/owner/inventory" : "/api/admin/inventory"}?${query}`;
}
export const fetchInventory = (path: string) => apiJson<InventoryResponse>(path);

export function createUnit(input: {
  propertyId: string;
  name: string;
  roomOption: RoomOption;
  kind: UnitKind;
  capacity: number;
  monthlyRent?: number | null;
  dailyRate?: never;
}) {
  return apiJson<{ unit: { id: string } }>("/api/admin/units", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function createUnitsBulk(input: {
  propertyId: string;
  namePrefix: string;
  startNumber: number;
  count: number;
  roomOption: RoomOption;
  kind: UnitKind;
  capacity: number;
  monthlyRent?: number | null;
}) {
  return apiJson<{ units: Array<{ id: string }> }>("/api/admin/units/bulk", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function updateUnit(
  id: string,
  input: Partial<{
    name: string;
    roomOption: RoomOption;
    kind: UnitKind;
    capacity: number;
    monthlyRent?: number | null;
    isActive: boolean;
  }> & { expectedRevision: number },
) {
  return apiJson<{ unit: { id: string } }>(`/api/admin/units/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
export function createBlock(input: {
  unitId: string;
  from: string;
  to: string;
  blockedQuantity: number;
  reason: string;
  expectedRevision: number;
}) {
  return apiJson<{ block: UnitBlock }>("/api/admin/inventory/blocks", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function deleteUnit(id: string) {
  return apiJson<{ deleted: boolean }>(`/api/admin/units/${id}`, { method: "DELETE" });
}
export interface StaffRef {
  id: string;
  name: string | null;
  email: string;
}
export interface BlockHistoryEntry extends UnitBlock {
  createdAt: string;
  updatedAt: string;
  createdBy: StaffRef | null;
  unblockedBy: StaffRef | null;
  unblockedAt: string | null;
}
/** Every block on one unit, including unblocked (archived) ones, for the history view. */
export function fetchUnitBlockHistory(unitId: string) {
  const query = new URLSearchParams({ unitId, includeArchived: "true" });
  return apiJson<{ blocks: BlockHistoryEntry[] }>(`/api/admin/inventory/blocks?${query}`);
}
export function archiveBlock(id: string) {
  return apiJson<{ block: UnitBlock }>(`/api/admin/inventory/blocks/${id}/archive`, {
    method: "PATCH",
    body: JSON.stringify({ archived: true }),
  });
}

export interface AdminEnquiry {
  id: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string | null;
  propertyId: string | null;
  property: { id: string; name: string; locality: string } | null;
  preferredArea: string | null;
  roomOption: RoomOption | null;
  checkIn: string | null;
  checkOut: string | null;
  guests: number;
  budgetTotal: number | null;
  dailyBudget: number | null;
  purpose: string | null;
  notes: string | null;
  channel: string;
  stage: EnquiryStage;
  consent: "UNKNOWN" | "RECORDED" | "DECLINED";
  statusReason: string | null;
  assignedToId: string | null;
  assignedTo: { id: string; name: string | null; email: string } | null;
  customerId: string | null;
  followUpAt: string | null;
  followUpNote: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface Assignee {
  id: string;
  name: string | null;
  email: string;
}
export interface EnquiryFilters {
  stage?: string | undefined;
  assignedToId?: string | undefined;
  followUpDue?: boolean | undefined;
  q?: string | undefined;
}
export function fetchEnquiries(filters: EnquiryFilters) {
  const query = new URLSearchParams();
  if (filters.stage) query.set("stage", filters.stage);
  if (filters.assignedToId) query.set("assignedToId", filters.assignedToId);
  if (filters.followUpDue) query.set("followUpDue", "true");
  if (filters.q?.trim()) query.set("q", filters.q.trim());
  return apiJson<{ enquiries: AdminEnquiry[] }>(`/api/admin/enquiries?${query}`);
}
export const fetchAssignees = () =>
  apiJson<{ assignees: Assignee[] }>("/api/admin/enquiries/assignees");
export function updateEnquiry(
  id: string,
  input: Record<string, unknown> & { expectedUpdatedAt: string },
) {
  return apiJson<{ enquiry: AdminEnquiry }>(`/api/admin/enquiries/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
