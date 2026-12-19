import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  BedDouble,
  BedSingle,
  ConciergeBell,
  Home,
  Sofa,
  User,
  CalendarX2,
  CircleCheck,
  History,
  DoorOpen,
  Hotel,
  Lock,
  Pencil,
  Plus,
  Search,
  Power,
  Trash2,
  Users,
  CalendarClock,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { iso } from "@/features/explore/inventory";
import { apiJson } from "@/features/admin/auth-api";
import { ROOM_OPTION_LABELS, type RoomOption } from "@/features/admin/properties-api";
import {
  archiveBlock,
  createBlock,
  createUnit,
  createUnitsBulk,
  deleteUnit,
  fetchUnitBlockHistory,
  fetchInventory,
  inventoryPath,
  updateUnit,
  type AvailabilityStatus,
  type CalendarCell,
  type InventoryResponse,
  type BlockHistoryEntry,
  type InventoryUnit,
  type StaffRef,
  type UnitBlock,
  type UnitKind,
} from "./api";
import { fetchBookings, type Booking } from "./bookings-api";
import {
  Chip,
  FilterBar,
  FormField,
  IconAction,
  KpiGrid,
  OpsDialog,
  OpsHeader,
  OpsSelect,
  fmtDate,
  inr,
  type Column,
  type Kpi,
  type Tone,
} from "./ops-kit";

/** Days per lazily loaded page (two weeks, which is also the visible width). */
const CHUNK_DAYS = 14;
/**
 * The scrollable timeline spans this many pages either side of the From date (about a
 * year). Only the page in view and one page either side are rendered and loaded; the rest
 * of the timeline is empty spacer, so scrolling never shifts columns or re-anchors.
 */
const RANGE_PAGES = 26;
/** Pages that leave the window are evicted from the query cache shortly after. */
const PAGE_GC_MS = 30_000;
/** Moves a YYYY-MM-DD date by whole days in local time (no UTC drift). */
const shiftDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return iso(d);
};
const toPaise = (value: string) => (value === "" ? null : Math.round(Number(value) * 100));
const fromPaise = (value: number | null | undefined) =>
  value == null ? "" : (value / 100).toFixed(2).replace(/\.00$/, "");
const STATUS_STYLE: Record<AvailabilityStatus, string> = {
  AVAILABLE: "bg-emerald-100 text-emerald-900",
  PARTIAL: "bg-amber-100 text-amber-900",
  FULL: "bg-rose-100 text-rose-900",
  INACTIVE: "bg-muted text-muted-foreground",
};
const STATUS_LABEL: Record<AvailabilityStatus, string> = {
  AVAILABLE: "Fully available",
  PARTIAL: "Partly blocked",
  FULL: "Full / blocked",
  INACTIVE: "Not for sale",
};
const KIND_LABEL: Record<UnitKind, string> = { ROOM: "Room", BED: "Bed pool" };

interface PropertyOption {
  id: string;
  name: string;
  locality: string;
  roomOptions: RoomOption[];
  monthlyMin?: number | null;
  monthlyMax?: number | null;
}

/** How one unit's capacity is used on one date. Sums always equal the unit's capacity. */
interface Usage {
  capacity: number;
  available: number;
  reserved: number;
  occupied: number;
  blocked: number;
  /** Bookings + blocks when they cannot be told apart (owner view). */
  allocated: number;
  notForSale: number;
}

/**
 * Splits the server's allocation for a date into manual blocks and bookings, using the same
 * rule as the inventory service (an allocation covers from ≤ date < to). Availability itself
 * always comes from the server; this only labels what holds the allocated beds.
 */
function usageOn(
  unit: InventoryUnit,
  cell: CalendarCell | undefined,
  inHouse: Booking[] | null,
): Usage {
  const capacity = unit.capacity;
  if (!cell || cell.status === "INACTIVE")
    return {
      capacity,
      available: 0,
      reserved: 0,
      occupied: 0,
      blocked: 0,
      allocated: 0,
      notForSale: capacity,
    };
  const allocated = Math.min(capacity, cell.allocatedQuantity);
  if (!unit.blocks)
    return {
      capacity,
      available: cell.availableQuantity,
      reserved: 0,
      occupied: 0,
      blocked: 0,
      allocated,
      notForSale: 0,
    };
  const blocked = Math.min(
    allocated,
    unit.blocks
      .filter(
        (b) => b.state === "BLOCKED" && !b.archived && b.from <= cell.date && b.to > cell.date,
      )
      .reduce((s, b) => s + b.blockedQuantity, 0),
  );
  const booked = allocated - blocked;
  const occupied = inHouse
    ? Math.min(
        booked,
        inHouse
          .filter((b) => b.unitId === unit.id && b.checkIn <= cell.date && b.checkOut > cell.date)
          .reduce((s, b) => s + b.quantity, 0),
      )
    : 0;
  return {
    capacity,
    available: cell.availableQuantity,
    reserved: booked - occupied,
    occupied,
    blocked,
    allocated: 0,
    notForSale: 0,
  };
}

/** Merges week chunks into one unit list; null until any chunk has loaded. */
function mergeChunks(chunks: Array<InventoryResponse | undefined>): InventoryUnit[] | null {
  const loaded = chunks.filter((c): c is InventoryResponse => !!c);
  if (loaded.length === 0) return null;
  const byId = new Map<
    string,
    {
      unit: InventoryUnit;
      cells: Map<string, CalendarCell>;
      blocks: Map<string, UnitBlock> | null;
    }
  >();
  for (const chunk of loaded)
    for (const unit of chunk.units) {
      let entry = byId.get(unit.id);
      if (!entry) {
        entry = { unit, cells: new Map(), blocks: unit.blocks ? new Map() : null };
        byId.set(unit.id, entry);
      } else if (unit.revision > entry.unit.revision) entry.unit = unit;
      for (const cell of unit.calendar) entry.cells.set(cell.date, cell);
      for (const block of unit.blocks ?? []) entry.blocks?.set(block.id, block);
    }
  return [...byId.values()].map(({ unit, cells, blocks }) => {
    const { blocks: _ignored, ...rest } = unit;
    return {
      ...rest,
      ...(blocks ? { blocks: [...blocks.values()] } : {}),
      calendar: [...cells.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
  });
}

/**
 * Room/bed configuration and date availability backed by the units and unit_blocks
 * collections. `owner` scope is read-only and limited to the owner's own properties.
 */
export function InventoryManager({
  scope,
  canEditUnits,
  canEditInventory,
  canDeleteUnits = false,
}: {
  scope: "admin" | "owner";
  canEditUnits: boolean;
  canEditInventory: boolean;
  canDeleteUnits?: boolean;
}) {
  const [propertyId, setPropertyId] = useState("");
  // Timeline position, in pages relative to the From date (`from`). `page` is the page
  // whose first column is at (or just left of) the visible edge.
  const [from, setAnchor] = useState(() => iso(new Date()));
  const [page, setPage] = useState(0);
  const [focusDate, setFocusDate] = useState(from);
  const setFrom = (anchor: string) => {
    setAnchor(anchor);
    setPage(0);
    setFocusDate(anchor);
  };
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollerEl, setScrollerEl] = useState<HTMLDivElement | null>(null);
  const attachScroller = (el: HTMLDivElement | null) => {
    scrollerRef.current = el;
    setScrollerEl(el);
  };
  const [search, setSearch] = useState("");
  const [accommodation, setAccommodation] = useState("");
  const [state, setState] = useState("");
  const [adding, setAdding] = useState(false);
  const properties = useQuery({
    queryKey: ["inventory-properties", scope],
    queryFn: () =>
      apiJson<{ properties: PropertyOption[] }>(
        scope === "owner" ? "/api/owner/properties" : "/api/admin/properties",
      ).then((data) => data.properties),
  });
  const offsets = [page - 1, page, page + 1].filter((k) => k >= -RANGE_PAGES && k <= RANGE_PAGES);
  const chunks = useQueries({
    queries: offsets.map((k) => {
      const path = inventoryPath(scope, {
        propertyId,
        from: shiftDays(from, k * CHUNK_DAYS),
        days: CHUNK_DAYS,
      });
      return {
        queryKey: ["inventory", path],
        queryFn: () => fetchInventory(path),
        gcTime: PAGE_GC_MS,
      };
    }),
  });
  // Loaded pages use the server's dates; pages still loading show their expected dates.
  const dates = [
    ...new Set(
      offsets.flatMap(
        (k, n) =>
          chunks[n]?.data?.dates ??
          Array.from({ length: CHUNK_DAYS }, (_, i) => shiftDays(from, k * CHUNK_DAYS + i)),
      ),
    ),
  ];
  // Empty columns before and after the rendered pages keep every date at a fixed position.
  const leadCols = (offsets[0]! + RANGE_PAGES) * CHUNK_DAYS;
  const trailCols = (RANGE_PAGES - offsets[offsets.length - 1]!) * CHUNK_DAYS;
  const chunkError = chunks.find((q) => q.isError)?.error ?? null;
  const fetching = chunks.some((q) => q.isFetching);
  const refetchAll = () => chunks.forEach((q) => void q.refetch());
  // Merge the loaded chunks into one unit list. Until a property switch finishes loading,
  // the previous unit list stays on screen (cells show as loading) instead of a full reload.
  const lastUnits = useRef<InventoryUnit[] | null>(null);
  const merged = mergeChunks(chunks.map((q) => q.data));
  if (merged) lastUnits.current = merged;
  const units = merged ?? lastUnits.current ?? [];
  const isPending = !merged && !lastUnits.current && !chunkError;
  // In-house guests (checked in, not checked out) distinguish occupied from reserved beds.
  // Read-only and optional: without bookings access the split is reported as reserved.
  const bookings = useQuery({
    queryKey: ["inventory-bookings"],
    queryFn: () => fetchBookings().then((d) => d.bookings ?? []),
    enabled: scope === "admin",
    retry: false,
  });
  const inHouse = bookings.data
    ? bookings.data.filter(
        (b) =>
          b.status === "CHECKED_IN" ||
          (b.status === "EXTENDED" && b.checkedInAt && !b.checkedOutAt),
      )
    : null;
  const selected = properties.data?.find((p) => p.id === propertyId);
  const day0 = dates.includes(focusDate) ? focusDate : from;
  const splitKnown = units.every((u) => u.blocks !== undefined);

  /* ---------- virtual horizontal timeline ---------- */
  const columnWidth = () =>
    scrollerRef.current?.querySelector<HTMLElement>("th[data-date]")?.getBoundingClientRect()
      .width ?? 0;
  // Put the From date at the visible edge on first render and whenever From changes.
  useLayoutEffect(() => {
    const col = columnWidth();
    if (scrollerEl && col) scrollerEl.scrollLeft = RANGE_PAGES * CHUNK_DAYS * col;
  }, [scrollerEl, from]);
  const scrollFrame = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = requestAnimationFrame(() => {
      const el = scrollerRef.current;
      const col = columnWidth();
      if (!el || !col) return;
      // Position is pure arithmetic on scrollLeft: no DOM shifting, so no feedback loop.
      const day = Math.round(el.scrollLeft / col) - RANGE_PAGES * CHUNK_DAYS;
      setFocusDate(shiftDays(from, day));
      setPage(Math.max(-RANGE_PAGES, Math.min(RANGE_PAGES, Math.floor(day / CHUNK_DAYS))));
    });
  };

  const rows = units.map((unit) => ({
    unit,
    usage: usageOn(
      unit,
      unit.calendar.find((c) => c.date === day0),
      inHouse,
    ),
  }));
  type Row = (typeof rows)[number];
  const filtered = rows.filter(
    ({ unit }) =>
      (!accommodation || unit.roomOption === accommodation) &&
      (!state ||
        (state === "active" && unit.isActive) ||
        (state === "inactive" && !unit.isActive) ||
        (state === "unsellable" && !unit.sellable)) &&
      (!search.trim() ||
        `${unit.name} ${unit.property.name} ${unit.property.locality}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())),
  );
  const filtersActive = Boolean(search.trim() || accommodation || state || propertyId);
  const accommodationOptions = Array.from(new Set(units.map((u) => u.roomOption))).map((o) => ({
    value: o,
    label: ROOM_OPTION_LABELS[o] ?? o,
  }));

  const kpiColumns: Column<Row>[] = [
    {
      key: "room",
      label: "Room",
      text: (r) => `${r.unit.name} ${r.unit.property.name}`,
      render: (r) => (
        <>
          <strong>{r.unit.name}</strong>
          <small>{r.unit.property.name}</small>
        </>
      ),
    },
    {
      key: "type",
      label: "Type",
      text: (r) => ROOM_OPTION_LABELS[r.unit.roomOption],
      render: (r) => `${ROOM_OPTION_LABELS[r.unit.roomOption]} · ${KIND_LABEL[r.unit.kind]}`,
    },
    { key: "capacity", label: "Capacity", render: (r) => r.unit.capacity },
    {
      key: "state",
      label: "Status",
      text: (r) => (r.unit.sellable ? "Active" : "Not for sale"),
      render: (r) => <UnitStateChip unit={r.unit} />,
    },
  ];
  const sum = (k: keyof Usage) => rows.reduce((s, r) => s + r.usage[k], 0);
  const qty = (label: string, k: keyof Usage) => ({ label, of: (r: Row) => r.usage[k] });
  const dayLabel = fmtDate(day0);
  const kpis: Kpi<Row>[] = [
    {
      id: "rooms",
      label: "Rooms & bed pools",
      icon: Hotel,
      description: "Configured rooms and bed pools in the current property selection.",
      rows,
    },
    {
      id: "capacity",
      label: "Total beds",
      icon: Users,
      description: "Sum of configured capacity.",
      rows,
      quantity: qty("Beds", "capacity"),
    },
    {
      id: "available",
      label: `Available · ${dayLabel}`,
      icon: CircleCheck,
      description: `Beds free to sell on ${dayLabel} (server availability).`,
      rows: rows.filter((r) => r.usage.available > 0),
      quantity: qty("Available", "available"),
    },
    ...(splitKnown
      ? ([
          {
            id: "reserved",
            label: `Reserved · ${dayLabel}`,
            icon: CalendarClock,
            description: `Beds held by confirmed or extended bookings not yet checked in${inHouse ? "" : " (in-house guests cannot be separated without bookings access)"} on ${dayLabel}.`,
            rows: rows.filter((r) => r.usage.reserved > 0),
            quantity: qty("Reserved", "reserved"),
          },
          ...(inHouse
            ? [
                {
                  id: "occupied",
                  label: `Occupied · ${dayLabel}`,
                  icon: DoorOpen,
                  description: `Beds used by checked-in guests on ${dayLabel}.`,
                  rows: rows.filter((r) => r.usage.occupied > 0),
                  quantity: qty("Occupied", "occupied"),
                },
              ]
            : []),
          {
            id: "blocked",
            label: `Blocked · ${dayLabel}`,
            icon: Lock,
            description: `Beds held by manual blocks (maintenance, offline reservations, closures) on ${dayLabel}.`,
            rows: rows.filter((r) => r.usage.blocked > 0),
            quantity: qty("Blocked", "blocked"),
          },
        ] as Kpi<Row>[])
      : [
          {
            id: "allocated",
            label: `Allocated · ${dayLabel}`,
            icon: Lock,
            description: `Beds held by bookings or blocks on ${dayLabel}.`,
            rows: rows.filter((r) => r.usage.allocated > 0),
            quantity: qty("Allocated", "allocated"),
          },
        ]),
    {
      id: "nfs",
      label: "Not for sale",
      icon: Ban,
      description: "Capacity of inactive rooms or rooms on unpublished/archived properties.",
      rows: rows.filter((r) => r.usage.notForSale > 0),
      quantity: qty("Beds", "notForSale"),
    },
  ];

  return (
    <section className="ops-x-page" aria-labelledby="inventory-title">
      <OpsHeader
        title="Rooms & availability"
        description="Active rooms on published properties are available automatically. Add a block for maintenance, offline reservations or closures."
        actions={
          canEditUnits && (
            <Button
              disabled={!selected}
              title={selected ? `Add rooms to ${selected.name}` : "Select a property first"}
              onClick={() => setAdding(true)}
            >
              <Plus size={16} /> Add rooms
            </Button>
          )
        }
      />
      {units.length > 0 && (
        <>
          <KpiGrid kpis={kpis} columns={kpiColumns} rowKey={(r) => r.unit.id} />
          <p className="ops-x-note">
            {dayLabel}: {sum("capacity")} beds = {sum("available")} available
            {splitKnown
              ? ` + ${sum("reserved")} reserved${inHouse ? ` + ${sum("occupied")} occupied` : ""} + ${sum("blocked")} blocked`
              : ` + ${sum("allocated")} allocated`}
            {` + ${sum("notForSale")} not for sale`}
          </p>
        </>
      )}
      <FilterBar
        search={search}
        onSearch={setSearch}
        placeholder="Room, property or locality"
        active={filtersActive}
        onClear={() => {
          setSearch("");
          setAccommodation("");
          setState("");
          setPropertyId("");
        }}
        onRefresh={() => {
          refetchAll();
          void bookings.refetch();
        }}
        refreshing={fetching}
        shown={filtered.length}
        total={units.length}
        noun="rooms"
      >
        <OpsSelect
          label="Property"
          allLabel={`All ${scope === "owner" ? "my " : ""}properties`}
          value={propertyId}
          onChange={setPropertyId}
          options={(properties.data ?? []).map((p) => ({
            value: p.id,
            label: `${p.name} · ${p.locality}`,
          }))}
        />
        <OpsSelect
          label="Accommodation"
          allLabel="All types"
          value={accommodation}
          onChange={setAccommodation}
          options={accommodationOptions}
        />
        <OpsSelect
          label="Room status"
          allLabel="Any status"
          value={state}
          onChange={setState}
          options={[
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
            { value: "unsellable", label: "Not for sale" },
          ]}
        />
        <label className="property-filter">
          <span>From</span>
          <Input
            className="property-filter-trigger"
            type="date"
            value={from}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
        </label>
      </FilterBar>

      {isPending ? (
        <p className="ops-x-state" role="status">
          Loading inventory…
        </p>
      ) : chunkError && units.length === 0 ? (
        <div role="alert" className="ops-x-state ops-x-state-error">
          <p>Couldn’t load inventory: {chunkError.message}</p>
          <Button variant="outline" size="sm" className="w-fit" onClick={refetchAll}>
            Try again
          </Button>
        </div>
      ) : units.length === 0 ? (
        <p className="ops-x-state">
          No rooms or beds configured{selected ? ` for ${selected.name}` : ""} yet.
        </p>
      ) : (
        <>
          <Legend splitKnown={splitKnown} inHouseKnown={!!inHouse} />
          {chunkError && (
            <div role="alert" className="ops-x-alert">
              Some dates couldn’t load: {chunkError.message}{" "}
              <Button variant="outline" size="sm" onClick={refetchAll}>
                Try again
              </Button>
            </div>
          )}
          {filtered.length === 0 ? (
            <p className="ops-x-state">No rooms match these filters.</p>
          ) : (
            <div
              ref={attachScroller}
              className={`inv-matrix${canEditUnits || canEditInventory ? "" : " no-actions"}`}
              tabIndex={0}
              aria-label="Availability calendar, scroll sideways for earlier or later dates"
              onScroll={onScroll}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col" className="inv-room">
                      Room
                    </th>
                    <th scope="col" className="inv-rent">
                      Rent
                    </th>
                    <Spacer cols={leadCols} head />
                    {dates.map((d) => (
                      <th key={d} scope="col" data-date={d} className="inv-date">
                        {new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", {
                          weekday: "short",
                        })}
                        <small>
                          {d.slice(8)}/{d.slice(5, 7)}
                        </small>
                      </th>
                    ))}
                    <Spacer cols={trailCols} head />
                    {(canEditUnits || canEditInventory) && (
                      <th scope="col" className="inv-actions">
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(({ unit }) => (
                    <UnitRow
                      key={unit.id}
                      unit={unit}
                      dates={dates}
                      leadCols={leadCols}
                      trailCols={trailCols}
                      inHouse={inHouse}
                      canEditUnits={canEditUnits}
                      canEditInventory={canEditInventory}
                      canDeleteUnits={canDeleteUnits}
                      roomOptions={
                        properties.data?.find((p) => p.id === unit.propertyId)?.roomOptions
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {adding && selected && (
        <AddRoomsDialog property={selected} onClose={() => setAdding(false)} />
      )}
    </section>
  );
}

function UnitStateChip({ unit }: { unit: InventoryUnit }) {
  if (!unit.isActive) return <Chip tone="muted">Inactive</Chip>;
  if (!unit.sellable)
    return (
      <Chip tone="warning" title="Property is not published or is archived">
        Not for sale
      </Chip>
    );
  return <Chip tone="success">Active</Chip>;
}

function Legend({ splitKnown, inHouseKnown }: { splitKnown: boolean; inHouseKnown: boolean }) {
  const keys: Array<[string, string]> = splitKnown
    ? [
        ["R", "Reserved"],
        ...(inHouseKnown ? ([["O", "Occupied"]] as Array<[string, string]>) : []),
        ["B", "Blocked"],
      ]
    : [["A", "Allocated"]];
  return (
    <ul className="inv-legend" aria-label="Availability legend">
      {(Object.keys(STATUS_LABEL) as AvailabilityStatus[]).map((status) => (
        <li key={status} className={STATUS_STYLE[status]}>
          {STATUS_LABEL[status]}
        </li>
      ))}
      <li className="ops-chip-neutral">Cell: free / capacity</li>
      {keys.map(([k, label]) => (
        <li key={k} className="ops-chip-neutral">
          <span className="inv-key">{k}</span> {label}
        </li>
      ))}
    </ul>
  );
}

function useInvalidateInventory() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["inventory"] });
}

function UnitRow({
  unit,
  dates,
  leadCols,
  trailCols,
  inHouse,
  canEditUnits,
  canEditInventory,
  canDeleteUnits,
  roomOptions,
}: {
  unit: InventoryUnit;
  dates: string[];
  leadCols: number;
  trailCols: number;
  inHouse: Booking[] | null;
  canEditUnits: boolean;
  canEditInventory: boolean;
  canDeleteUnits: boolean;
  /** Accommodation types the room's property offers; undefined until properties load. */
  roomOptions: RoomOption[] | undefined;
}) {
  const invalidate = useInvalidateInventory();
  const [editing, setEditing] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useMutation({
    mutationFn: (input: { capacity?: number; isActive?: boolean }) =>
      updateUnit(unit.id, { ...input, expectedRevision: unit.revision }),
    onSettled: () => void invalidate(),
  });
  const removeMutation = useMutation({
    mutationFn: () => deleteUnit(unit.id),
    onSuccess: () => {
      setConfirmDelete(false);
      void invalidate();
    },
  });
  const activeBlocks = (unit.blocks ?? []).filter((b) => !b.archived);
  return (
    <tr aria-label={`${unit.name}, ${unit.property.name}`}>
      <th scope="row" className="inv-room">
        <strong className="inv-room-name">
          {unit.name}
          <RoomTypeIcon option={unit.roomOption} />
        </strong>
        <small>
          {unit.property.name} · {unit.property.locality}
        </small>
        {!unit.sellable && (
          <span className="ops-x-chips">
            <UnitStateChip unit={unit} />
          </span>
        )}
        {save.isError && (
          <small role="alert" className="text-destructive">
            {save.error.message}
          </small>
        )}
      </th>
      <td className="inv-rent">
        <strong>{unit.monthlyRent == null ? "Unknown" : `${inr(unit.monthlyRent)}`}</strong>
        <small className="block text-muted-foreground">
          {unit.dailyRate == null
            ? "per bed / month"
            : `per bed / month · ${inr(unit.dailyRate)}/day`}
        </small>
      </td>
      <Spacer cols={leadCols} />
      {dates.map((date) => {
        const cell = unit.calendar.find((c) => c.date === date);
        if (!cell)
          return (
            <td key={date} className="inv-date">
              <span className="inv-cell inv-cell-loading" title={`${date}: loading`}>
                …<span className="sr-only"> Loading</span>
              </span>
            </td>
          );
        const u = usageOn(unit, cell, inHouse);
        const parts = unit.blocks
          ? [
              u.reserved ? `reserved ${u.reserved}` : "",
              u.occupied ? `occupied ${u.occupied}` : "",
              u.blocked ? `blocked ${u.blocked}` : "",
            ]
          : [u.allocated ? `allocated ${u.allocated}` : ""];
        const detail = parts.filter(Boolean).join(", ");
        return (
          <td key={cell.date} className="inv-date">
            <span
              className={`inv-cell ${STATUS_STYLE[cell.status]}`}
              title={`${cell.date}: ${STATUS_LABEL[cell.status]}, ${cell.availableQuantity} of ${cell.capacity} free${detail ? ` (${detail})` : ""}`}
            >
              {cell.status === "INACTIVE" ? "–" : `${cell.availableQuantity}/${cell.capacity}`}
              {cell.status !== "INACTIVE" && detail && (
                <small aria-hidden>
                  {u.reserved > 0 && <span>R{u.reserved}</span>}
                  {u.occupied > 0 && <span>O{u.occupied}</span>}
                  {u.blocked > 0 && <span>B{u.blocked}</span>}
                  {u.allocated > 0 && <span>A{u.allocated}</span>}
                </small>
              )}
              <span className="sr-only">
                {" "}
                {STATUS_LABEL[cell.status]}
                {detail ? `, ${detail}` : ""}
              </span>
            </span>
          </td>
        );
      })}
      <Spacer cols={trailCols} />
      {(canEditUnits || canEditInventory) && (
        <td className="inv-actions">
          <div className="ops-x-actions">
            {canEditUnits && (
              <IconAction title={`Edit ${unit.name}`} onClick={() => setEditing(true)}>
                <Pencil />
              </IconAction>
            )}
            {canEditInventory && (
              <IconAction
                title={`Block dates for ${unit.name}${activeBlocks.length ? ` (${activeBlocks.length} active)` : ""}`}
                onClick={() => setBlocking(true)}
              >
                <CalendarX2 />
              </IconAction>
            )}
            {canEditUnits && (
              <IconAction
                title={unit.isActive ? `Deactivate ${unit.name}` : `Activate ${unit.name}`}
                disabled={save.isPending}
                onClick={() => save.mutate({ isActive: !unit.isActive })}
              >
                <Power className={unit.isActive ? "text-emerald-600" : undefined} />
              </IconAction>
            )}
            {canDeleteUnits && (
              <IconAction
                title={`Delete ${unit.name}`}
                tone="danger"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 />
              </IconAction>
            )}
          </div>
          {editing && (
            <EditUnitDialog
              unit={unit}
              roomOptions={roomOptions}
              onClose={() => setEditing(false)}
            />
          )}
          {blocking && <BlocksDialog unit={unit} onClose={() => setBlocking(false)} />}
          {confirmDelete && (
            <DeleteUnitDialog
              unit={unit}
              mutation={removeMutation}
              onClose={() => setConfirmDelete(false)}
            />
          )}
        </td>
      )}
    </tr>
  );
}

/* ---------- add rooms ---------- */

function AddRoomsDialog({ property, onClose }: { property: PropertyOption; onClose: () => void }) {
  const [bulk, setBulk] = useState(false);
  const formId = bulk ? "inv-bulk-form" : "inv-unit-form";
  const [pending, setPending] = useState(false);
  const [disabled, setDisabled] = useState(false);
  return (
    <OpsDialog
      open
      onClose={onClose}
      wide
      icon={BedDouble}
      title={`Add rooms · ${property.name}`}
      description={`${property.locality}. New active rooms on a published property become available immediately.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" form={formId} disabled={pending || disabled}>
            {pending ? (bulk ? "Creating…" : "Adding…") : bulk ? "Create rooms" : "Add room"}
          </Button>
        </>
      }
    >
      <div className="ops-x-tabs" role="group" aria-label="Creation mode">
        <button type="button" aria-pressed={!bulk} onClick={() => setBulk(false)}>
          Single room
        </button>
        <button type="button" aria-pressed={bulk} onClick={() => setBulk(true)}>
          Bulk add rooms
        </button>
      </div>
      {bulk ? (
        <BulkUnitForm
          property={property}
          formId={formId}
          onState={(p, d) => {
            setPending(p);
            setDisabled(d);
          }}
        />
      ) : (
        <UnitForm
          property={property}
          formId={formId}
          onState={(p) => {
            setPending(p);
            setDisabled(false);
          }}
        />
      )}
    </OpsDialog>
  );
}

function GuidanceNotes({ property, outside }: { property: PropertyOption; outside: boolean }) {
  return (
    <>
      {(property.monthlyMin != null || property.monthlyMax != null) && (
        <p className="ops-x-note is-wide">
          Published guidance: ₹{property.monthlyMin ?? "?"}–₹{property.monthlyMax ?? "?"} per month.
        </p>
      )}
      {outside && (
        <p className="ops-x-note is-warning is-wide" role="alert">
          Entered rent is outside the published property guidance. You can still save the actual
          room rent.
        </p>
      )}
    </>
  );
}

function BulkUnitForm({
  property,
  formId,
  onState,
}: {
  property: PropertyOption;
  formId: string;
  onState: (pending: boolean, disabled: boolean) => void;
}) {
  const invalidate = useInvalidateInventory();
  const [prefix, setPrefix] = useState("Room ");
  const [start, setStart] = useState("101");
  const [count, setCount] = useState("5");
  const [roomOption, setRoomOption] = useState<RoomOption>(property.roomOptions[0] ?? "SHARED");
  const [kind, setKind] = useState<UnitKind>("ROOM");
  const [capacity, setCapacity] = useState("1");
  const [monthly, setMonthly] = useState("");
  const names = Array.from(
    { length: Math.min(100, Math.max(0, Number(count) || 0)) },
    (_, i) => `${prefix.trim()}${(Number(start) || 0) + i}`,
  );
  const daily = monthly === "" ? "" : (Math.round((Number(monthly) * 100) / 30) / 100).toFixed(2);
  const outside =
    monthly !== "" &&
    ((property.monthlyMin != null && Number(monthly) < property.monthlyMin) ||
      (property.monthlyMax != null && Number(monthly) > property.monthlyMax));
  const mutation = useMutation({
    mutationFn: () =>
      createUnitsBulk({
        propertyId: property.id,
        namePrefix: prefix,
        startNumber: Number(start),
        count: Number(count),
        roomOption,
        kind,
        capacity: Number(capacity),
        monthlyRent: monthly === "" ? null : Math.round(Number(monthly) * 100),
      }),
    onSuccess: () => {
      void invalidate();
      setBulkFormDefaults();
    },
  });
  const setBulkFormDefaults = () => {
    setPrefix("Room ");
    setStart("101");
    setCount("5");
    setMonthly("");
  };
  useEffect(
    () => onState(mutation.isPending, names.length === 0 || Number(count) > 100),
    [mutation.isPending, names.length, count],
  );
  return (
    <form
      id={formId}
      className="ops-x-form is-three"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <FormField label="Name prefix">
        <Input value={prefix} onChange={(e) => setPrefix(e.target.value)} required />
      </FormField>
      <FormField label="Starting number">
        <Input
          type="number"
          min="0"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          required
        />
      </FormField>
      <FormField label="Number of rooms">
        <Input
          type="number"
          min="1"
          max="100"
          value={count}
          onChange={(e) => setCount(e.target.value)}
          required
        />
      </FormField>
      <OpsSelect
        variant="field"
        label="Accommodation"
        value={roomOption}
        onChange={(v) => setRoomOption(v as RoomOption)}
        options={property.roomOptions.map((o) => ({ value: o, label: ROOM_OPTION_LABELS[o] }))}
      />
      <OpsSelect
        variant="field"
        label="Type"
        value={kind}
        onChange={(v) => setKind(v as UnitKind)}
        options={[
          { value: "ROOM", label: "Room" },
          { value: "BED", label: "Beds (pool)" },
        ]}
      />
      <FormField label="Capacity">
        <Input
          type="number"
          min="1"
          max="50"
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          required
        />
      </FormField>
      <FormField label="Monthly rent per bed (INR)">
        <Input
          type="number"
          min="0"
          value={monthly}
          onChange={(e) => setMonthly(e.target.value)}
          placeholder="Unknown"
        />
      </FormField>
      <FormField label="Daily rate per bed (INR)">
        <Input type="number" value={daily} readOnly />
      </FormField>
      <GuidanceNotes property={property} outside={outside} />
      <div className="ops-x-note is-wide">
        <strong>
          Preview ({names.length}
          {Number(count) > 100 ? " of " + Number(count) : ""})
        </strong>
        <div className="mt-1 flex flex-wrap justify-center gap-1">
          {names.slice(0, 12).map((name) => (
            <span key={name} className="rounded border bg-background px-2 py-1">
              {name}
            </span>
          ))}
          {names.length > 12 && <span className="px-2 py-1">…</span>}
        </div>
      </div>
      {mutation.isSuccess && (
        <p role="status" className="ops-x-note is-wide">
          Rooms created.
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="ops-x-alert is-wide">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}

function UnitForm({
  property,
  formId,
  onState,
}: {
  property: PropertyOption;
  formId: string;
  onState: (pending: boolean) => void;
}) {
  const invalidate = useInvalidateInventory();
  const [name, setName] = useState("");
  const [roomOption, setRoomOption] = useState<RoomOption>(property.roomOptions[0] ?? "SHARED");
  const [kind, setKind] = useState<UnitKind>("ROOM");
  const [capacity, setCapacity] = useState("1");
  const [monthlyRent, setMonthlyRent] = useState("");
  const [dailyRate, setDailyRate] = useState("");
  useEffect(() => {
    const monthlyPaise = toPaise(monthlyRent);
    setDailyRate(monthlyPaise == null ? "" : (Math.round(monthlyPaise / 30) / 100).toFixed(2));
  }, [monthlyRent]);
  const enteredRent = toPaise(monthlyRent);
  const outsideRange =
    enteredRent != null &&
    ((property.monthlyMin != null && enteredRent < property.monthlyMin * 100) ||
      (property.monthlyMax != null && enteredRent > property.monthlyMax * 100));
  const mutation = useMutation({
    mutationFn: () =>
      createUnit({
        propertyId: property.id,
        name: name.trim(),
        roomOption,
        kind,
        capacity: Number(capacity),
        monthlyRent: toPaise(monthlyRent),
      }),
    onSuccess: () => {
      setName("");
      void invalidate();
    },
  });
  useEffect(() => onState(mutation.isPending), [mutation.isPending]);
  return (
    <form
      id={formId}
      className="ops-x-form is-three"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <FormField label="Name">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Room 101"
          required
        />
      </FormField>
      <OpsSelect
        variant="field"
        label="Accommodation"
        value={roomOption}
        onChange={(v) => setRoomOption(v as RoomOption)}
        options={property.roomOptions.map((o) => ({ value: o, label: ROOM_OPTION_LABELS[o] }))}
      />
      <OpsSelect
        variant="field"
        label="Type"
        value={kind}
        onChange={(v) => setKind(v as UnitKind)}
        options={[
          { value: "ROOM", label: "Room" },
          { value: "BED", label: "Beds (pool)" },
        ]}
      />
      <FormField label="Capacity">
        <Input
          type="number"
          min={1}
          max={50}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
        />
      </FormField>
      <FormField label="Monthly rent per bed (INR)">
        <Input
          type="number"
          min="0"
          value={monthlyRent}
          onChange={(e) => setMonthlyRent(e.target.value)}
          placeholder="Unknown"
        />
      </FormField>
      <FormField label="Daily rate per bed (INR)">
        <Input type="number" value={dailyRate} readOnly aria-readonly="true" />
      </FormField>
      <GuidanceNotes property={property} outside={outsideRange} />
      {mutation.isSuccess && (
        <p role="status" className="ops-x-note is-wide">
          Room added.
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="ops-x-alert is-wide">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}

/* ---------- edit / delete ---------- */

function EditUnitDialog({
  unit,
  roomOptions,
  onClose,
}: {
  unit: InventoryUnit;
  roomOptions: RoomOption[] | undefined;
  onClose: () => void;
}) {
  const invalidate = useInvalidateInventory();
  const [name, setName] = useState(unit.name);
  const [roomOption, setRoomOption] = useState(unit.roomOption);
  const [kind, setKind] = useState<UnitKind>(unit.kind);
  const [capacity, setCapacity] = useState(String(unit.capacity));
  const [monthlyRent, setMonthlyRent] = useState(fromPaise(unit.monthlyRent));
  const [dailyRate, setDailyRate] = useState(fromPaise(unit.dailyRate));
  useEffect(() => {
    const monthlyPaise = toPaise(monthlyRent);
    setDailyRate(monthlyPaise == null ? "" : (Math.round(monthlyPaise / 30) / 100).toFixed(2));
  }, [monthlyRent]);
  const editOutsideRange = (() => {
    const enteredRent = toPaise(monthlyRent);
    return (
      enteredRent != null &&
      ((unit.property.monthlyMin != null && enteredRent < unit.property.monthlyMin * 100) ||
        (unit.property.monthlyMax != null && enteredRent > unit.property.monthlyMax * 100))
    );
  })();
  // Only the property's accommodation types can be chosen. The room's current type stays
  // listed even if the property dropped it, so editing other fields still works.
  const offered = roomOptions ?? [];
  const allowed = offered.includes(unit.roomOption) ? offered : [unit.roomOption, ...offered];
  const mutation = useMutation({
    mutationFn: () =>
      updateUnit(unit.id, {
        name: name.trim(),
        // Unchanged types are not re-sent, so the server never re-checks a legacy type.
        ...(roomOption !== unit.roomOption ? { roomOption } : {}),
        kind,
        capacity: Number(capacity),
        monthlyRent: toPaise(monthlyRent),
        expectedRevision: unit.revision,
      }),
    onSuccess: () => {
      void invalidate();
      onClose();
    },
  });
  const formId = `edit-unit-${unit.id}`;
  return (
    <OpsDialog
      open
      onClose={onClose}
      icon={Pencil}
      title={`Edit room — ${unit.name}`}
      description={unit.property.name}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="ops-x-form"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <FormField label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </FormField>
        <OpsSelect
          variant="field"
          label="Accommodation"
          value={roomOption}
          onChange={(v) => setRoomOption(v as RoomOption)}
          options={allowed.map((o) => ({
            value: o,
            label:
              o === unit.roomOption && !offered.includes(o)
                ? `${ROOM_OPTION_LABELS[o]} (no longer offered)`
                : ROOM_OPTION_LABELS[o],
          }))}
        />
        <OpsSelect
          variant="field"
          label="Type"
          value={kind}
          onChange={(v) => setKind(v as UnitKind)}
          options={[
            { value: "ROOM", label: "Room" },
            { value: "BED", label: "Beds (pool)" },
          ]}
        />
        <FormField label="Capacity">
          <Input
            type="number"
            min={1}
            max={50}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
        </FormField>
        <FormField label="Monthly rent per bed (INR)">
          <Input
            type="number"
            min={0}
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(e.target.value)}
            placeholder="Unknown"
          />
        </FormField>
        <FormField label="Daily rate per bed (INR)">
          <Input type="number" value={dailyRate} readOnly aria-readonly="true" />
        </FormField>
        {(unit.property.monthlyMin != null || unit.property.monthlyMax != null) && (
          <p className="ops-x-note is-wide">
            Published guidance: ₹{unit.property.monthlyMin ?? "?"}–₹
            {unit.property.monthlyMax ?? "?"} per month.
          </p>
        )}
        {editOutsideRange && (
          <p className="ops-x-note is-warning is-wide" role="alert">
            Entered rent is outside the published property guidance. You can still save the actual
            room rent.
          </p>
        )}
        {mutation.isError && (
          <p role="alert" className="ops-x-alert is-wide">
            {mutation.error.message}
          </p>
        )}
      </form>
    </OpsDialog>
  );
}

function DeleteUnitDialog({
  unit,
  mutation,
  onClose,
}: {
  unit: InventoryUnit;
  mutation: UseMutationResult<{ deleted: boolean }, Error, void>;
  onClose: () => void;
}) {
  return (
    <OpsDialog
      open
      onClose={onClose}
      icon={Trash2}
      title="Delete room permanently?"
      description={
        <>
          This will permanently remove <strong>{unit.name}</strong> from{" "}
          <strong>{unit.property.name}</strong>. This cannot be undone.
        </>
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Deleting…" : "Delete permanently"}
          </Button>
        </>
      }
    >
      {mutation.isError ? (
        <p role="alert" className="ops-x-alert">
          {mutation.error.message}
        </p>
      ) : (
        <p className="ops-x-note">Rooms with bookings or blocks may be refused by the server.</p>
      )}
    </OpsDialog>
  );
}

/* ---------- manual blocks ---------- */

function BlocksDialog({ unit, onClose }: { unit: InventoryUnit; onClose: () => void }) {
  const invalidate = useInvalidateInventory();
  const remove = useMutation({ mutationFn: archiveBlock, onSettled: () => void invalidate() });
  const [query, setQuery] = useState("");
  const { history, statusOf } = useBlockHistory(unit);
  // Blocks still in effect or starting later, for the whole room (not just visible dates).
  const all = (history.data ?? []).filter((b) => {
    const st = statusOf(b);
    return st === "active" || st === "upcoming";
  });
  const sort = useSort<BlockHistoryEntry>(
    {
      from: (b) => b.from,
      to: (b) => b.to,
      beds: (b) => b.blockedQuantity,
      reason: (b) => b.reason.toLowerCase(),
      status: (b) => HISTORY_STATUS[statusOf(b)].label,
      created: (b) => staffLabel(b.createdBy).toLowerCase(),
    },
    { key: "from", dir: "asc" },
  );
  const blocks = sort.apply(
    all.filter((b) =>
      blockMatches(b, query, [
        HISTORY_STATUS[statusOf(b)].label,
        b.createdBy?.name,
        b.createdBy?.email,
      ]),
    ),
  );
  return (
    <OpsDialog
      open
      onClose={onClose}
      wide
      icon={CalendarX2 as LucideIcon}
      title={`Block dates · ${unit.name}`}
      description={`${unit.property.name} · capacity ${unit.capacity}. Blocks reduce sellable beds for maintenance, offline reservations or closures.`}
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <RangeForm unit={unit} />
      <section className="pv-section ops-x-section">
        <h3>
          <Lock aria-hidden /> Active &amp; upcoming blocks
        </h3>
        {all.length > 0 && (
          <div className="inv-section-tools">
            <SearchBox
              value={query}
              onChange={setQuery}
              label="Search active and upcoming blocks"
            />
          </div>
        )}
        {history.isPending ? (
          <p className="admin-kpi-dialog-state" role="status">
            Loading blocks…
          </p>
        ) : history.isError ? (
          <div role="alert" className="admin-kpi-dialog-state">
            Couldn’t load blocks: {history.error.message}{" "}
            <Button size="sm" variant="outline" onClick={() => void history.refetch()}>
              Try again
            </Button>
          </div>
        ) : all.length === 0 ? (
          <p className="admin-kpi-dialog-state">No active or upcoming blocks.</p>
        ) : blocks.length === 0 ? (
          <p className="admin-kpi-dialog-state">No blocks match “{query.trim()}”.</p>
        ) : (
          <div className="admin-kpi-table-scroll">
            <table className="inv-blocks">
              <thead>
                <tr>
                  <SortTh sort={sort} by="from" label="From" />
                  <SortTh sort={sort} by="to" label="To" />
                  <SortTh sort={sort} by="beds" label="Beds" />
                  <SortTh sort={sort} by="reason" label="Reason" />
                  <SortTh sort={sort} by="status" label="Status" />
                  <SortTh sort={sort} by="created" label="Created" />
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {blocks.map((b) => (
                  <tr key={b.id}>
                    <td>{fmtDate(b.from)}</td>
                    <td>{fmtDate(b.to)}</td>
                    <td>
                      {b.state === "CONFIRMED_OPEN" ? "Legacy note (no effect)" : b.blockedQuantity}
                    </td>
                    <td>{b.reason}</td>
                    <td>
                      <Chip tone={HISTORY_STATUS[statusOf(b)].tone}>
                        {HISTORY_STATUS[statusOf(b)].label}
                      </Chip>
                    </td>
                    <td>
                      <StaffStamp who={b.createdBy} at={b.createdAt} />
                    </td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(b.id)}
                      >
                        {b.state === "CONFIRMED_OPEN" ? "Remove" : "Unblock"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {remove.isError && (
          <p role="alert" className="ops-x-alert">
            {remove.error.message}
          </p>
        )}
      </section>
      <BlockHistory unit={unit} />
    </OpsDialog>
  );
}

/** One query for a room's full block list, shared by both dialog sections. */
function useBlockHistory(unit: InventoryUnit) {
  // Under the "inventory" key so every inventory invalidation refreshes it too.
  const history = useQuery({
    queryKey: ["inventory", "block-history", unit.id],
    queryFn: () => fetchUnitBlockHistory(unit.id).then((d) => d.blocks),
  });
  // Only "unblocked" is stored (the archived flag); the rest is derived from today's date.
  const today = iso(new Date());
  const statusOf = (b: UnitBlock): HistoryStatus =>
    b.archived ? "unblocked" : b.to <= today ? "ended" : b.from > today ? "upcoming" : "active";
  return { history, statusOf };
}

type HistoryStatus = "active" | "upcoming" | "ended" | "unblocked";
const HISTORY_STATUS: Record<HistoryStatus, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "warning" },
  upcoming: { label: "Upcoming", tone: "info" },
  ended: { label: "Ended", tone: "neutral" },
  unblocked: { label: "Unblocked", tone: "muted" },
};

/** Read-only record of this room's ended and unblocked blocks, newest first. */
function BlockHistory({ unit }: { unit: InventoryUnit }) {
  const { history, statusOf } = useBlockHistory(unit);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const sort = useSort<BlockHistoryEntry>(
    {
      from: (b) => b.from,
      to: (b) => b.to,
      beds: (b) => b.blockedQuantity,
      reason: (b) => b.reason.toLowerCase(),
      status: (b) => HISTORY_STATUS[statusOf(b)].label,
      // Sorted by the staff name shown, not the date.
      created: (b) => staffLabel(b.createdBy).toLowerCase(),
      unblocked: (b) => (b.unblockedAt ? staffLabel(b.unblockedBy).toLowerCase() : ""),
    },
    { key: "from", dir: "desc" },
  );
  // Active and upcoming blocks live in the section above; history is only what is over.
  const all = (history.data ?? []).filter((b) => {
    const st = statusOf(b);
    return st === "ended" || st === "unblocked";
  });
  const blocks = sort.apply(
    all.filter(
      (b) =>
        (!status || statusOf(b) === status) &&
        blockMatches(b, query, [
          HISTORY_STATUS[statusOf(b)].label,
          b.createdBy?.name,
          b.createdBy?.email,
          b.unblockedBy?.name,
          b.unblockedBy?.email,
        ]),
    ),
  );
  return (
    <section className="pv-section ops-x-section">
      <h3>
        <History aria-hidden /> Block history
      </h3>
      {all.length > 0 && (
        <div className="inv-section-tools">
          <SearchBox value={query} onChange={setQuery} label="Search block history" />
          <OpsSelect
            label="Status"
            allLabel="Any status"
            value={status}
            onChange={setStatus}
            options={(["ended", "unblocked"] as const).map((s) => ({
              value: s,
              label: HISTORY_STATUS[s].label,
            }))}
          />
        </div>
      )}
      {history.isPending ? (
        <p className="admin-kpi-dialog-state" role="status">
          Loading history…
        </p>
      ) : history.isError ? (
        <div role="alert" className="admin-kpi-dialog-state">
          Couldn’t load block history: {history.error.message}{" "}
          <Button size="sm" variant="outline" onClick={() => void history.refetch()}>
            Try again
          </Button>
        </div>
      ) : all.length === 0 ? (
        <p className="admin-kpi-dialog-state">No ended or unblocked blocks yet.</p>
      ) : blocks.length === 0 ? (
        <p className="admin-kpi-dialog-state">No blocks match these filters.</p>
      ) : (
        <div className="admin-kpi-table-scroll inv-history">
          <table className="inv-blocks">
            <thead>
              <tr>
                <SortTh sort={sort} by="from" label="From" />
                <SortTh sort={sort} by="to" label="To" />
                <SortTh sort={sort} by="beds" label="Beds" />
                <SortTh sort={sort} by="reason" label="Reason" />
                <SortTh sort={sort} by="status" label="Status" />
                <SortTh sort={sort} by="created" label="Created" />
                <SortTh sort={sort} by="unblocked" label="Unblocked" />
              </tr>
            </thead>
            <tbody>
              {blocks.map((b) => {
                const status = statusOf(b);
                return (
                  <tr key={b.id}>
                    <td>{fmtDate(b.from)}</td>
                    <td>{fmtDate(b.to)}</td>
                    <td>
                      {b.state === "CONFIRMED_OPEN" ? "Legacy note (no effect)" : b.blockedQuantity}
                    </td>
                    <td>{b.reason}</td>
                    <td>
                      <Chip tone={HISTORY_STATUS[status].tone}>{HISTORY_STATUS[status].label}</Chip>
                    </td>
                    <td>
                      <StaffStamp who={b.createdBy} at={b.createdAt} />
                    </td>
                    <td>
                      {b.unblockedAt ? <StaffStamp who={b.unblockedBy} at={b.unblockedAt} /> : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ---------- sortable table headers ---------- */

type SortDir = "asc" | "desc";
interface SortState<T> {
  key: string;
  dir: SortDir;
  toggle: (key: string) => void;
  apply: (rows: T[]) => T[];
}

/** Click-to-sort state: the first click on a column sorts ascending, the next descending. */
function useSort<T>(
  accessors: Record<string, (row: T) => string | number>,
  initial: { key: string; dir: SortDir },
): SortState<T> {
  const [sort, setSort] = useState(initial);
  const get = accessors[sort.key];
  return {
    ...sort,
    toggle: (key) =>
      setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" })),
    apply: (rows) => {
      if (!get) return rows;
      const sign = sort.dir === "asc" ? 1 : -1;
      return [...rows].sort((a, b) => {
        const x = get(a);
        const y = get(b);
        const cmp =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y));
        return cmp * sign;
      });
    },
  };
}

function SortTh<T>({ sort, by, label }: { sort: SortState<T>; by: string; label: string }) {
  const active = sort.key === by;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className={`inv-sort${active ? " is-active" : ""}`}
        onClick={() => sort.toggle(by)}
        title={`Sort by ${label.toLowerCase()}`}
      >
        {label}
        <Icon aria-hidden size={13} />
      </button>
    </th>
  );
}

function RangeForm({ unit }: { unit: InventoryUnit }) {
  const invalidate = useInvalidateInventory();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      createBlock({
        unitId: unit.id,
        from,
        // Same From and To blocks that one day: the server treats To as the checkout day.
        to: to === from ? shiftDays(from, 1) : to,
        blockedQuantity: Number(quantity),
        reason: reason.trim(),
        expectedRevision: unit.revision,
      }),
    onSuccess: () => {
      setReason("");
      void invalidate();
    },
    // A conflict means the view is stale: refresh so the next attempt uses current data.
    onError: () => void invalidate(),
  });
  return (
    <form
      className="ops-x-form is-three"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <FormField label="From">
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} required />
      </FormField>
      <FormField label="To">
        <Input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => setTo(e.target.value)}
          required
        />
      </FormField>
      <FormField label="Beds">
        <Input
          type="number"
          min={1}
          max={unit.capacity}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </FormField>
      <FormField label="Reason" wide>
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          minLength={2}
          placeholder="Maintenance, offline booking…"
        />
      </FormField>
      <div className="is-wide flex justify-end">
        <Button type="submit" disabled={mutation.isPending}>
          <Lock size={16} /> {mutation.isPending ? "Blocking…" : "Block"}
        </Button>
      </div>
      {mutation.isSuccess && (
        <p role="status" className="ops-x-note is-wide">
          Block added.
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="ops-x-alert is-wide">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}

/** Empty columns standing in for unrendered dates, sized in date-column units. */
function Spacer({ cols, head = false }: { cols: number; head?: boolean }) {
  if (cols <= 0) return null;
  const style = { "--inv-span": cols } as CSSProperties;
  return head ? (
    <th aria-hidden className="inv-spacer" style={style} />
  ) : (
    <td aria-hidden className="inv-spacer" style={style} />
  );
}

/** "Name · date" for a staff action; long names are truncated, the full name and email show on hover. */
function StaffStamp({ who, at }: { who: StaffRef | null; at: string }) {
  return (
    <>
      <strong
        className="inv-staff-name"
        title={who?.name ? `${who.name} · ${who.email}` : staffLabel(who)}
      >
        {staffLabel(who)}
      </strong>
      <small className="block text-muted-foreground">{fmtDate(at.slice(0, 10))}</small>
    </>
  );
}

/** Case-insensitive match on a block's dates (raw and formatted), beds and reason. */
function blockMatches(b: UnitBlock, query: string, extra: Array<string | null | undefined> = []) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    b.from,
    b.to,
    fmtDate(b.from),
    fmtDate(b.to),
    String(b.blockedQuantity),
    b.reason,
    ...extra,
  ].some((part) => part?.toLowerCase().includes(q));
}

function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <label className="inv-search">
      <Search aria-hidden size={15} />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={
          label.includes("history") ? "Search dates, reason, staff…" : "Search dates or reason…"
        }
        aria-label={label}
      />
    </label>
  );
}

const staffLabel = (who: StaffRef | null) => (who ? (who.name ?? who.email) : "Unknown");

/** Icon per accommodation type; BHK types add the bedroom count. Hover shows the label. */
const ROOM_TYPE_ICON: Record<RoomOption, { icon: LucideIcon; count?: number }> = {
  PRIVATE: { icon: User },
  SHARED: { icon: Users },
  PG: { icon: BedSingle },
  STUDIO: { icon: Sofa },
  ONE_BHK: { icon: Home, count: 1 },
  TWO_BHK: { icon: Home, count: 2 },
  THREE_BHK: { icon: Home, count: 3 },
  SERVICED_APARTMENT: { icon: ConciergeBell },
};

function RoomTypeIcon({ option }: { option: RoomOption }) {
  const label = ROOM_OPTION_LABELS[option] ?? option;
  const { icon: Icon, count } = ROOM_TYPE_ICON[option] ?? { icon: Hotel };
  return (
    <span
      className={`inv-room-type is-${option.toLowerCase()}`}
      title={label}
      aria-label={label}
      role="img"
    >
      <Icon aria-hidden size={14} />
      {count && <small aria-hidden>{count}</small>}
    </span>
  );
}
