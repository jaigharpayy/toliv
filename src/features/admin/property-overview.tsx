import { useEffect, useState, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BedDouble,
  Building2,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Globe,
  Hash,
  KeyRound,
  ListChecks,
  Search,
  TriangleAlert,
  Users,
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
import { apiJson } from "./auth-api";

type Icon = ComponentType<{ className?: string; size?: number; "aria-hidden"?: boolean }>;
const ICONS: Record<string, Icon> = { Building2, Globe, BedDouble, Users, KeyRound, TriangleAlert };

export interface PropertyOverviewRow {
  id: string;
  owner: string | null;
  configuredRooms: number;
  totalCapacity: number;
  /** null: no sellable rooms (unconfigured, unpublished or inactive). */
  availableCapacity: number | null;
}
interface OverviewMetric {
  id: string;
  label: string;
  icon: string;
  description: string;
  value: number;
}
interface Overview {
  date: string;
  metrics: OverviewMetric[];
  properties: PropertyOverviewRow[];
}
interface MetricDetail {
  id: string;
  label: string;
  kind: "count" | "capacity";
  value: number;
  recordCount: number;
  columns: Array<{ key: string; label: string; kind: "text" | "status" | "number" }>;
  matched: number;
  page: number;
  pages: number;
  pageSize: number;
  rows: Array<Record<string, string | number | null>>;
}

export function usePropertyOverview(enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "properties", "overview"],
    queryFn: () => apiJson<Overview>("/api/admin/properties/overview"),
    enabled,
  });
}

function fetchMetric(id: string, q: string, page: number) {
  const params = new URLSearchParams({ page: String(page), pageSize: "25" });
  if (q) params.set("q", q);
  return apiJson<MetricDetail>(
    `/api/admin/properties/overview/metrics/${encodeURIComponent(id)}?${params}`,
  );
}

const fmt = (v: string | number | null, kind: string) =>
  v === null || v === ""
    ? "—"
    : kind === "number" && typeof v === "number"
      ? v.toLocaleString("en-IN")
      : kind === "status"
        ? String(v).replaceAll("_", " ").toLowerCase()
        : String(v);

function MetricDialog({ metric, onClose }: { metric: OverviewMetric | null; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{
    data?: MetricDetail | undefined;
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
    fetchMetric(metric.id, search, page)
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
  const MetricIcon = metric ? (ICONS[metric.icon] ?? Gauge) : Gauge;
  const TotalIcon = metric?.id === "properties.capacity" ? Users : Hash;

  return (
    <Dialog open={!!metric} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="admin-kpi-dialog">
        <DialogHeader className="admin-kpi-dialog-head">
          <span className="admin-kpi-dialog-icon">
            <MetricIcon size={20} aria-hidden />
          </span>
          <div>
            <DialogTitle>{metric?.label}</DialogTitle>
            <DialogDescription>{metric?.description}</DialogDescription>
          </div>
        </DialogHeader>

        <div className="admin-kpi-summary" data-count={2}>
          <div className="admin-kpi-summary-card">
            <TotalIcon size={18} aria-hidden />
            <span>{metric?.id === "properties.capacity" ? "Places" : "Total"}</span>
            <strong>{(data?.value ?? metric?.value ?? 0).toLocaleString("en-IN")}</strong>
          </div>
          <div className="admin-kpi-summary-card">
            <ListChecks size={18} aria-hidden />
            <span>Records</span>
            <strong>{data ? data.recordCount.toLocaleString("en-IN") : "…"}</strong>
          </div>
        </div>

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
                        <td key={c.key}>
                          {c.kind === "status" && row[c.key] ? (
                            <span className="admin-kpi-status">
                              {fmt(row[c.key] ?? null, c.kind)}
                            </span>
                          ) : (
                            fmt(row[c.key] ?? null, c.kind)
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

export function PropertyKpis({ overview }: { overview: Overview | undefined }) {
  const [selected, setSelected] = useState<OverviewMetric | null>(null);
  if (!overview) return null;
  return (
    <>
      <div className="admin-kpi-grid property-kpi-grid">
        {overview.metrics.map((m) => {
          const MetricIcon = ICONS[m.icon] ?? Gauge;
          return (
            <button
              type="button"
              key={m.id}
              className="admin-kpi-card"
              onClick={() => setSelected(m)}
              title={m.description}
              aria-haspopup="dialog"
            >
              <MetricIcon className="admin-kpi-icon" aria-hidden />
              <strong className="admin-kpi-value">{m.value.toLocaleString("en-IN")}</strong>
              <span className="admin-kpi-label">{m.label}</span>
            </button>
          );
        })}
      </div>
      <MetricDialog metric={selected} onClose={() => setSelected(null)} />
    </>
  );
}
