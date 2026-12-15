import { describe, expect, it } from "vitest";
import {
  allAmenities,
  amenityGroups,
  amenityLists,
  cycleAmenity,
  depositError,
  depositText,
} from "@/features/explore/amenities";
import {
  blankRequirement,
  buildRequirementUrl,
  requirementErrors,
  type Requirement,
} from "@/features/stay-request/requirement";
import { blankEnquiry, parseEnquiry } from "@/features/admin/model";

const TODAY = "2026-12-05";
const decode = (url: string) => decodeURIComponent(url.split("?text=")[1] ?? "");
const valid = (over: Partial<Requirement> = {}): Requirement => ({
  ...blankRequirement(),
  area: "Bellandur",
  from: "2027-01-05",
  purpose: "internship",
  category: "Co-living",
  budget: { band: "600-800", basis: "per-unit", custom: "", total: "" },
  ...over,
});

describe("amenity selection", () => {
  it("has the four requested groups", () => {
    expect(amenityGroups.map((g) => g.title)).toEqual([
      "Everyday living",
      "Food & home",
      "Comfort & convenience",
      "Safety & community",
    ]);
  });
  it("only meals and housekeeping trace to official card phrases; everything else is selected-properties only", () => {
    expect(
      allAmenities
        .filter((a) => a.source === "official-card")
        .map((a) => a.id)
        .sort(),
    ).toEqual(["housekeeping", "meals"]);
  });
  it("cycles none → must → nice → none and ignores unknown ids", () => {
    let s = cycleAmenity({}, "wifi");
    expect(s["wifi"]).toBe("must");
    s = cycleAmenity(s, "wifi");
    expect(s["wifi"]).toBe("nice");
    s = cycleAmenity(s, "wifi");
    expect(s["wifi"]).toBeUndefined();
    expect(cycleAmenity({}, "helipad")).toEqual({});
  });
  it("splits must and nice lists", () => {
    expect(amenityLists({ wifi: "must", lift: "nice", meals: "must" })).toEqual({
      must: ["Wi-Fi", "Meal options"],
      nice: ["Lift"],
    });
  });
});

describe("deposit preference", () => {
  it("accepts blank or whole rupees, rejects decimals/negatives/huge", () => {
    expect(depositError({ low: false, max: "" })).toBe("");
    expect(depositError({ low: true, max: "5000" })).toBe("");
    for (const bad of ["50.5", "-1", "abc", "600000"])
      expect(depositError({ low: false, max: bad })).not.toBe("");
  });
  it("describes it as a preference, never a guarantee", () => {
    expect(depositText({ low: true, max: "10000" })).toBe(
      "Low-deposit options preferred, max refundable deposit ₹10,000 (preference)",
    );
    expect(depositText({ low: false, max: "" })).toBe("");
  });
  it("blocks the request on an invalid maximum", () => {
    expect(requirementErrors(valid({ maxDeposit: "1.5" }), TODAY)["deposit"]).toBeTruthy();
    expect(requirementErrors(valid(), TODAY)).toEqual({});
  });
});

describe("WhatsApp payload", () => {
  it("includes selected amenities, deposit and home preferences, encoded", () => {
    const url = buildRequirementUrl(
      valid({
        amenities: { wifi: "must", laundry: "nice" },
        lowDeposit: true,
        maxDeposit: "8000",
        meal: "Vegetarian meals",
        kitchen: "Need kitchen access",
        laundry: "Not needed",
      }),
      "Internship",
    );
    expect(url.startsWith("https://wa.me/918307396042?text=")).toBe(true);
    expect(url).not.toMatch(/ /);
    const text = decode(url);
    expect(text).toContain("Must-have amenities: Wi-Fi");
    expect(text).toContain("Nice-to-have amenities: Laundry / washing machine");
    expect(text).toContain(
      "Deposit preference: Low-deposit options preferred, max refundable deposit ₹8,000 (preference)",
    );
    expect(text).toContain("Meals: Vegetarian meals");
    expect(text).toContain("Kitchen: Need kitchen access");
    expect(text).toContain("Laundry: Not needed");
    expect(text.trim().endsWith("Please confirm availability and the complete stay price.")).toBe(
      true,
    );
  });
  it("omits blank amenity/deposit lines", () => {
    const text = decode(buildRequirementUrl(valid(), "Internship"));
    for (const l of ["amenities:", "Deposit preference", "Meals:", "Kitchen:", "Laundry:"])
      expect(text).not.toContain(l);
  });
  it("admin parser captures the new lines as preferences", () => {
    const text = decode(
      buildRequirementUrl(
        valid({ amenities: { ac: "must", gym: "nice" }, lowDeposit: true, meal: "Meals included" }),
        "Internship",
      ),
    );
    const e = parseEnquiry(text, { properties: [] } as never);
    expect(e.amenityMust).toBe("AC options");
    expect(e.amenityNice).toBe("Gym / recreation");
    expect(e.depositPreference).toBe("Low-deposit options preferred");
    expect(e.homePreferences).toBe("Meals: Meals included");
    expect(blankEnquiry().amenityMust).toBe("");
  });
});
