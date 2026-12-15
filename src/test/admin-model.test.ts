import { describe, expect, it } from "vitest";
import { addNights } from "@/features/explore/inventory";
import {
  applyAction,
  availabilityError,
  blankEnquiry,
  blankProperty,
  completeness,
  emptyFilters,
  emptyWorkspace,
  id,
  metrics,
  parseEnquiry,
  quoteMath,
  reportCsv,
  today,
  workspaceSchema,
  type Enquiry,
  type Quote,
  type Workspace,
} from "@/features/admin/model";
function fixture() {
  return applyAction(emptyWorkspace(), { type: "training" });
}
function first<T>(rows: T[]): T {
  const value = rows[0];
  if (!value) throw new Error("Missing fixture");
  return value;
}
function qualified() {
  let w = fixture();
  w = applyAction(w, { type: "enquiry", value: { ...first(w.enquiries), stage: "Qualified" } });
  return w;
}
function quote(w: Workspace, overrides: Partial<Quote> = {}): Quote {
  const e = first(w.enquiries),
    unit = first(w.units),
    rate = first(w.rates);
  return {
    id: id("quote"),
    archived: false,
    enquiryId: e.id,
    unitId: unit.id,
    rateId: rate.id,
    from: e.from,
    to: e.to,
    quantity: 1,
    ...quoteMath(1000, 5, 1, 2000, 100, 200, 50),
    deposit: 2000,
    maintenance: 100,
    fees: 200,
    discount: 50,
    expiry: addNights(today(), 2),
    cancellation: "Training written cancellation",
    extension: "Training written extension",
    version: 1,
    approved: false,
    created: today(),
    ...overrides,
  };
}
function confirmed() {
  let w = qualified();
  const q = quote(w);
  w = applyAction(w, { type: "quote", value: q });
  w = applyAction(w, { type: "approveQuote", id: q.id });
  return applyAction(w, { type: "confirm", quoteId: q.id });
}
describe("admin isolation and truthful counts", () => {
  it("starts empty with zero records and unknown conversion", () => {
    const w = emptyWorkspace();
    expect(w.properties).toEqual([]);
    expect(metrics(w, emptyFilters)).toMatchObject({
      total: 0,
      confirmed: 0,
      conversion: null,
      known: 0,
      units: 0,
    });
  });
  it("training rows require explicit action and have synthetic source notes", () => {
    const w = fixture();
    expect(first(w.properties).name).toBe("Training House A");
    expect(first(w.rates).source).toContain("Synthetic");
    expect(w.audit).toHaveLength(1);
  });
  it("mutations do not change the previous state", () => {
    const w = emptyWorkspace();
    applyAction(w, { type: "training" });
    expect(w.enquiries).toEqual([]);
  });
  it("all entities survive versioned schema persistence", () => {
    const w = confirmed();
    expect(workspaceSchema.parse(JSON.parse(JSON.stringify(w)))).toEqual(w);
  });
  it("rejects an incompatible workspace version", () =>
    expect(workspaceSchema.safeParse({ ...emptyWorkspace(), version: 2 }).success).toBe(false));
  it("date and zone filters produce concrete source denominators", () => {
    const w = confirmed();
    expect(metrics(w, { ...emptyFilters, zone: "East" })).toMatchObject({
      total: 1,
      confirmed: 1,
      conversion: 100,
    });
    expect(metrics(w, { ...emptyFilters, zone: "North" }).total).toBe(0);
    expect(metrics(w, { ...emptyFilters, from: "2099-01-01" }).total).toBe(0);
  });
});
describe("admin property CRUD", () => {
  it("rejects missing required fields", () =>
    expect(() =>
      applyAction(emptyWorkspace(), { type: "property", value: blankProperty() }),
    ).toThrow("Name, locality"));
  it("edits and duplicates stable IDs, archives with audit", () => {
    let w = fixture();
    const p = first(w.properties);
    w = applyAction(w, { type: "property", value: { ...p, name: "Training updated" } });
    expect(w.properties).toHaveLength(1);
    expect(first(w.properties).id).toBe(p.id);
    w = applyAction(w, {
      type: "property",
      value: { ...p, id: id("property"), name: "Training copy", photos: [], state: "Draft" },
    });
    expect(w.properties).toHaveLength(2);
    w = applyAction(w, { type: "archive", collection: "properties", id: p.id });
    expect(first(w.properties).archived).toBe(true);
    expect(w.audit.at(-1)?.action).toBe("archive");
  });
  it("draft publication is local and requires complete fields", () => {
    const w = fixture();
    const p = first(w.properties);
    expect(completeness(p).percent).toBe(100);
    expect(() =>
      applyAction(w, { type: "property", value: { ...p, policy: "", state: "Published" } }),
    ).toThrow("Complete property");
  });
  it("rejects invalid tier arithmetic", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, {
        type: "property",
        value: { ...first(w.properties), pgMin: 17000, pgMax: 12000 },
      }),
    ).toThrow("minimum cannot exceed");
  });
  it("rejects remote or mismatched gallery sources", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, {
        type: "property",
        value: {
          ...first(w.properties),
          photos: [
            {
              id: "photo",
              data: "https://example.com/borrowed.jpg",
              alt: "borrowed",
              source: "remote",
            },
          ],
        },
      }),
    ).toThrow("own PNG");
  });
  it("cannot archive a property with an active reservation", () => {
    const w = confirmed();
    expect(() =>
      applyAction(w, { type: "archive", collection: "properties", id: first(w.properties).id }),
    ).toThrow("Resolve active");
  });
});
describe("admin inventory and duration gates", () => {
  it.each([4, 29])("rejects %i-night reservations", (count) => {
    const w = fixture();
    expect(availabilityError(w, first(w.units).id, today(), addNights(today(), count), 1)).not.toBe(
      "",
    );
  });
  it.each([5, 28])("accepts %i whole nights when each date is confirmed", (count) => {
    const w = fixture();
    expect(availabilityError(w, first(w.units).id, today(), addNights(today(), count), 1)).toBe("");
  });
  it("unknown cells never imply availability", () => {
    const w = fixture();
    w.cells = [];
    expect(availabilityError(w, first(w.units).id, today(), addNights(today(), 5), 1)).toContain(
      "Inventory unknown",
    );
  });
  it("blackouts require reasons and prevent reservation", () => {
    let w = fixture();
    const unit = first(w.units);
    expect(() =>
      applyAction(w, {
        type: "cells",
        unitId: unit.id,
        from: today(),
        to: addNights(today(), 1),
        state: "Blocked",
        quantity: 0,
        reason: "",
      }),
    ).toThrow("reason");
    w = applyAction(w, {
      type: "cells",
      unitId: unit.id,
      from: today(),
      to: addNights(today(), 1),
      state: "Blocked",
      quantity: 0,
      reason: "Maintenance training",
    });
    expect(availabilityError(w, unit.id, today(), addNights(today(), 5), 1)).toContain("Blackout");
  });
  it("overlapping holds conflict and cannot be overwritten", () => {
    const w = confirmed();
    const u = first(w.units);
    expect(availabilityError(w, u.id, today(), addNights(today(), 5), 1)).toContain("conflict");
    expect(() =>
      applyAction(w, {
        type: "cells",
        unitId: u.id,
        from: today(),
        to: addNights(today(), 1),
        state: "Blocked",
        quantity: 0,
        reason: "maintenance",
      }),
    ).toThrow("reserved inventory");
  });
  it("checkout is exclusive, allowing the next reservation boundary", () => {
    const w = confirmed();
    expect(
      availabilityError(w, first(w.units).id, addNights(today(), 5), addNights(today(), 10), 1),
    ).toBe("");
  });
  it("room capacity cannot be reduced after reservation", () => {
    const w = confirmed();
    expect(() =>
      applyAction(w, { type: "unit", value: { ...first(w.units), capacity: 2 } }),
    ).toThrow("cannot change");
  });
  it("fractional quantity rejected", () => {
    const w = fixture();
    expect(availabilityError(w, first(w.units).id, today(), addNights(today(), 5), 0.5)).toContain(
      "Quantity",
    );
  });
});
describe("admin enquiry parsing and status gates", () => {
  it("parses structured nonempty fields and strips private link data", () => {
    const w = fixture();
    expect(
      parseEnquiry(
        `Property: Training House A\nRoom type: Private\nCheck-in: ${today()}\nDuration: 28 nights (1 month)\nGuests: 2\nBudget: INR 30000\nPurpose: Training relocation\nProperty link: https://example.com/stay/x?phone=private#profile`,
        w,
      ),
    ).toMatchObject({
      propertyId: first(w.properties).id,
      to: addNights(today(), 28),
      guests: 2,
      budget: 30000,
      propertyLink: "https://example.com/stay/x",
    });
  });
  it("deduplicates matching alias, property and dates", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, { type: "enquiry", value: { ...first(w.enquiries), id: id("enquiry") } }),
    ).toThrow("Duplicate enquiry");
  });
  it("allows unknown fields only in new capture, not qualified stage", () => {
    let w = emptyWorkspace();
    const e = { ...blankEnquiry(), alias: "Training alias" };
    w = applyAction(w, { type: "enquiry", value: e });
    expect(() =>
      applyAction(w, { type: "enquiry", value: { ...e, stage: "Qualified" } }),
    ).toThrow();
  });
  it("requires recorded consent for qualification", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, {
        type: "enquiry",
        value: { ...first(w.enquiries), stage: "Qualified", consent: "Unknown" },
      }),
    ).toThrow("consent");
  });
  it("cannot fake confirmed status through enquiry editing", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, { type: "enquiry", value: { ...first(w.enquiries), stage: "Confirmed" } }),
    ).toThrow("booking actions");
  });
  it("cannot skip from new to follow-up", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, { type: "enquiry", value: { ...first(w.enquiries), stage: "Follow-up" } }),
    ).toThrow("next pipeline");
  });
  it("lost requires a reason", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, { type: "enquiry", value: { ...first(w.enquiries), stage: "Lost" } }),
    ).toThrow("lost reason");
  });
});
describe("admin quote mathematics and explicit booking", () => {
  it("itemizes rent, refundable deposit, maintenance, fees and discount", () =>
    expect(quoteMath(1000, 5, 2, 2000, 100, 200, 50)).toEqual({ rent: 10000, total: 12250 }));
  it("discount cannot consume refundable deposit", () =>
    expect(() => quoteMath(1000, 5, 1, 2000, 0, 0, 5001)).toThrow("refundable deposit"));
  it("rejects negative and nonfinite money", () => {
    expect(() => quoteMath(-1, 5, 1, 0, 0, 0, 0)).toThrow();
    expect(() => quoteMath(NaN, 5, 1, 0, 0, 0, 0)).toThrow();
  });
  it("quote requires a qualified enquiry", () => {
    const w = fixture();
    expect(() => applyAction(w, { type: "quote", value: quote(w) })).toThrow("Qualify");
  });
  it("quote requires a date-specific approved rate", () => {
    const w = qualified();
    w.rates = first(w.rates) ? w.rates.map((r) => ({ ...r, approved: false })) : [];
    expect(() => applyAction(w, { type: "quote", value: quote(w) })).toThrow(
      "approved date-specific",
    );
  });
  it("quote requires written cancellation and extension terms", () => {
    const w = qualified();
    expect(() => applyAction(w, { type: "quote", value: quote(w, { cancellation: "" }) })).toThrow(
      "Written",
    );
  });
  it("quote rejects arithmetic mismatch and expired offers", () => {
    const w = qualified();
    expect(() => applyAction(w, { type: "quote", value: quote(w, { total: 1 }) })).toThrow(
      "arithmetic",
    );
    expect(() =>
      applyAction(w, { type: "quote", value: quote(w, { expiry: "2020-01-01" }) }),
    ).toThrow("expiry");
  });
  it("preserves quote history as new immutable versions", () => {
    let w = qualified();
    const q = quote(w);
    w = applyAction(w, { type: "quote", value: q });
    expect(() => applyAction(w, { type: "quote", value: q })).toThrow("new quote version");
    w = applyAction(w, { type: "quote", value: { ...q, id: id("quote") } });
    expect(w.quotes.map((q) => q.version)).toEqual([1, 2]);
    expect(w.quotes.every((q) => q.approved === false)).toBe(true);
  });
  it("quote creation does not confirm a booking", () => {
    const before = qualified();
    const w = applyAction(before, { type: "quote", value: quote(before) });
    expect(w.bookings).toHaveLength(0);
    expect(first(w.enquiries).stage).toBe("Quote");
  });
  it("booking requires explicit quote approval", () => {
    let w = qualified();
    const q = quote(w);
    w = applyAction(w, { type: "quote", value: q });
    expect(() => applyAction(w, { type: "confirm", quoteId: q.id })).toThrow("approve a quote");
  });
  it("confirm rechecks inventory after quote approval", () => {
    let w = qualified();
    const q = quote(w);
    w = applyAction(w, { type: "quote", value: q });
    w = applyAction(w, { type: "approveQuote", id: q.id });
    w = applyAction(w, {
      type: "cells",
      unitId: first(w.units).id,
      from: today(),
      to: addNights(today(), 1),
      state: "Blocked",
      quantity: 0,
      reason: "training blackout",
    });
    expect(() => applyAction(w, { type: "confirm", quoteId: q.id })).toThrow("Blackout");
  });
  it("check-in and check-out require correct predecessor states", () => {
    let w = confirmed();
    const b = first(w.bookings);
    expect(() =>
      applyAction(w, { type: "booking", id: b.id, status: "Checked-out", reason: "training" }),
    ).toThrow("Check in");
    w = applyAction(w, { type: "booking", id: b.id, status: "Checked-in", reason: "training" });
    expect(first(w.enquiries).stage).toBe("Checked-in");
    w = applyAction(w, { type: "booking", id: b.id, status: "Checked-out", reason: "training" });
    expect(first(w.enquiries).stage).toBe("Checked-out");
  });
  it("extension keeps each reservation at most 28 nights", () => {
    let w = confirmed();
    const b = first(w.bookings);
    expect(() =>
      applyAction(w, {
        type: "booking",
        id: b.id,
        status: b.status,
        to: addNights(today(), 29),
        reason: "agreed training extension",
      }),
    ).toThrow("28 nights");
    w = applyAction(w, {
      type: "booking",
      id: b.id,
      status: b.status,
      to: addNights(today(), 28),
      reason: "agreed training extension",
    });
    expect(first(w.bookings).to).toBe(addNights(today(), 28));
  });
  it("cancel requires a reason and releases inventory", () => {
    let w = confirmed();
    const b = first(w.bookings);
    expect(() =>
      applyAction(w, { type: "booking", id: b.id, status: "Cancelled", reason: "" }),
    ).toThrow("reason");
    w = applyAction(w, {
      type: "booking",
      id: b.id,
      status: "Cancelled",
      reason: "Training cancellation",
    });
    expect(availabilityError(w, b.unitId, b.from, b.to, 1)).toBe("");
    expect(first(w.enquiries).stage).toBe("Lost");
  });
});
describe("secondary modules and local CSV", () => {
  it("owner readiness requires agreement checklist", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, {
        type: "owner",
        value: {
          id: "owner",
          archived: false,
          alias: "Training owner",
          propertyId: first(w.properties).id,
          contact: "synthetic alias",
          agreement: false,
          identity: false,
          photos: false,
          terms: false,
          status: "Ready",
        },
      }),
    ).toThrow("all agreement checks");
  });
  it("relocation defaults can be fourteen but approved requires quote", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, {
        type: "cohort",
        value: {
          id: "cohort",
          archived: false,
          name: "Training cohort",
          employer: "Training employer",
          propertyId: "",
          from: today(),
          to: addNights(today(), 14),
          members: 1,
          allowance: 0,
          funding: "Employer",
          approval: "Approved",
          quoteId: "",
        },
      }),
    ).toThrow("approved quote");
  });
  it("task SLA validates dates and assignment", () => {
    expect(() =>
      applyAction(emptyWorkspace(), {
        type: "task",
        value: {
          id: "task",
          archived: false,
          title: "Follow-up",
          enquiryId: "",
          owner: "",
          due: "invalid",
          priority: "High",
          status: "Open",
          reason: "",
        },
      }),
    ).toThrow("due date");
  });
  it("CSV includes filtered records and neutralizes formula injection", () => {
    const w = fixture();
    first(w.enquiries).alias = "=FORMULA";
    const csv = reportCsv(w, emptyFilters);
    expect(csv).toContain('"\'=FORMULA"');
    expect(csv).toContain('"WhatsApp manual"');
    expect(reportCsv(w, { ...emptyFilters, zone: "North" }).split("\r\n")).toHaveLength(1);
  });
  it("CSV does not include synthetic owner contacts or profile fields", () => {
    const csv = reportCsv(fixture(), emptyFilters);
    expect(csv).not.toContain("Phone");
    expect(csv).not.toContain("Email");
  });
});
