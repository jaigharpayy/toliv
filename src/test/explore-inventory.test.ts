import { describe, expect, it } from "vitest";
import {
  dateError,
  filterStays,
  allStays,
  availabilityFor,
  quoteFor,
  monthlyPgBands,
  nights,
  searchDefaults,
  stayConfig,
  validateSearch,
  createDraft,
  contactLink,
  localityGuide,
} from "@/features/explore/inventory";
import { normalizeCatalogueLocations } from "@/features/explore/catalogue";
const TODAY = "2026-12-04";
function firstStay() {
  const stay = allStays()[0];
  if (!stay) throw new Error("Catalogue is empty");
  return stay;
}
describe("request duration rules", () => {
  it("keeps the five-night minimum", () => {
    expect(stayConfig.minimumNights).toBe(5);
    expect(dateError("2027-01-05", "2027-01-09", 5, TODAY)).toBe(
      "Extended stays start at 5 nights. Add 1 more nights.",
    );
    expect(dateError("2027-01-05", "2027-01-10", 5, TODAY)).toBe("");
  });
  it("requires valid future dates in chronological order", () => {
    expect(dateError("2026-12-01", "2026-12-20", 8, TODAY)).toBe("Check-in cannot be in the past.");
    expect(dateError("2027-01-05", "", 8, TODAY)).toBe("Choose both check-in and check-out dates.");
    expect(dateError("2027-13-45", "2027-01-13", 8, TODAY)).toBe("Enter valid dates.");
    expect(dateError("2027-01-13", "2027-01-05", 8, TODAY)).toBe(
      "Check-out must be after check-in.",
    );
    expect(nights("2027-01-05", "2027-01-13")).toBe(8);
  });
});
describe("sourced catalogue truthfulness", () => {
  it("preserves the four published monthly PG bands without nightly conversion", () => {
    expect(monthlyPgBands).toEqual([
      { name: "BASIC", min: 7000, max: 11000 },
      { name: "CLASSICS", min: 12000, max: 17000 },
      { name: "PRIVE", min: 17000, max: 26000 },
      { name: "LUXE MAX", min: 25000, max: 45000 },
    ]);
  });
  it("never creates an exact quote or confirmed availability", () => {
    expect(quoteFor(firstStay(), 14)).toEqual({ total: null, deposit: null, status: "on-request" });
    expect(availabilityFor(firstStay())).toBe("on-request");
  });
  it("serves catalogue records from the property API without asserting unstored durations", () => {
    const properties = allStays().filter((s) => s.kind === "property");
    expect(properties).toHaveLength(12);
    expect(properties.every((s) => s.sourceUrl === "" && s.retrievedAt === "2026-12-05")).toBe(
      true,
    );
    expect(
      properties.every((s) => s.publishedStayMonths === null && typeof s.propertyId === "string"),
    ).toBe(true);
    expect(
      properties.every((s) => s.monthlyBand?.[0] === 12000 && s.monthlyBand[1] === 17000),
    ).toBe(true);
  });
  it("keeps every photo tied to its official property heading", () => {
    const s = firstStay();
    expect(s.name).toBe("Bellavent Coed");
    expect(s.images).toHaveLength(3);
    expect(
      s.images.every(
        (i) =>
          i.sourceUrl === "" &&
          i.matchedHeading.startsWith("BELLAVENT COED") &&
          i.verifiedAt === "2026-12-05" &&
          i.url === `data:image/jpeg;base64,${btoa(`catalogue-bellavent-coed-${s.images.indexOf(i)}.jpg`)}`,
      ),
    ).toBe(true);
  });
  it("uses no-photo locality discovery rather than borrowed property images", () => {
    const s = allStays().find((s) => s.locality === "Manyata");
    expect(s?.kind).toBe("locality");
    expect(s?.images).toEqual([]);
    expect(localityGuide.map((l) => l.name)).toEqual([
      "Koramangala",
      "Bellandur",
      "Mahadevapura",
      "Manyata",
      "Whitefield",
      "Vasanth Nagar",
      "Nagawara",
      "Marathahalli",
      "Brookfield",
      "YPR",
      "Electronic City",
    ]);
    expect(filterStays(searchDefaults).every((s) => s.kind === "property")).toBe(true);
    expect(filterStays({ ...searchDefaults, q: "Manyata" })).toEqual([]);
  });
});
describe("search and unsent plans", () => {
  it("normalizes the live empty-query location response for both selectors", () => {
    const locations = normalizeCatalogueLocations({
      zones: ["Bellandur", "Koramangala", "Whitefield"],
      localities: ["Bellandur", "Koramangala", "Whitefield"],
      properties: [],
    });
    expect([...new Set([...locations.zones, ...locations.localities])]).toEqual([
      "Bellandur",
      "Koramangala",
      "Whitefield",
    ]);
  });
  it("accepts a database-backed locality without a static destination mapping", () => {
    const stay = { ...firstStay(), locality: "Future locality", zone: "Future zone" };
    expect(filterStays({ ...searchDefaults, q: "Future locality" }, [stay])).toHaveLength(1);
    expect(filterStays({ ...searchDefaults, q: "" }, [stay])).toHaveLength(1);
  });
  it("filters locality while treating guest count and amenities as unconfirmed requests", () => {
    const results = filterStays({
      ...searchDefaults,
      q: "Bellandur",
      guests: 6,
      amenities: "Kitchen,WiFi",
    });
    expect(results).toHaveLength(6);
    expect(results.every((s) => s.locality === "Bellandur")).toBe(true);
  });
  it("rejects dates below the planning minimum", () => {
    expect(filterStays({ ...searchDefaults, from: "2027-01-05", to: "2027-01-08" })).toEqual([]);
  });
  it("retains valid route preferences and safe defaults", () => {
    expect(validateSearch({ guests: "abc", max: "nope" })).toEqual(searchDefaults);
    expect(validateSearch({ q: "Whitefield", guests: "3" }).guests).toBe(3);
  });
  it("creates only an unsent local plan", () => {
    const d = createDraft(
      firstStay().id,
      { ...searchDefaults, from: "2027-01-05", to: "2027-01-19" },
      "Stay request",
      "Employer sponsored",
    );
    expect(d.status).toBe("Request not sent");
    expect(d.funding).toBe("Employer sponsored");
  });
  it("uses official customer-initiated contact destinations", () => {
    const link = new URL(contactLink(firstStay(), searchDefaults));
    expect(link.origin + link.pathname).toBe("https://wa.me/918307396042");
    expect(link.searchParams.get("text")).toContain("Bellavent Coed");
  });
  it("carries selected explore amenities into WhatsApp stay requests", () => {
    const text = new URL(
      contactLink(firstStay(), { ...searchDefaults, amenities: "WiFi,Kitchen,AC" }),
    ).searchParams.get("text");
    expect(text).toContain("Requirements: WiFi, Kitchen, AC");
  });
});
