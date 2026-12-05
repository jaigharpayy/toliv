import { addNights, nights } from "@/features/explore/inventory";
import {
  availabilityError,
  blankEnquiry,
  days,
  durationError,
  id,
  today,
  validDate,
  type Workspace,
  type Quote,
  type Filters,
} from "./model";
import {
  pricingSchema,
  lineSchema,
  paymentSchema,
  emptyFinance,
  type Pricing,
  type Line,
  type Snapshot,
  type Invoice,
  type Payment,
  type Finance,
} from "./finance-schema";
export * from "./finance-schema";
export function money(value: string | number): number {
  const s = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s))
    throw new Error("Use non-negative INR with at most two decimal places.");
  const [whole, fraction = ""] = s.split(".");
  const result = BigInt(whole ?? "0") * 100n + BigInt(fraction.padEnd(2, "0"));
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Amount is too large.");
  return Number(result);
}
export const inr = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value / 100);
function safe(value: number) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new Error("Use valid integer paise amounts.");
  return value;
}
function ratio(n: number, a: number, b: number) {
  return Number((BigInt(n) * BigInt(a) + BigInt(Math.floor(b / 2))) / BigInt(b));
}
export function totals(lines: Line[], discount: number, deposit: number, token: number) {
  if (!lines.length) throw new Error("Add at least one charge line.");
  safe(discount);
  safe(deposit);
  safe(token);
  const parsed = lines.map((l) => lineSchema.parse(l));
  const amounts = parsed.map((l) => safe(l.unitPaise * l.quantity));
  const gross = safe(amounts.reduce((a, b) => a + b, 0));
  if (discount > gross) throw new Error("Discount cannot exceed charges or consume deposit.");
  let left = discount;
  const discounted = amounts.map((amount, index) => {
    const d =
      index === amounts.length - 1
        ? left
        : Math.min(left, gross ? Number((BigInt(discount) * BigInt(amount)) / BigInt(gross)) : 0);
    left -= d;
    return amount - d;
  });
  let net = 0,
    tax = 0;
  const details = parsed.map((line, i) => {
    const amount = discounted[i] ?? 0;
    const t = line.inclusive
      ? ratio(amount, line.taxBps, 10000 + line.taxBps)
      : ratio(amount, line.taxBps, 10000);
    const n = line.inclusive ? amount - t : amount;
    net = safe(net + n);
    tax = safe(tax + t);
    return { net: n, tax: t, total: n + t };
  });
  const charges = safe(net + tax),
    total = safe(charges + deposit);
  if (token > total) throw new Error("Booking token cannot exceed total including deposit.");
  return { net, tax, charges, total, balance: total - token, details };
}
export function expiryMs(ist: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(ist) ? Date.parse(`${ist}:00+05:30`) : NaN;
}
export function quoteStatus(q: Quote, now = Date.now()) {
  if (!q.finance) return q.approved ? "Approved" : "Draft";
  if (q.finance.status === "Superseded") return "Superseded";
  if (expiryMs(q.finance.expiryIST) <= now) return "Expired";
  return q.finance.status;
}
export const blankPricing = (unitId: string): Pricing => ({
  id: id("pricing"),
  unitId,
  from: today(),
  to: addNights(today(), 28),
  kind: "Base",
  nightly: null,
  packages: {},
  deposit: 0,
  maintenance: 0,
  food: 0,
  fees: 0,
  maxDiscount: 0,
  source: "",
  approved: false,
  validUntil: addNights(today(), 28),
  archived: false,
  created: new Date().toISOString(),
});
const priority = { Base: 0, Weekday: 1, Weekend: 2, Seasonal: 3 };
export function applicable(r: Pricing, date: string) {
  const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
  return (
    r.from <= date &&
    r.to > date &&
    (r.kind === "Base" || r.kind === "Seasonal" || r.kind === (weekend ? "Weekend" : "Weekday"))
  );
}
export function rateAt(w: Workspace, unitId: string, date: string, approvedOnly = true) {
  return w.finance.pricing
    .filter(
      (r) =>
        r.unitId === unitId &&
        !r.archived &&
        (!approvedOnly || r.approved) &&
        r.validUntil >= today() &&
        applicable(r, date),
    )
    .sort((a, b) => priority[b.kind] - priority[a.kind])[0];
}
export function priceStay(
  w: Workspace,
  unitId: string,
  from: string,
  to: string,
  quantity: number,
  basis: Snapshot["basis"],
  custom: number | null = null,
) {
  const err = durationError(from, to);
  if (err) throw new Error(err);
  if (!Number.isInteger(quantity) || quantity < 1)
    throw new Error("Quantity must be a positive whole number.");
  const used: Pricing[] = [];
  let rent = 0;
  const count = nights(from, to);
  if (basis === "Package") {
    const base = w.finance.pricing.find(
      (r) =>
        r.unitId === unitId &&
        !r.archived &&
        r.approved &&
        r.kind === "Base" &&
        r.from <= from &&
        r.to >= to &&
        r.validUntil >= today() &&
        r.packages[String(count)] !== undefined,
    );
    if (!base) throw new Error("No approved package covers the complete stay.");
    used.push(base);
    rent = (base.packages[String(count)] ?? 0) * quantity;
  } else {
    for (const date of days(from, to)) {
      const r = rateAt(w, unitId, date);
      if (!r || r.nightly === null) throw new Error(`Approved rate unknown on ${date}.`);
      if (!used.some((x) => x.id === r.id)) used.push(r);
      rent += r.nightly * quantity;
    }
    if (basis === "Custom") {
      if (custom === null) throw new Error("Enter an explicitly approved custom stay price.");
      rent = custom * quantity;
    }
  }
  const base =
    w.finance.pricing.find(
      (r) =>
        r.unitId === unitId &&
        !r.archived &&
        r.approved &&
        r.kind === "Base" &&
        r.from <= from &&
        r.to >= to &&
        r.validUntil >= today(),
    ) ?? used[0];
  if (!base) throw new Error("Pricing coverage unknown.");
  return {
    rent: safe(rent),
    pricing: structuredClone(used),
    deposit: base.deposit * quantity,
    maintenance: base.maintenance * quantity,
    food: base.food * quantity,
    fees: base.fees * quantity,
    maxDiscount: base.maxDiscount * quantity,
  };
}
export interface QuoteInput {
  enquiryId: string;
  unitId: string;
  from: string;
  count: number;
  guests: number;
  quantity: number;
  alias: string;
  basis: Snapshot["basis"];
  custom: number | null;
  customReason: string;
  customApproved: boolean;
  lines: Line[];
  discount: number;
  deposit: number;
  token: number;
  expiryIST: string;
  terms: string;
  previousId: string;
}
export function validateFinanceQuote(w: Workspace, q: Quote) {
  const f = q.finance;
  if (!f) return "Finance snapshot missing.";
  if (["Superseded", "Expired"].includes(quoteStatus(q))) return "Quote is expired or superseded.";
  const e = w.enquiries.find((e) => e.id === q.enquiryId && !e.archived);
  if (!e || !["Qualified", "Quote", "Follow-up"].includes(e.stage))
    return "Qualify the enquiry before quoting.";
  if (e.from !== q.from || e.to !== q.to) return "Quote dates must match the editable enquiry.";
  const unit = w.units.find((u) => u.id === q.unitId && !u.archived);
  if (!unit || unit.propertyId !== e.propertyId || unit.roomType !== e.room)
    return "Choose a matching property and room.";
  const availability = availabilityError(w, q.unitId, q.from, q.to, q.quantity);
  if (availability) return availability;
  if (!f.terms.trim())
    return "Write explicit applicable terms, or state that terms remain unknown.";
  if (!Number.isFinite(expiryMs(f.expiryIST)) || expiryMs(f.expiryIST) <= Date.now())
    return "Choose a future expiry date and time IST.";
  if (f.basis === "Custom" && (!f.customApproved || !f.customReason.trim()))
    return "Custom pricing requires explicit local approval and reason.";
  for (const date of days(q.from, q.to)) {
    if (!f.pricing.some((r) => r.approved && r.from <= date && r.to > date))
      return `Approved snapshot coverage missing on ${date}.`;
  }
  try {
    const t = totals(f.lines, f.discount, f.deposit, f.token);
    if (
      ["net", "tax", "charges", "total", "balance"].some(
        (k) => t[k as keyof typeof t] !== f[k as keyof Snapshot],
      ) ||
      q.total !== f.total / 100 ||
      q.deposit !== f.deposit / 100
    )
      return "Quote arithmetic mismatch.";
  } catch (e) {
    return e instanceof Error ? e.message : "Invalid amounts.";
  }
  return "";
}
export type FinanceAction =
  | { type: "pricing"; values: Pricing[]; replace: boolean }
  | { type: "financeQuote"; value: QuoteInput }
  | { type: "shareQuote"; id: string }
  | { type: "invoiceCreate"; quoteId: string; bookingId: string; kind: Invoice["kind"] }
  | { type: "invoiceEdit"; value: Invoice }
  | { type: "invoiceIssue"; id: string }
  | { type: "invoiceVoid"; id: string; reason: string }
  | { type: "payment"; value: Omit<Payment, "id" | "number"> }
  | { type: "credit"; invoiceId: string; amount: number; reason: string }
  | { type: "financeConfig"; value: Finance["config"] };
export function isFinanceAction(action: { type: string }): action is FinanceAction {
  return [
    "pricing",
    "financeQuote",
    "shareQuote",
    "invoiceCreate",
    "invoiceEdit",
    "invoiceIssue",
    "invoiceVoid",
    "payment",
    "credit",
    "financeConfig",
  ].includes(action.type);
}
function number(prefix: string, count: number) {
  return `TR-${prefix}-${String(count).padStart(5, "0")}`;
}
function synthetic(value: string) {
  if (
    /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(value) ||
    /\+?\d[\d ()-]{8,}\d/.test(value.replace(/\d{4}-\d{2}-\d{2}/g, "")) ||
    /https?:\/\//i.test(value)
  )
    throw new Error("Use synthetic text only; no phone, email or live payment links.");
}
export function invoiceLedger(w: Workspace, i: Invoice) {
  const credit = w.finance.credits
    .filter((c) => c.invoiceId === i.id)
    .reduce((s, c) => s + c.amount, 0);
  const payments = w.finance.payments.filter((p) => p.invoiceId === i.id);
  const paid = payments.reduce((s, p) => s + (p.kind === "Refund" ? -p.charges : p.charges), 0);
  const held = payments.reduce((s, p) => s + (p.kind === "Refund" ? -p.deposit : p.deposit), 0);
  const adjusted = i.void ? 0 : i.snapshot.charges - credit;
  const chargeBalance = Math.max(0, adjusted - paid);
  const depositCollected = payments
    .filter((p) => p.kind === "Collection")
    .reduce((s, p) => s + p.deposit, 0);
  const depositBalance = i.void ? 0 : Math.max(0, i.snapshot.deposit - depositCollected);
  const balance = chargeBalance + depositBalance;
  const status = i.void
    ? "Void"
    : !i.issued
      ? "Draft"
      : balance === 0
        ? "Paid"
        : i.due < today()
          ? "Overdue"
          : paid + held > 0
            ? "Part-paid"
            : "Issued";
  return { credit, paid, held, adjusted, chargeBalance, depositBalance, balance, status };
}
export function applyFinance(w: Workspace, a: FinanceAction): string {
  const f = w.finance;
  switch (a.type) {
    case "pricing": {
      if (!a.values.length) throw new Error("Select units for pricing.");
      for (const raw of a.values) {
        const r = pricingSchema.parse(raw);
        if (
          !w.units.some((u) => u.id === r.unitId && !u.archived) ||
          !validDate(r.from) ||
          !validDate(r.to) ||
          r.to <= r.from ||
          !validDate(r.validUntil) ||
          !r.source.trim()
        )
          throw new Error("Pricing needs active inventory, valid dates, validity and source.");
        synthetic(r.source);
        if (Object.keys(r.packages).some((k) => !["5", "7", "14", "21", "28"].includes(k)))
          throw new Error("Packages support 5/7/14/21/28 nights only.");
        if (r.kind !== "Base" && Object.keys(r.packages).length)
          throw new Error("Packages belong to the base rule.");
        if (f.pricing.some((x) => x.id === r.id))
          throw new Error("Pricing history is immutable. Save a new revision.");
        const conflicts = f.pricing.filter(
          (x) =>
            x.unitId === r.unitId &&
            x.kind === r.kind &&
            !x.archived &&
            x.from < r.to &&
            x.to > r.from,
        );
        if (conflicts.length && !a.replace)
          throw new Error("Overlapping pricing rule. Confirm replacement in the preview.");
        for (const c of conflicts) c.archived = true;
        f.pricing.push(r);
      }
      return a.values.map((r) => r.unitId).join(",");
    }
    case "financeQuote": {
      const input = a.value;
      synthetic(
        [input.alias, input.terms, input.customReason, ...input.lines.map((l) => l.label)].join(
          "\n",
        ),
      );
      const to = addNights(input.from, input.count);
      const availability = availabilityError(w, input.unitId, input.from, to, input.quantity);
      if (availability) throw new Error(availability);
      const unit = w.units.find((u) => u.id === input.unitId);
      const property = w.properties.find((p) => p.id === unit?.propertyId);
      if (!unit || !property) throw new Error("Select a property and room.");
      let e = w.enquiries.find((e) => e.id === input.enquiryId && !e.archived);
      if (!e) {
        if (!input.alias.trim()) throw new Error("Enter a synthetic customer alias.");
        e = {
          ...blankEnquiry(),
          alias: input.alias,
          propertyId: property.id,
          area: property.locality,
          room: unit.roomType,
          from: input.from,
          to,
          guests: input.guests,
          consent: "Recorded",
          stage: "Qualified",
          channel: "Inventory quick quote",
        };
        w.enquiries.push(e);
      } else if (
        e.propertyId !== property.id ||
        e.room !== unit.roomType ||
        e.from !== input.from ||
        e.to !== to
      )
        throw new Error(
          "Linked enquiry property, room and dates must match. Edit the enquiry first.",
        );
      const priced = priceStay(
        w,
        unit.id,
        input.from,
        to,
        input.quantity,
        input.basis,
        input.custom,
      );
      if (input.discount > priced.maxDiscount)
        throw new Error("Discount exceeds approved pricing limit.");
      const rentLine = input.lines[0];
      if (!rentLine || rentLine.unitPaise * rentLine.quantity !== priced.rent)
        throw new Error("Rent must match the approved pricing basis.");
      const t = totals(input.lines, input.discount, input.deposit, input.token);
      let previous: Quote | undefined;
      if (input.previousId) {
        previous = w.quotes.find((q) => q.id === input.previousId && q.enquiryId === e?.id);
        if (!previous) throw new Error("Previous quote version not found.");
        if (w.bookings.some((b) => b.quoteId === previous?.id && b.status !== "Cancelled"))
          throw new Error(
            "A reserved quote cannot be superseded. Create an explicit amendment separately.",
          );
      }
      const version =
        1 + Math.max(0, ...w.quotes.filter((q) => q.enquiryId === e?.id).map((q) => q.version));
      const snapshot: Snapshot = {
        number: previous?.finance?.number ?? number("Q", f.nextQuote++),
        status: "Draft",
        alias: e.alias,
        propertyId: property.id,
        propertyName: property.name,
        zone: property.zone,
        room: unit.roomType,
        guests: input.guests,
        basis: input.basis,
        pricing: priced.pricing,
        lines: structuredClone(input.lines),
        discount: input.discount,
        deposit: input.deposit,
        token: input.token,
        expiryIST: input.expiryIST,
        terms: input.terms,
        customReason: input.customReason,
        customApproved: input.customApproved,
        paymentInstruction: f.config.paymentVerified ? f.config.paymentInstruction : "",
        net: t.net,
        tax: t.tax,
        charges: t.charges,
        total: t.total,
        balance: t.balance,
      };
      const q: Quote = {
        id: id("quote"),
        archived: false,
        enquiryId: e.id,
        unitId: unit.id,
        rateId: priced.pricing[0]?.id ?? "",
        from: input.from,
        to,
        quantity: input.quantity,
        rent: priced.rent / 100,
        deposit: input.deposit / 100,
        maintenance: 0,
        fees: 0,
        discount: input.discount / 100,
        total: t.total / 100,
        expiry: input.expiryIST.slice(0, 10),
        cancellation: input.terms,
        extension: input.terms,
        version,
        approved: false,
        created: today(),
        finance: snapshot,
      };
      const error = validateFinanceQuote(w, q);
      if (error) throw new Error(error);
      if (previous?.finance) {
        previous.finance.status = "Superseded";
        previous.approved = false;
      }
      w.quotes.push(q);
      e.stage = "Quote";
      return q.id;
    }
    case "shareQuote": {
      const q = w.quotes.find((q) => q.id === a.id);
      if (!q?.finance || !q.approved || quoteStatus(q) !== "Approved")
        throw new Error("Only an approved, unexpired quote can be manually marked shared.");
      q.finance.status = "Shared";
      return q.id;
    }
    case "invoiceCreate": {
      const q = w.quotes.find((q) => q.id === a.quoteId && !q.archived);
      if (!q?.approved || !q.finance || !["Approved", "Shared"].includes(quoteStatus(q)))
        throw new Error(
          "Select an approved unexpired finance quote. Legacy quotes need a finance version.",
        );
      const b = w.bookings.find(
        (b) =>
          b.id === a.bookingId &&
          b.quoteId === q.id &&
          !b.archived &&
          ["Confirmed", "Checked-in", "Checked-out"].includes(b.status),
      );
      if (a.kind === "Invoice" && !b)
        throw new Error("Invoice requires an explicitly confirmed reservation.");
      if (f.invoices.some((i) => i.quoteId === q.id && i.kind === a.kind && !i.void))
        throw new Error("A non-void document already exists for this quote.");
      const i: Invoice = {
        id: id("invoice"),
        number: "",
        kind: a.kind,
        quoteId: q.id,
        bookingId: b?.id ?? "",
        date: today(),
        due: today(),
        issued: false,
        void: false,
        reason: "",
        issuer: {
          entity: f.config.entity,
          gstin: f.config.gstin,
          address: f.config.address,
          verified: f.config.verified,
        },
        snapshot: structuredClone(q.finance),
        created: new Date().toISOString(),
      };
      f.invoices.push(i);
      return i.id;
    }
    case "invoiceEdit": {
      const i = f.invoices.find((i) => i.id === a.value.id);
      if (!i || i.issued || i.void)
        throw new Error("Issued documents are immutable; use a credit note or void reason.");
      if (
        a.value.quoteId !== i.quoteId ||
        a.value.bookingId !== i.bookingId ||
        a.value.kind !== i.kind ||
        a.value.number !== i.number
      )
        throw new Error("Document identity cannot change.");
      if (!validDate(a.value.date) || !validDate(a.value.due) || a.value.due < a.value.date)
        throw new Error("Valid invoice and due dates required.");
      synthetic(a.value.snapshot.lines.map((l) => l.label).join("\n"));
      const t = totals(
        a.value.snapshot.lines,
        a.value.snapshot.discount,
        a.value.snapshot.deposit,
        a.value.snapshot.token,
      );
      i.date = a.value.date;
      i.due = a.value.due;
      i.snapshot = {
        ...structuredClone(i.snapshot),
        lines: structuredClone(a.value.snapshot.lines),
        discount: a.value.snapshot.discount,
        deposit: a.value.snapshot.deposit,
        token: a.value.snapshot.token,
        net: t.net,
        tax: t.tax,
        charges: t.charges,
        total: t.total,
        balance: t.balance,
      };
      return i.id;
    }
    case "invoiceIssue": {
      const i = f.invoices.find((i) => i.id === a.id);
      if (!i || i.issued || i.void) throw new Error("Select an unissued draft.");
      if (!validDate(i.date) || !validDate(i.due) || i.due < i.date)
        throw new Error("Valid invoice and due dates required.");
      if (
        i.kind === "Invoice" &&
        !w.bookings.some((b) => b.id === i.bookingId && b.status !== "Cancelled")
      )
        throw new Error("Reservation must remain confirmed before issue.");
      i.number =
        i.kind === "Invoice" ? number("INV", f.nextInvoice++) : number("PF", f.nextProforma++);
      i.issued = true;
      return i.id;
    }
    case "invoiceVoid": {
      const i = f.invoices.find((i) => i.id === a.id);
      if (!i || i.void || !a.reason.trim())
        throw new Error("A cancellation / void reason is required.");
      synthetic(a.reason);
      const ledger = invoiceLedger(w, i);
      if (ledger.paid || ledger.held)
        throw new Error("Record charge credits and refunds / deposit return before voiding.");
      i.void = true;
      i.reason = a.reason;
      return i.id;
    }
    case "payment": {
      const p = a.value;
      safe(p.charges);
      safe(p.deposit);
      if (
        !validDate(p.date) ||
        p.date > today() ||
        p.charges + p.deposit <= 0 ||
        !p.reference.trim()
      )
        throw new Error("Record a positive collection/refund, date and synthetic reference.");
      synthetic(p.reference + "\n" + p.reason);
      const i = f.invoices.find((i) => i.id === p.invoiceId);
      if (!i || !i.issued || i.void || i.kind !== "Invoice")
        throw new Error("Collections require an issued non-void invoice, not pro forma.");
      const l = invoiceLedger(w, i);
      if (p.kind === "Collection" && (p.charges > l.chargeBalance || p.deposit > l.depositBalance))
        throw new Error("Overpayment: charge or deposit allocation exceeds balance.");
      if (p.kind === "Refund") {
        if (!p.reason.trim()) throw new Error("Refund reason required.");
        if (p.deposit > l.held || p.charges > Math.max(0, l.paid - l.adjusted))
          throw new Error("Refund exceeds held deposit or credited collected charges.");
      }
      const record: Payment = {
        ...p,
        id: id("payment"),
        number: number(p.kind === "Refund" ? "REF" : "RCPT", f.nextReceipt++),
      };
      f.payments.push(paymentSchema.parse(record));
      return record.id;
    }
    case "credit": {
      const i = f.invoices.find((i) => i.id === a.invoiceId);
      safe(a.amount);
      if (
        !i ||
        !i.issued ||
        i.void ||
        i.kind !== "Invoice" ||
        !a.reason.trim() ||
        a.amount <= 0 ||
        a.amount > invoiceLedger(w, i).adjusted
      )
        throw new Error("Credit needs issued invoice, positive amount within charges and reason.");
      synthetic(a.reason);
      f.credits.push({
        id: id("credit"),
        number: number("CN", f.nextCredit++),
        invoiceId: i.id,
        amount: a.amount,
        reason: a.reason,
        date: today(),
      });
      return i.id;
    }
    case "financeConfig": {
      synthetic(a.value.entity + "\n" + a.value.address + "\n" + a.value.paymentInstruction);
      if (a.value.verified && !a.value.entity.trim())
        throw new Error("Supply a synthetic legal entity before verification.");
      if (a.value.gstin && !a.value.verified)
        throw new Error("Tax identity requires explicit staff verification (training only).");
      if (a.value.paymentVerified && !a.value.paymentInstruction.trim())
        throw new Error("Enter explicit verified training payment instructions.");
      f.config = { ...a.value };
      return "finance-config";
    }
  }
}
export function migrateFinance(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const v = raw as Record<string, unknown>;
  if (v["version"] !== 1) return raw;
  if (v["finance"]) return raw;
  const f = emptyFinance();
  const rates = Array.isArray(v["rates"]) ? v["rates"] : [];
  for (const rawRate of rates) {
    const r = rawRate as Record<string, unknown>;
    if (typeof r["nightly"] !== "number" || typeof r["unitId"] !== "string") continue;
    f.pricing.push({
      ...blankPricing(r["unitId"]),
      id: String(r["id"]),
      from: String(r["from"]),
      to: String(r["to"]),
      nightly: money(r["nightly"].toFixed(2)),
      approved: r["approved"] === true,
      source: String(r["source"]),
      validUntil: String(r["to"]),
    });
  }
  return { ...v, finance: f };
}
export function financeInvoices(w: Workspace, f: Filters, status = "") {
  return w.finance.invoices.filter((i) => {
    const s = i.snapshot;
    return (
      (!f.property || s.propertyId === f.property) &&
      (!f.zone || s.zone === f.zone) &&
      (!f.from || i.date >= f.from) &&
      (!f.to || i.date <= f.to) &&
      (!status || invoiceLedger(w, i).status === status) &&
      `${i.number} ${s.alias} ${s.propertyName}`.toLowerCase().includes(f.query.toLowerCase())
    );
  });
}
export function financeMetrics(w: Workspace, f: Filters) {
  const invoices = financeInvoices(w, f).filter((i) => i.issued && !i.void && i.kind === "Invoice");
  const ledgers = invoices.map((i) => invoiceLedger(w, i));
  const ids = new Set(invoices.map((i) => i.id));
  return {
    count: invoices.length,
    receivables: ledgers.reduce((s, l) => s + l.chargeBalance, 0),
    collection: ledgers.reduce((s, l) => s + l.paid, 0),
    deposit: ledgers.reduce((s, l) => s + l.held, 0),
    expected: ledgers.reduce((s, l) => s + l.adjusted, 0),
    due: invoices.filter((i) => invoiceLedger(w, i).balance > 0 && i.due <= today()).length,
    expiring: w.quotes.filter(
      (q) =>
        q.finance &&
        q.approved &&
        ["Approved", "Shared"].includes(quoteStatus(q)) &&
        expiryMs(q.finance.expiryIST) < Date.now() + 86400000 &&
        (!f.property || q.finance.propertyId === f.property) &&
        (!f.zone || q.finance.zone === f.zone) &&
        (!f.from || q.created >= f.from) &&
        (!f.to || q.created <= f.to) &&
        `${q.finance.number} ${q.finance.alias}`.toLowerCase().includes(f.query.toLowerCase()),
    ).length,
    collections: w.finance.payments.filter((p) => ids.has(p.invoiceId)).length,
  };
}
export function financeCsv(w: Workspace, f: Filters, status = "") {
  const rows = [
    [
      "Training document",
      "Kind",
      "Alias",
      "Property",
      "Zone",
      "Date",
      "Status",
      "Charge paise",
      "Tax paise",
      "Deposit paise",
      "Collected charge paise",
      "Held deposit paise",
      "Balance paise",
    ],
    ...financeInvoices(w, f, status).map((i) => {
      const l = invoiceLedger(w, i);
      return [
        i.number || "Draft",
        i.kind,
        i.snapshot.alias,
        i.snapshot.propertyName,
        i.snapshot.zone,
        i.date,
        l.status,
        i.snapshot.charges,
        i.snapshot.tax,
        i.snapshot.deposit,
        l.paid,
        l.held,
        l.balance,
      ];
    }),
  ];
  return rows
    .map((row) =>
      row
        .map((value) => {
          const s = String(value);
          return '"' + (/^[\s]*[=+@-]|^[\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
export function quoteMessage(q: Quote) {
  const s = q.finance;
  if (!s)
    return `TRAINING DOCUMENT\nLegacy quotation v${q.version}\nTotal ${inr(money(q.total.toFixed(2)))}`;
  return `GHARPAYY — TRAINING QUOTATION (not an actual offer)\n${s.number} / v${q.version} · ${quoteStatus(q)}\nCustomer alias: ${s.alias}\nProperty: ${s.propertyName}\nRoom: ${s.room}\nDates: ${q.from} → ${q.to} (${nights(q.from, q.to)} nights)\nGuests: ${s.guests} · units: ${q.quantity}\nBasis: ${s.basis}\n${s.lines.map((l) => `${l.label}: ${l.quantity} × ${inr(l.unitPaise)} · tax ${l.taxBps / 100}% ${l.inclusive ? "inclusive" : "exclusive"}`).join("\n")}\nDiscount: ${inr(s.discount)}\nStay charges: ${inr(s.charges)} (tax ${inr(s.tax)})\nRefundable deposit: ${inr(s.deposit)}\nTotal: ${inr(s.total)}\nToken requested (not collected): ${inr(s.token)}\nBalance after token: ${inr(s.balance)}\nValid until: ${s.expiryIST.replace("T", " ")} IST\nTerms: ${s.terms}${s.paymentInstruction ? "\nTraining instructions: " + s.paymentInstruction : ""}`;
}
export const trainingShare = (message: string) =>
  `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
