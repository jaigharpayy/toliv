import { addNights, dateError, iso, money, officialContactUrl, stayConfig } from '@/features/explore/inventory';
import { amenityLists, depositError, depositText, type AmenitySelection } from '@/features/explore/amenities';
import { budgetError, dailyBudgetText, estimatedTotal, type BudgetPreference } from '@/features/explore/budget';

export const segments = ['Student', 'Working professional', 'Family', 'Other'] as const;
export const stayCategories = ['Girls / women-only', 'Boys / men-only', 'Co-living', 'Open to any'] as const;
export const accommodationTypes = ['Private room', 'Shared room', 'PG', 'Studio', '1 BHK', '2 BHK', '3 BHK / entire apartment', 'Serviced apartment', 'Open to any'] as const;
export const essentials = ['Food included', 'Kitchen access', 'Workspace', 'Wi-Fi', 'Privacy', 'Laundry', 'Accessibility needs', 'Family-friendly'] as const;
export const extraPurposes = [
  ['job-search', 'Job interview / job search'], ['work-visit', 'Visiting for work'], ['training-conference', 'Training or conference'],
  ['student-exams', 'Student / exams'], ['family-visit-short', 'Family visit'], ['medical-attendant', 'Accompanying someone for hospital visits'],
  ['shifting', 'Shifting homes'], ['project-internship', 'Project or internship'], ['remote-work', 'Remote work'], ['business-travel', 'Business travel'],
] as const;
export const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign'] as const;
export function safeUtm(raw: Record<string, unknown>) {
  const out: Partial<Record<typeof utmKeys[number], string>> = {};
  for (const key of utmKeys) { const v = raw[key]; if (typeof v === 'string' && /^[\w.\- ]{1,60}$/.test(v.trim()) && v.trim()) out[key] = v.trim(); }
  return out;
}
export interface Requirement {
  area: string; landmark: string; flexibleDates: boolean; from: string; nights: number; guests: number; purpose: string;
  segment: string; category: string; accommodation: string; budget: BudgetPreference; budgetFlexible: boolean;
  essentials: string[]; arrival: string; notes: string; units: string;
  amenities: AmenitySelection; lowDeposit: boolean; maxDeposit: string; meal: string; kitchen: string; laundry: string;
}
export const blankRequirement = (): Requirement => ({ area: '', landmark: '', flexibleDates: false, from: '', nights: 14, guests: 1, purpose: '', segment: '', category: '', accommodation: '', budget: { band: '', basis: 'per-unit', custom: '', total: '' }, budgetFlexible: false, essentials: [], arrival: '', notes: '', units: '', amenities: {}, lowDeposit: false, maxDeposit: '', meal: '', kitchen: '', laundry: '' });
export function requirementErrors(r: Requirement, today = iso(new Date())) {
  const e: Record<string, string> = {};
  if (!r.area) e['area'] = 'Choose an area, a landmark or “Other / not sure”.';
  if (!Number.isInteger(r.nights) || r.nights < stayConfig.minimumNights || r.nights > stayConfig.maximumNights) e['nights'] = `Choose a whole number of nights from ${stayConfig.minimumNights} to ${stayConfig.maximumNights}.`;
  else if (!r.flexibleDates) { const d = dateError(r.from, addNights(r.from, r.nights), stayConfig.minimumNights, today); if (d) e['from'] = r.from ? d : 'Choose an arrival date, or select “My dates are flexible”.'; }
  if (!Number.isInteger(r.guests) || r.guests < 1 || r.guests > 12) e['guests'] = 'Choose 1–12 guests.';
  if (!r.purpose) e['purpose'] = 'Choose what brings you to Bengaluru.';
  if (!r.budget.band) e['budget'] = 'Choose a daily budget or “Flexible / not sure”.'; else { const b = budgetError(r.budget); if (b) e['budget'] = b; }
  if (!r.category && !r.accommodation) e['stay'] = 'Choose a stay type, or “Open to any”.';
  if (r.units.trim() && !/^\d+$/.test(r.units.trim())) e['units'] = 'Enter the number of rooms/beds as a whole number.';
  const dep = depositError({ low: r.lowDeposit, max: r.maxDeposit ?? '' }); if (dep) e['deposit'] = dep;
  return e;
}
export function buildRequirementUrl(r: Requirement, purposeLabel: string, utm: Partial<Record<string, string>> = {}) {
  const lines = ['Hi Gharpayy! I’m interested in an xplore stay.', '', 'XPLORE STAY REQUIREMENT'];
  const add = (label: string, value: unknown) => { const t = String(value ?? '').trim(); if (t) lines.push(`${label}: ${t}`); };
  add('Area', r.area); add('Landmark / workplace / college', r.landmark);
  if (!r.flexibleDates && r.from) { add('Arrival', r.from); add('Checkout', addNights(r.from, r.nights)); }
  add('Duration', `${r.nights} nights${r.nights === 28 ? ' (1 month)' : ''}`);
  add('Guests', r.guests); add('Segment', r.segment); add('Stay category', r.category); add('Room preference', r.accommodation);
  const units = Number(r.units); const daily = dailyBudgetText({ ...r.budget, flexible: r.budgetFlexible });
  add('Daily budget', daily); if (r.units.trim() && units > 0) add('Rooms / beds', units);
  const est = r.budget.band !== 'flexible' ? estimatedTotal(r.budget, r.nights, units > 0 ? units : undefined) : null; if (est) add('Estimated total (preference)', est.label);
  if (r.budget.total.trim()) add('Total budget', `${money(Number(r.budget.total))} total INR`);
  add('Purpose', purposeLabel); add('Essentials', r.essentials.join(', '));
  const am = amenityLists(r.amenities ?? {}); add('Must-have amenities', am.must.join(', ')); add('Nice-to-have amenities', am.nice.join(', '));
  add('Deposit preference', depositText({ low: Boolean(r.lowDeposit), max: r.maxDeposit ?? '' })); add('Meals', r.meal); add('Kitchen', r.kitchen); add('Laundry', r.laundry); add('Arrival time', r.arrival); add('Notes', r.notes.slice(0, 300));
  add('Flexibility', [r.flexibleDates ? 'Dates flexible' : '', r.budgetFlexible ? 'Budget flexible' : ''].filter(Boolean).join(', '));
  add('Channel', 'xplore stay-request page'); for (const k of utmKeys) add(k, utm[k]);
  lines.push('Please confirm availability and the complete stay price.');
  return `${officialContactUrl}${encodeURIComponent(lines.join('\n'))}`;
}
/** Local-only funnel markers. Nothing is sent to a server or CRM. */
export type FunnelMarker = 'form_start' | 'form_valid' | 'whatsapp_click';
export function markFunnel(marker: FunnelMarker) {
  try { const key = 'xplore-stay-request-markers-v1'; const list = JSON.parse(sessionStorage.getItem(key) ?? '[]') as unknown[]; sessionStorage.setItem(key, JSON.stringify([...list, { marker, at: new Date().toISOString() }].slice(-50))); } catch { /* storage unavailable */ }
}
