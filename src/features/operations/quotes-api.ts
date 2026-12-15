import { apiJson } from "@/features/admin/auth-api";

export interface PricingSnapshot {
  nightlyPaise: number;
  depositPaise: number;
  nights: number;
  quantity: number;
  basis: string;
  rentPaise: number;
  lines: {
    label: string;
    unitPaise: number;
    quantity: number;
    taxBps: number;
    inclusive: boolean;
  }[];
  discountPaise: number;
  netPaise: number;
  taxPaise: number;
  totalPaise: number;
  depositTotal: number;
  grandTotal: number;
}

export type QuoteStatus =
  "DRAFT" | "ISSUED" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "EXPIRED" | "SUPERSEDED";

export interface Quote {
  id: string;
  number: string;
  enquiryId: string;
  customerId: string | null;
  propertyId: string;
  unitId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  quantity: number;
  pricing: PricingSnapshot;
  terms: string | null;
  validUntil: string;
  status: QuoteStatus;
  statusReason: string | null;
  previousId: string | null;
  version: number;
  issuedAt: string | null;
  acceptedAt: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  propertyName?: string;
  unitName?: string;
  accommodation?: string | null;
  customerName?: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
}

export interface PriceCalcResult {
  nightlyPaise: number;
  depositPaise: number;
  nights: number;
  quantity: number;
  basis: string;
  rentPaise: number;
  depositTotal: number;
}

export function calculatePrice(input: {
  unitId: string;
  checkIn: string;
  checkOut: string;
  quantity?: number;
}) {
  return apiJson<PriceCalcResult>("/api/admin/pricing/calculate", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchQuotes(filters?: {
  enquiryId?: string;
  status?: string;
  propertyId?: string;
}) {
  const query = new URLSearchParams();
  if (filters?.enquiryId) query.set("enquiryId", filters.enquiryId);
  if (filters?.status) query.set("status", filters.status);
  if (filters?.propertyId) query.set("propertyId", filters.propertyId);
  return apiJson<{ quotes: Quote[] }>(`/api/admin/quotes?${query}`);
}

export function fetchQuote(id: string) {
  return apiJson<{ quote: Quote }>(`/api/admin/quotes/${id}`);
}

export function createQuote(input: Record<string, unknown>) {
  return apiJson<{ quote: Quote }>("/api/admin/quotes", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateQuote(id: string, input: Record<string, unknown>) {
  return apiJson<{ quote: Quote }>(`/api/admin/quotes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function transitionQuote(id: string, status: string, reason?: string) {
  return apiJson<{ quote: Quote }>(`/api/admin/quotes/${id}/transition`, {
    method: "POST",
    body: JSON.stringify({ status, reason }),
  });
}

export function fetchCustomerQuotes() {
  return apiJson<{ quotes: Quote[] }>("/api/customer/quotes");
}
export function transitionCustomerQuote(id: string, status: "ACCEPTED" | "REJECTED") {
  return apiJson<{ quote: Quote }>(`/api/customer/quotes/${id}/transition`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}
