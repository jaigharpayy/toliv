import { describe, expect, it, vi } from "vitest";
vi.mock("../src/db/prisma.js", () => ({ prisma: {} }));
const { PROPERTY_METRICS, buildPropertyMetric, buildPropertyOverview, propertyRows } =
  await import("../src/services/property-overview.js");
const { istDay } = await import("../src/services/admin-dashboard.js");
type Snap = Parameters<typeof buildPropertyOverview>[0];
const snap = {
  day: istDay(new Date("2026-12-10T10:00:00Z")),
  properties: [
    {
      id: "p1",
      name: "Alpha",
      locality: "HSR",
      status: "PUBLISHED",
      archived: false,
      ownerId: "o1",
      monthlyMin: 10000,
      monthlyMax: 15000,
    },
    {
      id: "p2",
      name: "Beta",
      locality: "HSR",
      status: "PUBLISHED",
      archived: false,
      ownerId: "o1",
      monthlyMin: null,
      monthlyMax: null,
    },
    {
      id: "p3",
      name: "Gamma",
      locality: "BTM",
      status: "DRAFT",
      archived: false,
      ownerId: null,
      monthlyMin: null,
      monthlyMax: null,
    },
    {
      id: "p4",
      name: "Old",
      locality: "BTM",
      status: "PUBLISHED",
      archived: true,
      ownerId: "o2",
      monthlyMin: null,
      monthlyMax: null,
    },
  ],
  units: [
    { id: "u1", name: "101", propertyId: "p1", kind: "ROOM", capacity: 2, isActive: true },
    { id: "u2", name: "102", propertyId: "p1", kind: "BED", capacity: 1, isActive: false },
    { id: "u3", name: "G1", propertyId: "p3", kind: "ROOM", capacity: 3, isActive: true },
    { id: "u4", name: "X", propertyId: "p4", kind: "ROOM", capacity: 5, isActive: true },
  ],
  blocks: [
    { unitId: "u1", from: "2026-12-09", to: "2026-12-11", blockedQuantity: 1, state: "BLOCKED" },
  ],
  bookings: [{ unitId: "u1", quantity: 1 }],
  owners: [
    { id: "o1", name: "Owner One", email: "o1@x", isActive: true },
    { id: "o2", name: "Owner Two", email: "o2@x", isActive: true },
  ],
} as unknown as Snap;

describe("property overview", () => {
  const rows = Object.fromEntries(propertyRows(snap).map((r) => [r.id, r]));
  it("distinguishes full, unconfigured and not-sellable", () => {
    expect(rows.p1).toMatchObject({
      configuredRooms: 2,
      totalCapacity: 2,
      availableCapacity: 0,
      owner: "Owner One",
    });
    expect(rows.p2).toMatchObject({
      configuredRooms: 0,
      totalCapacity: 0,
      availableCapacity: null,
    });
    expect(rows.p3).toMatchObject({
      configuredRooms: 1,
      totalCapacity: 3,
      availableCapacity: null,
      owner: null,
    });
  });
  it("KPIs exclude archived properties and reconcile with popups", () => {
    const v = Object.fromEntries(buildPropertyOverview(snap).metrics.map((m) => [m.id, m.value]));
    expect(v).toEqual({
      "properties.total": 3,
      "properties.published": 2,
      "properties.rooms": 3,
      "properties.capacity": 5,
      "properties.owners": 1,
      "properties.unconfigured": 1,
    });
    for (const m of PROPERTY_METRICS) {
      const d = buildPropertyMetric(snap, m.id, { pageSize: 100 });
      expect(d.value).toBe(v[m.id]);
      if (m.id === "properties.capacity")
        expect(d.rows.reduce((t, r) => t + Number(r.capacity), 0)).toBe(d.value);
      else expect(d.recordCount).toBe(d.value);
    }
  });
});
