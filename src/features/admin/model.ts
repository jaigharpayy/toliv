import { financeSchema, emptyFinance, snapshotSchema } from "./finance-schema";
import {
  validateFinanceQuote,
  isFinanceAction,
  applyFinance,
  blankPricing,
  money,
  type FinanceAction,
} from "./finance-model";
import { addDays, format, isValid, parseISO } from "date-fns";
import {
  addNights,
  dateError,
  nights,
  canonicalListingUrl,
  cleanPropertyLink,
} from "@/features/explore/inventory";
import { z } from "zod";
export const stages = [
  "New",
  "Qualified",
  "Quote",
  "Follow-up",
  "Confirmed",
  "Checked-in",
  "Checked-out",
  "Lost",
] as const;
export type Stage = (typeof stages)[number];
export const today = () => format(new Date(), "yyyy-MM-dd");
export const id = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const base = z.object({ id: z.string(), archived: z.boolean().default(false) });
export const propertySchema = base.extend({
  name: z.string(),
  zone: z.string(),
  locality: z.string(),
  landmark: z.string(),
  rooms: z.array(z.string()),
  amenities: z.string(),
  rules: z.string(),
  policy: z.string(),
  pgTier: z.string(),
  pgMin: z.number().nullable(),
  pgMax: z.number().nullable(),
  depositTerms: z.string(),
  cancellation: z.string(),
  sourceUrl: z.string(),
  catalogueId: z.string(),
  state: z.enum(["Draft", "Review", "Published"]),
  provenance: z.record(
    z.string(),
    z.object({ source: z.string(), checked: z.string(), note: z.string() }),
  ),
  photos: z.array(
    z.object({ id: z.string(), data: z.string(), alt: z.string(), source: z.string() }),
  ),
});
export type Property = z.infer<typeof propertySchema>;
const unitSchema = base.extend({
  propertyId: z.string(),
  name: z.string(),
  roomType: z.string(),
  kind: z.enum(["Room", "Bed"]),
  capacity: z.number(),
});
export type Unit = z.infer<typeof unitSchema>;
const cellSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  date: z.string(),
  state: z.enum(["Confirmed", "Unknown", "Blocked"]),
  quantity: z.number(),
  reason: z.string(),
});
export type Cell = z.infer<typeof cellSchema>;
const enquirySchema = base.extend({
  alias: z.string(),
  propertyId: z.string(),
  area: z.string(),
  room: z.string(),
  from: z.string(),
  to: z.string(),
  guests: z.number(),
  budget: z.number().nullable(),
  // Structured daily budget preference (optional, defaults keep v2 records valid). Never a quote.
  budgetBand: z.string().default(""),
  budgetBasis: z.string().default(""),
  dailyBudget: z.number().nullable().default(null),
  accommodation: z.string().default(""),
  segment: z.string().default(""),
  stayCategory: z.string().default(""),
  // Customer amenity/deposit preferences (text, never property facts or inclusions).
  amenityMust: z.string().default(""),
  amenityNice: z.string().default(""),
  depositPreference: z.string().default(""),
  homePreferences: z.string().default(""),
  purpose: z.string(),
  channel: z.string(),
  owner: z.string(),
  stage: z.enum(stages),
  consent: z.enum(["Unknown", "Recorded", "Declined"]),
  created: z.string(),
  reason: z.string(),
  propertyLink: z.string(),
});
export type Enquiry = z.infer<typeof enquirySchema>;
const rateSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  from: z.string(),
  to: z.string(),
  nightly: z.number(),
  approved: z.boolean(),
  source: z.string(),
});
export type Rate = z.infer<typeof rateSchema>;
const quoteSchema = base.extend({
  enquiryId: z.string(),
  unitId: z.string(),
  rateId: z.string(),
  from: z.string(),
  to: z.string(),
  quantity: z.number(),
  rent: z.number(),
  deposit: z.number(),
  maintenance: z.number(),
  fees: z.number(),
  discount: z.number(),
  total: z.number(),
  expiry: z.string(),
  cancellation: z.string(),
  extension: z.string(),
  version: z.number(),
  approved: z.boolean(),
  created: z.string(),
  finance: snapshotSchema.optional(),
});
export type Quote = z.infer<typeof quoteSchema>;
const bookingSchema = base.extend({
  enquiryId: z.string(),
  quoteId: z.string(),
  unitId: z.string(),
  from: z.string(),
  to: z.string(),
  quantity: z.number(),
  status: z.enum(["Confirmed", "Checked-in", "Checked-out", "Cancelled"]),
  reason: z.string(),
  created: z.string(),
});
export type Booking = z.infer<typeof bookingSchema>;
const taskSchema = base.extend({
  title: z.string(),
  enquiryId: z.string(),
  owner: z.string(),
  due: z.string(),
  priority: z.enum(["High", "Normal", "Low"]),
  status: z.enum(["Open", "Done"]),
  reason: z.string(),
});
export type Task = z.infer<typeof taskSchema>;
const ownerSchema = base.extend({
  alias: z.string(),
  propertyId: z.string(),
  contact: z.string(),
  agreement: z.boolean(),
  identity: z.boolean(),
  photos: z.boolean(),
  terms: z.boolean(),
  status: z.enum(["New", "Review", "Ready"]),
});
export type Owner = z.infer<typeof ownerSchema>;
const cohortSchema = base.extend({
  name: z.string(),
  employer: z.string(),
  propertyId: z.string(),
  from: z.string(),
  to: z.string(),
  members: z.number(),
  allowance: z.number(),
  funding: z.enum(["Employer", "Allowance", "Employee"]),
  approval: z.enum(["Requested", "Approved", "Declined"]),
  quoteId: z.string(),
});
export type Cohort = z.infer<typeof cohortSchema>;
const settingsSchema = z.object({
  zones: z.array(z.string()),
  team: z.array(z.string()),
  open: z.string(),
  close: z.string(),
  routing: z.string(),
  roles: z.record(z.string(), z.array(z.string())),
});
export type Settings = z.infer<typeof settingsSchema>;
export const workspaceSchema = z.object({
  version: z.literal(1),
  finance: financeSchema.default(emptyFinance),
  properties: z.array(propertySchema),
  units: z.array(unitSchema),
  cells: z.array(cellSchema),
  enquiries: z.array(enquirySchema),
  rates: z.array(rateSchema),
  quotes: z.array(quoteSchema),
  bookings: z.array(bookingSchema),
  tasks: z.array(taskSchema),
  owners: z.array(ownerSchema),
  cohorts: z.array(cohortSchema),
  settings: settingsSchema,
  audit: z.array(
    z.object({
      id: z.string(),
      at: z.string(),
      actor: z.string(),
      action: z.string(),
      entity: z.string(),
    }),
  ),
});
export type Workspace = z.infer<typeof workspaceSchema>;
export const emptyWorkspace = (): Workspace => ({
  version: 1,
  finance: emptyFinance(),
  properties: [],
  units: [],
  cells: [],
  enquiries: [],
  rates: [],
  quotes: [],
  bookings: [],
  tasks: [],
  owners: [],
  cohorts: [],
  settings: {
    zones: ["East", "Central", "North"],
    team: ["Operator A", "Operator B"],
    open: "09:00",
    close: "18:00",
    routing: "918307396042",
    roles: {
      Operator: ["Read", "Capture enquiry", "Manage tasks"],
      Manager: ["Read", "Edit inventory", "Approve quote", "Confirm booking"],
      Reviewer: ["Read", "Review provenance"],
    },
  },
  audit: [],
});
export const blankProperty = (): Property => ({
  id: id("property"),
  archived: false,
  name: "",
  zone: "East",
  locality: "",
  landmark: "",
  rooms: ["Private"],
  amenities: "",
  rules: "",
  policy: "",
  pgTier: "",
  pgMin: null,
  pgMax: null,
  depositTerms: "",
  cancellation: "",
  sourceUrl: "",
  catalogueId: "",
  state: "Draft",
  provenance: {},
  photos: [],
});
export function days(from: string, to: string): string[] {
  if (
    !isValid(parseISO(from)) ||
    !isValid(parseISO(to)) ||
    nights(from, to) < 1 ||
    nights(from, to) > 366
  )
    return [];
  return Array.from({ length: nights(from, to) }, (_, i) => addNights(from, i));
}
export function durationError(from: string, to: string) {
  return dateError(from, to, 5, today());
}
export function completeness(p: Property) {
  const fields = [
    "name",
    "locality",
    "rooms",
    "amenities",
    "rules",
    "policy",
    "depositTerms",
    "cancellation",
    "landmark",
    "pgTier",
  ] as const;
  const filled = fields.filter((f) =>
    Array.isArray(p[f]) ? p[f].length > 0 : Boolean(p[f].trim()),
  );
  return {
    filled: filled.length,
    total: fields.length,
    percent: Math.round((filled.length / fields.length) * 100),
  };
}
export function propertyError(p: Property) {
  if (!p.name.trim() || !p.locality.trim() || !p.zone.trim())
    return "Name, locality and zone are required.";
  if (!p.rooms.length) return "Add at least one room type.";
  if (p.pgMin !== null && (!Number.isFinite(p.pgMin) || p.pgMin < 0)) return "Invalid PG minimum.";
  if (p.pgMax !== null && (!Number.isFinite(p.pgMax) || p.pgMax < 0)) return "Invalid PG maximum.";
  if (p.pgMin !== null && p.pgMax !== null && p.pgMin > p.pgMax)
    return "PG minimum cannot exceed maximum.";
  if (
    p.photos.some(
      (photo) =>
        !photo.alt.trim() ||
        !photo.source.trim() ||
        !/^data:image\/(png|jpeg|webp);base64,/.test(photo.data),
    )
  )
    return "Use your own PNG/JPEG/WebP with alt text and source.";
  return "";
}
export function reserved(w: Workspace, unitId: string, date: string, exclude = "") {
  return w.bookings
    .filter(
      (b) =>
        b.id !== exclude &&
        b.unitId === unitId &&
        !b.archived &&
        b.status !== "Cancelled" &&
        b.from <= date &&
        b.to > date,
    )
    .reduce((s, b) => s + b.quantity, 0);
}
export function availabilityError(
  w: Workspace,
  unitId: string,
  from: string,
  to: string,
  quantity: number,
  exclude = "",
) {
  const error = durationError(from, to);
  if (error) return error;
  const unit = w.units.find((u) => u.id === unitId && !u.archived);
  if (!unit) return "Select an active room or bed.";
  if (!w.properties.some((p) => p.id === unit.propertyId && !p.archived))
    return "The property is archived or missing.";
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > unit.capacity)
    return "Quantity must fit the room/bed capacity.";
  for (const date of days(from, to)) {
    const cell = w.cells.find((c) => c.unitId === unitId && c.date === date);
    if (!cell || cell.state === "Unknown") return `Inventory unknown on ${date}. Confirm it first.`;
    if (cell.state === "Blocked") return `Blackout on ${date}: ${cell.reason || "Blocked"}`;
    if (cell.quantity - reserved(w, unitId, date, exclude) < quantity)
      return `Inventory conflict on ${date}.`;
  }
  return "";
}
export function quoteMath(
  rate: number,
  count: number,
  quantity: number,
  deposit: number,
  maintenance: number,
  fees: number,
  discount: number,
) {
  const amounts = [rate, count, quantity, deposit, maintenance, fees, discount];
  if (
    amounts.some((x) => !Number.isFinite(x) || x < 0) ||
    !Number.isInteger(count) ||
    count < 5 ||
    count > 28 ||
    !Number.isInteger(quantity) ||
    quantity < 1
  )
    throw new Error("Use valid non-negative amounts and 5–28 whole nights.");
  const rent = Math.round(rate * count * quantity * 100) / 100;
  if (discount > rent + maintenance + fees)
    throw new Error("Discount cannot reduce refundable deposit or exceed stay charges.");
  const total = Math.round((rent + deposit + maintenance + fees - discount) * 100) / 100;
  return { rent, total };
}
export function quoteError(w: Workspace, q: Quote) {
  if (q.finance) return validateFinanceQuote(w, q);
  const e = w.enquiries.find((e) => e.id === q.enquiryId && !e.archived);
  if (!e || !["Qualified", "Quote", "Follow-up"].includes(e.stage))
    return "Qualify the enquiry before quoting.";
  const u = w.units.find((u) => u.id === q.unitId && !u.archived);
  if (!u || u.propertyId !== e.propertyId || u.roomType !== e.room)
    return "Choose a room matching the enquiry property and room type.";
  const rate = w.rates.find((r) => r.id === q.rateId && r.unitId === q.unitId);
  if (!rate || !rate.approved || rate.from > q.from || rate.to < q.to)
    return "An approved date-specific rate must cover all nights.";
  if (q.from !== e.from || q.to !== e.to) return "Quote dates must match the editable enquiry.";
  const err = availabilityError(w, q.unitId, q.from, q.to, q.quantity);
  if (err) return err;
  if (!q.cancellation.trim() || !q.extension.trim())
    return "Written cancellation and extension terms are required.";
  if (!validDate(q.expiry) || q.expiry < today())
    return "Choose a valid quote expiry, not in the past.";
  try {
    const m = quoteMath(
      rate.nightly,
      nights(q.from, q.to),
      q.quantity,
      q.deposit,
      q.maintenance,
      q.fees,
      q.discount,
    );
    if (m.rent !== q.rent || m.total !== q.total) return "Quote arithmetic mismatch.";
  } catch (e) {
    return String(e instanceof Error ? e.message : e);
  }
  return "";
}
export function validDate(value: string) {
  const d = parseISO(value);
  return isValid(d) && format(d, "yyyy-MM-dd") === value;
}
export function enquiryError(w: Workspace, e: Enquiry) {
  if (!e.alias.trim()) return "Use a synthetic enquiry alias, not personal details.";
  if (!Number.isInteger(e.guests) || e.guests < 1) return "Enter a positive whole guest count.";
  if (e.budget !== null && (!Number.isFinite(e.budget) || e.budget < 0))
    return "Enter a valid total budget.";
  if (
    e.budgetBand === "custom" &&
    (e.dailyBudget === null || !Number.isInteger(e.dailyBudget) || e.dailyBudget < 100)
  )
    return "Enter a whole custom daily budget of ₹100 or more.";
  if (e.stage !== "New" && e.stage !== "Lost") {
    const err = durationError(e.from, e.to);
    if (err) return err;
    const p = w.properties.find((p) => p.id === e.propertyId && !p.archived);
    if (!p || !p.rooms.includes(e.room)) return "Select an active property and its room type.";
    if (e.consent !== "Recorded") return "Record consent before qualification.";
  }
  return "";
}
export function duplicateEnquiry(w: Workspace, e: Enquiry) {
  return w.enquiries.find(
    (x) =>
      x.id !== e.id &&
      !x.archived &&
      x.alias.trim().toLowerCase() === e.alias.trim().toLowerCase() &&
      x.propertyId === e.propertyId &&
      x.from === e.from &&
      x.to === e.to,
  );
}
/** Reads the "Daily budget" line of a structured request into band/basis/custom amount. */
export function parseDailyBudget(
  text: string,
): Pick<Enquiry, "budgetBand" | "budgetBasis" | "dailyBudget"> {
  const t = text.trim();
  if (!t) return { budgetBand: "", budgetBasis: "", dailyBudget: null };
  const basis = /whole group/i.test(t) ? "group" : /room|bed/i.test(t) ? "per-unit" : "";
  if (/flexible \/ not sure/i.test(t))
    return { budgetBand: "flexible", budgetBasis: "", dailyBudget: null };
  const nums = [...t.matchAll(/₹?([\d,]+)/g)]
    .map((m) => Number((m[1] ?? "").replace(/,/g, "")))
    .filter((n) => n > 0);
  const known: Record<string, string> = {
    "under 600": "below-600",
    "600-800": "600-800",
    "800-1000": "800-1000",
    "1000-1200": "1000-1200",
    "1200+": "above-1200",
  };
  const key = /under/i.test(t)
    ? `under ${nums[0]}`
    : /\+/.test(t)
      ? `${nums[0]}+`
      : nums.length >= 2
        ? `${nums[0]}-${nums[1]}`
        : "";
  if (known[key]) return { budgetBand: known[key], budgetBasis: basis, dailyBudget: null };
  if (nums.length === 1)
    return { budgetBand: "custom", budgetBasis: basis, dailyBudget: nums[0] ?? null };
  return { budgetBand: "", budgetBasis: "", dailyBudget: null };
}
export function parseEnquiry(text: string, w: Workspace): Partial<Enquiry> {
  const f: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const match = line.match(/^([\w -]+):\s*(.+)$/);
    if (match?.[1] && match[2]) f[match[1].trim().toLowerCase()] = match[2].trim();
  }
  const property = w.properties.find((p) => p.name.toLowerCase() === f["property"]?.toLowerCase());
  const from = f["check-in"] ?? "";
  const count = Number(f["duration"]?.match(/\d+/)?.[0]);
  return {
    propertyId: property?.id ?? "",
    area: f["area"] ?? property?.locality ?? "",
    room: f["room type"] ?? "",
    from,
    to: f["check-out"] ?? (Number.isInteger(count) ? addNights(from, count) : ""),
    guests: Math.max(1, Number(f["guests"]) || 1),
    budget: f["budget"] ? Number(f["budget"].replace(/[^\d.]/g, "")) || null : null,
    purpose: f["purpose"] ?? "",
    ...parseDailyBudget(f["daily budget"] ?? ""),
    accommodation: f["room preference"] ?? "",
    segment: f["segment"] ?? "",
    stayCategory: f["stay category"] ?? "",
    amenityMust: f["must-have amenities"] ?? "",
    amenityNice: f["nice-to-have amenities"] ?? "",
    depositPreference: f["deposit preference"] ?? "",
    homePreferences: [
      ["Meals", f["meals"]],
      ["Kitchen", f["kitchen"]],
      ["Laundry", f["laundry"]],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`)
      .join("; "),
    propertyLink: property?.catalogueId
      ? canonicalListingUrl(property.catalogueId)
      : cleanPropertyLink(f["property link"] ?? ""),
  };
}
export function blankEnquiry(): Enquiry {
  return {
    id: id("enquiry"),
    archived: false,
    alias: "",
    propertyId: "",
    area: "",
    room: "",
    from: "",
    to: "",
    guests: 1,
    budget: null,
    budgetBand: "",
    budgetBasis: "",
    dailyBudget: null,
    accommodation: "",
    segment: "",
    stayCategory: "",
    amenityMust: "",
    amenityNice: "",
    depositPreference: "",
    homePreferences: "",
    purpose: "",
    channel: "WhatsApp manual",
    owner: "Operator A",
    stage: "New",
    consent: "Unknown",
    created: today(),
    reason: "",
    propertyLink: "",
  };
}
export type Collection = "properties" | "units" | "enquiries" | "tasks" | "owners" | "cohorts";
export type Action =
  | FinanceAction
  | { type: "property"; value: Property }
  | { type: "unit"; value: Unit }
  | {
      type: "cells";
      unitId: string;
      from: string;
      to: string;
      state: Cell["state"];
      quantity: number;
      reason: string;
    }
  | { type: "enquiry"; value: Enquiry }
  | { type: "rate"; value: Rate }
  | { type: "quote"; value: Quote }
  | { type: "approveQuote"; id: string }
  | { type: "confirm"; quoteId: string }
  | { type: "booking"; id: string; status: Booking["status"]; to?: string; reason: string }
  | { type: "task"; value: Task }
  | { type: "owner"; value: Owner }
  | { type: "cohort"; value: Cohort }
  | { type: "settings"; value: Settings }
  | { type: "archive"; collection: Collection; id: string }
  | { type: "training" };
function upsert<T extends { id: string }>(values: T[], value: T) {
  return values.some((x) => x.id === value.id)
    ? values.map((x) => (x.id === value.id ? value : x))
    : [...values, value];
}
function fail(message: string): never {
  throw new Error(message);
}
export function applyAction(previous: Workspace, action: Action): Workspace {
  const w = structuredClone(previous);
  let entity = "workspace";
  if (
    "value" in action &&
    action.type !== "settings" &&
    ["enquiry", "owner", "cohort", "task"].includes(action.type)
  ) {
    const text = Object.entries(action.value)
      .filter(
        ([key, value]) =>
          ["alias", "area", "purpose", "reason", "contact", "name", "employer", "title"].includes(
            key,
          ) && typeof value === "string",
      )
      .map(([, value]) => String(value))
      .join("\n");
    if (
      /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(text) ||
      /\+?\d[\d ()-]{8,}\d/.test(text.replace(/\d{4}-\d{2}-\d{2}/g, ""))
    )
      fail(
        "Use synthetic aliases only. Phone numbers and email addresses are not allowed in training records.",
      );
  }
  if (isFinanceAction(action)) {
    entity = applyFinance(w, action);
    w.audit.push({
      id: id("audit"),
      at: new Date().toISOString(),
      actor: "Local operator (not authenticated)",
      action: action.type,
      entity,
    });
    return workspaceSchema.parse(w);
  }
  switch (action.type) {
    case "property": {
      const p = action.value;
      const err = propertyError(p);
      if (err) fail(err);
      if (
        p.state === "Published" &&
        (completeness(p).percent < 100 ||
          [
            "name",
            "zone",
            "locality",
            "landmark",
            "rooms",
            "amenities",
            "rules",
            "policy",
            "pgTier",
            "pgMin",
            "pgMax",
            "depositTerms",
            "cancellation",
            "photos",
          ].some(
            (field) =>
              !p.provenance[field]?.source.trim() || !validDate(p.provenance[field]?.checked ?? ""),
          ))
      )
        fail("Complete property fields and provenance before local publication.");
      w.properties = upsert(w.properties, p);
      entity = p.id;
      break;
    }
    case "unit": {
      const u = action.value;
      const p = w.properties.find((p) => p.id === u.propertyId && !p.archived);
      if (
        !p ||
        !p.rooms.includes(u.roomType) ||
        !u.name.trim() ||
        !Number.isInteger(u.capacity) ||
        u.capacity < 1 ||
        u.capacity > 50
      )
        fail("Select an active property, matching room type and capacity 1–50.");
      if (
        w.bookings.some((b) => b.unitId === u.id && b.status !== "Cancelled") &&
        w.units.some(
          (old) =>
            old.id === u.id &&
            (old.propertyId !== u.propertyId ||
              old.roomType !== u.roomType ||
              old.capacity !== u.capacity),
        )
      )
        fail("Room identity and capacity cannot change after reservations.");
      w.units = upsert(w.units, u);
      entity = u.id;
      break;
    }
    case "cells": {
      const u = w.units.find((u) => u.id === action.unitId && !u.archived);
      if (
        !u ||
        !validDate(action.from) ||
        !validDate(action.to) ||
        !days(action.from, action.to).length
      )
        fail("Select a room and a valid date range of up to 366 nights.");
      if (!Number.isInteger(action.quantity) || action.quantity < 0 || action.quantity > u.capacity)
        fail("Quantity must fit room capacity.");
      if (action.state === "Blocked" && !action.reason.trim())
        fail("A blackout reason is required.");
      for (const date of days(action.from, action.to)) {
        const used = reserved(w, u.id, date);
        if (used && (action.state !== "Confirmed" || action.quantity < used))
          fail(`Cannot override reserved inventory on ${date}.`);
        const c: Cell = {
          id: `${u.id}:${date}`,
          unitId: u.id,
          date,
          state: action.state,
          quantity: action.state === "Confirmed" ? action.quantity : 0,
          reason: action.reason,
        };
        w.cells = upsert(w.cells, c);
      }
      entity = u.id;
      break;
    }
    case "enquiry": {
      const e = action.value;
      const old = w.enquiries.find((x) => x.id === e.id);
      if (duplicateEnquiry(w, e)) fail("Duplicate enquiry: matching alias, property and dates.");
      const error = enquiryError(w, e);
      if (error) fail(error);
      if (["Confirmed", "Checked-in", "Checked-out"].includes(e.stage) && old?.stage !== e.stage)
        fail("Use the booking actions for confirmed and arrival stages.");
      if (old && old.stage !== e.stage) {
        if (e.stage === "Lost" && !e.reason.trim()) fail("Add a lost reason.");
        if (e.stage !== "Lost" && stages.indexOf(e.stage) !== stages.indexOf(old.stage) + 1)
          fail("Move to the next pipeline stage.");
        if (e.stage === "Quote" && !w.quotes.some((q) => q.enquiryId === e.id && !q.archived))
          fail("Create a quote before this stage.");
      }
      if (
        old &&
        w.bookings.some((b) => b.enquiryId === e.id && b.status !== "Cancelled") &&
        JSON.stringify({ ...old, owner: e.owner, reason: e.reason }) !== JSON.stringify(e)
      )
        fail("A booked enquiry cannot be rewritten; update its booking.");
      const p = w.properties.find((p) => p.id === e.propertyId);
      w.enquiries = upsert(w.enquiries, {
        ...e,
        propertyLink: p?.catalogueId
          ? canonicalListingUrl(p.catalogueId)
          : cleanPropertyLink(e.propertyLink),
      });
      entity = e.id;
      break;
    }
    case "rate": {
      const r = action.value;
      if (w.quotes.some((q) => q.rateId === r.id))
        fail("Rates used in quote history are immutable. Add a new rate record.");
      if (
        !w.units.some((u) => u.id === r.unitId && !u.archived) ||
        !validDate(r.from) ||
        !validDate(r.to) ||
        r.to <= r.from ||
        !Number.isFinite(r.nightly) ||
        r.nightly < 0 ||
        !r.source.trim()
      )
        fail("Rate needs a room, date range, non-negative amount and source.");
      w.rates = upsert(w.rates, r);
      entity = r.id;
      break;
    }
    case "quote": {
      const q = action.value;
      const error = quoteError(w, q);
      if (error) fail(error);
      if (w.quotes.some((x) => x.id === q.id)) fail("Save changes as a new quote version.");
      const version =
        1 +
        Math.max(0, ...w.quotes.filter((x) => x.enquiryId === q.enquiryId).map((x) => x.version));
      w.quotes.push({ ...q, version, approved: false });
      w.enquiries = w.enquiries.map((e) => (e.id === q.enquiryId ? { ...e, stage: "Quote" } : e));
      entity = q.id;
      break;
    }
    case "approveQuote": {
      const q = w.quotes.find((q) => q.id === action.id && !q.archived);
      if (!q) fail("Quote not found.");
      const error = quoteError(w, q);
      if (error) fail(error);
      q.approved = true;
      if (q.finance) q.finance.status = "Approved";
      entity = q.id;
      break;
    }
    case "confirm": {
      const q = w.quotes.find((q) => q.id === action.quoteId && !q.archived);
      if (!q || !q.approved) fail("Explicitly approve a quote first.");
      const error = quoteError(w, q);
      if (error) fail(error);
      if (w.bookings.some((b) => b.enquiryId === q.enquiryId && b.status !== "Cancelled"))
        fail("This enquiry already has a reservation.");
      const b: Booking = {
        id: id("booking"),
        archived: false,
        enquiryId: q.enquiryId,
        quoteId: q.id,
        unitId: q.unitId,
        from: q.from,
        to: q.to,
        quantity: q.quantity,
        status: "Confirmed",
        reason: "Explicit local staff action",
        created: today(),
      };
      w.bookings.push(b);
      w.enquiries = w.enquiries.map((e) =>
        e.id === q.enquiryId ? { ...e, stage: "Confirmed" } : e,
      );
      entity = b.id;
      break;
    }
    case "booking": {
      const b = w.bookings.find((b) => b.id === action.id && !b.archived);
      if (!b) fail("Booking not found.");
      if (action.to && action.to !== b.to) {
        if (b.status !== "Confirmed" && b.status !== "Checked-in")
          fail("Only active bookings can be extended.");
        if (action.to <= b.to) fail("Extension must move checkout later.");
        if (!action.reason.trim()) fail("Record agreed extension terms and reason.");
        const error = availabilityError(w, b.unitId, b.from, action.to, b.quantity, b.id);
        if (error) fail(error);
        b.to = action.to;
      } else if (action.status === "Checked-in") {
        if (b.status !== "Confirmed") fail("Only confirmed reservations can check in.");
        if (today() < b.from || today() >= b.to)
          fail("Check-in is only allowed within reservation dates.");
        b.status = "Checked-in";
      } else if (action.status === "Checked-out") {
        if (b.status !== "Checked-in") fail("Check in before checkout.");
        b.status = "Checked-out";
      } else if (action.status === "Cancelled") {
        if (b.status === "Checked-out" || b.status === "Cancelled")
          fail("This reservation cannot be cancelled.");
        if (!action.reason.trim()) fail("Cancellation reason is required.");
        b.status = "Cancelled";
      } else fail("No valid booking change.");
      b.reason = action.reason;
      w.enquiries = w.enquiries.map((e) =>
        e.id === b.enquiryId
          ? { ...e, to: b.to, stage: b.status === "Cancelled" ? "Lost" : b.status }
          : e,
      );
      entity = b.id;
      break;
    }
    case "task": {
      if (
        !action.value.title.trim() ||
        !validDate(action.value.due) ||
        !w.settings.team.includes(action.value.owner) ||
        (action.value.enquiryId && !w.enquiries.some((e) => e.id === action.value.enquiryId))
      )
        fail("Task title, owner and due date required.");
      w.tasks = upsert(w.tasks, action.value);
      entity = action.value.id;
      break;
    }
    case "owner": {
      const o = action.value;
      if (!o.alias.trim() || !w.properties.some((p) => p.id === o.propertyId && !p.archived))
        fail("Synthetic owner alias and active property required.");
      if (o.status === "Ready" && (!o.agreement || !o.identity || !o.photos || !o.terms))
        fail("Complete all agreement checks first.");
      w.owners = upsert(w.owners, o);
      entity = o.id;
      break;
    }
    case "cohort": {
      const c = action.value;
      const error = durationError(c.from, c.to);
      if (error) fail(error);
      if (
        !c.name.trim() ||
        !c.employer.trim() ||
        !Number.isInteger(c.members) ||
        c.members < 1 ||
        c.allowance < 0 ||
        !Number.isFinite(c.allowance)
      )
        fail("Use a synthetic cohort, employer alias, member count and valid allowance.");
      if (c.propertyId && !w.properties.some((p) => p.id === c.propertyId && !p.archived))
        fail("Selected cohort property does not exist.");
      if (c.quoteId && !w.quotes.some((q) => q.id === c.quoteId && !q.archived))
        fail("Linked quote does not exist.");
      if (
        c.approval === "Approved" &&
        (!c.quoteId || !w.quotes.some((q) => q.id === c.quoteId && q.approved))
      )
        fail("Local approval requires an approved quote.");
      w.cohorts = upsert(w.cohorts, c);
      entity = c.id;
      break;
    }
    case "settings": {
      const s = action.value;
      if (
        !s.zones.length ||
        !s.team.length ||
        !/^\d{2}:\d{2}$/.test(s.open) ||
        !/^\d{2}:\d{2}$/.test(s.close) ||
        s.close <= s.open ||
        !/^[1-9]\d{7,14}$/.test(s.routing)
      )
        fail("Set zones, synthetic operators, business hours and valid routing number.");
      w.settings = s;
      break;
    }
    case "archive": {
      const list = w[action.collection];
      const target = list.find((x) => x.id === action.id);
      if (!target) fail("Record not found.");
      if (
        action.collection === "properties" &&
        w.bookings.some(
          (b) =>
            w.units.some((u) => u.propertyId === target.id && u.id === b.unitId) &&
            !["Cancelled", "Checked-out"].includes(b.status),
        )
      )
        fail("Resolve active reservations before archiving a property.");
      if (
        action.collection === "units" &&
        w.bookings.some(
          (b) => b.unitId === target.id && !["Cancelled", "Checked-out"].includes(b.status),
        )
      )
        fail("Resolve reservations before archiving a room.");
      if (
        action.collection === "enquiries" &&
        w.bookings.some(
          (b) => b.enquiryId === target.id && !["Cancelled", "Checked-out"].includes(b.status),
        )
      )
        fail("Resolve reservations before archiving an enquiry.");
      target.archived = true;
      entity = target.id;
      break;
    }
    case "training": {
      if (w.properties.length || w.enquiries.length)
        fail("Reset before loading the isolated training records.");
      const p = blankProperty();
      Object.assign(p, {
        name: "Training House A",
        locality: "Training locality East",
        zone: "East",
        amenities: "Training WiFi checklist",
        rules: "Training quiet-hours agreement",
        policy: "Training check-in 10:00 / out 10:00",
        pgTier: "Unknown",
        depositTerms: "Training refundable deposit terms",
        cancellation: "Training cancellation terms",
        landmark: "Training landmark — no real location",
      });
      for (const field of [
        "name",
        "locality",
        "zone",
        "rooms",
        "amenities",
        "rules",
        "policy",
        "pgTier",
        "pgMin",
        "pgMax",
        "depositTerms",
        "cancellation",
        "landmark",
        "photos",
      ])
        p.provenance[field] = {
          source: "Local synthetic fixture",
          checked: today(),
          note: "Not real operational data",
        };
      w.properties.push(p);
      const u: Unit = {
        id: id("unit"),
        propertyId: p.id,
        name: "Training room 01",
        roomType: "Private",
        kind: "Room",
        capacity: 1,
        archived: false,
      };
      w.units.push(u);
      const start = today();
      for (const date of days(start, addNights(start, 60)))
        w.cells.push({
          id: `${u.id}:${date}`,
          unitId: u.id,
          date,
          state: "Confirmed",
          quantity: 1,
          reason: "Synthetic training coverage",
        });
      w.rates.push({
        id: id("rate"),
        unitId: u.id,
        from: start,
        to: addNights(start, 60),
        nightly: 1000,
        approved: true,
        source: "Synthetic training rate — not TOLIV pricing",
      });
      w.enquiries.push({
        ...blankEnquiry(),
        alias: "Training guest A",
        propertyId: p.id,
        area: p.locality,
        room: "Private",
        from: start,
        to: addNights(start, 5),
        consent: "Recorded",
        purpose: "Training exercise",
      });
      w.finance.pricing = w.rates.map((r) => ({
        ...blankPricing(r.unitId),
        id: r.id,
        from: r.from,
        to: r.to,
        nightly: money(r.nightly.toFixed(2)),
        approved: r.approved,
        source: r.source,
        validUntil: r.to,
      }));
      break;
    }
  }
  w.audit.push({
    id: id("audit"),
    at: new Date().toISOString(),
    actor: "Local operator (not authenticated)",
    action: action.type,
    entity,
  });
  return workspaceSchema.parse(w);
}
export interface Filters {
  from: string;
  to: string;
  zone: string;
  property: string;
  channel: string;
  query: string;
}
export const emptyFilters: Filters = {
  from: "",
  to: "",
  zone: "",
  property: "",
  channel: "",
  query: "",
};
export function matchingEnquiries(w: Workspace, f: Filters) {
  return w.enquiries.filter(
    (e) =>
      !e.archived &&
      (!f.from || e.created >= f.from) &&
      (!f.to || e.created <= f.to) &&
      (!f.property || e.propertyId === f.property) &&
      (!f.channel || e.channel === f.channel) &&
      (!f.zone || w.properties.some((p) => p.id === e.propertyId && p.zone === f.zone)) &&
      (!f.query ||
        JSON.stringify([e.alias, e.area, e.owner, e.purpose])
          .toLowerCase()
          .includes(f.query.toLowerCase())),
  );
}
export function metrics(w: Workspace, f: Filters) {
  const es = matchingEnquiries(w, f);
  const ps = w.properties.filter(
    (p) => !p.archived && (!f.zone || p.zone === f.zone) && (!f.property || p.id === f.property),
  );
  const ids = new Set(es.map((e) => e.id));
  const bookings = w.bookings.filter((b) => ids.has(b.enquiryId) && !b.archived);
  const active = bookings.filter((b) => b.status !== "Cancelled");
  const stageCounts = stages.map((stage) => ({
    stage,
    count: es.filter((e) => e.stage === stage).length,
    denominator: es.length,
  }));
  const channels = Array.from(new Set(es.map((e) => e.channel))).map((channel) => ({
    channel,
    count: es.filter((e) => e.channel === channel).length,
    confirmed: es.filter(
      (e) => e.channel === channel && ["Confirmed", "Checked-in", "Checked-out"].includes(e.stage),
    ).length,
  }));
  const scopeUnits = w.units.filter((u) => !u.archived && ps.some((p) => p.id === u.propertyId));
  const date = today();
  const cells = scopeUnits.map((u) => w.cells.find((c) => c.unitId === u.id && c.date === date));
  return {
    total: es.length,
    confirmed: active.length,
    conversion: es.length ? Math.round((active.length / es.length) * 100) : null,
    stageCounts,
    channels,
    properties: ps.length,
    complete: ps.filter((p) => completeness(p).percent === 100).length,
    known: cells.filter((c) => c && c.state !== "Unknown").length,
    units: scopeUnits.length,
    arrivals: active.filter((b) => b.from === date),
    departures: active.filter((b) => b.to === date),
    overdue: w.tasks.filter(
      (t) =>
        !t.archived &&
        t.status === "Open" &&
        t.due < date &&
        (!t.enquiryId || ids.has(t.enquiryId)),
    ),
    exceptions: es.filter((e) => e.consent !== "Recorded" || !e.propertyId || !e.from),
  };
}
function csvCell(value: unknown) {
  const s = String(value ?? "");
  return '"' + (/^[=+@\-\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"';
}
export function reportCsv(w: Workspace, f: Filters) {
  const rows = matchingEnquiries(w, f);
  return [
    [
      "ID",
      "Synthetic alias",
      "Property",
      "Zone",
      "Channel",
      "Created",
      "Stage",
      "Check-in",
      "Check-out",
      "Guests",
      "Budget INR",
    ],
    ...rows.map((e) => [
      e.id,
      e.alias,
      w.properties.find((p) => p.id === e.propertyId)?.name ?? "Unknown",
      w.properties.find((p) => p.id === e.propertyId)?.zone ?? "Unknown",
      e.channel,
      e.created,
      e.stage,
      e.from,
      e.to,
      e.guests,
      e.budget,
    ]),
  ]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}
export function dateWindow(from: string, count = 14) {
  return Array.from({ length: count }, (_, i) => format(addDays(parseISO(from), i), "yyyy-MM-dd"));
}
