import { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BadgeIndianRupee,
  BedDouble,
  Building2,
  CalendarDays,
  Calculator,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  Clock3,
  FileCheck2,
  Handshake,
  Home,
  Landmark,
  MessageCircle,
  MessageSquare,
  Search,
  UsersRound,
  WalletCards,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { OptionSelect } from "./zone-select";
import { buildWhatsAppUrl, stayConfig } from "./inventory";
import { submitOwnerEnquiry } from "./owner-enquiries-api";

const propertyTypes = [
  "PG / co-living",
  "Furnished flat",
  "Studio",
  "Serviced apartment",
  "Hotel room",
];
const propertyTypeIcons: Record<string, LucideIcon> = {
  "PG / co-living": Building2,
  "Furnished flat": Home,
  Studio: BedDouble,
  "Serviced apartment": Landmark,
  "Hotel room": Building2,
};
const faqs = [
  [
    "What spaces can I discuss with TOLIV?",
    "PGs, co-living rooms, furnished flats, studios, serviced apartments and hotel rooms can be discussed. Suitability, availability and listing terms require direct confirmation.",
  ],
  [
    "What stay durations do you support?",
    `The current TOLIV customer rule is ${stayConfig.minimumNights}–${stayConfig.maximumNights} nights. Exact dates and availability must be confirmed with TOLIV.`,
  ],
  [
    "Is the calculator a quote?",
    "No. It is an illustrative gross-revenue calculation using your own proposed rate, units and nights. It is not a payout, occupancy or income guarantee.",
  ],
  [
    "How does the owner enquiry work?",
    "The form prepares a context-only WhatsApp message. Nothing is saved or submitted to TOLIV until you explicitly open and send the WhatsApp handoff.",
  ],
  [
    "What happens after I enquire?",
    "TOLIV can review suitability, align terms in writing and discuss accurate photos, amenities, availability and guest expectations before any listing decision.",
  ],
  [
    "Are amenities guaranteed?",
    "No. The amenities section is a preparation checklist. Only property-specific facts confirmed by TOLIV should be presented to guests.",
  ],
  [
    "Do you guarantee occupancy or demand?",
    "No. Guest demand, availability, pricing and any listing arrangement require separate confirmation.",
  ],
];
const lifecycle = [
  "Request received",
  "Suitability and terms reviewed",
  "Guest details shared when appropriate",
  "Check-in agreed",
  "Stay and support",
  "Extension if available",
  "Check-out and inspection",
  "Any agreed payout handled",
];
const checklist = {
  Essentials: [
    "Clean sleeping space and linen",
    "Secure entry and lockable storage",
    "Reliable water and power",
    "Accurate locality and room details",
  ],
  Recommended: [
    "Wi-Fi and workspace",
    "Housekeeping or laundry arrangement",
    "Kitchen, meals or common-area information",
    "Backup and support contacts",
  ],
  Premium: [
    "Attached bathroom or AC",
    "Parking, balcony or view",
    "Shared lounge or recreation",
    "Coordinated check-in",
  ],
};

// Authentic WhatsApp mark (speech bubble + phone glyph), official brand green.
// Inline SVG, no dependency; matches the mark reused elsewhere in the project.
function WhatsAppMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="#25D366"
      aria-hidden="true"
      focusable="false"
      style={{ width: 20, height: 20 }}
    >
      <path d="M.057 24l1.687-6.163a11.867 11.867 0 0 1-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 0 1 8.413 3.488 11.824 11.824 0 0 1 3.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 0 1-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.82 9.82 0 0 0 1.511 5.26l-.999 3.648 3.776-.99zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.876 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
    </svg>
  );
}

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function OwnersPage() {
  const [enquiry, setEnquiry] = useState({
    type: propertyTypes[0] ?? "PG / co-living",
    locality: "",
    units: "1",
    rate: "",
    name: "",
    phone: "",
    notes: "",
  });
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [submissionKey] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [mode, setMode] = useState<"pg" | "flat">("pg");
  const [rate, setRate] = useState("");
  const [units, setUnits] = useState("1");
  const [nights, setNights] = useState("15");
  const [amenityTab, setAmenityTab] = useState<keyof typeof checklist>("Essentials");
  const [faqQuery, setFaqQuery] = useState("");
  const filteredFaqs = useMemo(
    () => faqs.filter(([q, a]) => `${q} ${a}`.toLowerCase().includes(faqQuery.toLowerCase())),
    [faqQuery],
  );
  const gross = Math.round(
    Math.max(0, Number(rate) || 0) *
      Math.max(1, Number(units) || 1) *
      Math.max(0, Number(nights) || 0),
  );
  const whatsapp = buildWhatsAppUrl({
    ownerEnquiry: true,
    area: enquiry.locality,
    room: enquiry.type,
    capacity: Number(enquiry.units) || 1,
    nightlyRate: enquiry.rate,
    ownerName: enquiry.name,
    ownerPhone: enquiry.phone,
    journey: "Owner listing enquiry",
    request: enquiry.notes,
  });
  const continueStep = () => {
    setError("");
    if (step === 1 && !enquiry.locality.trim()) return setError("Add the property locality.");
    if (
      step === 2 &&
      (!Number.isInteger(Number(enquiry.units)) ||
        Number(enquiry.units) < 1 ||
        Number(enquiry.units) > 500)
    )
      return setError("Use a whole-number capacity from 1 to 500.");
    if (step < 4) setStep(step + 1);
  };
  const submit = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setError("");
    if (!enquiry.name.trim() || !enquiry.phone.trim()) { setError("Add your name and phone number."); return; }
    if (saved) { window.open(whatsapp, "_blank", "noopener,noreferrer"); return; }
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    const popup = window.open("about:blank", "_blank");
    try {
      await submitOwnerEnquiry({ submissionKey, spaceType: enquiry.type, locality: enquiry.locality.trim(), capacity: Number(enquiry.units), nightlyRatePaise: enquiry.rate ? Math.round(Number(enquiry.rate) * 100) : null, ownerName: enquiry.name.trim(), ownerPhone: enquiry.phone.trim(), notes: enquiry.notes.trim() || null });
      setSaved(true);
      if (popup) popup.location.href = whatsapp; else window.location.href = whatsapp;
    } catch (e) { popup?.close(); submitLock.current = false; setError(e instanceof Error ? e.message : "Unable to save your enquiry. Try again."); }
    finally { setSubmitting(false); }
  };
  return (
    <section className="page-width owner-landing">
      <div className="owner-back">
        <Button variant="link" onClick={() => window.history.back()}>
          ← Back
        </Button>
      </div>
      <section className="owner-hero">
        <div>
          <span className="eyebrow">TOLIV · PROPERTY PARTNERS</span>
          <h1>Your space. More possibilities.</h1>
          <p className="muted-copy">
            Share vacant rooms, furnished flats and stays for{" "}
            <strong>
              {stayConfig.minimumNights}–{stayConfig.maximumNights} nights
            </strong>{" "}
            with people moving to Bengaluru. Start with a conversation, not a commitment.
          </p>
          <div className="owner-actions">
            <Button variant="cta" onClick={() => scrollTo("owner-enquire")}>
              Become a TOLIV partner <ArrowRight />
            </Button>
            <Button variant="outline" asChild>
              <a
                href={buildWhatsAppUrl({ journey: "Owner listing enquiry" })}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsAppMark /> Skip to WhatsApp
              </a>
            </Button>
          </div>
        </div>
        <div className="owner-hero-note">
          <Building2 />
          <strong>Prepared for a better conversation</strong>
          <span>Accurate details, clear terms and guest-ready expectations.</span>
        </div>
      </section>
      <ul className="owner-offer">
        <li>
          <BadgeIndianRupee />
          <span>Terms agreed before any listing</span>
        </li>
        <li>
          <WalletCards />
          <span>Commercial terms discussed directly</span>
        </li>
        <li>
          <Clock3 />
          <span>Clear response expectations</span>
        </li>
        <li>
          <BedDouble />
          <span>
            {stayConfig.minimumNights}–{stayConfig.maximumNights} night stays
          </span>
        </li>
      </ul>
      <nav className="owner-anchors" aria-label="Owner page sections">
        {(
          [
            ["Benefits", "owner-benefits", Handshake],
            ["Calculator", "owner-calculator", Calculator],
            ["Onboarding", "owner-onboarding", ClipboardList],
            ["Amenities", "owner-amenities", BedDouble],
            ["Stay lifecycle", "owner-lifecycle", Workflow],
            ["FAQ", "owner-faq", CircleHelp],
            ["Enquire", "owner-enquire", MessageSquare],
          ] as [string, string, LucideIcon][]
        ).map(([label, id, Icon]) => (
          <button key={id} onClick={() => scrollTo(id)}>
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
      <section id="owner-benefits" className="owner-section">
        <span className="eyebrow">WHY PARTNER WITH TOLIV</span>
        <h2>Make the space you already have work harder.</h2>
        <div className="owner-card-grid">
          {(
            [
              [
                "Clarity first",
                "Discuss suitability, availability, pricing and guest expectations before anything is promised.",
                FileCheck2,
              ],
              [
                "Longer-stay fit",
                "TOLIV focuses on furnished stays within the current five-to-twenty-eight-night customer rule.",
                CalendarDays,
              ],
              [
                "Accurate presentation",
                "Share property-specific facts and photographs so guests know what is actually available.",
                Home,
              ],
              [
                "A direct handoff",
                "Prepare an enquiry locally, then continue only when you are ready through official TOLIV contact.",
                MessageCircle,
              ],
            ] as [string, string, LucideIcon][]
          ).map(([title, text, Icon]) => (
            <article key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <h3 className="owner-subtitle">Spaces we can discuss</h3>
        <div className="owner-chips">
          {propertyTypes.map((type) => {
            const Icon = propertyTypeIcons[type] ?? Building2;
            return (
              <div className="owner-category" key={type}>
                <Icon aria-hidden="true" />
                <span>{type}</span>
              </div>
            );
          })}
        </div>
        <div className="owner-callout">
          <UsersRound />
          <div>
            <h3>Have more than one space?</h3>
            <p>
              Share the locality, room types and capacity in one conversation. Demand, approval and
              listing terms remain subject to review.
            </p>
          </div>
          <Button variant="outline" onClick={() => scrollTo("owner-enquire")}>
            Start an enquiry <ArrowRight />
          </Button>
        </div>
      </section>
      <section id="owner-calculator" className="owner-section">
        <span className="eyebrow">ILLUSTRATIVE ONLY</span>
        <h2>Model a simple gross-revenue scenario.</h2>
        <div className="owner-calculator">
          <div className="owner-form-grid">
            <OptionSelect
              label="Space basis"
              icon={BedDouble}
              options={["Per bed / room", "Per entire flat"]}
              value={mode === "pg" ? "Per bed / room" : "Per entire flat"}
              onChange={(v) => setMode(v === "Per bed / room" ? "pg" : "flat")}
            />
            <label>
              Nightly rate (₹)
              <Input
                type="number"
                min="0"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="To be discussed"
              />
            </label>
            <label>
              Units
              <Input
                type="number"
                min="1"
                value={units}
                onChange={(e) => setUnits(e.target.value)}
              />
            </label>
            <label>
              Booked nights
              <Input
                type="number"
                min="0"
                max="31"
                value={nights}
                onChange={(e) => setNights(e.target.value)}
              />
            </label>
          </div>
          <div className="owner-result">
            <span>Illustrative gross</span>
            <strong>₹{gross.toLocaleString("en-IN")}</strong>
            <small>
              {rate || "0"} × {units || "1"} {mode === "pg" ? "unit(s)" : ""} × {nights || "0"}{" "}
              nights
            </small>
            <p>
              Not a quote, payout, occupancy promise or guarantee. Excludes costs, taxes and any
              agreed commercial terms.
            </p>
          </div>
        </div>
      </section>
      <section id="owner-onboarding" className="owner-section">
        <span className="eyebrow">A PRACTICAL START</span>
        <h2>Evaluate. Shape. Optimise.</h2>
        <div className="owner-phase-grid">
          {[
            [
              "01",
              "Evaluate",
              "Start with an enquiry, review suitability and align pricing and terms in writing.",
            ],
            [
              "02",
              "Shape",
              "Prepare accurate photos, amenities, house expectations and guest-ready details.",
            ],
            [
              "03",
              "Optimise",
              "Keep availability current, respond to conversations and improve the stay experience.",
            ],
          ].map(([n, title, text]) => (
            <article key={n}>
              <span>{n}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="owner-amenities" className="owner-section">
        <span className="eyebrow">PREPARE THE SPACE</span>
        <h2>Amenities guests can understand.</h2>
        <div className="owner-tabs">
          {Object.keys(checklist).map((tab) => (
            <button
              className={amenityTab === tab ? "active" : ""}
              key={tab}
              onClick={() => setAmenityTab(tab as keyof typeof checklist)}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="owner-checklist">
          {checklist[amenityTab].map((item) => (
            <div key={item}>
              <CheckCircle2 />
              {item}
            </div>
          ))}
        </div>
        <p className="fine-print">
          Checklist only. Do not present preferences or photographs as verified property inclusions.
        </p>
      </section>
      <section id="owner-lifecycle" className="owner-section">
        <span className="eyebrow">FROM REQUEST TO CHECK-OUT</span>
        <h2>A clear stay lifecycle.</h2>
        <ol className="owner-lifecycle">
          {lifecycle.map((item, i) => (
            <li key={item}>
              <span>{i + 1}</span>
              {item}
            </li>
          ))}
        </ol>
        <div className="owner-disclaimer">
          <Clock3 />
          <p>
            Response times, check-in arrangements, support, availability and any payout are agreed
            per property. This page does not create a reservation or commercial commitment.
          </p>
        </div>
      </section>
      <section id="owner-faq" className="owner-section">
        <span className="eyebrow">QUESTIONS, ANSWERED CAREFULLY</span>
        <h2>Before you list your space.</h2>
        <label className="owner-search">
          <Search />
          <Input
            value={faqQuery}
            onChange={(e) => setFaqQuery(e.target.value)}
            placeholder="Search owner questions"
            aria-label="Search owner questions"
          />
        </label>
        <Accordion type="multiple" className="owner-faq">
          {filteredFaqs.map(([q, a], i) => (
            <AccordionItem value={`faq-${i}`} key={q}>
              <AccordionTrigger>{q}</AccordionTrigger>
              <AccordionContent>{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        {!filteredFaqs.length && <p role="status">No matching questions.</p>}
      </section>
      <section id="owner-enquire" className="owner-section owner-enquiry">
        <span className="eyebrow">START A CONVERSATION</span>
        <h2>Tell us what you have.</h2>
        <p className="muted-copy">
          Your enquiry is saved securely before the WhatsApp handoff. Opening WhatsApp does not confirm that a message was sent.
        </p>
        <div className="owner-steps">
          {["Space", "Locality", "Capacity", "Rate", "Contact"].map((label, i) => (
            <span className={i === step ? "active" : i < step ? "done" : ""} key={label}>
              {i + 1} · {label}
            </span>
          ))}
        </div>
        <div className="owner-form-card">
          {step === 0 && (
            <fieldset>
              <legend>What kind of space are you discussing?</legend>
              <div className="owner-choice-grid">
                {propertyTypes.map((type) => (
                  <button
                    className={enquiry.type === type ? "selected" : ""}
                    key={type}
                    onClick={() => {
                      setEnquiry({ ...enquiry, type });
                      setMode(type === "PG / co-living" ? "pg" : "flat");
                    }}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {step === 1 && (
            <label>
              Property locality
              <Input
                autoFocus
                value={enquiry.locality}
                onChange={(e) => setEnquiry({ ...enquiry, locality: e.target.value })}
                placeholder="e.g. Koramangala"
              />
            </label>
          )}
          {step === 2 && (
            <label>
              Proposed beds / rooms / flats
              <Input
                autoFocus
                type="number"
                min="1"
                max="500"
                value={enquiry.units}
                onChange={(e) => setEnquiry({ ...enquiry, units: e.target.value })}
              />
            </label>
          )}
          {step === 3 && (
            <label>
              Optional nightly rate (₹)
              <Input
                autoFocus
                type="number"
                min="0"
                value={enquiry.rate}
                onChange={(e) => setEnquiry({ ...enquiry, rate: e.target.value })}
              />
            </label>
          )}
          {step === 4 && (
            <>
              <label>
                Your name
                <Input
                  value={enquiry.name}
                  onChange={(e) => setEnquiry({ ...enquiry, name: e.target.value })}
                />
              </label>
              <label>
                Owner phone number
                <Input required type="tel" value={enquiry.phone} onChange={(e) => setEnquiry({ ...enquiry, phone: e.target.value })} />
              </label>
              <label>
                Anything useful to discuss?{" "}
                <textarea
                  value={enquiry.notes}
                  onChange={(e) => setEnquiry({ ...enquiry, notes: e.target.value })}
                  rows={4}
                />
              </label>
            </>
          )}
          {error && (
            <p className="validation-error" role="alert">
              {error}
            </p>
          )}
          <div className="owner-form-actions">
            {step > 0 && (
              <Button
                variant="outline"
                onClick={() => {
                  setError("");
                  setStep(step - 1);
                }}
              >
                Back
              </Button>
            )}
            {step < 4 ? (
              <Button variant="cta" onClick={continueStep}>
                Continue <ArrowRight />
              </Button>
            ) : (
              <Button variant="cta" asChild>
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-disabled={submitting} onClick={(e) => void submit(e)}>
                  {submitting ? "Saving…" : saved ? "Continue to WhatsApp" : "Open WhatsApp"} <ArrowRight />
                </a>
              </Button>
            )}
          </div>
        </div>
      </section>
      <div className="owner-final">
        <div>
          <h2>Have a space to discuss?</h2>
          <p>Start with the details you know. Terms and availability come later.</p>
        </div>
        <Button variant="cta" onClick={() => scrollTo("owner-enquire")}>
          Begin owner enquiry <ArrowRight />
        </Button>
      </div>
      <div className="owner-mobile-cta">
        <Button variant="cta" onClick={() => scrollTo("owner-enquire")}>
          Discuss your space <ArrowRight />
        </Button>
      </div>
    </section>
  );
}
