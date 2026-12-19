import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Home,
  Hotel,
  KeyRound,
  MapPin,
  ShieldCheck,
  Sofa,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { searchDefaults, type Stay } from "./inventory";
import { useCatalogue } from "./catalogue";

/**
 * Brand landing page mounted at `/`, visually distinct from the discovery
 * homepage (which stays unchanged at `/explore`). It introduces TOLIV as a
 * product and service — not a property catalogue: no featured listings, property
 * names, localities, prices or stay-detail links. Real catalogue photographs are
 * used only as decorative imagery (empty alt). All wording is reused verbatim
 * from the existing customer-facing source and every CTA label already exists.
 * Scoped entirely under `.tl-landing` so no shared styling is affected.
 */

function collectImageUrls(properties: readonly Stay[]): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const property of properties) {
    for (const image of property.images) {
      const url = image.url.trim();
      if (!url || seen.has(url)) continue;
      seen.add(url);
      urls.push(url);
    }
  }
  return urls;
}

const HERO_LINE_ONE = "A place to live.";
const HERO_LINE_TWO = "For as long as you need.";
const HERO_FULL = `${HERO_LINE_ONE} ${HERO_LINE_TWO}`;
const HERO_TOTAL_CHARS = HERO_LINE_ONE.length + HERO_LINE_TWO.length;
const HERO_TYPE_MS = 65;
const HERO_DELETE_MS = 35;
const HERO_HOLD_FULL_MS = 1800;
const HERO_HOLD_EMPTY_MS = 400;

function HeroTypewriterHeading() {
  const [animate, setAnimate] = useState(false);
  const [count, setCount] = useState(HERO_TOTAL_CHARS);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const enabled = !query.matches;
      setAnimate(enabled);
      if (!enabled) {
        setCount(HERO_TOTAL_CHARS);
        setDeleting(false);
      }
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!animate) return;
    let delay = deleting ? HERO_DELETE_MS : HERO_TYPE_MS;
    if (!deleting && count >= HERO_TOTAL_CHARS) delay = HERO_HOLD_FULL_MS;
    if (deleting && count <= 0) delay = HERO_HOLD_EMPTY_MS;
    const timer = window.setTimeout(() => {
      if (!deleting && count >= HERO_TOTAL_CHARS) {
        setDeleting(true);
        return;
      }
      if (deleting && count <= 0) {
        setDeleting(false);
        return;
      }
      setCount((c) => c + (deleting ? -1 : 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [animate, count, deleting]);

  const visibleCount = animate ? count : HERO_TOTAL_CHARS;
  const lineOneText = HERO_LINE_ONE.slice(0, Math.min(visibleCount, HERO_LINE_ONE.length));
  const showBreak = visibleCount > HERO_LINE_ONE.length;
  const lineTwoText = showBreak ? HERO_LINE_TWO.slice(0, visibleCount - HERO_LINE_ONE.length) : "";

  return (
    <h1 id="tl-hero-heading" className="tl-l-hero-heading">
      <span className="sr-only">{HERO_FULL}</span>
      <span className="tl-l-hero-type" aria-hidden="true">
        <span className="tl-l-hero-type-sizer">
          <span className="tl-l-hero-accent">{HERO_LINE_ONE}</span>
          <br />
          {HERO_LINE_TWO}
          <span className="tl-l-hero-caret" />
        </span>
        <span className="tl-l-hero-type-text">
          <span className="tl-l-hero-accent">{lineOneText}</span>
          {showBreak && <br />}
          {lineTwoText}
          {animate && <span className="tl-l-hero-caret" />}
        </span>
      </span>
    </h1>
  );
}

function HeroStackSlider({ urls, interval = 4000 }: { urls: string[]; interval?: number }) {
  const [state, setState] = useState<{ index: number; prev: number | null }>({
    index: 0,
    prev: null,
  });

  useEffect(() => {
    setState({ index: 0, prev: null });
  }, [urls]);

  useEffect(() => {
    if (urls.length < 2) return;
    const nextUrl = urls[(state.index + 1) % urls.length];
    if (!nextUrl) return;
    const preload = new Image();
    preload.src = nextUrl;
  }, [urls, state.index]);

  useEffect(() => {
    if (urls.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setState((current) => ({
        index: (current.index + 1) % urls.length,
        prev: current.index % urls.length,
      }));
    }, interval);
    return () => window.clearInterval(id);
  }, [urls.length, interval]);

  useEffect(() => {
    if (state.prev === null) return;
    const id = window.setTimeout(() => {
      setState((current) => (current.prev === null ? current : { ...current, prev: null }));
    }, 820);
    return () => window.clearTimeout(id);
  }, [state.prev, state.index]);

  if (!urls.length) return <div className="tl-l-hero-empty" aria-hidden="true" />;

  const safeIndex = state.index % urls.length;
  const currentUrl = urls[safeIndex];
  const prevUrl =
    state.prev !== null && state.prev !== safeIndex ? urls[state.prev % urls.length] : null;

  return (
    <div className="tl-l-hero-figure tl-l-hero-stack">
      {prevUrl ? (
        <img
          key={`out-${prevUrl}-${safeIndex}`}
          className="tl-l-stack-out"
          src={prevUrl}
          alt=""
          aria-hidden="true"
        />
      ) : null}
      <img
        key={`in-${currentUrl}`}
        className={prevUrl ? "tl-l-stack-in" : "tl-l-stack-idle"}
        src={currentUrl}
        alt=""
      />
    </div>
  );
}

export function LandingPage() {
  const catalogue = useCatalogue();
  const urls = useMemo(() => collectImageUrls(catalogue.properties), [catalogue.properties]);
  const decor = urls.slice(1);

  return (
    <div className="tl-landing">
      {/* HERO — what TOLIV is. Decorative rotating photograph; single prominent CTA. */}
      <section className="tl-l-hero page-width" aria-labelledby="tl-hero-heading">
        <div className="tl-l-hero-copy">
          <span className="tl-l-eyebrow">TOLIV · BENGALURU</span>
          <HeroTypewriterHeading />
          <p>
            Furnished, flexible stays of 5–28 nights in Bengaluru. Tell us what you need and we
            match options to it.
          </p>
          <div className="tl-l-hero-actions">
            <Button size="lg" asChild>
              <Link to="/explore">
                Discover stays <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <ul className="tl-l-facts" aria-label="Stay highlights">
            <li>
              <CalendarDays aria-hidden="true" />
              <span>
                <strong>5–28</strong> nights
              </span>
            </li>
            <li>
              <Sofa aria-hidden="true" />
              <span>Furnished</span>
            </li>
            <li>
              <MapPin aria-hidden="true" />
              <span>Bengaluru</span>
            </li>
            <li>
              <ClipboardList aria-hidden="true" />
              <span>Requirement first</span>
            </li>
          </ul>
        </div>
        <div className="tl-l-hero-frame">
          <HeroStackSlider urls={urls} interval={4000} />
        </div>
      </section>

      {/* WHY TOLIV — the comparison, rebuilt as an editorial band. */}
      <section className="tl-l-compare page-width" aria-labelledby="tl-compare-heading">
        <div className="tl-l-compare-head">
          <span className="tl-l-eyebrow">A FAIRER WAY TO COMPARE</span>
          <h2 id="tl-compare-heading">Not every chapter needs the same kind of stay.</h2>
          <p>
            Choose by your dates, routine and appetite for commitment—not by a universal promise.
          </p>
        </div>
        <div className="tl-l-compare-rows">
          <article>
            <span className="tl-l-compare-icon">
              <Hotel aria-hidden="true" />
            </span>
            <span className="tl-l-eyebrow">HOTELS</span>
            <h3>Useful when service comes first.</h3>
            <p>
              Often easiest for a few nights, daily service and on-site facilities. For a longer
              stay, compare room layout, kitchen access, laundry and the total for all nights.
            </p>
          </article>
          <article>
            <span className="tl-l-compare-icon">
              <KeyRound aria-hidden="true" />
            </span>
            <span className="tl-l-eyebrow">RENTAL LOCK-INS</span>
            <h3>Useful when you know where you belong.</h3>
            <p>
              A standard rental can offer more control and long-term value, but may bring a lease
              commitment, setup costs and notice terms. Read the actual agreement.
            </p>
          </article>
          <article className="tl-l-compare-feature">
            <span className="tl-l-compare-icon">
              <Sofa aria-hidden="true" />
            </span>
            <span className="tl-l-eyebrow">FLEXIBLE FURNISHED STAYS</span>
            <h3>Useful for the in-between.</h3>
            <p>
              Propose a furnished base for 5–28 nights, then confirm availability and a
              full-duration quote. Public PG pages advertise 1–12 months; shorter requests need
              approval.
            </p>
            <Link to="/journeys/$slug" params={{ slug: "relocating-employee" }}>
              See a transition journey <ArrowRight aria-hidden="true" />
            </Link>
          </article>
        </div>
      </section>

      {/* YOUR FIRST 14 DAYS — alternating decorative image + text. */}
      <section className="tl-l-feature page-width">
        <div className="tl-l-feature-media">
          {decor[0] ? (
            <div className="tl-l-feature-figure">
              <img
                src={decor[0]}
                alt=""
                loading="lazy"
                decoding="async"
                className="tl-img-fade"
                ref={(el) => {
                  if (el?.complete) el.classList.add("is-loaded");
                }}
                onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
              />
            </div>
          ) : (
            <div className="tl-l-feature-badge">
              <span>14</span>
            </div>
          )}
        </div>
        <div className="tl-l-feature-copy">
          <span className="tl-l-eyebrow">YOUR FIRST 14 DAYS</span>
          <h2>
            Start work with a home base.
            <br />
            Find your forever place later.
          </h2>
          <p>
            Propose a 14-night relocation stay near work. Ask for the exact stay quote and deposit,
            then choose how you would like the stay to be funded. Shorter stays require
            confirmation.
          </p>
          <ul className="tl-l-check">
            <li>
              <Check aria-hidden="true" />
              Explore the public TOLIV catalogue
            </li>
            <li>
              <Check aria-hidden="true" />
              Employee chooses location and dates
            </li>
            <li>
              <Check aria-hidden="true" />
              Employer-sponsored, allowance or employee-pays requests
            </li>
          </ul>
          <div className="tl-l-hero-actions">
            <Button size="lg" asChild>
              <Link to="/relocate">
                Plan your first 14 days <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link to="/companies">For HR & People Ops</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* CORPORATE + OWNER — dedicated alternating treatments. */}
      <section className="tl-l-partners page-width">
        <article className="tl-l-partner">
          <div className="tl-l-partner-copy">
            <Building2 aria-hidden="true" />
            <span className="tl-l-eyebrow">FOR HR & PEOPLE OPS</span>
            <h2>Give every new joiner a softer landing.</h2>
            <p>
              Plan an arrival window and proposed allowance. Sponsorship and room arrangements
              remain subject to employer and TOLIV approval.
            </p>
            <Button variant="outline" asChild>
              <Link to="/companies">
                Plan company stays <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          {decor[1] && (
            <div className="tl-l-partner-figure">
              <img
                src={decor[1]}
                alt=""
                loading="lazy"
                decoding="async"
                className="tl-img-fade"
                ref={(el) => {
                  if (el?.complete) el.classList.add("is-loaded");
                }}
                onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
              />
            </div>
          )}
        </article>
        <article className="tl-l-partner tl-l-partner-reverse">
          <div className="tl-l-partner-copy">
            <Home aria-hidden="true" />
            <span className="tl-l-eyebrow">FOR OWNERS</span>
            <h2>Make room for someone’s next chapter.</h2>
            <p>
              Prepare a local property outline, then contact TOLIV directly to discuss suitability
              and written terms.
            </p>
            <Button variant="outline" asChild>
              <Link to="/explore/for-owners">
                Prepare an owner enquiry <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          {decor[2] && (
            <div className="tl-l-partner-figure">
              <img
                src={decor[2]}
                alt=""
                loading="lazy"
                decoding="async"
                className="tl-img-fade"
                ref={(el) => {
                  if (el?.complete) el.classList.add("is-loaded");
                }}
                onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
              />
            </div>
          )}
        </article>
      </section>

      {/* CLOSING — its native existing CTA (distinct purpose from the hero's). */}
      <section className="tl-l-closing page-width">
        <ShieldCheck aria-hidden="true" />
        <div>
          <h2>Clarity before commitment.</h2>
          <p>
            Explore by locality and trip purpose. Request the exact quote and written terms before
            committing.
          </p>
        </div>
        <Button size="lg" asChild>
          <Link to="/explore/search" search={searchDefaults}>
            Start with 14 nights <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </section>
    </div>
  );
}
