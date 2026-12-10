// Production Settings: zone/locality configuration derived from stored properties,
// and a read-only view of the server-defined roles and permissions.
// Nothing here is stored in the browser; the only write is the existing
// PATCH /api/admin/properties/:id for a single property's zone.
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  ChevronsUpDown,
  Eye,
  Lock,
  Plus,
  UserRound,
  type LucideIcon,
  Map as MapIcon,
  MapPin,
  Minus,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import type { Role } from "@/features/auth/api";
import {
  Chip,
  IconAction,
  KpiGrid,
  LoadState,
  OpsDialog,
  OpsHeader,
  OpsSelect,
  OpsTable,
  RowActions,
  humanize,
  type Column,
  type Kpi,
} from "@/features/operations/ops-kit";
import { listAdminProperties, updateAdminProperty, type AdminProperty } from "./properties-api";
import {
  listPermissionDefinitions,
  listUsers,
  updateUser,
  type ManagedUser,
  type PermissionDefinition,
} from "./users-api";
import { cleanValue, valueKey } from "./value-combobox";

/* ---------------- zone model (pure) ---------------- */

interface ZoneGroup {
  key: string;
  zone: string;
  localities: string[];
  properties: AdminProperty[];
}

interface LocalityGroup {
  key: string;
  locality: string;
  zones: string[];
  properties: AdminProperty[];
}

/** Groups by a normalised field; the display name is the most common spelling. */
function groupBy(properties: AdminProperty[], field: "zone" | "locality") {
  const map = new Map<string, AdminProperty[]>();
  for (const p of properties) {
    const k = valueKey(p[field] ?? "");
    if (!k) continue;
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return [...map.entries()]
    .map(([key, list]) => ({ key, name: mostCommon(list.map((p) => cleanValue(p[field]))), list }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function groupZones(properties: AdminProperty[]): ZoneGroup[] {
  return groupBy(properties, "zone").map(({ key, name, list }) => ({
    key,
    zone: name,
    localities: groupBy(list, "locality").map((l) => l.name),
    properties: [...list].sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

export function groupLocalities(properties: AdminProperty[]): LocalityGroup[] {
  return groupBy(properties, "locality").map(({ key, name, list }) => ({
    key,
    locality: name,
    zones: groupBy(list, "zone").map((z) => z.name),
    properties: list,
  }));
}

function mostCommon(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
}

function statusChip(p: AdminProperty) {
  if (p.archived) return <Chip tone="muted">Archived</Chip>;
  const tone =
    p.status === "PUBLISHED"
      ? "success"
      : p.status === "REJECTED" || p.status === "DISABLED"
        ? "danger"
        : "warning";
  return <Chip tone={tone}>{humanize(p.status)}</Chip>;
}

/* ---------------- KPI rows (one shape for all three popups) ---------------- */

interface GeoRow {
  key: string;
  name: string;
  zone: string;
  locality: string;
  count: number | null;
  property?: AdminProperty;
}

const geoColumns: Column<GeoRow>[] = [
  { key: "name", label: "Name", render: (r) => <strong>{r.name}</strong>, text: (r) => r.name },
  { key: "zone", label: "Zone", render: (r) => r.zone, text: (r) => r.zone },
  { key: "locality", label: "Locality", render: (r) => r.locality, text: (r) => r.locality },
  {
    key: "count",
    label: "Properties / status",
    render: (r) => (r.property ? statusChip(r.property) : r.count),
  },
];

/* ---------------- page ---------------- */

const PROPERTIES_KEY = ["admin", "properties", "settings-geo"] as const;

export function ProductionSettingsPage() {
  return (
    <div className="ops-x-page st-page">
      <OpsHeader
        title="Settings"
        description="Zone and locality configuration from stored properties, and the access rules enforced by the server."
      />
      <ZoneSection />
      <RolesSection />
    </div>
  );
}

function ZoneSection() {
  const query = useQuery({
    queryKey: PROPERTIES_KEY,
    queryFn: () => listAdminProperties({ includeArchived: true }),
  });
  const [viewKey, setViewKey] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const properties = useMemo(() => query.data ?? [], [query.data]);
  const zones = useMemo(() => groupZones(properties), [properties]);
  const localities = useMemo(() => groupLocalities(properties), [properties]);
  const viewing = zones.find((z) => z.key === viewKey) ?? null;

  const kpis: Kpi<GeoRow>[] = [
    {
      id: "zones",
      label: "Total zones",
      description: "Distinct zones across stored properties (case and spacing ignored).",
      icon: MapIcon,
      rows: zones.map((z) => ({
        key: z.key,
        name: z.zone,
        zone: z.zone,
        locality: z.localities.join(", "),
        count: z.properties.length,
      })),
    },
    {
      id: "localities",
      label: "Total localities",
      description: "Distinct localities across stored properties (case and spacing ignored).",
      icon: MapPin,
      rows: localities.map((l) => ({
        key: l.key,
        name: l.locality,
        zone: l.zones.join(", "),
        locality: l.locality,
        count: l.properties.length,
      })),
    },
    {
      id: "properties",
      label: "Total properties",
      description: "All stored properties, including archived ones.",
      icon: Building2,
      rows: properties.map((p) => ({
        key: p.id,
        name: p.name,
        zone: cleanValue(p.zone),
        locality: cleanValue(p.locality),
        count: null,
        property: p,
      })),
    },
  ];

  const columns: Column<ZoneGroup>[] = [
    { key: "zone", label: "Zone", render: (z) => <strong>{z.zone}</strong> },
    {
      key: "localities",
      label: "Associated localities",
      render: (z) => (
        <span className="st-localities">
          {z.localities.map((l) => (
            <Chip key={l} tone="neutral">
              {l}
            </Chip>
          ))}
        </span>
      ),
    },
    { key: "count", label: "Properties", render: (z) => z.properties.length },
    {
      key: "actions",
      label: "Actions",
      render: (z) => (
        <RowActions>
          <IconAction title={`View properties in ${z.zone}`} onClick={() => setViewKey(z.key)}>
            <Eye aria-hidden />
          </IconAction>
        </RowActions>
      ),
    },
  ];

  return (
    <section className="st-section" aria-labelledby="st-zones-title">
      <div className="st-section-head st-head-row">
        <div>
          <h2 id="st-zones-title">
            <MapIcon aria-hidden /> Zone &amp; locality configuration
          </h2>
          <p>Zones and localities are the values stored on each property.</p>
        </div>
        <Button onClick={() => setAdding(true)} disabled={!query.isSuccess || !properties.length}>
          <Plus aria-hidden /> Add zone
        </Button>
      </div>
      {query.isLoading ? (
        <div className="ops-x-empty">Loading zones…</div>
      ) : query.isError ? (
        <LoadState
          label="zones"
          error={(query.error as Error).message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <KpiGrid kpis={kpis} columns={geoColumns} rowKey={(r) => r.key} />
          <OpsTable
            label="Zones"
            columns={columns}
            rows={zones}
            rowKey={(z) => z.key}
            empty="No zones yet. Zones appear once a property is saved with one."
          />
        </>
      )}
      <ZoneDialog
        group={viewing}
        zoneOptions={zones.map((z) => z.zone)}
        onClose={() => setViewKey(null)}
      />
      {adding && (
        <AddZoneDialog properties={properties} zones={zones} onClose={() => setAdding(false)} />
      )}
    </section>
  );
}

function ZoneDialog({
  group,
  zoneOptions,
  onClose,
}: {
  group: ZoneGroup | null;
  zoneOptions: string[];
  onClose: () => void;
}) {
  return (
    <OpsDialog
      open={Boolean(group)}
      onClose={onClose}
      icon={MapIcon}
      wide
      title={group ? `Zone: ${group.zone}` : ""}
      description={
        group
          ? `${group.properties.length} propert${group.properties.length === 1 ? "y" : "ies"} across ${group.localities.length} localit${group.localities.length === 1 ? "y" : "ies"}. Reassigning moves one property to another existing zone.`
          : undefined
      }
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      {group && (
        <OpsTable
          label={`Properties in ${group.zone}`}
          rowKey={(p) => p.id}
          rows={group.properties}
          empty="No properties in this zone."
          columns={[
            { key: "name", label: "Property", render: (p) => <strong>{p.name}</strong> },
            { key: "locality", label: "Locality", render: (p) => cleanValue(p.locality) },
            { key: "status", label: "Status", render: statusChip },
            {
              key: "reassign",
              label: "Reassign zone",
              render: (p) => (
                <ReassignZone property={p} currentKey={group.key} zoneOptions={zoneOptions} />
              ),
            },
          ]}
        />
      )}
    </OpsDialog>
  );
}

function ReassignZone({
  property,
  currentKey,
  zoneOptions,
}: {
  property: AdminProperty;
  currentKey: string;
  zoneOptions: string[];
}) {
  const client = useQueryClient();
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const options = zoneOptions.filter((z) => valueKey(z) !== currentKey);
  const mutation = useMutation({
    mutationFn: (zone: string) => updateAdminProperty(property.id, { zone }),
    onSuccess: async () => {
      setTarget("");
      setError(null);
      await client.invalidateQueries({ queryKey: ["admin", "properties"] });
    },
    onError: (e) => setError((e as Error).message || "Could not reassign the zone."),
  });
  if (!options.length) return <span className="st-muted">No other zones</span>;
  return (
    <div className="st-reassign">
      <OpsSelect
        label={`New zone for ${property.name}`}
        variant="field"
        placeholder="Choose zone"
        value={target}
        onChange={setTarget}
        disabled={mutation.isPending}
        options={options.map((z) => ({ value: z, label: z }))}
      />
      <Button
        size="sm"
        disabled={!target || mutation.isPending}
        onClick={() => mutation.mutate(target)}
      >
        {mutation.isPending ? "Saving…" : "Move"}
      </Button>
      {error && (
        <p role="alert" className="st-error">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------------- add zone (assigns existing properties) ---------------- */

export function validateNewZone(name: string, existing: string[]): string | null {
  const clean = cleanValue(name);
  if (!clean) return "Enter a zone name.";
  if (clean.length < 2) return "Zone needs at least 2 characters.";
  if (clean.length > 50) return "Zone can be at most 50 characters.";
  const dup = existing.find((z) => valueKey(z) === clean.toLowerCase());
  if (dup) return `“${dup}” already exists. Use reassignment from its view instead.`;
  return null;
}

function AddZoneDialog({
  properties,
  zones,
  onClose,
}: {
  properties: AdminProperty[];
  zones: ZoneGroup[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);

  const nameError = validateNewZone(
    name,
    zones.map((z) => z.zone),
  );
  const pickError = selected.length ? null : "Select at least one property.";
  const q = search.trim().toLowerCase();
  const rows = [...properties]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((p) => !q || `${p.name} ${p.zone} ${p.locality}`.toLowerCase().includes(q));
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const save = async () => {
    setAttempted(true);
    if (nameError || pickError || saving) return;
    setSaving(true);
    setError(null);
    const zone = cleanValue(name);
    const ok: string[] = [...done];
    try {
      // One existing PATCH per property; only the zone field is sent.
      for (const id of selected.filter((x) => !done.includes(x))) {
        await updateAdminProperty(id, { zone });
        ok.push(id);
      }
      await client.invalidateQueries({ queryKey: ["admin", "properties"] });
      onClose();
    } catch (e) {
      setDone(ok);
      await client.invalidateQueries({ queryKey: ["admin", "properties"] });
      const left = selected.length - ok.length;
      setError(
        `${(e as Error).message || "Could not save."} ${ok.length} of ${selected.length} saved; ${left} not moved. Retry to continue.`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <OpsDialog
      open
      onClose={saving ? () => {} : onClose}
      icon={Plus}
      title="Add zone"
      description="A zone exists through the properties assigned to it."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : `Create zone${selected.length ? ` (${selected.length})` : ""}`}
          </Button>
        </>
      }
    >
      <div className="st-add-zone">
        <label className="ops-x-field" htmlFor="st-zone-name">
          <span>Zone name *</span>
          <Input
            id="st-zone-name"
            value={name}
            maxLength={60}
            disabled={done.length > 0 || saving}
            aria-invalid={attempted && Boolean(nameError)}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sarjapur"
          />
        </label>
        {attempted && nameError && (
          <p role="alert" className="st-error">
            {nameError}
          </p>
        )}
        <p className="st-callout">
          <AlertTriangle aria-hidden />
          Selected properties move from their current zone to this one when you save. Their locality
          does not change.
        </p>
        <div className="st-pick-head">
          <strong>Assign properties *</strong>
          <span className="st-muted">{selected.length} selected</span>
        </div>
        <Input
          aria-label="Search properties"
          placeholder="Search properties"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="ops-table-wrap ops-x-table st-pick-table">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">Select</th>
                <th scope="col">Property</th>
                <th scope="col">Current zone</th>
                <th scope="col">Locality</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} onClick={() => !saving && toggle(p.id)} className="st-click-row">
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Assign ${p.name}`}
                      checked={selected.includes(p.id)}
                      disabled={saving || done.includes(p.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggle(p.id)}
                    />
                  </td>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td>{cleanValue(p.zone)}</td>
                  <td>{cleanValue(p.locality)}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={4} className="st-muted">
                    No properties match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {attempted && pickError && (
          <p role="alert" className="st-error">
            {pickError}
          </p>
        )}
        {error && (
          <p role="alert" className="st-error">
            {error}
          </p>
        )}
      </div>
    </OpsDialog>
  );
}

/* ---------------- roles & permissions matrix ---------------- */

/**
 * Owner-portal permissions (mirror of backend OWNER_PERMISSION_KEYS). They gate only the
 * owner's own-record routes; the owner portal is read-only, so no write key is supported.
 */
export const OWNER_KEYS = ["properties.read", "inventory.read", "bookings.read", "invoices.read"];

/** Client mirror of backend normalizePermissions: write implies read; property write needs amenity read. */
export function normalizeGrants(keys: string[], known: string[]): string[] {
  const set = new Set<string>();
  for (const k of keys) {
    if (!known.includes(k)) continue;
    set.add(k);
    if (k.endsWith(".write")) set.add(k.replace(/\.write$/, ".read"));
    if (k === "properties.write") set.add("amenities.read");
  }
  return known.filter((k) => set.has(k));
}

/** Client mirror of backend normalizeOwnerPermissions: inventory view lists the owner's properties. */
export function normalizeOwnerGrants(keys: string[]): string[] {
  const set = new Set(keys.filter((k) => OWNER_KEYS.includes(k)));
  if (set.has("inventory.read")) set.add("properties.read");
  return OWNER_KEYS.filter((k) => set.has(k));
}

/** Read grants that another grant forces on. */
export function requiredReads(keys: string[]): Set<string> {
  const req = new Set<string>();
  for (const k of keys) {
    if (k.endsWith(".write")) req.add(k.replace(/\.write$/, ".read"));
    if (k === "properties.write") req.add("amenities.read");
  }
  return req;
}

/** Grants that must also be removed when `key` is switched off. */
export function dependentsOf(key: string, granted: string[], role: "staff" | "owner"): string[] {
  const deps =
    role === "owner"
      ? key === "properties.read"
        ? ["inventory.read"]
        : []
      : key.endsWith(".read")
        ? [
            key.replace(/\.read$/, ".write"),
            ...(key === "amenities.read" ? ["properties.write"] : []),
          ]
        : [];
  return deps.filter((d) => granted.includes(d));
}

function UserPicker({
  label,
  users,
  value,
  onChange,
  loading,
  error,
}: {
  label: string;
  users: ManagedUser[];
  value: string | null;
  onChange: (id: string) => void;
  loading: boolean;
  error: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = users.find((u) => u.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={`Select ${label}`}
          className="vc-trigger st-picker"
          disabled={loading || error || !users.length}
        >
          <span className={cn("vc-value", !current && "vc-placeholder")}>
            {loading
              ? "Loading…"
              : error
                ? "Could not load"
                : !users.length
                  ? "No accounts"
                  : current
                    ? current.name || current.email
                    : `Select ${label}`}
          </span>
          <ChevronsUpDown className="vc-icon" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="vc-content" align="center" side="bottom" avoidCollisions={false}>
        <Command>
          <CommandInput placeholder={`Search ${label}s…`} />
          <CommandList>
            <CommandEmpty>No match.</CommandEmpty>
            <CommandGroup>
              {users.map((u) => (
                <CommandItem
                  key={u.id}
                  value={`${u.name ?? ""} ${u.email} ${u.id}`}
                  onSelect={() => {
                    onChange(u.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn("vc-item-icon", u.id === value ? "opacity-100" : "opacity-0")}
                    aria-hidden
                  />
                  <span className="st-pick-opt">
                    <span>{u.name || u.email}</span>
                    <small>
                      {u.email}
                      {!u.isActive && " · inactive"}
                    </small>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Draft state for one selected account's grants. */
function useGrantDraft(user: ManagedUser | null, normalize: (keys: string[]) => string[]) {
  const saved = user ? normalize(user.permissions) : [];
  const [draft, setDraft] = useState<string[] | null>(null);
  const current = draft ?? saved;
  return {
    saved,
    current,
    dirty: Boolean(user) && current.join() !== saved.join(),
    set: (next: string[]) => setDraft(normalize(next)),
    reset: () => setDraft(null),
  };
}

function RolesSection() {
  const client = useQueryClient();
  const defs = useQuery({
    queryKey: ["admin", "users", "permissions"],
    queryFn: listPermissionDefinitions,
  });
  const staffQ = useQuery({
    queryKey: ["admin", "users", "list", "COMPANY_STAFF"],
    queryFn: () => listUsers({ role: "COMPANY_STAFF" }),
  });
  const ownerQ = useQuery({
    queryKey: ["admin", "users", "list", "PROPERTY_OWNER"],
    queryFn: () => listUsers({ role: "PROPERTY_OWNER" }),
  });
  const byName = (a: ManagedUser, b: ManagedUser) =>
    (a.name ?? a.email).localeCompare(b.name ?? b.email);
  const staff = useMemo(() => [...(staffQ.data?.users ?? [])].sort(byName), [staffQ.data]);
  const owners = useMemo(() => [...(ownerQ.data?.users ?? [])].sort(byName), [ownerQ.data]);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const staffUser = staff.find((u) => u.id === staffId) ?? null;
  const ownerUser = owners.find((u) => u.id === ownerId) ?? null;

  const known = useMemo(() => (defs.data ?? []).map((d) => d.key), [defs.data]);
  const staffDraft = useGrantDraft(staffUser, (k) => normalizeGrants(k, known));
  const ownerDraft = useGrantDraft(ownerUser, normalizeOwnerGrants);
  const dirty = staffDraft.dirty || ownerDraft.dirty;
  const ownerEmpty = Boolean(ownerUser) && ownerDraft.current.length === 0;
  const [status, setStatus] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const saved: string[] = [];
      if (staffDraft.dirty && staffUser) {
        await updateUser(staffUser.id, { permissions: staffDraft.current });
        saved.push(staffUser.name || staffUser.email);
      }
      if (ownerDraft.dirty && ownerUser) {
        await updateUser(ownerUser.id, { permissions: ownerDraft.current });
        saved.push(ownerUser.name || ownerUser.email);
      }
      return saved;
    },
    onSuccess: async (saved) => {
      await client.invalidateQueries({ queryKey: ["admin", "users"] });
      staffDraft.reset();
      ownerDraft.reset();
      setStatus({
        tone: "ok",
        text: `Saved for ${saved.join(" and ")}. Changes apply on their next request.`,
      });
    },
    onError: async (e) => {
      await client.invalidateQueries({ queryKey: ["admin", "users"] });
      setStatus({ tone: "err", text: (e as Error).message || "Could not save permissions." });
    },
  });
  const busy = mutation.isPending;

  const confirmSwitch = (draftDirty: boolean, pick: () => void) => {
    if (draftDirty && !window.confirm("Discard unsaved permission changes for this account?"))
      return;
    pick();
    setStatus(null);
  };

  const toggle = (
    who: "staff" | "owner",
    draft: ReturnType<typeof useGrantDraft>,
    key: string,
    on: boolean,
  ) => {
    setStatus(null);
    if (on) return draft.set([...draft.current, key]);
    const deps = dependentsOf(key, draft.current, who);
    if (deps.length) {
      const names = deps.map((d) => defs.data?.find((x) => x.key === d)?.label ?? d).join(", ");
      if (!window.confirm(`Turning this off also turns off: ${names}. Continue?`)) return;
    }
    draft.set(draft.current.filter((k) => k !== key && !deps.includes(k)));
  };

  const groupStarts = new Set<string>();
  let lastGroup = "";
  for (const d of defs.data ?? []) {
    if (d.group !== lastGroup) groupStarts.add(d.key);
    lastGroup = d.group;
  }

  return (
    <section className="st-section" aria-labelledby="st-roles-title">
      <div className="st-section-head">
        <h2 id="st-roles-title">
          <ShieldCheck aria-hidden /> Roles &amp; permissions
        </h2>
        <p>
          Switches change the selected account's stored permissions; the server applies them on the
          next request. Admin access is implicit.
        </p>
      </div>

      {defs.isLoading ? (
        <div className="ops-x-empty">Loading permissions…</div>
      ) : defs.isError ? (
        <LoadState
          label="permissions"
          error={(defs.error as Error).message}
          onRetry={() => void defs.refetch()}
        />
      ) : (
        <div className="st-pm" role="region" aria-label="Permission matrix">
          <table>
            <colgroup>
              <col className="st-pm-c-module" />
              <col className="st-pm-c-perm" />
              <col className="st-pm-c-role" />
              <col className="st-pm-c-role" />
              <col className="st-pm-c-role" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="st-pm-mod">
                  Module
                </th>
                <th scope="col">Permission</th>
                <th scope="col">
                  <span className="st-pm-role">
                    <ShieldCheck aria-hidden /> Admin
                  </span>
                </th>
                <th scope="col">
                  <span className="st-pm-role">
                    <Briefcase aria-hidden /> Company staff
                  </span>
                </th>
                <th scope="col">
                  <span className="st-pm-role">
                    <Building2 aria-hidden /> Property owner
                  </span>
                </th>
              </tr>
              <tr className="st-pm-pickers">
                <td className="st-pm-mod" />
                <td>Account</td>
                <td>
                  <span className="st-pm-fixed">
                    <Lock aria-hidden /> All admins
                  </span>
                </td>
                <td>
                  <UserPicker
                    label="staff member"
                    users={staff}
                    value={staffId}
                    onChange={(id) =>
                      confirmSwitch(staffDraft.dirty, () => {
                        setStaffId(id);
                        staffDraft.reset();
                      })
                    }
                    loading={staffQ.isLoading}
                    error={staffQ.isError}
                  />
                </td>
                <td>
                  <UserPicker
                    label="owner"
                    users={owners}
                    value={ownerId}
                    onChange={(id) =>
                      confirmSwitch(ownerDraft.dirty, () => {
                        setOwnerId(id);
                        ownerDraft.reset();
                      })
                    }
                    loading={ownerQ.isLoading}
                    error={ownerQ.isError}
                  />
                </td>
              </tr>
            </thead>
            <tbody>
              {(defs.data ?? []).map((d) => {
                const ownerSupported = OWNER_KEYS.includes(d.key);
                return (
                  <tr key={d.key} className={groupStarts.has(d.key) ? "st-pm-group" : undefined}>
                    <th scope="row" className="st-pm-mod">
                      {groupStarts.has(d.key) ? d.group : ""}
                    </th>
                    <td className="st-pm-perm">
                      <span className="st-pm-mobile-mod">{d.group}</span>
                      {d.label}
                      <span className="st-pm-kind">
                        {d.key.endsWith(".write") ? "Write" : "Read"}
                      </span>
                    </td>
                    <td>
                      <span className="st-cell" title="Admins hold every permission">
                        <Switch checked disabled aria-label={`Admin: ${d.label} (always on)`} />
                      </span>
                    </td>
                    <td>
                      <span
                        className="st-cell"
                        title={staffUser ? d.label : "Select a staff member"}
                      >
                        <Switch
                          checked={Boolean(staffUser) && staffDraft.current.includes(d.key)}
                          disabled={!staffUser || busy}
                          aria-label={`Company staff: ${d.label} (${d.key})`}
                          onCheckedChange={(v) => toggle("staff", staffDraft, d.key, v)}
                        />
                      </span>
                    </td>
                    <td>
                      <span
                        className="st-cell"
                        title={
                          !ownerSupported
                            ? "Not available in the owner portal"
                            : ownerUser
                              ? `${d.label} (own properties only)`
                              : "Select an owner"
                        }
                      >
                        {ownerSupported ? (
                          <Switch
                            checked={Boolean(ownerUser) && ownerDraft.current.includes(d.key)}
                            disabled={!ownerUser || busy}
                            aria-label={`Property owner: ${d.label} (${d.key})`}
                            onCheckedChange={(v) => toggle("owner", ownerDraft, d.key, v)}
                          />
                        ) : (
                          <span
                            className="st-na"
                            aria-label={`Property owner: ${d.label} (not available)`}
                          >
                            <Lock aria-hidden />
                          </span>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="st-matrix-foot">
        <span className="st-muted">
          Write includes Read · property write includes amenity read · owner availability includes
          owner properties.
          {ownerEmpty && (
            <strong className="st-warn">
              {" "}
              Keep at least one owner permission, or deactivate the account in User management.
            </strong>
          )}
        </span>
        <div className="st-matrix-actions">
          <Button
            variant="outline"
            size="sm"
            disabled={!dirty || busy}
            onClick={() => {
              staffDraft.reset();
              ownerDraft.reset();
              setStatus(null);
            }}
          >
            Reset changes
          </Button>
          <Button
            size="sm"
            disabled={!dirty || busy || ownerEmpty}
            onClick={() => mutation.mutate()}
          >
            {busy ? "Saving…" : "Save permissions"}
          </Button>
        </div>
      </div>
      {status && (
        <p
          role={status.tone === "err" ? "alert" : "status"}
          className={status.tone === "err" ? "st-error" : "st-ok"}
        >
          {status.text}
        </p>
      )}
      <p className="st-note">
        <Lock aria-hidden className="st-lock" /> Admin switches are always on: admin access is
        implicit and cannot be reduced, so administrators can never be locked out. Owner switches
        cover only the four read-only owner portal sections and always stay limited to the owner's
        own properties. Dashboard and reports are not controlled by these switches.
      </p>
    </section>
  );
}

interface PermissionGroup {
  group: string;
  read?: PermissionDefinition | undefined;
  write?: PermissionDefinition | undefined;
}

export function groupPermissions(defs: PermissionDefinition[]): PermissionGroup[] {
  const order: string[] = [];
  const map = new Map<string, PermissionGroup>();
  for (const d of defs) {
    if (!map.has(d.group)) {
      map.set(d.group, { group: d.group });
      order.push(d.group);
    }
    const g = map.get(d.group)!;
    if (d.key.endsWith(".read")) g.read = d;
    else if (d.key.endsWith(".write")) g.write = d;
  }
  return order.map((k) => map.get(k)!);
}
