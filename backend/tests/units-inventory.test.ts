import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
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
    },
    unitBlock: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
}));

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
    });

    expect(res.status).toBe(201);
    expect(res.body.unit.capacity).toBe(4);
  });

  it("blocks lowering capacity below an active future block", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findUnique.mockResolvedValue({
      id: UNIT_ID,
      capacity: 4,
      property: { roomOptions: ["SHARED"] },
    });
    mockPrisma.unitBlock.findFirst.mockResolvedValue({
      id: BLOCK_ID,
      blockedQuantity: 3,
    });

    const res = await agent.patch(`/api/admin/units/${UNIT_ID}`).send({ capacity: 2 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("CAPACITY_CONFLICT");
  });

  it("computes daily availability from unit capacity minus checkout-exclusive blocks", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findMany.mockResolvedValue([
      {
        id: UNIT_ID,
        propertyId: PROPERTY_ID,
        property: { id: PROPERTY_ID, name: "Bellavent Coed", locality: "Bellandur", zone: "East" },
        name: "Dorm 101",
        roomOption: "SHARED",
        kind: "BED",
        capacity: 4,
        isActive: true,
        blocks: [
          {
            id: BLOCK_ID,
            unitId: UNIT_ID,
            from: "2026-12-11",
            to: "2026-12-13",
            blockedQuantity: 2,
            reason: "Owner hold",
          },
        ],
      },
    ]);

    const res = await agent.get("/api/admin/inventory?from=2026-12-10&days=4");
    expect(res.status).toBe(200);
    expect(res.body.dates).toEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(res.body.units[0].calendar).toEqual([
      { date: "2026-12-10", capacity: 4, blockedQuantity: 0, availableQuantity: 4 },
      { date: "2026-12-11", capacity: 4, blockedQuantity: 2, availableQuantity: 2 },
      { date: "2026-12-12", capacity: 4, blockedQuantity: 2, availableQuantity: 2 },
      { date: "2026-12-13", capacity: 4, blockedQuantity: 0, availableQuantity: 4 },
    ]);
  });

  it("rejects overlapping blocks that exceed unit capacity and creates valid blocks", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.unit.findUnique.mockResolvedValue({
      id: UNIT_ID,
      capacity: 4,
      archived: false,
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
});
