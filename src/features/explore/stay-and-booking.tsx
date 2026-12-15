import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import {
  ArrowLeft,
  Heart,
  MapPin,
  Share2,
  ChevronLeft,
  ChevronRight,
  Building2,
  BedDouble,
  UsersRound,
  Check,
  House,
  FileText,
  ShieldCheck,
  WalletCards,
  Ban,
  Landmark,
  Compass,
  Images,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { fetchPropertyDetail, useCatalogue } from "./catalogue";
import { CatalogueStatus } from "./catalogue-status";
import {
  allStays,
  type Stay,
  nights,
  iso,
  addNights,
  requestError,
  createDraft,
  canonicalListingUrl,
  stayConfig,
  type SearchValues,
  searchDefaults,
} from "./inventory";
import { BudgetFields } from "./budget-fields";
import {
  StayCard,
  PriceBreakdown,
  Terms,
  EmptyState,
  GuestSelector,
  PropertyPhoto,
} from "./shared";
import { RequestAction } from "./request-action";
import { OptionSelect } from "./zone-select";
import { useDemo } from "./demo-state";
import { personas } from "./personas";
import { formatPolicyTime } from "@/lib/format-policy-time";
export type BookingSearch = SearchValues & { id: string; mode: string };

function normaliseAmenity(value: string) {
  return value
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();
}

function PropertyDetailsFacts({ stay }: { stay: Stay }) {
  const amenities = [...(stay.amenities ?? [])].filter(
    (item, index, all) =>
      item.trim() &&
      all.findIndex((other) => normaliseAmenity(other) === normaliseAmenity(item)) === index,
  );
  const publishedFacts = stay.publishedFacts ?? [];
  const houseRules = stay.houseRules ?? [];
  const checkInOutPolicy = stay.checkInOutPolicy ?? [];
  const depositTerms = stay.depositTerms ?? [];
  const cancellationTerms = stay.cancellationTerms ?? [];
  const hasAddress = Boolean(stay.address?.trim());
  const hasLandmark = Boolean(stay.landmark?.trim());
  const list = (items: readonly string[]) =>
    items.map((item) => (
      <li key={item}>
        <Check size={14} />
        <span>{formatPolicyTime(item)}</span>
      </li>
    ));
  return (
    <div className="property-details-data">
      {(stay.roomOptions.length > 0 || Boolean(stay.genderPolicy) || Boolean(stay.locality)) && (
        <section className="property-overview">
          <h3>Property overview</h3>
          <div className="property-overview-grid">
            {stay.roomOptions.length > 0 && (
              <div>
                <BedDouble size={18} />
                <span>
                  <strong>Room types</strong>
                  {stay.roomOptions.join(" / ")}
                </span>
              </div>
            )}
            {Boolean(stay.genderPolicy) && (
              <div>
                <UsersRound size={18} />
                <span>
                  <strong>Gender policy</strong>
                  {stay.genderPolicy!.replaceAll("_", " ").toLowerCase() === "coed"
                    ? "Co-ed"
                    : stay.genderPolicy!.replaceAll("_", " ").toLowerCase()}
                </span>
              </div>
            )}
            {Boolean(stay.locality) && (
              <div>
                <MapPin size={18} />
                <span>
                  <strong>Location</strong>
                  {stay.locality}
                </span>
              </div>
            )}
          </div>
        </section>
      )}
      {(hasAddress || hasLandmark) && (
        <section className="property-address">
          <h3>Address & landmark</h3>
          <div className="property-address-grid">
            {hasAddress && (
              <div>
                <MapPin size={17} />
                <span>
                  <strong>Address</strong>
                  {stay.address}
                </span>
              </div>
            )}
            {hasLandmark && (
              <div>
                <Landmark size={17} />
                <span>
                  <strong>Landmark</strong>
                  {stay.landmark}
                </span>
              </div>
            )}
          </div>
        </section>
      )}
      {amenities.length > 0 && (
        <section className="property-offers">
          <h3>What this property offers</h3>
          <div className="property-amenity-grid">
            {amenities.map((item) => (
              <div key={item}>
                <ShieldCheck size={17} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {publishedFacts.length > 0 && (
        <section className="property-highlights">
          <h3>Highlights</h3>
          <ul>{list(publishedFacts)}</ul>
        </section>
      )}
      {Boolean(stay.description) && (
        <section className="property-detail-block">
          <h3>About this property</h3>
          <p>{stay.description}</p>
        </section>
      )}
      {(houseRules.length > 0 ||
        checkInOutPolicy.length > 0 ||
        depositTerms.length > 0 ||
        cancellationTerms.length > 0) && (
        <div className="property-policy-grid">
          {houseRules.length > 0 && (
            <section className="property-detail-block">
              <h3>
                <House size={17} />
                House rules
              </h3>
              <ul>{list(houseRules)}</ul>
            </section>
          )}
          {checkInOutPolicy.length > 0 && (
            <section className="property-detail-block">
              <h3>
                <FileText size={17} />
                Check-in & check-out
              </h3>
              <ul>{list(checkInOutPolicy)}</ul>
            </section>
          )}
          {depositTerms.length > 0 && (
            <section className="property-detail-block">
              <h3>
                <WalletCards size={17} />
                Deposit & refund terms
              </h3>
              <ul>{list(depositTerms)}</ul>
            </section>
          )}
          {cancellationTerms.length > 0 && (
            <section className="property-detail-block">
              <h3>
                <Ban size={17} />
                Cancellation & notice
              </h3>
              <ul>{list(cancellationTerms)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function GalleryImage({
  url,
  alt,
  className = "",
  style,
  onRatio,
}: {
  url: string;
  alt: string;
  className?: string;
  style?: CSSProperties | undefined;
  onRatio?: ((ratio: number) => void) | undefined;
}) {
  const [failed, setFailed] = useState(false);
  // Reset the failed state when the src changes so the element can persist across photos
  // (no remount), which keeps the popup from collapsing/flickering between images.
  useEffect(() => {
    setFailed(false);
  }, [url]);
  if (failed)
    return (
      <span className="no-photo">
        <Building2 />
        Photo unavailable · Confirm with TOLIV
      </span>
    );
  return (
    <img
      className={className}
      style={style}
      src={url}
      alt={alt}
      onLoad={
        onRatio
          ? (e) => {
              const t = e.currentTarget;
              if (t.naturalWidth && t.naturalHeight) onRatio(t.naturalWidth / t.naturalHeight);
            }
          : undefined
      }
      onError={() => setFailed(true)}
    />
  );
}
export function StayPage({ id, search }: { id: string; search: SearchValues }) {
  const catalogue = useCatalogue();
  const [detail, setDetail] = useState<Stay | null>(null);
  const [detailError, setDetailError] = useState("");
  useEffect(() => {
    let active = true;
    setDetail(null);
    setDetailError("");
    void fetchPropertyDetail(id)
      .then((value) => {
        if (active) setDetail(value);
      })
      .catch((error) => {
        if (active)
          setDetailError(error instanceof Error ? error.message : "Unable to load this property.");
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (catalogue.status === "loading" || catalogue.status === "idle" || (!detail && !detailError))
    return (
      <div className="page-width">
        <CatalogueStatus status="loading" error="" retry={catalogue.retry} />
      </div>
    );
  if (detailError)
    return (
      <div className="page-width">
        <CatalogueStatus
          status="error"
          error={detailError}
          retry={() =>
            void fetchPropertyDetail(id)
              .then(setDetail)
              .catch(() => setDetailError("Unable to load this property."))
          }
        />
      </div>
    );
  return (
    <LoadedStayPage
      id={id}
      search={search}
      properties={[detail!, ...catalogue.properties.filter((item) => item.id !== detail!.id)]}
    />
  );
}
/** Returns to the page the visitor actually came from when the router recorded an in-app entry before this one
 *  (useCanGoBack is false for direct visits, new tabs and external referrers); otherwise a plain link to search,
 *  carrying only core search filters so journey-only preferences do not leak into the fallback. */
function BackLink({ search }: { search: SearchValues }) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const fallback: SearchValues = {
    ...searchDefaults,
    q: search.q,
    from: search.from,
    to: search.to,
    guests: search.guests,
    type: search.type,
    room: search.room,
  };
  return (
    <Button variant="link" asChild className="px-0">
      <Link
        to="/explore/search"
        search={fallback}
        onClick={(event) => {
          if (
            !canGoBack ||
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          router.history.back();
        }}
      >
        <ArrowLeft />
        Back
      </Link>
    </Button>
  );
}
function LoadedStayPage({
  id,
  search,
  properties,
}: {
  id: string;
  search: SearchValues;
  properties: readonly Stay[];
}) {
  const inventory = allStays(properties);
  const stay = inventory.find((s) => s.id === id);
  const { state, toggleSaved, addTrip } = useDemo();
  const [gallery, setGallery] = useState(false);
  const [image, setImage] = useState(0);
  const [imageRatio, setImageRatio] = useState<number | undefined>(undefined);
  const [galleryWidth, setGalleryWidth] = useState<number | undefined>(undefined);
  const [duration, setDuration] = useState(
    () => nights(search.from, search.to) || (search.programme === "first-14-days" ? 14 : 5),
  );
  const [selection, setSelection] = useState<SearchValues>(() => ({
    ...search,
    room: stay?.roomOptions.includes(search.room) ? search.room : (stay?.roomOptions[0] ?? ""),
  }));
  const [attempt, setAttempt] = useState(false);
  const [share, setShare] = useState("Share");
  const [savedPlan, setSavedPlan] = useState(false);
  // Sticky request bar is shown only once the original in-form request button has scrolled above
  // the viewport (position detection via IntersectionObserver, no hardcoded scroll distance).
  const formCtaRef = useRef<HTMLDivElement>(null);
  const [showSticky, setShowSticky] = useState(false);
  const showStickyRef = useRef(false);
  useEffect(() => {
    const el = formCtaRef.current;
    if (!el) return;
    let raf = 0;
    // Position truth: show once the in-form button has fully scrolled above the viewport top.
    // Only commit a change (guarded by a ref) so rapid scrolling never causes redundant renders.
    const compute = () => {
      raf = 0;
      const next = el.getBoundingClientRect().bottom <= 0;
      if (next !== showStickyRef.current) {
        showStickyRef.current = next;
        setShowSticky(next);
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(compute);
    };
    // IntersectionObserver stays the primary trigger; scroll/resize/pageshow are the lightweight
    // sync that also covers direct scroll jumps, scroll restoration and viewport resizes where a
    // single IO callback can be skipped. All funnel through one rAF-throttled recompute.
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(schedule, { threshold: 0 })
        : null;
    io?.observe(el);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("pageshow", schedule);
    schedule();
    return () => {
      io?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pageshow", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  // Gallery keyboard navigation (left/right) while the viewer is open; functional updates keep the
  // handler stable without re-binding on every photo change. Escape/focus-trap come from Radix Dialog.
  const touchX = useRef<number | null>(null);
  const galleryCount = stay?.images.length ?? 0;
  useEffect(() => {
    if (!gallery || galleryCount < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setImage((i) => (i + galleryCount - 1) % galleryCount);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setImage((i) => (i + 1) % galleryCount);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gallery, galleryCount]);
  // Desktop/tablet: derive the popup width deterministically from the photo's natural aspect ratio
  // contained within a max viewport box, so portrait photos get a narrow popup and landscape a wide
  // one with no side whitespace. Recomputes on ratio change and resize; the width is applied only at
  // >=768px via CSS, so mobile keeps its full-width layout.
  useEffect(() => {
    if (!gallery || !imageRatio) return;
    const compute = () => {
      const maxW = Math.min(960, window.innerWidth - 48);
      const maxH = Math.min(window.innerHeight * 0.78, 680);
      const h = Math.min(maxH, maxW / imageRatio);
      setGalleryWidth(Math.round(h * imageRatio));
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, [gallery, imageRatio]);
  if (!stay)
    return (
      <div className="page-width">
        <EmptyState
          title="This stay is not in the current catalogue"
          text="Choose a TOLIV property or ask for availability in your preferred area."
        >
          <Button asChild>
            <Link to="/explore">Discover stays</Link>
          </Button>
          <RequestAction search={search} />
        </EmptyState>
      </div>
    );
  const selected = { ...selection, to: selection.from ? addNights(selection.from, duration) : "" };
  const error = requestError(stay, selected);
  const count = nights(selected.from, selected.to);
  const change = (next: SearchValues) => {
    setSelection(next);
    setSavedPlan(false);
  };
  const invalid = () => {
    setAttempt(true);
    document
      .getElementById("stay-request-fields")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  return (
    <section className="page-width detail-page">
      <BackLink search={search} />
      <div className="detail-title">
        <div>
          <span className="eyebrow">
            TOLIV · {stay.kind === "property" ? "PUBLIC CATALOGUE" : "LOCALITY DISCOVERY"}
          </span>
          <h1>{stay.name}</h1>
          <p>
            <MapPin size={15} />
            {stay.locality}, Bengaluru
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(canonicalListingUrl(stay.id));
                setShare("Copied");
              } catch {
                setShare("Use address bar");
              }
            }}
          >
            <Share2 />
            {share}
          </Button>
          <Button variant="outline" onClick={() => toggleSaved(stay.id)}>
            <Heart fill={state.saved.includes(stay.id) ? "currentColor" : "none"} />
            {state.saved.includes(stay.id) ? "Saved" : "Save"}
          </Button>
        </div>
      </div>
      {stay.images.length ? (
        <>
          <div className="gallery-grid">
            {stay.images.map((photo, i) => (
              <Button
                key={photo.url}
                variant="ghost"
                className={`gallery-photo gallery-photo-${i}`}
                aria-label={`Open ${stay.name} photo ${i + 1}`}
                onClick={() => {
                  setImage(i);
                  setGallery(true);
                }}
              >
                <GalleryImage
                  url={photo.url}
                  alt={`${stay.name}, ${stay.locality} — official property photograph ${i + 1}`}
                />
              </Button>
            ))}
            <Button
              className="gallery-open"
              variant="secondary"
              onClick={() => {
                setImage(0);
                setGallery(true);
              }}
            >
              View property photos
            </Button>
          </div>
          <p className="fine-print mt-3">
            Photographs matched to {stay.name} on the official TOLIV listing · Checked{" "}
            {stay.retrievedAt}. Confirm the room offered for your dates.
          </p>
        </>
      ) : (
        <div className="stay-photo">
          <PropertyPhoto stay={stay} />
        </div>
      )}
      <div className="detail-columns">
        <div className="detail-content">
          <div className="detail-summary">
            <h2>
              {stay.kind === "property"
                ? "Your stay, before you decide."
                : "Find a property in this area."}
            </h2>
            <p>
              {stay.roomOptions.length
                ? `${stay.roomOptions.join(" / ")} room options published by TOLIV`
                : "Property and room type: Confirm with TOLIV"}
            </p>
          </div>
          <p className="description">
            {stay.kind === "property"
              ? `${stay.name} is listed on TOLIV’s official ${stay.locality} page. Its public property card advertises private/shared stays, meals and cleanliness. Exact room facilities and terms need confirmation for your dates.`
              : `TOLIV lists ${stay.locality} as an area to explore. A property name, matching photographs and room details are not published in this catalogue. Confirm with TOLIV.`}
          </p>
          <div className="detail-section">
            <h2>Rooms, everyday essentials & terms</h2>
            {stay.kind === "property" ? <PropertyDetailsFacts stay={stay} /> : null}
          </div>
          <div className="detail-section">
            <h2>Price & availability</h2>
            <p>
              Exact TOLIV quote and date availability: <strong>Confirm with TOLIV</strong>.
            </p>
            {stay.monthlyBand && (
              <p>
                {stay.monthlyTier} monthly PG tier is published on this property’s official card. It
                is not a price for your proposed TOLIV duration.
              </p>
            )}
            <p>
              The public location page advertises 1–12 month stays. Every 5–28-night TOLIV request
              needs specific confirmation.
            </p>
          </div>
          <div className="detail-section">
            <h2>Good to know before you stay</h2>
            <Terms minimum={5} />
          </div>
        </div>
        <aside className="booking-panel" id="stay-request-fields">
          <span className="eyebrow">REQUEST YOUR STAY</span>
          <h2>Request this stay</h2>
          <p className="fine-print">Availability and the complete stay price: Confirm with TOLIV</p>
          <div className="date-inputs">
            <label>
              Check-in
              <Input
                type="date"
                aria-label="Check-in"
                value={selected.from}
                min={iso(new Date())}
                onChange={(e) => change({ ...selection, from: e.target.value })}
              />
            </label>
            <label>
              Check-out
              <Input type="date" aria-label="Check-out" value={selected.to} readOnly />
            </label>
          </div>
          <label className="field-label mt-4">
            Duration (nights)
            <Input
              type="number"
              inputMode="numeric"
              aria-label="Duration (nights)"
              min={5}
              max={28}
              step={1}
              value={Number.isFinite(duration) ? duration : ""}
              onChange={(e) => {
                setDuration(e.target.value === "" ? NaN : Number(e.target.value));
                setSavedPlan(false);
              }}
            />
          </label>
          <div className="duration-presets" aria-label="Duration presets">
            {stayConfig.presets.map((n) => (
              <Button
                key={n}
                variant={duration === n ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setDuration(n);
                  setSavedPlan(false);
                }}
              >
                {n === 28 ? "1 month" : `${n} nights`}
              </Button>
            ))}
          </div>
          <p className="fine-print mt-2">1 month = 28 nights</p>
          <GuestSelector
            value={selected.guests}
            onChange={(guests) => change({ ...selection, guests })}
          />
          <OptionSelect
            label="Room type"
            icon={BedDouble}
            options={["Confirm with TOLIV", ...stay.roomOptions]}
            value={selected.room || "Confirm with TOLIV"}
            onChange={(room) =>
              change({ ...selection, room: room === "Confirm with TOLIV" ? "" : room })
            }
          />
          <label className="field-label">
            Total budget (INR, optional)
            <Input
              aria-label="Total budget (INR, optional)"
              type="number"
              min="0"
              inputMode="numeric"
              value={selected.budget}
              onChange={(e) => change({ ...selection, budget: e.target.value })}
            />
          </label>
          <BudgetFields
            idPrefix="detail-budget"
            showTotal={false}
            modern
            nights={count || undefined}
            value={{
              band: selected.band,
              basis: selected.basis,
              custom: selected.daily,
              total: "",
            }}
            onChange={(b) =>
              change({
                ...selection,
                band: b.band,
                basis: b.band && b.band !== "flexible" ? b.basis || "per-unit" : "",
                daily: b.custom,
              })
            }
          />
          <OptionSelect
            label="Purpose (optional)"
            icon={Compass}
            options={["No preference", ...personas.map((p) => p.name)]}
            value={personas.find((p) => p.slug === selected.purpose)?.name || "No preference"}
            onChange={(name) =>
              change({
                ...selection,
                purpose:
                  name === "No preference"
                    ? ""
                    : (personas.find((p) => p.name === name)?.slug ?? ""),
              })
            }
          />
          <PriceBreakdown stay={stay} count={count} />
          {(attempt || selected.from) && error && (
            <p className="validation-error" role="alert">
              {Number.isInteger(duration)
                ? error
                : "Choose a whole-number duration between 5 and 28 nights."}
            </p>
          )}
          <div ref={formCtaRef} className="detail-request-cta">
            <RequestAction
              stay={stay}
              search={selected}
              error={Number.isInteger(duration) ? error : "Invalid duration"}
              onInvalid={invalid}
              className="w-full mt-4"
            />
          </div>
          <Button
            variant="link"
            className="w-full"
            onClick={() => {
              setAttempt(true);
              if (error || !Number.isInteger(duration)) {
                invalid();
                return;
              }
              addTrip(createDraft(stay.id, selected));
              setSavedPlan(true);
            }}
            disabled={savedPlan}
          >
            {savedPlan ? "Plan saved · request not sent" : "Save local plan"}
          </Button>
          <p className="fine-print text-center">
            No reservation or payment. You choose whether to send in WhatsApp.
          </p>
        </aside>
      </div>
      <div
        className={`mobile-stay-action${showSticky ? " is-visible" : ""}`}
        aria-hidden={!showSticky}
      >
        <span>
          <strong>Request this stay</strong>
          <small>Price & availability to confirm</small>
        </span>
        <RequestAction
          stay={stay}
          search={selected}
          error={Number.isInteger(duration) ? error : "Invalid duration"}
          onInvalid={invalid}
        />
      </div>
      <section className="related-section">
        <div className="section-heading">
          <h2>Other places to settle in</h2>
        </div>
        <div className="stay-grid">
          {inventory
            .filter((s) => s.id !== id && s.kind === "property")
            .slice(0, 4)
            .map((s) => (
              <StayCard key={s.id} stay={s} search={selected} />
            ))}
        </div>
      </section>
      <Dialog open={gallery} onOpenChange={setGallery}>
        <DialogContent
          className="gallery-dialog"
          style={
            galleryWidth ? ({ "--gallery-w": galleryWidth + "px" } as CSSProperties) : undefined
          }
        >
          <DialogHeader className="gallery-head">
            <span className="gallery-head-icon" aria-hidden="true">
              <Images />
            </span>
            <DialogTitle>{stay.name}</DialogTitle>
            <span className="gallery-head-spacer" aria-hidden="true" />
            <DialogDescription className="sr-only">
              Official property gallery · {image + 1} of {stay.images.length}. Confirm the offered
              room directly.
            </DialogDescription>
          </DialogHeader>
          <div
            className="gallery-stage"
            onTouchStart={(e) => {
              touchX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const sx = touchX.current;
              touchX.current = null;
              if (sx == null || stay.images.length < 2) return;
              const dx = (e.changedTouches[0]?.clientX ?? sx) - sx;
              if (Math.abs(dx) > 40)
                setImage((i) => (i + stay.images.length + (dx < 0 ? 1 : -1)) % stay.images.length);
            }}
          >
            {stay.images[image] && (
              <GalleryImage
                className="lightbox-image"
                url={stay.images[image]?.url ?? ""}
                style={
                  imageRatio ? ({ "--ratio": String(imageRatio) } as CSSProperties) : undefined
                }
                onRatio={setImageRatio}
                alt={`${stay.name}, ${stay.locality} — official photograph ${image + 1}`}
              />
            )}
            {stay.images.length > 1 && (
              <>
                <button
                  type="button"
                  className="gallery-nav gallery-prev"
                  aria-label="Previous photo"
                  onClick={() => setImage((image + stay.images.length - 1) % stay.images.length)}
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  className="gallery-nav gallery-next"
                  aria-label="Next photo"
                  onClick={() => setImage((image + 1) % stay.images.length)}
                >
                  <ChevronRight />
                </button>
              </>
            )}
            <span className="gallery-counter" aria-hidden="true">
              {image + 1} / {stay.images.length}
            </span>
          </div>
          {stay.images.length > 1 && (
            <div className="gallery-dots" role="tablist" aria-label="Choose photo">
              {stay.images.map((photo, i) => (
                <button
                  key={photo.url}
                  type="button"
                  role="tab"
                  aria-selected={i === image}
                  aria-label={`Photo ${i + 1}`}
                  className={`gallery-dot${i === image ? " is-active" : ""}`}
                  onClick={() => setImage(i)}
                />
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
export function BookingPage({ search }: { search: BookingSearch }) {
  if (search.id) return <StayPage key={search.id} id={search.id} search={search} />;
  return (
    <section className="page-width">
      <EmptyState
        title="Request a stay directly"
        text="Choose a property or discuss your requirements with TOLIV."
      >
        <Button asChild>
          <Link to="/explore/search" search={searchDefaults}>
            Find a stay
          </Link>
        </Button>
        <RequestAction search={search} />
      </EmptyState>
    </section>
  );
}
