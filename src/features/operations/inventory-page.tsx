import { useState } from "react";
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
  deleteUnit,
  fetchInventory,
  inventoryPath,
  updateUnit,
  type AvailabilityStatus,
  type InventoryUnit,
  type UnitKind,
} from "./api";

const DAYS = 14;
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

      {canEditUnits && selected && <UnitForm property={selected} />}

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

function UnitForm({ property }: { property: PropertyOption }) {
  const invalidate = useInvalidateInventory();
  const [name, setName] = useState("");
  const [roomOption, setRoomOption] = useState<RoomOption>(property.roomOptions[0] ?? "SHARED");
  const [kind, setKind] = useState<UnitKind>("ROOM");
  const [capacity, setCapacity] = useState("1");
  const mutation = useMutation({
    mutationFn: () =>
      createUnit({
        propertyId: property.id,
        name: name.trim(),
        roomOption,
        kind,
        capacity: Number(capacity),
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
  const mutation = useMutation({
    mutationFn: () =>
      updateUnit(unit.id, {
        name: name.trim(),
        roomOption,
        kind,
        capacity: Number(capacity),
        expectedRevision: unit.revision,
      }),
    onSuccess: () => {
      void invalidate();
      onClose();
    },
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit room — {unit.name}</DialogTitle>
          <DialogDescription>{unit.property.name}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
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
          <div className="flex justify-end gap-2">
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
