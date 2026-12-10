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
    amenity: { findMany: vi.fn() },
    enquiry: {
      updateMany: vi.fn(async () => ({ count: 1 })),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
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
const USER_ID = "675400000000000000000002";
const PROPERTY_ID = "675400000000000000000021";
const AMENITY_ID = "675400000000000000000011";
const ENQUIRY_ID = "675400000000000000000051";

function sampleEnquiryRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ENQUIRY_ID,
    guestName: "Rahul Sharma",
    guestPhone: "+91 9876543210",
    guestEmail: "rahul@example.com",
    propertyId: null,
    property: null,
    preferredArea: "Bellandur",
    roomOption: "PRIVATE",
    checkIn: null,
    checkOut: null,
    guests: 1,
    budgetTotal: null,
    dailyBudget: 1000,
    budgetBasis: "PER_UNIT",
    genderPreference: "COED",
    segment: "WORKING_PROFESSIONAL",
    amenities: [{ id: AMENITY_ID, name: "Wi-Fi", isActive: true }],
    purpose: "Work relocation",
    notes: "Needs desk",
    channel: "WHATSAPP_MANUAL",
    stage: "NEW",
    consent: "UNKNOWN",
    statusReason: null,
    assignedToId: ADMIN_ID,
    assignedTo: { id: ADMIN_ID, email: "toliv.admin@gmail.com", role: "ADMIN" },
    archived: false,
    createdById: ADMIN_ID,
    updatedById: null,
    createdAt: new Date("2026-12-07T00:00:00.000Z"),
    updatedAt: new Date("2026-12-07T00:00:00.000Z"),
    ...overrides,
  };
}

describe("Admin Enquiries API", () => {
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

  it("enforces admin-only access on enquiries", async () => {
    expect((await request(app).get("/api/admin/enquiries")).status).toBe(401);

    const agent = await loginAsAdmin();
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: USER_ID,
      email: "user@example.com",
      role: "CUSTOMER",
      isActive: true,
    });
    expect((await agent.get("/api/admin/enquiries")).status).toBe(401);
  });

  it("requires guestPhone and enforces 5-28 night duration on create", async () => {
    const agent = await loginAsAdmin();

    const missingPhone = await agent.post("/api/admin/enquiries").send({
      guestName: "Rahul Sharma",
    });
    expect(missingPhone.status).toBe(400);
    expect(missingPhone.body.details.guestPhone).toBeDefined();

    const shortStay = await agent.post("/api/admin/enquiries").send({
      guestName: "Rahul Sharma",
      guestPhone: "+91 9876543210",
      checkIn: "2026-12-10",
      checkOut: "2026-12-13",
    });
    expect(shortStay.status).toBe(400);
    expect(shortStay.body.details.checkOut).toBeDefined();
  });

  it("requires recorded consent, property, and dates to qualify; creates NEW enquiry", async () => {
    const agent = await loginAsAdmin();

    const unqualified = await agent.post("/api/admin/enquiries").send({
      guestName: "Rahul Sharma",
      guestPhone: "+91 9876543210",
      stage: "QUALIFIED",
    });
    expect(unqualified.status).toBe(400);
    expect(unqualified.body.details.consent).toBeDefined();

    mockPrisma.amenity.findMany.mockResolvedValue([{ id: AMENITY_ID }]);
    mockPrisma.enquiry.create.mockResolvedValue(sampleEnquiryRow());

    const created = await agent.post("/api/admin/enquiries").send({
      guestName: "Rahul Sharma",
      guestPhone: "+91 9876543210",
      guestEmail: "Rahul@Example.com",
      preferredArea: "Bellandur",
      roomOption: "PRIVATE",
      dailyBudget: 1000,
      budgetBasis: "PER_UNIT",
      amenityIds: [AMENITY_ID],
    });
    expect(created.status).toBe(201);
    expect(created.body.enquiry.guestPhone).toBe("+91 9876543210");
  });

  it("enforces merged qualification rules and LOST reason on PATCH", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.enquiry.findUnique.mockResolvedValue(sampleEnquiryRow());

    const lostWithoutReason = await agent
      .patch(`/api/admin/enquiries/${ENQUIRY_ID}`)
      .send({ stage: "LOST" });
    expect(lostWithoutReason.status).toBe(400);
    expect(lostWithoutReason.body.details.statusReason).toBeDefined();

    mockPrisma.property.findUnique.mockResolvedValue({ id: PROPERTY_ID, archived: false });
    mockPrisma.enquiry.update.mockResolvedValue(
      sampleEnquiryRow({
        propertyId: PROPERTY_ID,
        checkIn: "2026-12-10",
        checkOut: "2026-12-20",
        consent: "RECORDED",
        stage: "QUALIFIED",
      }),
    );

    const qualified = await agent.patch(`/api/admin/enquiries/${ENQUIRY_ID}`).send({
      propertyId: PROPERTY_ID,
      checkIn: "2026-12-10",
      checkOut: "2026-12-20",
      consent: "RECORDED",
      stage: "QUALIFIED",
    });
    expect(qualified.status).toBe(200);
    expect(qualified.body.enquiry.stage).toBe("QUALIFIED");
  });

  it("archives an enquiry via PATCH /api/admin/enquiries/:id/archive", async () => {
    const agent = await loginAsAdmin();
    mockPrisma.enquiry.findUnique.mockResolvedValue({ id: ENQUIRY_ID });
    mockPrisma.enquiry.update.mockResolvedValue(sampleEnquiryRow({ archived: true }));

    const res = await agent
      .patch(`/api/admin/enquiries/${ENQUIRY_ID}/archive`)
      .send({ archived: true });
    expect(res.status).toBe(200);
    expect(res.body.enquiry.archived).toBe(true);
  });
});
