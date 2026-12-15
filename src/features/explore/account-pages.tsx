import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowLeftRight,
  MessageCircle,
  CalendarDays,
  Building2,
  FileCheck2,
  BedDouble,
  UsersRound,
} from "lucide-react";
import { OptionSelect } from "./zone-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useDemo } from "./demo-state";
import { StayCard, EmptyState, SupportDialog, PropertyPhoto } from "./shared";
import { useCatalogue } from "./catalogue";
import {
  allStays,
  money,
  localities,
  dateError,
  nights,
  searchDefaults,
  propertyTypes,
  filterStays,
  contactLink,
  buildWhatsAppUrl,
  type DemoTrip,
} from "./inventory";
export function SavedPage() {
  const { state, ready, toggleCompare } = useDemo();
  const catalogue = useCatalogue();
  const inventory = allStays(catalogue.properties).filter((s) => s.kind === "property");
  const saved = inventory.filter((s) => state.saved.includes(s.id));
  const compared = inventory.filter((s) => state.compare.includes(s.id));
  return (
    <section className="page-width account-page">
      <span className="eyebrow">MAKE YOURSELF A SHORTLIST</span>
      <h1>Your saved spaces.</h1>
      <p className="muted-copy">A little closer to finding your home away from home.</p>
      {!ready || catalogue.status !== "ready" ? (
        <p role="status">
          {catalogue.status === "error"
            ? "We couldn’t load stays right now."
            : "Loading your selections…"}
        </p>
      ) : saved.length ? (
        <div className="stay-grid mt-8">
          {saved.map((s) => (
            <StayCard key={s.id} stay={s} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Your next chapter is still out there"
          text="Save the stays you like, then compare up to three side by side."
        >
          <Button asChild>
            <Link to="/explore">
              Discover stays <ArrowRight />
            </Link>
          </Button>
        </EmptyState>
      )}
      {compared.length > 0 && (
        <section className="compare-section">
          <div className="section-heading">
            <h2>
              <ArrowLeftRight className="inline mr-2" />
              Compare your fit
            </h2>
            <p>{compared.length} of 3 options</p>
          </div>
          <div className="compare-scroll">
            <table>
              <thead>
                <tr>
                  <th>Public catalogue comparison</th>
                  {compared.map((s) => (
                    <th key={s.id}>
                      <div className="compare-stay-header">
                        <span>{s.name}</span>
                        <Button variant="ghost" size="icon" className="compare-stay-link" asChild>
                          <Link
                            to="/explore/stay/$id"
                            params={{ id: s.id }}
                            search={searchDefaults}
                            aria-label={`View ${s.name}`}
                            title={`View ${s.name}`}
                          >
                            <ArrowRight />
                          </Link>
                        </Button>
                      </div>
                      <Button variant="link" onClick={() => toggleCompare(s.id)}>
                        Remove
                      </Button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  "Locality",
                  "Room options",
                  "Monthly PG guidance",
                  "Exact TOLIV quote",
                  "Availability",
                  "Capacity & amenities",
                  "Source",
                ].map((field) => (
                  <tr key={field}>
                    <th>{field}</th>
                    {compared.map((s) => (
                      <td key={s.id}>
                        {field === "Locality" ? (
                          s.locality
                        ) : field === "Room options" ? (
                          s.roomOptions.join(" / ")
                        ) : field === "Monthly PG guidance" ? (
                          s.monthlyBand ? (
                            `${money(s.monthlyBand[0])}–${money(s.monthlyBand[1])} / month`
                          ) : (
                            "Ask TOLIV"
                          )
                        ) : field === "Exact TOLIV quote" ? (
                          "On request"
                        ) : field === "Availability" ? (
                          "On request"
                        ) : field === "Source" ? (
                          <>TOLIV · {s.retrievedAt}</>
                        ) : (
                          "To confirm"
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </section>
  );
}
export function TripsPage() {
  const { state, ready, extend, reset } = useDemo();
  const catalogue = useCatalogue();
  const inventory = allStays(catalogue.properties);
  const [support, setSupport] = useState(false);
  const [extension, setExtension] = useState<DemoTrip | null>(null);
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  return (
    <section className="page-width account-page">
      <div className="section-heading">
        <div>
          <span className="eyebrow">YOUR BENGALURU CHAPTERS</span>
          <h1>My trips.</h1>
          <p>Local plans · Request not sent · no reservations</p>
        </div>
        <Button variant="outline" asChild>
          <a
            href={contactLink(undefined, undefined, "Support for my stay plans")}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle />
            Contact & help
          </a>
        </Button>
      </div>
      {!ready ? (
        <p role="status">Loading your plans…</p>
      ) : !state.trips.length ? (
        <EmptyState
          title="A new chapter awaits"
          text="Explore a stay, propose your dates and save a local plan. Send your enquiry separately through official TOLIV contact."
        >
          <Button asChild>
            <Link to="/explore">
              Find your stay <ArrowRight />
            </Link>
          </Button>
        </EmptyState>
      ) : (
        <div className="trip-list">
          {state.trips.map((t) => {
            const p = inventory.find((p) => p.id === t.stayId);
            if (!p) return null;
            const search = {
              ...searchDefaults,
              from: t.from,
              to: t.extensionTo || t.to,
              guests: t.guests,
              room: t.room ?? "",
              budget: t.budget ?? "",
              purpose: t.purpose ?? "",
              band: t.band ?? "",
              basis: t.basis ?? "",
              daily: t.daily ?? "",
              accommodation: t.accommodation ?? "",
              segment: t.segment ?? "",
            };
            return (
              <article key={t.id} className="trip-row">
                <PropertyPhoto stay={p} />
                <div>
                  <span className="eyebrow">Request not sent</span>
                  <h2>{p.name}</h2>
                  <p>
                    {t.from} → {t.to} · {nights(t.from, t.to)} proposed nights · {t.guests} guest(s)
                  </p>
                  <p className="fine-print">
                    {t.mode}
                    {t.funding && ` · ${t.funding}, subject to approval`}
                    {t.extensionTo && ` · Proposed extension to ${t.extensionTo}`}
                  </p>
                </div>
                <div className="trip-actions">
                  <Button asChild>
                    <a
                      href={contactLink(p, search, t.mode, t.funding, t.allowance)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Continue on WhatsApp <ArrowRight />
                    </a>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link to="/explore/stay/$id" params={{ id: p.id }} search={search}>
                      View stay
                    </Link>
                  </Button>
                  {t.mode === "Stay request" && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setExtension(t);
                        setTo("");
                        setError("");
                      }}
                    >
                      <CalendarDays />
                      Plan extension
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {state.trips.length > 0 && (
        <Button variant="link" className="mt-6" onClick={() => setResetOpen(true)}>
          Clear local selections
        </Button>
      )}
      <SupportDialog open={support} onOpenChange={setSupport} />
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear local plans?</DialogTitle>
            <DialogDescription>
              This removes saved stays, comparisons and unsent plans from this browser only.
            </DialogDescription>
          </DialogHeader>
          <Button
            variant="destructive"
            onClick={() => {
              reset();
              setResetOpen(false);
            }}
          >
            Clear local data
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(extension)}
        onOpenChange={(v) => {
          if (!v) setExtension(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>A little more time?</DialogTitle>
            <DialogDescription>
              Proposed extra dates only. Availability, a new quote and approval are required.
              Request not sent.
            </DialogDescription>
          </DialogHeader>
          <label className="field-label">
            Proposed new check-out
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          {error && (
            <p role="alert" className="validation-error">
              {error}
            </p>
          )}
          <Button
            onClick={() => {
              if (!extension) return;
              const invalid = dateError(extension.from, to);
              if (!to || invalid) {
                setError(invalid || "Choose a new check-out date.");
                return;
              }
              extend(extension.id, to);
              setExtension(null);
            }}
          >
            Save extension to local plan
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
export function CorporatePage() {
  const [team, setTeam] = useState(4);
  const [locality, setLocality] = useState("Bellandur");
  const [show, setShow] = useState(false);
  const search = { ...searchDefaults, q: locality, guests: team };
  const catalogue = useCatalogue();
  const results = filterStays(search, catalogue.properties);
  return (
    <section className="page-width account-page">
      <span className="eyebrow">TOLIV for teams</span>
      <h1>One project. A place for everyone.</h1>
      <p className="muted-copy">
        Plan extended stays for your project team. Request a written quote and confirm rooms before
        commitment.
      </p>
      <div className="corporate-layout">
        <div className="corporate-copy">
          <Building2 size={42} className="text-primary" />
          <h2>A working base, not just a room.</h2>
          <p>
            Room allocation, team capacity, workspace and everyday requirements need confirmation
            with TOLIV. No company account, approval or booking is created here.
          </p>
          <Button variant="link" asChild>
            <Link to="/companies">
              Plan company sponsorship <ArrowRight />
            </Link>
          </Button>
        </div>
        <div className="framed-tool modern-form team-fit">
          <h2>Find your team’s fit</h2>
          <OptionSelect
            label="Team size"
            icon={UsersRound}
            options={[2, 3, 4, 5, 6].map((n) => `${n} guests`)}
            value={`${team} guests`}
            onChange={(next) => setTeam(Number.parseInt(next, 10))}
          />
          <OptionSelect
            label="Preferred locality"
            options={localities}
            value={locality}
            onChange={setLocality}
          />
          <div className="form-actions">
            <Button variant="cta" asChild>
              <a
                href={contactLink(undefined, search, "Corporate team stay")}
                target="_blank"
                rel="noopener noreferrer"
              >
                Request team stays <ArrowRight />
              </a>
            </Button>
            <Button variant="outline" onClick={() => setShow(true)}>
              Explore team options <ArrowRight />
            </Button>
          </div>
        </div>
      </div>
      {show && (
        <section className="mt-10">
          <h2 className="mb-5">Places to discuss with TOLIV</h2>
          <p className="fine-print mb-5">Team size is a request, not confirmed room capacity.</p>
          <div className="stay-grid">
            {results.map((s) => (
              <StayCard key={s.id} stay={s} search={search} />
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
export function OwnersPage() {
  const [locality, setLocality] = useState("Koramangala");
  const [type, setType] = useState("Private");
  const [capacity, setCapacity] = useState(1);
  const [outline, setOutline] = useState(false);
  const href = buildWhatsAppUrl({
    area: locality,
    room: type,
    guests: capacity,
    journey: "Owner listing enquiry",
  });
  return (
    <section className="page-width account-page">
      <span className="eyebrow">YOUR SPACE. YOUR TERMS.</span>
      <h1>Longer stays, thoughtfully hosted.</h1>
      <p className="muted-copy">
        Prepare a local property outline, then discuss it directly with TOLIV.
      </p>
      <div className="owner-layout">
        <div>
          <h2>Clarity makes a better stay.</h2>
          <div className="owner-principles">
            <FileCheck2 />
            <h3>An outline, not a listing</h3>
            <p>
              No ownership verification, listing acceptance, income or occupancy guarantee is
              implied.
            </p>
            <CalendarDays />
            <h3>Agree terms in writing</h3>
            <p>
              Rates, availability, guest policies and any listing arrangement need direct agreement.
              No address or owner contact is collected here.
            </p>
          </div>
        </div>
        <div className="framed-tool modern-form">
          <h2>Property outline</h2>
          <OptionSelect
            label="Locality"
            options={localities}
            value={locality}
            onChange={(next) => {
              setLocality(next);
              setOutline(false);
            }}
          />
          <OptionSelect
            label="Proposed room option"
            icon={BedDouble}
            options={propertyTypes.slice(1)}
            value={type}
            onChange={setType}
          />
          <label className="field-label">
            Proposed guest capacity
            <span className="input-icon">
              <UsersRound aria-hidden />
              <Input
                type="number"
                min="1"
                max="6"
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
              />
            </span>
          </label>
          {outline && (!Number.isInteger(capacity) || capacity < 1 || capacity > 6) && (
            <p className="validation-error" role="alert">
              Choose a whole-number capacity from 1 to 6.
            </p>
          )}
          <Button variant="cta" asChild className="w-full">
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                setOutline(true);
                if (!Number.isInteger(capacity) || capacity < 1 || capacity > 6) e.preventDefault();
              }}
            >
              Discuss with TOLIV <ArrowRight />
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
