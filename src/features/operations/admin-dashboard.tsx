import { useEffect, useMemo, useState, type ComponentType } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  Banknote,
  BedDouble,
  BellRing,
  BookOpenCheck,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CircleSlash,
  DoorOpen,
  FileCheck,
  FileClock,
  FileMinus,
  FilePen,
  FileQuestion,
  FileText,
  FileWarning,
  FileX,
  Files,
  Gauge,
  Hash,
  IndianRupee,
  Info,
  ListChecks,
  Globe,
  Hourglass,
  House,
  IdCard,
  Inbox,
  KeyRound,
  LogIn,
  LogOut,
  MessagesSquare,
  Percent,
  PhoneCall,
  ReceiptText,
  Replace,
  Search,
  ShieldCheck,
  TimerOff,
  TriangleAlert,
  Undo2,
  UserCheck,
  UserRound,
  Users,
  Vault,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  fetchDashboard,
  fetchDashboardMetric,
  type DashboardColumn,
  type DashboardDrilldown,
  type DashboardMetric,
  type DashboardSectionId,
  type DashboardSummary,
  type DashboardValueKind,
} from "./dashboard-api";

type Icon = ComponentType<{ className?: string; size?: number; "aria-hidden"?: boolean }>;

const ICONS: Record<string, Icon> = {
  BadgeCheck,
  Ban,
  Banknote,
  BedDouble,
  BellRing,
  BookOpenCheck,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX,
  CircleSlash,
  DoorOpen,
  FileCheck,
  FileClock,
  FileMinus,
  FilePen,
  FileQuestion,
  FileText,
  FileWarning,
  FileX,
  Files,
  Globe,
  Hourglass,
  House,
  IdCard,
  Inbox,
  KeyRound,
  LogIn,
  LogOut,
  MessagesSquare,
  Percent,
  PhoneCall,
  ReceiptText,
  Replace,
  ShieldCheck,
  TimerOff,
  TriangleAlert,
  Undo2,
  UserCheck,
  UserRound,
  Users,
  Vault,
  Wallet,
};

const SECTIONS: Array<{ id: DashboardSectionId; title: string; icon: Icon }> = [
  { id: "today", title: "Today's Operations", icon: CalendarClock },
  { id: "inventory", title: "Properties & Inventory", icon: Building2 },
  { id: "users", title: "Users & Accounts", icon: Users },
  { id: "enquiries", title: "Enquiries", icon: Inbox },
  { id: "ownerEnquiries", title: "Owner Enquiries", icon: MessagesSquare },
  { id: "quotes", title: "Quotations", icon: FileText },
  { id: "bookings", title: "Bookings", icon: CalendarCheck },
  { id: "finance", title: "Finance", icon: CircleDollarSign },
];

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
const dateOnly = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });

function formatValue(kind: DashboardValueKind, value: number) {
  if (kind === "money") return inr(value);
  if (kind === "percent") return `${value}%`;
  return value.toLocaleString("en-IN");
}

function formatCell(column: DashboardColumn, value: string | number | null) {
  if (value === null || value === "") return "—";
  switch (column.kind) {
    case "money":
      return inr(Number(value));
    case "number":
      return Number(value).toLocaleString("en-IN");
    case "datetime":
      return dateTime.format(new Date(String(value)));
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(String(value))
        ? dateOnly.format(new Date(`${value}T00:00:00Z`))
        : String(value);
    case "status":
      return String(value).replaceAll("_", " ").toLowerCase();
    default:
      return String(value);
  }
}

const TOTAL_ICONS: Record<DashboardValueKind, Icon> = {
  count: Hash,
  money: IndianRupee,
  capacity: Users,
  percent: Percent,
};
const TOTAL_LABELS: Record<DashboardValueKind, string> = {
  count: "Total",
  money: "Total amount",
  capacity: "Places",
  percent: "Rate",
};

const PAGE_SIZE = 25;

function MetricDialog({
  metric,
  onClose,
}: {
  metric: DashboardMetric | null;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{
    data?: DashboardDrilldown | undefined;
    error?: string | undefined;
    loading: boolean;
  }>({ loading: false });

  useEffect(() => {
    setQuery("");
    setSearch("");
    setPage(1);
  }, [metric?.id]);
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => {
    if (!metric) return;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    fetchDashboardMetric(metric.id, { ...(search ? { q: search } : {}), page, pageSize: PAGE_SIZE })
      .then((data) => live && setState({ data, loading: false }))
      .catch(
        (e: unknown) =>
          live &&
          setState({
            loading: false,
            error: e instanceof Error ? e.message : "Unable to load records",
          }),
      );
    return () => {
      live = false;
    };
  }, [metric, search, page]);

  const data = state.data?.id === metric?.id ? state.data : undefined;
  const Icon = metric ? (ICONS[metric.icon] ?? Gauge) : Gauge;

  return (
    <Dialog open={!!metric} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="admin-kpi-dialog">
        <DialogHeader className="admin-kpi-dialog-head">
          <span className="admin-kpi-dialog-icon">
            <Icon size={20} aria-hidden />
          </span>
          <div>
            <DialogTitle>{metric?.label}</DialogTitle>
            <DialogDescription>{metric?.description}</DialogDescription>
          </div>
        </DialogHeader>

        {(() => {
          const kind = data?.kind ?? metric?.kind ?? "count";
          const value = data?.value ?? metric?.value;
          const detail = data?.detail ?? metric?.detail;
          const TotalIcon = TOTAL_ICONS[kind];
          const cards: Array<{
            key: string;
            icon: Icon;
            label: string;
            value: string;
            small?: boolean;
          }> = [
            {
              key: "total",
              icon: TotalIcon,
              label: TOTAL_LABELS[kind],
              value: value === undefined ? "…" : formatValue(kind, value),
            },
            {
              key: "records",
              icon: ListChecks,
              label: "Records",
              value: data ? data.recordCount.toLocaleString("en-IN") : "…",
            },
            ...(detail
              ? [{ key: "basis", icon: Info, label: "Basis", value: detail, small: true }]
              : []),
          ];
          return (
            <div className="admin-kpi-summary" data-count={cards.length}>
              {cards.map((c) => (
                <div key={c.key} className="admin-kpi-summary-card">
                  <c.icon size={18} aria-hidden />
                  <span>{c.label}</span>
                  <strong className={c.small ? "is-text" : undefined}>{c.value}</strong>
                </div>
              ))}
            </div>
          );
        })()}

        {data && data.recordCount > 0 && (
          <label className="admin-kpi-dialog-search">
            <Search size={16} aria-hidden />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search these records"
              aria-label="Search records"
            />
          </label>
        )}

        <div className="admin-kpi-dialog-body">
          {state.error ? (
            <p className="admin-kpi-dialog-state admin-kpi-dialog-error" role="alert">
              {state.error}
            </p>
          ) : !data ? (
            <p className="admin-kpi-dialog-state">Loading records…</p>
          ) : data.recordCount === 0 ? (
            <p className="admin-kpi-dialog-state">No records contribute to this KPI.</p>
          ) : data.matched === 0 ? (
            <p className="admin-kpi-dialog-state">No records match “{search}”.</p>
          ) : (
            <div className={`admin-kpi-table-scroll${state.loading ? " is-loading" : ""}`}>
              <table className="admin-kpi-table">
                <thead>
                  <tr>
                    {data.columns.map((c) => (
                      <th key={c.key} scope="col">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, i) => (
                    <tr key={i}>
                      {data.columns.map((c) => (
                        <td
                          key={c.key}
                          className={
                            c.kind === "money" && Number(row[c.key]) < 0 ? "is-negative" : undefined
                          }
                        >
                          {c.kind === "status" && row[c.key] ? (
                            <span className="admin-kpi-status">
                              {formatCell(c, row[c.key] ?? null)}
                            </span>
                          ) : (
                            formatCell(c, row[c.key] ?? null)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {data && data.matched > 0 && (
          <div className="admin-kpi-dialog-foot">
            <span>
              Showing {(data.page - 1) * data.pageSize + 1}–
              {Math.min(data.page * data.pageSize, data.matched)} of {data.matched}
              {search ? ` matching (${data.recordCount} total)` : ""}
            </span>
            {data.pages > 1 && (
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.page <= 1 || state.loading}
                  onClick={() => setPage((p) => p - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={16} />
                </Button>
                <span>
                  {data.page} / {data.pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.page >= data.pages || state.loading}
                  onClick={() => setPage((p) => p + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function AdminDashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<DashboardMetric | null>(null);

  useEffect(() => {
    fetchDashboard()
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load dashboard"));
  }, []);

  const sections = useMemo(
    () =>
      SECTIONS.map((s) => ({
        ...s,
        metrics: data?.metrics.filter((m) => m.section === s.id) ?? [],
      })).filter((s) => s.metrics.length),
    [data],
  );

  return (
    <>
      <div className="ops-page-head admin-dashboard-head">
        <div>
          <small className="ops-eyebrow">OPERATIONS DASHBOARD</small>
          <h1>Overview</h1>
          <p className="text-muted-foreground text-sm">
            {data
              ? `Live figures from stored records · ${dateOnly.format(new Date(`${data.date}T00:00:00Z`))} (IST)`
              : "Live figures from stored records."}
          </p>
        </div>
        <Button asChild>
          <Link to="/admin/enquiries">
            Open inbox <ArrowRight />
          </Link>
        </Button>
      </div>

      {error ? (
        <p className="admin-dashboard-message text-destructive" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p className="admin-dashboard-message">Loading dashboard…</p>
      ) : (
        <div className="admin-dashboard-sections">
          {sections.map((section) => (
            <section
              key={section.id}
              className="ops-card admin-dashboard-section"
              aria-labelledby={`dash-${section.id}`}
            >
              <h2 id={`dash-${section.id}`} className="admin-dashboard-section-title">
                <section.icon size={18} aria-hidden />
                {section.title}
              </h2>
              <div className="admin-kpi-grid">
                {section.metrics.map((m) => {
                  const Icon = ICONS[m.icon] ?? Gauge;
                  return (
                    <button
                      type="button"
                      key={m.id}
                      className="admin-kpi-card"
                      onClick={() => setSelected(m)}
                      title={m.description}
                      aria-haspopup="dialog"
                    >
                      <Icon className="admin-kpi-icon" aria-hidden />
                      <strong className="admin-kpi-value">{formatValue(m.kind, m.value)}</strong>
                      <span className="admin-kpi-label">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <MetricDialog metric={selected} onClose={() => setSelected(null)} />
    </>
  );
}
