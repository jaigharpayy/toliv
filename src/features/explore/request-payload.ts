import { ROOM_OPTIONS, ROOM_OPTION_LABELS } from "@/features/admin/properties-api";
import type { PublicEnquiryPayload } from "@/features/enquiries/api";
import { dateError, type SearchValues, type Stay } from "./inventory";

/** Builds the stored enquiry for a property (or locality) request; unknown fields are omitted. */
export function stayEnquiryPayload(
  stay: Stay | undefined,
  search: SearchValues | undefined,
  contact: { name: string; phone: string },
  submissionKey: string,
  purpose = "",
): PublicEnquiryPayload {
  const datesValid = Boolean(search?.from && search.to && !dateError(search.from, search.to));
  const room = ROOM_OPTIONS.find((option) => ROOM_OPTION_LABELS[option] === search?.room) ?? null;
  const area = stay?.locality ?? search?.q ?? "";
  return {
    submissionKey,
    guestName: contact.name.trim(),
    guestPhone: contact.phone.trim(),
    propertyId: stay?.kind === "property" ? (stay.propertyId ?? null) : null,
    preferredArea: area.trim().length >= 2 ? area.trim().slice(0, 80) : null,
    roomOption: room,
    checkIn: datesValid ? search!.from : null,
    checkOut: datesValid ? search!.to : null,
    guests: Math.min(12, Math.max(1, search?.guests ?? 1)),
    purpose: (purpose || search?.purpose || "").slice(0, 200) || null,
    notes: stay ? `Stay request for ${stay.name} (${stay.locality})`.slice(0, 1000) : null,
    channel: "WEBSITE",
    consent: true,
  };
}
