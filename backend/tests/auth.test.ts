import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import request from "supertest";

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
  },
}));

vi.mock("../src/db/prisma.js", () => ({
  prisma: mockPrisma,
}));

import { createApp } from "../src/app.js";

describe("Admin auth API", () => {
  let app: ReturnType<typeof createApp>;
  let adminHash: string;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = "mongodb+srv://test:test@cluster.example.com/toliv";
    process.env.JWT_SECRET = "test-jwt-secret-must-be-at-least-16-chars";
    process.env.JWT_EXPIRES_IN = "1h";
    process.env.COOKIE_NAME = "toliv_admin_token";
    process.env.FRONTEND_ORIGIN = "http://localhost:5173";

    adminHash = await bcrypt.hash("12345678", 4);
    app = createApp();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 on /api/health when MongoDB ping succeeds", async () => {
    mockPrisma.$runCommandRaw.mockResolvedValue({ ok: 1 });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: "connected" });
  });

  it("logs in an active ADMIN user, sets httpOnly cookie, and omits passwordHash", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "675400000000000000000001",
      email: "toliv.admin@gmail.com",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
    });

    const res = await request(app)
      .post("/api/admin/auth/login")
      .send({ email: "  TOLIV.ADMIN@gmail.com ", password: "12345678" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      user: {
        id: "675400000000000000000001",
        email: "toliv.admin@gmail.com",
        role: "ADMIN",
      },
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "toliv.admin@gmail.com" } }),
    );

    const cookies = res.headers["set-cookie"];
    expect(Array.isArray(cookies)).toBe(true);
    expect(cookies?.[0]).toContain("toliv_admin_token=");
    expect(cookies?.[0]).toContain("HttpOnly");
  });

  it("rejects invalid email or short password with 400 validation error", async () => {
    const res = await request(app)
      .post("/api/admin/auth/login")
      .send({ email: "not-an-email", password: "123" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("rejects wrong password with 401", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "675400000000000000000001",
      email: "toliv.admin@gmail.com",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
    });

    const res = await request(app)
      .post("/api/admin/auth/login")
      .send({ email: "toliv.admin@gmail.com", password: "wrong-password" });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("INVALID_CREDENTIALS");
  });

  it("rejects a non-admin account on the admin login with 403", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "675400000000000000000002",
      email: "guest@example.com",
      passwordHash: adminHash,
      role: "CUSTOMER",
      isActive: true,
    });

    const res = await request(app)
      .post("/api/admin/auth/login")
      .send({ email: "guest@example.com", password: "12345678" });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
  });

  it("rejects inactive admin on login with 403", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "675400000000000000000001",
      email: "toliv.admin@gmail.com",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: false,
    });

    const res = await request(app)
      .post("/api/admin/auth/login")
      .send({ email: "toliv.admin@gmail.com", password: "12345678" });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ACCOUNT_INACTIVE");
  });

  it("rejects /api/admin/auth/me without auth cookie with 401", async () => {
    const res = await request(app).get("/api/admin/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("UNAUTHORIZED");
  });

  it("returns authenticated admin on /api/admin/auth/me and clears cookie on logout", async () => {
    const agent = request.agent(app);

    mockPrisma.user.findUnique.mockResolvedValue({
      id: "675400000000000000000001",
      email: "toliv.admin@gmail.com",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
    });

    const loginRes = await agent
      .post("/api/admin/auth/login")
      .send({ email: "toliv.admin@gmail.com", password: "12345678" });
    expect(loginRes.status).toBe(200);

    const meRes = await agent.get("/api/admin/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body).toMatchObject({
      user: {
        id: "675400000000000000000001",
        email: "toliv.admin@gmail.com",
        role: "ADMIN",
      },
    });

    const logoutRes = await agent.post("/api/admin/auth/logout");
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body).toEqual({ ok: true });

    const meAfterLogout = await agent.get("/api/admin/auth/me");
    expect(meAfterLogout.status).toBe(401);
  });

  it("revokes the session (401) if the account role changes after login", async () => {
    const agent = request.agent(app);

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "675400000000000000000001",
      email: "toliv.admin@gmail.com",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
    });

    await agent
      .post("/api/admin/auth/login")
      .send({ email: "toliv.admin@gmail.com", password: "12345678" });

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "675400000000000000000001",
      email: "toliv.admin@gmail.com",
      role: "CUSTOMER",
      isActive: true,
    });

    const meRes = await agent.get("/api/admin/auth/me");
    expect(meRes.status).toBe(401);
    expect(meRes.body.code).toBe("UNAUTHORIZED");
  });
});
