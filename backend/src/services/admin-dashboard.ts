import { LedgerType } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { isSecurityDepositRefund, summarizeInvoice } from "./finance.js";
import { blockAllocations, allocatedOn } from "./inventory.js";

/**
 * Admin overview KPIs. Every KPI is a pure function of one loaded snapshot that returns its
 * contributing rows; the card value is derived from those same rows, so a card and its
 * drill-down can never disagree. Read-only: nothing here writes to the database.
 */

const IST_OFFSET_MS = 330 * 60 * 1000;

/** Calendar date in India (Asia/Kolkata has no DST) plus the UTC instants bounding it. */
export function istDay(now = new Date()) {
  const date = new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  const start = new Date(Date.parse(`${date}T00:00:00.000Z`) - IST_OFFSET_MS);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { date, start, end };
}

export type ColumnKind = "text" | "status" | "number" | "money" | "date" | "datetime";
export interface Column {
  key: string;
  label: string;
  kind: ColumnKind;
}
export type Row = Record<string, string | number | null>;

export type SectionId =
  | "today"
  | "inventory"
  | "users"
  | "enquiries"
  | "ownerEnquiries"
  | "quotes"
  | "bookings"
  | "finance";
export type ValueKind = "count" | "capacity" | "percent" | "money";

export interface MetricResult {
  value: number;
  /** Shown under the value and in the popup header, e.g. "12 of 20 beds". */
  detail?: string;
  columns: Column[];
  rows: Row[];
}

interface MetricDef {
  id: string;
  section: SectionId;
  label: string;
  icon: string;
  kind: ValueKind;
  description: string;
  build: (s: Snapshot) => MetricResult;
}

// ---------- Snapshot ----------

export async function loadSnapshot(now = new Date()) {
  const day = istDay(now);
  const [
    properties,
    units,
    blocks,
    users,
    enquiries,
    ownerEnquiries,
    quotes,
    bookings,
    invoices,
    ledger,
  ] = await Promise.all([
    prisma.property.findMany({
      where: { archived: false },
      select: { id: true, name: true, locality: true, status: true, ownerId: true },
    }),
    prisma.unit.findMany({
      where: { archived: false },
      select: {
        id: true,
        name: true,
        propertyId: true,
        kind: true,
        capacity: true,
        isActive: true,
        monthlyRent: true,
        dailyRate: true,
      },
    }),
    prisma.unitBlock.findMany({
      where: { archived: false, state: "BLOCKED", from: { lte: day.date }, to: { gt: day.date } },
      select: {
        id: true,
        unitId: true,
        from: true,
        to: true,
        blockedQuantity: true,
        state: true,
        reason: true,
      },
    }),
    prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        companyName: true,
      },
    }),
    prisma.enquiry.findMany({
      where: { archived: false },
      select: {
        id: true,
        guestName: true,
        stage: true,
        channel: true,
        propertyId: true,
        preferredArea: true,
        followUpAt: true,
        createdAt: true,
      },
    }),
    prisma.ownerEnquiry.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.quote.findMany({
      select: {
        id: true,
        number: true,
        status: true,
        statusReason: true,
        customerId: true,
        enquiryId: true,
        propertyId: true,
        unitId: true,
        checkIn: true,
        checkOut: true,
        validUntil: true,
        acceptedAt: true,
        pricing: true,
      },
    }),
    prisma.booking.findMany({
      select: {
        id: true,
        number: true,
        status: true,
        guestName: true,
        customerId: true,
        propertyId: true,
        unitId: true,
        checkIn: true,
        checkOut: true,
        quantity: true,
        checkedInAt: true,
        checkedOutAt: true,
      },
    }),
    prisma.invoice.findMany({
      select: {
        id: true,
        number: true,
        status: true,
        bookingId: true,
        customerId: true,
        propertyId: true,
        pricing: true,
        paidPaise: true,
        refundedPaise: true,
      },
    }),
    prisma.ledgerEntry.findMany({
      select: {
        id: true,
        invoiceId: true,
        bookingId: true,
        type: true,
        amountPaise: true,
        method: true,
        reference: true,
        notes: true,
        createdAt: true,
      },
    }),
  ]);
  return {
    day,
    properties,
    units,
    blocks,
    users,
    enquiries,
    ownerEnquiries,
    quotes,
    bookings,
    invoices,
    ledger,
  };
}

export type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;

// ---------- Helpers ----------

const ACTIVE_BOOKING = new Set(["CONFIRMED", "CHECKED_IN", "EXTENDED"]);
const OPEN_FOLLOW_UP_STAGES = new Set(["QUALIFIED", "QUOTE", "FOLLOW_UP"]);
const iso = (d: Date | null) => (d ? d.toISOString() : null);

function names(s: Snapshot) {
  const property = new Map(s.properties.map((p) => [p.id, p.name]));
  const unit = new Map(s.units.map((u) => [u.id, u.name]));
  const user = new Map(s.users.map((u) => [u.id, u.name || u.email]));
  const booking = new Map(s.bookings.map((b) => [b.id, b]));
  const invoice = new Map(s.invoices.map((i) => [i.id, i]));
  return {
    property: (id: string | null) => (id ? (property.get(id) ?? "Archived property") : "—"),
    unit: (id: string | null) => (id ? (unit.get(id) ?? "Archived room") : "—"),
    user: (id: string | null) => (id ? (user.get(id) ?? "Unknown account") : "—"),
    booking: (id: string) => booking.get(id),
    invoice: (id: string) => invoice.get(id),
  };
}

const count = (columns: Column[], rows: Row[]): MetricResult => ({
  value: rows.length,
  columns,
  rows,
});
const sumOf = (rows: Row[], key: string) => rows.reduce((t, r) => t + Number(r[key] ?? 0), 0);

// ---------- Today ----------

const bookingCols: Column[] = [
  { key: "booking", label: "Booking", kind: "text" },
  { key: "guest", label: "Guest", kind: "text" },
  { key: "property", label: "Property", kind: "text" },
  { key: "room", label: "Room", kind: "text" },
  { key: "checkIn", label: "Check-in", kind: "date" },
  { key: "checkOut", label: "Check-out", kind: "date" },
  { key: "status", label: "Status", kind: "status" },
];

function bookingRows(
  s: Snapshot,
  pred: (b: Snapshot["bookings"][number]) => boolean,
  extra?: Column,
) {
  const n = names(s);
  const rows = s.bookings
    .filter(pred)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.number.localeCompare(b.number))
    .map((b) => ({
      booking: b.number,
      guest: b.guestName,
      property: n.property(b.propertyId),
      room: n.unit(b.unitId),
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      status: b.status,
      checkedInAt: iso(b.checkedInAt),
      checkedOutAt: iso(b.checkedOutAt),
    }));
  return count(extra ? [...bookingCols, extra] : bookingCols, rows);
}

const within = (d: Date | null, s: Snapshot) => !!d && d >= s.day.start && d < s.day.end;

// ---------- Inventory (canonical allocation, today's IST date) ----------

/** Per sellable room: capacity split into in-house, reserved, blocked and available. */
export function roomAllocations(s: Snapshot) {
  const props = new Map(s.properties.map((p) => [p.id, p]));
  const today = s.day.date;
  return s.units
    .filter((u) => u.isActive && props.get(u.propertyId)?.status === "PUBLISHED")
    .map((u) => {
      const covering = s.bookings.filter(
        (b) =>
          b.unitId === u.id &&
          ACTIVE_BOOKING.has(b.status) &&
          b.checkIn <= today &&
          b.checkOut > today,
      );
      const occupied = covering
        .filter((b) => b.checkedInAt && !b.checkedOutAt)
        .reduce((t, b) => t + b.quantity, 0);
      const reserved = covering.filter((b) => !b.checkedInAt).reduce((t, b) => t + b.quantity, 0);
      const blocked = allocatedOn(
        blockAllocations(s.blocks.filter((b) => b.unitId === u.id)),
        today,
      );
      const allocated = Math.min(u.capacity, occupied + reserved + blocked);
      return {
        unitId: u.id,
        room: u.name,
        property: props.get(u.propertyId)!.name,
        kind: u.kind,
        capacity: u.capacity,
        occupied,
        reserved,
        blocked,
        available: u.capacity - allocated,
        overAllocated: occupied + reserved + blocked > u.capacity,
      };
    });
}

const capacityCols: Column[] = [
  { key: "property", label: "Property", kind: "text" },
  { key: "room", label: "Room", kind: "text" },
  { key: "kind", label: "Type", kind: "status" },
  { key: "capacity", label: "Capacity", kind: "number" },
  { key: "occupied", label: "In-house", kind: "number" },
  { key: "reserved", label: "Reserved", kind: "number" },
  { key: "blocked", label: "Blocked", kind: "number" },
  { key: "available", label: "Available", kind: "number" },
];

function capacityMetric(
  s: Snapshot,
  key: "capacity" | "occupied" | "reserved" | "blocked" | "available",
): MetricResult {
  const all = roomAllocations(s).sort(
    (a, b) => a.property.localeCompare(b.property) || a.room.localeCompare(b.room),
  );
  const rows = (key === "capacity" ? all : all.filter((r) => r[key] > 0)).map(
    ({ unitId: _u, overAllocated: _o, ...r }) => r,
  ) as unknown as Row[];
  const total = sumOf(all as unknown as Row[], "capacity");
  const value = sumOf(rows, key);
  return { value, detail: `${value} of ${total} sellable beds`, columns: capacityCols, rows };
}

// ---------- Finance ----------

/** Ledger entries tagged with invoice/booking names. Cash KPIs are ledger-only. */
function ledgerRows(s: Snapshot, pred: (e: Snapshot["ledger"][number]) => boolean) {
  const n = names(s);
  const rows = s.ledger
    .filter(pred)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((e) => {
      const inv = n.invoice(e.invoiceId);
      const bk = n.booking(e.bookingId);
      return {
        date: iso(e.createdAt),
        invoice: inv?.number ?? "Unknown invoice",
        booking: bk?.number ?? "—",
        guest: bk?.guestName ?? "—",
        property: n.property(inv?.propertyId ?? null),
        type:
          e.type === LedgerType.REFUND
            ? isSecurityDepositRefund(e.notes)
              ? "SECURITY_DEPOSIT_REFUND"
              : "CHARGE_REFUND"
            : e.type,
        method: e.method ?? "—",
        amountPaise: e.amountPaise,
      };
    });
  return {
    columns: [
      { key: "date", label: "Recorded", kind: "datetime" },
      { key: "invoice", label: "Invoice", kind: "text" },
      { key: "booking", label: "Booking", kind: "text" },
      { key: "guest", label: "Guest", kind: "text" },
      { key: "property", label: "Property", kind: "text" },
      { key: "type", label: "Entry", kind: "status" },
      { key: "method", label: "Method", kind: "text" },
      { key: "amountPaise", label: "Amount", kind: "money" },
    ] as Column[],
    rows: rows as Row[],
  };
}

function billedRows(s: Snapshot) {
  const n = names(s);
  return s.invoices
    .filter((i) => i.status !== "CANCELLED")
    .sort((a, b) => a.number.localeCompare(b.number))
    .map((i) => {
      const p = i.pricing as { grandTotal?: number; depositTotal?: number };
      const grand = Number(p.grandTotal ?? 0),
        deposit = Number(p.depositTotal ?? 0);
      const bk = n.booking(i.bookingId);
      return {
        invoice: i.number,
        booking: bk?.number ?? "—",
        guest: bk?.guestName ?? n.user(i.customerId),
        property: n.property(i.propertyId),
        status: i.status,
        accommodationPaise: Math.max(0, grand - deposit),
        depositPaise: deposit,
        grandTotalPaise: grand,
      };
    });
}

const billedCols = (amountKey: string, label: string): Column[] => [
  { key: "invoice", label: "Invoice", kind: "text" },
  { key: "booking", label: "Booking", kind: "text" },
  { key: "guest", label: "Guest", kind: "text" },
  { key: "property", label: "Property", kind: "text" },
  { key: "status", label: "Status", kind: "status" },
  { key: amountKey, label, kind: "money" },
];

function moneyMetric(columns: Column[], rows: Row[], key: string, detail?: string): MetricResult {
  return {
    value: sumOf(rows, key),
    detail: detail ?? `${rows.length} contributing ${rows.length === 1 ? "record" : "records"}`,
    columns,
    rows,
  };
}

/**
 * Independent check of the ledger against invoice caches and the shared finance summary.
 * Returned for reporting/tests; KPIs that depend on allocation policy are not displayed.
 */
export function financeReconciliation(s: Snapshot) {
  const byInvoice = new Map<string, Snapshot["ledger"]>();
  for (const e of s.ledger) byInvoice.set(e.invoiceId, [...(byInvoice.get(e.invoiceId) ?? []), e]);
  return s.invoices.map((i) => {
    const entries = byInvoice.get(i.id) ?? [];
    const payments = entries
      .filter((e) => e.type === "PAYMENT")
      .reduce((t, e) => t + e.amountPaise, 0);
    const refunds = entries
      .filter((e) => e.type === "REFUND")
      .reduce((t, e) => t + e.amountPaise, 0);
    const summary = summarizeInvoice(i, entries);
    return {
      invoice: i.number,
      ledgerPaymentsPaise: payments,
      cachedPaidPaise: i.paidPaise,
      ledgerRefundsPaise: refunds,
      cachedRefundedPaise: i.refundedPaise,
      summaryGrossPaise: summary.grossCollectedPaise,
      summaryRefundedPaise: summary.refundedPaise,
      cacheMatches: payments === i.paidPaise && refunds === i.refundedPaise,
      summaryMatches: payments === summary.grossCollectedPaise && refunds === summary.refundedPaise,
      chargeRefundExceedsCharges: summary.chargeRefundedPaise > summary.accommodationCollectedPaise,
      hasCredits: entries.some((e) => e.type === "CREDIT"),
    };
  });
}

// ---------- Registry ----------

const enquiryCols: Column[] = [
  { key: "guest", label: "Guest", kind: "text" },
  { key: "property", label: "Property / area", kind: "text" },
  { key: "channel", label: "Channel", kind: "status" },
  { key: "stage", label: "Stage", kind: "status" },
  { key: "followUpAt", label: "Follow-up", kind: "date" },
  { key: "createdAt", label: "Received", kind: "datetime" },
];
function enquiryRows(s: Snapshot, pred: (e: Snapshot["enquiries"][number]) => boolean) {
  const n = names(s);
  return count(
    enquiryCols,
    s.enquiries
      .filter(pred)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((e) => ({
        guest: e.guestName,
        property: e.propertyId ? n.property(e.propertyId) : (e.preferredArea ?? "—"),
        channel: e.channel,
        stage: e.stage,
        followUpAt: e.followUpAt,
        createdAt: iso(e.createdAt),
      })),
  );
}

const quoteCols: Column[] = [
  { key: "quote", label: "Quotation", kind: "text" },
  { key: "customer", label: "Customer", kind: "text" },
  { key: "property", label: "Property", kind: "text" },
  { key: "room", label: "Room", kind: "text" },
  { key: "stay", label: "Stay", kind: "text" },
  { key: "validUntil", label: "Valid until", kind: "date" },
  { key: "status", label: "Status", kind: "status" },
  { key: "totalPaise", label: "Quoted total", kind: "money" },
];
function quoteRows(s: Snapshot, pred: (q: Snapshot["quotes"][number]) => boolean) {
  const n = names(s);
  const enquiry = new Map(s.enquiries.map((e) => [e.id, e.guestName]));
  return count(
    quoteCols,
    s.quotes
      .filter(pred)
      .sort((a, b) => a.number.localeCompare(b.number))
      .map((q) => ({
        quote: q.number,
        customer: q.customerId ? n.user(q.customerId) : (enquiry.get(q.enquiryId) ?? "—"),
        property: n.property(q.propertyId),
        room: n.unit(q.unitId),
        stay: `${q.checkIn} → ${q.checkOut}`,
        validUntil: q.validUntil,
        status: q.status,
        totalPaise: Number((q.pricing as { grandTotal?: number }).grandTotal ?? 0),
      })),
  );
}

const userCols: Column[] = [
  { key: "name", label: "Name", kind: "text" },
  { key: "email", label: "Email", kind: "text" },
  { key: "role", label: "Role", kind: "status" },
  { key: "lastLoginAt", label: "Last sign-in", kind: "datetime" },
];
function userRows(s: Snapshot, role: string) {
  return count(
    userCols,
    s.users
      .filter((u) => u.isActive && u.role === role)
      .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email))
      .map((u) => ({
        name: u.name || u.email,
        email: u.email,
        role: u.role,
        lastLoginAt: iso(u.lastLoginAt),
      })),
  );
}

const ENQUIRY_STAGES: Array<[string, string, string]> = [
  ["NEW", "New", "Inbox"],
  ["QUALIFIED", "Qualified", "UserCheck"],
  ["QUOTE", "Quote stage", "FileText"],
  ["FOLLOW_UP", "Follow-up", "PhoneCall"],
  ["CONFIRMED", "Confirmed", "BadgeCheck"],
  ["CHECKED_IN", "Checked in", "LogIn"],
  ["CHECKED_OUT", "Checked out", "LogOut"],
  ["LOST", "Lost", "CircleSlash"],
];
const BOOKING_STATUSES: Array<[string, string, string]> = [
  ["CONFIRMED", "Confirmed", "CalendarCheck"],
  ["CHECKED_IN", "Checked in", "LogIn"],
  ["EXTENDED", "Extended", "CalendarPlus"],
  ["CHECKED_OUT", "Checked out", "LogOut"],
  ["CANCELLED", "Cancelled", "CalendarX"],
];

const OWNER_ENQUIRY_STATUSES: Array<[string | null, string, string]> = [
  [null, "All Enquiries", "Inbox"],
  ["NEW", "New", "Inbox"],
  ["CONTACTED", "Contacted", "PhoneCall"],
  ["UNDER_DISCUSSION", "Under Discussion", "MessagesSquare"],
  ["CONVERTED", "Converted", "BadgeCheck"],
  ["CLOSED", "Closed", "CircleSlash"],
];
function ownerEnquiryMetric(s: Snapshot, status: string | null): MetricResult {
  const rows = (s.ownerEnquiries ?? [])
    .filter((e) => !status || e.status === status)
    .map((e) => ({
      id: e.id.slice(-8),
      owner: e.ownerName,
      phone: e.ownerPhone,
      locality: e.locality,
      space: e.spaceType,
      capacity: e.capacity,
      status: e.status,
      createdAt: e.createdAt.toISOString(),
    }));
  return count(
    [
      { key: "id", label: "ID", kind: "text" },
      { key: "owner", label: "Owner", kind: "text" },
      { key: "phone", label: "Phone", kind: "text" },
      { key: "locality", label: "Locality", kind: "text" },
      { key: "space", label: "Space", kind: "text" },
      { key: "capacity", label: "Capacity", kind: "number" },
      { key: "status", label: "Status", kind: "status" },
      { key: "createdAt", label: "Created", kind: "datetime" },
    ],
    rows,
  );
}

export const METRICS: MetricDef[] = [
  ...OWNER_ENQUIRY_STATUSES.map(([status, label, icon]): MetricDef => ({
    id: `ownerEnquiries.${status ?? "all"}`,
    section: "ownerEnquiries",
    label,
    icon,
    kind: "count",
    description: `Owner enquiries${status ? ` with ${label.toLowerCase()} status` : " in the database"}.`,
    build: (s) => ownerEnquiryMetric(s, status),
  })),
  // Today's operations
  {
    id: "today.arrivals.scheduled",
    section: "today",
    label: "Scheduled arrivals",
    icon: "CalendarClock",
    kind: "count",
    description: "Bookings (not cancelled) whose check-in date is today (IST).",
    build: (s) => bookingRows(s, (b) => b.checkIn === s.day.date && b.status !== "CANCELLED"),
  },
  {
    id: "today.arrivals.pending",
    section: "today",
    label: "Awaiting check-in",
    icon: "Hourglass",
    kind: "count",
    description: "Confirmed bookings due on or before today that have not checked in.",
    build: (s) =>
      bookingRows(s, (b) => b.status === "CONFIRMED" && !b.checkedInAt && b.checkIn <= s.day.date),
  },
  {
    id: "today.checkins.actual",
    section: "today",
    label: "Checked in today",
    icon: "LogIn",
    kind: "count",
    description: "Bookings whose recorded check-in time falls on today (IST).",
    build: (s) =>
      bookingRows(s, (b) => within(b.checkedInAt, s), {
        key: "checkedInAt",
        label: "Checked in at",
        kind: "datetime",
      }),
  },
  {
    id: "today.departures.scheduled",
    section: "today",
    label: "Scheduled departures",
    icon: "CalendarClock",
    kind: "count",
    description: "Bookings (not cancelled) whose check-out date is today (IST).",
    build: (s) => bookingRows(s, (b) => b.checkOut === s.day.date && b.status !== "CANCELLED"),
  },
  {
    id: "today.departures.pending",
    section: "today",
    label: "Awaiting check-out",
    icon: "Hourglass",
    kind: "count",
    description: "In-house bookings due to leave on or before today that have not checked out.",
    build: (s) =>
      bookingRows(
        s,
        (b) =>
          (b.status === "CHECKED_IN" || b.status === "EXTENDED") &&
          !!b.checkedInAt &&
          !b.checkedOutAt &&
          b.checkOut <= s.day.date,
      ),
  },
  {
    id: "today.checkouts.actual",
    section: "today",
    label: "Checked out today",
    icon: "LogOut",
    kind: "count",
    description: "Bookings whose recorded check-out time falls on today (IST).",
    build: (s) =>
      bookingRows(s, (b) => within(b.checkedOutAt, s), {
        key: "checkedOutAt",
        label: "Checked out at",
        kind: "datetime",
      }),
  },
  {
    id: "today.followups.due",
    section: "today",
    label: "Follow-ups due",
    icon: "BellRing",
    kind: "count",
    description:
      "Open enquiries (qualified, quote or follow-up) with a follow-up date on or before today.",
    build: (s) =>
      enquiryRows(
        s,
        (e) => OPEN_FOLLOW_UP_STAGES.has(e.stage) && !!e.followUpAt && e.followUpAt <= s.day.date,
      ),
  },

  // Properties & inventory
  {
    id: "inventory.properties.total",
    section: "inventory",
    label: "Properties",
    icon: "Building2",
    kind: "count",
    description: "Properties that are not archived.",
    build: (s) =>
      count(
        [
          { key: "property", label: "Property", kind: "text" },
          { key: "locality", label: "Locality", kind: "text" },
          { key: "status", label: "Status", kind: "status" },
          { key: "rooms", label: "Rooms", kind: "number" },
          { key: "owner", label: "Owner", kind: "text" },
        ],
        [...s.properties]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => ({
            property: p.name,
            locality: p.locality,
            status: p.status,
            rooms: s.units.filter((u) => u.propertyId === p.id).length,
            owner: names(s).user(p.ownerId),
          })),
      ),
  },
  {
    id: "inventory.properties.published",
    section: "inventory",
    label: "Published",
    icon: "Globe",
    kind: "count",
    description: "Non-archived properties with PUBLISHED status.",
    build: (s) =>
      count(
        [
          { key: "property", label: "Property", kind: "text" },
          { key: "locality", label: "Locality", kind: "text" },
          { key: "status", label: "Status", kind: "status" },
        ],
        s.properties
          .filter((p) => p.status === "PUBLISHED")
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((p) => ({ property: p.name, locality: p.locality, status: p.status })),
      ),
  },
  {
    id: "inventory.rooms.total",
    section: "inventory",
    label: "Rooms / beds",
    icon: "BedDouble",
    kind: "count",
    description: "Room and bed records that are not archived.",
    build: (s) => {
      const n = names(s);
      return count(
        [
          { key: "property", label: "Property", kind: "text" },
          { key: "room", label: "Room", kind: "text" },
          { key: "kind", label: "Type", kind: "status" },
          { key: "capacity", label: "Capacity", kind: "number" },
          { key: "active", label: "Active", kind: "status" },
        ],
        [...s.units]
          .sort(
            (a, b) =>
              n.property(a.propertyId).localeCompare(n.property(b.propertyId)) ||
              a.name.localeCompare(b.name),
          )
          .map((u) => ({
            property: n.property(u.propertyId),
            room: u.name,
            kind: u.kind,
            capacity: u.capacity,
            active: u.isActive ? "YES" : "NO",
          })),
      );
    },
  },
  {
    id: "inventory.rooms.missingPricing",
    section: "inventory",
    label: "Missing pricing",
    icon: "TriangleAlert",
    kind: "count",
    description: "Rooms without a monthly rent or a daily rate.",
    build: (s) => {
      const n = names(s);
      return count(
        [
          { key: "property", label: "Property", kind: "text" },
          { key: "room", label: "Room", kind: "text" },
          { key: "monthlyRent", label: "Monthly rent", kind: "text" },
          { key: "dailyRate", label: "Daily rate", kind: "text" },
        ],
        s.units
          .filter((u) => u.monthlyRent == null || u.dailyRate == null)
          .map((u) => ({
            property: n.property(u.propertyId),
            room: u.name,
            monthlyRent: u.monthlyRent == null ? "Missing" : "Set",
            dailyRate: u.dailyRate == null ? "Missing" : "Set",
          })),
      );
    },
  },
  {
    id: "inventory.capacity.sellable",
    section: "inventory",
    label: "Sellable capacity",
    icon: "Users",
    kind: "capacity",
    description: "Beds in active rooms of published properties.",
    build: (s) => capacityMetric(s, "capacity"),
  },
  {
    id: "inventory.capacity.occupied",
    section: "inventory",
    label: "In-house tonight",
    icon: "House",
    kind: "capacity",
    description: "Beds held tonight by bookings that have checked in and not checked out.",
    build: (s) => capacityMetric(s, "occupied"),
  },
  {
    id: "inventory.capacity.reserved",
    section: "inventory",
    label: "Reserved tonight",
    icon: "CalendarCheck",
    kind: "capacity",
    description: "Beds held tonight by active bookings that have not checked in yet.",
    build: (s) => capacityMetric(s, "reserved"),
  },
  {
    id: "inventory.capacity.blocked",
    section: "inventory",
    label: "Manually blocked",
    icon: "Ban",
    kind: "capacity",
    description: "Beds removed tonight by manual unit blocks.",
    build: (s) => capacityMetric(s, "blocked"),
  },
  {
    id: "inventory.capacity.available",
    section: "inventory",
    label: "Available tonight",
    icon: "DoorOpen",
    kind: "capacity",
    description: "Sellable beds not held by a booking or block tonight.",
    build: (s) => capacityMetric(s, "available"),
  },
  {
    id: "inventory.occupancy",
    section: "inventory",
    label: "Occupancy",
    icon: "Percent",
    kind: "percent",
    description:
      "In-house beds ÷ sellable beds tonight. Reservations and blocks are not counted as occupied.",
    build: (s) => {
      const all = roomAllocations(s).map(
        ({ unitId: _u, overAllocated: _o, ...r }) => r,
      ) as unknown as Row[];
      const occ = sumOf(all, "occupied"),
        cap = sumOf(all, "capacity");
      return {
        value: cap ? Math.round((occ / cap) * 1000) / 10 : 0,
        detail: `${occ} in-house ÷ ${cap} sellable beds`,
        columns: capacityCols,
        rows: all,
      };
    },
  },

  // Users
  {
    id: "users.customers",
    section: "users",
    label: "Customers",
    icon: "UserRound",
    kind: "count",
    description: "Active customer accounts.",
    build: (s) => userRows(s, "CUSTOMER"),
  },
  {
    id: "users.corporate",
    section: "users",
    label: "Corporate employees",
    icon: "Briefcase",
    kind: "count",
    description: "Active corporate employee accounts.",
    build: (s) => userRows(s, "CORPORATE_EMPLOYEE"),
  },
  {
    id: "users.owners",
    section: "users",
    label: "Property owners",
    icon: "KeyRound",
    kind: "count",
    description: "Active property owner accounts.",
    build: (s) => userRows(s, "PROPERTY_OWNER"),
  },
  {
    id: "users.staff",
    section: "users",
    label: "Company staff",
    icon: "IdCard",
    kind: "count",
    description: "Active company staff accounts.",
    build: (s) => userRows(s, "COMPANY_STAFF"),
  },
  {
    id: "users.admins",
    section: "users",
    label: "Administrators",
    icon: "ShieldCheck",
    kind: "count",
    description: "Active administrator accounts.",
    build: (s) => userRows(s, "ADMIN"),
  },

  // Enquiries
  {
    id: "enquiries.total",
    section: "enquiries",
    label: "All enquiries",
    icon: "MessagesSquare",
    kind: "count",
    description: "Enquiries that are not archived.",
    build: (s) => enquiryRows(s, () => true),
  },
  ...ENQUIRY_STAGES.map(([stage, label, icon]): MetricDef => ({
    id: `enquiries.stage.${stage}`,
    section: "enquiries",
    label,
    icon,
    kind: "count",
    description: `Non-archived enquiries at stage ${stage}.`,
    build: (s) => enquiryRows(s, (e) => e.stage === stage),
  })),

  // Quotations
  {
    id: "quotes.total",
    section: "quotes",
    label: "All quotations",
    icon: "Files",
    kind: "count",
    description: "Every quotation record.",
    build: (s) => quoteRows(s, () => true),
  },
  {
    id: "quotes.draft",
    section: "quotes",
    label: "Draft",
    icon: "FilePen",
    kind: "count",
    description: "Quotations not yet issued.",
    build: (s) => quoteRows(s, (q) => q.status === "DRAFT"),
  },
  {
    id: "quotes.issued.valid",
    section: "quotes",
    label: "Issued, valid",
    icon: "FileClock",
    kind: "count",
    description: "Issued quotations whose validity date is today or later.",
    build: (s) => quoteRows(s, (q) => q.status === "ISSUED" && q.validUntil >= s.day.date),
  },
  {
    id: "quotes.issued.lapsed",
    section: "quotes",
    label: "Issued, past validity",
    icon: "FileWarning",
    kind: "count",
    description: "Issued quotations whose validity date has passed but are not yet marked expired.",
    build: (s) => quoteRows(s, (q) => q.status === "ISSUED" && q.validUntil < s.day.date),
  },
  {
    id: "quotes.accepted.customer",
    section: "quotes",
    label: "Accepted by customer",
    icon: "FileCheck",
    kind: "count",
    description: "Accepted quotations whose acceptance was recorded by the customer.",
    build: (s) =>
      quoteRows(
        s,
        (q) => q.status === "ACCEPTED" && q.statusReason === "CUSTOMER_ACCEPTED" && !!q.acceptedAt,
      ),
  },
  {
    id: "quotes.accepted.unverified",
    section: "quotes",
    label: "Accepted, unverified",
    icon: "FileQuestion",
    kind: "count",
    description: "Quotations marked accepted without a recorded customer acceptance.",
    build: (s) =>
      quoteRows(
        s,
        (q) => q.status === "ACCEPTED" && !(q.statusReason === "CUSTOMER_ACCEPTED" && q.acceptedAt),
      ),
  },
  {
    id: "quotes.rejected",
    section: "quotes",
    label: "Rejected",
    icon: "FileX",
    kind: "count",
    description: "Quotations rejected by the customer.",
    build: (s) => quoteRows(s, (q) => q.status === "REJECTED"),
  },
  {
    id: "quotes.expired",
    section: "quotes",
    label: "Expired",
    icon: "TimerOff",
    kind: "count",
    description: "Quotations marked expired.",
    build: (s) => quoteRows(s, (q) => q.status === "EXPIRED"),
  },
  {
    id: "quotes.cancelled",
    section: "quotes",
    label: "Cancelled",
    icon: "FileMinus",
    kind: "count",
    description: "Quotations cancelled by staff.",
    build: (s) => quoteRows(s, (q) => q.status === "CANCELLED"),
  },
  {
    id: "quotes.superseded",
    section: "quotes",
    label: "Superseded",
    icon: "Replace",
    kind: "count",
    description: "Quotations replaced by a newer version.",
    build: (s) => quoteRows(s, (q) => q.status === "SUPERSEDED"),
  },

  // Bookings
  {
    id: "bookings.total",
    section: "bookings",
    label: "All bookings",
    icon: "BookOpenCheck",
    kind: "count",
    description: "Every booking record.",
    build: (s) => bookingRows(s, () => true),
  },
  ...BOOKING_STATUSES.map(([status, label, icon]): MetricDef => ({
    id: `bookings.status.${status}`,
    section: "bookings",
    label,
    icon,
    kind: "count",
    description: `Bookings with status ${status}.`,
    build: (s) => bookingRows(s, (b) => b.status === status),
  })),

  // Finance
  {
    id: "finance.invoices",
    section: "finance",
    label: "Invoices",
    icon: "ReceiptText",
    kind: "count",
    description: "Invoices that are not cancelled.",
    build: (s) => count(billedCols("grandTotalPaise", "Invoice total"), billedRows(s)),
  },
  {
    id: "finance.billed.accommodation",
    section: "finance",
    label: "Accommodation billed",
    icon: "BedDouble",
    kind: "money",
    description:
      "Invoice totals excluding the refundable security deposit (non-cancelled invoices).",
    build: (s) =>
      moneyMetric(
        billedCols("accommodationPaise", "Accommodation"),
        billedRows(s).filter((r) => r.accommodationPaise > 0),
        "accommodationPaise",
      ),
  },
  {
    id: "finance.billed.deposit",
    section: "finance",
    label: "Deposits billed",
    icon: "Vault",
    kind: "money",
    description: "Refundable security deposits on non-cancelled invoices.",
    build: (s) =>
      moneyMetric(
        billedCols("depositPaise", "Security deposit"),
        billedRows(s).filter((r) => r.depositPaise > 0),
        "depositPaise",
      ),
  },
  {
    id: "finance.payments",
    section: "finance",
    label: "Payments received",
    icon: "Banknote",
    kind: "money",
    description: "Sum of PAYMENT ledger entries.",
    build: (s) => {
      const r = ledgerRows(s, (e) => e.type === "PAYMENT");
      return moneyMetric(r.columns, r.rows, "amountPaise");
    },
  },
  {
    id: "finance.refunds.charges",
    section: "finance",
    label: "Charge refunds",
    icon: "Undo2",
    kind: "money",
    description: "REFUND ledger entries that are not security deposit refunds.",
    build: (s) => {
      const r = ledgerRows(s, (e) => e.type === "REFUND" && !isSecurityDepositRefund(e.notes));
      return moneyMetric(r.columns, r.rows, "amountPaise");
    },
  },
  {
    id: "finance.refunds.deposits",
    section: "finance",
    label: "Deposit refunds",
    icon: "ShieldCheck",
    kind: "money",
    description: "REFUND ledger entries marked as security deposit refunds.",
    build: (s) => {
      const r = ledgerRows(s, (e) => e.type === "REFUND" && isSecurityDepositRefund(e.notes));
      return moneyMetric(r.columns, r.rows, "amountPaise");
    },
  },
  {
    id: "finance.net",
    section: "finance",
    label: "Net received",
    icon: "Wallet",
    kind: "money",
    description: "Payments minus all refunds; refunds are shown as negative amounts.",
    build: (s) => {
      const r = ledgerRows(s, (e) => e.type === "PAYMENT" || e.type === "REFUND");
      const rows = r.rows.map((row) => ({
        ...row,
        amountPaise: row.type === "PAYMENT" ? Number(row.amountPaise) : -Number(row.amountPaise),
      }));
      const pay = sumOf(
        rows.filter((x) => x.amountPaise > 0),
        "amountPaise",
      );
      return moneyMetric(
        r.columns,
        rows,
        "amountPaise",
        `Payments ₹${(pay / 100).toLocaleString("en-IN")} − refunds ₹${(-(sumOf(rows, "amountPaise") - pay) / 100).toLocaleString("en-IN")}`,
      );
    },
  },
];

const byId = new Map(METRICS.map((m) => [m.id, m]));
export const isMetricId = (id: string) => byId.has(id);

export function buildSummary(s: Snapshot) {
  return {
    date: s.day.date,
    timezone: "Asia/Kolkata",
    metrics: METRICS.map((m) => {
      const r = m.build(s);
      return {
        id: m.id,
        section: m.section,
        label: m.label,
        icon: m.icon,
        kind: m.kind,
        description: m.description,
        value: r.value,
        detail: r.detail ?? null,
      };
    }),
  };
}

export function buildDrilldown(
  s: Snapshot,
  id: string,
  opts: { q?: string; page?: number; pageSize?: number } = {},
) {
  const m = byId.get(id)!;
  const r = m.build(s);
  const q = opts.q?.trim().toLowerCase() ?? "";
  const filtered = q
    ? r.rows.filter((row) =>
        Object.values(row).some((v) => v != null && String(v).toLowerCase().includes(q)),
      )
    : r.rows;
  const pageSize = Math.min(100, Math.max(5, opts.pageSize ?? 25));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(pages, Math.max(1, opts.page ?? 1));
  return {
    id: m.id,
    label: m.label,
    kind: m.kind,
    description: m.description,
    date: s.day.date,
    value: r.value,
    detail: r.detail ?? null,
    recordCount: r.rows.length,
    columns: r.columns,
    matched: filtered.length,
    page,
    pages,
    pageSize,
    rows: filtered.slice((page - 1) * pageSize, page * pageSize),
  };
}
