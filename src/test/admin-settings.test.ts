import { describe, expect, it } from "vitest";
import { groupLocalities, groupPermissions, groupZones } from "@/features/admin/settings-page";
import { distinctValues } from "@/features/admin/value-combobox";
import type { AdminProperty } from "@/features/admin/properties-api";
import { normalizeUserList } from "@/features/admin/users-api";

const p = (id: string, zone: string, locality: string) =>
  ({ id, name: `P${id}`, zone, locality, status: "PUBLISHED", archived: false }) as AdminProperty;

describe("settings zone model", () => {
  it("adapts paginated user responses for the settings account pickers", () => {
    const users = [{ id: "staff-1", email: "staff@example.test" }] as never[];
    expect(
      normalizeUserList({ users: users as never, total: 1, page: 1, pages: 1 }).users,
    ).toHaveLength(1);
    expect(normalizeUserList(users as never).users).toHaveLength(1);
  });
  it("groups zones and localities ignoring case and spacing", () => {
    const rows = [
      p("1", "East", "HSR"),
      p("2", " east ", "hsr  layout"),
      p("3", "East", "HSR Layout"),
      p("5", "East", "HSR Layout"),
      p("4", "South", "HSR"),
    ];
    const zones = groupZones(rows);
    expect(zones.map((z) => [z.zone, z.properties.length])).toEqual([
      ["East", 4],
      ["South", 1],
    ]);
    expect(zones[0]!.localities).toEqual(["HSR", "HSR Layout"]);
    const localities = groupLocalities(rows);
    expect(localities.map((l) => [l.locality, l.zones])).toEqual([
      ["HSR", ["East", "South"]],
      ["HSR Layout", ["East"]],
    ]);
  });
  it("skips blank values", () => {
    expect(groupZones([p("1", "  ", "X")])).toEqual([]);
    expect(distinctValues(["", " a  b ", "A B"])).toEqual(["a b"]);
  });
  it("pairs read/write permissions per resource", () => {
    const groups = groupPermissions([
      { key: "units.read", label: "View", group: "Units" },
      { key: "units.write", label: "Edit", group: "Units" },
      { key: "invoices.read", label: "View inv", group: "Finance" },
    ]);
    expect(groups.map((g) => [g.group, g.read?.key, g.write?.key])).toEqual([
      ["Units", "units.read", "units.write"],
      ["Finance", "invoices.read", undefined],
    ]);
  });
});

import { normalizeGrants, requiredReads, validateNewZone } from "@/features/admin/settings-page";

describe("settings permissions and zone creation", () => {
  const known = [
    "properties.read",
    "properties.write",
    "amenities.read",
    "amenities.write",
    "invoices.read",
    "invoices.write",
  ];
  it("mirrors server normalisation: write implies read, property write needs amenity read", () => {
    expect(normalizeGrants(["properties.write", "bogus"], known)).toEqual([
      "properties.read",
      "properties.write",
      "amenities.read",
    ]);
    expect([...requiredReads(["properties.write"])]).toEqual(["properties.read", "amenities.read"]);
    expect(normalizeGrants([], known)).toEqual([]);
  });
  it("rejects blank, short, long and duplicate zone names", () => {
    const zones = ["Bellandur", "Koramangala"];
    expect(validateNewZone("   ", zones)).toMatch(/Enter/);
    expect(validateNewZone("a", zones)).toMatch(/at least 2/);
    expect(validateNewZone("x".repeat(51), zones)).toMatch(/at most 50/);
    expect(validateNewZone("  KORAMANGALA ", zones)).toMatch(/already exists/);
    expect(validateNewZone("  Sarjapur   Road ", zones)).toBeNull();
  });
});

import { dependentsOf, normalizeOwnerGrants } from "@/features/admin/settings-page";

describe("permission matrix dependency rules", () => {
  it("revoking a Read cascades to its Write (and amenity read to property write)", () => {
    const granted = ["properties.read", "properties.write", "amenities.read", "invoices.read"];
    expect(dependentsOf("properties.read", granted, "staff")).toEqual(["properties.write"]);
    expect(dependentsOf("amenities.read", granted, "staff")).toEqual(["properties.write"]);
    expect(dependentsOf("invoices.read", granted, "staff")).toEqual([]);
    expect(dependentsOf("properties.write", granted, "staff")).toEqual([]);
  });
  it("owner grants keep only owner-portal reads; availability needs properties", () => {
    expect(normalizeOwnerGrants(["inventory.read", "properties.write", "enquiries.read"])).toEqual([
      "properties.read",
      "inventory.read",
    ]);
    expect(dependentsOf("properties.read", ["properties.read", "inventory.read"], "owner")).toEqual(
      ["inventory.read"],
    );
  });
});
