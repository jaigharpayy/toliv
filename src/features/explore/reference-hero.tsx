import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, ClipboardList, MapPin, Sofa } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Stay } from "./inventory";
import type { CatalogueStatus } from "./catalogue";

interface HeroSlide {
  url: string;
  name: string;
  locality: string;
}

function buildHeroSlides(properties: readonly Stay[]): HeroSlide[] {
  const seen = new Set<string>();
  const slides: HeroSlide[] = [];
  for (const property of properties) {
    for (const image of property.images) {
      const url = image.url.trim();
      if (!url || seen.has(url)) continue;
      seen.add(url);
      slides.push({ url, name: property.name, locality: property.locality });
    }
  }
  return slides;
}

function useHeroSlider(slides: HeroSlide[], interval = 5000) {
  const [index, setIndex] = useState(0);
  const [failedVersion, setFailedVersion] = useState(0);
  const failedRef = useRef(new Set<string>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const validSlides = useMemo(
    () => slides.filter((slide) => !failedRef.current.has(slide.url)),
    [slides, failedVersion],
  );
  const safeIndex = validSlides.length ? index % validSlides.length : 0;
  const slide = validSlides[safeIndex] ?? null;
  const advance = useCallback(() => {
    if (validSlides.length < 2) return;
    setIndex((current) => (current + 1) % validSlides.length);
  }, [validSlides.length]);

  useEffect(() => {
    setIndex(0);
    failedRef.current.clear();
  }, [slides]);
  useEffect(() => {
    if (validSlides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const stop = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = undefined;
    };
    const start = () => {
      stop();
      timerRef.current = setTimeout(() => {
        advance();
        start();
      }, interval);
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [advance, interval, validSlides.length]);

  const onError = useCallback(
    (url: string) => {
      failedRef.current.add(url);
      setFailedVersion((version) => version + 1);
      advance();
    },
    [advance],
  );
  return { slide, onError };
}

function scrollToSearch() {
  document.getElementById("homepage-search")?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start",
  });
}

export function ReferenceHero({
  properties,
  status,
}: {
  properties: readonly Stay[];
  status: CatalogueStatus;
}) {
  const slides = useMemo(() => buildHeroSlides(properties), [properties]);
  const { slide, onError } = useHeroSlider(slides);
  return (
    <section className="reference-hero page-width" aria-labelledby="reference-hero-heading">
      <div className="reference-hero-copy">
        <span className="reference-hero-eyebrow">TOLIV · BENGALURU</span>
        <h1 id="reference-hero-heading">A place to live. For as long as you need.</h1>
        <p>
          Furnished, flexible stays of 5–28 nights in Bengaluru. Tell us what you need and we match
          options to it.
        </p>
        <div className="reference-hero-actions">
          <Button size="lg" onClick={scrollToSearch}>
            <CalendarDays aria-hidden="true" />
            Find my stay
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
        <ul className="reference-hero-features" aria-label="Stay highlights">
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
      <div className="reference-hero-visual" aria-live="polite">
        {slide ? (
          <>
            <img
              key={slide.url}
              className="reference-hero-photo"
              src={slide.url}
              alt={`${slide.name}, ${slide.locality} — official TOLIV property photograph`}
              onError={() => onError(slide.url)}
            />
            <div className="reference-hero-photo-label">
              <strong>{slide.name}</strong>
              <span>{slide.locality}</span>
            </div>
          </>
        ) : (
          <div className="reference-hero-empty" role="status">
            {status === "loading"
              ? "Loading available homes…"
              : "Published home photographs will appear here."}
          </div>
        )}
      </div>
    </section>
  );
}
