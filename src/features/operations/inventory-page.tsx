import { useEffect, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  type InventoryUnit,
  type UnitKind,
} from "./api";

const DAYS = 14;
const toPaise = (value: string) => (value === "" ? null : Math.round(Number(value) * 100));
const fromPaise = (value: number | null | undefined) => value == null ? "" : (value / 100).toFixed(2).replace(/\.00$/, "");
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

interface PropertyOption {
  id: string;
  name: string;
  locality: string;
  roomOptions: RoomOption[];
  monthlyMin?: number | null;
  monthlyMax?: number | null;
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
  const selected = properties.data?.find((p) => p.id === propertyId);

  return (
    <section className="grid gap-5" aria-labelledby="inventory-title">
      <div>
        <h1 id="inventory-title" className="text-2xl font-semibold">
          Rooms & availability
        </h1>
        <p className="text-sm text-muted-foreground">
          Active rooms on published properties are available automatically. Add a block for
          maintenance, offline reservations or closures.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Property
          <select
            className="h-10 rounded-md border bg-background px-3"
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
          >
            <option value="">All {scope === "owner" ? "my " : ""}properties</option>
            {properties.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.locality}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          From
          <Input
            type="date"
            value={from}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
        </label>
        <Legend />
      </div>

      {canEditUnits && selected && <UnitCreationForms property={selected} />}

      {inventory.isPending ? (
        <p role="status">Loading inventory…</p>
      ) : inventory.isError ? (
        <div role="alert" className="grid gap-2">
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
      ) : inventory.data.units.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No rooms or beds configured{selected ? ` for ${selected.name}` : ""} yet.
        </p>
      ) : (
        <div className="grid gap-4">
          {inventory.data.units.map((unit) => (
            <UnitCard
              key={unit.id}
              unit={unit}
              dates={inventory.data.dates}
              canEditUnits={canEditUnits}
              canEditInventory={canEditInventory}
              canDeleteUnits={canDeleteUnits}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-2 text-xs" aria-label="Availability legend">
      {(Object.keys(STATUS_LABEL) as AvailabilityStatus[]).map((status) => (
        <li key={status} className={`rounded px-2 py-1 ${STATUS_STYLE[status]}`}>
          {STATUS_LABEL[status]}
        </li>
      ))}
    </ul>
  );
}

function useInvalidateInventory() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["inventory"] });
}

function UnitCreationForms({ property }: { property: PropertyOption }) {
  const [bulk, setBulk] = useState(false);
  return <div className="grid gap-3"><div className="flex gap-2"><Button type="button" size="sm" variant={!bulk ? "default" : "outline"} onClick={() => setBulk(false)}>Single room</Button><Button type="button" size="sm" variant={bulk ? "default" : "outline"} onClick={() => setBulk(true)}>Bulk add rooms</Button></div>{bulk ? <BulkUnitForm property={property} /> : <UnitForm property={property} />}</div>;
}

function BulkUnitForm({ property }: { property: PropertyOption }) {
  const invalidate = useInvalidateInventory();
  const [prefix, setPrefix] = useState("Room "); const [start, setStart] = useState("101"); const [count, setCount] = useState("5");
  const [roomOption, setRoomOption] = useState<RoomOption>(property.roomOptions[0] ?? "SHARED"); const [kind, setKind] = useState<UnitKind>("ROOM"); const [capacity, setCapacity] = useState("1"); const [monthly, setMonthly] = useState("");
  const names = Array.from({ length: Math.min(100, Math.max(0, Number(count) || 0)) }, (_, i) => `${prefix.trim()}${(Number(start) || 0) + i}`);
  const daily = monthly === "" ? "" : (Math.round(Number(monthly) * 100 / 30) / 100).toFixed(2);
  const outside = monthly !== "" && ((property.monthlyMin != null && Number(monthly) < property.monthlyMin) || (property.monthlyMax != null && Number(monthly) > property.monthlyMax));
  const mutation = useMutation({ mutationFn: () => createUnitsBulk({ propertyId: property.id, namePrefix: prefix, startNumber: Number(start), count: Number(count), roomOption, kind, capacity: Number(capacity), monthlyRent: monthly === "" ? null : Math.round(Number(monthly) * 100) }), onSuccess: () => { void invalidate(); setBulkFormDefaults(); } });
  const setBulkFormDefaults = () => { setPrefix("Room "); setStart("101"); setCount("5"); setMonthly(""); };
  return <form className="grid gap-3 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}><strong className="text-sm">Bulk add rooms to {property.name}</strong><div className="grid grid-cols-2 gap-3 md:grid-cols-4"><label className="grid gap-1 text-sm">Name prefix<Input value={prefix} onChange={(e) => setPrefix(e.target.value)} required /></label><label className="grid gap-1 text-sm">Starting number<Input type="number" min="0" value={start} onChange={(e) => setStart(e.target.value)} required /></label><label className="grid gap-1 text-sm">Number of rooms<Input type="number" min="1" max="100" value={count} onChange={(e) => setCount(e.target.value)} required /></label><label className="grid gap-1 text-sm">Capacity<Input type="number" min="1" max="50" value={capacity} onChange={(e) => setCapacity(e.target.value)} required /></label><label className="grid gap-1 text-sm">Accommodation<select className="h-10 rounded-md border bg-background px-3" value={roomOption} onChange={(e) => setRoomOption(e.target.value as RoomOption)}>{property.roomOptions.map((o) => <option key={o}>{o}</option>)}</select></label><label className="grid gap-1 text-sm">Type<select className="h-10 rounded-md border bg-background px-3" value={kind} onChange={(e) => setKind(e.target.value as UnitKind)}><option value="ROOM">Room</option><option value="BED">Beds (pool)</option></select></label><label className="grid gap-1 text-sm">Monthly rent (INR)<Input type="number" min="0" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="Unknown" /></label><label className="grid gap-1 text-sm">Daily rate (INR)<Input type="number" value={daily} readOnly /></label></div>{(property.monthlyMin != null || property.monthlyMax != null) && <p className="text-xs text-muted-foreground">Published guidance: ₹{property.monthlyMin ?? "?"}–₹{property.monthlyMax ?? "?"} per month.</p>}{outside && <p className="text-xs text-amber-700" role="alert">Entered rent is outside published guidance; saving is allowed.</p>}<div className="rounded-md bg-muted/40 p-2 text-xs"><strong>Preview ({names.length}{Number(count) > 100 ? " of " + Number(count) : ""})</strong><div className="mt-1 flex flex-wrap gap-1">{names.slice(0, 12).map((name) => <span key={name} className="rounded border px-2 py-1">{name}</span>)}{names.length > 12 && <span className="px-2 py-1">…</span>}</div></div>{mutation.isError && <p role="alert" className="text-sm text-destructive">{mutation.error.message}</p>}<Button type="submit" disabled={mutation.isPending || names.length === 0 || Number(count) > 100}>{mutation.isPending ? "Creating…" : `Create ${Number(count) || 0} rooms`}</Button></form>;
}

function UnitForm({ property }: { property: PropertyOption }) {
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
  const outsideRange = enteredRent != null &&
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
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <strong className="w-full text-sm">Add a room or bed pool to {property.name}</strong>
      <label className="grid gap-1 text-sm">
        Name
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Room 101"
          required
        />
      </label>
      <label className="grid gap-1 text-sm">Monthly rent (INR)<Input type="number" min="0" value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} placeholder="Unknown" /></label>
      {(property.monthlyMin != null || property.monthlyMax != null) && <p className="w-full text-xs text-muted-foreground">Published guidance: ₹{property.monthlyMin ?? "?"}–₹{property.monthlyMax ?? "?"} per month.</p>}
      {outsideRange && <p className="w-full text-xs text-amber-700" role="alert">Entered rent is outside the published property guidance. You can still save the actual room rent.</p>}
      <label className="grid gap-1 text-sm">Daily rate (INR)<Input type="number" value={dailyRate} readOnly aria-readonly="true" /></label>
      <label className="grid gap-1 text-sm">
        Accommodation
        <select
          className="h-10 rounded-md border bg-background px-3"
          value={roomOption}
          onChange={(e) => setRoomOption(e.target.value as RoomOption)}
        >
          {property.roomOptions.map((o) => (
            <option key={o} value={o}>
              {ROOM_OPTION_LABELS[o]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Type
        <select
          className="h-10 rounded-md border bg-background px-3"
          value={kind}
          onChange={(e) => setKind(e.target.value as UnitKind)}
        >
          <option value="ROOM">Room</option>
          <option value="BED">Beds (pool)</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Capacity
        <Input
          type="number"
          min={1}
          max={50}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          className="w-24"
        />
      </label>
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? "Adding…" : "Add"}
      </Button>
      {mutation.isError && (
        <p role="alert" className="w-full text-sm text-destructive">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}

function UnitCard({
  unit,
  dates,
  canEditUnits,
  canEditInventory,
  canDeleteUnits,
}: {
  unit: InventoryUnit;
  dates: string[];
  canEditUnits: boolean;
  canEditInventory: boolean;
  canDeleteUnits: boolean;
}) {
  const invalidate = useInvalidateInventory();
  const [editing, setEditing] = useState(false);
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
  return (
    <article
      className="grid gap-3 rounded-lg border p-3"
      aria-label={`${unit.name}, ${unit.property.name}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-semibold">
            {unit.name}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              · {unit.property.name}
            </span>
          </h2>
          <p className="text-xs text-muted-foreground">
            {ROOM_OPTION_LABELS[unit.roomOption]} · {unit.kind === "BED" ? "beds" : "room"} ·
            capacity {unit.capacity}
            {` · monthly ${unit.monthlyRent == null ? "unknown" : `₹${fromPaise(unit.monthlyRent)}`} · daily ${unit.dailyRate == null ? "unknown" : `₹${fromPaise(unit.dailyRate)}`}`}
            {!unit.isActive && " · inactive"}
          </p>
        </div>
        {canEditUnits && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              Edit room
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => save.mutate({ isActive: !unit.isActive })}
            >
              {unit.isActive ? "Deactivate" : "Activate"}
            </Button>
            {canDeleteUnits && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
            )}
          </div>
        )}
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] table-fixed text-center text-xs">
          <thead>
            <tr>
              {dates.map((d) => (
                <th key={d} scope="col" className="px-1 py-1 font-medium">
                  {d.slice(8)}/{d.slice(5, 7)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {unit.calendar.map((cell) => (
                <td key={cell.date} className="p-0.5">
                  <span
                    className={`block rounded px-1 py-1 ${STATUS_STYLE[cell.status]}`}
                    title={`${cell.date}: ${STATUS_LABEL[cell.status]}, ${cell.availableQuantity} of ${cell.capacity} free`}
                  >
                    {cell.status === "INACTIVE"
                      ? "–"
                      : `${cell.availableQuantity}/${cell.capacity}`}
                    <span className="sr-only"> {STATUS_LABEL[cell.status]}</span>
                  </span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {canEditInventory && <RangeForm unit={unit} />}
      {canEditInventory && unit.blocks && unit.blocks.length > 0 && <RangeList unit={unit} />}
      {editing && <EditUnitDialog unit={unit} onClose={() => setEditing(false)} />}
      {confirmDelete && (
        <DeleteUnitDialog
          unit={unit}
          mutation={removeMutation}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </article>
  );
}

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
    return enteredRent != null &&
      ((unit.property.monthlyMin != null && enteredRent < unit.property.monthlyMin * 100) ||
        (unit.property.monthlyMax != null && enteredRent > unit.property.monthlyMax * 100));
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
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="ops-dialog">
        <DialogHeader>
          <DialogTitle>Edit room — {unit.name}</DialogTitle>
          <DialogDescription>{unit.property.name}</DialogDescription>
        </DialogHeader>
        <form
          className="ops-dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <div className="ops-editor-body grid gap-3">
          <label className="grid gap-1 text-sm">
            Name
            <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </label>
          <label className="grid gap-1 text-sm">
            Accommodation
            <select
              className="h-10 rounded-md border bg-background px-3"
              value={roomOption}
              onChange={(e) => setRoomOption(e.target.value as RoomOption)}
            >
              {(Object.keys(ROOM_OPTION_LABELS) as RoomOption[]).map((o) => (
                <option key={o} value={o}>
                  {ROOM_OPTION_LABELS[o]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Type
            <select
              className="h-10 rounded-md border bg-background px-3"
              value={kind}
              onChange={(e) => setKind(e.target.value as UnitKind)}
            >
              <option value="ROOM">Room</option>
              <option value="BED">Beds (pool)</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Monthly rent (INR)
            <Input type="number" min={0} value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} placeholder="Unknown" />
          </label>
          {(unit.property.monthlyMin != null || unit.property.monthlyMax != null) && <p className="text-xs text-muted-foreground">Published guidance: ₹{unit.property.monthlyMin ?? "?"}–₹{unit.property.monthlyMax ?? "?"} per month.</p>}
          {editOutsideRange && <p className="text-xs text-amber-700" role="alert">Entered rent is outside the published property guidance. You can still save the actual room rent.</p>}
          <label className="grid gap-1 text-sm">
            Daily rate (INR)
            <Input type="number" value={dailyRate} readOnly aria-readonly="true" />
          </label>
          <label className="grid gap-1 text-sm">
            Capacity
            <Input
              type="number"
              min={1}
              max={50}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </label>
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {mutation.error.message}
            </p>
          )}
          </div>
          <div className="ops-editor-footer">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete room permanently?</DialogTitle>
          <DialogDescription>
            This will permanently remove <strong>{unit.name}</strong> from{" "}
            <strong>{unit.property.name}</strong>. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {mutation.error.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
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
        </div>
      </DialogContent>
    </Dialog>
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
      className="flex flex-wrap items-end gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <label className="grid gap-1">
        From
        <Input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          required
          className="h-9"
        />
      </label>
      <label className="grid gap-1">
        To (checkout)
        <Input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          required
          className="h-9"
        />
      </label>
      {
        <label className="grid gap-1">
          Places
          <Input
            type="number"
            min={1}
            max={unit.capacity}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="h-9 w-20"
          />
        </label>
      }
      <label className="grid flex-1 gap-1">
        Reason
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          minLength={2}
          className="h-9"
          placeholder="Maintenance, offline booking…"
        />
      </label>
      <Button type="submit" size="sm" disabled={mutation.isPending}>
        {mutation.isPending ? "Blocking…" : "Block"}
      </Button>
      {mutation.isError && (
        <p role="alert" className="w-full text-destructive">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}

function RangeList({ unit }: { unit: InventoryUnit }) {
  const invalidate = useInvalidateInventory();
  const remove = useMutation({ mutationFn: archiveBlock, onSettled: () => void invalidate() });
  return (
    <ul className="grid gap-1 text-xs">
      {unit.blocks!.map((b) => (
        <li
          key={b.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/50 px-2 py-1"
        >
          <span>
            {b.state === "CONFIRMED_OPEN"
              ? "Legacy availability note (no effect)"
              : `${b.blockedQuantity} blocked`}{" "}
            · {b.from} → {b.to} · {b.reason}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => remove.mutate(b.id)}
          >
            {b.state === "CONFIRMED_OPEN" ? "Remove" : "Unblock"}
          </Button>
        </li>
      ))}
      {remove.isError && (
        <li role="alert" className="text-destructive">
          {remove.error.message}
        </li>
      )}
    </ul>
  );
}
