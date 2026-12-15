import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => {
  const mockPrisma = {
    $transaction: vi.fn(),
    $runCommandRaw: vi.fn(),
    user: {
      findUnique: vi.fn(),
      update: vi.fn(async (args: { where: { id: string } }) => ({
        id: args.where.id,
        email: "toliv.admin@gmail.com",
        role: "ADMIN",
        isActive: true,
        name: null,
        phone: null,
        permissions: [],
        companyName: null,
        companyDomain: null,
        invitation: null,
        lastLoginAt: new Date("2026-12-01T00:00:00Z"),
        createdAt: new Date("2026-12-01T00:00:00Z"),
        updatedAt: new Date("2026-12-01T00:00:00Z"),
      })),
    },
    property: { findUnique: vi.fn() },
    unit: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    unitBlock: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    booking: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };
  // Interactive transactions run against the same mocked client.
  mockPrisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn(mockPrisma),
  );
  return { mockPrisma };
});

vi.mock("../src/db/prisma.js", () => ({
  prisma: mockPrisma,
}));

import { createApp } from "../src/app.js";

const ADMIN_ID = "675400000000000000000001";
const PROPERTY_ID = "675400000000000000000021";
const UNIT_ID = "675400000000000000000031";
const BLOCK_ID = "675400000000000000000041";

describe("Units & Inventory (UnitBlock) API", () => {
  let app: ReturnType<typeof createApp>;
  let adminHash: string;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = "mongodb+srv://test:test@cluster.example.com/toliv";
    process.env.JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
    process.env.JWT_EXPIRES_IN = "1h";
    process.env.COOKIE_NAME = "toliv_admin_token";
    process.env.FRONTEND_ORIGIN = "http://localhost:8080";

    adminHash = await bcrypt.hash("12345678", 4);
    app = createApp();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    // Phase 3 inventory now reads confirmed bookings. Keep the legacy unit/block
    // scenarios explicit while providing the empty booking relation by default.
    mockPrisma.booking.findMany.mockResolvedValue([]);
    mockPrisma.booking.count.mockResolvedValue(0);
  });

  async function loginAsAdmin() {
    const agent = request.agent(app);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: ADMIN_ID,
      email: "toliv.admin@gmail.com",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
    });
    const res = await agent
      .post("/api/admin/auth/login")
      .send({ email: "toliv.admin@gmail.com", password: "12345678" });
    expect(res.status).toBe(200);
    return agent;
  }

  it("rejects unauthenticated access to units and inventory", async () => {
    expect((await request(app).get("/api/admin/units")).status).toBe(401);
    expect((await request(app).get("/api/admin/inventory")).status).toBe(401);
  });

  it("rejects creating a unit with a roomOption not on the parent property", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.property.findUnique.mockResolvedValue({
      id: PROPERTY_ID,
      archived: false,
      roomOptions: ["PRIVATE"],
    });

    const res = await agent.post("/api/admin/units").send({
      propertyId: PROPERTY_ID,
      name: "Dorm 101",
      roomOption: "SHARED",
      kind: "BED",
      capacity: 4,
      monthlyRent: 3000000,
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_ROOM_OPTION");
  });

  it("creates a unit when roomOption is supported by parent property", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.property.findUnique.mockResolvedValue({
      id: PROPERTY_ID,
      archived: false,
      roomOptions: ["PRIVATE", "SHARED"],
    });
    mockPrisma.unit.create.mockResolvedValue({
      id: UNIT_ID,
      propertyId: PROPERTY_ID,
      name: "Dorm 101",
      roomOption: "SHARED",
      kind: "BED",
      capacity: 4,
      isActive: true,
      archived: false,
      createdById: ADMIN_ID,
    });

    const res = await agent.post("/api/admin/units").send({
      propertyId: PROPERTY_ID,
      name: "Dorm 101",
      roomOption: "SHARED",
      kind: "BED",
      capacity: 4,
      monthlyRent: 3000000,
    });

    expect(res.status).toBe(201);
    expect(res.body.unit.capacity).toBe(4);
    expect(mockPrisma.unit.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ monthlyRent: 3000000, dailyRate: 100000 }),
      }),
    );
  });

  it("creates a validated bulk batch with derived daily rates and rejects duplicates atomically", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.property.findUnique.mockResolvedValue({
      id: PROPERTY_ID,
      archived: false,
      roomOptions: ["PRIVATE", "SHARED"],
    });
    mockPrisma.unit.findMany.mockResolvedValueOnce([]);
    mockPrisma.unit.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        ...data,
        id: `${UNIT_ID}${String(mockPrisma.unit.create.mock.calls.length)}`,
        property: {
          id: PROPERTY_ID,
          name: "Property",
          locality: "Area",
          zone: "East",
          roomOptions: ["SHARED"],
          archived: false,
        },
      }),
    );
    const created = await agent.post("/api/admin/units/bulk").send({
      propertyId: PROPERTY_ID,
      namePrefix: "Room ",
      startNumber: 101,
      count: 3,
      roomOption: "SHARED",
      kind: "ROOM",
      capacity: 2,
      monthlyRent: 3000000,
    });
    expect(created.status).toBe(201);
    expect(created.body.units).toHaveLength(3);
    expect(mockPrisma.unit.create.mock.calls[0]![0].data).toEqual(
      expect.objectContaining({ name: "Room 101", dailyRate: 100000 }),
    );

    mockPrisma.unit.findMany.mockResolvedValueOnce([{ name: "Room 101" }]);
    const duplicate = await agent.post("/api/admin/units/bulk").send({
      propertyId: PROPERTY_ID,
      namePrefix: "Room ",
      startNumber: 101,
      count: 2,
      roomOption: "SHARED",
      kind: "ROOM",
      capacity: 2,
      monthlyRent: 3000000,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("DUPLICATE_UNIT_NAMES");
  });

  it("blocks lowering capacity below an active future block", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findUnique.mockResolvedValue({
      id: UNIT_ID,
      capacity: 4,
      property: { roomOptions: ["SHARED"] },
    });
    mockPrisma.unit.update.mockResolvedValueOnce({
      id: UNIT_ID,
      capacity: 4,
      archived: false,
      revision: 1,
    });
    // Two overlapping blocks of 2 and 1 peak at 3 on 2099-01-02.
    mockPrisma.unitBlock.findMany.mockResolvedValueOnce([
      { from: "2099-01-01", to: "2099-01-03", blockedQuantity: 2 },
      { from: "2099-01-02", to: "2099-01-04", blockedQuantity: 1 },
    ]);

    const res = await agent.patch(`/api/admin/units/${UNIT_ID}`).send({ capacity: 2 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("CAPACITY_CONFLICT");
  });

  it("treats ready units as available by default and subtracts blocks (legacy confirmations ignored)", async () => {
    const agent = await loginAsAdmin();
    const published = {
      id: PROPERTY_ID,
      name: "Bellavent Coed",
      locality: "Bellandur",
      zone: "East",
      status: "PUBLISHED",
      archived: false,
    };
    const base = {
      propertyId: PROPERTY_ID,
      roomOption: "SHARED",
      kind: "BED",
      capacity: 4,
      revision: 3,
    };
    mockPrisma.unit.findMany.mockResolvedValue([
      {
        ...base,
        id: UNIT_ID,
        name: "Dorm 101",
        isActive: true,
        property: published,
        blocks: [
          // Legacy record from the old confirmation model: no effect on capacity.
          { state: "CONFIRMED_OPEN", from: "2026-12-10", to: "2026-12-12", blockedQuantity: 0 },
          { state: "BLOCKED", from: "2026-12-11", to: "2026-12-13", blockedQuantity: 2 },
          { state: "BLOCKED", from: "2026-12-12", to: "2026-12-13", blockedQuantity: 2 },
        ],
      },
      {
        ...base,
        id: "u-inactive",
        name: "Closed",
        isActive: false,
        property: published,
        blocks: [],
      },
      {
        ...base,
        id: "u-draft",
        name: "Draft property room",
        isActive: true,
        property: { ...published, status: "DRAFT" },
        blocks: [],
      },
    ]);

    const res = await agent.get("/api/admin/inventory?from=2026-12-10&days=4");
    expect(res.status).toBe(200);
    const cells = (i: number) =>
      res.body.units[i].calendar.map((c: { status: string; availableQuantity: number }) => [
        c.status,
        c.availableQuantity,
      ]);
    expect(cells(0)).toEqual([
      ["AVAILABLE", 4],
      ["PARTIAL", 2],
      ["FULL", 0],
      ["AVAILABLE", 4],
    ]);
    // Inactive units and unpublished properties are never offered.
    expect(cells(1)).toEqual(Array(4).fill(["INACTIVE", 0]));
    expect(cells(2)).toEqual(Array(4).fill(["INACTIVE", 0]));
    expect(res.body.units[0].sellable).toBe(true);
  });

  it("subtracts active booking allocations from inventory capacity", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findMany.mockResolvedValueOnce([
      {
        id: UNIT_ID,
        propertyId: PROPERTY_ID,
        name: "Dorm 101",
        roomOption: "SHARED",
        kind: "BED",
        capacity: 4,
        isActive: true,
        revision: 1,
        property: {
          id: PROPERTY_ID,
          name: "Bellavent",
          locality: "Bellandur",
          zone: "East",
          status: "PUBLISHED",
          archived: false,
        },
        blocks: [],
      },
    ]);
    mockPrisma.booking.findMany.mockResolvedValueOnce([
      { unitId: UNIT_ID, checkIn: "2026-12-11", checkOut: "2026-12-13", quantity: 3 },
    ]);

    const res = await agent.get("/api/admin/inventory?from=2026-12-10&days=4");
    expect(res.status).toBe(200);
    expect(
      res.body.units[0].calendar.map((cell: { status: string; availableQuantity: number }) => [
        cell.status,
        cell.availableQuantity,
      ]),
    ).toEqual([
      ["AVAILABLE", 4],
      ["PARTIAL", 1],
      ["PARTIAL", 1],
      ["AVAILABLE", 4],
    ]);
  });

  it("rejects overlapping blocks that exceed unit capacity and creates valid blocks", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.update.mockResolvedValue({
      id: UNIT_ID,
      capacity: 4,
      archived: false,
      revision: 2,
    });
    mockPrisma.unitBlock.findMany.mockResolvedValueOnce([
      { from: "2026-12-10", to: "2026-12-15", blockedQuantity: 3 },
    ]);

    const conflictRes = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      blockedQuantity: 2,
      reason: "Plumbing repair",
    });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.code).toBe("BLOCK_CAPACITY_CONFLICT");

    mockPrisma.unitBlock.findMany.mockResolvedValueOnce([]);
    mockPrisma.unitBlock.create.mockResolvedValueOnce({
      id: BLOCK_ID,
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      blockedQuantity: 2,
      reason: "Plumbing repair",
      archived: false,
    });

    const okRes = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      blockedQuantity: 2,
      reason: "Plumbing repair",
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.block.blockedQuantity).toBe(2);
  });

  it("runs block writes in a transaction that bumps the unit revision", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.update.mockResolvedValue({
      id: UNIT_ID,
      capacity: 4,
      archived: false,
      revision: 6,
    });
    mockPrisma.unitBlock.findMany.mockResolvedValueOnce([]);
    mockPrisma.unitBlock.create.mockImplementationOnce(async (args: { data: object }) => ({
      id: BLOCK_ID,
      ...args.data,
    }));
    const res = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      blockedQuantity: 2,
      reason: "Offline reservation",
      expectedRevision: 5,
    });
    expect(res.status).toBe(201);
    expect(res.body.block).toMatchObject({ state: "BLOCKED", blockedQuantity: 2 });
    expect(mockPrisma.$transaction).toHaveBeenCalled();
    expect(mockPrisma.unit.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { revision: { increment: 1 } } }),
    );
  });

  it("rejects a stale revision, new confirmation records and edits to legacy records", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.update.mockResolvedValue({
      id: UNIT_ID,
      capacity: 4,
      archived: false,
      revision: 9,
    });
    const stale = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      blockedQuantity: 1,
      reason: "Repair",
      expectedRevision: 4,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("STALE_REVISION");
    expect(mockPrisma.unitBlock.create).not.toHaveBeenCalled();

    const confirmation = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      state: "CONFIRMED_OPEN",
      from: "2026-12-12",
      to: "2026-12-14",
      reason: "Owner confirmed",
    });
    expect(confirmation.status).toBe(400);

    mockPrisma.unitBlock.findUnique.mockResolvedValueOnce({
      id: BLOCK_ID,
      unitId: UNIT_ID,
      state: "CONFIRMED_OPEN",
      from: "2026-12-10",
      to: "2026-12-12",
      blockedQuantity: 0,
      archived: false,
    });
    const legacyEdit = await agent
      .patch(`/api/admin/inventory/blocks/${BLOCK_ID}`)
      .send({ to: "2026-12-20" });
    expect(legacyEdit.status).toBe(409);
    expect(legacyEdit.body.code).toBe("LEGACY_RECORD");
  });

  it("maps a MongoDB write conflict to 409 CONCURRENT_UPDATE", async () => {
    const agent = await loginAsAdmin();
    const { Prisma } = await import("@prisma/client");
    mockPrisma.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Write conflict", {
        code: "P2034",
        clientVersion: "6",
      }),
    );
    const res = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      blockedQuantity: 1,
      reason: "Repair",
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONCURRENT_UPDATE");
  });

  it("requires a quantity of at least 1 on blocks", async () => {
    const agent = await loginAsAdmin();
    const missing = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      reason: "x1",
    });
    const zero = await agent.post("/api/admin/inventory/blocks").send({
      unitId: UNIT_ID,
      from: "2026-12-12",
      to: "2026-12-14",
      blockedQuantity: 0,
      reason: "x1",
    });
    expect(missing.status).toBe(400);
    expect(zero.status).toBe(400);
  });

  it("permanently deletes a unit with no dependent blocks (admin only)", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findUnique.mockResolvedValueOnce({ id: UNIT_ID });
    mockPrisma.unit.update.mockResolvedValueOnce({
      id: UNIT_ID,
      capacity: 2,
      archived: false,
      revision: 1,
    });
    mockPrisma.unitBlock.count.mockResolvedValueOnce(0);
    mockPrisma.unit.delete.mockResolvedValueOnce({ id: UNIT_ID });

    const res = await agent.delete(`/api/admin/units/${UNIT_ID}`);
    expect(res.status).toBe(200);
    expect(res.body.deleted).toBe(true);
    expect(mockPrisma.unit.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: UNIT_ID } }),
    );
  });

  it("rejects deletion when dependent blocks exist", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findUnique.mockResolvedValueOnce({ id: UNIT_ID });
    mockPrisma.unit.update.mockResolvedValueOnce({
      id: UNIT_ID,
      capacity: 2,
      archived: false,
      revision: 1,
    });
    mockPrisma.unitBlock.count.mockResolvedValueOnce(3);

    const res = await agent.delete(`/api/admin/units/${UNIT_ID}`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("HAS_DEPENDENTS");
    expect(mockPrisma.unit.delete).not.toHaveBeenCalled();
  });

  it("protects a room referenced by a booking from permanent deletion", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findUnique.mockResolvedValueOnce({ id: UNIT_ID });
    mockPrisma.unit.update.mockResolvedValueOnce({
      id: UNIT_ID,
      capacity: 2,
      archived: false,
      revision: 1,
    });
    mockPrisma.unitBlock.count.mockResolvedValueOnce(0);
    mockPrisma.booking.count.mockResolvedValueOnce(1);

    const res = await agent.delete(`/api/admin/units/${UNIT_ID}`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("HAS_BOOKINGS");
    expect(mockPrisma.unit.delete).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated deletion", async () => {
    const res = await request(app).delete(`/api/admin/units/${UNIT_ID}`);
    expect(res.status).toBe(401);
  });
});
