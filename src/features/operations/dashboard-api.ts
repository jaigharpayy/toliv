import { apiJson } from "@/features/admin/auth-api";

export interface DashboardMetrics {
  properties: number;
  publishedProperties: number;
  units: number;
  totalCapacity: number;
  availableCapacity: number;
  occupiedCapacity: number;
  blockedCapacity: number;
  reservedCapacity: number;
  occupancyPercent: number;
  enquiries: number;
  newEnquiries: number;
  followUpDue: number;
  quotes: number;
  issuedQuotes: number;
  bookings: number;
  confirmedBookings: number;
  checkedIn: number;
  upcomingCheckIns: number;
  upcomingCheckOuts: number;
  cancelledBookings: number;
  completedBookings: number;
  invoices: number;
  invoicedPaise: number;
  collectedPaise: number;
  refundedPaise: number;
  outstandingPaise: number;
}

export interface OwnerDashboardMetrics {
  properties: number;
  units: number;
  totalCapacity: number;
  occupiedCapacity: number;
  availableCapacity: number;
  occupancyPercent: number;
  activeBookings: number;
  upcomingCheckIns: number;
  upcomingCheckOuts: number;
}

export function fetchDashboard() {
  return apiJson<DashboardMetrics>("/api/admin/dashboard");
}

export function fetchOwnerDashboard() {
  return apiJson<OwnerDashboardMetrics>("/api/owner/dashboard");
}

export interface ReportFilters {
  from?: string;
  to?: string;
  propertyId?: string;
}

function reportQuery(base: string, filters?: ReportFilters) {
  const query = new URLSearchParams();
  if (filters?.from) query.set("from", filters.from);
  if (filters?.to) query.set("to", filters.to);
  if (filters?.propertyId) query.set("propertyId", filters.propertyId);
  return `${base}?${query}`;
}

export function fetchBookingReport(filters?: ReportFilters) {
  return apiJson<{ bookings: unknown[] }>(reportQuery("/api/admin/reports/bookings", filters));
}

export function fetchRevenueReport(filters?: ReportFilters) {
  return apiJson<{
    invoices: unknown[];
    totalInvoiced: number;
    totalCollected: number;
    totalRefunded: number;
    outstanding: number;
  }>(reportQuery("/api/admin/reports/revenue", filters));
}

export function fetchEnquiryReport(filters?: ReportFilters) {
  return apiJson<{
    enquiries: unknown[];
    byStage: Record<string, number>;
    byChannel: Record<string, number>;
    total: number;
  }>(reportQuery("/api/admin/reports/enquiries", filters));
}

export function fetchPaymentReport(filters?: ReportFilters) {
  return apiJson<{
    entries: unknown[];
    totalPayments: number;
    totalRefunds: number;
  }>(reportQuery("/api/admin/reports/payments", filters));
}
