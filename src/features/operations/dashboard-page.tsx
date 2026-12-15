import { type ElementType, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BedDouble,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  FileCheck2,
  IndianRupee,
  ListFilter,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiJson } from "@/features/admin/auth-api";
import {
  fetchBookingReport,
  fetchCustomerReport,
  fetchEnquiryReport,
  fetchOccupancyReport,
  fetchQuoteReport,
  fetchRevenueReport,
  type ReportFilters,
} from "./dashboard-api";
export { ActualInvoicesPage } from "./invoices-page";

type Tab = "finance" | "inventory" | "enquiries" | "quotes" | "bookings" | "customers";
type Row = Record<string, unknown>;
type ReportData = {
  invoices?: Row[];
  units?: Row[];
  enquiries?: Row[];
  quotes?: Row[];
  bookings?: Row[];
  customers?: Row[];
  accommodationBilled?: number;
  depositsBilled?: number;
  totalCollected?: number;
  netCollected?: number;
  capacity?: number;
  held?: number;
  available?: number;
  total?: number;
  withQuote?: number;
  withBooking?: number;
};
type FilterOptions = {
  properties: { id: string; name: string }[];
  zones: string[];
  localities: string[];
};
const money = (p: unknown) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(p ?? 0) / 100);
const date = (v: unknown) => {
  if (!v) return "—";
  const d = new Date(String(v));
  return Number.isNaN(d.getTime())
    ? String(v)
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      }).format(d);
};
const day = (v: unknown) =>
  v
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(
        new Date(`${String(v)}T00:00:00+05:30`),
      )
    : "—";
const status = (v: unknown) => (
  <span className="inline-flex rounded-full bg-muted px-2 py-1 text-xs font-medium">
    {String(v ?? "Unknown").replaceAll("_", " ")}
  </span>
);
const escapeCsv = (v: unknown) => {
  const s = /^[=+\-@]/.test(String(v ?? "")) ? `'${String(v ?? "")}` : String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
function exportCsv(name: string, columns: readonly Column[], rows: Row[]) {
  const body = [
    columns.map((c) => c.label),
    ...rows.map((r) => columns.map((c) => (c.csv ? c.csv(r[c.key]) : r[c.key]))),
  ]
    .map((r) => r.map(escapeCsv).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
type Column = {
  key: string;
  label: string;
  render?: (v: unknown, row: Row) => React.ReactNode;
  csv?: (v: unknown) => string | number;
};
const tabs: { id: Tab; label: string; icon: typeof BarChart3 }[] = [
  { id: "finance", label: "Finance", icon: IndianRupee },
  { id: "inventory", label: "Inventory", icon: BedDouble },
  { id: "enquiries", label: "Enquiries", icon: BriefcaseBusiness },
  { id: "quotes", label: "Quotes", icon: FileCheck2 },
  { id: "bookings", label: "Bookings", icon: BookOpenCheck },
  { id: "customers", label: "Customers", icon: Users },
];
const cols: Record<Tab, Column[]> = {
  finance: [
    { key: "number", label: "Invoice No." },
    { key: "booking", label: "Booking No." },
    { key: "customer", label: "Customer" },
    { key: "property", label: "Property" },
    {
      key: "accommodationPaise",
      label: "Accommodation",
      render: (v) => money(v),
      csv: (v) => money(v),
    },
    { key: "depositPaise", label: "Deposit", render: (v) => money(v), csv: (v) => money(v) },
    {
      key: "grossCollectedPaise",
      label: "Collected",
      render: (v) => money(v),
      csv: (v) => money(v),
    },
    { key: "refundedPaise", label: "Refunded", render: (v) => money(v), csv: (v) => money(v) },
    {
      key: "netCollectedPaise",
      label: "Net Collection",
      render: (v) => money(v),
      csv: (v) => money(v),
    },
    { key: "status", label: "Status", render: (v) => status(v) },
  ],
  inventory: [
    { key: "property", label: "Property" },
    { key: "unit", label: "Room" },
    { key: "roomType", label: "Room Type" },
    { key: "capacity", label: "Capacity" },
    { key: "reservedQuantity", label: "Reserved" },
    { key: "occupiedQuantity", label: "Occupied" },
    { key: "blockedQuantity", label: "Blocked" },
    { key: "availableQuantity", label: "Available" },
  ],
  enquiries: [
    { key: "customer", label: "Customer" },
    { key: "property", label: "Property" },
    { key: "zone", label: "Zone" },
    { key: "channel", label: "Channel", render: (v) => status(v) },
    { key: "assignedStaff", label: "Assigned Staff" },
    { key: "stage", label: "Stage", render: (v) => status(v) },
    { key: "createdAt", label: "Created Date", render: (v) => date(v), csv: date },
  ],
  quotes: [
    { key: "number", label: "Quote No." },
    { key: "customer", label: "Customer" },
    { key: "property", label: "Property" },
    { key: "room", label: "Room" },
    { key: "amountPaise", label: "Amount", render: (v) => money(v), csv: (v) => money(v) },
    { key: "validUntil", label: "Validity", render: (v) => day(v), csv: day },
    { key: "status", label: "Status", render: (v) => status(v) },
  ],
  bookings: [
    { key: "number", label: "Booking No." },
    { key: "guestName", label: "Customer" },
    { key: "property", label: "Property" },
    { key: "unit", label: "Room" },
    { key: "checkIn", label: "Check-in", render: (v) => day(v), csv: day },
    { key: "checkOut", label: "Check-out", render: (v) => day(v), csv: day },
    { key: "guests", label: "Guests" },
    {
      key: "pricing",
      label: "Amount",
      render: (v) => money((v as { grandTotal?: number } | undefined)?.grandTotal),
      csv: (v) => money((v as { grandTotal?: number } | undefined)?.grandTotal),
    },
    { key: "status", label: "Status", render: (v) => status(v) },
  ],
  customers: [
    { key: "name", label: "Customer Name" },
    { key: "email", label: "Email" },
    { key: "createdAt", label: "Registration Date", render: (v) => date(v), csv: date },
    { key: "enquiries", label: "Enquiries" },
    { key: "quotes", label: "Quotations" },
    { key: "bookings", label: "Bookings" },
  ],
};
const records = (tab: Tab, data: ReportData | null): Row[] =>
  data
    ? (data.invoices ??
      data.units ??
      data.enquiries ??
      data.quotes ??
      data.bookings ??
      data.customers ??
      [])
    : [];
function removeReportFilter(filters: ReportFilters, key: keyof ReportFilters): ReportFilters {
  const { [key]: _removed, ...rest } = filters;
  return rest;
}

export function ActualReportsPage() {
  const [tab, setTab] = useState<Tab>("finance");
  const [filters, setFilters] = useState<ReportFilters>({ dateBasis: "invoice" });
  const [data, setData] = useState<ReportData | null>(null);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    properties: [],
    zones: [],
    localities: [],
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [popup, setPopup] = useState<{ title: string; rows: Row[] } | null>(null);
  useEffect(() => {
    apiJson<FilterOptions>("/api/admin/reports/filters")
      .then(setFilterOptions)
      .catch(() => undefined);
  }, []);
  const load = () => {
    setLoading(true);
    setError("");
    const fn =
      tab === "finance"
        ? fetchRevenueReport
        : tab === "inventory"
          ? fetchOccupancyReport
          : tab === "enquiries"
            ? fetchEnquiryReport
            : tab === "quotes"
              ? fetchQuoteReport
              : tab === "bookings"
                ? fetchBookingReport
                : fetchCustomerReport;
    fn(filters)
      .then((r) => setData(r as ReportData))
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load report."))
      .finally(() => setLoading(false));
  };
  useEffect(load, [tab, filters]);
  const rows = useMemo(() => records(tab, data), [tab, data]);
  const columns = cols[tab];
  const kpis: [string, number | undefined, ElementType][] =
    tab === "finance"
      ? [
          ["Accommodation billed", data?.accommodationBilled, IndianRupee],
          ["Deposits billed", data?.depositsBilled, IndianRupee],
          ["Gross collections", data?.totalCollected, IndianRupee],
          ["Net collections", data?.netCollected, IndianRupee],
        ]
      : tab === "inventory"
        ? [
            ["Capacity", data?.capacity, BedDouble],
            ["Held", data?.held, CalendarDays],
            ["Available", data?.available, ListFilter],
          ]
        : tab === "enquiries"
          ? [
              ["Enquiries", data?.total, BriefcaseBusiness],
              ["With quotations", data?.withQuote, FileCheck2],
              ["With bookings", data?.withBooking, BookOpenCheck],
            ]
          : [
              [
                tab === "quotes" ? "Quotations" : tab === "bookings" ? "Bookings" : "Customers",
                rows.length,
                tab === "quotes" ? FileCheck2 : tab === "bookings" ? BookOpenCheck : Users,
              ],
            ];
  return (
    <section className="ops-card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1>Reports</h1>
          <p>Operational reports from persisted records.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading}>
            Refresh
          </Button>
          <Button
            onClick={() => exportCsv(`toliv-${tab}-report.csv`, columns, rows)}
            disabled={loading}
          >
            Export CSV
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
        {tabs.map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            variant={tab === id ? "default" : "outline"}
            className="gap-2"
            onClick={() => setTab(id)}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <label className="text-xs font-medium">
          From Date
          <Input
            type="date"
            value={filters.from ?? ""}
            onChange={(e) =>
              setFilters(
                e.target.value
                  ? { ...filters, from: e.target.value }
                  : removeReportFilter(filters, "from"),
              )
            }
          />
        </label>
        <label className="text-xs font-medium">
          To Date
          <Input
            type="date"
            value={filters.to ?? ""}
            onChange={(e) =>
              setFilters(
                e.target.value
                  ? { ...filters, to: e.target.value }
                  : removeReportFilter(filters, "to"),
              )
            }
          />
        </label>
        <label className="text-xs font-medium">
          Zone
          <Select
            value={filters.zone ?? "all"}
            onValueChange={(v) =>
              setFilters(
                v === "all" ? removeReportFilter(filters, "zone") : { ...filters, zone: v },
              )
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="All zones" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All zones</SelectItem>
              {filterOptions.zones.map((v: string) => (
                <SelectItem value={v} key={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="text-xs font-medium">
          Locality
          <Select
            value={filters.locality ?? "all"}
            onValueChange={(v) =>
              setFilters(
                v === "all" ? removeReportFilter(filters, "locality") : { ...filters, locality: v },
              )
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="All localities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All localities</SelectItem>
              {filterOptions.localities.map((v: string) => (
                <SelectItem value={v} key={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="text-xs font-medium">
          Property
          <Select
            value={filters.propertyId ?? "all"}
            onValueChange={(v) =>
              setFilters(
                v === "all"
                  ? removeReportFilter(filters, "propertyId")
                  : { ...filters, propertyId: v },
              )
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="All properties" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All properties</SelectItem>
              {filterOptions.properties.map((p) => (
                <SelectItem value={p.id} key={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        {tab === "finance" ? (
          <label className="text-xs font-medium">
            Date Basis
            <Select
              value={filters.dateBasis ?? "invoice"}
              onValueChange={(v) =>
                setFilters({ ...filters, dateBasis: v as "invoice" | "transaction" })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="invoice">Invoice date</SelectItem>
                <SelectItem value="transaction">Payment/refund date</SelectItem>
              </SelectContent>
            </Select>
          </label>
        ) : (
          <label className="text-xs font-medium">
            Status
            <Select
              value={filters.status ?? "all"}
              onValueChange={(v) =>
                setFilters(
                  v === "all" ? removeReportFilter(filters, "status") : { ...filters, status: v },
                )
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(tab === "quotes"
                  ? [
                      "DRAFT",
                      "ISSUED",
                      "ACCEPTED",
                      "REJECTED",
                      "CANCELLED",
                      "EXPIRED",
                      "SUPERSEDED",
                    ]
                  : tab === "bookings"
                    ? ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "EXTENDED"]
                    : tab === "enquiries"
                      ? [
                          "NEW",
                          "QUALIFIED",
                          "QUOTE",
                          "FOLLOW_UP",
                          "CONFIRMED",
                          "CHECKED_IN",
                          "CHECKED_OUT",
                          "LOST",
                        ]
                      : []
                ).map((v) => (
                  <SelectItem value={v} key={v}>
                    {v.replaceAll("_", " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        )}
      </div>
      <div className="flex justify-end">
        <Button variant="ghost" onClick={() => setFilters({ dateBasis: "invoice" })}>
          Clear Filters
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(([label, value, Icon]) => (
          <button
            type="button"
            key={String(label)}
            className="rounded-lg border p-4 text-center transition hover:border-primary"
            onClick={() => setPopup({ title: String(label), rows })}
          >
            <Icon className="mx-auto mb-2 h-5 w-5 text-primary" />
            <span className="block text-sm text-muted-foreground">{label}</span>
            <strong className="mt-1 block text-xl">
              {tab === "finance" ? money(value) : Number(value ?? 0)}
            </strong>
          </button>
        ))}
      </div>
      {error ? (
        <div className="ops-feedback error" role="alert">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={load}>
            Retry
          </Button>
        </div>
      ) : loading ? (
        <p role="status">Loading report…</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[980px] text-center text-sm">
            <thead>
              <tr className="border-b bg-muted/40">
                {columns.map((c) => (
                  <th className="whitespace-nowrap p-3 font-medium" key={c.key}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr
                  className="border-b last:border-0"
                  key={String(row["id"] ?? row["number"] ?? i)}
                >
                  {columns.map((c) => (
                    <td className="whitespace-nowrap p-3" key={c.key}>
                      {c.render ? c.render(row[c.key], row) : String(row[c.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="py-8 text-center text-muted-foreground">
              No records match the selected filters.
            </p>
          )}
        </div>
      )}
      <Dialog open={Boolean(popup)} onOpenChange={(open) => !open && setPopup(null)}>
        <DialogContent className="max-h-[85vh] max-w-5xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>{popup?.title}</DialogTitle>
            <DialogDescription>{popup?.rows.length ?? 0} contributing records</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[800px] text-center text-sm">
              <thead>
                <tr className="sticky top-0 border-b bg-background">
                  {columns.map((c) => (
                    <th className="whitespace-nowrap p-3" key={c.key}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(popup?.rows ?? []).map((row, i) => (
                  <tr className="border-b" key={String(row["id"] ?? row["number"] ?? i)}>
                    {columns.map((c) => (
                      <td className="whitespace-nowrap p-3" key={c.key}>
                        {c.render ? c.render(row[c.key], row) : String(row[c.key] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {popup && !popup.rows.length && (
              <p className="p-8 text-center text-muted-foreground">No contributing records.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
