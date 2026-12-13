/**
 * End-to-end authentication and RBAC checks against a real MongoDB.
 *
 * Runs only when TEST_DATABASE_URL points at a local replica set, for example:
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27027/toliv_rbac_test?replicaSet=rs0&directConnection=true" npx vitest run tests/rbac.integration.test.ts
 * It clears dependent collections before properties/users, so it refuses any non-local host.
 */
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { requireSafeIntegrationDatabase } from "./integration-safety.js";

const url = requireSafeIntegrationDatabase(process.env["TEST_DATABASE_URL"] ?? "", "rbac");
const isLocal = Boolean(url);
const suite = url && isLocal ? describe : describe.skip;

if (url && !isLocal) {
  throw new Error("TEST_DATABASE_URL must point at a local MongoDB; refusing to write elsewhere.");
}

suite("Authentication and RBAC (real MongoDB)", () => {
  let app: import("express").Express;
  let prisma: import("@prisma/client").PrismaClient;
  const password = "Correct-horse-42";
  let ownerAProperty = "";
  let ownerBProperty = "";

  async function wipe() {
    await prisma.ledgerEntry.deleteMany({});
    await prisma.invoice.deleteMany({});
    await prisma.booking.deleteMany({});
    await prisma.quote.deleteMany({});
    await prisma.unitBlock.deleteMany({});
    await prisma.unit.deleteMany({});
    await prisma.enquiry.deleteMany({});
    await prisma.property.deleteMany({});
    await prisma.user.deleteMany({});
  }

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = url;
    process.env.JWT_SECRET = "integration-secret-at-least-32-characters";
    process.env.JWT_EXPIRES_IN = "1h";
    process.env.COOKIE_NAME = "toliv_admin_token";
    process.env.FRONTEND_ORIGIN = "http://localhost:8080";
    ({ prisma } = await import("../src/db/prisma.js"));
    const { createApp } = await import("../src/app.js");
    app = createApp() as import("express").Express;

    await wipe();
    // A legacy-shaped admin: no name, permissions or tokenVersion fields.
    await prisma.$runCommandRaw({
      insert: "users",
      documents: [
        {
          email: "admin@toliv.test",
          passwordHash: await bcrypt.hash(password, 4),
          role: "ADMIN",
          isActive: true,
          createdAt: { $date: new Date().toISOString() },
          updatedAt: { $date: new Date().toISOString() },
        },
      ],
    });
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@toliv.test" } });
    const base = {
      locality: "Bellandur",
      zone: "East",
      createdById: admin.id,
      status: "PUBLISHED" as const,
    };
    ownerAProperty = (
      await prisma.property.create({ data: { ...base, slug: "rbac-a", name: "RBAC A" } })
    ).id;
    ownerBProperty = (
      await prisma.property.create({ data: { ...base, slug: "rbac-b", name: "RBAC B" } })
    ).id;
  });

  afterAll(async () => {
    if (prisma) await wipe();
    await prisma?.$disconnect();
  });

  const login = async (portal: string, email: string, pw = password) => {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/login").send({ portal, email, password: pw });
    return { agent, res };
  };

  it("keeps legacy admin accounts working on both login endpoints", async () => {
    const legacy = await request(app)
      .post("/api/admin/auth/login")
      .send({ email: "admin@toliv.test", password });
    expect(legacy.status).toBe(200);
    const { res } = await login("admin", "admin@toliv.test");
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ role: "ADMIN", portal: "admin" });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it("rejects the wrong portal, wrong password and unknown email", async () => {
    expect((await login("customer", "admin@toliv.test")).res.body.code).toBe("WRONG_PORTAL");
    expect((await login("admin", "admin@toliv.test", "Wrong-pass-99")).res.status).toBe(401);
    expect((await login("admin", "nobody@toliv.test")).res.status).toBe(401);
  });

  it("lets customers self-register only as CUSTOMER and blocks role injection", async () => {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/register").send({
      name: "Casey Customer",
      email: "casey@toliv.test",
      password,
      role: "ADMIN",
      permissions: ["properties.write"],
    });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ role: "CUSTOMER", permissions: [] });
    expect((await agent.get("/api/auth/me")).body.user.email).toBe("casey@toliv.test");
    expect((await agent.get("/api/admin/properties")).status).toBe(403);
    expect((await agent.get("/api/admin/users")).status).toBe(403);
    expect((await agent.get("/api/owner/properties")).status).toBe(403);
    const dup = await request(app)
      .post("/api/auth/register")
      .send({ name: "Dup", email: "casey@toliv.test", password });
    expect(dup.status).toBe(409);
    const weak = await request(app)
      .post("/api/auth/register")
      .send({ name: "Weak", email: "weak@toliv.test", password: "short" });
    expect(weak.status).toBe(400);
  });

  it("only ADMIN can create staff and owners; staff permissions are enforced per action", async () => {
    const { agent: admin } = await login("admin", "admin@toliv.test");
    const staff = await admin.post("/api/admin/users").send({
      role: "COMPANY_STAFF",
      email: "sam@toliv.test",
      name: "Sam Staff",
      password,
      permissions: ["properties.read"],
    });
    expect(staff.status).toBe(201);
    expect(staff.body.user.permissions).toEqual(["properties.read"]);
    const adminAttempt = await admin
      .post("/api/admin/users")
      .send({ role: "ADMIN", email: "evil@toliv.test", name: "Evil", password });
    expect(adminAttempt.status).toBe(400);

    const { agent: sam } = await login("staff", "sam@toliv.test");
    expect((await sam.get("/api/admin/properties")).status).toBe(200);
    expect(
      (await sam.post("/api/admin/properties").send({ name: "X", locality: "Y", zone: "Z" }))
        .status,
    ).toBe(403);
    expect((await sam.get("/api/admin/enquiries")).status).toBe(403);
    expect((await sam.get("/api/admin/users")).status).toBe(403);
    expect(
      (
        await sam
          .post("/api/admin/users")
          .send({ role: "COMPANY_STAFF", email: "x@toliv.test", name: "X Y", password })
      ).status,
    ).toBe(403);

    // Permission changes apply on the next request without signing in again.
    await admin
      .patch(`/api/admin/users/${staff.body.user.id}`)
      .send({ permissions: ["enquiries.write"] });
    expect((await sam.get("/api/admin/enquiries")).status).toBe(200);
    expect((await sam.get("/api/admin/properties")).status).toBe(403);

    // Settings matrix: a write grant stores its read grant and dependencies; revoking applies at once.
    const granted = await admin
      .patch(`/api/admin/users/${staff.body.user.id}`)
      .send({ permissions: ["properties.write", "invoices.read"] });
    expect(granted.body.user.permissions).toEqual([
      "properties.read",
      "properties.write",
      "amenities.read",
      "invoices.read",
    ]);
    const stored = await prisma.user.findUnique({ where: { id: staff.body.user.id } });
    expect(stored?.permissions).toEqual(granted.body.user.permissions);
    expect((await sam.get("/api/admin/invoices")).status).toBe(200);
    expect((await sam.get("/api/admin/enquiries")).status).toBe(403);
    await admin.patch(`/api/admin/users/${staff.body.user.id}`).send({ permissions: [] });
    expect((await sam.get("/api/admin/invoices")).status).toBe(403);
    expect((await sam.get("/api/admin/properties")).status).toBe(403);
  });

  it("isolates owners to their assigned properties", async () => {
    const { agent: admin } = await login("admin", "admin@toliv.test");
    for (const [email, prop] of [
      ["olive@toliv.test", ownerAProperty],
      ["oscar@toliv.test", ownerBProperty],
    ] as const) {
      const res = await admin.post("/api/admin/users").send({
        role: "PROPERTY_OWNER",
        email,
        name: "Owner Person",
        password,
        propertyIds: [prop],
      });
      expect(res.status).toBe(201);
      expect(res.body.user.propertyIds).toEqual([prop]);
    }
    const { agent: olive } = await login("owner", "olive@toliv.test");
    const list = await olive.get("/api/owner/properties");
    expect(list.body.properties.map((p: { id: string }) => p.id)).toEqual([ownerAProperty]);
    expect((await olive.get(`/api/owner/properties/${ownerBProperty}`)).status).toBe(404);
    expect((await olive.get("/api/admin/properties")).status).toBe(403);

    // Owner permissions: no stored grants means the full owner portal (existing accounts).
    const oliveId = (await prisma.user.findUnique({ where: { email: "olive@toliv.test" } }))!.id;
    const me = await olive.get("/api/auth/me");
    expect(me.body.user.permissions).toEqual([
      "properties.read",
      "inventory.read",
      "bookings.read",
      "invoices.read",
    ]);
    expect((await olive.get("/api/owner/bookings")).status).toBe(200);
    expect((await olive.get("/api/owner/invoices")).status).toBe(200);

    // Unsupported or empty owner grants are refused; admin-only keys never reach owners.
    for (const permissions of [["properties.write"], ["enquiries.read"], []]) {
      const bad = await admin.patch(`/api/admin/users/${oliveId}`).send({ permissions });
      expect(bad.status).toBe(400);
    }

    // Revoke bookings + finance; inventory.read implies properties.read.
    const narrowed = await admin
      .patch(`/api/admin/users/${oliveId}`)
      .send({ permissions: ["inventory.read"] });
    expect(narrowed.status).toBe(200);
    expect(narrowed.body.user.permissions).toEqual(["properties.read", "inventory.read"]);
    expect((await prisma.user.findUnique({ where: { id: oliveId } }))!.permissions).toEqual([
      "properties.read",
      "inventory.read",
    ]);
    expect((await olive.get("/api/owner/bookings")).status).toBe(403);
    expect((await olive.get("/api/owner/invoices")).status).toBe(403);
    expect((await olive.get("/api/owner/properties")).status).toBe(200);
    const dash = await olive.get("/api/owner/dashboard");
    expect(dash.status).toBe(200);
    expect(dash.body.activeBookings).toBeNull();
    expect(dash.body.collectedPaise).toBeNull();
    // Still scoped to her own records, and never admin routes.
    expect((await olive.get(`/api/owner/properties/${ownerBProperty}`)).status).toBe(404);
    expect((await olive.get("/api/admin/inventory")).status).toBe(403);

    // Re-grant applies on the next request, and survives a fresh login.
    await admin.patch(`/api/admin/users/${oliveId}`).send({ permissions: ["bookings.read"] });
    expect((await olive.get("/api/owner/bookings")).status).toBe(200);
    expect((await olive.get("/api/owner/properties")).status).toBe(403);
    const { agent: again } = await login("owner", "olive@toliv.test");
    expect((await again.get("/api/auth/me")).body.user.permissions).toEqual(["bookings.read"]);
    expect((await again.get("/api/owner/invoices")).status).toBe(403);

    // Oscar is unaffected by Olive's grants.
    const { agent: oscar } = await login("owner", "oscar@toliv.test");
    expect((await oscar.get("/api/owner/invoices")).status).toBe(200);
  });

  it("lets only ADMIN reset staff and owner passwords; their self-service change is 403", async () => {
    const { agent: admin } = await login("admin", "admin@toliv.test");
    for (const [portal, email] of [
      ["staff", "sam@toliv.test"],
      ["owner", "olive@toliv.test"],
    ] as const) {
      const { agent } = await login(portal, email);
      const self = await agent
        .post("/api/auth/me/password")
        .send({ currentPassword: password, newPassword: "Self-chosen-123" });
      expect(self.status).toBe(403);
      expect((await login(portal, email)).res.status).toBe(200);

      const target = await prisma.user.findUniqueOrThrow({ where: { email } });
      const reset = await admin
        .patch(`/api/admin/users/${target.id}`)
        .send({ password: "Admin-reset-456" });
      expect(reset.status).toBe(200);
      expect(JSON.stringify(reset.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
      // The reset ends existing sessions and the new password works.
      expect((await agent.get("/api/auth/me")).status).toBe(401);
      expect((await login(portal, email, "Admin-reset-456")).res.status).toBe(200);
      await admin.patch(`/api/admin/users/${target.id}`).send({ password });
    }
    const users = await admin.get("/api/admin/users");
    expect(JSON.stringify(users.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it("keeps customers out of User Management, including direct API calls", async () => {
    const { agent: admin } = await login("admin", "admin@toliv.test");
    const customer = await prisma.user.findUniqueOrThrow({ where: { email: "casey@toliv.test" } });
    const { agent: casey } = await login("customer", "casey@toliv.test");

    const list = await admin.get("/api/admin/users");
    expect(list.status).toBe(200);
    expect(list.body.users.some((u: { role: string }) => u.role === "CUSTOMER")).toBe(false);
    expect(list.body.users.some((u: { role: string }) => u.role === "ADMIN")).toBe(true);
    expect((await admin.get("/api/admin/users?role=CUSTOMER")).status).toBe(400);
    expect((await admin.get("/api/admin/users?q=casey")).body.users).toEqual([]);

    for (const body of [
      { password: "Admin-reset-456" },
      { isActive: false },
      { name: "Renamed By Admin" },
    ]) {
      const res = await admin.patch(`/api/admin/users/${customer.id}`).send(body);
      expect(res.status).toBe(403);
    }
    expect((await admin.post(`/api/admin/users/${customer.id}/revoke-sessions`)).status).toBe(403);
    expect((await admin.post(`/api/admin/users/${customer.id}/invitation`)).status).toBe(404);
    const adminId = (await prisma.user.findUniqueOrThrow({ where: { email: "admin@toliv.test" } }))
      .id;
    expect((await admin.patch(`/api/admin/users/${adminId}`).send({ name: "Other" })).status).toBe(
      403,
    );
    expect((await admin.post(`/api/admin/users/${adminId}/revoke-sessions`)).status).toBe(403);

    // The customer record and session are untouched and self-service still works.
    const after = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
    expect(after).toMatchObject({
      isActive: true,
      passwordHash: customer.passwordHash,
      name: customer.name,
      tokenVersion: customer.tokenVersion,
    });
    expect((await casey.get("/api/auth/me")).status).toBe(200);
    expect((await casey.patch("/api/auth/me").send({ name: "Casey Self" })).status).toBe(200);
    expect((await login("customer", "casey@toliv.test")).res.status).toBe(200);

    // Other roles cannot reach User Management at all.
    for (const [portal, email] of [
      ["staff", "sam@toliv.test"],
      ["owner", "olive@toliv.test"],
      ["customer", "casey@toliv.test"],
    ] as const) {
      const { agent } = await login(portal, email);
      expect((await agent.get("/api/admin/users")).status).toBe(403);
      expect(
        (await agent.patch(`/api/admin/users/${customer.id}`).send({ isActive: false })).status,
      ).toBe(403);
    }
  });

  it("onboards corporate employees by invitation with a verified company domain", async () => {
    const { agent: admin } = await login("admin", "admin@toliv.test");
    const wrongDomain = await admin.post("/api/admin/users/invitations").send({
      email: "eve@gmail.com",
      name: "Eve Employee",
      companyName: "Acme",
      companyDomain: "acme.example",
    });
    expect(wrongDomain.status).toBe(400);

    const invite = await admin.post("/api/admin/users/invitations").send({
      email: "erin@acme.example",
      name: "Erin Employee",
      companyName: "Acme",
      companyDomain: "acme.example",
    });
    expect(invite.status).toBe(201);
    const token = invite.body.invitationToken as string;
    const stored = await prisma.user.findUniqueOrThrow({ where: { email: "erin@acme.example" } });
    expect(stored.invitation?.tokenHash).not.toBe(token);

    expect((await login("corporate", "erin@acme.example")).res.status).toBe(401);
    const preview = await request(app).get(`/api/auth/invitations/${token}`);
    expect(preview.body.invitation).toMatchObject({
      email: "erin@acme.example",
      companyName: "Acme",
    });

    const employee = request.agent(app);
    const accepted = await employee
      .post("/api/auth/invitations/accept")
      .send({ token, name: "Erin Employee", password });
    expect(accepted.status).toBe(200);
    expect(accepted.body.user).toMatchObject({ role: "CORPORATE_EMPLOYEE", companyName: "Acme" });
    expect((await employee.get("/api/auth/me")).status).toBe(200);
    expect(
      (
        await request(app)
          .post("/api/auth/invitations/accept")
          .send({ token, name: "Again", password })
      ).status,
    ).toBe(404);
    expect((await login("corporate", "erin@acme.example")).res.status).toBe(200);
  });

  it("revokes sessions on logout, deactivation, admin revoke and password change", async () => {
    const { agent: admin } = await login("admin", "admin@toliv.test");
    const casey = (await login("customer", "casey@toliv.test")).agent;
    expect((await casey.post("/api/auth/logout")).status).toBe(200);
    expect((await casey.get("/api/auth/me")).status).toBe(401);

    // Admin revoke applies to managed roles (staff here), never to customers.
    const samAgentForRevoke = (await login("staff", "sam@toliv.test")).agent;
    const samForRevoke = await prisma.user.findUniqueOrThrow({
      where: { email: "sam@toliv.test" },
    });
    expect((await admin.post(`/api/admin/users/${samForRevoke.id}/revoke-sessions`)).status).toBe(
      200,
    );
    expect((await samAgentForRevoke.get("/api/auth/me")).status).toBe(401);

    const third = (await login("customer", "casey@toliv.test")).agent;
    const other = (await login("customer", "casey@toliv.test")).agent;
    const changed = await third
      .post("/api/auth/me/password")
      .send({ currentPassword: password, newPassword: "New-password-77" });
    expect(changed.status).toBe(200);
    expect((await third.get("/api/auth/me")).status).toBe(200);
    expect((await other.get("/api/auth/me")).status).toBe(401);

    const sam = await prisma.user.findUniqueOrThrow({ where: { email: "sam@toliv.test" } });
    const samAgent = (await login("staff", "sam@toliv.test")).agent;
    await admin.patch(`/api/admin/users/${sam.id}`).send({ isActive: false });
    expect((await samAgent.get("/api/auth/me")).status).toBe(401);
    expect((await login("staff", "sam@toliv.test")).res.body.code).toBe("ACCOUNT_INACTIVE");

    const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: "admin@toliv.test" } });
    expect(
      (await admin.patch(`/api/admin/users/${adminUser.id}`).send({ isActive: false })).status,
    ).toBe(403);
  });

  it("scopes profile updates to the signed-in account", async () => {
    const { agent } = await login("customer", "casey@toliv.test", "New-password-77");
    const res = await agent
      .patch("/api/auth/me")
      .send({ name: "Casey Updated", phone: "+91 98765 43210" });
    expect(res.body.user).toMatchObject({ name: "Casey Updated", email: "casey@toliv.test" });
    const ignored = await agent
      .patch("/api/auth/me")
      .send({ role: "ADMIN", name: "Casey Updated" });
    expect(ignored.body.user.role).toBe("CUSTOMER");
  });
});
