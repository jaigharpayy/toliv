import { asPricing } from "../schemas/quote.schema.js";
import { InvoiceStatus, LedgerType, Role } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db/prisma.js";
import {
  requireOperations,
  requireAuth,
  requireOwnerPermission,
  requireRole,
} from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  createInvoiceSchema,
  recordPaymentSchema,
  recordRefundSchema,
  canTransitionInvoice,
} from "../schemas/invoice.schema.js";
import { nextNumber } from "../services/sequences.js";
import { objectIdSchema } from "../utils/slug.js";
import { SECURITY_REFUND_MARKER, summarizeInvoice } from "../services/finance.js";

const invoiceSelect = {
  id: true,
  number: true,
  bookingId: true,
  customerId: true,
  propertyId: true,
  pricing: true,
  status: true,
  issuedAt: true,
  dueDate: true,
  notes: true,
  paidPaise: true,
  refundedPaise: true,
  creditPaise: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const adminInvoicesRouter = Router();
adminInvoicesRouter.use(...requireOperations("invoices"));

adminInvoicesRouter.get("/", async (req, res) => {
  const bookingId =
    typeof req.query["bookingId"] === "string"
      ? objectIdSchema.parse(req.query["bookingId"])
      : undefined;
  const propertyId =
    typeof req.query["propertyId"] === "string"
      ? objectIdSchema.parse(req.query["propertyId"])
      : undefined;
  const status =
    typeof req.query["status"] === "string" ? (req.query["status"] as InvoiceStatus) : undefined;

  const invoices = await prisma.invoice.findMany({
    where: {
      ...(bookingId ? { bookingId } : {}),
      ...(propertyId ? { propertyId } : {}),
      ...(status ? { status } : {}),
    },
    select: invoiceSelect,
    orderBy: { createdAt: "desc" },
  });
  const entries = await prisma.ledgerEntry.findMany({
    where: { invoiceId: { in: invoices.map((invoice) => invoice.id) } },
    select: { invoiceId: true, type: true, amountPaise: true, notes: true },
  });
  const byInvoice = new Map<string, typeof entries>();
  for (const entry of entries)
    byInvoice.set(entry.invoiceId, [...(byInvoice.get(entry.invoiceId) ?? []), entry]);
  res.json({
    invoices: invoices.map((invoice) => ({
      ...invoice,
      ...summarizeInvoice(invoice, byInvoice.get(invoice.id) ?? []),
    })),
  });
});

adminInvoicesRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const invoice = await prisma.invoice.findUnique({ where: { id }, select: invoiceSelect });
  if (!invoice) throw new HttpError(404, "NOT_FOUND", "Invoice not found");
  res.json({ invoice });
});

adminInvoicesRouter.post("/", async (req, res) => {
  const input = createInvoiceSchema.parse(req.body);

  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    select: { id: true, customerId: true, propertyId: true, pricing: true, status: true },
  });
  if (!booking) throw new HttpError(404, "NOT_FOUND", "Booking not found");
  if (booking.status === "CANCELLED") {
    throw new HttpError(409, "CANCELLED", "Cannot create an invoice for a cancelled booking");
  }
  // One invoice per booking (the rule the Generate Invoice list already applies);
  // enforced here so stale screens or repeated submissions cannot create duplicates.
  const existingInvoice = await prisma.invoice.findFirst({
    where: { bookingId: input.bookingId },
    select: { number: true },
  });
  if (existingInvoice) {
    throw new HttpError(
      409,
      "ALREADY_INVOICED",
      `Booking already has invoice ${existingInvoice.number}`,
    );
  }

  const number = await nextNumber("INV");
  const invoice = await prisma.invoice.create({
    data: {
      number,
      bookingId: input.bookingId,
      customerId: booking.customerId ?? undefined,
      propertyId: booking.propertyId,
      pricing: asPricing(booking.pricing),
      notes: input.notes ?? undefined,
      dueDate: input.dueDate ?? undefined,
      createdById: req.authUser!.id,
    },
    select: invoiceSelect,
  });
  res.status(201).json({ invoice });
});

adminInvoicesRouter.post("/:id/issue", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const inv = await prisma.invoice.findUnique({ where: { id }, select: { status: true } });
  if (!inv) throw new HttpError(404, "NOT_FOUND", "Invoice not found");
  if (!canTransitionInvoice(inv.status, "ISSUED")) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot issue from ${inv.status}`);
  }
  const invoice = await prisma.invoice.update({
    where: { id },
    data: { status: "ISSUED", issuedAt: new Date(), updatedById: req.authUser!.id },
    select: invoiceSelect,
  });
  res.json({ invoice });
});

adminInvoicesRouter.post("/:id/cancel", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const inv = await prisma.invoice.findUnique({ where: { id }, select: { status: true } });
  if (!inv) throw new HttpError(404, "NOT_FOUND", "Invoice not found");
  if (!canTransitionInvoice(inv.status, "CANCELLED")) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot cancel from ${inv.status}`);
  }
  const invoice = await prisma.invoice.update({
    where: { id },
    data: { status: "CANCELLED", updatedById: req.authUser!.id },
    select: invoiceSelect,
  });
  res.json({ invoice });
});

// --- Ledger / Payments ---
adminInvoicesRouter.get("/:id/payments", async (req, res) => {
  const invoiceId = objectIdSchema.parse(req.params["id"]);
  const entries = await prisma.ledgerEntry.findMany({
    where: { invoiceId },
    orderBy: { createdAt: "desc" },
  });
  res.json({ entries });
});

adminInvoicesRouter.post("/payments", async (req, res): Promise<void> => {
  const input = recordPaymentSchema.parse(req.body);

  const prior = await prisma.ledgerEntry.findFirst({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (prior) {
    res.status(200).json({ entry: prior, duplicate: true });
    return;
  }

  const entry = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId } });
    if (!invoice) throw new HttpError(404, "NOT_FOUND", "Invoice not found");
    if (invoice.status === "CANCELLED" || invoice.status === "DRAFT") {
      throw new HttpError(
        409,
        "INVALID_STATUS",
        "Payments can only be recorded on issued invoices",
      );
    }
    const grandTotal = asPricing(invoice.pricing).grandTotal ?? 0;
    const newPaid = invoice.paidPaise + input.amountPaise;
    if (newPaid > grandTotal)
      throw new HttpError(
        400,
        "OVERPAYMENT",
        "Payment would exceed the invoice total payable balance",
      );
    const created = await tx.ledgerEntry.create({
      data: {
        invoiceId: input.invoiceId,
        bookingId: invoice.bookingId,
        type: LedgerType.PAYMENT,
        amountPaise: input.amountPaise,
        method: input.method ?? undefined,
        reference: input.reference ?? undefined,
        notes: input.notes ?? undefined,
        idempotencyKey: input.idempotencyKey,
        createdById: req.authUser!.id,
      },
    });
    const entries = await tx.ledgerEntry.findMany({
      where: { invoiceId: input.invoiceId },
      select: { type: true, amountPaise: true, notes: true },
    });
    const summary = summarizeInvoice(invoice, entries);
    await tx.invoice.update({
      where: { id: input.invoiceId },
      data: {
        paidPaise: newPaid,
        status: summary.statusPaid ? "PAID" : "PARTIALLY_PAID",
        updatedById: req.authUser!.id,
      },
    });
    return created;
  });
  res.status(201).json({ entry });
});

adminInvoicesRouter.post("/refunds", async (req, res): Promise<void> => {
  const input = recordRefundSchema.parse(req.body);

  const prior = await prisma.ledgerEntry.findFirst({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (prior) {
    res.status(200).json({ entry: prior, duplicate: true });
    return;
  }

  const entry = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId } });
    if (!invoice) throw new HttpError(404, "NOT_FOUND", "Invoice not found");
    const existingEntries = await tx.ledgerEntry.findMany({
      where: { invoiceId: input.invoiceId },
      select: { type: true, amountPaise: true, notes: true },
    });
    const before = summarizeInvoice(invoice, existingEntries);
    const eligible =
      input.refundKind === "SECURITY_DEPOSIT"
        ? Math.max(0, before.collectedDepositPaise - before.securityRefundedPaise)
        : Math.max(0, before.grossCollectedPaise - before.chargeRefundedPaise);
    if (input.amountPaise > eligible) {
      throw new HttpError(
        400,
        "EXCESSIVE_REFUND",
        "Refund amount exceeds collected payments minus existing refunds",
      );
    }
    const created = await tx.ledgerEntry.create({
      data: {
        invoiceId: input.invoiceId,
        bookingId: invoice.bookingId,
        type: LedgerType.REFUND,
        amountPaise: input.amountPaise,
        method: input.method ?? undefined,
        reference: input.reference ?? undefined,
        notes: `${input.refundKind === "SECURITY_DEPOSIT" ? SECURITY_REFUND_MARKER : "CHARGE_REFUND"}${input.notes ? `: ${input.notes}` : ""}`,
        idempotencyKey: input.idempotencyKey,
        createdById: req.authUser!.id,
      },
    });
    const entries = [
      ...existingEntries,
      {
        type: LedgerType.REFUND,
        amountPaise: input.amountPaise,
        notes: `${input.refundKind === "SECURITY_DEPOSIT" ? SECURITY_REFUND_MARKER : "CHARGE_REFUND"}${input.notes ? `: ${input.notes}` : ""}`,
      },
    ];
    const summary = summarizeInvoice(invoice, entries);
    await tx.invoice.update({
      where: { id: input.invoiceId },
      data: {
        refundedPaise: summary.refundedPaise,
        status: summary.statusPaid ? "PAID" : "PARTIALLY_PAID",
        updatedById: req.authUser!.id,
      },
    });
    return created;
  });
  res.status(201).json({ entry });
});

// --- Customer routes ---
export const customerInvoicesRouter = Router();
customerInvoicesRouter.use(requireAuth, requireRole(Role.CUSTOMER));

customerInvoicesRouter.get("/", async (req, res) => {
  const invoices = await prisma.invoice.findMany({
    where: { customerId: req.authUser!.id, status: { not: "DRAFT" } },
    select: invoiceSelect,
    orderBy: { createdAt: "desc" },
  });
  const entries = await prisma.ledgerEntry.findMany({
    where: { invoiceId: { in: invoices.map((invoice) => invoice.id) } },
    select: { invoiceId: true, type: true, amountPaise: true, notes: true, createdAt: true },
  });
  const byInvoice = new Map<string, typeof entries>();
  for (const entry of entries)
    byInvoice.set(entry.invoiceId, [...(byInvoice.get(entry.invoiceId) ?? []), entry]);
  res.json({
    invoices: invoices.map((invoice) => {
      const invoiceEntries = byInvoice.get(invoice.id) ?? [];
      const summary = summarizeInvoice(invoice, invoiceEntries);
      return {
        ...invoice,
        ...summary,
        entries: invoiceEntries.map((entry) => ({
          type: entry.type,
          amountPaise: entry.amountPaise,
          createdAt: entry.createdAt,
          refundType:
            entry.type === LedgerType.REFUND && entry.notes?.startsWith(SECURITY_REFUND_MARKER)
              ? "SECURITY_DEPOSIT"
              : entry.type === LedgerType.REFUND
                ? "CHARGE"
                : null,
          reason:
            entry.type === LedgerType.REFUND
              ? entry.notes?.replace(
                  /^SECURITY_DEPOSIT_REFUND(?:: |$)|^CHARGE_REFUND(?:: |$)/,
                  "",
                ) || null
              : null,
        })),
      };
    }),
  });
});

customerInvoicesRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const invoice = await prisma.invoice.findFirst({
    where: { id, customerId: req.authUser!.id },
    select: invoiceSelect,
  });
  if (!invoice) throw new HttpError(404, "NOT_FOUND", "Invoice not found");

  const entries = await prisma.ledgerEntry.findMany({
    where: { invoiceId: id },
    orderBy: { createdAt: "desc" },
  });
  res.json({
    invoice: { ...invoice, ...summarizeInvoice(invoice, entries) },
    entries: entries.map((entry) => ({
      type: entry.type,
      amountPaise: entry.amountPaise,
      createdAt: entry.createdAt,
      refundType:
        entry.type === LedgerType.REFUND && entry.notes?.startsWith(SECURITY_REFUND_MARKER)
          ? "SECURITY_DEPOSIT"
          : entry.type === LedgerType.REFUND
            ? "CHARGE"
            : null,
      reason:
        entry.type === LedgerType.REFUND
          ? entry.notes?.replace(/^SECURITY_DEPOSIT_REFUND(?:: |$)|^CHARGE_REFUND(?:: |$)/, "") ||
            null
          : null,
    })),
  });
});

export const ownerInvoicesRouter = Router();
ownerInvoicesRouter.use(
  requireAuth,
  requireRole(Role.PROPERTY_OWNER),
  requireOwnerPermission("invoices.read"),
);
ownerInvoicesRouter.get("/", async (req, res) => {
  const properties = await prisma.property.findMany({
    where: { ownerId: req.authUser!.id, archived: false },
    select: { id: true },
  });
  const propertyIds = properties.map((property) => property.id);
  const invoices = await prisma.invoice.findMany({
    where: { propertyId: { in: propertyIds }, status: { not: "DRAFT" } },
    select: invoiceSelect,
    orderBy: { createdAt: "desc" },
  });
  const entries = await prisma.ledgerEntry.findMany({
    where: { invoiceId: { in: invoices.map((invoice) => invoice.id) } },
    select: { invoiceId: true, type: true, amountPaise: true, notes: true },
  });
  const byInvoice = new Map<string, typeof entries>();
  for (const entry of entries)
    byInvoice.set(entry.invoiceId, [...(byInvoice.get(entry.invoiceId) ?? []), entry]);
  const summaries = invoices.map((invoice) =>
    summarizeInvoice(invoice, byInvoice.get(invoice.id) ?? []),
  );
  const enrichedInvoices = invoices.map((invoice) => ({
    ...invoice,
    ...summarizeInvoice(invoice, byInvoice.get(invoice.id) ?? []),
  }));
  res.json({
    invoices: enrichedInvoices,
    totals: {
      invoicedPaise: invoices.reduce(
        (sum, invoice) => sum + (asPricing(invoice.pricing).grandTotal ?? 0),
        0,
      ),
      collectedPaise: summaries.reduce((sum, invoice) => sum + invoice.grossCollectedPaise, 0),
      refundedPaise: summaries.reduce((sum, invoice) => sum + invoice.refundedPaise, 0),
      outstandingPaise: summaries.reduce((sum, invoice) => sum + invoice.outstandingPaise, 0),
    },
  });
});
