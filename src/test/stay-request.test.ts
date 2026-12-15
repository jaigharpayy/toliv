import { describe, expect, it } from "vitest";
import {
  bandForAmount,
  budgetBands,
  budgetError,
  dailyBudgetText,
  dailyRange,
  estimatedTotal,
  readBudget,
} from "@/features/explore/budget";
import {
  accommodationTypes,
  areaGroups,
  blankRequirement,
  buildRequirementUrl,
  essentials,
  formatCheckoutText,
  formatDisplayDate,
  parseDisplayDate,
  requirementErrors,
  safeUtm,
  stayCategories,
  stepErrors,
  type Requirement,
} from "@/features/stay-request/requirement";
import { requestPurposes } from "@/features/stay-request/landing";
import { personas } from "@/features/explore/personas";
import {
  buildWhatsAppUrl,
  contactLink,
  allStays,
  searchDefaults,
  validateSearch,
} from "@/features/explore/inventory";
import { parseDailyBudget } from "@/features/admin/model";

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

describe("daily budget bands", () => {
  it.each([
    [0, "below-600"],
    [599, "below-600"],
    [600, "600-800"],
    [799, "600-800"],
    [800, "800-1000"],
    [1000, "1000-1200"],
    [1199, "1000-1200"],
    [1200, "above-1200"],
    [9000, "above-1200"],
  ])("₹%i falls in exactly one band (%s)", (n, id) => {
    expect(bandForAmount(n)?.id).toBe(id);
    expect(budgetBands.filter((b) => n >= b.min && (b.max === null || n < b.max))).toHaveLength(1);
  });
  it("rejects negative amounts", () => expect(bandForAmount(-1)).toBeUndefined());
  it.each(["", "abc", "99", "50001", "950.5"])("rejects custom %s", (c) =>
    expect(budgetError({ band: "custom", basis: "per-unit", custom: c, total: "" })).not.toBe(""),
  );
  it.each(["100", "950", "50000"])("accepts custom %s", (c) =>
    expect(budgetError({ band: "custom", basis: "per-unit", custom: c, total: "" })).toBe(""),
  );
  it("rejects unknown band ids", () =>
    expect(budgetError({ band: "cheap", basis: "", custom: "", total: "" })).not.toBe(""));
  it("flexible needs no amount", () =>
    expect(budgetError({ band: "flexible", basis: "", custom: "", total: "" })).toBe(""));
});
describe("budget maths", () => {
  const p = { band: "800-1000", basis: "group", custom: "", total: "" };
  it("group total = daily range × nights", () =>
    expect(estimatedTotal(p, 14)).toMatchObject({ min: 11200, max: 14000, perUnit: false }));
  it("per-unit without units stays labelled per room/bed", () => {
    const e = estimatedTotal({ ...p, basis: "per-unit" }, 7);
    expect(e).toMatchObject({ min: 5600, max: 7000, perUnit: true });
    expect(e?.label).toContain("per room/bed");
  });
  it("per-unit multiplies only explicit units", () =>
    expect(estimatedTotal({ ...p, basis: "per-unit" }, 7, 2)).toMatchObject({
      min: 11200,
      max: 14000,
      perUnit: false,
    }));
  it("open-ended top band has no max", () =>
    expect(
      estimatedTotal({ band: "above-1200", basis: "group", custom: "", total: "" }, 28),
    ).toMatchObject({ min: 33600, max: null }));
  it("custom range is exact", () =>
    expect(dailyRange({ band: "custom", custom: "950" })).toEqual({ min: 950, max: 950 }));
  it("flexible has no estimate", () =>
    expect(estimatedTotal({ band: "flexible", basis: "", custom: "", total: "" }, 5)).toBeNull());
});
describe("landing requirement validation", () => {
  it("accepts a complete core request", () =>
    expect(requirementErrors(valid(), TODAY)).toEqual({}));
  it.each([4, 29, 5.5])("rejects %s nights", (n) =>
    expect(requirementErrors(valid({ nights: n }), TODAY)["nights"]).toBeTruthy(),
  );
  it.each([5, 28])("accepts %i nights", (n) =>
    expect(requirementErrors(valid({ nights: n }), TODAY)).toEqual({}),
  );
  it("requires dates unless flexible", () => {
    expect(requirementErrors(valid({ from: "" }), TODAY)["from"]).toContain("flexible");
    expect(requirementErrors(valid({ from: "", flexibleDates: true }), TODAY)).toEqual({});
  });
  it("rejects past arrival", () =>
    expect(requirementErrors(valid({ from: "2026-12-01" }), TODAY)["from"]).toContain("past"));
  it("requires area, purpose, dates and stay type, while No preference budget is valid", () => {
    expect(Object.keys(requirementErrors(blankRequirement(), TODAY)).sort()).toEqual([
      "area",
      "from",
      "purpose",
      "stay",
    ]);
    expect(
      requirementErrors(
        valid({ budget: { band: "", basis: "per-unit", custom: "", total: "" } }),
        TODAY,
      ),
    ).toEqual({});
  });
  it("validates per-step and parses dd/mm/yyyy dates", () => {
    expect(Object.keys(stepErrors(1, blankRequirement(), TODAY)).sort()).toEqual(["area", "from"]);
    expect(Object.keys(stepErrors(2, blankRequirement(), TODAY)).sort()).toEqual([
      "purpose",
      "stay",
    ]);
    expect(stepErrors(3, blankRequirement(), TODAY)).toEqual({});
    expect(stepErrors(1, valid(), TODAY, "01/12/2026")["from"]).toContain("past");
    expect(stepErrors(1, valid(), TODAY, "31/02/2026")["from"]).toContain("dd/mm/yyyy");
    expect(parseDisplayDate("25/12/2026")).toBe("2026-12-25");
    expect(parseDisplayDate("31/02/2026")).toBe("");
    expect(formatDisplayDate("2026-12-25")).toBe("25/12/2026");
    expect(formatCheckoutText("2026-12-13", 14)).toBe("27 Dec 2026");
  });
  it("Other / not sure is a valid area", () =>
    expect(requirementErrors(valid({ area: "Other / not sure" }), TODAY)).toEqual({}));
});
describe("requirement WhatsApp payload", () => {
  it("uses the single number, title, and omits blanks", () => {
    const url = buildRequirementUrl(
      valid({ flexibleDates: true, from: "" }),
      "Starting an internship",
    );
    expect(url.startsWith("https://wa.me/918307396042?text=")).toBe(true);
    const text = decode(url);
    expect(text).toContain("TOLIV STAY REQUIREMENT");
    expect(text).not.toMatch(/Arrival:|Checkout:|Segment:|Notes:|utm_/);
    expect(text).toContain("Duration: 14 nights");
    expect(text).toContain("Flexibility: Dates flexible");
    expect(text).toContain("Daily budget: ₹600–₹800 per room / bed, per night");
    expect(text.endsWith("Please confirm availability and the complete stay price.")).toBe(true);
  });
  it("includes checkout derived from arrival and 28 = 1 month", () => {
    const t = decode(buildRequirementUrl(valid({ nights: 28 }), "x"));
    expect(t).toContain("Arrival: 2027-01-05");
    expect(t).toContain("Checkout: 2027-02-02");
    expect(t).toContain("28 nights (1 month)");
  });
  it("whitelists UTM keys and safe values only", () => {
    const utm = safeUtm({
      utm_source: "meta",
      utm_medium: "paid social",
      utm_campaign: "<script>",
      gclid: "abc",
      phone: "999",
    });
    expect(utm).toEqual({ utm_source: "meta", utm_medium: "paid social" });
    const t = decode(buildRequirementUrl(valid(), "x", utm));
    expect(t).toContain("utm_source: meta");
    expect(t).not.toContain("gclid");
    expect(t).not.toContain("999");
  });
  it("encodes special characters", () =>
    expect(buildRequirementUrl(valid({ notes: "A & B #1" }), "x")).toContain(
      encodeURIComponent("Notes: A & B #1"),
    ));
});
describe("purposes, areas, essentials and segments", () => {
  it("lists all 12 personas plus 10 extra purposes and Something else (23 total)", () => {
    expect(personas).toHaveLength(12);
    for (const p of personas)
      expect(requestPurposes.some((r) => r.slug === p.slug && r.label === p.name)).toBe(true);
    expect(requestPurposes.length).toBe(23);
  });
  it("removes repeated landmark names across area optgroups", () => {
    const allLandmarks = areaGroups.flatMap((g) => g.landmarks);
    expect(new Set(allLandmarks).size).toBe(allLandmarks.length);
  });
  it("does not duplicate Kitchen access, Wi-Fi, or Laundry in essentials", () => {
    expect(essentials).not.toContain("Kitchen access");
    expect(essentials).not.toContain("Wi-Fi");
    expect(essentials).not.toContain("Laundry");
  });
  it("keeps gender/stay category separate from accommodation type", () => {
    expect(
      stayCategories.some(
        (c) => (accommodationTypes as readonly string[]).includes(c) && c !== "Open to any",
      ),
    ).toBe(false);
    expect(accommodationTypes).toContain("3 BHK / entire apartment");
  });
});
describe("unified budget on existing customer requests", () => {
  const stay = allStays().find((s) => s.kind === "property")!;
  it("legacy total budget keeps its exact meaning", () =>
    expect(decode(contactLink(stay, { ...searchDefaults, budget: "30000" }))).toContain(
      "Budget: ₹30,000 total INR",
    ));
  it("legacy calls without new fields produce no new lines", () =>
    expect(decode(buildWhatsAppUrl({ property: "X" }))).not.toMatch(
      /Daily budget|Segment|Room preference|Stay category/,
    ));
  it("legacy URLs validate with empty new fields", () =>
    expect(validateSearch({ budget: "5000" })).toMatchObject({
      budget: "5000",
      band: "",
      basis: "",
      daily: "",
      accommodation: "",
      segment: "",
    }));
  it("drops invalid band ids from URLs", () =>
    expect(validateSearch({ band: "free" }).band).toBe(""));
  it("carries band, basis, segment and type into the stay message", () => {
    const t = decode(
      contactLink(stay, {
        ...searchDefaults,
        band: "1000-1200",
        basis: "group",
        segment: "Student",
        accommodation: "Studio",
        gender: "Women only",
      }),
    );
    expect(t).toContain("Daily budget: ₹1,000–₹1,200 total for the whole group, per night");
    expect(t).toContain("Segment: Student");
    expect(t).toContain("Room preference: Studio");
    expect(t).toContain("Stay category: Women only");
  });
  it("readBudget ignores custom amount unless custom band", () =>
    expect(readBudget({ band: "600-800", daily: "700" }).custom).toBe(""));
  it("dailyBudgetText for flexible", () =>
    expect(dailyBudgetText({ band: "flexible", basis: "", custom: "", total: "" })).toBe(
      "Flexible / not sure",
    ));
});
describe("admin parser round-trip", () => {
  it.each([
    ["600-800", "per-unit"],
    ["below-600", "group"],
    ["above-1200", "per-unit"],
    ["1000-1200", "group"],
  ])("parses %s %s", (band, basis) =>
    expect(parseDailyBudget(dailyBudgetText({ band, basis, custom: "", total: "" }))).toEqual({
      budgetBand: band,
      budgetBasis: basis,
      dailyBudget: null,
    }),
  );
  it("parses custom", () =>
    expect(
      parseDailyBudget(
        dailyBudgetText({ band: "custom", basis: "group", custom: "950", total: "" }),
      ),
    ).toEqual({ budgetBand: "custom", budgetBasis: "group", dailyBudget: 950 }));
  it("parses flexible", () =>
    expect(parseDailyBudget("Flexible / not sure").budgetBand).toBe("flexible"));
});
