import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, Building2, Check, Home, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchBar, FilterDrawer } from './search-controls';
import { StayCard, EmptyState } from './shared';
import { searchDefaults, filterStays, dateError, nights, minimumNightsFor, type SearchValues } from './inventory';
import { dailyBudgetText } from './budget';
import { PersonaStrip, WhyXplore } from './journeys';
import { personaSearch, personas } from './personas';
import { loadCatalogue, searchCatalogue, useCatalogue } from './catalogue';
import { CatalogueStatus } from './catalogue-status';
import type { Stay } from './inventory';

interface HeroSlide { url: string; name: string; locality: string }

function buildHeroSlides(properties: readonly Stay[]): HeroSlide[] {
  const seen = new Set<string>();
  const slides: HeroSlide[] = [];
  for (const property of properties) {
    for (const image of property.images) {
      if (image.url && !seen.has(image.url)) {
        seen.add(image.url);
        slides.push({ url: image.url, name: property.name, locality: property.locality });
      }
    }
  }
  return slides;
}

function useHeroSlider(slides: HeroSlide[], interval = 5000) {
  const [index, setIndex] = useState(0);
  const failedRef = useRef(new Set<string>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const validSlides = useMemo(
    () => slides.filter(s => !failedRef.current.has(s.url)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slides, index],
  );
  const safeIndex = validSlides.length ? index % validSlides.length : 0;
  const slide = validSlides[safeIndex] ?? null;

  const advance = useCallback(() => {
    if (validSlides.length < 2) return;
    setIndex(prev => (prev + 1) % validSlides.length);
  }, [validSlides.length]);

  useEffect(() => { setIndex(0); failedRef.current.clear(); }, [slides]);

  useEffect(() => {
    if (validSlides.length < 2) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const start = () => { timerRef.current = setTimeout(() => { advance(); start(); }, interval); };
    const stop = () => clearTimeout(timerRef.current);
    const onVisibility = () => { document.hidden ? stop() : start(); };

    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [validSlides.length, interval, advance]);

  const onError = useCallback((url: string) => { failedRef.current.add(url); advance(); }, [advance]);

  const nextSlide = validSlides.length > 1 ? validSlides[(safeIndex + 1) % validSlides.length] : null;

  return { slide, nextSlide, onError };
}

export function DiscoveryPage() {
  const navigate = useNavigate();
  const relocationPersona = personas.find(persona => persona.slug === 'relocating-employee');
  const relocationSearch = relocationPersona ? personaSearch(relocationPersona) : searchDefaults;
  const catalogue = useCatalogue();
  const slides = useMemo(() => buildHeroSlides(catalogue.properties), [catalogue.properties]);
  const { slide: heroSlide, nextSlide, onError: onHeroError } = useHeroSlider(slides);
  return (
    <>
      <section className="home-hero page-width">
        {heroSlide && (
          <img
            key={heroSlide.url}
            className="hero-slide hero-slide-active"
            src={heroSlide.url}
            alt={`${heroSlide.name}, ${heroSlide.locality} — official TOLIV property photograph`}
            onError={() => onHeroError(heroSlide.url)}
          />
        )}
        {nextSlide && <link rel="preload" as="image" href={nextSlide.url} />}
        <div className="home-hero-copy">
          {heroSlide && <span className="photo-label">{heroSlide.name} · {heroSlide.locality}</span>}
          <span className="hero-kicker">A HOME FOR EVERYTHING LIFE BRINGS NEXT.</span>
          <h1>New city. New chapter.<br /><em>Somewhere to call home.</em></h1>
          <p>Furnished longer stays for the moves, beginnings and in-between moments that bring you to Bengaluru.</p>
        </div>
      </section>
      <div className="home-search page-width"><SearchBar /></div>
      <section className="persona-section page-width" aria-labelledby="persona-heading">
        <div className="section-heading"><div><span className="eyebrow">START WITH YOUR SITUATION</span><h2 id="persona-heading">What brings you here?</h2><p>Choose a chapter. We’ll suggest a useful duration, locality and everyday essentials.</p></div></div>
        <PersonaStrip />
      </section>
      <section className="page-width inventory-section">
        <div className="section-heading"><div><span className="eyebrow">A FEW GOOD PLACES TO START</span><h2>Stay a while. Feel at home.</h2><p>TOLIV’s public catalogue · extended-stay availability on request.</p></div><Button variant="link" asChild><Link to="/explore/search" search={searchDefaults}>Explore the catalogue <ArrowRight /></Link></Button></div>
        <CatalogueStatus status={catalogue.status} error={catalogue.error} retry={catalogue.retry} />
        {catalogue.status === 'ready' && !catalogue.properties.length && <p className="demo-inline">No stays are published yet. Tell us what you need and we’ll find options.</p>}
        <div className="stay-grid">{catalogue.properties.slice(0, 4).map((stay) => <StayCard stay={stay} key={stay.id} />)}</div>
        <p className="demo-inline">Rates and availability confirmed for your dates. Published monthly PG guidance is separate from your exact TOLIV quote.</p>
      </section>
      <section className="first-fourteen page-width">
        <div className="fourteen-number">14<span>nights to<br />find your feet</span></div>
        <div><span className="eyebrow">YOUR FIRST 14 DAYS</span><h2>Start work with a home base.<br />Find your forever place later.</h2><p>Propose a 14-night relocation stay near work. Ask for the exact stay quote and deposit, then choose how you would like the stay to be funded. Shorter stays require confirmation.</p><ul className="check-list"><li><Check />Explore the public TOLIV catalogue</li><li><Check />Employee chooses location and dates</li><li><Check />Employer-sponsored, allowance or employee-pays requests</li></ul><div className="hero-actions"><Button size="lg" asChild><Link to="/relocate">Plan your first 14 days <ArrowRight /></Link></Button><Button size="lg" variant="outline" asChild><Link to="/companies">For HR & People Ops</Link></Button></div></div>
        <aside><span className="eyebrow">A GENTLER LANDING</span><p>Arrival essentials. First-workday planning. A permanent-home checklist. Optional next steps, only if you ask.</p><Link to="/relocate">See the relocation checklist <ArrowRight /></Link></aside>
      </section>
      {catalogue.status === 'ready' && <section className="page-width locality-section"><div className="section-heading"><div><span className="eyebrow">FIND YOUR NEIGHBOURHOOD</span><h2>A little closer to everyday life.</h2></div></div><div className="locality-grid">{Array.from(new Map(catalogue.properties.flatMap((stay) => [stay.zone, stay.locality]).map((value) => value?.trim()).filter((value): value is string => Boolean(value)).map((value) => [value.toLocaleLowerCase(), value] as const)).values()).sort((a, b) => a.localeCompare(b)).map(locality => <Link key={locality} to="/explore/search" search={{...searchDefaults,q:locality}}>{locality}<ArrowRight/></Link>)}</div></section>}
      <WhyXplore />
      <section className="handoff-section page-width">
        <div><Building2 /><span className="eyebrow">FOR HR & PEOPLE OPS</span><h2>Give every new joiner a softer landing.</h2><p>Plan an arrival window and proposed allowance. Sponsorship and room arrangements remain subject to employer and TOLIV approval.</p><Button variant="outline" asChild><Link to="/companies">Plan company stays <ArrowRight /></Link></Button></div>
        <div><Home /><span className="eyebrow">FOR OWNERS</span><h2>Make room for someone’s next chapter.</h2><p>Prepare a local property outline, then contact TOLIV directly to discuss suitability and written terms.</p><Button variant="outline" asChild><Link to="/explore/for-owners">Prepare an owner enquiry <ArrowRight /></Link></Button></div>
      </section>
      <section className="page-width final-search"><ShieldCheck /><div><h2>Clarity before commitment.</h2><p>Explore by locality and trip purpose. Request the exact quote and written terms before committing.</p></div><Button asChild><Link to="/explore/search" search={relocationSearch}>Start with 14 nights <ArrowRight /></Link></Button></section>
    </>
  );
}

export function SearchPage({ search }: { search: SearchValues }) {
  const navigate = useNavigate();
  const catalogue = useCatalogue();
  const [remote, setRemote] = useState<{ status: 'idle' | 'loading' | 'ready' | 'error'; properties: typeof catalogue.properties; error: string }>({ status: 'idle', properties: [], error: '' });
  useEffect(() => { let current = true; setRemote({ status: 'loading', properties: [], error: '' }); searchCatalogue({ q: search.q || undefined, checkIn: search.from || undefined, checkOut: search.to || undefined, guests: search.guests, roomOption: search.type === 'Private' ? 'PRIVATE' : search.type === 'Shared' ? 'SHARED' : undefined }).then((result) => { if (current) setRemote({ status: 'ready', properties: result.properties, error: '' }); }).catch((error) => { if (current) setRemote({ status: 'error', properties: [], error: error instanceof Error ? error.message : 'Unable to load stays.' }); }); return () => { current = false; }; }, [search.q, search.from, search.to, search.guests, search.type]);
  const stays = remote.status === 'ready' ? remote.properties : filterStays(search, catalogue.properties);
  const error = search.from || search.to ? dateError(search.from, search.to, minimumNightsFor(search)) : '';
  const apply = (value: SearchValues) => void navigate({ to: '/explore/search', search: value });
  const activePurpose = personas.find((persona) => persona.slug === search.purpose)?.shortName;
  const budgetChip = dailyBudgetText({ band: search.band, basis: search.basis, custom: search.daily, total: '' });
  const activeChips = [
    search.q,
    search.type !== 'All stays' ? search.type : '',
    search.guests > 1 ? `${search.guests} guests` : '',
    ...search.amenities.split(',').map((item) => item.trim()).filter(Boolean),
    search.accommodation,
    search.segment,
    budgetChip,
    search.gender !== 'Any' ? search.gender : '',
    search.collection,
    activePurpose ?? '',
  ].filter(Boolean);
  return (
    <>
      <div className="sticky-search search-page-bar"><div className="page-width"><SearchBar key={JSON.stringify(search)} initial={search} /></div></div>
      <section className="page-width search-results">
        <div className="section-heading"><div><span className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</span><h1>{search.q || search.collection || activePurpose || 'Stays in Bengaluru'}</h1><p>{stays.length} catalogue options · availability on request{search.programme === 'first-14-days' ? ' · First 14 Days programme' : ''}</p></div><div className="flex gap-2 items-center"><label className="sr-only" htmlFor="sort">Sort stays</label><select id="sort" value={search.sort} onChange={(event) => apply({ ...search, sort: event.target.value })}><option value="match">Best match</option><option value="name">Name: A–Z</option></select><FilterDrawer value={search} onApply={apply} /></div></div>
        <div className="active-filters">{activeChips.map((filter) => <span key={filter}>{filter}</span>)}{activeChips.length > 0 && <Button variant="link" size="sm" onClick={() => apply({ ...searchDefaults, from: search.from, to: search.to })}>Clear filters</Button>}<Button variant="link" size="sm" onClick={async (event) => { const button=event.currentTarget; try { await navigator.clipboard.writeText(window.location.href); button.textContent = 'Link copied'; } catch { button.textContent = 'Use address bar'; } }}>Share search</Button></div>
        {error && <p className="validation-error" role="alert">{error}</p>}
        <CatalogueStatus status={remote.status === 'error' ? 'error' : remote.status === 'loading' ? 'loading' : catalogue.status} error={remote.error || catalogue.error} retry={() => void loadCatalogue(true)} />
        {remote.status === 'ready' && (stays.length ? <div className="stay-grid">{stays.map((stay) => <StayCard key={stay.id} stay={stay} search={search} />)}</div> : <EmptyState title={error ? 'Let’s fix those dates' : 'No stays fit just yet'} text={error || 'No published property has eligible accommodation for this request.'}><div className="flex gap-2 flex-wrap justify-center"><Button onClick={() => apply(searchDefaults)}>Reset search</Button><Button variant="outline" asChild><Link to="/stay-request" search={{ ...(search.q ? { area: search.q } : {}), ...(search.purpose ? { purpose: search.purpose } : {}) }}>Tell us your requirements <ArrowRight /></Link></Button></div></EmptyState>)}
        <p className="demo-inline">Dates are proposed requests, not live availability. Guest count and amenities are requirements to confirm. Rates and availability confirmed for your dates.</p>
      </section>
    </>
  );
}
