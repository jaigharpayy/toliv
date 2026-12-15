import { prisma } from "../db/prisma.js";
import { istDay } from "./admin-dashboard.js";
import { allocatedOn, blockAllocations } from "./inventory.js";

/**
 * Read-only operational overview for the admin Properties page. Capacity and availability
 * use the canonical inventory rules (active bookings + BLOCKED unit blocks, checkout-exclusive,
 * clamped per room) for tonight's IST date. Availability exists only for sellable rooms
 * (active room in a published, non-archived property); otherwise it is reported as null.
 */

const ACTIVE_BOOKING = ["CONFIRMED", "CHECKED_IN", "EXTENDED"] as const;

export async function loadPropertyOverview(now = new Date()) {
  const day = istDay(now);
  const [properties, units, blocks, bookings, owners] = await Promise.all([
    prisma.property.findMany({
      select: {
        id: true,
        name: true,
        locality: true,
        status: true,
        archived: true,
        ownerId: true,
        monthlyMin: true,
        monthlyMax: true,
      },
    }),
    prisma.unit.findMany({
      where: { archived: false },
      select: {
        id: true,
        name: true,
        propertyId: true,
        kind: true,
        capacity: true,
        isActive: true,
      },
    }),
    prisma.unitBlock.findMany({
      where: { archived: false, state: "BLOCKED", from: { lte: day.date }, to: { gt: day.date } },
      select: { unitId: true, from: true, to: true, blockedQuantity: true, state: true },
    }),
    prisma.booking.findMany({
      where: {
        status: { in: [...ACTIVE_BOOKING] },
        checkIn: { lte: day.date },
        checkOut: { gt: day.date },
      },
      select: { unitId: true, quantity: true },
    }),
    prisma.user.findMany({
      where: { role: "PROPERTY_OWNER" },
      select: { id: true, name: true, email: true, isActive: true },
    }),
  ]);
  return { day, properties, units, blocks, bookings, owners };
}
export type OverviewSnapshot = Awaited<ReturnType<typeof loadPropertyOverview>>;

export function roomRows(s: OverviewSnapshot) {
  const props = new Map(s.properties.map((p) => [p.id, p]));
  return s.units
    .filter((u) => props.has(u.propertyId))
    .map((u) => {
      const p = props.get(u.propertyId)!;
      const sellable = u.isActive && p.status === "PUBLISHED" && !p.archived;
      const booked = s.bookings
        .filter((b) => b.unitId === u.id)
        .reduce((t, b) => t + b.quantity, 0);
      const blocked = allocatedOn(
        blockAllocations(s.blocks.filter((b) => b.unitId === u.id)),
        s.day.date,
      );
      const allocated = Math.min(u.capacity, booked + blocked);
      return {
        propertyId: p.id,
        property: p.name,
        archived: p.archived,
        room: u.name,
        kind: u.kind,
        active: u.isActive,
        capacity: u.isActive ? u.capacity : 0,
        sellable,
        available: sellable ? u.capacity - allocated : null,
      };
    })
    .sort((a, b) => a.property.localeCompare(b.property) || a.room.localeCompare(b.room));
}

export function propertyRows(s: OverviewSnapshot) {
  const rooms = roomRows(s);
  const owner = new Map(s.owners.map((o) => [o.id, o.name || o.email]));
  return s.properties.map((p) => {
    const mine = rooms.filter((r) => r.propertyId === p.id);
    const sellable = mine.filter((r) => r.sellable);
    return {
      id: p.id,
      property: p.name,
      locality: p.locality,
      status: p.status,
      archived: p.archived,
      owner: p.ownerId ? (owner.get(p.ownerId) ?? "Unknown account") : null,
      configuredRooms: mine.length,
      totalCapacity: mine.reduce((t, r) => t + r.capacity, 0),
      // null = not sellable / not configured; 0 = configured and sellable but fully allocated.
      availableCapacity: sellable.length
        ? sellable.reduce((t, r) => t + (r.available ?? 0), 0)
        : null,
      monthlyMin: p.monthlyMin,
      monthlyMax: p.monthlyMax,
    };
  });
}

type Col = { key: string; label: string; kind: "text" | "status" | "number" };
type Row = Record<string, string | number | null>;
const propCols: Col[] = [
  { key: "property", label: "Property", kind: "text" },
  { key: "locality", label: "Locality", kind: "text" },
  { key: "owner", label: "Owner", kind: "text" },
  { key: "configuredRooms", label: "Rooms", kind: "number" },
  { key: "totalCapacity", label: "Capacity", kind: "number" },
  { key: "status", label: "Status", kind: "status" },
];
const live = (s: OverviewSnapshot) =>
  propertyRows(s)
    .filter((p) => !p.archived)
    .sort((a, b) => a.property.localeCompare(b.property));
const pick = (r: ReturnType<typeof propertyRows>[number]): Row => ({
  property: r.property,
  locality: r.locality,
  owner: r.owner ?? "Unassigned",
  configuredRooms: r.configuredRooms,
  totalCapacity: r.totalCapacity,
  status: r.status,
});

interface Def {
  id: string;
  label: string;
  icon: string;
  description: string;
  build: (s: OverviewSnapshot) => { value: number; columns: Col[]; rows: Row[] };
}

export const PROPERTY_METRICS: Def[] = [
  {
    id: "properties.total",
    label: "Total properties",
    icon: "Building2",
    description: "Properties that are not archived.",
    build: (s) => {
      const rows = live(s).map(pick);
      return { value: rows.length, columns: propCols, rows };
    },
  },
  {
    id: "properties.published",
    label: "Published",
    icon: "Globe",
    description: "Non-archived properties with PUBLISHED status.",
    build: (s) => {
      const rows = live(s)
        .filter((p) => p.status === "PUBLISHED")
        .map(pick);
      return { value: rows.length, columns: propCols, rows };
    },
  },
  {
    id: "properties.rooms",
    label: "Configured rooms",
    icon: "BedDouble",
    description: "Room and bed records (not archived) in non-archived properties.",
    build: (s) => {
      const rows = roomRows(s)
        .filter((r) => !r.archived)
        .map((r): Row => ({
          property: r.property,
          room: r.room,
          kind: r.kind,
          capacity: r.capacity,
          active: r.active ? "ACTIVE" : "INACTIVE",
        }));
      return {
        value: rows.length,
        columns: [
          { key: "property", label: "Property", kind: "text" },
          { key: "room", label: "Room", kind: "text" },
          { key: "kind", label: "Type", kind: "status" },
          { key: "capacity", label: "Capacity", kind: "number" },
          { key: "active", label: "State", kind: "status" },
        ],
        rows,
      };
    },
  },
  {
    id: "properties.capacity",
    label: "Total capacity",
    icon: "Users",
    description: "Places in active rooms of non-archived properties (inactive rooms count as 0).",
    build: (s) => {
      const rows = roomRows(s)
        .filter((r) => !r.archived && r.capacity > 0)
        .map((r): Row => ({
          property: r.property,
          room: r.room,
          kind: r.kind,
          capacity: r.capacity,
          available: r.available ?? "Not sellable",
        }));
      return {
        value: rows.reduce((t, r) => t + Number(r["capacity"]), 0),
        columns: [
          { key: "property", label: "Property", kind: "text" },
          { key: "room", label: "Room", kind: "text" },
          { key: "kind", label: "Type", kind: "status" },
          { key: "capacity", label: "Capacity", kind: "number" },
          { key: "available", label: "Available tonight", kind: "text" },
        ],
        rows,
      };
    },
  },
  {
    id: "properties.owners",
    label: "Assigned owners",
    icon: "KeyRound",
    description: "Distinct owner accounts linked to non-archived properties.",
    build: (s) => {
      const byOwner = new Map<string, string[]>();
      for (const p of s.properties)
        if (!p.archived && p.ownerId)
          byOwner.set(p.ownerId, [...(byOwner.get(p.ownerId) ?? []), p.name]);
      const rows = [...byOwner]
        .map(([id, props]): Row => {
          const o = s.owners.find((x) => x.id === id);
          return {
            owner: o ? o.name || o.email : "Unknown account",
            email: o?.email ?? "—",
            properties: props.length,
            names: props.sort().join(", "),
            account: o ? (o.isActive ? "ACTIVE" : "INACTIVE") : "MISSING",
          };
        })
        .sort((a, b) => String(a["owner"]).localeCompare(String(b["owner"])));
      return {
        value: rows.length,
        columns: [
          { key: "owner", label: "Owner", kind: "text" },
          { key: "email", label: "Email", kind: "text" },
          { key: "properties", label: "Properties", kind: "number" },
          { key: "names", label: "Linked properties", kind: "text" },
          { key: "account", label: "Account", kind: "status" },
        ],
        rows,
      };
    },
  },
  {
    id: "properties.unconfigured",
    label: "Unconfigured",
    icon: "TriangleAlert",
    description: "Non-archived properties with no room or bed records yet.",
    build: (s) => {
      const rows = live(s)
        .filter((p) => p.configuredRooms === 0)
        .map(pick);
      return { value: rows.length, columns: propCols, rows };
    },
  },
];

const byId = new Map(PROPERTY_METRICS.map((m) => [m.id, m]));
export const isPropertyMetric = (id: string) => byId.has(id);

export function buildPropertyOverview(s: OverviewSnapshot) {
  return {
    date: s.day.date,
    metrics: PROPERTY_METRICS.map((m) => ({
      id: m.id,
      label: m.label,
      icon: m.icon,
      description: m.description,
      value: m.build(s).value,
    })),
    properties: propertyRows(s),
  };
}

export function buildPropertyMetric(
  s: OverviewSnapshot,
  id: string,
  opts: { q?: string; page?: number; pageSize?: number } = {},
) {
  const m = byId.get(id)!;
  const r = m.build(s);
  const q = opts.q?.trim().toLowerCase() ?? "";
  const filtered = q
    ? r.rows.filter((row) =>
        Object.values(row).some((v) => v != null && String(v).toLowerCase().includes(q)),
      )
    : r.rows;
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 25));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(pages, Math.max(1, opts.page ?? 1));
  return {
    id: m.id,
    label: m.label,
    kind: m.id === "properties.capacity" ? "capacity" : "count",
    description: m.description,
    date: s.day.date,
    value: r.value,
    detail: null,
    recordCount: r.rows.length,
    columns: r.columns,
    matched: filtered.length,
    page,
    pages,
    pageSize,
    rows: filtered.slice((page - 1) * pageSize, page * pageSize),
  };
}
