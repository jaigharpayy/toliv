import { format, isValid, parse, parseISO } from "date-fns";
import {
  addNights,
  dateError,
  iso,
  localityGuide,
  money,
  officialContactUrl,
  stayConfig,
} from "@/features/explore/inventory";
import {
  amenityLists,
  depositError,
  depositText,
  type AmenitySelection,
} from "@/features/explore/amenities";
import {
  budgetError,
  dailyBudgetText,
  dailyRange,
  estimatedTotal,
  type BudgetPreference,
} from "@/features/explore/budget";
import type { PublicEnquiryPayload } from "@/features/enquiries/api";

export const segments = ["Student", "Working professional", "Family", "Other"] as const;
export const stayCategories = [
  "Girls / women-only",
  "Boys / men-only",
  "Co-living",
  "Open to any",
] as const;
export const accommodationTypes = [
  "Private room",
  "Shared room",
  "PG",
  "Studio",
  "1 BHK",
  "2 BHK",
  "3 BHK / entire apartment",
  "Serviced apartment",
  "Open to any",
] as const;
export const essentials = [
  "Food included",
  "Workspace",
  "Privacy",
  "Accessibility needs",
  "Family-friendly",
] as const;
export const extraPurposes = [
  ["job-search", "Job interview / job search"],
  ["work-visit", "Visiting for work"],
  ["training-conference", "Training or conference"],
  ["student-exams", "Student / exams"],
  ["family-visit-short", "Family visit"],
  ["medical-attendant", "Accompanying someone for hospital visits"],
  ["shifting", "Shifting homes"],
  ["project-internship", "Project or internship"],
  ["remote-work", "Remote work"],
  ["business-travel", "Business travel"],
] as const;

/** Area optgroups with duplicate "Near ..." landmarks removed across subsequent areas. */
export const areaGroups = (() => {
  const seen = new Set<string>();
  return localityGuide.map((l) => {
    const uniqueLandmarks = l.landmarks.filter((m) => {
      if (seen.has(m)) return false;
      seen.add(m);
      return true;
    });
    return { name: l.name, landmarks: uniqueLandmarks };
  });
})();

export const utmKeys = ["utm_source", "utm_medium", "utm_campaign"] as const;
export function safeUtm(raw: Record<string, unknown>) {
  const out: Partial<Record<(typeof utmKeys)[number], string>> = {};
  for (const key of utmKeys) {
    const v = raw[key];
    if (typeof v === "string" && /^[\w.\- ]{1,60}$/.test(v.trim()) && v.trim()) out[key] = v.trim();
  }
  return out;
}

export interface Requirement {
  area: string;
  landmark: string;
  flexibleDates: boolean;
  from: string;
  nights: number;
  guests: number;
  purpose: string;
  segment: string;
  category: string;
  accommodation: string;
  budget: BudgetPreference;
  budgetFlexible: boolean;
  essentials: string[];
  arrival: string;
  notes: string;
  units: string;
  amenities: AmenitySelection;
  lowDeposit: boolean;
  maxDeposit: string;
  meal: string;
  kitchen: string;
  laundry: string;
}

export const blankRequirement = (): Requirement => ({
  area: "",
  landmark: "",
  flexibleDates: false,
  from: "",
  nights: 14,
  guests: 1,
  purpose: "",
  segment: "",
  category: "",
  accommodation: "",
  budget: { band: "", basis: "per-unit", custom: "", total: "" },
  budgetFlexible: false,
  essentials: [],
  arrival: "",
  notes: "",
  units: "",
  amenities: {},
  lowDeposit: false,
  maxDeposit: "",
  meal: "",
  kitchen: "",
  laundry: "",
});

/** Parse a dd/mm/yyyy date string into ISO yyyy-MM-dd, or '' if incomplete/invalid. */
export function parseDisplayDate(text: string): string {
  const trimmed = text.trim();
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return "";
  const parsed = parse(trimmed, "dd/MM/yyyy", new Date());
  if (!isValid(parsed) || format(parsed, "dd/MM/yyyy") !== trimmed) return "";
  return iso(parsed);
}

/** Format ISO yyyy-MM-dd into dd/mm/yyyy for the text input. */
export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "";
  const parsed = parseISO(isoDate);
  return isValid(parsed) && iso(parsed) === isoDate ? format(parsed, "dd/MM/yyyy") : "";
}

/** Format checkout date as readable plain text, e.g. "27 Dec 2026". */
export function formatCheckoutText(fromIso: string, nights: number): string {
  if (
    !fromIso ||
    !Number.isInteger(nights) ||
    nights < stayConfig.minimumNights ||
    nights > stayConfig.maximumNights
  )
    return "";
  const checkoutIso = addNights(fromIso, nights);
  if (!checkoutIso) return "";
  const parsed = parseISO(checkoutIso);
  return isValid(parsed) ? format(parsed, "d MMM yyyy") : "";
}

export function stepErrors(
  step: 1 | 2 | 3,
  r: Requirement,
  today = iso(new Date()),
  arrivalInput?: string,
): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === 1) {
    if (!r.area) e["area"] = "Choose an area, a landmark or “Other / not sure”.";
    if (
      !Number.isInteger(r.nights) ||
      r.nights < stayConfig.minimumNights ||
      r.nights > stayConfig.maximumNights
    ) {
      e["nights"] =
        `Choose a whole number of nights from ${stayConfig.minimumNights} to ${stayConfig.maximumNights}.`;
    }
    if (!r.flexibleDates) {
      const hasInput = arrivalInput !== undefined && arrivalInput.trim() !== "";
      const parsedInput = hasInput ? parseDisplayDate(arrivalInput) : r.from;
      if (hasInput && !parsedInput) {
        e["from"] = "Enter arrival date as dd/mm/yyyy.";
      } else if (!parsedInput) {
        e["from"] = "Choose an arrival date, or select “My dates are flexible”.";
      } else {
        const effectiveNights =
          Number.isInteger(r.nights) &&
          r.nights >= stayConfig.minimumNights &&
          r.nights <= stayConfig.maximumNights
            ? r.nights
            : stayConfig.minimumNights;
        const d = dateError(
          parsedInput,
          addNights(parsedInput, effectiveNights),
          stayConfig.minimumNights,
          today,
        );
        if (d)
          e["from"] =
            d === "Check-in cannot be in the past." ? "Check-in cannot be in the past." : d;
      }
    }
  } else if (step === 2) {
    if (!Number.isInteger(r.guests) || r.guests < 1 || r.guests > 12)
      e["guests"] = "Choose 1–12 guests.";
    if (!r.purpose) e["purpose"] = "Choose what brings you to Bengaluru.";
    if (!r.category && !r.accommodation) e["stay"] = "Choose a stay type, or “Open to any”.";
  } else if (step === 3) {
    if (r.budget.band || r.budget.total.trim()) {
      const b = budgetError(r.budget);
      if (b) e["budget"] = b;
    }
    if (r.units.trim() && !/^\d+$/.test(r.units.trim()))
      e["units"] = "Enter the number of rooms/beds as a whole number.";
    const dep = depositError({ low: r.lowDeposit, max: r.maxDeposit ?? "" });
    if (dep) e["deposit"] = dep;
  }
  return e;
}

export function requirementErrors(r: Requirement, today = iso(new Date()), arrivalInput?: string) {
  return {
    ...stepErrors(1, r, today, arrivalInput),
    ...stepErrors(2, r, today, arrivalInput),
    ...stepErrors(3, r, today, arrivalInput),
  };
}

export function buildRequirementMessage(
  r: Requirement,
  purposeLabel: string,
  utm: Partial<Record<string, string>> = {},
) {
  const lines = ["Hi TOLIV! I’m interested in a TOLIV stay.", "", "TOLIV STAY REQUIREMENT"];
  const add = (label: string, value: unknown) => {
    const t = String(value ?? "").trim();
    if (t) lines.push(`${label}: ${t}`);
  };
  add("Area", r.area);
  add("Landmark / workplace / college", r.landmark);
  if (!r.flexibleDates && r.from) {
    add("Arrival", r.from);
    add("Checkout", addNights(r.from, r.nights));
  }
  add("Duration", `${r.nights} nights${r.nights === 28 ? " (1 month)" : ""}`);
  add("Guests", r.guests);
  add("Segment", r.segment);
  add("Stay category", r.category);
  add("Room preference", r.accommodation);
  const units = Number(r.units);
  const daily = dailyBudgetText({ ...r.budget, flexible: r.budgetFlexible });
  add("Daily budget", daily);
  if (r.units.trim() && units > 0) add("Rooms / beds", units);
  const est =
    r.budget.band !== "flexible"
      ? estimatedTotal(r.budget, r.nights, units > 0 ? units : undefined)
      : null;
  if (est) add("Estimated total (preference)", est.label);
  if (r.budget.total.trim()) add("Total budget", `${money(Number(r.budget.total))} total INR`);
  add("Purpose", purposeLabel);
  add("Essentials", r.essentials.join(", "));
  const am = amenityLists(r.amenities ?? {});
  add("Must-have amenities", am.must.join(", "));
  add("Nice-to-have amenities", am.nice.join(", "));
  add("Deposit preference", depositText({ low: Boolean(r.lowDeposit), max: r.maxDeposit ?? "" }));
  add("Meals", r.meal);
  add("Kitchen", r.kitchen);
  add("Laundry", r.laundry);
  add("Arrival time", r.arrival);
  add("Notes", r.notes.slice(0, 300));
  add(
    "Flexibility",
    [r.flexibleDates ? "Dates flexible" : "", r.budgetFlexible ? "Budget flexible" : ""]
      .filter(Boolean)
      .join(", "),
  );
  add("Channel", "TOLIV stay-request page");
  for (const k of utmKeys) add(k, utm[k]);
  lines.push("Please confirm availability and the complete stay price.");
  return lines.join("\n");
}

export function buildRequirementUrl(
  r: Requirement,
  purposeLabel: string,
  utm: Partial<Record<string, string>> = {},
) {
  return `${officialContactUrl}${encodeURIComponent(buildRequirementMessage(r, purposeLabel, utm))}`;
}

/** Local-only funnel markers. Nothing is sent to a server or CRM. */
export type FunnelMarker = "form_start" | "form_valid" | "whatsapp_click";
export function markFunnel(marker: FunnelMarker) {
  try {
    const key = "xplore-stay-request-markers-v1";
    const list = JSON.parse(sessionStorage.getItem(key) ?? "[]") as unknown[];
    sessionStorage.setItem(
      key,
      JSON.stringify([...list, { marker, at: new Date().toISOString() }].slice(-50)),
    );
  } catch {
    /* storage unavailable */
  }
}

const ROOM_OPTION_BY_ACCOMMODATION: Record<string, PublicEnquiryPayload["roomOption"]> = {
  "Private room": "PRIVATE",
  "Shared room": "SHARED",
  PG: "PG",
  Studio: "STUDIO",
  "1 BHK": "ONE_BHK",
  "2 BHK": "TWO_BHK",
  "3 BHK / entire apartment": "THREE_BHK",
  "Serviced apartment": "SERVICED_APARTMENT",
};
const GENDER_BY_CATEGORY: Record<string, PublicEnquiryPayload["genderPreference"]> = {
  "Girls / women-only": "WOMEN_ONLY",
  "Boys / men-only": "MEN_ONLY",
  "Co-living": "COED",
};
const SEGMENT_BY_LABEL: Record<string, PublicEnquiryPayload["segment"]> = {
  Student: "STUDENT",
  "Working professional": "WORKING_PROFESSIONAL",
  Family: "FAMILY",
  Other: "OTHER",
};

/**
 * Maps a completed requirement to the stored enquiry. Structured fields are filled only where the
 * customer's choice maps exactly; the full written request is kept in notes so nothing is lost.
 * Budget values remain customer preferences, never quotes.
 */
export function requirementEnquiryPayload(
  r: Requirement,
  contact: { name: string; phone: string },
  purposeLabel: string,
  submissionKey: string,
  message: string,
): PublicEnquiryPayload {
  const checkIn = !r.flexibleDates && r.from ? r.from : null;
  const range = dailyRange(r.budget);
  const total = Number(r.budget.total);
  const area = (r.landmark || r.area).trim();
  return {
    submissionKey,
    guestName: contact.name.trim(),
    guestPhone: contact.phone.trim(),
    preferredArea: area.length >= 2 ? area.slice(0, 80) : null,
    roomOption: ROOM_OPTION_BY_ACCOMMODATION[r.accommodation] ?? null,
    checkIn,
    checkOut: checkIn ? addNights(checkIn, r.nights) : null,
    guests: Math.min(12, Math.max(1, r.guests)),
    dailyBudget: range && range.min >= 100 ? range.min : null,
    budgetTotal: Number.isFinite(total) && total > 0 ? Math.round(total) : null,
    budgetBasis:
      r.budget.band === "flexible" || r.budgetFlexible
        ? "FLEXIBLE"
        : r.budget.basis === "group"
          ? "GROUP"
          : range
            ? "PER_UNIT"
            : null,
    genderPreference: GENDER_BY_CATEGORY[r.category] ?? null,
    segment: SEGMENT_BY_LABEL[r.segment] ?? null,
    purpose: purposeLabel ? purposeLabel.slice(0, 200) : null,
    notes: message.slice(0, 1000),
    channel: "STAY_REQUEST",
    consent: true,
  };
}
