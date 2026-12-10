import { RefreshCw, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PROPERTY_STATUSES,
  type AdminPropertyFilters,
  type PropertyStatus,
} from "./properties-api";

const ALL = "__all__";
const STATUS_LABELS: Record<PropertyStatus, string> = {
  DRAFT: "Draft",
  REVIEW: "In review",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  DISABLED: "Disabled",
};

function FilterSelect({
  label,
  value,
  allLabel,
  options,
  onChange,
}: {
  label: string;
  value: string;
  allLabel: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="property-filter">
      <span>{label}</span>
      <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)}>
        <SelectTrigger
          aria-label={`Filter by ${label.toLowerCase()}`}
          className="property-filter-trigger"
        >
          <SelectValue placeholder={allLabel} />
        </SelectTrigger>
        <SelectContent
          position="popper"
          side="bottom"
          align="start"
          sideOffset={6}
          avoidCollisions={false}
          className="property-filter-menu"
        >
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function PropertyFilterBar({
  filters,
  onChange,
  onRefresh,
  localities,
  zones,
}: {
  filters: AdminPropertyFilters;
  onChange: (filters: AdminPropertyFilters) => void;
  onRefresh: () => void;
  localities: string[];
  zones: string[];
}) {
  const active = Boolean(
    filters.q?.trim() ||
    filters.status ||
    filters.locality ||
    filters.zone ||
    filters.includeArchived,
  );
  return (
    <div className="property-filter-bar">
      <div className="property-filter property-filter-search">
        <span>Search</span>
        <label>
          <Search size={16} aria-hidden />
          <Input
            aria-label="Search properties"
            placeholder="Name, locality, landmark or zone"
            value={filters.q ?? ""}
            onChange={(e) => onChange({ ...filters, q: e.target.value })}
          />
        </label>
      </div>
      <FilterSelect
        label="Status"
        allLabel="All statuses"
        value={filters.status ?? ""}
        options={PROPERTY_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
        onChange={(v) => onChange({ ...filters, status: v as PropertyStatus | "" })}
      />
      <FilterSelect
        label="Locality"
        allLabel="All localities"
        value={filters.locality ?? ""}
        options={localities.map((l) => ({ value: l, label: l }))}
        onChange={(v) => onChange({ ...filters, locality: v })}
      />
      <FilterSelect
        label="Zone"
        allLabel="All zones"
        value={filters.zone ?? ""}
        options={zones.map((z) => ({ value: z, label: z }))}
        onChange={(v) => onChange({ ...filters, zone: v })}
      />
      <div className="property-filter-actions">
        <Button
          type="button"
          variant="outline"
          size="icon"
          title="Clear all filters"
          aria-label="Clear all filters"
          disabled={!active}
          onClick={() =>
            onChange({ q: "", status: "", locality: "", zone: "", includeArchived: false })
          }
        >
          <RotateCcw />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          title="Refresh properties"
          aria-label="Refresh properties"
          onClick={onRefresh}
        >
          <RefreshCw />
        </Button>
      </div>
    </div>
  );
}
