import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowRight, BriefcaseBusiness, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateRangePicker } from "./search-controls";
import { EmptyState, PriceBreakdown, StayCard } from "./shared";
import { useCatalogue } from "./catalogue";
import {
  filterStays,
  minimumNightsFor,
  nights,
  dateError,
  addNights,
  createDraft,
  contactLink,
  searchDefaults,
  type SearchValues,
} from "./inventory";
import { personaSearch, getPersona } from "./personas";
import { useDemo } from "./demo-state";
import { ZoneSelect } from "./zone-select";
export type Funding = "employer" | "allowance" | "employee";
const fundings: readonly Funding[] = ["employer", "allowance", "employee"];
/** Relocation selections kept in the /relocate URL so back navigation and refresh restore them. */
export interface RelocateParams {
  zone?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  funding?: Funding | undefined;
  allowance?: number | undefined;
}
/** Accepts only well-formed values; anything invalid becomes undefined so the page falls back to its defaults.
 *  Every key is returned explicitly: the router merges parent (raw) search params under this result. */
export function validateRelocateSearch(raw: Record<string, unknown>): RelocateParams {
  // The router JSON-decodes number-like values, so accept finite numbers as text too.
  const text = (key: string) => {
    const value = raw[key];
    return typeof value === "string"
      ? value.trim()
      : typeof value === "number" && Number.isFinite(value)
        ? String(value)
        : "";
  };
  const out: RelocateParams = {
    zone: undefined,
    from: undefined,
    to: undefined,
    funding: undefined,
    allowance: undefined,
  };
  const zone = text("zone");
  if (zone && zone.length <= 80) out.zone = zone;
  const from = text("from"),
    to = text("to");
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(to) &&
    !dateError(from, to, minimumNightsFor({ programme: "first-14-days" }))
  ) {
    out.from = from;
    out.to = to;
  }
  const funding = text("funding");
  if ((fundings as readonly string[]).includes(funding)) out.funding = funding as Funding;
  const allowance = text("allowance");
  if (/^\d{1,9}(\.\d{1,2})?$/.test(allowance)) out.allowance = Number(allowance);
  return out;
}
export function initialReviewStatus(_funding: Funding) {
  return "Request not sent" as const;
}
export function defaultRelocationSearch(): SearchValues {
  const persona = getPersona("relocating-employee");
  return {
    ...(persona ? personaSearch(persona) : searchDefaults),
    programme: "first-14-days",
    collection: "",
    q: "",
  };
}
type ZonedStay = { zone?: string | undefined };
/** Unique published zones: blanks dropped, de-duplicated case-insensitively, sorted alphabetically. */
export function relocationZones(properties: readonly ZonedStay[]): string[] {
  const unique = new Map<string, string>();
  for (const item of properties) {
    const zone = (item.zone ?? "").trim();
    if (zone && !unique.has(zone.toLowerCase())) unique.set(zone.toLowerCase(), zone);
  }
  return [...unique.values()].sort((a, b) => a.localeCompare(b));
}
/** Keeps the chosen zone while it still exists; otherwise falls back to the first zone (or '' when none). */
export function resolveZone(choice: string, zones: readonly string[]): string {
  return zones.find((zone) => zone.toLowerCase() === choice.trim().toLowerCase()) ?? zones[0] ?? "";
}
/** Exact, case-insensitive zone match — never name, locality or substring matching. */
export function staysInZone<T extends ZonedStay>(stays: readonly T[], zone: string): T[] {
  const key = zone.trim().toLowerCase();
  return key ? stays.filter((stay) => (stay.zone ?? "").trim().toLowerCase() === key) : [];
}
const checklist = [
  {
    group: "Before arrival",
    items: [
      "Save check-in window and host instructions",
      "Plan the route from arrival point to the stay",
      "Keep government ID and joining documents with you",
    ],
  },
  {
    group: "First workday",
    items: [
      "Test the commute at the actual workday time",
      "Check WiFi and workspace for your first calls",
      "Locate breakfast, water and everyday essentials",
    ],
  },
  {
    group: "Settle in",
    items: [
      "Confirm house rules and deposit terms in writing",
      "Find laundry, groceries and a nearby pharmacy",
      "Give yourself a weekend to learn the neighbourhood",
    ],
  },
  {
    group: "Search for a permanent home",
    items: [
      "Compare morning and evening commute routes",
      "Visit homes at different times of day",
      "Read lease, notice and deposit terms before signing",
    ],
  },
];

export function RelocatePage() {
  const params = useSearch({ from: "/relocate" });
  const navigate = useNavigate();
  const [search, setSearch] = useState<SearchValues>(() => ({
    ...defaultRelocationSearch(),
    ...(params.from && params.to ? { from: params.from, to: params.to } : {}),
  }));
  const [funding, setFunding] = useState<Funding>(params.funding ?? "employer");
  const [allowance, setAllowance] = useState(
    params.allowance !== undefined ? String(params.allowance) : "",
  );
  const [stayId, setStayId] = useState("");
  const [zoneChoice, setZoneChoice] = useState(params.zone ?? "");
  const [reviewFocus, setReviewFocus] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const [saved, setSaved] = useState(false);
  const [concierge, setConcierge] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const { addTrip } = useDemo();
  const catalogue = useCatalogue();
  const zones = relocationZones(catalogue.properties);
  const zone = resolveZone(zoneChoice, zones);
  // Mirror selections into the URL (replace, not push) so Back and refresh restore them without extra history entries.
  const urlZone = zones.length ? zone : zoneChoice;
  const urlAllowance =
    funding === "allowance" && /^\d{1,9}(\.\d{1,2})?$/.test(allowance.trim())
      ? allowance.trim()
      : "";
  useEffect(() => {
    const next: RelocateParams = {
      ...(urlZone ? { zone: urlZone } : {}),
      ...(search.from && search.to && !dateError(search.from, search.to, minimumNightsFor(search))
        ? { from: search.from, to: search.to }
        : {}),
      funding,
      ...(urlAllowance ? { allowance: Number(urlAllowance) } : {}),
    };
    if (
      next.zone === params.zone &&
      next.from === params.from &&
      next.to === params.to &&
      next.funding === params.funding &&
      next.allowance === params.allowance
    )
      return;
    void navigate({ to: "/relocate", search: next, replace: true, resetScroll: false });
  }, [urlZone, search.from, search.to, funding, urlAllowance]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Request this stay" on a card opens step 4 below; bring it into view and move focus there for keyboard and screen-reader users.
  useEffect(() => {
    if (!reviewFocus || !stayId) return;
    setReviewFocus(false);
    reviewHeading.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    reviewHeading.current?.focus({ preventScroll: true });
  }, [reviewFocus, stayId]);
  // Property cards carry only the booking context the request form reads, not hidden journey filters.
  const cardSearch: SearchValues = {
    ...searchDefaults,
    from: search.from,
    to: search.to,
    guests: search.guests,
    programme: search.programme,
    purpose: search.purpose,
  };
  const minimum = minimumNightsFor(search);
  const results = staysInZone(filterStays({ ...search, q: "" }, catalogue.properties), zone);
  const stay = catalogue.properties.find((item) => item.id === stayId);
  const count = nights(search.from, search.to);
  const error =
    dateError(search.from, search.to, minimum) ||
    (!search.from || !search.to ? "Choose proposed dates." : "");
  const allowanceError =
    allowance !== "" && (!Number.isFinite(Number(allowance)) || Number(allowance) < 0);
  const fundingName =
    funding === "employer"
      ? "Employer sponsored"
      : funding === "allowance"
        ? "Relocation allowance"
        : "Employee pays";
  const allowanceValue =
    funding === "allowance" && allowance !== "" ? Number(allowance) : undefined;
  const change = (next: SearchValues) => {
    setSearch(next);
    setStayId("");
    setSaved(false);
  };
  return (
    <>
      <section className="relocation-hero page-width">
        <div>
          <span className="eyebrow">
            <BriefcaseBusiness /> YOUR FIRST 14 DAYS
          </span>
          <h1>
            Start work with a home base.
            <br />
            Find your forever place later.
          </h1>
          <p>
            Propose a furnished base near work, request a written quote and leave room to find a
            permanent home at your own pace.
          </p>
        </div>
        <div className="programme-facts">
          <span>
            <strong>14</strong> proposed nights
          </span>
          <span>
            <strong>3</strong> funding options
          </span>
        </div>
      </section>
      <section className="relocation-planner page-width">
        <div className="planner-controls">
          <span className="eyebrow">1 · CHOOSE YOUR BASE</span>
          <h2>Near work, on your dates.</h2>
          <ZoneSelect
            label="Select your zone"
            zones={zones}
            value={zone}
            onChange={(next) => {
              setZoneChoice(next);
              setStayId("");
              setSaved(false);
            }}
            placeholder={
              catalogue.status === "ready"
                ? "No zones published yet"
                : catalogue.status === "error"
                  ? "Zones unavailable"
                  : "Loading zones…"
            }
          />
          <div className="planner-duration">
            <span>Proposed duration</span>
            {[5, 7, 14, 21, 28].map((duration) => (
              <Button
                key={duration}
                size="sm"
                variant={count === duration ? "default" : "outline"}
                onClick={() => {
                  if (search.from) change({ ...search, to: addNights(search.from, duration) });
                }}
              >
                {duration} nights
              </Button>
            ))}
          </div>
          <label className="field-label mt-4">
            Duration (nights)
            <Input
              type="number"
              min="5"
              max="28"
              step="1"
              value={count}
              onChange={(e) =>
                change({ ...search, to: addNights(search.from, Number(e.target.value)) })
              }
            />
            <span className="fine-print">1 month = 28 nights</span>
          </label>
          <DateRangePicker
            from={search.from}
            to={search.to}
            onChange={(from, to) => change({ ...search, from, to })}
          />
          <p className="fine-print">
            Default 14 nights; choose any whole duration from 5 to 28 nights. Public PG pages
            advertise 1–12 month stays. Shorter dates and extensions require confirmation.
          </p>
          {error && (
            <p className="validation-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <aside className="framed-tool">
          <span className="eyebrow">2 · PROPOSED FUNDING</span>
          <h2>How would you fund the stay?</h2>
          <div className="funding-options">
            {(
              [
                ["employer", "Employer sponsored", "Subject to employer and TOLIV approval."],
                [
                  "allowance",
                  "Relocation allowance",
                  "Proposed allowance, not confirmed benefits or costs.",
                ],
                ["employee", "Employee pays", "Request a quote first. No payment collected here."],
              ] as const
            ).map(([value, label, description]) => (
              <label
                className={funding === value ? "funding-option selected" : "funding-option"}
                key={value}
              >
                <input
                  type="radio"
                  name="funding"
                  checked={funding === value}
                  onChange={() => {
                    setFunding(value);
                    setSaved(false);
                  }}
                />
                <span>
                  <strong>{label}</strong>
                  <small>{description}</small>
                </span>
              </label>
            ))}
          </div>
          {funding === "allowance" && (
            <label className="field-label mt-4">
              Proposed allowance (₹)
              <Input
                type="number"
                min="0"
                placeholder="To be agreed"
                value={allowance}
                onChange={(e) => {
                  setAllowance(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
          )}
          <p className="notice mt-4">
            No employer partnership or approval is implied. Employee contribution can only be
            calculated after an exact quote is agreed.
          </p>
        </aside>
      </section>
      <section className="page-width inventory-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">3 · EXPLORE TOLIV</span>
            <h2>Choose where your chapter begins.</h2>
            <p>
              {zone || "No zone selected"} · {count} proposed nights · availability on request
            </p>
          </div>
        </div>
        {results.length ? (
          <div className="relocation-results">
            {results.map((item) => (
              <article
                className={stayId === item.id ? "relocation-choice selected" : "relocation-choice"}
                key={item.id}
              >
                <StayCard
                  stay={item}
                  search={cardSearch}
                  compare={false}
                  onRequest={() => {
                    setStayId(item.id);
                    setSaved(false);
                    setReviewFocus(true);
                  }}
                />
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Try another locality or check your dates"
            text="These are catalogue options, not date-confirmed rooms."
          >
            <Button asChild>
              <Link to="/explore/search" search={search}>
                Open full search
              </Link>
            </Button>
          </EmptyState>
        )}
      </section>
      {stay && (
        <section
          id="relocation-review"
          className="relocation-review page-width"
          aria-label="Review your proposal"
        >
          <div>
            <span className="eyebrow">4 · REVIEW YOUR PROPOSAL</span>
            <h2 ref={reviewHeading} tabIndex={-1}>
              {stay.name}
            </h2>
            <p>
              {search.from} → {search.to} · {fundingName}, subject to approval
            </p>
            <PriceBreakdown stay={stay} count={count} />
          </div>
          <aside className="framed-tool">
            <span className="status-pill">Request not sent</span>
            <h2>Ready for a conversation.</h2>
            <p className="fine-print">
              Save your local plan or review and send an enquiry through official TOLIV contact.
              Delivery and approval cannot be checked here.
            </p>
            {allowanceError && (
              <p className="validation-error">Enter a valid non-negative allowance.</p>
            )}
            <Button
              variant="outline"
              className="w-full mt-4"
              disabled={saved || Boolean(error) || allowanceError}
              onClick={() => {
                addTrip(createDraft(stay.id, search, "Stay request", fundingName, allowanceValue));
                setSaved(true);
              }}
            >
              {saved ? "Plan saved · not sent" : "Save local relocation plan"}
            </Button>
            {!error && !allowanceError && (
              <Button asChild className="w-full mt-4">
                <a
                  href={contactLink(
                    stay,
                    search,
                    "14-night relocation request",
                    fundingName,
                    allowanceValue,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Continue on WhatsApp <ArrowRight />
                </a>
              </Button>
            )}
            {saved && (
              <Button variant="link" asChild>
                <Link to="/explore/trips">View local plan in My trips</Link>
              </Button>
            )}
          </aside>
        </section>
      )}
      <section className="concierge-section page-width">
        <div>
          <span className="eyebrow">
            <ClipboardCheck /> OPTIONAL ARRIVAL CHECKLIST
          </span>
          <h2>A checklist for the life around the stay.</h2>
          <p>Keep what helps. Nothing is booked, sent or activated.</p>
          <label className="checkbox-label terms-checkbox">
            <input
              type="checkbox"
              checked={concierge}
              onChange={(e) => setConcierge(e.target.checked)}
            />
            Include my arrival and settling-in checklist.
          </label>
        </div>
        {concierge && (
          <div className="checklist-grid">
            {checklist.map((group) => (
              <article key={group.group}>
                <h3>{group.group}</h3>
                {group.items.map((item) => (
                  <label className="checkbox-label" key={item}>
                    <input
                      type="checkbox"
                      checked={checked.includes(item)}
                      onChange={() =>
                        setChecked((current) =>
                          current.includes(item)
                            ? current.filter((entry) => entry !== item)
                            : [...current, item],
                        )
                      }
                    />
                    {item}
                  </label>
                ))}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
