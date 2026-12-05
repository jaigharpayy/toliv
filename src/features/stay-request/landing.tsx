import { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Copy, MessageCircle, ShieldCheck, icons, Wallet, Sofa, CalendarRange, HeartHandshake } from 'lucide-react';
import { amenityGroups, amenityLists, amenitySourceLabel, cycleAmenity, kitchenPreferences, laundryPreferences, mealPreferences } from '@/features/explore/amenities';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { addNights, iso, localityGuide, stayConfig } from '@/features/explore/inventory';
import { personas } from '@/features/explore/personas';
import { BudgetFields } from '@/features/explore/budget-fields';
import { accommodationTypes, blankRequirement, buildRequirementUrl, essentials, extraPurposes, markFunnel, requirementErrors, segments, stayCategories, type Requirement } from './requirement';

export const requestPurposes: { slug: string; label: string }[] = [...personas.map(p => ({ slug: p.slug, label: p.name })), ...extraPurposes.map(([slug, label]) => ({ slug, label })), { slug: 'other', label: 'Something else' }];

export function StayRequestPage({ utm, initialArea = '', initialPurpose = '' }: { utm: Record<string, string>; initialArea?: string; initialPurpose?: string }) {
  const [r, setR] = useState<Requirement>(() => ({ ...blankRequirement(), area: initialArea, purpose: requestPurposes.some(p => p.slug === initialPurpose) ? initialPurpose : '', nights: 14 }));
  const [attempted, setAttempted] = useState(false);
  const [copied, setCopied] = useState('');
  const started = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = requirementErrors(r);
  const valid = Object.keys(errors).length === 0;
  const purposeLabel = requestPurposes.find(p => p.slug === r.purpose)?.label ?? '';
  const url = useMemo(() => buildRequirementUrl(r, purposeLabel, utm), [r, purposeLabel, utm]);
  const set = (next: Partial<Requirement>) => { if (!started.current) { started.current = true; markFunnel('form_start'); } setR({ ...r, ...next }); };
  const err = (k: string) => attempted && errors[k] ? <p className="validation-error" id={`err-${k}`} role="alert">{errors[k]}</p> : null;
  const describedBy = (k: string) => attempted && errors[k] ? `err-${k}` : undefined;
  const focusFirst = () => { const k = Object.keys(errors)[0]; const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${k}"]`); el?.focus(); };
  const onSend = (e: React.MouseEvent) => { setAttempted(true); if (!valid) { e.preventDefault(); setTimeout(focusFirst, 0); return; } markFunnel('form_valid'); markFunnel('whatsapp_click'); };
  const copy = async () => { setAttempted(true); if (!valid) { focusFirst(); return; } try { await navigator.clipboard.writeText(decodeURIComponent(url.split('?text=')[1] ?? '')); setCopied('Request copied'); } catch { setCopied('Copy unavailable — use WhatsApp'); } };
  const amenitySel = amenityLists(r.amenities); const amenityCount = amenitySel.must.length + amenitySel.nice.length;
  const toggle = (item: string) => set({ essentials: r.essentials.includes(item) ? r.essentials.filter(x => x !== item) : [...r.essentials, item] });
  const scrollToForm = () => { formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => formRef.current?.querySelector<HTMLElement>('[data-field="area"]')?.focus({ preventScroll: true }), 400); };
  return (
    <div className="sr-page">
      <header className="sr-header page-width"><a href="/stay-request" className="wordmark" aria-label="xplore by Gharpayy">xplore<small>BY GHARPAYY</small></a><nav aria-label="Help"><a href="#how">How it works</a><a href="#privacy">Privacy</a></nav></header>
      <main>
        <section className="sr-hero page-width">
          <div className="sr-hero-copy">
            <span className="hero-kicker">BENGALURU · 5–28 NIGHTS</span>
            <h1>A place to stay. <em>Whatever brings you to Bengaluru.</em></h1>
            <p>Furnished stays for 5–28 nights. Tell us what you need. We’ll help you find the right fit.</p>
            <ul className="sr-trust" aria-label="What xplore offers"><li><Wallet />Low-deposit options</li><li><Sofa />Furnished stays</li><li><CalendarRange />5–28 nights</li><li><HeartHandshake />Personalised assistance</li></ul>
            <ul className="sr-points"><li><Check />No login, no payment</li><li><Check />Options curated by the Gharpayy team</li><li><Check />Availability and complete price confirmed with you</li></ul>
          </div>
          <form ref={formRef} className="sr-form" id="find-my-stay" noValidate onSubmit={e => e.preventDefault()} aria-labelledby="sr-form-title">
            <h2 id="sr-form-title">Tell us what you need</h2>
            <label className="field-label">Area or landmark<select data-field="area" aria-invalid={Boolean(attempted && errors['area'])} aria-describedby={describedBy('area')} value={r.area} onChange={e => set({ area: e.target.value })}><option value="">Choose an area</option><option>Other / not sure</option>{localityGuide.map(l => <optgroup key={l.name} label={l.name}><option value={l.name}>{l.name} (anywhere)</option>{l.landmarks.map(m => <option key={m} value={`${l.name} · near ${m}`}>Near {m}</option>)}</optgroup>)}</select></label>{err('area')}
            <div className="sr-row">
              <label className="field-label">Arrival date<Input data-field="from" type="date" min={iso(new Date())} disabled={r.flexibleDates} aria-invalid={Boolean(attempted && errors['from'])} aria-describedby={describedBy('from')} value={r.from} onChange={e => set({ from: e.target.value })} /></label>
              <label className="field-label">Checkout<Input type="date" readOnly value={!r.flexibleDates && r.from && Number.isInteger(r.nights) ? addNights(r.from, r.nights) : ''} aria-label="Checkout, calculated from duration" /></label>
            </div>
            <label className="checkbox-label"><input type="checkbox" checked={r.flexibleDates} onChange={e => set({ flexibleDates: e.target.checked, from: e.target.checked ? '' : r.from })} />My dates are flexible</label>{err('from')}
            <label className="field-label">Nights ({stayConfig.minimumNights}–{stayConfig.maximumNights}, inclusive)<Input data-field="nights" type="number" inputMode="numeric" min={5} max={28} step={1} aria-invalid={Boolean(attempted && errors['nights'])} aria-describedby={describedBy('nights')} value={Number.isFinite(r.nights) ? r.nights : ''} onChange={e => set({ nights: e.target.value === '' ? NaN : Number(e.target.value) })} /></label>
            <div className="duration-presets" aria-label="Duration presets">{stayConfig.presets.map(n => <Button type="button" key={n} size="sm" variant={r.nights === n ? 'default' : 'outline'} onClick={() => set({ nights: n })}>{n === 28 ? '1 month' : `${n} nights`}</Button>)}</div><p className="fine-print">1 month = 28 nights</p>{err('nights')}
            <div className="sr-row">
              <label className="field-label">Guests<Input data-field="guests" type="number" inputMode="numeric" min={1} max={12} value={Number.isFinite(r.guests) ? r.guests : ''} aria-invalid={Boolean(attempted && errors['guests'])} onChange={e => set({ guests: e.target.value === '' ? NaN : Number(e.target.value) })} /></label>
              <label className="field-label">What brings you here?<select data-field="purpose" value={r.purpose} aria-invalid={Boolean(attempted && errors['purpose'])} aria-describedby={describedBy('purpose')} onChange={e => set({ purpose: e.target.value })}><option value="">Choose a purpose</option>{requestPurposes.map(p => <option key={p.slug} value={p.slug}>{p.label}</option>)}</select></label>
            </div>{err('guests')}{err('purpose')}
            <div className="sr-row">
              <label className="field-label">Stay type<select data-field="stay" value={r.category} aria-invalid={Boolean(attempted && errors['stay'])} aria-describedby={describedBy('stay')} onChange={e => set({ category: e.target.value })}><option value="">Choose</option>{stayCategories.map(c => <option key={c}>{c}</option>)}</select></label>
              <label className="field-label">Accommodation<select value={r.accommodation} onChange={e => set({ accommodation: e.target.value })}><option value="">Choose</option>{accommodationTypes.map(c => <option key={c}>{c}</option>)}</select></label>
            </div>{err('stay')}
            <div data-field="budget" tabIndex={-1}><BudgetFields idPrefix="sr-budget" value={r.budget} nights={Number.isInteger(r.nights) ? r.nights : undefined} onChange={budget => set({ budget })} showTotal={false} showError={attempted} /></div>
            {attempted && errors['budget'] && !r.budget.band && err('budget')}
            <label className="checkbox-label"><input type="checkbox" checked={r.budgetFlexible} onChange={e => set({ budgetFlexible: e.target.checked })} />My budget is flexible</label>
            <label className="checkbox-label"><input type="checkbox" checked={r.lowDeposit} onChange={e => set({ lowDeposit: e.target.checked })} />I’d prefer low-deposit options</label>
            <p className="fine-print sr-amenity-summary" aria-live="polite">{amenityCount ? `${amenityCount} amenit${amenityCount === 1 ? 'y' : 'ies'} selected (${amenitySel.must.length} must have, ${amenitySel.nice.length} nice to have).` : 'Want specific amenities?'} <a href="#amenities">{amenityCount ? 'Edit' : 'Choose amenities'}</a></p>
            <details className="sr-more"><summary>More details (optional) <ChevronDown /></summary>
              <label className="field-label">Maximum refundable deposit (₹, optional)<Input data-field="deposit" type="number" inputMode="numeric" min={0} value={r.maxDeposit} aria-invalid={Boolean(attempted && errors['deposit'])} aria-describedby={describedBy('deposit')} onChange={e => set({ maxDeposit: e.target.value })} /></label>{err('deposit')}
              <div className="sr-row">
                <label className="field-label">Meals<select value={r.meal} onChange={e => set({ meal: e.target.value })}><option value="">No preference</option>{mealPreferences.map(x => <option key={x}>{x}</option>)}</select></label>
                <label className="field-label">Kitchen<select value={r.kitchen} onChange={e => set({ kitchen: e.target.value })}><option value="">No preference</option>{kitchenPreferences.map(x => <option key={x}>{x}</option>)}</select></label>
              </div>
              <label className="field-label">Laundry<select value={r.laundry} onChange={e => set({ laundry: e.target.value })}><option value="">No preference</option>{laundryPreferences.map(x => <option key={x}>{x}</option>)}</select></label>
              <label className="field-label">I am a<select value={r.segment} onChange={e => set({ segment: e.target.value })}><option value="">Prefer not to say</option>{segments.map(s => <option key={s}>{s}</option>)}</select></label>
              <label className="field-label">Rooms / beds needed (optional)<Input data-field="units" type="number" inputMode="numeric" min={1} value={r.units} onChange={e => set({ units: e.target.value })} /></label>{err('units')}
              <label className="field-label">Total budget for the stay (₹, optional)<Input type="number" inputMode="numeric" min={0} value={r.budget.total} onChange={e => set({ budget: { ...r.budget, total: e.target.value } })} /></label>
              <fieldset><legend className="field-label">Other needs</legend><div className="grid grid-cols-2 gap-2">{essentials.map(x => <label key={x} className="checkbox-label"><input type="checkbox" checked={r.essentials.includes(x)} onChange={() => toggle(x)} />{x}</label>)}</div></fieldset>
              <label className="field-label">Expected arrival time<Input type="time" value={r.arrival} onChange={e => set({ arrival: e.target.value })} /></label>
              <label className="field-label">Workplace, college or landmark<Input maxLength={80} value={r.landmark} onChange={e => set({ landmark: e.target.value })} /></label>
              <label className="field-label">Notes<Textarea maxLength={300} value={r.notes} onChange={e => set({ notes: e.target.value })} placeholder="Anything that helps us shortlist" /></label>
              <p className="fine-print">Please don’t share medical, financial or other sensitive details here.</p>
            </details>
            <Button asChild size="lg" className="w-full sr-send"><a href={valid ? url : '#find-my-stay'} target="_blank" rel="noopener noreferrer" onClick={onSend}><MessageCircle />Send on WhatsApp</a></Button>
            <Button type="button" variant="ghost" className="w-full" onClick={copy}><Copy />{copied || 'Copy my request instead'}</Button>
            <p className="fine-print text-center" aria-live="polite">Opens WhatsApp with your request written out. Nothing is sent until you press send there.</p>
          </form>
        </section>
        <section className="page-width sr-section" aria-labelledby="who"><span className="eyebrow">WHO IT’S FOR</span><h2 id="who">Whatever the reason, there’s a stay for it.</h2><ul className="sr-chips">{requestPurposes.filter(p => p.slug !== 'other').map(p => <li key={p.slug}><button type="button" onClick={() => { set({ purpose: p.slug }); scrollToForm(); }}>{p.label}</button></li>)}</ul></section>
        <section className="page-width sr-section sr-deposit" aria-labelledby="deposit-h"><span className="eyebrow">LOW-DEPOSIT OPTIONS</span><h2 id="deposit-h">Move in with less. Live with more.</h2>
          <div className="sr-deposit-grid"><p>Moving for a few weeks shouldn’t mean locking up a big deposit. Tell us you’d prefer a low deposit — and the most you’re comfortable with — and the team will look for options that fit.</p>
          <ul><li><Check />Low-deposit options are available at selected properties, depending on the property and your dates.</li><li><Check />Any deposit amount is stated in your written quote before you decide — we don’t promise a fixed or zero deposit.</li><li><Check />Refund terms for any refundable deposit are confirmed with you separately, in writing.</li></ul>
          <Button type="button" variant="outline" onClick={() => { set({ lowDeposit: true }); scrollToForm(); }}>Ask for low-deposit options <ArrowRight /></Button></div></section>
        <section className="page-width sr-section" id="amenities" aria-labelledby="amenities-h"><span className="eyebrow">AMENITIES</span><h2 id="amenities-h">Everything you need for everyday life.</h2>
          <p className="sr-lede">Tap what matters to you: once for <strong>Must have</strong>, again for <strong>Nice to have</strong>, again to clear. These are your preferences — what each property actually includes is confirmed with you before you book.</p>
          <div className="sr-amenities">{amenityGroups.map(g => <div key={g.id} className="sr-amenity-group"><h3>{g.title}</h3><ul>{g.items.map(a => { const Icon = icons[a.icon as keyof typeof icons]; const pr = r.amenities[a.id]; return <li key={a.id}><button type="button" className="sr-amenity" data-priority={pr ?? 'none'} aria-pressed={Boolean(pr)} aria-label={`${a.label}${pr === 'must' ? ', must have' : pr === 'nice' ? ', nice to have' : ''}`} onClick={() => set({ amenities: cycleAmenity(r.amenities, a.id) })}>{Icon && <Icon aria-hidden />}<span className="sr-amenity-text"><strong>{a.label}</strong><span>{a.benefit}</span><small>{amenitySourceLabel(a.source)}</small></span>{pr && <em className="sr-priority">{pr === 'must' ? 'Must have' : 'Nice to have'}</em>}</button></li>; })}</ul></div>)}</div>
          <div className="sr-amenity-cta"><p className="fine-print">No amenity is included everywhere. Selected amenities go into your WhatsApp request so the team can shortlist accordingly.</p><Button type="button" onClick={scrollToForm}>Find my stay <ArrowRight /></Button></div></section>
        <section className="page-width sr-section" aria-labelledby="types"><span className="eyebrow">TYPES OF STAY</span><h2 id="types">Tell us how you like to live.</h2><div className="sr-types"><div><h3>Stay type</h3><p>{stayCategories.slice(0, 3).join(' · ')}</p></div><div><h3>Accommodation</h3><p>{accommodationTypes.slice(0, 8).join(' · ')}</p></div><div><h3>Family-friendly</h3><p>Share it as a preference. Suitability is confirmed by the team; it is not a promise that one is available.</p></div></div></section>
        <section className="page-width sr-section" id="how" aria-labelledby="how-h"><span className="eyebrow">HOW IT WORKS</span><h2 id="how-h">Three simple steps.</h2><ol className="sr-steps"><li><strong>1</strong><h3>Tell us your needs</h3><p>Area, dates, guests, purpose and budget — a minute or two.</p></li><li><strong>2</strong><h3>Our team curates options</h3><p>People, not an algorithm, shortlist stays that could fit.</p></li><li><strong>3</strong><h3>Confirm availability and quote</h3><p>You get the complete price and terms before deciding anything.</p></li></ol></section>
        <section className="page-width sr-section sr-privacy" id="privacy"><ShieldCheck /><div><h2>Your details stay with you.</h2><p>This page doesn’t ask for your name, phone or login, and keeps nothing about you in its address. Your request only reaches Gharpayy if you send it from WhatsApp yourself. Budgets are preferences, not quotes; availability and prices are always confirmed by the team.</p></div></section>
      </main>
      <footer className="page-width sr-footer"><span>xplore by Gharpayy · Bengaluru</span><a href="#privacy">Privacy</a></footer>
      <div className="sr-sticky"><Button size="lg" className="w-full" onClick={scrollToForm}>Find my stay <ArrowRight /></Button></div>
    </div>
  );
}
