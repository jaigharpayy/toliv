import { Prisma } from "@prisma/client";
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
const USER_ID = "675400000000000000000002";
const AMENITY_ID = "675400000000000000000011";

describe("Amenities API", () => {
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

  it("lists active amenities publicly on GET /api/amenities", async () => {
    mockPrisma.amenity.findMany.mockResolvedValue([
      {
        id: AMENITY_ID,
        name: "Wi-Fi",
      },
    ]);

    const res = await request(app).get("/api/amenities");

    expect(res.status).toBe(200);
    expect(res.body.amenities).toEqual([{ id: AMENITY_ID, name: "Wi-Fi" }]);
    expect(mockPrisma.amenity.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  it("rejects unauthenticated access to /api/admin/amenities", async () => {
    const res = await request(app).get("/api/admin/amenities");
    expect(res.status).toBe(401);
  });

  it("revokes a session whose account role changed (401)", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: USER_ID,
      email: "user@example.com",
      role: "CUSTOMER",
      isActive: true,
    });

    const res = await agent.get("/api/admin/amenities");
    expect(res.status).toBe(401);
  });

  it("allows ADMIN to create a custom amenity", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.amenity.create.mockResolvedValue({
      id: AMENITY_ID,
      name: "Rooftop Lounge",
      isActive: true,
      createdAt: new Date("2026-12-07T00:00:00.000Z"),
      updatedAt: new Date("2026-12-07T00:00:00.000Z"),
    });

    const res = await agent.post("/api/admin/amenities").send({
      name: "  Rooftop Lounge ",
    });

    expect(res.status).toBe(201);
    expect(res.body.amenity.name).toBe("Rooftop Lounge");
    expect(mockPrisma.amenity.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          name: "Rooftop Lounge",
          isActive: true,
        },
      }),
    );
  });

  it("returns 409 on duplicate amenity name", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.amenity.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.19.3",
      }),
    );

    const res = await agent.post("/api/admin/amenities").send({ name: "Wi-Fi" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONFLICT");
  });

  it("updates an amenity and returns 404 when missing", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.amenity.findUnique.mockResolvedValueOnce(null);

    const missingRes = await agent
      .patch(`/api/admin/amenities/${AMENITY_ID}`)
      .send({ isActive: false });
    expect(missingRes.status).toBe(404);

    mockPrisma.amenity.findUnique.mockResolvedValueOnce({ id: AMENITY_ID });
    mockPrisma.amenity.update.mockResolvedValueOnce({
      id: AMENITY_ID,
      name: "Rooftop Lounge",
      isActive: false,
      createdAt: new Date("2026-12-07T00:00:00.000Z"),
      updatedAt: new Date("2026-12-07T00:00:00.000Z"),
    });

    const okRes = await agent
      .patch(`/api/admin/amenities/${AMENITY_ID}`)
      .send({ isActive: false });
    expect(okRes.status).toBe(200);
    expect(okRes.body.amenity.isActive).toBe(false);
  });
});
