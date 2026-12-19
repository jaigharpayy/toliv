// Shared presentation for the Admin/Staff operations pages (inventory, enquiries, quotes,
// invoices, bookings). Layout only: every value shown here is passed in by the page from
// records it already loaded, so KPIs and their drill-down tables always reconcile.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Gauge,
  Hash,
  IndianRupee,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Search,
  type LucideIcon,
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

/* ---------- formatting ---------- */

export const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);

/** Local calendar date as YYYY-MM-DD. */
export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Formats a date-only (YYYY-MM-DD) or ISO timestamp value; null/empty shows an em dash. */
export function fmtDate(value: string | null | undefined, withTime = false) {
  if (!value) return "—";
  const date = value.length <= 10 ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime && value.length > 10 ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export const nightsBetween = (from: string, to: string) =>
  Math.max(
    0,
    Math.round(
      (new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000,
    ),
  );

export const humanize = (value: string) =>
  value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");

/* ---------- status chip ---------- */

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "muted";

export function Chip({
  tone,
  children,
  title,
}: {
  tone: Tone;
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className={`ops-chip ops-chip-${tone}`} title={title}>
      {children}
    </span>
  );
}

/* ---------- page header ---------- */

export function OpsHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="ops-x-head">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="ops-x-head-actions">{actions}</div>}
    </div>
  );
}

/* ---------- table ---------- */

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  /** Plain-text value used by KPI popup search. */
  text?: (row: T) => string;
}

export function OpsTable<T>({
  columns,
  rows,
  rowKey,
  empty,
  label,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: ReactNode;
  label: string;
  onRowClick?: (row: T) => void;
}) {
  if (!rows.length) return <div className="ops-x-empty">{empty}</div>;
  return (
    <div className="ops-table-wrap ops-x-table" tabIndex={0} aria-label={label}>
      <table className="ops-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={onRowClick ? "cursor-pointer" : undefined}
            >
              {columns.map((c) => (
                <td key={c.key}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RowActions({ children }: { children: ReactNode }) {
  return <div className="ops-x-actions">{children}</div>;
}

export function IconAction({
  title,
  onClick,
  children,
  disabled,
  tone,
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  tone?: "danger";
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={tone === "danger" ? "ops-x-danger" : undefined}
    >
      {children}
    </Button>
  );
}

/* ---------- KPIs with record-level popups ---------- */

export interface Kpi<T> {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  rows: T[];
  /** Money KPI: value is the sum of this amount over `rows`. */
  amount?: (row: T) => number;
  /** Quantity KPI (e.g. beds): value is the sum of this number over `rows`. */
  quantity?: { label: string; of: (row: T) => number };
}

export function kpiValue<T>(kpi: Kpi<T>) {
  if (kpi.amount) return kpi.rows.reduce((s, r) => s + kpi.amount!(r), 0);
  if (kpi.quantity) return kpi.rows.reduce((s, r) => s + kpi.quantity!.of(r), 0);
  return kpi.rows.length;
}

export function KpiGrid<T>({
  kpis,
  columns,
  rowKey,
}: {
  kpis: Kpi<T>[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = kpis.find((k) => k.id === openId) ?? null;
  return (
    <>
      <div className="admin-kpi-grid ops-x-kpis" style={{ ["--kpi-count" as string]: kpis.length }}>
        {kpis.map((k) => {
          const value = kpiValue(k);
          return (
            <button
              type="button"
              key={k.id}
              className="admin-kpi-card"
              title={k.description}
              aria-haspopup="dialog"
              onClick={() => setOpenId(k.id)}
            >
              <k.icon className="admin-kpi-icon" aria-hidden />
              <strong className="admin-kpi-value">
                {k.amount ? inr(value) : value.toLocaleString("en-IN")}
              </strong>
              <span className="admin-kpi-label">{k.label}</span>
            </button>
          );
        })}
      </div>
      <KpiDialog kpi={open} columns={columns} rowKey={rowKey} onClose={() => setOpenId(null)} />
    </>
  );
}

function KpiDialog<T>({
  kpi,
  columns,
  rowKey,
  onClose,
}: {
  kpi: Kpi<T> | null;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  useEffect(() => setQuery(""), [kpi?.id]);
  const allColumns = useMemo<Column<T>[]>(() => {
    if (!kpi) return columns;
    if (kpi.amount)
      return [
        ...columns,
        { key: "__amount", label: "Contribution", render: (r) => inr(kpi.amount!(r)) },
      ];
    if (kpi.quantity)
      return [
        ...columns,
        { key: "__qty", label: kpi.quantity.label, render: (r) => kpi.quantity!.of(r) },
      ];
    return columns;
  }, [kpi, columns]);
  const rows = useMemo(() => {
    if (!kpi) return [];
    const q = query.trim().toLowerCase();
    if (!q) return kpi.rows;
    return kpi.rows.filter((r) =>
      columns.some((c) => (c.text?.(r) ?? "").toLowerCase().includes(q)),
    );
  }, [kpi, query, columns]);
  const Icon = kpi?.icon ?? Gauge;
  const value = kpi ? kpiValue(kpi) : 0;
  return (
    <Dialog open={!!kpi} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="admin-kpi-dialog">
        <DialogHeader className="admin-kpi-dialog-head">
          <span className="admin-kpi-dialog-icon">
            <Icon size={20} aria-hidden />
          </span>
          <div>
            <DialogTitle>{kpi?.label}</DialogTitle>
            <DialogDescription>{kpi?.description}</DialogDescription>
          </div>
        </DialogHeader>
        <SummaryCards
          items={[
            ...(kpi?.amount
              ? [{ icon: IndianRupee, label: "Total", value: inr(value) }]
              : kpi?.quantity
                ? [{ icon: Hash, label: kpi.quantity.label, value: value.toLocaleString("en-IN") }]
                : []),
            {
              icon: ListChecks,
              label: "Records",
              value: (kpi?.rows.length ?? 0).toLocaleString("en-IN"),
            },
          ]}
        />
        {kpi && kpi.rows.length > 0 && (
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
          {!kpi || kpi.rows.length === 0 ? (
            <p className="admin-kpi-dialog-state">No records contribute to this KPI.</p>
          ) : rows.length === 0 ? (
            <p className="admin-kpi-dialog-state">No records match “{query.trim()}”.</p>
          ) : (
            <div className="admin-kpi-table-scroll">
              <table className="admin-kpi-table">
                <thead>
                  <tr>
                    {allColumns.map((c) => (
                      <th key={c.key} scope="col">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={rowKey(r)}>
                      {allColumns.map((c) => (
                        <td key={c.key}>{c.render(r)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {kpi && kpi.rows.length > 0 && (
          <div className="admin-kpi-dialog-foot">
            <span>
              Showing {rows.length} of {kpi.rows.length}
            </span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- summary cards ---------- */

export function SummaryCards({
  items,
}: {
  items: Array<{ icon: LucideIcon; label: string; value: ReactNode; text?: boolean }>;
}) {
  return (
    <div className="admin-kpi-summary ops-x-summary" style={{ ["--cols" as string]: items.length }}>
      {items.map((item) => (
        <div key={item.label} className="admin-kpi-summary-card">
          <item.icon size={18} aria-hidden />
          <span>{item.label}</span>
          <strong className={item.text ? "is-text" : undefined}>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

/* ---------- Radix select ---------- */

const ALL = "__all__";

export function OpsSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
  placeholder,
  disabled,
  variant = "filter",
  id,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  /** Adds an "all" option that maps to the empty value (filters). */
  allLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  variant?: "filter" | "field";
  id?: string;
}) {
  const select = (
    <Select
      value={allLabel ? value || ALL : value}
      onValueChange={(v) => onChange(v === ALL ? "" : v)}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        aria-label={variant === "filter" ? `Filter by ${label.toLowerCase()}` : label}
        className="property-filter-trigger"
      >
        <SelectValue placeholder={placeholder ?? allLabel ?? "Select"} />
      </SelectTrigger>
      <SelectContent
        position="popper"
        side="bottom"
        align="start"
        sideOffset={6}
        avoidCollisions={false}
        className="property-filter-menu ops-x-menu"
      >
        {allLabel && <SelectItem value={ALL}>{allLabel}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  if (variant === "field")
    return (
      <div className="ops-x-field">
        <span>{label}</span>
        {select}
      </div>
    );
  return (
    <div className="property-filter">
      <span>{label}</span>
      {select}
    </div>
  );
}

/* ---------- filter bar ---------- */

export function FilterBar({
  search,
  onSearch,
  placeholder,
  children,
  active,
  onClear,
  onRefresh,
  refreshing,
  shown,
  total,
  noun,
}: {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  children?: ReactNode;
  active: boolean;
  onClear: () => void;
  onRefresh: () => void;
  refreshing?: boolean;
  shown: number;
  total: number;
  noun: string;
}) {
  const filterCount = Array.isArray(children) ? children.filter(Boolean).length : children ? 1 : 0;
  return (
    <div className="ops-x-filters">
      <div
        className="property-filter-bar ops-x-filter-bar"
        style={{ ["--filters" as string]: filterCount }}
      >
        <div className="property-filter property-filter-search">
          <span>Search</span>
          <label>
            <Search size={16} aria-hidden />
            <Input
              aria-label={`Search ${noun}`}
              placeholder={placeholder}
              value={search}
              onChange={(e) => onSearch(e.target.value)}
            />
          </label>
        </div>
        {children}
        <div className="property-filter-actions">
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Clear all filters"
            aria-label="Clear all filters"
            disabled={!active}
            onClick={onClear}
          >
            <RotateCcw />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            title={`Refresh ${noun}`}
            aria-label={`Refresh ${noun}`}
            disabled={refreshing}
            onClick={onRefresh}
          >
            <RefreshCw className={refreshing ? "animate-spin" : undefined} />
          </Button>
        </div>
      </div>
      <p className="ops-x-count" role="status">
        Showing {shown.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} {noun}
        {active ? " (filtered)" : ""}
      </p>
    </div>
  );
}

/* ---------- dialog with fixed header/footer and scrolling body ---------- */

export function OpsDialog({
  open,
  onClose,
  title,
  description,
  icon: Icon,
  wide,
  children,
  footer,
  printable,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  wide?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  printable?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={`ops-dialog ops-x-dialog${wide ? " ops-dialog-wide" : ""}${printable ? " ops-print-area" : ""}`}
      >
        <DialogHeader className="ops-x-dialog-head">
          {Icon && (
            <span className="admin-kpi-dialog-icon">
              <Icon size={20} aria-hidden />
            </span>
          )}
          <div>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className={description ? undefined : "sr-only"}>
              {description ?? "Record details"}
            </DialogDescription>
          </div>
        </DialogHeader>
        <div className="ops-editor-body ops-x-dialog-body">{children}</div>
        {footer && <div className="ops-editor-footer ops-x-dialog-foot">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- structured detail section ---------- */

export function DetailSection({
  title,
  icon: Icon,
  rows,
  children,
}: {
  title: string;
  icon: LucideIcon;
  rows?: Array<[string, ReactNode] | false | null | undefined>;
  children?: ReactNode;
}) {
  const visible = (rows ?? []).filter(Boolean) as Array<[string, ReactNode]>;
  return (
    <section className="pv-section ops-x-section">
      <h3>
        <Icon aria-hidden />
        {title}
      </h3>
      {visible.length > 0 && (
        <table className="pv-table">
          <tbody>
            {visible.map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {children}
    </section>
  );
}

export function FormField({
  label,
  children,
  wide,
  hint,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  hint?: ReactNode;
}) {
  return (
    <label className={`ops-x-field${wide ? " is-wide" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function LoadState({
  error,
  onRetry,
  label,
}: {
  error?: string | undefined;
  onRetry: () => void;
  label: string;
}) {
  if (!error)
    return (
      <p className="ops-x-state" role="status">
        Loading {label}…
      </p>
    );
  return (
    <div className="ops-x-state ops-x-state-error" role="alert">
      <p>
        Couldn’t load {label}: {error}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/* ---------- single-select record table (radio rows) ---------- */

export function SelectTable<T>({
  rows,
  columns,
  rowKey,
  selectedId,
  onSelect,
  loading,
  error,
  onRetry,
  emptyText,
  noun,
  pageSize = 5,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  selectedId: string;
  onSelect: (id: string) => void;
  loading: boolean;
  error?: string | undefined;
  onRetry: () => void;
  emptyText: string;
  noun: string;
  pageSize?: number;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const q = query.trim().toLowerCase();
  const matched = q
    ? rows.filter((r) => columns.some((c) => (c.text?.(r) ?? "").toLowerCase().includes(q)))
    : rows;
  const pages = Math.max(1, Math.ceil(matched.length / pageSize));
  const current = Math.min(page, pages);
  const visible = matched.slice((current - 1) * pageSize, current * pageSize);
  useEffect(() => setPage(1), [q]);

  if (loading)
    return (
      <p className="ops-x-state" role="status">
        Loading eligible {noun}…
      </p>
    );
  if (error)
    return (
      <div className="ops-x-state ops-x-state-error" role="alert">
        <p>
          Couldn’t load eligible {noun}: {error}
        </p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  if (!rows.length) return <p className="ops-x-state">{emptyText}</p>;
  return (
    <div className="ops-x-select">
      <label className="admin-kpi-dialog-search">
        <Search size={16} aria-hidden />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${noun} (optional)`}
          aria-label={`Search ${noun}`}
        />
      </label>
      {matched.length === 0 ? (
        <p className="ops-x-state">
          No {noun} match “{query.trim()}”.
        </p>
      ) : (
        <div
          className="admin-kpi-table-scroll ops-x-select-table"
          role="radiogroup"
          aria-label={`Eligible ${noun}`}
        >
          <table className="admin-kpi-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Select</span>
                </th>
                {columns.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const id = rowKey(r);
                const checked = id === selectedId;
                return (
                  <tr
                    key={id}
                    className={checked ? "is-selected" : undefined}
                    onClick={() => onSelect(id)}
                  >
                    <td>
                      <input
                        type="radio"
                        name={`select-${noun}`}
                        checked={checked}
                        onChange={() => onSelect(id)}
                        aria-label={`Select ${columns[0]?.text?.(r) ?? id}`}
                      />
                    </td>
                    {columns.map((c) => (
                      <td key={c.key}>{c.render(r)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="admin-kpi-dialog-foot">
        <span>
          {matched.length
            ? `Showing ${(current - 1) * pageSize + 1}–${Math.min(current * pageSize, matched.length)} of ${matched.length}`
            : "Showing 0"}
          {q ? ` (filtered from ${rows.length})` : ""}
        </span>
        {pages > 1 && (
          <div>
            <Button
              variant="outline"
              size="sm"
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </Button>
            <span>
              {current} / {pages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={current >= pages}
              onClick={() => setPage(current + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
