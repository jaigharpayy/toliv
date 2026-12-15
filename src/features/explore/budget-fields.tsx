import type { ReactNode } from "react";
import { IndianRupee, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "./zone-select";
import {
  budgetBases,
  budgetChoices,
  budgetError,
  dailyBudgetText,
  estimatedTotal,
  type BudgetPreference,
} from "./budget";

export function BudgetFields({
  value,
  onChange,
  nights,
  guests = 1,
  units,
  idPrefix = "budget",
  showTotal = true,
  showError = true,
  icon,
  modern = false,
}: {
  value: BudgetPreference;
  onChange: (v: BudgetPreference) => void;
  nights?: number | undefined;
  guests?: number;
  units?: number | undefined;
  idPrefix?: string;
  showTotal?: boolean;
  showError?: boolean;
  icon?: ReactNode;
  /** Render the band/basis pickers with the shared OptionSelect dropdown (property details form). */
  modern?: boolean;
}) {
  const error = budgetError(value);
  const validUnits =
    typeof units === "number" && Number.isInteger(units) && units > 0 ? units : undefined;
  const est =
    nights && value.band && value.band !== "flexible"
      ? estimatedTotal(value, nights, validUnits)
      : null;
  const multiGuest = Number.isInteger(guests) && guests > 1;
  const basis = value.basis || "per-unit";

  return (
    <fieldset className="budget-fields" aria-label="Budget per night (optional)">
      <OptionSelect
        label="Budget per night (optional)"
        icon={IndianRupee}
        options={["No preference", ...budgetChoices.map((c) => c.label)]}
        value={
          value.band
            ? (budgetChoices.find((c) => c.id === value.band)?.label ?? "No preference")
            : "No preference"
        }
        onChange={(label) => {
          const band =
            label === "No preference"
              ? ""
              : (budgetChoices.find((c) => c.label === label)?.id ?? "");
          onChange({ ...value, band, custom: band === "custom" ? value.custom : "" });
        }}
      />
      {value.band === "custom" && (
        <label className="field-label" htmlFor={`${idPrefix}-custom`}>
          Custom daily budget (₹)
          <Input
            id={`${idPrefix}-custom`}
            data-field="budget-custom"
            type="number"
            inputMode="numeric"
            min={100}
            step={1}
            value={value.custom}
            aria-invalid={Boolean(showError && error)}
            onChange={(e) => onChange({ ...value, custom: e.target.value })}
          />
        </label>
      )}
      {value.band && value.band !== "flexible" && (
        <OptionSelect
          label="Budget applies to"
          icon={Users}
          options={budgetBases.map((b) => b.label)}
          value={budgetBases.find((b) => b.id === basis)?.label ?? budgetBases[0].label}
          onChange={(label) =>
            onChange({
              ...value,
              basis: budgetBases.find((b) => b.label === label)?.id ?? "per-unit",
            })
          }
        />
      )}
      {multiGuest && (
        <p className="fine-print">
          {value.band && value.band !== "flexible"
            ? basis === "group"
              ? `Covers all ${guests} guests together, per night.`
              : `Covers per room / bed, per night (${guests} guests).`
            : `${guests} guests selected — choose per room / bed or total for the whole group if you pick a budget.`}
        </p>
      )}
      {showTotal && (
        <label className="field-label" htmlFor={`${idPrefix}-total`}>
          Total budget for the stay (₹, optional)
          <Input
            id={`${idPrefix}-total`}
            type="number"
            inputMode="numeric"
            min={0}
            value={value.total}
            onChange={(e) => onChange({ ...value, total: e.target.value })}
          />
        </label>
      )}
      {showError && error ? (
        <p className="validation-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="fine-print" aria-live="polite">
          {est ? `${dailyBudgetText(value)} · estimated ${est.label}. ` : ""}A preference only — not
          a quote, price or availability.
        </p>
      )}
    </fieldset>
  );
}
