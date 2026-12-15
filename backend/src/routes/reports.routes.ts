import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { summarizeInvoice, isSecurityDepositRefund } from "../services/finance.js";
import { requireAuth, requirePermission, requireRole } from "../middleware/auth.js";

export const adminReportsRouter = Router();
adminReportsRouter.use(requireAuth, requireRole(Role.ADMIN, Role.COMPANY_STAFF));

const reportQuery = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  propertyId: z.string().optional(),
  zone: z.string().trim().max(100).optional(),
  locality: z.string().trim().max(100).optional(),
  status: z.string().optional(),
  dateBasis: z.enum(["invoice", "transaction"]).default("invoice"),
});
type ReportQuery = z.infer<typeof reportQuery>;
const dateRange = (from?: string, to?: string) => ({
  ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
  ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
});
async function properties(input: ReportQuery) {
  return prisma.property.findMany({
    where: {
      archived: false,
      ...(input.propertyId ? { id: input.propertyId } : {}),
      ...(input.zone ? { zone: { equals: input.zone, mode: "insensitive" } } : {}),
      ...(input.locality ? { locality: { equals: input.locality, mode: "insensitive" } } : {}),
    },
    select: { id: true, name: true, zone: true, locality: true },
  });
}
const propertyIds = (rows: { id: string }[]) => rows.map((p) => p.id);
adminReportsRouter.get("/filters", async (_req, res) => {
  const ps = await prisma.property.findMany({
    where: { archived: false },
    select: { id: true, name: true, zone: true, locality: true },
  });
  res.json({
    properties: ps,
    zones: [...new Set(ps.map((p) => p.zone))].sort(),
    localities: [...new Set(ps.map((p) => p.locality))].sort(),
  });
});

adminReportsRouter.get("/bookings", requirePermission("bookings.read"), async (req, res) => {
  const input = reportQuery.parse(req.query);
  const ps = await properties(input);
  const ids = propertyIds(ps);
  const rows = await prisma.booking.findMany({
    where: {
      propertyId: { in: ids },
      ...(input.from ? { checkIn: { gte: input.from } } : {}),
      ...(input.to ? { checkIn: { lte: input.to } } : {}),
      ...(input.status ? { status: input.status as never } : {}),
    },
    select: {
      id: true,
      number: true,
      propertyId: true,
      unitId: true,
      guestName: true,
      checkIn: true,
      checkOut: true,
      guests: true,
      quantity: true,
      status: true,
      pricing: true,
      createdAt: true,
    },
    orderBy: { checkIn: "asc" },
  });
  const units = await prisma.unit.findMany({
    where: { id: { in: rows.map((r) => r.unitId) } },
    select: { id: true, name: true },
  });
  const pm = new Map(ps.map((p) => [p.id, p]));
  const um = new Map(units.map((u) => [u.id, u.name]));
  res.json({
    bookings: rows.map((b) => ({
      ...b,
      property: pm.get(b.propertyId)?.name ?? "Archived property",
      zone: pm.get(b.propertyId)?.zone ?? "—",
      locality: pm.get(b.propertyId)?.locality ?? "—",
      unit: um.get(b.unitId) ?? "Archived room",
    })),
  });
});

adminReportsRouter.get("/revenue", requirePermission("invoices.read"), async (req, res) => {
  const input = reportQuery.parse(req.query);
  const ps = await properties(input);
  const ids = propertyIds(ps);
  const invoices = await prisma.invoice.findMany({
    where: {
      status: { not: "CANCELLED" },
      propertyId: { in: ids },
      ...(input.dateBasis === "invoice" ? { createdAt: dateRange(input.from, input.to) } : {}),
    },
    select: {
      id: true,
      number: true,
      bookingId: true,
      customerId: true,
      propertyId: true,
      pricing: true,
      paidPaise: true,
      refundedPaise: true,
      creditPaise: true,
      status: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });
  const entries = await prisma.ledgerEntry.findMany({
    where: {
      invoiceId: { in: invoices.map((i) => i.id) },
      ...(input.dateBasis === "transaction" ? { createdAt: dateRange(input.from, input.to) } : {}),
    },
    select: { invoiceId: true, type: true, amountPaise: true, notes: true },
  });
  const em = new Map<string, typeof entries>();
  for (const e of entries) em.set(e.invoiceId, [...(em.get(e.invoiceId) ?? []), e]);
  const pm = new Map(ps.map((p) => [p.id, p]));
  const bookings = await prisma.booking.findMany({
    where: { id: { in: invoices.map((i) => i.bookingId) } },
    select: { id: true, number: true, guestName: true, customerId: true },
  });
  const users = await prisma.user.findMany({
    where: {
      id: {
        in: [...invoices.map((i) => i.customerId), ...bookings.map((b) => b.customerId)].filter(
          (id): id is string => Boolean(id),
        ),
      },
    },
    select: { id: true, name: true, email: true },
  });
  const bm = new Map(bookings.map((b) => [b.id, b]));
  const um = new Map(users.map((u) => [u.id, u]));
  const rows = invoices.map((i) => {
    const s = summarizeInvoice(i, em.get(i.id) ?? []);
    const pricing = i.pricing as { grandTotal?: number; depositTotal?: number };
    const deposit = Number(pricing.depositTotal ?? 0);
    const customer = um.get(i.customerId ?? bm.get(i.bookingId)?.customerId ?? "");
    return {
      ...i,
      property: pm.get(i.propertyId)?.name ?? "Unresolved property",
      booking: bm.get(i.bookingId)?.number ?? "Unresolved booking",
      customer: customer?.name || customer?.email || "Unresolved customer",
      propertyName: pm.get(i.propertyId)?.name ?? "Unresolved property",
      zone: pm.get(i.propertyId)?.zone ?? "—",
      locality: pm.get(i.propertyId)?.locality ?? "—",
      accommodationPaise: Number(pricing.grandTotal ?? 0) - deposit,
      depositPaise: deposit,
      chargeRefundPaise: s.chargeRefundedPaise,
      depositRefundPaise: s.securityRefundedPaise,
      refundedPaise: s.refundedPaise,
      grossCollectedPaise: s.grossCollectedPaise,
      netCollectedPaise: s.netCollectedPaise,
    };
  });
  const sum = (key: keyof (typeof rows)[number]) =>
    rows.reduce((n, r) => n + Number(r[key] ?? 0), 0);
  const totalInvoiced = rows.reduce(
    (n, r) => n + Number((r.pricing as { grandTotal?: number }).grandTotal ?? 0),
    0,
  );
  res.json({
    invoices: rows,
    dateBasis: input.dateBasis,
    totalInvoiced,
    accommodationBilled: sum("accommodationPaise"),
    depositsBilled: sum("depositPaise"),
    totalCollected: sum("grossCollectedPaise"),
    chargeRefunds: sum("chargeRefundPaise"),
    depositRefunds: sum("depositRefundPaise"),
    netCollected: sum("netCollectedPaise"),
    outstanding: null,
  });
});

adminReportsRouter.get(
  "/enquiries",
  requirePermission("enquiries.read"),
  requirePermission("quotes.read"),
  requirePermission("bookings.read"),
  async (req, res) => {
    const input = reportQuery.parse(req.query);
    const ps = await properties(input);
    const ids = propertyIds(ps);
    const rows = await prisma.enquiry.findMany({
      where: {
        archived: false,
        propertyId: { in: ids },
        ...(input.from ? { createdAt: { gte: new Date(`${input.from}T00:00:00.000Z`) } } : {}),
        ...(input.to ? { createdAt: { lte: new Date(`${input.to}T23:59:59.999Z`) } } : {}),
        ...(input.status ? { stage: input.status as never } : {}),
      },
      select: {
        id: true,
        guestName: true,
        stage: true,
        channel: true,
        propertyId: true,
        assignedToId: true,
        createdAt: true,
      },
    });
    const [quotes, bookings, staff] = await Promise.all([
      prisma.quote.findMany({
        where: { enquiryId: { in: rows.map((r) => r.id) } },
        select: { enquiryId: true },
      }),
      prisma.booking.findMany({
        where: { enquiryId: { in: rows.map((r) => r.id) } },
        select: { enquiryId: true },
      }),
      prisma.user.findMany({
        where: {
          id: { in: rows.map((r) => r.assignedToId).filter((id): id is string => Boolean(id)) },
        },
        select: { id: true, name: true, email: true },
      }),
    ]);
    const qm = new Set(quotes.map((q) => q.enquiryId));
    const bm = new Set(bookings.map((b) => b.enquiryId));
    const sm = new Map(staff.map((u) => [u.id, u.name || u.email]));
    const pm = new Map(ps.map((p) => [p.id, p]));
    const enquiries = rows.map((e) => ({
      ...e,
      customer: e.guestName,
      property: e.propertyId ? (pm.get(e.propertyId)?.name ?? "Unresolved property") : "Unassigned",
      zone: e.propertyId ? (pm.get(e.propertyId)?.zone ?? "—") : "—",
      assignedStaff: e.assignedToId ? (sm.get(e.assignedToId) ?? "Unresolved staff") : "Unassigned",
      hasQuote: qm.has(e.id),
      hasBooking: bm.has(e.id),
    }));
    const byStage: Record<string, number> = {};
    const byChannel: Record<string, number> = {};
    enquiries.forEach((e) => {
      byStage[e.stage] = (byStage[e.stage] ?? 0) + 1;
      byChannel[e.channel] = (byChannel[e.channel] ?? 0) + 1;
    });
    res.json({
      enquiries,
      byStage,
      byChannel,
      total: enquiries.length,
      withQuote: enquiries.filter((e) => e.hasQuote).length,
      withBooking: enquiries.filter((e) => e.hasBooking).length,
    });
  },
);

adminReportsRouter.get(
  "/occupancy",
  requirePermission("inventory.read"),
  requirePermission("bookings.read"),
  async (req, res) => {
    const input = reportQuery.parse(req.query);
    const ps = await properties(input);
    const ids = propertyIds(ps);
    const from = input.from ?? input.to ?? new Date().toISOString().slice(0, 10);
    const to = input.to ?? input.from ?? from;
    const [units, bookings, blocks] = await Promise.all([
      prisma.unit.findMany({
        where: { archived: false, isActive: true, propertyId: { in: ids } },
        select: { id: true, propertyId: true, capacity: true, name: true, roomOption: true },
      }),
      prisma.booking.findMany({
        where: {
          propertyId: { in: ids },
          status: { in: ["CONFIRMED", "CHECKED_IN", "EXTENDED"] },
          checkOut: { gt: from },
          checkIn: { lte: to },
        },
        select: { unitId: true, quantity: true, checkedInAt: true, checkedOutAt: true },
      }),
      prisma.unitBlock.findMany({
        where: {
          archived: false,
          state: "BLOCKED",
          unit: { propertyId: { in: ids } },
          to: { gt: from },
          from: { lte: to },
        },
        select: { unitId: true, blockedQuantity: true },
      }),
    ]);
    const pm = new Map(ps.map((p) => [p.id, p]));
    const rows = units.map((u) => {
      const active = bookings.filter((b) => b.unitId === u.id && !b.checkedOutAt);
      const reserved = active.filter((b) => !b.checkedInAt).reduce((n, b) => n + b.quantity, 0);
      const occupied = active
        .filter((b) => Boolean(b.checkedInAt))
        .reduce((n, b) => n + b.quantity, 0);
      const blocked = blocks
        .filter((b) => b.unitId === u.id)
        .reduce((n, b) => n + b.blockedQuantity, 0);
      return {
        unitId: u.id,
        propertyId: u.propertyId,
        property: pm.get(u.propertyId)?.name ?? "Unresolved property",
        unit: u.name,
        roomType: u.roomOption,
        capacity: u.capacity,
        reservedQuantity: reserved,
        occupiedQuantity: occupied,
        blockedQuantity: blocked,
        heldQuantity: Math.min(u.capacity, reserved + occupied + blocked),
        availableQuantity: Math.max(0, u.capacity - reserved - occupied - blocked),
      };
    });
    res.json({
      from,
      to,
      units: rows,
      capacity: rows.reduce((n, r) => n + r.capacity, 0),
      held: rows.reduce((n, r) => n + r.heldQuantity, 0),
      available: rows.reduce((n, r) => n + r.availableQuantity, 0),
    });
  },
);

adminReportsRouter.get("/quotes", requirePermission("quotes.read"), async (req, res) => {
  const input = reportQuery.parse(req.query);
  const ps = await properties(input);
  const quotes = await prisma.quote.findMany({
    where: {
      propertyId: { in: propertyIds(ps) },
      ...(input.from ? { createdAt: { gte: new Date(`${input.from}T00:00:00.000Z`) } } : {}),
      ...(input.to ? { createdAt: { lte: new Date(`${input.to}T23:59:59.999Z`) } } : {}),
      ...(input.status ? { status: input.status as never } : {}),
    },
    select: {
      id: true,
      number: true,
      status: true,
      customerId: true,
      enquiryId: true,
      propertyId: true,
      unitId: true,
      validUntil: true,
      pricing: true,
      createdAt: true,
    },
  });
  const units = await prisma.unit.findMany({
    where: { id: { in: quotes.map((q) => q.unitId) } },
    select: { id: true, name: true },
  });
  const users = await prisma.user.findMany({
    where: {
      id: { in: quotes.map((q) => q.customerId).filter((id): id is string => Boolean(id)) },
    },
    select: { id: true, name: true, email: true },
  });
  const pm = new Map(ps.map((p) => [p.id, p.name]));
  const um = new Map(units.map((u) => [u.id, u.name]));
  const cm = new Map(users.map((u) => [u.id, u.name || u.email]));
  res.json({
    quotes: quotes.map((q) => ({
      ...q,
      customer: q.customerId ? (cm.get(q.customerId) ?? "Unresolved customer") : "Guest enquiry",
      property: pm.get(q.propertyId) ?? "Unresolved property",
      room: um.get(q.unitId) ?? "Unresolved room",
      amountPaise: Number((q.pricing as { grandTotal?: number }).grandTotal ?? 0),
    })),
  });
});
adminReportsRouter.get(
  "/customers",
  requirePermission("enquiries.read"),
  requirePermission("quotes.read"),
  requirePermission("bookings.read"),
  async (req, res) => {
    const input = reportQuery.parse(req.query);
    const ps = await properties(input);
    const ids = propertyIds(ps);
    const [users, enquiries, quotes, bookings] = await Promise.all([
      prisma.user.findMany({
        where: { role: "CUSTOMER" },
        select: { id: true, name: true, email: true, createdAt: true },
      }),
      prisma.enquiry.findMany({
        where: { customerId: { not: null }, propertyId: { in: ids } },
        select: { customerId: true },
      }),
      prisma.quote.findMany({
        where: { customerId: { not: null }, propertyId: { in: ids } },
        select: { customerId: true },
      }),
      prisma.booking.findMany({
        where: { customerId: { not: null }, propertyId: { in: ids } },
        select: { customerId: true },
      }),
    ]);
    const used = new Set(
      [...enquiries, ...quotes, ...bookings]
        .map((r) => r.customerId)
        .filter((id): id is string => Boolean(id)),
    );
    res.json({
      customers: users
        .filter((u) => used.has(u.id))
        .map((u) => ({
          ...u,
          enquiries: enquiries.filter((e) => e.customerId === u.id).length,
          quotes: quotes.filter((q) => q.customerId === u.id).length,
          bookings: bookings.filter((b) => b.customerId === u.id).length,
        })),
    });
  },
);
adminReportsRouter.get("/payments", requirePermission("invoices.read"), async (req, res) => {
  const input = reportQuery.parse(req.query);
  const entries = await prisma.ledgerEntry.findMany({
    where: input.from || input.to ? { createdAt: dateRange(input.from, input.to) } : {},
    orderBy: { createdAt: "desc" },
  });
  const refunds = entries.filter((e) => e.type === "REFUND");
  res.json({
    entries,
    totalPayments: entries
      .filter((e) => e.type === "PAYMENT")
      .reduce((n, e) => n + e.amountPaise, 0),
    totalRefunds: refunds.reduce((n, e) => n + e.amountPaise, 0),
    chargeRefunds: refunds
      .filter((e) => !isSecurityDepositRefund(e.notes))
      .reduce((n, e) => n + e.amountPaise, 0),
    depositRefunds: refunds
      .filter((e) => isSecurityDepositRefund(e.notes))
      .reduce((n, e) => n + e.amountPaise, 0),
  });
});
