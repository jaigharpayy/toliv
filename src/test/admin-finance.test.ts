import { describe, expect, it } from "vitest";
import {
  applyAction,
  emptyWorkspace,
  today,
  emptyFilters,
  type Workspace,
} from "@/features/admin/model";
import { addNights } from "@/features/explore/inventory";
import {
  blankPricing,
  expiryMs,
  financeCsv,
  financeMetrics,
  inr,
  invoiceLedger,
  migrateFinance,
  money,
  priceStay,
  quoteStatus,
  rateAt,
  totals,
  trainingShare,
  type QuoteInput,
  type Line,
} from "@/features/admin/finance-model";
function first<T>(rows: T[]): T {
  const value = rows[0];
  if (!value) throw new Error("Fixture missing");
  return value;
}
const line = (amount: number, taxBps = 0, inclusive = false, quantity = 1): Line => ({
  id: "line",
  label: "Training rent",
  unitPaise: amount,
  taxBps,
  inclusive,
  quantity,
});
function fixture() {
  return applyAction(emptyWorkspace(), { type: "training" });
}
function input(w: Workspace, changes: Partial<QuoteInput> = {}): QuoteInput {
  return {
    enquiryId: "",
    unitId: first(w.units).id,
    from: today(),
    count: 5,
    guests: 1,
    quantity: 1,
    alias: "Training finance guest",
    basis: "Nightly",
    custom: null,
    customReason: "",
    customApproved: false,
    lines: [line(500000)],
    discount: 0,
    deposit: 200000,
    token: 100000,
    expiryIST: `${addNights(today(), 2)}T18:00`,
    terms: "Training cancellation and extension unknown; confirm explicitly.",
    previousId: "",
    ...changes,
  };
}
function quoted() {
  let w = fixture();
  w = applyAction(w, { type: "financeQuote", value: input(w) });
  return w;
}
function approved() {
  const w = quoted();
  return applyAction(w, { type: "approveQuote", id: first(w.quotes).id });
}
function invoiced() {
  let w = approved();
  const q = first(w.quotes);
  w = applyAction(w, { type: "confirm", quoteId: q.id });
  w = applyAction(w, {
    type: "invoiceCreate",
    quoteId: q.id,
    bookingId: first(w.bookings).id,
    kind: "Invoice",
  });
  return applyAction(w, { type: "invoiceIssue", id: first(w.finance.invoices).id });
}
function collect(w: Workspace, charges: number, deposit = 0) {
  return applyAction(w, {
    type: "payment",
    value: {
      invoiceId: first(w.finance.invoices).id,
      date: today(),
      method: "Cash record",
      reference: "Training reference A",
      kind: "Collection",
      charges,
      deposit,
      reason: "",
    },
  });
}
describe("decimal-safe INR and manual line tax", () => {
  it.each([
    ["0.10", 10],
    ["0.20", 20],
    ["1000.01", 100001],
    ["12", 1200],
  ])("converts %s exactly to %i paise", (s, n) => expect(money(s)).toBe(n));
  it.each(["1.001", "-1", "NaN", "Infinity", "1e3"])("rejects invalid decimal %s", (s) =>
    expect(() => money(s)).toThrow(),
  );
  it("avoids floating point decimal sum", () =>
    expect(totals([line(money("0.10")), line(money("0.20"))], 0, 0, 0).total).toBe(30));
  it("tax is absent by default and deposit is separate", () =>
    expect(totals([line(10000)], 0, 5000, 2000)).toMatchObject({
      net: 10000,
      tax: 0,
      charges: 10000,
      total: 15000,
      balance: 13000,
    }));
  it("exclusive tax applies only to discounted charges", () =>
    expect(totals([line(10000, 1800)], 1000, 5000, 2000)).toMatchObject({
      net: 9000,
      tax: 1620,
      total: 15620,
      balance: 13620,
    }));
  it("inclusive tax extracts exact tax and never taxes deposit", () =>
    expect(totals([line(11800, 1800, true)], 0, 5000, 0)).toMatchObject({
      net: 10000,
      tax: 1800,
      total: 16800,
    }));
  it("allocates discount before tax without losing paise", () =>
    expect(totals([line(1, 10000), line(2, 10000)], 1, 0, 0)).toMatchObject({
      net: 2,
      tax: 2,
      total: 4,
    }));
  it("discount cannot consume refundable deposit", () =>
    expect(() => totals([line(100)], 101, 200, 0)).toThrow("deposit"));
  it("token cannot exceed total", () =>
    expect(() => totals([line(100)], 0, 50, 151)).toThrow("token"));
  it.each([0, -1, 1.5])("rejects quantity %s", (q) =>
    expect(() => totals([line(100, 0, false, q)], 0, 0, 0)).toThrow(),
  );
  it("rejects amounts beyond safe integer range", () =>
    expect(() => totals([line(Number.MAX_SAFE_INTEGER, 0, false, 2)], 0, 0, 0)).toThrow());
});
describe("effective pricing, packages and conflicts", () => {
  it("training base rate is known only in approved date coverage", () => {
    const w = fixture();
    expect(rateAt(w, first(w.units).id, today())?.nightly).toBe(100000);
    expect(() =>
      priceStay(w, first(w.units).id, addNights(today(), 70), addNights(today(), 75), 1, "Nightly"),
    ).toThrow("unknown");
  });
  it("unknown rate is not zero", () => {
    const w = fixture();
    first(w.finance.pricing).nightly = null;
    expect(() =>
      priceStay(w, first(w.units).id, today(), addNights(today(), 5), 1, "Nightly"),
    ).toThrow("unknown");
  });
  it("unapproved rate cannot price a quote", () => {
    const w = fixture();
    first(w.finance.pricing).approved = false;
    expect(() =>
      priceStay(w, first(w.units).id, today(), addNights(today(), 5), 1, "Nightly"),
    ).toThrow("unknown");
  });
  it("seasonal outranks weekday/weekend and base", () => {
    let w = fixture();
    const base = first(w.finance.pricing);
    for (const kind of ["Weekday", "Weekend", "Seasonal"] as const)
      w = applyAction(w, {
        type: "pricing",
        values: [
          {
            ...blankPricing(base.unitId),
            from: base.from,
            to: base.to,
            kind,
            nightly: kind === "Seasonal" ? 300000 : 200000,
            source: "Training override",
            approved: true,
          },
        ],
        replace: false,
      });
    expect(priceStay(w, base.unitId, today(), addNights(today(), 5), 1, "Nightly").rent).toBe(
      1500000,
    );
  });
  it("weekday and weekend rates follow UTC calendar date", () => {
    let w = fixture();
    const base = first(w.finance.pricing);
    for (const kind of ["Weekday", "Weekend"] as const)
      w = applyAction(w, {
        type: "pricing",
        values: [
          {
            ...blankPricing(base.unitId),
            from: base.from,
            to: base.to,
            kind,
            nightly: kind === "Weekend" ? 200000 : 150000,
            source: "Training override",
            approved: true,
          },
        ],
        replace: false,
      });
    const dates = Array.from({ length: 7 }, (_, i) => addNights(today(), i));
    expect(dates.map((d) => rateAt(w, base.unitId, d)?.nightly).sort()).toEqual([
      150000, 150000, 150000, 150000, 150000, 200000, 200000,
    ]);
  });
  it.each([5, 7, 14, 21, 28])("explicit %i-night package is a stay total not nightly", (count) => {
    let w = fixture();
    const base = first(w.finance.pricing);
    w = applyAction(w, {
      type: "pricing",
      values: [{ ...base, id: "new-package", packages: { [String(count)]: 123456 } }],
      replace: true,
    });
    expect(priceStay(w, base.unitId, today(), addNights(today(), count), 2, "Package").rent).toBe(
      246912,
    );
  });
  it("28 nights equals one month checkout", () =>
    expect(addNights("2026-12-05", 28)).toBe("2027-01-02"));
  it.each([4, 29])("rejects %i-night pricing", (count) => {
    const w = fixture();
    expect(() =>
      priceStay(w, first(w.units).id, today(), addNights(today(), count), 1, "Nightly"),
    ).toThrow();
  });
  it("package requires complete approved coverage", () => {
    const w = fixture();
    first(w.finance.pricing).packages = { "5": 100 };
    first(w.finance.pricing).to = addNights(today(), 4);
    expect(() =>
      priceStay(w, first(w.units).id, today(), addNights(today(), 5), 1, "Package"),
    ).toThrow("complete stay");
  });
  it("same-kind overlap is rejected until replacement is confirmed", () => {
    const w = fixture();
    const r = { ...first(w.finance.pricing), id: "revision", nightly: 123456 };
    expect(() => applyAction(w, { type: "pricing", values: [r], replace: false })).toThrow(
      "Overlapping",
    );
    const next = applyAction(w, { type: "pricing", values: [r], replace: true });
    expect(first(next.finance.pricing).archived).toBe(true);
    expect(rateAt(next, r.unitId, today())?.nightly).toBe(123456);
    expect(first(w.finance.pricing).archived).toBe(false);
  });
  it("bulk change is atomic on invalid inventory", () => {
    const w = fixture();
    const r = { ...first(w.finance.pricing), id: "revision" };
    expect(() =>
      applyAction(w, {
        type: "pricing",
        values: [r, { ...r, id: "bad", unitId: "missing" }],
        replace: true,
      }),
    ).toThrow("active inventory");
    expect(w.finance.pricing).toHaveLength(1);
    expect(first(w.finance.pricing).archived).toBe(false);
  });
});
describe("quotation snapshots, expiry and status gates", () => {
  it("quick quote creates linked qualified training enquiry but no booking", () => {
    const w = quoted();
    expect(w.enquiries).toHaveLength(2);
    expect(w.bookings).toHaveLength(0);
    expect(first(w.quotes).finance).toMatchObject({
      status: "Draft",
      number: "TR-Q-00001",
      deposit: 200000,
      token: 100000,
      total: 700000,
      balance: 600000,
    });
  });
  it("approved snapshot never changes after pricing revision", () => {
    let w = approved();
    const saved = structuredClone(first(w.quotes));
    const r = first(w.finance.pricing);
    w = applyAction(w, {
      type: "pricing",
      values: [{ ...r, id: "revision", nightly: 200000 }],
      replace: true,
    });
    expect(first(w.quotes)).toEqual(saved);
  });
  it("snapshots stay price and property even when property is edited", () => {
    let w = approved();
    const p = first(w.properties);
    w = applyAction(w, { type: "property", value: { ...p, name: "Training changed" } });
    expect(first(w.quotes).finance?.propertyName).toBe("Training House A");
  });
  it("new version keeps number and supersedes prior explicitly", () => {
    let w = approved();
    const q = first(w.quotes);
    w = applyAction(w, {
      type: "financeQuote",
      value: input(w, { enquiryId: q.enquiryId, previousId: q.id, terms: "New training terms" }),
    });
    expect(w.quotes.map((q) => q.version)).toEqual([1, 2]);
    expect(w.quotes.map((q) => q.finance?.number)).toEqual(["TR-Q-00001", "TR-Q-00001"]);
    expect(quoteStatus(first(w.quotes))).toBe("Superseded");
  });
  it("sharing URL alone does not mark quote shared", () => {
    const w = approved();
    const q = first(w.quotes);
    expect(trainingShare("training")).toBe("https://api.whatsapp.com/send?text=training");
    expect(quoteStatus(q)).toBe("Approved");
    const next = applyAction(w, { type: "shareQuote", id: q.id });
    expect(quoteStatus(first(next.quotes))).toBe("Shared");
  });
  it("draft cannot be marked shared or confirmed", () => {
    const w = quoted();
    expect(() => applyAction(w, { type: "shareQuote", id: first(w.quotes).id })).toThrow(
      "approved",
    );
    expect(() => applyAction(w, { type: "confirm", quoteId: first(w.quotes).id })).toThrow(
      "approve",
    );
  });
  it("IST expiry uses explicit +05:30 offset", () =>
    expect(expiryMs("2026-12-05T18:00")).toBe(Date.parse("2026-12-05T12:30:00Z")));
  it("expired quotes cannot approve or reserve", () => {
    const w = approved();
    const q = first(w.quotes);
    if (q.finance) q.finance.expiryIST = "2020-01-01T18:00";
    expect(quoteStatus(q)).toBe("Expired");
    expect(() => applyAction(w, { type: "confirm", quoteId: q.id })).toThrow("expired");
  });
  it("unknown availability blocks quote", () => {
    const w = fixture();
    w.cells = [];
    expect(() => applyAction(w, { type: "financeQuote", value: input(w) })).toThrow("unknown");
  });
  it("discount limit enforced by approved pricing", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, { type: "financeQuote", value: input(w, { discount: 1 }) }),
    ).toThrow("limit");
  });
  it("custom price needs explicit approval and reason", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, {
        type: "financeQuote",
        value: input(w, { basis: "Custom", custom: 500000 }),
      }),
    ).toThrow("approval");
  });
  it("rejects personal phone/email and live payment URL text", () => {
    const w = fixture();
    for (const alias of ["test@example.com", "+91 99999 99999", "https://pay.example"])
      expect(() => applyAction(w, { type: "financeQuote", value: input(w, { alias }) })).toThrow(
        "synthetic",
      );
  });
  it("manual tax and discount totals remain exact", () => {
    let w = fixture();
    first(w.finance.pricing).maxDiscount = 1000;
    w = applyAction(w, {
      type: "financeQuote",
      value: input(w, { lines: [line(500000, 1800)], discount: 1000 }),
    });
    expect(first(w.quotes).finance).toMatchObject({
      net: 499000,
      tax: 89820,
      charges: 588820,
      total: 788820,
      balance: 688820,
    });
  });
});
describe("invoice issue, collection, deposit and credit ledger", () => {
  it("pro forma can derive from approved quote without booking", () => {
    let w = approved();
    w = applyAction(w, {
      type: "invoiceCreate",
      quoteId: first(w.quotes).id,
      bookingId: "",
      kind: "Pro forma",
    });
    expect(first(w.finance.invoices).issued).toBe(false);
    expect(w.bookings).toEqual([]);
  });
  it("invoice requires explicitly confirmed reservation", () => {
    const w = approved();
    expect(() =>
      applyAction(w, {
        type: "invoiceCreate",
        quoteId: first(w.quotes).id,
        bookingId: "",
        kind: "Invoice",
      }),
    ).toThrow("confirmed reservation");
  });
  it("unique immutable number is assigned only at issue", () => {
    const w = invoiced();
    expect(first(w.finance.invoices).number).toBe("TR-INV-00001");
    expect(w.finance.nextInvoice).toBe(2);
    expect(() =>
      applyAction(w, { type: "invoiceIssue", id: first(w.finance.invoices).id }),
    ).toThrow("unissued");
  });
  it("issued invoice cannot be edited or deleted", () => {
    const w = invoiced();
    const i = first(w.finance.invoices);
    expect(() =>
      applyAction(w, { type: "invoiceEdit", value: { ...i, number: "changed" } }),
    ).toThrow("immutable");
    expect(w.finance.invoices).toHaveLength(1);
  });
  it("invoice snapshot does not follow quote or price changes", () => {
    const w = invoiced();
    const i = structuredClone(first(w.finance.invoices));
    const q = first(w.quotes);
    if (q.finance) q.finance.lines[0] = line(1);
    first(w.finance.pricing).nightly = 1;
    expect(first(w.finance.invoices)).toEqual(i);
  });
  it("partial payments, paid, balance and separate deposit liability", () => {
    let w = invoiced();
    w = collect(w, 100000, 50000);
    expect(invoiceLedger(w, first(w.finance.invoices))).toMatchObject({
      status: "Part-paid",
      paid: 100000,
      held: 50000,
      balance: 550000,
    });
    w = collect(w, 400000, 150000);
    expect(invoiceLedger(w, first(w.finance.invoices))).toMatchObject({
      status: "Paid",
      paid: 500000,
      held: 200000,
      balance: 0,
    });
    expect(financeMetrics(w, emptyFilters)).toMatchObject({
      collection: 500000,
      deposit: 200000,
      expected: 500000,
      receivables: 0,
    });
  });
  it("overpayment rejected independently for charges and deposit", () => {
    const w = invoiced();
    expect(() => collect(w, 500001)).toThrow("Overpayment");
    expect(() => collect(w, 0, 200001)).toThrow("Overpayment");
  });
  it("pro forma cannot collect funds", () => {
    let w = approved();
    w = applyAction(w, {
      type: "invoiceCreate",
      quoteId: first(w.quotes).id,
      bookingId: "",
      kind: "Pro forma",
    });
    w = applyAction(w, { type: "invoiceIssue", id: first(w.finance.invoices).id });
    expect(() => collect(w, 1)).toThrow("not pro forma");
  });
  it("receipt captures date method amount reference and unique number", () => {
    const w = collect(invoiced(), 12345, 1000);
    expect(first(w.finance.payments)).toMatchObject({
      number: "TR-RCPT-00001",
      date: today(),
      charges: 12345,
      deposit: 1000,
      reference: "Training reference A",
      method: "Cash record",
    });
  });
  it("overdue is derived from due date and unpaid amount", () => {
    const w = invoiced();
    first(w.finance.invoices).due = "2020-01-01";
    expect(invoiceLedger(w, first(w.finance.invoices)).status).toBe("Overdue");
  });
  it("void requires reason and keeps issued record/number", () => {
    let w = invoiced();
    const i = first(w.finance.invoices);
    expect(() => applyAction(w, { type: "invoiceVoid", id: i.id, reason: "" })).toThrow("reason");
    w = applyAction(w, { type: "invoiceVoid", id: i.id, reason: "Training cancellation" });
    expect(w.finance.invoices).toHaveLength(1);
    expect(first(w.finance.invoices).number).toBe(i.number);
    expect(invoiceLedger(w, first(w.finance.invoices)).status).toBe("Void");
  });
  it("cannot void with held collections or deposits", () => {
    const w = collect(invoiced(), 1, 1);
    expect(() =>
      applyAction(w, {
        type: "invoiceVoid",
        id: first(w.finance.invoices).id,
        reason: "Training void",
      }),
    ).toThrow("refunds");
  });
  it("refund requires credited charges, and cannot exceed held deposit", () => {
    let w = collect(invoiced(), 500000, 200000);
    const i = first(w.finance.invoices);
    const refund = {
      invoiceId: i.id,
      date: today(),
      method: "Cash record" as const,
      reference: "Training refund",
      kind: "Refund" as const,
      charges: 100000,
      deposit: 0,
      reason: "Training cancellation",
    };
    expect(() => applyAction(w, { type: "payment", value: refund })).toThrow("credited");
    w = applyAction(w, {
      type: "credit",
      invoiceId: i.id,
      amount: 100000,
      reason: "Training cancellation",
    });
    w = applyAction(w, { type: "payment", value: { ...refund, deposit: 200000 } });
    expect(invoiceLedger(w, first(w.finance.invoices))).toMatchObject({
      paid: 400000,
      held: 0,
      adjusted: 400000,
      balance: 0,
      status: "Paid",
    });
    expect(first(w.finance.credits).number).toBe("TR-CN-00001");
    expect(() =>
      applyAction(w, { type: "payment", value: { ...refund, charges: 0, deposit: 1 } }),
    ).toThrow("held deposit");
  });
  it("credit cannot exceed billed charges or affect deposits", () => {
    const w = invoiced();
    expect(() =>
      applyAction(w, {
        type: "credit",
        invoiceId: first(w.finance.invoices).id,
        amount: 500001,
        reason: "Training credit",
      }),
    ).toThrow("within charges");
  });
  it("no invoice is silently created before explicit action", () =>
    expect(approved().finance.invoices).toEqual([]));
  it("duplicate document creation is rejected", () => {
    const w = invoiced();
    expect(() =>
      applyAction(w, {
        type: "invoiceCreate",
        quoteId: first(w.quotes).id,
        bookingId: first(w.bookings).id,
        kind: "Invoice",
      }),
    ).toThrow("already exists");
  });
});
describe("migration, local exports and configuration", () => {
  it("migrates v1 rates without dropping bookings/quotes/IDs", () => {
    const w = invoiced();
    const { finance, ...old } = w;
    const migrated = migrateFinance(old) as Workspace;
    expect(migrated.finance.version).toBe(2);
    expect(first(migrated.finance.pricing).id).toBe(first(w.rates).id);
    expect(first(migrated.finance.pricing).nightly).toBe(100000);
    expect(migrated.quotes).toEqual(w.quotes);
    expect(migrated.bookings).toEqual(w.bookings);
  });
  it("version 2 finance persistence is not remigrated", () => {
    const w = invoiced();
    expect(migrateFinance(w)).toBe(w);
    expect(JSON.parse(JSON.stringify(w)).finance.invoices[0].number).toBe("TR-INV-00001");
  });
  it("finance CSV neutralizes leading whitespace formula cells", () => {
    const w = invoiced();
    first(w.finance.invoices).snapshot.alias = "  =FORMULA";
    expect(financeCsv(w, emptyFilters)).toContain('"\'  =FORMULA"');
  });
  it("exports filter by zone/property/status/date", () => {
    const w = invoiced();
    expect(financeCsv(w, { ...emptyFilters, zone: "North" }).split("\r\n")).toHaveLength(1);
    expect(financeCsv(w, emptyFilters, "Issued").split("\r\n")).toHaveLength(2);
    expect(financeCsv(w, { ...emptyFilters, from: "2099-01-01" }).split("\r\n")).toHaveLength(1);
  });
  it("empty finance metrics are honest zero values", () =>
    expect(financeMetrics(emptyWorkspace(), emptyFilters)).toMatchObject({
      count: 0,
      collection: 0,
      deposit: 0,
      receivables: 0,
      expected: 0,
    }));
  it("payment instructions are off by default", () =>
    expect(emptyWorkspace().finance.config).toMatchObject({
      paymentInstruction: "",
      paymentVerified: false,
      verified: false,
    }));
  it("live payment URLs are rejected", () => {
    const w = fixture();
    expect(() =>
      applyAction(w, {
        type: "financeConfig",
        value: {
          ...w.finance.config,
          paymentInstruction: "https://pay.example",
          paymentVerified: true,
        },
      }),
    ).toThrow("live payment");
  });
  it("legal identity is snapshotted at invoice creation", () => {
    let w = approved();
    w = applyAction(w, {
      type: "financeConfig",
      value: { ...w.finance.config, entity: "Training entity A", verified: true },
    });
    w = applyAction(w, {
      type: "invoiceCreate",
      quoteId: first(w.quotes).id,
      bookingId: "",
      kind: "Pro forma",
    });
    w = applyAction(w, {
      type: "financeConfig",
      value: { ...w.finance.config, entity: "Training entity B" },
    });
    expect(first(w.finance.invoices).issuer.entity).toBe("Training entity A");
  });
});
