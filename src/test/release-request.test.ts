import { describe, expect, it } from "vitest";
import {
  addNights,
  buildWhatsAppUrl,
  canonicalListingUrl,
  cleanPropertyLink,
  contactLink,
  dateError,
  inventory,
  nights,
  requestError,
  searchDefaults,
  stayConfig,
} from "@/features/explore/inventory";

const TODAY = "2026-12-05";
const FROM = "2027-01-05";
function stay() {
  const value = inventory.find((s) => s.id === "bellavent-coed");
  if (!value) throw new Error("Missing sourced property");
  return value;
}
describe("final release duration rules", () => {
  it.each([4, 29])("rejects %i nights", (count) =>
    expect(dateError(FROM, addNights(FROM, count), 5, TODAY)).not.toBe(""),
  );
  it.each(Array.from({ length: 24 }, (_, i) => i + 5))("accepts integer %i nights", (count) =>
    expect(dateError(FROM, addNights(FROM, count), 5, TODAY)).toBe(""),
  );
  it("requires a check-in even when both dates are absent", () =>
    expect(dateError("", "", 5, TODAY)).toBe("Choose a check-in date."));
  it("requires checkout when check-in is supplied", () =>
    expect(dateError(FROM, "", 5, TODAY)).toBe("Choose both check-in and check-out dates."));
  it("rejects past check-in", () =>
    expect(dateError("2026-12-04", "2026-12-09", 5, TODAY)).toBe(
      "Check-in cannot be in the past.",
    ));
  it("defines exactly 5/7/14/21/28 presets", () =>
    expect(stayConfig.presets).toEqual([5, 7, 14, 21, 28]));
  it("one month is exactly 28 nights across month boundaries", () => {
    expect(addNights(FROM, 28)).toBe("2027-02-02");
    expect(nights(FROM, "2027-02-02")).toBe(28);
  });
  it("calculates leap-year checkout without inventing fractional nights", () => {
    expect(addNights("2028-02-25", 7)).toBe("2028-03-03");
    expect(addNights(FROM, 5.5)).toBe("");
  });
  it("invalid start dates cannot crash checkout calculation", () =>
    expect(addNights("invalid", 14)).toBe(""));
  it("rejects unsupported room types", () =>
    expect(
      requestError(
        stay(),
        { ...searchDefaults, from: FROM, to: addNights(FROM, 5), room: "Penthouse" },
        TODAY,
      ),
    ).toContain("published room type"));
  it("accepts a published room type", () =>
    expect(
      requestError(
        stay(),
        { ...searchDefaults, from: FROM, to: addNights(FROM, 5), room: "Private" },
        TODAY,
      ),
    ).toBe(""));
  it("rejects negative total INR budget", () =>
    expect(
      requestError(
        stay(),
        { ...searchDefaults, from: FROM, to: addNights(FROM, 5), budget: "-1" },
        TODAY,
      ),
    ).toContain("non-negative"));
  it("rejects fractional guest counts", () =>
    expect(
      requestError(
        stay(),
        { ...searchDefaults, from: FROM, to: addNights(FROM, 5), guests: 1.5 },
        TODAY,
      ),
    ).toContain("1–6 guests"));
});
describe("explicit WhatsApp handoff", () => {
  it("uses the exact single phone and encoded message contract", () => {
    const text =
      "Hi Gharpayy! I’m interested in an xplore stay.\n\nSTAY REQUEST\nProperty: Bellavent Coed\nArea: Bellandur\nRoom type: Private\nCheck-in: 2027-01-05\nCheck-out: 2027-02-02\nDuration: 28 nights (1 month)\nGuests: 2\nBudget: ₹30,000 total INR\nPurpose: internship\nProperty link: " +
      canonicalListingUrl("bellavent-coed") +
      "\nPlease confirm availability and the complete stay price.";
    expect(
      contactLink(stay(), {
        ...searchDefaults,
        room: "Private",
        from: FROM,
        to: "2027-02-02",
        guests: 2,
        budget: "30000",
        purpose: "internship",
      }),
    ).toBe("https://wa.me/918307396042?text=" + encodeURIComponent(text));
  });
  it("omits unknown and empty fields", () => {
    const text = new URL(
      buildWhatsAppUrl({ property: " ", area: "Bellandur", budget: "", journey: "", guests: NaN }),
    ).searchParams.get("text");
    expect(text).toBe(
      "Hi Gharpayy! I’m interested in an xplore stay.\n\nSTAY REQUEST\nArea: Bellandur\nPlease confirm availability and the complete stay price.",
    );
  });
  it("removes query/private data, hash and URL credentials from property links", () =>
    expect(
      cleanPropertyLink(
        "https://person:secret@example.com/explore/stay/bell?phone=private#profile",
      ),
    ).toBe("https://example.com/explore/stay/bell"));
  it("points shared listing links at this copy of the site", () => {
    const url = new URL(canonicalListingUrl("bellavent-coed"));
    expect(url.origin).toBe("https://id-preview--7825dbaa-7cf6-4180-8b00-ff2babec6df3.lovable.app");
    expect(url.pathname).toBe("/explore/stay/bellavent-coed");
    expect(url.search).toBe("");
    expect(url.hash).toBe("");
  });
  it("does not include local-profile data in listing handoffs", () => {
    const text = new URL(contactLink(stay(), searchDefaults)).searchParams.get("text");
    expect(text).not.toContain("Phone:");
    expect(text).not.toContain("Name:");
    expect(text).toContain(canonicalListingUrl("bellavent-coed"));
  });
  it("rejects non-HTTPS property links", () =>
    expect(cleanPropertyLink("javascript:alert(1)")).toBe(""));
  it.each(inventory.filter((s) => s.kind === "property").map((s) => [s.id, s] as const))(
    "ties %s price and photographs to its own source",
    (_id, s) => {
      expect(s.monthlyBand).toEqual([12000, 17000]);
      expect(s.monthlyTier).toBe("BASIC PLUS");
      expect(
        s.images.every((photo) =>
          photo.matchedHeading.toLowerCase().replace(/\s+/g, " ").includes(s.name.toLowerCase()),
        ),
      ).toBe(true);
    },
  );
});
