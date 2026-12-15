import { describe, expect, it, vi } from "vitest";
vi.mock("../src/db/prisma.js", () => ({ prisma: {} }));
const { METRICS, buildDrilldown, buildSummary, istDay, isMetricId, financeReconciliation } =
  await import("../src/services/admin-dashboard.js");
type Snap = Parameters<typeof buildSummary>[0];

const d = (s: string) => new Date(s);
// 2026-12-10 20:00 IST
const now = d("2026-12-10T14:30:00.000Z");
const pricing = (grandTotal: number, depositTotal: number) => ({ grandTotal, depositTotal });
const snap = {
  day: istDay(now),
  properties: [
    { id: "p1", name: "Alpha House", locality: "Bellandur", status: "PUBLISHED", ownerId: "o1" },
    { id: "p2", name: "Beta Draft", locality: "HSR", status: "DRAFT", ownerId: null },
  ],
  units: [
    {
      id: "u1",
      name: "A-101",
      propertyId: "p1",
      kind: "ROOM",
      capacity: 3,
      isActive: true,
      monthlyRent: 1,
      dailyRate: 1,
    },
    {
      id: "u2",
      name: "A-102",
      propertyId: "p1",
      kind: "BED",
      capacity: 2,
      isActive: true,
      monthlyRent: null,
      dailyRate: 1,
    },
    {
      id: "u3",
      name: "B-1",
      propertyId: "p2",
      kind: "ROOM",
      capacity: 4,
      isActive: true,
      monthlyRent: 1,
      dailyRate: 1,
    },
  ],
  blocks: [
    {
      id: "k1",
      unitId: "u2",
      from: "2026-12-09",
      to: "2026-12-12",
      blockedQuantity: 1,
      state: "BLOCKED",
      reason: "repair",
    },
  ],
  users: [
    {
      id: "o1",
      name: "Owner One",
      email: "o@x",
      role: "PROPERTY_OWNER",
      isActive: true,
      lastLoginAt: null,
      companyName: null,
    },
    {
      id: "c1",
      name: "Cust One",
      email: "c@x",
      role: "CUSTOMER",
      isActive: true,
      lastLoginAt: null,
      companyName: null,
    },
    {
      id: "c2",
      name: "Gone",
      email: "g@x",
      role: "CUSTOMER",
      isActive: false,
      lastLoginAt: null,
      companyName: null,
    },
  ],
  enquiries: [
    {
      id: "e1",
      guestName: "Guest A",
      stage: "FOLLOW_UP",
      channel: "WEBSITE",
      propertyId: "p1",
      preferredArea: null,
      followUpAt: "2026-12-10",
      createdAt: now,
    },
    {
      id: "e2",
      guestName: "Guest B",
      stage: "NEW",
      channel: "WEBSITE",
      propertyId: null,
      preferredArea: "HSR",
      followUpAt: "2026-12-01",
      createdAt: now,
    },
  ],
  quotes: [
    {
      id: "q1",
      number: "QT-1",
      status: "ISSUED",
      statusReason: null,
      customerId: "c1",
      enquiryId: "e1",
      propertyId: "p1",
      unitId: "u1",
      checkIn: "2026-12-20",
      checkOut: "2026-12-22",
      validUntil: "2026-12-09",
      acceptedAt: null,
      pricing: pricing(100, 0),
    },
    {
      id: "q2",
      number: "QT-2",
      status: "ACCEPTED",
      statusReason: "CUSTOMER_ACCEPTED",
      customerId: "c1",
      enquiryId: "e1",
      propertyId: "p1",
      unitId: "u1",
      checkIn: "2026-12-20",
      checkOut: "2026-12-22",
      validUntil: "2026-12-30",
      acceptedAt: now,
      pricing: pricing(100, 0),
    },
    {
      id: "q3",
      number: "QT-3",
      status: "ACCEPTED",
      statusReason: null,
      customerId: null,
      enquiryId: "e2",
      propertyId: "p1",
      unitId: "u1",
      checkIn: "2026-12-20",
      checkOut: "2026-12-22",
      validUntil: "2026-12-30",
      acceptedAt: null,
      pricing: pricing(100, 0),
    },
  ],
  bookings: [
    // in-house: checked in yesterday 23:00 IST
    {
      id: "b1",
      number: "BK-1",
      status: "CHECKED_IN",
      guestName: "Guest A",
      customerId: "c1",
      propertyId: "p1",
      unitId: "u1",
      checkIn: "2026-12-09",
      checkOut: "2026-12-12",
      quantity: 1,
      checkedInAt: d("2026-12-09T17:30:00.000Z"),
      checkedOutAt: null,
    },
    // reserved: arrives today, not checked in
    {
      id: "b2",
      number: "BK-2",
      status: "CONFIRMED",
      guestName: "Guest B",
      customerId: null,
      propertyId: "p1",
      unitId: "u1",
      checkIn: "2026-12-10",
      checkOut: "2026-12-11",
      quantity: 1,
      checkedInAt: null,
      checkedOutAt: null,
    },
    // checked in at 00:30 IST today (19:00Z previous UTC day) and overdue departure
    {
      id: "b3",
      number: "BK-3",
      status: "CHECKED_IN",
      guestName: "Guest C",
      customerId: null,
      propertyId: "p1",
      unitId: "u2",
      checkIn: "2026-12-08",
      checkOut: "2026-12-10",
      quantity: 1,
      checkedInAt: d("2026-12-09T19:00:00.000Z"),
      checkedOutAt: null,
    },
    {
      id: "b4",
      number: "BK-4",
      status: "CANCELLED",
      guestName: "Guest D",
      customerId: null,
      propertyId: "p1",
      unitId: "u1",
      checkIn: "2026-12-10",
      checkOut: "2026-12-11",
      quantity: 1,
      checkedInAt: null,
      checkedOutAt: null,
    },
  ],
  invoices: [
    {
      id: "i1",
      number: "INV-1",
      status: "PARTIALLY_PAID",
      bookingId: "b1",
      customerId: "c1",
      propertyId: "p1",
      pricing: pricing(15000, 10000),
      paidPaise: 12000,
      refundedPaise: 3000,
    },
    {
      id: "i2",
      number: "INV-2",
      status: "CANCELLED",
      bookingId: "b4",
      customerId: null,
      propertyId: "p1",
      pricing: pricing(9999, 0),
      paidPaise: 0,
      refundedPaise: 0,
    },
  ],
  ledger: [
    {
      id: "l1",
      invoiceId: "i1",
      bookingId: "b1",
      type: "PAYMENT",
      amountPaise: 12000,
      method: "UPI",
      reference: null,
      notes: null,
      createdAt: now,
    },
    {
      id: "l2",
      invoiceId: "i1",
      bookingId: "b1",
      type: "REFUND",
      amountPaise: 1000,
      method: null,
      reference: null,
      notes: "CHARGE_REFUND",
      createdAt: now,
    },
    {
      id: "l3",
      invoiceId: "i1",
      bookingId: "b1",
      type: "REFUND",
      amountPaise: 2000,
      method: null,
      reference: null,
      notes: "SECURITY_DEPOSIT_REFUND: x",
      createdAt: now,
    },
  ],
} as unknown as Snap;

const value = (id: string) => buildSummary(snap).metrics.find((m) => m.id === id)!.value;

describe("admin dashboard KPIs", () => {
  it("uses the IST calendar day", () => {
    expect(istDay(d("2026-12-10T19:00:00.000Z")).date).toBe("2026-12-11");
    expect(istDay(now).start.toISOString()).toBe("2026-12-09T18:30:00.000Z");
  });

  it("has unique ids and rejects unknown ids", () => {
    expect(new Set(METRICS.map((m) => m.id)).size).toBe(METRICS.length);
    expect(isMetricId("bookings:TOTAL")).toBe(false);
  });

  it("every count KPI equals its drill-down record count and zero KPIs are empty", () => {
    for (const m of buildSummary(snap).metrics) {
      const dd = buildDrilldown(snap, m.id, { pageSize: 100 });
      expect(dd.value).toBe(m.value);
      if (m.kind === "count") expect(dd.recordCount).toBe(m.value);
      if (m.kind === "money") {
        const key = dd.columns.find((c) => c.kind === "money")!.key;
        expect(dd.rows.reduce((t, r) => t + Number(r[key] ?? 0), 0)).toBe(m.value);
      }
      if (m.value === 0 && m.kind !== "percent") expect(dd.recordCount).toBe(0);
    }
  });

  it("separates scheduled and actual operations", () => {
    expect(value("today.arrivals.scheduled")).toBe(1); // b2; b4 cancelled
    expect(value("today.arrivals.pending")).toBe(1);
    expect(value("today.checkins.actual")).toBe(1); // b3 only (00:30 IST)
    expect(value("today.departures.pending")).toBe(1);
    expect(value("today.followups.due")).toBe(1); // e2 is NEW
  });

  it("splits capacity without double counting", () => {
    expect(value("inventory.capacity.sellable")).toBe(5); // draft property excluded
    expect(value("inventory.capacity.occupied")).toBe(1);
    expect(value("inventory.capacity.reserved")).toBe(1);
    expect(value("inventory.capacity.blocked")).toBe(1);
    expect(value("inventory.capacity.available")).toBe(2);
    expect(value("inventory.occupancy")).toBe(20);
    expect(value("inventory.rooms.missingPricing")).toBe(1);
  });

  it("quotation validity and genuine acceptance", () => {
    expect(value("quotes.issued.lapsed")).toBe(1);
    expect(value("quotes.issued.valid")).toBe(0);
    expect(value("quotes.accepted.customer")).toBe(1);
    expect(value("quotes.accepted.unverified")).toBe(1);
  });

  it("keeps finance components separate and reconciles the ledger", () => {
    expect(value("finance.invoices")).toBe(1);
    expect(value("finance.billed.accommodation")).toBe(5000);
    expect(value("finance.billed.deposit")).toBe(10000);
    expect(value("finance.payments")).toBe(12000);
    expect(value("finance.refunds.charges")).toBe(1000);
    expect(value("finance.refunds.deposits")).toBe(2000);
    expect(value("finance.net")).toBe(9000);
    expect(financeReconciliation(snap).every((r) => r.summaryMatches)).toBe(true);
  });

  it("drill-downs show names, search and paginate", () => {
    const dd = buildDrilldown(snap, "bookings.total", { q: "guest b", pageSize: 5 });
    expect(dd.matched).toBe(1);
    expect(dd.rows[0]).toMatchObject({ booking: "BK-2", property: "Alpha House", room: "A-101" });
    expect(JSON.stringify(buildDrilldown(snap, "inventory.capacity.sellable").rows)).not.toContain(
      "u1",
    );
  });
});
