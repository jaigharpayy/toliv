import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Search,
  MapPin,
  CalendarDays,
  Users,
  SlidersHorizontal,
  Check,
  ClipboardList,
  ListChecks,
  BedDouble,
  Briefcase,
  Wifi,
  Laptop,
  CookingPot,
  WashingMachine,
  Sparkles,
  Utensils,
  AirVent,
  Zap,
  House,
  UserRound,
  Wallet,
  ShieldCheck,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { parseISO, isValid, format, addDays } from "date-fns";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  dateError,
  iso,
  nights,
  stayConfig,
  amenityOptions,
  propertyTypes,
  searchDefaults,
  minimumNightsFor,
  type SearchValues,
} from "./inventory";
import { useCatalogueLocations } from "./catalogue";
import { GuestSelector } from "./shared";
import { personas } from "./personas";
import { BudgetFields } from "./budget-fields";
import { accommodationTypes, segments } from "@/features/stay-request/requirement";

const amenityIcons: Record<(typeof amenityOptions)[number], LucideIcon> = {
  WiFi: Wifi,
  Workspace: Laptop,
  Kitchen: CookingPot,
  Laundry: WashingMachine,
  Housekeeping: Sparkles,
  Food: Utensils,
  AC: AirVent,
  "Power backup": Zap,
};

export function DateRangePicker({
  from,
  to,
  onChange,
  minimum = stayConfig.minimumNights,
}: {
  from: string;
  to: string;
  minimum?: number;
  onChange: (from: string, to: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [applyAttempted, setApplyAttempted] = useState(false);
  const isMobile = useIsMobile();
  const selected: DateRange | undefined =
    from && isValid(parseISO(from))
      ? { from: parseISO(from), ...(to && isValid(parseISO(to)) ? { to: parseISO(to) } : {}) }
      : undefined;
  const error = dateError(from, to, minimum);
  const count = nights(from, to);
  const showValidation = Boolean(error) && (applyAttempted || (Boolean(from) && Boolean(to)));

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setApplyAttempted(false);
  };

  const handleDatesChange = (nextFrom: string, nextTo: string) => {
    onChange(nextFrom, nextTo);
    if (!dateError(nextFrom, nextTo, minimum)) {
      setApplyAttempted(false);
    }
  };

  const quickDates = (duration: number) => {
    const start = selected?.from ?? addDays(new Date(), 1);
    handleDatesChange(iso(start), iso(addDays(start, duration)));
  };

  const handleApply = () => {
    if (error) {
      setApplyAttempted(true);
      return;
    }
    setApplyAttempted(false);
    setOpen(false);
  };

  const triggerButton = (
    <Button type="button" variant="ghost" className="search-field date-trigger">
      <CalendarDays />
      <span className="search-field-copy">
        <strong>When</strong>
        <small>
          {selected?.from
            ? `${format(selected.from, "d MMM")}${selected.to ? " – " + format(selected.to, "d MMM") : " – check-out"}`
            : `Add dates · ${stayConfig.minimumNights}–${stayConfig.maximumNights} nights`}
        </small>
      </span>
    </Button>
  );

  const pickerBody = (
    <>
      <Calendar
        className="w-full p-0 [--cell-size:2.5rem]"
        classNames={{
          root: "w-full",
          months: "relative flex w-full flex-col gap-4",
          month: "flex w-full flex-col gap-4",
        }}
        mode="range"
        selected={selected}
        onSelect={(range) =>
          handleDatesChange(range?.from ? iso(range.from) : "", range?.to ? iso(range.to) : "")
        }
        disabled={{ before: new Date() }}
        defaultMonth={selected?.from ?? new Date()}
      />
      <div className="flex gap-2 mt-3 flex-wrap">
        {stayConfig.presets.map((duration) => (
          <Button
            key={duration}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => quickDates(duration)}
          >
            {duration} nights
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onChange("", "");
            setApplyAttempted(false);
          }}
        >
          Clear
        </Button>
      </div>
      <p
        className={showValidation ? "validation-error mt-3" : "fine-print mt-3"}
        aria-live="polite"
      >
        {showValidation
          ? error
          : (count > 0 && !error && `${count} nights · duration fits`) ||
            "Select check-in, then check-out."}
      </p>
    </>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetTrigger asChild>{triggerButton}</SheetTrigger>
        <SheetContent side="bottom" className="date-sheet">
          <SheetHeader className="date-sheet-head text-left">
            <SheetTitle>Make room for a longer stay</SheetTitle>
            <SheetDescription>
              {stayConfig.minimumNights}–{stayConfig.maximumNights} nights · proposed duration ·
              availability on request
            </SheetDescription>
          </SheetHeader>
          <div className="date-sheet-body">{pickerBody}</div>
          <div className="date-sheet-foot">
            <Button type="button" className="w-full h-11" onClick={handleApply}>
              Apply dates <Check />
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent
        align="center"
        side="bottom"
        sideOffset={8}
        collisionPadding={12}
        className="date-popover p-4"
      >
        <h3 className="mb-1 font-semibold">Make room for a longer stay</h3>
        <p className="fine-print mb-3">
          {stayConfig.minimumNights}–{stayConfig.maximumNights} nights · proposed duration ·
          availability on request
        </p>
        {pickerBody}
        <Button type="button" className="mt-3 w-full h-10" onClick={handleApply}>
          Apply dates <Check />
        </Button>
      </PopoverContent>
    </Popover>
  );
}

export function SearchBar({
  initial = searchDefaults,
  inputId = "destination",
  onSubmitted,
}: {
  initial?: SearchValues;
  /** Id for the destination input/label; override when a second SearchBar is mounted (e.g. the search sheet). */
  inputId?: string;
  /** Called after a valid search navigates — e.g. to close the search sheet. */
  onSubmitted?: () => void;
}) {
  const [search, setSearch] = useState<SearchValues>(() => ({ ...searchDefaults, ...initial, q: initial.q ?? '' }));
  const [destinationOpen, setDestinationOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const destInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const locations = useCatalogueLocations(destinationOpen);
  const liveLocations = Array.from(new Map([
    ...locations.localities.map((name) => [name, { name, locality: name, kind: 'Locality' as const }] as const),
    ...locations.zones.map((name) => [name, { name, locality: name, kind: 'Zone' as const }] as const),
  ].map(([key, value]) => [key.toLocaleLowerCase(), value] as const)).values());
  const query = (search.q ?? '').trim().toLowerCase();
  const matches = query
    ? liveLocations
        .filter(
          (destination) =>
            destination.name.toLowerCase().includes(query) ||
            destination.locality.toLowerCase().includes(query),
        )
        .slice(0, 8)
    : liveLocations;
  const minimum = minimumNightsFor(search);
  const error = search.from || search.to ? dateError(search.from, search.to, minimum) : "";
  const submit = () => {
    setAttempted(true);
    if (!error) {
      void navigate({ to: "/explore/search", search });
      onSubmitted?.();
    }
  };
  return (
    <div className="search-wrap">
      <div className="search-bar">
        <Popover open={destinationOpen} onOpenChange={setDestinationOpen}>
          <PopoverAnchor asChild>
            <div
              className="destination-field"
              onClick={() => {
                destInputRef.current?.focus();
                setDestinationOpen(true);
              }}
            >
              <MapPin />
              <div>
                <label htmlFor={inputId}>Where in Bengaluru?</label>
                <Input
                  ref={destInputRef}
                  id={inputId}
                  value={search.q}
                  autoComplete="off"
                  placeholder="Search zone or locality"
                  onFocus={() => setDestinationOpen(true)}
                  onChange={(event) => {
                    setSearch((current) => ({ ...current, q: event.target.value }));
                    setDestinationOpen(true);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setDestinationOpen(false);
                    } else if (event.key === "Enter") {
                      setDestinationOpen(false);
                      submit();
                    }
                  }}
                />
              </div>
            </div>
          </PopoverAnchor>
          <PopoverContent
            onOpenAutoFocus={(event) => event.preventDefault()}
            align="start"
            side="bottom"
            sideOffset={8}
            collisionPadding={12}
            className="dest-popover p-2"
          >
            <p className="fine-print px-3 py-2">PUBLISHED LOCATIONS</p>
            <div className="dest-popover-list">
              {locations.status === 'loading' && <p className="p-3 text-sm">Loading published locations…</p>}
              {locations.status === 'error' && <p className="p-3 text-sm" role="alert">Unable to load published locations. Try again.</p>}
              {matches.map((destination) => (
                <Button
                  key={destination.name}
                  type="button"
                  variant="ghost"
                  className="w-full h-auto min-h-11 justify-start py-2.5"
                  onClick={() => {
                    setSearch((current) => ({ ...current, q: destination.name }));
                    setDestinationOpen(false);
                  }}
                >
                  <MapPin />
                  <span className="text-left">
                    {destination.name}
                    <small className="block text-muted-foreground font-normal">
                      {destination.kind} · {destination.locality}
                    </small>
                  </span>
                </Button>
              ))}
              {locations.status === 'ready' && !matches.length && <p className="p-3 text-sm">No published locations match this search.</p>}
            </div>
          </PopoverContent>
        </Popover>
        <DateRangePicker
          from={search.from}
          to={search.to}
          minimum={minimum}
          onChange={(from, to) => setSearch({ ...search, from, to })}
        />
        <Popover open={guestOpen} onOpenChange={setGuestOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" className="search-field guest-trigger">
              <Users />
              <span className="search-field-copy">
                <strong>Who</strong>
                <small>
                  {search.guests} guest{search.guests > 1 ? "s" : ""}
                </small>
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side="bottom"
            sideOffset={8}
            collisionPadding={12}
            className="guest-popover z-50 p-4"
          >
            <GuestSelector
              value={search.guests}
              onChange={(guests) => setSearch({ ...search, guests })}
            />
          </PopoverContent>
        </Popover>
        <Button type="button" className="search-submit" onClick={submit}>
          <Search />
          <span>Find a stay</span>
        </Button>
      </div>
      {search.purpose && (
        <p className="search-purpose">
          Journey:{" "}
          {personas.find((persona) => persona.slug === search.purpose)?.name ?? search.purpose}
          {search.programme === "first-14-days" ? " · 14-night programme" : ""}
        </p>
      )}
      {attempted && error && (
        <p role="alert" className="validation-error mt-2">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Search-page panel. The expanded Where/When/Who panel sits at the top and scrolls away with
 * the page on mobile (it stays sticky on desktop). Once the results are scrolled, a circular
 * floating button appears above the bottom nav; tapping it opens a bottom sheet that reuses the
 * same SearchBar. Returning to the top hides the button and restores the top panel. The sheet's
 * SearchBar is keyed to the URL search, so selected location, dates and guests are preserved.
 */
export function SearchPanelWithFab({ search }: { search: SearchValues }) {
  const [showFab, setShowFab] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const showFabRef = useRef(false);
  showFabRef.current = showFab;
  const sheetOpenRef = useRef(false);
  sheetOpenRef.current = sheetOpen;

  useEffect(() => {
    // Hysteresis (show past 180px, hide under 80px) + rAF throttling avoids flicker/scroll loops.
    const SHOW_AT = 180;
    const HIDE_AT = 80;
    const narrow = window.matchMedia("(max-width: 767px)");
    let ticking = false;
    const evaluate = () => {
      ticking = false;
      if (!narrow.matches) {
        if (showFabRef.current) setShowFab(false);
        return;
      }
      if (sheetOpenRef.current) return; // keep state steady while the sheet is open
      const y = window.scrollY;
      if (y <= HIDE_AT) {
        if (showFabRef.current) setShowFab(false);
        return;
      }
      if (y >= SHOW_AT && !showFabRef.current) setShowFab(true);
    };
    const schedule = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(evaluate);
      }
    };
    window.addEventListener("scroll", schedule, { passive: true });
    narrow.addEventListener("change", schedule);
    evaluate();
    return () => {
      window.removeEventListener("scroll", schedule);
      narrow.removeEventListener("change", schedule);
    };
  }, []);

  const fabActive = showFab && !sheetOpen;

  return (
    <>
      <div className="search-page-bar search-panel-top sticky-search">
        <div className="page-width">
          <SearchBar key={JSON.stringify(search)} initial={search} />
        </div>
      </div>

      <button
        type="button"
        className={`search-fab ${fabActive ? "is-visible" : ""}`}
        onClick={() => setSheetOpen(true)}
        aria-label="Search stays"
        aria-hidden={!fabActive}
        tabIndex={fabActive ? 0 : -1}
      >
        <Search aria-hidden />
      </button>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="search-sheet">
          <span className="search-sheet-handle" aria-hidden />
          <SheetHeader className="search-sheet-head text-left">
            <SheetTitle>Find your stay</SheetTitle>
            <SheetDescription className="sr-only">
              Set your location, dates and guests, then search.
            </SheetDescription>
          </SheetHeader>
          <div className="search-sheet-body">
            {sheetOpen && (
              <SearchBar
                key={`sheet-${JSON.stringify(search)}`}
                initial={search}
                inputId="destination-sheet"
                onSubmitted={() => setSheetOpen(false)}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function FilterDrawer({
  value,
  onApply,
}: {
  value: SearchValues;
  onApply: (search: SearchValues) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.setAttribute("data-filter-open", "true");
    const place = () => {
      const header = document.querySelector(".site-header");
      const top = Math.max(0, Math.round(header?.getBoundingClientRect().bottom ?? 0));
      root.style.setProperty("--filter-top", `${top}px`);
    };
    place();
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      root.style.removeProperty("--filter-top");
      root.removeAttribute("data-filter-open");
    };
  }, [open]);
  const toggle = (amenity: string) => {
    const list = draft.amenities.split(",").filter(Boolean);
    setDraft({
      ...draft,
      amenities: (list.includes(amenity)
        ? list.filter((item) => item !== amenity)
        : [...list, amenity]
      ).join(","),
    });
  };
  const choosePurpose = (purpose: string) => {
    const persona = personas.find((item) => item.slug === purpose);
    setDraft({
      ...draft,
      purpose,
      programme: persona?.slug === "relocating-employee" ? "first-14-days" : "",
    });
  };
  const activeCount =
    (value.q ? 1 : 0) +
    (value.type !== "All stays" ? 1 : 0) +
    (value.guests > 1 ? 1 : 0) +
    value.amenities.split(",").filter(Boolean).length +
    (value.purpose ? 1 : 0) +
    (value.accommodation ? 1 : 0) +
    (value.segment ? 1 : 0) +
    (value.band ? 1 : 0) +
    (value.gender !== "Any" ? 1 : 0);
  const locations = useCatalogueLocations(open);
  const liveLocalities = [...new Set([...locations.localities, ...locations.zones])].sort();
  const customQuery = draft.q && !liveLocalities.includes(draft.q) ? draft.q : "";
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setDraft(value);
          setOpen(true);
        }}
      >
        <SlidersHorizontal />
        Filters {activeCount > 0 && <span>· {activeCount}</span>}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="filter-sheet">
          <SheetHeader className="filter-sheet-head">
            <SheetTitle>Filter & stay preferences</SheetTitle>
            <SheetDescription>
              Locality narrows the catalogue; room preferences are carried into your TOLIV WhatsApp
              request for confirmation.
            </SheetDescription>
          </SheetHeader>
          <div className="filter-body">
            <h3 className="filter-section-title">
              <SlidersHorizontal aria-hidden="true" />
              Filter catalogue
            </h3>
            <label className="field-label">
              <span className="filter-field-name">
                <MapPin aria-hidden="true" />
                Locality
              </span>
              <select
                value={draft.q}
                onChange={(event) => setDraft({ ...draft, q: event.target.value })}
              >
                <option value="">All published locations</option>
                {customQuery && <option value={customQuery}>{customQuery}</option>}
                {locations.status === 'loading' && <option disabled>Loading published locations…</option>}
                {liveLocalities.map((locality) => (
                  <option key={locality} value={locality}>
                    {locality}
                  </option>
                ))}
              </select>
              {locations.status === 'error' && <span className="fine-print" role="alert">Published locations could not be loaded.</span>}
              {locations.status === 'ready' && !liveLocalities.length && <span className="fine-print">No published locations are available.</span>}
            </label>
            <label className="field-label">
              <span className="filter-field-name">
                <BedDouble aria-hidden="true" />
                Stay type
              </span>
              <select
                value={draft.type}
                onChange={(event) => setDraft({ ...draft, type: event.target.value })}
              >
                {propertyTypes.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
              <span className="fine-print">
                All current catalogue properties offer both Private and Shared rooms.
              </span>
            </label>
            <h3 className="filter-section-title">
              <ClipboardList aria-hidden="true" />
              Request preferences
            </h3>
            <p className="fine-print mb-4">
              Carried into your stay requests and WhatsApp message. These never hide stays because
              capacity, amenities and rates are confirmed directly with TOLIV.
            </p>
            <label className="field-label">
              <span className="filter-field-name">
                <Briefcase aria-hidden="true" />
                Trip purpose
              </span>
              <select value={draft.purpose} onChange={(event) => choosePurpose(event.target.value)}>
                <option value="">Any chapter</option>
                {personas.map((persona) => (
                  <option key={persona.slug} value={persona.slug}>
                    {persona.name}
                  </option>
                ))}
              </select>
            </label>
            <GuestSelector
              value={draft.guests}
              onChange={(guests) => setDraft({ ...draft, guests })}
              icon={<Users aria-hidden="true" />}
            />
            <h4 className="filter-section-title">
              <ListChecks aria-hidden="true" />
              Requirements to confirm
            </h4>
            <div className="grid grid-cols-2 gap-3">
              {amenityOptions.map((amenity) => (
                <label key={amenity} className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={draft.amenities.split(",").includes(amenity)}
                    onChange={() => toggle(amenity)}
                  />
                  <AmenityIcon amenity={amenity} />
                  <span>{amenity}</span>
                </label>
              ))}
            </div>
            <label className="field-label mt-6">
              <span className="filter-field-name">
                <House aria-hidden="true" />
                Accommodation preference
              </span>
              <select
                value={draft.accommodation}
                onChange={(event) => setDraft({ ...draft, accommodation: event.target.value })}
              >
                <option value="">No preference</option>
                {accommodationTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="field-label">
              <span className="filter-field-name">
                <UserRound aria-hidden="true" />I am a
              </span>
              <select
                value={draft.segment}
                onChange={(event) => setDraft({ ...draft, segment: event.target.value })}
              >
                <option value="">Prefer not to say</option>
                {segments.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <BudgetFields
              icon={<Wallet aria-hidden="true" />}
              idPrefix="filter-budget"
              showTotal={false}
              value={{ band: draft.band, basis: draft.basis, custom: draft.daily, total: "" }}
              onChange={(b) =>
                setDraft({
                  ...draft,
                  band: b.band,
                  basis: b.band && b.band !== "flexible" ? b.basis || "per-unit" : "",
                  daily: b.custom,
                })
              }
            />
            <label className="field-label mt-6">
              <span className="filter-field-name">
                <ShieldCheck aria-hidden="true" />
                Guest policy preference
              </span>
              <select
                value={draft.gender}
                onChange={(event) => setDraft({ ...draft, gender: event.target.value })}
              >
                {["Any", "All guests", "Women only", "Men only"].map((gender) => (
                  <option key={gender}>{gender}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="filter-footer">
            <Button
              variant="ghost"
              onClick={() => setDraft({ ...searchDefaults, from: value.from, to: value.to })}
            >
              <RotateCcw aria-hidden="true" />
              Reset filters
            </Button>
            <Button
              onClick={() => {
                onApply(draft);
                setOpen(false);
              }}
            >
              Show stays <Search />
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
function AmenityIcon({ amenity }: { amenity: (typeof amenityOptions)[number] }) {
  const Icon = amenityIcons[amenity];
  return <Icon aria-hidden="true" />;
}
