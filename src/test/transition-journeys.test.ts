import { describe, expect, it } from "vitest";
import {
  filterStays,
  allStays,
  minimumNightsFor,
  nights,
  searchDefaults,
  addNights,
  iso,
} from "@/features/explore/inventory";
import { getPersona, personaSearch, personaStays, personas } from "@/features/explore/personas";
import { catalogueProperties } from "@/features/explore/catalogue";
import {
  defaultRelocationSearch,
  initialReviewStatus,
  relocationZones,
  resolveZone,
  staysInZone,
  validateRelocateSearch,
} from "@/features/explore/relocation";
describe("preserved persona journeys", () => {
  it("keeps twelve distinct journeys", () => {
    expect(personas).toHaveLength(12);
    expect(new Set(personas.map((p) => p.slug)).size).toBe(12);
  });
  it("recommends only genuine published catalogue properties, preferred locality first, without limits or duplicates", () => {
    const catalogue = catalogueProperties();
    for (const p of personas) {
      const stays = personaStays(p, catalogue);
      expect(
        stays.every((st) => st.kind === "property" && catalogue.some((s) => s.id === st.id)),
      ).toBe(true);
      expect(stays.some((st) => st.id.startsWith("locality-"))).toBe(false);
      expect(new Set(stays.map((s) => s.id)).size).toBe(stays.length);
      expect(stays.length).toBe(
        new Set(catalogue.filter((s) => s.kind === "property").map((s) => s.id)).size,
      );
      const matches = stays.filter(
        (s) =>
          s.locality.toLowerCase() === (p.locality ?? "").toLowerCase() ||
          (s.zone ?? "").toLowerCase() === (p.locality ?? "").toLowerCase(),
      ).length;
      expect(
        stays
          .slice(0, matches)
          .every(
            (s) =>
              s.locality.toLowerCase() === (p.locality ?? "").toLowerCase() ||
              (s.zone ?? "").toLowerCase() === (p.locality ?? "").toLowerCase(),
          ),
      ).toBe(true);
    }
    expect(personaStays(personas[0]!, [])).toEqual([]);
    expect(personaStays(personas[0]!, allStays([]))).toEqual([]);
    const extra = {
      ...catalogue.find((s) => s.kind === "property")!,
      id: "new-published",
      locality: "Hebbal",
      zone: "Hebbal",
    };
    expect(
      personaStays(personas[0]!, [...catalogue, extra, extra]).filter(
        (s) => s.id === "new-published",
      ),
    ).toHaveLength(1);
  });
  it("preserves internship duration, purpose and requested essentials with genuine catalogue results", () => {
    const p = getPersona("internship");
    if (!p) throw new Error("Missing internship");
    const s = personaSearch(p, "2027-02-01");
    expect(s.purpose).toBe("internship");
    expect(s.q).toBe("Bellandur");
    expect(s.amenities).toBe("WiFi,Workspace");
    expect(s.to).toBe("2027-03-01");
    expect(filterStays(s).map((s) => s.id)).toContain("bellavent-coed");
  });
});
describe("proposed relocation programme", () => {
  it("keeps all requests at five nights, with relocation defaulting to fourteen", () => {
    expect(minimumNightsFor(searchDefaults)).toBe(5);
    expect(minimumNightsFor({ programme: "first-14-days" })).toBe(5);
  });
  it("starts with fourteen proposed nights near an office landmark", () => {
    const s = defaultRelocationSearch();
    expect(nights(s.from, s.to)).toBe(14);
    expect(s.programme).toBe("first-14-days");
    expect(s.purpose).toBe("relocating-employee");
    expect(s.q).toBe("");
  });
  it("lists unique published zones, case-insensitively de-duplicated and sorted, without blanks", () => {
    expect(
      relocationZones([
        { zone: "Whitefield" },
        { zone: "bellandur" },
        { zone: " Bellandur " },
        { zone: "" },
        { zone: "Koramangala" },
        { zone: "BELLANDUR" },
      ]),
    ).toEqual(["bellandur", "Koramangala", "Whitefield"]);
    expect(relocationZones([])).toEqual([]);
    expect(relocationZones([{ zone: "Bellandur" }, { zone: "Hebbal" }])).toEqual([
      "Bellandur",
      "Hebbal",
    ]);
  });
  it("keeps a still-published zone and falls back to the first zone when it is removed", () => {
    expect(resolveZone("koramangala", ["Bellandur", "Koramangala"])).toBe("Koramangala");
    expect(resolveZone("Sarjapur", ["Bellandur", "Koramangala"])).toBe("Bellandur");
    expect(resolveZone("", ["Bellandur"])).toBe("Bellandur");
    expect(resolveZone("Bellandur", [])).toBe("");
  });
  it("restores valid relocation URL selections and rejects invalid ones explicitly", () => {
    const from = addNights(iso(new Date()), 7),
      to = addNights(from, 21);
    expect(
      validateRelocateSearch({
        zone: " Whitefield ",
        from,
        to,
        funding: "allowance",
        allowance: 25000,
      }),
    ).toEqual({ zone: "Whitefield", from, to, funding: "allowance", allowance: 25000 });
    expect(validateRelocateSearch({ allowance: "1500.50" }).allowance).toBe(1500.5);
    // Every key is present (undefined when invalid) so raw parent params cannot leak through the router merge.
    expect(
      validateRelocateSearch({ zone: "", from: "bad", to: "x", funding: "hack", allowance: "-5" }),
    ).toEqual({
      zone: undefined,
      from: undefined,
      to: undefined,
      funding: undefined,
      allowance: undefined,
    });
    expect(validateRelocateSearch({ from: to, to: from }).from).toBeUndefined();
    expect(validateRelocateSearch({ from, to: addNights(from, 2) }).from).toBeUndefined();
    expect(validateRelocateSearch({ zone: "x".repeat(81), allowance: {} }).zone).toBeUndefined();
  });
  it("filters stays by exact zone only, never by name, locality or substring", () => {
    const stays = [
      { id: "a", zone: "Bellandur", name: "Whitefield House", locality: "Whitefield" },
      { id: "b", zone: "whitefield", name: "B", locality: "Bellandur" },
      { id: "c", zone: "Whitefield East", name: "C", locality: "Whitefield" },
    ];
    expect(staysInZone(stays, "Whitefield").map((s) => s.id)).toEqual(["b"]);
    expect(staysInZone(stays, "BELLANDUR").map((s) => s.id)).toEqual(["a"]);
    expect(staysInZone(stays, "")).toEqual([]);
  });
  it("never automatically submits or approves any funding pathway", () => {
    expect(initialReviewStatus("employer")).toBe("Request not sent");
    expect(initialReviewStatus("allowance")).toBe("Request not sent");
    expect(initialReviewStatus("employee")).toBe("Request not sent");
  });
});
