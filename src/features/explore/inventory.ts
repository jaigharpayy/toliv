import { addDays, differenceInCalendarDays, format, isValid, parseISO, startOfDay } from "date-fns";
import { catalogueProperties } from "./catalogue";
import { budgetError, dailyBudgetText, readBudget } from "./budget";

export const stayConfig = {
  minimumNights: 5,
  maximumNights: 28,
  presets: [5, 7, 14, 21, 28],
} as const;
// Relocation defaults to fourteen nights; the general five-night minimum still applies.
export const relocationProgrammeNights = 14;
// Decorative hero asset (self-hosted); property cards only ever use their own record's photos.
export const photos: string[] = [];
export const retrievedAt = "2026-12-04";
export const officialContactNumber = "+918307396042";
export const officialContactUrl = "https://wa.me/918307396042?text=";
export const listingOrigin = "https://toliv.in";
export function canonicalListingUrl(id: string) {
  return `${listingOrigin}/explore/stay/${encodeURIComponent(id)}`;
}
export function cleanPropertyLink(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return "";
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}
export const officialContactSource = { url: "", retrievedAt };
export const monthlyPgBands = [
  { name: "BASIC", min: 7000, max: 11000 },
  { name: "CLASSICS", min: 12000, max: 17000 },
  { name: "PRIVE", min: 17000, max: 26000 },
  { name: "LUXE MAX", min: 25000, max: 45000 },
] as const;
export const propertyTypes = ["All stays", "Private", "Shared"] as const;
export const amenityOptions = [
  "WiFi",
  "Workspace",
  "Kitchen",
  "Laundry",
  "Housekeeping",
  "Food",
  "AC",
  "Power backup",
] as const;
// Locality guidance is presentation-only fallback content; property/search facts
// and selectable catalogue locations come from the backend catalogue.
export const localityGuide = [
  { name: "Koramangala", landmarks: ["Forum Mall", "Christ University", "Jyoti Nivas"] },
  { name: "Bellandur", landmarks: ["RMZ Ecoworld", "Embassy Tech", "ORR"] },
  { name: "Mahadevapura", landmarks: ["RMZ Ecoworld", "Sarjapur"] },
  { name: "Manyata", landmarks: ["IBM Manyata", "Elements Mall", "Hebbal"] },
  { name: "Whitefield", landmarks: ["ITPL", "EPIP Zone", "Phoenix"] },
  { name: "Vasanth Nagar", landmarks: ["MG Road", "Brigade Road", "UB City"] },
  { name: "Nagawara", landmarks: ["Manyata Tech Park", "IBM Manyata"] },
  { name: "Marathahalli", landmarks: ["RMZ Ecoworld", "Embassy TechVillage"] },
  { name: "Brookfield", landmarks: ["ITPL", "EPIP Zone", "Hope Farm"] },
  { name: "YPR", landmarks: ["Yeshwanthpur", "Peenya", "Rajajinagar"] },
  { name: "Electronic City", landmarks: ["Infosys", "Wipro", "TCS", "Biocon"] },
].map((item) => ({ ...item, sourceUrl: "", retrievedAt }));
export const localities = localityGuide.map((item) => item.name);
export const destinations = [
  ...localities.map((name) => ({ name, locality: name, kind: "Locality" })),
  ...localityGuide.flatMap((item) =>
    item.landmarks.map((name) => ({
      name,
      locality: item.name,
      kind: name === "Christ University" || name === "Jyoti Nivas" ? "University" : "Office hub",
    })),
  ),
  { name: "Manyata Tech Park", locality: "Manyata", kind: "Office hub" },
].filter((item, index, all) => all.findIndex((other) => other.name === item.name) === index);
export interface Stay {
  id: string;
  propertyId?: string;
  name: string;
  locality: string;
  zone?: string;
  kind: "property" | "locality";
  sourceUrl: string;
  retrievedAt: string;
  publishedStayMonths: readonly [number, number] | null;
  monthlyBand: readonly [number, number] | null;
  roomOptions: readonly string[];
  monthlyTier?: string;
  publishedFacts?: readonly string[];
  images: readonly { url: string; sourceUrl: string; matchedHeading: string; verifiedAt: string }[];
  address?: string | null;
  landmark?: string | null;
  description?: string | null;
  amenities?: readonly string[];
  genderPolicy?: string;
  houseRules?: readonly string[];
  checkInOutPolicy?: readonly string[];
  depositTerms?: readonly string[];
  cancellationTerms?: readonly string[];
  roomPrices?: readonly {
    name: string;
    roomOption: string;
    kind: string;
    capacity: number;
    monthlyRentPaise: number;
    dailyRatePaise: number;
  }[];
}
// Locality discovery rows carry no photographs of their own: a specific property,
// room and matching photographs still have to be confirmed with TOLIV directly.
const localityRows: Stay[] = localityGuide.map((item) => ({
  id: `locality-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  name: `${item.name} locality`,
  locality: item.name,
  kind: "locality" as const,
  sourceUrl: item.sourceUrl,
  retrievedAt: item.retrievedAt,
  publishedStayMonths: [1, 12] as const,
  monthlyBand: null,
  roomOptions: [],
  images: [],
}));
export const localityStays: readonly Stay[] = localityRows;
/** Published properties from the backend plus locality guidance rows. */
export function allStays(properties: readonly Stay[] = catalogueProperties()): Stay[] {
  return [...properties, ...localityRows];
}
export interface SearchValues {
  q: string;
  from: string;
  to: string;
  guests: number;
  type: string;
  amenities: string;
  gender: string;
  max: number;
  sort: string;
  collection: string;
  purpose: string;
  programme: string;
  room: string;
  budget: string;
  /** Structured daily budget preference; `budget` stays the legacy numeric total. */
  band: string;
  basis: string;
  daily: string;
  accommodation: string;
  segment: string;
}
export const searchDefaults: SearchValues = {
  q: "",
  from: "",
  to: "",
  guests: 1,
  type: "All stays",
  amenities: "",
  gender: "Any",
  max: 200000,
  sort: "match",
  collection: "",
  purpose: "",
  programme: "",
  room: "",
  budget: "",
  band: "",
  basis: "",
  daily: "",
  accommodation: "",
  segment: "",
};
export function minimumNightsFor(search: Pick<SearchValues, "programme">) {
  return stayConfig.minimumNights;
}
export function clampNights(count: number) {
  return Math.min(stayConfig.maximumNights, Math.max(stayConfig.minimumNights, Math.round(count)));
}
export function addNights(from: string, count: number) {
  const start = parseISO(from);
  return isValid(start) && Number.isInteger(count) ? iso(addDays(start, count)) : "";
}
export function validateSearch(raw: Record<string, unknown>): SearchValues {
  const s = (k: string, d = "") => (typeof raw[k] === "string" ? (raw[k] as string) : d);
  const n = (k: string, d: number) => (Number.isFinite(Number(raw[k])) ? Number(raw[k]) : d);
  return {
    q: s("q"),
    from: s("from"),
    to: s("to"),
    guests: Math.min(6, Math.max(1, Math.floor(n("guests", 1)))),
    type: s("type", "All stays"),
    amenities: s("amenities"),
    gender: s("gender", "Any"),
    max: n("max", 200000),
    sort: s("sort", "match"),
    collection: s("collection"),
    purpose: s("purpose"),
    programme: s("programme"),
    room: s("room"),
    budget: s("budget"),
    ...(({ band, basis, custom }) => ({ band, basis, daily: custom }))(readBudget(raw)),
    accommodation: s("accommodation").slice(0, 40),
    segment: s("segment").slice(0, 30),
  };
}
export const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const iso = (d: Date) => format(d, "yyyy-MM-dd");
export function nights(from: string, to: string) {
  const a = parseISO(from),
    b = parseISO(to);
  return isValid(a) && isValid(b) ? differenceInCalendarDays(b, a) : 0;
}
export function dateError(
  from: string,
  to: string,
  minimum: number = stayConfig.minimumNights,
  today = iso(new Date()),
) {
  if (!from && !to) return "Choose a check-in date.";
  if (!from || !to) return "Choose both check-in and check-out dates.";
  const a = parseISO(from),
    b = parseISO(to);
  if (!isValid(a) || !isValid(b) || iso(a) !== from || iso(b) !== to) return "Enter valid dates.";
  if (a < startOfDay(parseISO(today))) return "Check-in cannot be in the past.";
  if (b <= a) return "Check-out must be after check-in.";
  const count = nights(from, to);
  if (count < minimum)
    return `Extended stays start at ${minimum} nights. Add ${minimum - count} more nights.`;
  if (count > stayConfig.maximumNights)
    return `Extended stays run to ${stayConfig.maximumNights} nights. ${count} nights is too long.`;
  return "";
}
// No public source confirms date-level availability or an exact TOLIV quote.
export function availabilityFor(_stay: Stay) {
  return "on-request" as const;
}
export function quoteFor(_stay: Stay, _count: number) {
  return { total: null, deposit: null, status: "on-request" as const };
}
export function filterStays(
  search: SearchValues,
  properties: readonly Stay[] = catalogueProperties(),
) {
  if ((search.from || search.to) && dateError(search.from, search.to, minimumNightsFor(search)))
    return [];
  const query = (search.q ?? "").trim().toLowerCase();
  // Guest count, amenities and gender are request preferences, not unverified property facts.
  // Locality discovery rows guide a search but are not bookable stays, so results stay property-only.
  const result = properties.filter(
    (stay) =>
      stay.kind === "property" &&
      (!query || `${stay.locality} ${stay.name}`.toLowerCase().includes(query)) &&
      (search.type === "All stays" ||
        !propertyTypes.includes(search.type as (typeof propertyTypes)[number]) ||
        stay.roomOptions.includes(search.type)),
  );
  return search.sort === "name" ? result.sort((a, b) => a.name.localeCompare(b.name)) : result;
}
export interface DemoTrip {
  room?: string;
  budget?: string;
  band?: string;
  basis?: string;
  daily?: string;
  accommodation?: string;
  segment?: string;
  purpose?: string;
  id: string;
  stayId: string;
  from: string;
  to: string;
  guests: number;
  mode: "Stay request" | "Virtual tour" | "In-person tour";
  status: "Request not sent";
  extensionTo?: string;
  funding?: string;
  allowance?: number;
}
export function createDraft(
  stayId: string,
  search: SearchValues,
  mode: DemoTrip["mode"] = "Stay request",
  funding?: string,
  allowance?: number,
): DemoTrip {
  return {
    id: `PLAN-${Date.now().toString(36).toUpperCase()}`,
    stayId,
    from: search.from,
    to: search.to,
    guests: search.guests,
    room: search.room,
    budget: search.budget,
    purpose: search.purpose,
    mode,
    status: "Request not sent",
    ...(search.band ? { band: search.band, basis: search.basis, daily: search.daily } : {}),
    ...(search.accommodation ? { accommodation: search.accommodation } : {}),
    ...(search.segment ? { segment: search.segment } : {}),
    ...(funding ? { funding } : {}),
    ...(allowance !== undefined ? { allowance } : {}),
  };
}
export interface WhatsAppFields {
  ownerEnquiry?: boolean;
  capacity?: number;
  ownerName?: string;
  ownerPhone?: string;
  nightlyRate?: string | number;
  property?: string;
  area?: string;
  room?: string;
  from?: string;
  to?: string;
  nights?: number;
  guests?: number;
  budget?: string | number;
  dailyBudget?: string;
  segment?: string;
  accommodation?: string;
  category?: string;
  amenities?: string;
  journey?: string;
  request?: string;
  propertyLink?: string;
}
export function buildWhatsAppUrl(fields: WhatsAppFields = {}) {
  if (fields.ownerEnquiry) {
    const lines = ["Hi TOLIV!", "", "PROPERTY OWNER ENQUIRY"];
    const addOwner = (label: string, value: string | number | undefined) => { const text = String(value ?? "").trim(); if (text) lines.push(`${label}: ${text}`); };
    addOwner("Space type", fields.room);
    addOwner("Locality", fields.area);
    addOwner("Capacity", fields.capacity);
    if (fields.nightlyRate !== undefined && String(fields.nightlyRate).trim()) addOwner("Nightly rate", `₹${fields.nightlyRate}`);
    addOwner("Owner name", fields.ownerName);
    addOwner("Owner phone", fields.ownerPhone);
    addOwner("Remarks", fields.request);
    lines.push("Please contact me to discuss this property.");
    return `${officialContactUrl}${encodeURIComponent(lines.join("\n"))}`;
  }
  const lines = ["Hi TOLIV! I’m interested in a TOLIV stay.", "", "STAY REQUEST"];
  const add = (label: string, value: string | number | undefined) => {
    const text = String(value ?? "").trim();
    if (text) lines.push(`${label}: ${text}`);
  };
  add("Property", fields.property);
  add("Area", fields.area);
  add("Room type", fields.room);
  add("Check-in", fields.from);
  add("Check-out", fields.to);
  if (fields.nights !== undefined && Number.isInteger(fields.nights) && fields.nights > 0)
    add("Duration", `${fields.nights} nights${fields.nights === 28 ? " (1 month)" : ""}`);
  if (fields.guests !== undefined && Number.isInteger(fields.guests) && fields.guests > 0)
    add("Guests", fields.guests);
  if (
    fields.budget !== undefined &&
    String(fields.budget).trim() &&
    Number.isFinite(Number(fields.budget)) &&
    Number(fields.budget) >= 0
  )
    add("Budget", `${money(Number(fields.budget))} total INR`);
  add("Daily budget", fields.dailyBudget);
  add("Segment", fields.segment);
  add("Stay category", fields.category);
  add("Room preference", fields.accommodation);
  add("Requirements", fields.amenities);
  add("Purpose", [fields.journey, fields.request].filter((value) => value?.trim()).join(" · "));
  add("Property link", fields.propertyLink ? cleanPropertyLink(fields.propertyLink) : "");
  lines.push("Please confirm availability and the complete stay price.");
  return `${officialContactUrl}${encodeURIComponent(lines.join("\n"))}`;
}
export function requestError(stay: Stay, search: SearchValues, today = iso(new Date())) {
  const dates = dateError(search.from, search.to, stayConfig.minimumNights, today);
  if (dates) return dates;
  if (!Number.isInteger(search.guests) || search.guests < 1 || search.guests > 6)
    return "Choose 1–6 guests; room capacity needs confirmation.";
  if (search.room && !stay.roomOptions.includes(search.room))
    return "Select a published room type or confirm with TOLIV.";
  if (
    search.budget.trim() &&
    (!Number.isFinite(Number(search.budget)) || Number(search.budget) < 0)
  )
    return "Enter a valid non-negative total budget in INR.";
  const budget = budgetError({
    band: search.band ?? "",
    basis: search.basis ?? "",
    custom: search.daily ?? "",
    total: "",
  });
  if (budget) return budget;
  return "";
}
export function contactLink(
  stay: Stay | undefined,
  search?: SearchValues,
  mode = "",
  funding = "",
  allowance?: number,
) {
  return buildWhatsAppUrl({
    ...stayWhatsAppFields(stay, search, mode),
    ...(funding
      ? { journey: [search?.purpose.replaceAll("-", " "), funding].filter(Boolean).join(" · ") }
      : {}),
    ...(allowance !== undefined ? { budget: allowance } : {}),
  });
}
export function stayWhatsAppFields(
  stay: Stay | undefined,
  search?: SearchValues,
  request = "",
): WhatsAppFields {
  const count = search ? nights(search.from, search.to) : 0;
  const amenities = search?.amenities
    ? search.amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .join(", ")
    : "";
  return {
    ...(stay
      ? { property: stay.name, area: stay.locality, propertyLink: canonicalListingUrl(stay.id) }
      : search?.q
        ? { area: search.q }
        : {}),
    ...(search?.room && stay?.roomOptions.includes(search.room) ? { room: search.room } : {}),
    ...(search?.from ? { from: search.from } : {}),
    ...(search?.to ? { to: search.to } : {}),
    ...(count > 0 ? { nights: count } : {}),
    ...(search ? { guests: search.guests } : {}),
    ...(search?.budget ? { budget: search.budget } : {}),
    ...(search &&
    dailyBudgetText({
      band: search.band ?? "",
      basis: search.basis ?? "",
      custom: search.daily ?? "",
      total: "",
    })
      ? {
          dailyBudget: dailyBudgetText({
            band: search.band ?? "",
            basis: search.basis ?? "",
            custom: search.daily ?? "",
            total: "",
          }),
        }
      : {}),
    ...(search?.segment ? { segment: search.segment } : {}),
    ...(search?.accommodation ? { accommodation: search.accommodation } : {}),
    ...(search?.gender && !["Any", "All guests"].includes(search.gender)
      ? { category: search.gender }
      : {}),
    ...(amenities ? { amenities } : {}),
    ...(search?.purpose ? { journey: search.purpose.replaceAll("-", " ") } : {}),
    ...(request ? { request } : {}),
  };
}
