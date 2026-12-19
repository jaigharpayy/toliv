/**
 * Phase 2 (properties, inventory, enquiries) checks against a real local MongoDB replica set.
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27027/toliv_phase2_test?replicaSet=rs0&directConnection=true" \
 *     npx vitest run tests/phase2.integration.test.ts
 *
 * It empties the users, properties, units, unit_blocks and enquiries collections of that
 * database, so it refuses any non-local host.
 */
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { requireSafeIntegrationDatabase } from "./integration-safety.js";

const url = requireSafeIntegrationDatabase(process.env["TEST_DATABASE_URL"] ?? "", "phase2");
const isLocal = Boolean(url);
const suite = url && isLocal ? describe : describe.skip;

if (url && !isLocal) {
  throw new Error("TEST_DATABASE_URL must point at a local MongoDB; refusing to write elsewhere.");
}

const password = "Correct-horse-42";
const future = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

suite("Phase 2: properties, inventory and enquiries (real MongoDB)", () => {
  let app: import("express").Express;
  let prisma: import("@prisma/client").PrismaClient;
  const ids: Record<string, string> = {};

  async function wipe() {
    await prisma.unitBlock.deleteMany({});
    await prisma.unit.deleteMany({});
    await prisma.enquiry.deleteMany({});
    await prisma.property.deleteMany({});
    await prisma.user.deleteMany({});
  }

  const login = async (portal: string, email: string) => {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/login").send({ portal, email, password });
    expect(res.status).toBe(200);
    return agent;
  };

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

    const passwordHash = await bcrypt.hash(password, 4);
    const make = async (key: string, role: string, permissions: string[] = []) => {
      const user = await prisma.user.create({
        data: {
          email: `${key.toLowerCase()}@toliv.test`,
          passwordHash,
          role: role as never,
          permissions,
        },
      });
      ids[key] = user.id;
    };
    await make("admin", "ADMIN");
    await make("reader", "COMPANY_STAFF", ["properties.read"]);
    await make("ops", "COMPANY_STAFF", [
      "properties.read",
      "units.write",
      "inventory.write",
      "enquiries.write",
    ]);
    await make("ownerA", "PROPERTY_OWNER");
    await make("ownerB", "PROPERTY_OWNER");
    await make("custA", "CUSTOMER");
    await make("custB", "CUSTOMER");
  });

  afterAll(async () => {
    if (prisma) await wipe();
    await prisma?.$disconnect();
  });

  it("admin creates, edits, assigns and archives a property; drafts stay off the public catalogue", async () => {
    const admin = await login("admin", "admin@toliv.test");
    const created = await admin.post("/api/admin/properties").send({
      name: "Phase Two Residency",
      locality: "Bellandur",
      zone: "East",
      roomOptions: ["SHARED", "PRIVATE"],
      photos: [
        { url: "/images/properties/catalogue-1.jpg", alt: "Front" },
        { data: "data:image/png;base64,iVBORw0KGgo=", alt: "Room" },
      ],
      ownerId: ids["ownerA"],
    });
    expect(created.status).toBe(201);
    ids["propA"] = created.body.property.id;
    expect(created.body.property.ownerId).toBe(ids["ownerA"]);

    const outbound = await admin.post("/api/admin/properties").send({
      name: "Outbound Photo",
      locality: "Bellandur",
      zone: "East",
      roomOptions: ["SHARED"],
      photos: [{ url: "https://example.com/x.jpg", alt: "x" }],
    });
    expect(outbound.status).toBe(400);

    expect((await request(app).get("/api/properties")).body.properties).toHaveLength(0);
    const published = await admin
      .patch(`/api/admin/properties/${ids["propA"]}`)
      .send({ status: "PUBLISHED", description: "Verified description" });
    expect(published.status).toBe(200);

    const list = await request(app).get("/api/properties?locality=Bellandur");
    expect(list.body.properties.map((p: { id: string }) => p.id)).toEqual([ids["propA"]]);
    expect(list.body.properties[0].ownerId).toBeUndefined();
    // Lists carry only the cover photo; the detail response carries the whole gallery.
    expect(list.body.properties[0].photos).toHaveLength(1);
    expect(list.body.properties[0].photos[0].alt).toBe("Front");
    const detail = await request(app).get(`/api/properties/${list.body.properties[0].slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.property.photos[0].url).toBe("/images/properties/catalogue-1.jpg");
    expect(detail.body.property.photos).toHaveLength(2);

    const other = await admin.post("/api/admin/properties").send({
      name: "Owner B House",
      locality: "Koramangala",
      zone: "South",
      roomOptions: ["SHARED"],
      status: "PUBLISHED",
      ownerId: ids["ownerB"],
    });
    ids["propB"] = other.body.property.id;

    const archived = await admin.post("/api/admin/properties").send({
      name: "Archive Me",
      locality: "HSR",
      zone: "South",
      roomOptions: ["PG"],
      status: "PUBLISHED",
    });
    await admin
      .patch(`/api/admin/properties/${archived.body.property.id}/archive`)
      .send({ archived: true });
    const afterArchive = await request(app).get("/api/properties");
    expect(afterArchive.body.properties.map((p: { name: string }) => p.name)).not.toContain(
      "Archive Me",
    );

    const badOwner = await admin
      .patch(`/api/admin/properties/${ids["propA"]}`)
      .send({ ownerId: ids["custA"] });
    expect(badOwner.status).toBe(400);
  });

  it("persists owner assignment changes and shows the property only in the assigned owner's portal", async () => {
    const admin = await login("admin", "admin@toliv.test");
    const created = await admin.post("/api/admin/properties").send({
      name: "Owner Switch House",
      locality: "HSR",
      zone: "South",
      roomOptions: ["PG"],
    });
    const id = created.body.property.id as string;
    const ownerA = await login("owner", "ownera@toliv.test");
    const ownerB = await login("owner", "ownerb@toliv.test");
    const portalIds = async (agent: typeof admin) =>
      ((await agent.get("/api/owner/properties")).body.properties as { id: string }[]).map(
        (p) => p.id,
      );

    expect(
      (await admin.patch(`/api/admin/properties/${id}`).send({ ownerId: ids["ownerA"] })).status,
    ).toBe(200);
    expect(await portalIds(ownerA)).toContain(id);
    expect(await portalIds(ownerB)).not.toContain(id);
    expect((await ownerB.get(`/api/owner/properties/${id}`)).status).toBe(404);

    await admin.patch(`/api/admin/properties/${id}`).send({ ownerId: ids["ownerB"] });
    expect(await portalIds(ownerA)).not.toContain(id);
    expect(await portalIds(ownerB)).toContain(id);
    expect((await prisma.property.findUniqueOrThrow({ where: { id } })).ownerId).toBe(
      ids["ownerB"],
    );

    // Editing other fields without ownerId leaves the assignment untouched.
    await admin.patch(`/api/admin/properties/${id}`).send({ description: "Updated text" });
    expect(await portalIds(ownerB)).toContain(id);

    await admin.patch(`/api/admin/properties/${id}`).send({ ownerId: null });
    expect(await portalIds(ownerA)).not.toContain(id);
    expect(await portalIds(ownerB)).not.toContain(id);

    const inactive = await prisma.user.create({
      data: {
        email: "inactive.owner@toliv.test",
        passwordHash: "x",
        role: "PROPERTY_OWNER",
        isActive: false,
      },
    });
    expect(
      (await admin.patch(`/api/admin/properties/${id}`).send({ ownerId: inactive.id })).status,
    ).toBe(400);
    await prisma.property.update({ where: { id }, data: { archived: true } });
  });

  it("rejects more than 8 MB of inline photos in one property", async () => {
    const admin = await login("admin", "admin@toliv.test");
    const photo = (n: number) => ({
      data: `data:image/jpeg;base64,${"A".repeat(2_000_000)}`,
      alt: `p${n}`,
    });
    const res = await admin.post("/api/admin/properties").send({
      name: "Heavy Photos",
      locality: "HSR",
      zone: "South",
      roomOptions: ["PG"],
      photos: [1, 2, 3, 4, 5, 6].map(photo),
    });
    expect(res.status).toBe(400);
  });

  it("enforces staff permissions on properties, units and inventory", async () => {
    const reader = await login("staff", "reader@toliv.test");
    expect((await reader.get("/api/admin/properties")).status).toBe(200);
    expect(
      (await reader.patch(`/api/admin/properties/${ids["propA"]}`).send({ description: "x y" }))
        .status,
    ).toBe(403);
    expect((await reader.get("/api/admin/inventory")).status).toBe(403);
    expect((await reader.get("/api/admin/enquiries")).status).toBe(403);

    const ops = await login("staff", "ops@toliv.test");
    const owner = await ops
      .patch(`/api/admin/properties/${ids["propA"]}`)
      .send({ ownerId: ids["ownerB"] });
    expect(owner.status).toBe(403);

    const unit = await ops.post("/api/admin/units").send({
      propertyId: ids["propA"],
      name: "Dorm 1",
      roomOption: "SHARED",
      kind: "BED",
      capacity: 2,
    });
    expect(unit.status).toBe(201);
    ids["unitA"] = unit.body.unit.id;

    const invalid = await ops.post("/api/admin/units").send({
      propertyId: ids["propA"],
      name: "Zero",
      roomOption: "SHARED",
      capacity: 0,
    });
    expect(invalid.status).toBe(400);
    const wrongOption = await ops.post("/api/admin/units").send({
      propertyId: ids["propA"],
      name: "Studio",
      roomOption: "STUDIO",
      capacity: 1,
    });
    expect(wrongOption.status).toBe(400);

    const unitB = await ops.post("/api/admin/units").send({
      propertyId: ids["propB"],
      name: "Room B1",
      roomOption: "SHARED",
      capacity: 3,
    });
    ids["unitB"] = unitB.body.unit.id;
  });

  it("is available by default, reduced by blocks and restored by unblocking; legacy records ignored", async () => {
    const ops = await login("staff", "ops@toliv.test");
    const from = future(10);
    const calendar = async () =>
      (
        await ops.get(`/api/admin/inventory?unitId=${ids["unitA"]}&from=${from}&days=3`)
      ).body.units[0].calendar.map((c: { status: string; availableQuantity: number }) => [
        c.status,
        c.availableQuantity,
      ]);
    expect(await calendar()).toEqual([
      ["AVAILABLE", 2],
      ["AVAILABLE", 2],
      ["AVAILABLE", 2],
    ]);

    // A record written by the earlier confirmation model stays stored but changes nothing.
    const legacy = await prisma.unitBlock.create({
      data: {
        unitId: ids["unitA"]!,
        state: "CONFIRMED_OPEN",
        from,
        to: future(13),
        blockedQuantity: 0,
        reason: "Legacy confirmation",
        createdById: ids["admin"]!,
      },
    });
    expect(await calendar()).toEqual([
      ["AVAILABLE", 2],
      ["AVAILABLE", 2],
      ["AVAILABLE", 2],
    ]);
    expect(
      (
        await ops.post("/api/admin/inventory/blocks").send({
          unitId: ids["unitA"],
          state: "CONFIRMED_OPEN",
          from,
          to: future(12),
          reason: "New confirmation",
        })
      ).status,
    ).toBe(400);
    expect(
      (await ops.patch(`/api/admin/inventory/blocks/${legacy.id}`).send({ reason: "edit" })).status,
    ).toBe(409);

    const block = (quantity: number, reason: string) =>
      ops.post("/api/admin/inventory/blocks").send({
        unitId: ids["unitA"],
        from: future(11),
        to: future(12),
        blockedQuantity: quantity,
        reason,
      });
    const first = await block(1, "Maintenance");
    expect(first.status).toBe(201);
    expect(await calendar()).toEqual([
      ["AVAILABLE", 2],
      ["PARTIAL", 1],
      ["AVAILABLE", 2],
    ]);
    expect((await block(1, "Offline reservation")).status).toBe(201);
    expect((await calendar())[1]).toEqual(["FULL", 0]);
    expect((await block(1, "Overbook")).status).toBe(409);

    // Lowering capacity below the peak allocation is refused.
    expect((await ops.patch(`/api/admin/units/${ids["unitA"]}`).send({ capacity: 1 })).status).toBe(
      400,
    );

    // Unblocking restores capacity.
    expect(
      (
        await ops
          .patch(`/api/admin/inventory/blocks/${first.body.block.id}/archive`)
          .send({ archived: true })
      ).status,
    ).toBe(200);
    expect((await calendar())[1]).toEqual(["PARTIAL", 1]);

    expect((await ops.patch(`/api/admin/units/${ids["unitA"]}`).send({ capacity: 1 })).status).toBe(
      200,
    );
    expect((await calendar())[1]).toEqual(["FULL", 0]);
    expect((await block(2, "Too big")).status).toBe(400);

    // Inactive units are never offered.
    await ops.patch(`/api/admin/units/${ids["unitA"]}`).send({ isActive: false });
    expect((await calendar())[0]).toEqual(["INACTIVE", 0]);
    await ops.patch(`/api/admin/units/${ids["unitA"]}`).send({ isActive: true });
  });

  it("serialises concurrent block writes so capacity is never exceeded", async () => {
    const ops = await login("staff", "ops@toliv.test");
    const send = () =>
      ops.post("/api/admin/inventory/blocks").send({
        unitId: ids["unitB"],
        from: future(30),
        to: future(32),
        blockedQuantity: 1,
        reason: "Parallel hold",
      });
    const results = await Promise.all(Array.from({ length: 8 }, send));
    const created = results.filter((r) => r.status === 201).length;
    expect(results.every((r) => [201, 409].includes(r.status))).toBe(true);
    expect(created).toBeGreaterThanOrEqual(1);
    expect(created).toBeLessThanOrEqual(3);

    const total = await prisma.unitBlock.aggregate({
      where: { unitId: ids["unitB"], archived: false, state: "BLOCKED" },
      _sum: { blockedQuantity: true },
    });
    expect(total._sum.blockedQuantity).toBeLessThanOrEqual(3);

    const unit = await prisma.unit.findUniqueOrThrow({ where: { id: ids["unitB"] } });
    const stale = await ops.patch(`/api/admin/units/${ids["unitB"]}`).send({
      name: "Room B1 renamed",
      expectedRevision: unit.revision - 1,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("STALE_REVISION");
  });

  it("permanently deletes a unit only when admin and no dependent blocks exist", async () => {
    const admin = await login("admin", "admin@toliv.test");
    const ops = await login("staff", "ops@toliv.test");

    // Create a disposable unit with no blocks.
    const created = await admin.post("/api/admin/units").send({
      propertyId: ids["propA"],
      name: "Disposable Room",
      roomOption: "SHARED",
      capacity: 1,
    });
    expect(created.status).toBe(201);
    const disposableId = created.body.unit.id as string;

    // Authorized Staff with units.write may delete eligible units.
    expect((await ops.delete(`/api/admin/units/${disposableId}`)).status).toBe(200);

    // Admin deletes successfully.
    expect(await prisma.unit.findUnique({ where: { id: disposableId } })).toBeNull();

    // Cannot delete a unit with blocks.
    const withBlocks = await admin.delete(`/api/admin/units/${ids["unitA"]}`);
    expect(withBlocks.status).toBe(409);
    expect(withBlocks.body.code).toBe("HAS_DEPENDENTS");
    expect(await prisma.unit.findUnique({ where: { id: ids["unitA"] } })).not.toBeNull();

    // 404 for already deleted.
    expect((await admin.delete(`/api/admin/units/${disposableId}`)).status).toBe(404);
  });

  it("scopes owner inventory to their own properties and hides block reasons", async () => {
    const ownerA = await login("owner", "ownera@toliv.test");
    const res = await ownerA.get(`/api/owner/inventory?from=${future(10)}&days=2`);
    expect(res.status).toBe(200);
    expect(res.body.units.map((u: { id: string }) => u.id)).toEqual([ids["unitA"]]);
    expect(res.body.units[0].blocks).toBeUndefined();

    const foreign = await ownerA.get(`/api/owner/inventory?unitId=${ids["unitB"]}`);
    expect(foreign.body.units).toHaveLength(0);
    expect((await ownerA.get("/api/admin/inventory")).status).toBe(403);
  });

  it("persists customer stay requests idempotently and keeps customers isolated", async () => {
    const custA = await login("customer", "custa@toliv.test");
    const payload = {
      submissionKey: "phase2-key-aaaaaaaaaaaa",
      guestName: "Customer A",
      guestPhone: "+91 98765 43210",
      propertyId: ids["propA"],
      roomOption: "SHARED",
      checkIn: future(15),
      checkOut: future(22),
      guests: 1,
      budgetTotal: 15000,
      budgetBasis: "PER_UNIT",
      channel: "WEBSITE",
      consent: true,
    };
    const first = await custA.post("/api/enquiries").send(payload);
    expect(first.status).toBe(201);
    const replay = await custA.post("/api/enquiries").send(payload);
    expect(replay.status).toBe(200);
    expect(replay.body.duplicate).toBe(true);
    expect(replay.body.enquiry.id).toBe(first.body.enquiry.id);
    // A double click with a fresh key inside the duplicate window is still one record.
    const doubleClick = await custA
      .post("/api/enquiries")
      .send({ ...payload, submissionKey: "phase2-key-bbbbbbbbbbbb" });
    expect(doubleClick.body.enquiry.id).toBe(first.body.enquiry.id);
    ids["enqA"] = first.body.enquiry.id;

    const stored = await prisma.enquiry.findUniqueOrThrow({ where: { id: ids["enqA"] } });
    expect(stored).toMatchObject({ customerId: ids["custA"], stage: "NEW", consent: "RECORDED" });

    const noConsent = await request(app)
      .post("/api/enquiries")
      .send({ ...payload, submissionKey: "phase2-key-cccccccccccc", consent: false });
    expect(noConsent.status).toBe(400);
    const past = await request(app)
      .post("/api/enquiries")
      .send({
        ...payload,
        submissionKey: "phase2-key-dddddddddddd",
        checkIn: "2020-01-01",
        checkOut: "2020-01-08",
      });
    expect(past.status).toBe(400);

    const guest = await request(app).post("/api/enquiries").send({
      submissionKey: "phase2-key-eeeeeeeeeeee",
      guestName: "Anonymous Guest",
      guestPhone: "+91 90000 00000",
      preferredArea: "Bellandur",
      channel: "STAY_REQUEST",
      consent: true,
    });
    expect(guest.status).toBe(201);
    expect(
      (await prisma.enquiry.findUniqueOrThrow({ where: { id: guest.body.enquiry.id } })).customerId,
    ).toBeNull();

    const mineA = await custA.get("/api/enquiries/mine");
    expect(mineA.body.enquiries.map((e: { id: string }) => e.id)).toEqual([ids["enqA"]]);
    expect(mineA.body.enquiries[0].assignedTo).toBeUndefined();
    const custB = await login("customer", "custb@toliv.test");
    expect((await custB.get("/api/enquiries/mine")).body.enquiries).toHaveLength(0);
    expect((await custB.get("/api/admin/enquiries")).status).toBe(403);
    expect((await request(app).get("/api/enquiries/mine")).status).toBe(401);
  });

  it("assigns enquiries, enforces transitions and follow-ups, and filters", async () => {
    const ops = await login("staff", "ops@toliv.test");
    const badAssignee = await ops
      .patch(`/api/admin/enquiries/${ids["enqA"]}`)
      .send({ assignedToId: ids["custB"] });
    expect(badAssignee.status).toBe(400);
    const assigned = await ops
      .patch(`/api/admin/enquiries/${ids["enqA"]}`)
      .send({ assignedToId: ids["ops"] });
    expect(assigned.status).toBe(200);

    const phase3 = await ops
      .patch(`/api/admin/enquiries/${ids["enqA"]}`)
      .send({ stage: "CONFIRMED" });
    expect(phase3.status).toBe(400);
    expect(phase3.body.code).toBe("INVALID_TRANSITION");

    const noDate = await ops
      .patch(`/api/admin/enquiries/${ids["enqA"]}`)
      .send({ stage: "FOLLOW_UP" });
    expect(noDate.status).toBe(400);
    const follow = await ops
      .patch(`/api/admin/enquiries/${ids["enqA"]}`)
      .send({ stage: "FOLLOW_UP", followUpAt: future(0), followUpNote: "Call after 5pm" });
    expect(follow.status).toBe(200);

    const stale = await ops.patch(`/api/admin/enquiries/${ids["enqA"]}`).send({
      notes: "Old view",
      expectedUpdatedAt: new Date(Date.parse(assigned.body.enquiry.updatedAt)).toISOString(),
    });
    expect(stale.status).toBe(409);

    const due = await ops.get("/api/admin/enquiries?followUpDue=true");
    expect(due.body.enquiries.map((e: { id: string }) => e.id)).toContain(ids["enqA"]);
    const mine = await ops.get(`/api/admin/enquiries?assignedToId=${ids["ops"]}`);
    expect(mine.body.enquiries).toHaveLength(1);
    const unassigned = await ops.get("/api/admin/enquiries?assignedToId=unassigned");
    expect(unassigned.body.enquiries.map((e: { id: string }) => e.id)).not.toContain(ids["enqA"]);
    const search = await ops.get("/api/admin/enquiries?q=Anonymous");
    expect(search.body.enquiries).toHaveLength(1);

    const lost = await ops
      .patch(`/api/admin/enquiries/${ids["enqA"]}`)
      .send({ stage: "LOST", statusReason: "Chose another city" });
    expect(lost.status).toBe(200);
    const reopen = await ops.patch(`/api/admin/enquiries/${ids["enqA"]}`).send({ stage: "NEW" });
    expect(reopen.status).toBe(200);
  });
});
