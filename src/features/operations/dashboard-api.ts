import { apiJson } from "@/features/admin/auth-api";

export type DashboardSectionId =
  "today" | "inventory" | "users" | "enquiries" | "ownerEnquiries" | "quotes" | "bookings" | "finance";
export type DashboardValueKind = "count" | "capacity" | "percent" | "money";

export interface DashboardMetric {
  id: string;
  section: DashboardSectionId;
  label: string;
  icon: string;
  kind: DashboardValueKind;
  description: string;
  value: number;
  detail: string | null;
}

export interface DashboardSummary {
  date: string;
  timezone: string;
  metrics: DashboardMetric[];
}

export interface DashboardColumn {
  key: string;
  label: string;
  kind: "text" | "status" | "number" | "money" | "date" | "datetime";
}

export interface DashboardDrilldown {
  id: string;
  label: string;
  kind: DashboardValueKind;
  description: string;
  date: string;
  value: number;
  detail: string | null;
  recordCount: number;
  columns: DashboardColumn[];
  matched: number;
  page: number;
  pages: number;
  pageSize: number;
  rows: Array<Record<string, string | number | null>>;
}

export interface OwnerDashboardMetrics {
  properties: number;
  units: number;
  totalCapacity: number;
  /** Null when the owner does not hold bookings.read. */
  occupiedCapacity: number | null;
  availableCapacity: number | null;
  occupancyPercent: number | null;
  activeBookings: number | null;
  upcomingCheckIns: number | null;
  upcomingCheckOuts: number | null;
}

export function fetchDashboard() {
  return apiJson<DashboardSummary>("/api/admin/dashboard");
}

export function fetchDashboardMetric(
  metricId: string,
  params: { q?: string; page?: number; pageSize?: number } = {},
) {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  return apiJson<DashboardDrilldown>(
    `/api/admin/dashboard/metrics/${encodeURIComponent(metricId)}?${query}`,
  );
}

export function fetchOwnerDashboard() {
  return apiJson<OwnerDashboardMetrics>("/api/owner/dashboard");
}

export interface ReportFilters {
  from?: string;
  to?: string;
  propertyId?: string;
  zone?: string;
  locality?: string;
  status?: string;
  dateBasis?: "invoice" | "transaction";
}

function reportQuery(base: string, filters?: ReportFilters) {
  const query = new URLSearchParams();
  if (filters?.from) query.set("from", filters.from);
  if (filters?.to) query.set("to", filters.to);
  if (filters?.propertyId) query.set("propertyId", filters.propertyId);
  if (filters?.zone) query.set("zone", filters.zone);
  if (filters?.locality) query.set("locality", filters.locality);
  if (filters?.status) query.set("status", filters.status);
  if (filters?.dateBasis) query.set("dateBasis", filters.dateBasis);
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
    outstanding: number | null;
    accommodationBilled: number;
    depositsBilled: number;
    chargeRefunds: number;
    depositRefunds: number;
    netCollected: number;
    dateBasis: "invoice" | "transaction";
  }>(reportQuery("/api/admin/reports/revenue", filters));
}

export function fetchQuoteReport(filters?: ReportFilters) {
  return apiJson<{ quotes: unknown[] }>(reportQuery("/api/admin/reports/quotes", filters));
}
export function fetchOccupancyReport(filters?: ReportFilters) {
  return apiJson<{
    units: unknown[];
    capacity: number;
    held: number;
    available: number;
    from: string;
    to: string;
  }>(reportQuery("/api/admin/reports/occupancy", filters));
}
export function fetchCustomerReport(filters?: ReportFilters) {
  return apiJson<{ customers: unknown[] }>(reportQuery("/api/admin/reports/customers", filters));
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
