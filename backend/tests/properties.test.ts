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
    amenity: {
      findMany: vi.fn(),
    },
    property: {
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
const AMENITY_ID = "675400000000000000000011";
const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

function samplePropertyRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PROPERTY_ID,
    slug: "bellavent-coed",
    name: "Bellavent Coed",
    locality: "Bellandur",
    zone: "East",
    address: "Green Glen Layout, Bellandur",
    landmark: "RMZ Ecoworld",
    description: "Co-living stay in Bellandur.",
    genderPolicy: "COED",
    roomOptions: ["PRIVATE", "SHARED"],
    highlights: ["Private/Shared Stay", "Meals Too"],
    houseRules: ["Quiet hours after 11 PM"],
    checkInOutPolicy: ["Check-in 12:00 PM", "Check-out 10:00 AM"],
    depositTerms: ["1 month refundable deposit"],
    cancellationTerms: ["7 days notice before check-in"],
    monthlyTier: "BASIC PLUS",
    monthlyMin: 12000,
    monthlyMax: 17000,
    photos: [{ id: "p1", data: TINY_PNG, alt: "Building front", order: 0 }],
    status: "PUBLISHED",
    statusReason: null,
    archived: false,
    amenityIds: [AMENITY_ID],
    amenities: [
      {
        id: AMENITY_ID,
        name: "Wi-Fi",
        isActive: true,
      },
    ],
    createdById: ADMIN_ID,
    updatedById: null,
    createdAt: new Date("2026-12-07T00:00:00.000Z"),
    updatedAt: new Date("2026-12-07T00:00:00.000Z"),
    ...overrides,
  };
}

describe("Properties API", () => {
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

  it("public GET /api/properties only queries PUBLISHED non-archived records and hides admin fields", async () => {
    mockPrisma.property.findMany.mockResolvedValue([samplePropertyRow()]);

    const res = await request(app).get("/api/properties?locality=Bellandur&roomOption=PRIVATE");

    expect(res.status).toBe(200);
    expect(mockPrisma.property.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "PUBLISHED",
          archived: false,
          roomOptions: { has: "PRIVATE" },
        }),
      }),
    );
    expect(res.body.properties[0].createdById).toBeUndefined();
    expect(res.body.properties[0].archived).toBeUndefined();
    expect(res.body.properties[0].amenities).toEqual([{ id: AMENITY_ID, name: "Wi-Fi" }]);
  });

  it("public GET /api/properties/:slug returns 404 when not found or unpublished", async () => {
    mockPrisma.property.findFirst.mockResolvedValue(null);

    const res = await request(app).get("/api/properties/draft-house");
    expect(res.status).toBe(404);
  });

  it("rejects unauthenticated property writes with 401", async () => {
    const res = await request(app).post("/api/admin/properties").send({});
    expect(res.status).toBe(401);
  });

  it("validates roomOptions enum, array policy fields, monthly bounds, and statusReason on create", async () => {
    const agent = await loginAsAdmin();

    const invalidRoomRes = await agent.post("/api/admin/properties").send({
      name: "Test Stay",
      locality: "Bellandur",
      zone: "East",
      roomOptions: ["INVALID_TYPE"],
    });
    expect(invalidRoomRes.status).toBe(400);
    expect(invalidRoomRes.body.code).toBe("VALIDATION_ERROR");

    const invalidStatusRes = await agent.post("/api/admin/properties").send({
      name: "Test Stay",
      locality: "Bellandur",
      zone: "East",
      roomOptions: ["PRIVATE"],
      status: "REJECTED",
    });
    expect(invalidStatusRes.status).toBe(400);
    expect(invalidStatusRes.body.details.statusReason).toBeDefined();

    const invalidRangeRes = await agent.post("/api/admin/properties").send({
      name: "Test Stay",
      locality: "Bellandur",
      zone: "East",
      roomOptions: ["PRIVATE"],
      monthlyMin: 20000,
      monthlyMax: 15000,
    });
    expect(invalidRangeRes.status).toBe(400);
    expect(invalidRangeRes.body.details.monthlyMin).toBeDefined();
  });

  it("rejects invalid or inactive amenityIds on create", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.amenity.findMany.mockResolvedValue([]);

    const res = await agent.post("/api/admin/properties").send({
      name: "Bellavent Coed",
      locality: "Bellandur",
      zone: "East",
      roomOptions: ["PRIVATE"],
      amenityIds: [AMENITY_ID],
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_AMENITIES");
  });

  it("creates a property with array policy fields, base64 photo, and connected amenities", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.amenity.findMany.mockResolvedValue([{ id: AMENITY_ID }]);
    mockPrisma.property.create.mockResolvedValue(samplePropertyRow({ status: "DRAFT" }));

    const res = await agent.post("/api/admin/properties").send({
      name: "Bellavent Coed",
      locality: "Bellandur",
      zone: "East",
      roomOptions: ["PRIVATE", "SHARED"],
      houseRules: ["Quiet hours after 11 PM"],
      checkInOutPolicy: ["Check-in 12:00 PM"],
      depositTerms: ["1 month refundable deposit"],
      cancellationTerms: ["7 days notice before check-in"],
      photos: [{ data: TINY_PNG, alt: "Building front" }],
      amenityIds: [AMENITY_ID],
    });

    expect(res.status).toBe(201);
    expect(res.body.property.slug).toBe("bellavent-coed");
    expect(res.body.property.houseRules).toEqual(["Quiet hours after 11 PM"]);
    expect(res.body.property.createdById).toBe(ADMIN_ID);
  });

  it("enforces merged invariants on PATCH (e.g., DISABLED requires statusReason)", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.property.findUnique.mockResolvedValue(samplePropertyRow());

    const missingReason = await agent
      .patch(`/api/admin/properties/${PROPERTY_ID}`)
      .send({ status: "DISABLED" });
    expect(missingReason.status).toBe(400);
    expect(missingReason.body.details.statusReason).toBeDefined();

    mockPrisma.property.update.mockResolvedValue(
      samplePropertyRow({ status: "DISABLED", statusReason: "Maintenance" }),
    );
    const validUpdate = await agent
      .patch(`/api/admin/properties/${PROPERTY_ID}`)
      .send({ status: "DISABLED", statusReason: "Maintenance" });
    expect(validUpdate.status).toBe(200);
    expect(validUpdate.body.property.status).toBe("DISABLED");
    expect(validUpdate.body.property.statusReason).toBe("Maintenance");
  });

  it("archives a property via PATCH /api/admin/properties/:id/archive", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.property.findUnique.mockResolvedValue({ id: PROPERTY_ID });
    mockPrisma.property.update.mockResolvedValue(samplePropertyRow({ archived: true }));

    const res = await agent
      .patch(`/api/admin/properties/${PROPERTY_ID}/archive`)
      .send({ archived: true });

    expect(res.status).toBe(200);
    expect(res.body.property.archived).toBe(true);
  });
});
