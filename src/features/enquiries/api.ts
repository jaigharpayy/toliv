import { apiJson } from "@/features/admin/auth-api";
import type { RoomOption } from "@/features/admin/properties-api";

export const ENQUIRY_STAGES = [
  "NEW",
  "QUALIFIED",
  "QUOTE",
  "FOLLOW_UP",
  "CONFIRMED",
  "CHECKED_IN",
  "CHECKED_OUT",
  "LOST",
] as const;
export type EnquiryStage = (typeof ENQUIRY_STAGES)[number];

/** Stages a Phase 2 enquiry can move to from each stage (mirrors the backend rules). */
export const ENQUIRY_TRANSITIONS: Record<EnquiryStage, readonly EnquiryStage[]> = {
  NEW: ["QUALIFIED", "FOLLOW_UP", "LOST"],
  QUALIFIED: ["FOLLOW_UP", "LOST"],
  FOLLOW_UP: ["QUALIFIED", "LOST"],
  LOST: ["NEW"],
  QUOTE: [],
  CONFIRMED: [],
  CHECKED_IN: [],
  CHECKED_OUT: [],
};

export const STAGE_LABELS: Record<EnquiryStage, string> = {
  NEW: "New",
  QUALIFIED: "Qualified",
  QUOTE: "Quote",
  FOLLOW_UP: "Follow-up",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked in",
  CHECKED_OUT: "Checked out",
  LOST: "Closed",
};

export type GenderPreference = "COED" | "WOMEN_ONLY" | "MEN_ONLY";
export type GuestSegment = "STUDENT" | "WORKING_PROFESSIONAL" | "FAMILY" | "OTHER";
export type BudgetBasis = "PER_UNIT" | "GROUP" | "FLEXIBLE";

export interface PublicEnquiryPayload {
  submissionKey: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string | null;
  propertyId?: string | null;
  preferredArea?: string | null;
  roomOption?: RoomOption | null;
  checkIn?: string | null;
  checkOut?: string | null;
  guests: number;
  dailyBudget?: number | null;
  budgetTotal?: number | null;
  budgetBasis?: BudgetBasis | null;
  genderPreference?: GenderPreference | null;
  segment?: GuestSegment | null;
  purpose?: string | null;
  notes?: string | null;
  channel: "STAY_REQUEST" | "WEBSITE";
  consent: true;
}

/** What a customer can see about their own request. */
export interface CustomerEnquiry {
  id: string;
  /** Server-generated unique reference (TLV-XXXXXXXX); null only for un-backfilled legacy rows. */
  reference: string | null;
  preferredArea: string | null;
  roomOption: RoomOption | null;
  checkIn: string | null;
  checkOut: string | null;
  guests: number;
  stage: EnquiryStage;
  purpose: string | null;
  channel: string;
  createdAt: string;
  updatedAt: string;
  property: { id: string; slug: string; name: string; locality: string } | null;
}

export const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{6,18}[0-9]$/;

export function contactErrors(contact: { name: string; phone: string; consent: boolean }) {
  const errors: Record<string, string> = {};
  const name = contact.name.trim();
  if (name.length < 2 || name.length > 100) errors["name"] = "Enter your name (2–100 characters).";
  if (!PHONE_PATTERN.test(contact.phone.trim())) errors["phone"] = "Enter a valid phone number.";
  if (!contact.consent)
    errors["consent"] = "Please agree so TOLIV can contact you about this request.";
  return errors;
}

export function newSubmissionKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}-key`;
}

export function submitEnquiry(payload: PublicEnquiryPayload) {
  return apiJson<{ enquiry: CustomerEnquiry; duplicate: boolean }>("/api/enquiries", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchMyEnquiries() {
  return apiJson<{ enquiries: CustomerEnquiry[] }>("/api/enquiries/mine");
}

/** The reference shown to customers and staff; legacy rows fall back to the record id. */
export function enquiryReference(enquiry: { id: string; reference?: string | null }) {
  return enquiry.reference ?? enquiry.id.slice(-6).toUpperCase();
}
