import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { requireSafeIntegrationDatabase } from "./integration-safety.js";

const url = requireSafeIntegrationDatabase(process.env.TEST_DATABASE_URL ?? "", "phase34");
const local = Boolean(url);
const suite = url && local ? describe : describe.skip;

suite("Phase 3/4 persisted operations", () => {
  let prisma: import("@prisma/client").PrismaClient;
  let app: import("express").Express;
  let admin: request.SuperAgentTest;
  let customer: request.SuperAgentTest;
  let unitId = "";
  let propertyId = "";
  let enquiryId = "";
  let quoteId = "";
  let adminId = "";

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = url;
    process.env.JWT_SECRET = "phase34-integration-secret-at-least-32-chars";
    process.env.JWT_EXPIRES_IN = "1h";
    process.env.COOKIE_NAME = "toliv_admin_token";
    process.env.FRONTEND_ORIGIN = "http://localhost:8080";
    ({ prisma } = await import("../src/db/prisma.js"));
    const mod = await import("../src/app.js");
    app = mod.createApp();
    // These are local-test-only safety indexes; production preparation is documented
    // separately and is never executed against Atlas by this suite.
    await prisma.$runCommandRaw({
      createIndexes: "bookings",
      indexes: [{ key: { quoteId: 1 }, name: "Booking_quoteId_key", unique: true }],
    });
    await prisma.$runCommandRaw({
      createIndexes: "enquiries",
      indexes: [
        {
          key: { submissionKey: 1 },
          name: "Enquiry_submissionKey_partial_unique",
          unique: true,
          partialFilterExpression: { submissionKey: { $type: "string" } },
        },
      ],
    });
    await prisma.$runCommandRaw({
      createIndexes: "ledger_entries",
      indexes: [
        {
          key: { idempotencyKey: 1 },
          name: "LedgerEntry_idempotencyKey_partial_unique",
          unique: true,
          partialFilterExpression: { idempotencyKey: { $type: "string" } },
        },
      ],
    });
    await prisma.ledgerEntry.deleteMany({});
    await prisma.invoice.deleteMany({});
    await prisma.booking.deleteMany({});
    await prisma.quote.deleteMany({});
    await prisma.unitBlock.deleteMany({});
    await prisma.unit.deleteMany({});
    await prisma.enquiry.deleteMany({});
    await prisma.property.deleteMany({});
    await prisma.user.deleteMany({});
    const password = "Correct-horse-42";
    const adminRow = await prisma.user.create({
      data: {
        email: "phase34-admin@test.local",
        passwordHash: await bcrypt.hash(password, 4),
        role: "ADMIN",
        permissions: [],
      },
    });
    adminId = adminRow.id;
    const customerRow = await prisma.user.create({
      data: {
        email: "phase34-customer@test.local",
        passwordHash: await bcrypt.hash(password, 4),
        role: "CUSTOMER",
        permissions: [],
      },
    });
    const property = await prisma.property.create({
      data: {
        slug: "phase34-property",
        name: "Phase34 Property",
        locality: "Bellandur",
        zone: "East",
        status: "PUBLISHED",
        monthlyMin: 30000,
        monthlyMax: 40000,
        roomOptions: ["SHARED"],
        createdById: adminRow.id,
      },
    });
    propertyId = property.id;
    const unit = await prisma.unit.create({
      data: {
        propertyId,
        name: "Room 1",
        roomOption: "SHARED",
        capacity: 2,
        monthlyRent: 3000000,
        dailyRate: 100000,
        createdById: adminRow.id,
      },
    });
    unitId = unit.id;
    const enquiry = await prisma.enquiry.create({
      data: {
        guestName: "Phase34 Customer",
        guestPhone: "+919999999999",
        propertyId,
        customerId: customerRow.id,
        checkIn: "2030-01-10",
        checkOut: "2030-01-12",
        guests: 1,
        consent: "RECORDED",
        stage: "QUALIFIED",
        createdById: adminRow.id,
      },
    });
    enquiryId = enquiry.id;
    admin = request.agent(app);
    customer = request.agent(app);
    expect(
      (await admin.post("/api/admin/auth/login").send({ email: adminRow.email, password })).status,
    ).toBe(200);
    expect(
      (
        await customer
          .post("/api/auth/login")
          .send({ portal: "customer", email: customerRow.email, password })
      ).status,
    ).toBe(200);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("runs pricing, quote, booking, inventory, lifecycle, finance and isolation", async () => {
    const price = await admin
      .post("/api/admin/pricing/calculate")
      .send({ unitId, checkIn: "2030-01-10", checkOut: "2030-01-12", quantity: 1 });
    expect(price.status).toBe(200);
    const p = {
      nightlyPaise: price.body.nightlyPaise,
      depositPaise: price.body.depositPaise,
      nights: 2,
      quantity: 1,
      basis: "Nightly",
      rentPaise: price.body.rentPaise,
      lines: [
        {
          label: "Stay",
          unitPaise: price.body.nightlyPaise,
          quantity: 2,
          taxBps: 0,
          inclusive: false,
        },
      ],
      discountPaise: 0,
      netPaise: price.body.rentPaise,
      taxPaise: 0,
      totalPaise: price.body.rentPaise,
      depositTotal: price.body.depositTotal,
      grandTotal: price.body.rentPaise + price.body.depositTotal,
    };
    const made = await admin
      .post("/api/admin/quotes")
      .send({
        enquiryId,
        customerId: (
          await prisma.user.findUniqueOrThrow({ where: { email: "phase34-customer@test.local" } })
        ).id,
        propertyId,
        unitId,
        checkIn: "2030-01-10",
        checkOut: "2030-01-12",
        pricing: p,
        validUntil: "2030-01-09",
      });
    expect(made.status).toBe(201);
    quoteId = made.body.quote.id;
    expect(
      (await admin.get(`/api/admin/quotes?status=DRAFT&enquiryId=${enquiryId}`)).body.quotes,
    ).toHaveLength(1);
    expect((await customer.get("/api/customer/quotes")).body.quotes).toHaveLength(0);
    expect(
      (await admin.post(`/api/admin/quotes/${quoteId}/transition`).send({ status: "ISSUED" }))
        .status,
    ).toBe(200);
    expect((await customer.get("/api/customer/quotes")).body.quotes).toHaveLength(1);
    expect(
      (
        await customer
          .post(`/api/customer/quotes/${quoteId}/transition`)
          .send({ status: "ACCEPTED" })
      ).status,
    ).toBe(200);
    expect((await customer.get("/api/customer/quotes")).body.quotes).toHaveLength(1);
    const simultaneousSameQuote = await Promise.all([
      admin.post("/api/admin/bookings/confirm").send({ quoteId }),
      admin.post("/api/admin/bookings/confirm").send({ quoteId }),
    ]);
    expect(simultaneousSameQuote.filter((response) => response.status === 201)).toHaveLength(1);
    expect(simultaneousSameQuote.filter((response) => response.status === 409)).toHaveLength(1);
    const booked = simultaneousSameQuote.find((response) => response.status === 201)!;
    const bookingId = booked.body.booking.id;

    const competingUnit = await prisma.unit.create({
      data: {
        propertyId,
        name: "Capacity-1",
        roomOption: "SHARED",
        capacity: 1,
        createdById: adminId,
      },
    });
    const competingQuotes = await Promise.all(
      ["a", "b"].map(async (suffix) => {
        const enquiry = await prisma.enquiry.create({
          data: {
            guestName: `Competing ${suffix}`,
            guestPhone: `+91999999999${suffix === "a" ? "1" : "2"}`,
            propertyId,
            customerId: (
              await prisma.user.findUniqueOrThrow({
                where: { email: "phase34-customer@test.local" },
              })
            ).id,
            checkIn: "2030-02-10",
            checkOut: "2030-02-12",
            guests: 1,
            consent: "RECORDED",
            stage: "QUALIFIED",
            createdById: adminId,
          },
        });
        return prisma.quote.create({
          data: {
            number: `QT-203002-${suffix}`,
            enquiryId: enquiry.id,
            customerId: enquiry.customerId,
            propertyId,
            unitId: competingUnit.id,
            checkIn: "2030-02-10",
            checkOut: "2030-02-12",
            pricing: { ...p, nights: 2, quantity: 1 },
            validUntil: "2030-02-09",
            status: "ISSUED",
            issuedAt: new Date(),
            createdById: adminId,
          },
        });
      }),
    );
    for (const quote of competingQuotes) {
      expect(
        (
          await customer
            .post(`/api/customer/quotes/${quote.id}/transition`)
            .send({ status: "ACCEPTED" })
        ).status,
      ).toBe(200);
    }
    const competing = await Promise.all(
      competingQuotes.map((quote) =>
        admin.post("/api/admin/bookings/confirm").send({ quoteId: quote.id }),
      ),
    );
    expect(competing.filter((response) => response.status === 201)).toHaveLength(1);
    expect(competing.filter((response) => response.status === 409)).toHaveLength(1);
    const inv = await admin.get("/api/admin/inventory?from=2030-01-10&days=2");
    expect(
      inv.body.units[0].calendar.every(
        (c: { availableQuantity: number }) => c.availableQuantity === 1,
      ),
    ).toBe(true);
    expect((await customer.get("/api/customer/bookings")).body.bookings).toHaveLength(2);
    expect((await admin.post(`/api/admin/bookings/${bookingId}/check-in`)).status).toBe(200);
    expect((await admin.post(`/api/admin/bookings/${bookingId}/check-out`)).status).toBe(200);
    const invoice = await admin.post("/api/admin/invoices").send({ bookingId });
    expect(invoice.status).toBe(201);
    const invoiceId = invoice.body.invoice.id;
    expect((await admin.post(`/api/admin/invoices/${invoiceId}/issue`)).status).toBe(200);
    const payment = {
      invoiceId,
      amountPaise: Math.floor(p.grandTotal / 2),
      idempotencyKey: "phase34-payment-1",
    };
    expect((await admin.post("/api/admin/invoices/payments").send(payment)).status).toBe(201);
    expect((await admin.post("/api/admin/invoices/payments").send(payment)).body.duplicate).toBe(
      true,
    );
    expect(
      (
        await admin
          .post("/api/admin/invoices/refunds")
          .send({
            invoiceId,
            amountPaise: payment.amountPaise,
            idempotencyKey: "phase34-refund-1",
            refundKind: "CHARGE",
            notes: "Phase 3/4 test refund",
          })
      ).status,
    ).toBe(201);
    expect(
      (
        await admin
          .post("/api/admin/invoices/refunds")
          .send({
            invoiceId,
            amountPaise: 10000,
            idempotencyKey: "phase34-security-refund-1",
            refundKind: "SECURITY_DEPOSIT",
            notes: "Phase 3/4 deposit refund",
          })
      ).status,
    ).toBe(201);
    expect(
      (
        await admin
          .post("/api/admin/invoices/refunds")
          .send({
            invoiceId,
            amountPaise: 10000,
            idempotencyKey: "phase34-security-refund-1",
            refundKind: "SECURITY_DEPOSIT",
            notes: "duplicate",
          })
      ).body.duplicate,
    ).toBe(true);
    expect((await customer.get("/api/customer/invoices")).body.invoices).toHaveLength(1);
    expect((await customer.get("/api/admin/quotes")).status).toBe(403);
  });
});
