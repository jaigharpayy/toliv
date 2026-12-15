import { apiJson } from "@/features/admin/auth-api";
import type { PricingSnapshot } from "./quotes-api";

export type InvoiceStatus = "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
export type LedgerType = "PAYMENT" | "REFUND" | "CREDIT";

export interface Invoice {
  id: string;
  number: string;
  bookingId: string;
  customerId: string | null;
  propertyId: string;
  pricing: PricingSnapshot;
  status: InvoiceStatus;
  issuedAt: string | null;
  dueDate: string | null;
  notes: string | null;
  paidPaise: number;
  refundedPaise: number;
  creditPaise: number;
  grossCollectedPaise?: number;
  netCollectedPaise?: number;
  securityRefundedPaise?: number;
  outstandingPaise?: number;
  accommodationOutstandingPaise?: number;
  unpaidDepositPaise?: number;
  depositLiabilityPaise?: number;
  collectedDepositPaise?: number;
  entries?: Array<{
    type: LedgerType;
    amountPaise: number;
    createdAt: string;
    refundType: "CHARGE" | "SECURITY_DEPOSIT" | null;
    reason: string | null;
  }>;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerEntry {
  id: string;
  invoiceId: string;
  bookingId: string;
  type: LedgerType;
  amountPaise: number;
  method: string | null;
  reference: string | null;
  notes: string | null;
  createdById: string;
  createdAt: string;
}

export function paymentIdempotencyKey() {
  return `manual-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function fetchInvoices(filters?: {
  bookingId?: string;
  propertyId?: string;
  status?: string;
}) {
  const query = new URLSearchParams();
  if (filters?.bookingId) query.set("bookingId", filters.bookingId);
  if (filters?.propertyId) query.set("propertyId", filters.propertyId);
  if (filters?.status) query.set("status", filters.status);
  return apiJson<{ invoices: Invoice[] }>(`/api/admin/invoices?${query}`);
}

export function fetchInvoice(id: string) {
  return apiJson<{ invoice: Invoice }>(`/api/admin/invoices/${id}`);
}

export function createInvoice(bookingId: string, notes?: string, dueDate?: string) {
  return apiJson<{ invoice: Invoice }>("/api/admin/invoices", {
    method: "POST",
    body: JSON.stringify({ bookingId, notes, dueDate }),
  });
}

export function issueInvoice(id: string) {
  return apiJson<{ invoice: Invoice }>(`/api/admin/invoices/${id}/issue`, { method: "POST" });
}

export function cancelInvoice(id: string) {
  return apiJson<{ invoice: Invoice }>(`/api/admin/invoices/${id}/cancel`, { method: "POST" });
}

export function fetchPayments(invoiceId: string) {
  return apiJson<{ entries: LedgerEntry[] }>(`/api/admin/invoices/${invoiceId}/payments`);
}

export function recordPayment(input: {
  invoiceId: string;
  idempotencyKey: string;
  amountPaise: number;
  method?: string;
  reference?: string;
  notes?: string;
}) {
  return apiJson<{ entry: LedgerEntry }>("/api/admin/invoices/payments", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function recordRefund(input: {
  invoiceId: string;
  idempotencyKey: string;
  amountPaise: number;
  method?: string;
  reference?: string;
  notes?: string;
  refundKind?: "CHARGE" | "SECURITY_DEPOSIT";
}) {
  return apiJson<{ entry: LedgerEntry }>("/api/admin/invoices/refunds", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchCustomerInvoices() {
  return apiJson<{ invoices: Invoice[] }>("/api/customer/invoices");
}

export function fetchOwnerInvoices() {
  return apiJson<{
    invoices: Invoice[];
    totals: {
      invoicedPaise: number;
      collectedPaise: number;
      refundedPaise: number;
      outstandingPaise: number;
    };
  }>("/api/owner/invoices");
}
