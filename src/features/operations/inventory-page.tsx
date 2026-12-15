import { useEffect, useMemo, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import {
  Ban,
  BedDouble,
  CalendarX2,
  CircleCheck,
  DoorOpen,
  Hotel,
  Lock,
  Pencil,
  Plus,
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
  fetchInventory,
  inventoryPath,
  updateUnit,
  type AvailabilityStatus,
  type CalendarCell,
  type InventoryUnit,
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
} from "./ops-kit";

const DAYS = 14;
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
 * always comes from the server; this only labels what holds the allocated places.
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
  const [from, setFrom] = useState(() => iso(new Date()));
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
  const path = inventoryPath(scope, { propertyId, from, days: DAYS });
  const inventory = useQuery({
    queryKey: ["inventory", path],
    queryFn: () => fetchInventory(path),
  });
  // In-house guests (checked in, not checked out) distinguish occupied from reserved places.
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
  const units = inventory.data?.units ?? [];
  const dates = inventory.data?.dates ?? [];
  const day0 = dates[0] ?? from;
  const splitKnown = units.every((u) => u.blocks !== undefined);

  const rows = useMemo(
    () => units.map((unit) => ({ unit, usage: usageOn(unit, unit.calendar[0], inHouse) })),
    [inventory.data, bookings.data],
  );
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
      label: "Total places",
      icon: Users,
      description: "Sum of configured capacity.",
      rows,
      quantity: qty("Places", "capacity"),
    },
    {
      id: "available",
      label: `Available · ${dayLabel}`,
      icon: CircleCheck,
      description: `Places free to sell on ${dayLabel} (server availability).`,
      rows: rows.filter((r) => r.usage.available > 0),
      quantity: qty("Available", "available"),
    },
    ...(splitKnown
      ? ([
          {
            id: "reserved",
            label: `Reserved · ${dayLabel}`,
            icon: CalendarClock,
            description: `Places held by confirmed or extended bookings not yet checked in${inHouse ? "" : " (in-house guests cannot be separated without bookings access)"} on ${dayLabel}.`,
            rows: rows.filter((r) => r.usage.reserved > 0),
            quantity: qty("Reserved", "reserved"),
          },
          ...(inHouse
            ? [
                {
                  id: "occupied",
                  label: `Occupied · ${dayLabel}`,
                  icon: DoorOpen,
                  description: `Places used by checked-in guests on ${dayLabel}.`,
                  rows: rows.filter((r) => r.usage.occupied > 0),
                  quantity: qty("Occupied", "occupied"),
                },
              ]
            : []),
          {
            id: "blocked",
            label: `Blocked · ${dayLabel}`,
            icon: Lock,
            description: `Places held by manual blocks (maintenance, offline reservations, closures) on ${dayLabel}.`,
            rows: rows.filter((r) => r.usage.blocked > 0),
            quantity: qty("Blocked", "blocked"),
          },
        ] as Kpi<Row>[])
      : [
          {
            id: "allocated",
            label: `Allocated · ${dayLabel}`,
            icon: Lock,
            description: `Places held by bookings or blocks on ${dayLabel}.`,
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
      quantity: qty("Places", "notForSale"),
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
            {dayLabel}: {sum("capacity")} places = {sum("available")} available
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
          void inventory.refetch();
          void bookings.refetch();
        }}
        refreshing={inventory.isFetching}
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

      {inventory.isPending ? (
        <p className="ops-x-state" role="status">
          Loading inventory…
        </p>
      ) : inventory.isError ? (
        <div role="alert" className="ops-x-state ops-x-state-error">
          <p>Couldn’t load inventory: {inventory.error.message}</p>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => void inventory.refetch()}
          >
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
          {filtered.length === 0 ? (
            <p className="ops-x-state">No rooms match these filters.</p>
          ) : (
            <div className="inv-matrix" tabIndex={0} aria-label="Availability calendar">
              <table>
                <thead>
                  <tr>
                    <th scope="col" className="inv-room">
                      Room
                    </th>
                    <th scope="col">Rent</th>
                    {dates.map((d) => (
                      <th key={d} scope="col">
                        {new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", {
                          weekday: "short",
                        })}
                        <small>
                          {d.slice(8)}/{d.slice(5, 7)}
                        </small>
                      </th>
                    ))}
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
                      inHouse={inHouse}
                      canEditUnits={canEditUnits}
                      canEditInventory={canEditInventory}
                      canDeleteUnits={canDeleteUnits}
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
  inHouse,
  canEditUnits,
  canEditInventory,
  canDeleteUnits,
}: {
  unit: InventoryUnit;
  inHouse: Booking[] | null;
  canEditUnits: boolean;
  canEditInventory: boolean;
  canDeleteUnits: boolean;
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
        <strong>{unit.name}</strong>
        <small>
          {unit.property.name} · {unit.property.locality}
        </small>
        <span className="ops-x-chips">
          <Chip tone={unit.roomOption === "PRIVATE" ? "info" : "neutral"}>
            {ROOM_OPTION_LABELS[unit.roomOption]}
          </Chip>
          <Chip tone="neutral">
            {KIND_LABEL[unit.kind]} · {unit.capacity} place{unit.capacity === 1 ? "" : "s"}
          </Chip>
          {!unit.sellable && <UnitStateChip unit={unit} />}
        </span>
        {save.isError && (
          <small role="alert" className="text-destructive">
            {save.error.message}
          </small>
        )}
      </th>
      <td>
        <strong>{unit.monthlyRent == null ? "Unknown" : `${inr(unit.monthlyRent)}`}</strong>
        <small className="block text-muted-foreground">
          {unit.dailyRate == null ? "per month" : `/month · ${inr(unit.dailyRate)}/day`}
        </small>
      </td>
      {unit.calendar.map((cell) => {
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
          <td key={cell.date}>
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
          {editing && <EditUnitDialog unit={unit} onClose={() => setEditing(false)} />}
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
      <FormField label="Monthly rent (INR)">
        <Input
          type="number"
          min="0"
          value={monthly}
          onChange={(e) => setMonthly(e.target.value)}
          placeholder="Unknown"
        />
      </FormField>
      <FormField label="Daily rate (INR)">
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
      <FormField label="Monthly rent (INR)">
        <Input
          type="number"
          min="0"
          value={monthlyRent}
          onChange={(e) => setMonthlyRent(e.target.value)}
          placeholder="Unknown"
        />
      </FormField>
      <FormField label="Daily rate (INR)">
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

function EditUnitDialog({ unit, onClose }: { unit: InventoryUnit; onClose: () => void }) {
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
  const mutation = useMutation({
    mutationFn: () =>
      updateUnit(unit.id, {
        name: name.trim(),
        roomOption,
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
          options={(Object.keys(ROOM_OPTION_LABELS) as RoomOption[]).map((o) => ({
            value: o,
            label: ROOM_OPTION_LABELS[o],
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
        <FormField label="Monthly rent (INR)">
          <Input
            type="number"
            min={0}
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(e.target.value)}
            placeholder="Unknown"
          />
        </FormField>
        <FormField label="Daily rate (INR)">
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
  const blocks = (unit.blocks ?? []).filter((b) => !b.archived);
  return (
    <OpsDialog
      open
      onClose={onClose}
      wide
      icon={CalendarX2 as LucideIcon}
      title={`Block dates · ${unit.name}`}
      description={`${unit.property.name} · capacity ${unit.capacity}. Blocks reduce sellable places for maintenance, offline reservations or closures.`}
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <RangeForm unit={unit} />
      <section className="pv-section ops-x-section">
        <h3>
          <Lock aria-hidden /> Blocks in the visible window
        </h3>
        {blocks.length === 0 ? (
          <p className="admin-kpi-dialog-state">No blocks in the visible dates.</p>
        ) : (
          <div className="admin-kpi-table-scroll">
            <table className="inv-blocks">
              <thead>
                <tr>
                  <th>From</th>
                  <th>To (checkout)</th>
                  <th>Places</th>
                  <th>Reason</th>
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
    </OpsDialog>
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
        to,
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
      <FormField label="To (checkout)">
        <Input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => setTo(e.target.value)}
          required
        />
      </FormField>
      <FormField label="Places">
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
