import { apiJson } from "@/features/admin/auth-api";

export const OWNER_ENQUIRY_STATUSES = ["NEW", "CONTACTED", "UNDER_DISCUSSION", "CONVERTED", "CLOSED"] as const;
export type OwnerEnquiryStatus = (typeof OWNER_ENQUIRY_STATUSES)[number];

export interface OwnerEnquiry {
  id: string;
  spaceType: string;
  locality: string;
  capacity: number;
  nightlyRatePaise: number | null;
  ownerName: string;
  ownerPhone: string;
  notes: string | null;
  status: OwnerEnquiryStatus;
  assignedToId: string | null;
  submissionKey: string;
  createdAt: string;
  updatedAt: string;
}

export function submitOwnerEnquiry(input: Omit<OwnerEnquiry, "id" | "status" | "assignedToId" | "submissionKey" | "createdAt" | "updatedAt"> & { submissionKey: string }) {
  return apiJson<{ ownerEnquiry: Pick<OwnerEnquiry, "id" | "status" | "createdAt">; duplicate: boolean }>("/api/owner-enquiries", {
    method: "POST", body: JSON.stringify(input),
  });
}

export function fetchOwnerEnquiries(filters: { q?: string; status?: OwnerEnquiryStatus; page?: number; pageSize?: number } = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value !== undefined && value !== "") query.set(key, String(value)); });
  return apiJson<{ ownerEnquiries: OwnerEnquiry[]; total: number; page: number; pages: number; pageSize: number }>(`/api/admin/owner-enquiries?${query}`);
}

export function updateOwnerEnquiry(id: string, status: OwnerEnquiryStatus, expectedUpdatedAt?: string) {
  return apiJson<{ ownerEnquiry: OwnerEnquiry }>(`/api/admin/owner-enquiries/${id}`, {
    method: "PATCH", body: JSON.stringify({ status, expectedUpdatedAt }),
  });
}

export function updateOwnerEnquiryAssignment(id: string, assignedToId: string | null, expectedUpdatedAt?: string) {
  return apiJson<{ ownerEnquiry: OwnerEnquiry }>(`/api/admin/owner-enquiries/${id}`, {
    method: "PATCH", body: JSON.stringify({ assignedToId, expectedUpdatedAt }),
  });
}

export function fetchOwnerEnquiryAssignees() {
  return apiJson<{ assignees: Array<{ id: string; name: string | null; email: string }> }>("/api/admin/owner-enquiries/assignees");
}

export function fetchOwnerEnquiry(id: string) {
  return apiJson<{ ownerEnquiry: OwnerEnquiry }>(`/api/admin/owner-enquiries/${id}`);
}
