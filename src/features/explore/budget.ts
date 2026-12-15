const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Structured per-night budget preference. A preference is never a quote, a price or a filter.
export const budgetBands = [
  { id: "below-600", label: "Below ₹600", min: 0, max: 600 },
  { id: "600-800", label: "₹600–800", min: 600, max: 800 },
  { id: "800-1000", label: "₹800–1,000", min: 800, max: 1000 },
  { id: "1000-1200", label: "₹1,000–1,200", min: 1000, max: 1200 },
  { id: "above-1200", label: "Above ₹1,200", min: 1200, max: null },
] as const;
export const budgetChoices = [
  ...budgetBands.map((b) => ({ id: b.id as string, label: b.label })),
  { id: "flexible", label: "Flexible / not sure" },
  { id: "custom", label: "Custom daily budget" },
];
export const budgetBases = [
  { id: "per-unit", label: "Per room / bed, per night" },
  { id: "group", label: "Total for the whole group, per night" },
] as const;
export type BudgetBasis = (typeof budgetBases)[number]["id"];
export interface BudgetPreference {
  band: string;
  basis: string;
  custom: string;
  total: string;
  flexible?: boolean;
}
export const emptyBudget: BudgetPreference = { band: "", basis: "", custom: "", total: "" };
export const customBudgetLimits = { min: 100, max: 50000 } as const;

/** Lower bound inclusive, upper bound exclusive; the final band has no upper bound. */
export function bandForAmount(amount: number) {
  if (!Number.isFinite(amount) || amount < 0) return undefined;
  return budgetBands.find((b) => amount >= b.min && (b.max === null || amount < b.max));
}
export function dailyRange(
  p: Pick<BudgetPreference, "band" | "custom">,
): { min: number; max: number | null } | null {
  if (p.band === "custom") {
    const n = Number(p.custom);
    return Number.isInteger(n) && p.custom.trim() ? { min: n, max: n } : null;
  }
  const band = budgetBands.find((b) => b.id === p.band);
  return band ? { min: band.min, max: band.max } : null;
}
export function budgetError(p: BudgetPreference) {
  if (p.band && !budgetChoices.some((c) => c.id === p.band))
    return "Choose a listed daily budget band.";
  if (p.band === "custom") {
    const text = p.custom.trim();
    const n = Number(text);
    if (!text) return "Enter your custom daily budget in ₹.";
    if (!/^\d+$/.test(text) || n < customBudgetLimits.min || n > customBudgetLimits.max)
      return `Enter a whole daily amount between ${money(customBudgetLimits.min)} and ${money(customBudgetLimits.max)}.`;
  }
  if (
    p.band &&
    !["flexible", ""].includes(p.band) &&
    p.basis &&
    !budgetBases.some((b) => b.id === p.basis)
  )
    return "Choose whether the budget is per room/bed or for the whole group.";
  if (p.total.trim() && !/^\d+$/.test(p.total.trim()))
    return "Enter the optional total budget as a whole, non-negative ₹ amount.";
  return "";
}
const fmtRange = (min: number, max: number | null) =>
  max === null
    ? `${money(min)}+`
    : min === max
      ? money(min)
      : min === 0
        ? `under ${money(max)}`
        : `${money(min)}–${money(max)}`;
/** Estimated total = daily range × nights. Per-unit budgets multiply only by an explicit unit count. */
export function estimatedTotal(p: BudgetPreference, count: number, units?: number) {
  const range = dailyRange(p);
  if (!range || !Number.isInteger(count) || count < 1) return null;
  const basis = (p.basis || "per-unit") as BudgetBasis;
  const factor =
    basis === "group"
      ? count
      : Number.isInteger(units) && (units ?? 0) > 0
        ? count * (units as number)
        : count;
  const perUnit = basis === "per-unit" && !(Number.isInteger(units) && (units ?? 0) > 0);
  return {
    min: range.min * factor,
    max: range.max === null ? null : range.max * factor,
    perUnit,
    label: `${fmtRange(range.min * factor, range.max === null ? null : range.max * factor)}${perUnit ? " per room/bed" : ""} for ${count} nights`,
  };
}
export function dailyBudgetText(p: BudgetPreference) {
  if (p.band === "flexible") return "Flexible / not sure";
  const range = dailyRange(p);
  if (!range) return "";
  const basis =
    budgetBases.find((b) => b.id === (p.basis || "per-unit"))?.label.toLowerCase() ?? "";
  return `${fmtRange(range.min, range.max)} ${basis}${p.flexible ? " (flexible)" : ""}`;
}
export function readBudget(raw: Record<string, unknown>): BudgetPreference {
  const s = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).slice(0, 12) : "");
  const band = budgetChoices.some((c) => c.id === s("band")) ? s("band") : "";
  return {
    band,
    basis: budgetBases.some((b) => b.id === s("basis")) ? s("basis") : "",
    custom: band === "custom" ? s("daily") : "",
    total: "",
  };
}
