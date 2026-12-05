import { Input } from '@/components/ui/input';
import { budgetBases, budgetChoices, budgetError, dailyBudgetText, estimatedTotal, type BudgetPreference } from './budget';

export function BudgetFields({ value, onChange, nights, idPrefix = 'budget', showTotal = true, showError = true }: { value: BudgetPreference; onChange: (v: BudgetPreference) => void; nights?: number | undefined; idPrefix?: string; showTotal?: boolean; showError?: boolean }) {
  const error = budgetError(value);
  const est = nights && value.band && value.band !== 'flexible' ? estimatedTotal(value, nights) : null;
  return (
    <fieldset className="budget-fields">
      <legend className="field-label">Daily budget preference (optional)</legend>
      <label className="field-label" htmlFor={`${idPrefix}-band`}>Budget per night<select id={`${idPrefix}-band`} value={value.band} onChange={e => onChange({ ...value, band: e.target.value, custom: e.target.value === 'custom' ? value.custom : '' })}><option value="">No preference</option>{budgetChoices.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      {value.band === 'custom' && <label className="field-label" htmlFor={`${idPrefix}-custom`}>Custom daily budget (₹)<Input id={`${idPrefix}-custom`} type="number" inputMode="numeric" min={100} step={1} value={value.custom} onChange={e => onChange({ ...value, custom: e.target.value })} /></label>}
      {value.band && value.band !== 'flexible' && <label className="field-label" htmlFor={`${idPrefix}-basis`}>Budget applies to<select id={`${idPrefix}-basis`} value={value.basis || 'per-unit'} onChange={e => onChange({ ...value, basis: e.target.value })}>{budgetBases.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}</select></label>}
      {showTotal && <label className="field-label" htmlFor={`${idPrefix}-total`}>Total budget for the stay (₹, optional)<Input id={`${idPrefix}-total`} type="number" inputMode="numeric" min={0} value={value.total} onChange={e => onChange({ ...value, total: e.target.value })} /></label>}
      {showError && error ? <p className="validation-error" role="alert">{error}</p> : <p className="fine-print" aria-live="polite">{est ? `${dailyBudgetText(value)} · estimated ${est.label}. ` : ''}A preference only — not a quote, price or availability.</p>}
    </fieldset>
  );
}
