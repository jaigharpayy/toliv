import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowLeftRight,
  BookOpen,
  BriefcaseBusiness,
  Check,
  ChevronRight,
  Clock3,
  FolderKanban,
  GraduationCap,
  HeartHandshake,
  House,
  HousePlus,
  Laptop,
  MapPin,
  Palmtree,
  Rocket,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { EmptyState, StayCard } from "./shared";
import { searchDefaults } from "./inventory";
import { useCatalogue } from "./catalogue";
import {
  commonFaqs,
  getPersona,
  personaSearch,
  personas,
  type Persona,
  personaStays,
} from "./personas";
import { personaFaqs } from "./persona-faqs";

const personaIcons: Record<string, React.ComponentType<{ size?: number }>> = {
  "relocating-employee": BriefcaseBusiness,
  internship: GraduationCap,
  "short-course": BookOpen,
  "project-assignment": FolderKanban,
  "remote-worker": Laptop,
  "business-visitor": Rocket,
  "house-hunting": House,
  "between-homes": ArrowLeftRight,
  "family-visit": Users,
  "caregiver-visitor": HeartHandshake,
  "returning-expat": HousePlus,
  "extended-leisure": Palmtree,
};

export function PersonaStrip({ detailed = false }: { detailed?: boolean }) {
  const strip = (
    <div className={detailed ? "persona-directory" : "persona-strip"}>
      {personas.map((persona) => {
        const Icon = personaIcons[persona.slug];
        return (
          <Link
            key={persona.slug}
            to="/journeys/$slug"
            params={{ slug: persona.slug }}
            className={detailed ? "persona-directory-card" : "persona-chip"}
          >
            {detailed && Icon && (
              <span className="persona-directory-icon" aria-hidden>
                <Icon size={20} />
              </span>
            )}
            {detailed && <span className="eyebrow">{persona.duration}</span>}
            {!detailed && Icon && <Icon size={20} />}
            <strong>{persona.shortName}</strong>
            {detailed && (
              <>
                <span>{persona.name}</span>
                <ChevronRight />
              </>
            )}
          </Link>
        );
      })}
    </div>
  );
  return detailed ? strip : <div className="persona-strip-wrap">{strip}</div>;
}

export function WhyXplore() {
  return (
    <section className="why-section page-width">
      <div className="section-heading">
        <div>
          <span className="eyebrow">A FAIRER WAY TO COMPARE</span>
          <h2>Not every chapter needs the same kind of stay.</h2>
          <p>
            Choose by your dates, routine and appetite for commitment—not by a universal promise.
          </p>
        </div>
      </div>
      <div className="comparison-grid">
        <article>
          <span className="eyebrow">HOTELS</span>
          <h3>Useful when service comes first.</h3>
          <p>
            Often easiest for a few nights, daily service and on-site facilities. For a longer stay,
            compare room layout, kitchen access, laundry and the total for all nights.
          </p>
        </article>
        <article>
          <span className="eyebrow">RENTAL LOCK-INS</span>
          <h3>Useful when you know where you belong.</h3>
          <p>
            A standard rental can offer more control and long-term value, but may bring a lease
            commitment, setup costs and notice terms. Read the actual agreement.
          </p>
        </article>
        <article className="comparison-feature">
          <span className="eyebrow">FLEXIBLE FURNISHED STAYS</span>
          <h3>Useful for the in-between.</h3>
          <p>
            Propose a furnished base for 5–28 nights, then confirm availability and a full-duration
            quote. Public PG pages advertise 1–12 months; shorter requests need approval.
          </p>
          <Link to="/journeys/$slug" params={{ slug: "relocating-employee" }}>
            See a transition journey <ArrowRight />
          </Link>
        </article>
      </div>
    </section>
  );
}

export function PersonaPage({ slug }: { slug: string }) {
  const persona = getPersona(slug);
  const catalogue = useCatalogue();
  if (!persona)
    return (
      <div className="page-width">
        <EmptyState
          title="That journey is not available"
          text="Choose one of the 12 transition journeys instead."
        >
          <Button asChild>
            <Link to="/">Explore journeys</Link>
          </Button>
        </EmptyState>
      </div>
    );
  const search = personaSearch(persona);
  const stays = personaStays(persona, catalogue.properties);
  const faqs = [
    {
      question: `How long should I plan for ${persona.shortName.toLowerCase()}?`,
      answer: `${persona.duration}. This is planning guidance, not a promise that those dates are available. Use the dates that fit your actual transition.`,
    },
    ...(personaFaqs[persona.slug] ?? []),
    ...commonFaqs,
  ];
  return (
    <>
      <section className="persona-hero page-width">
        <div>
          <span className="eyebrow">
            <BriefcaseBusiness /> {persona.name.toUpperCase()}
          </span>
          <h1>{persona.headline}</h1>
          <p className="persona-lede">{persona.intro}</p>
          <div className="hero-actions">
            <Button size="lg" asChild>
              <Link to="/explore/search" search={search}>
                Find stays for this chapter <ArrowRight />
              </Link>
            </Button>
            {persona.slug === "relocating-employee" && (
              <Button size="lg" variant="outline" asChild>
                <Link to="/relocate">Your first 14 days</Link>
              </Button>
            )}
          </div>
          <p className="fine-print">
            Proposed duration and everyday requirements; room suitability and availability need
            confirmation.
          </p>
        </div>
        <aside className="journey-card">
          <span className="eyebrow">THE JOB TO BE DONE</span>
          <h2>{persona.job}</h2>
          <div className="journey-detail">
            <Clock3 />
            <span>
              <strong>Suggested starting point</strong>
              {persona.duration}
            </span>
          </div>
          <div className="journey-detail">
            <MapPin />
            <span>
              <strong>Search around</strong>
              {persona.q}
            </span>
          </div>
        </aside>
      </section>
      <section className="journey-context page-width">
        <div>
          <span className="eyebrow">WHAT MAKES THIS HARD</span>
          <h2>A transition is more than a booking.</h2>
          <p>{persona.pain}</p>
        </div>
        <div>
          <span className="eyebrow">WHAT A GOOD BASE MAKES POSSIBLE</span>
          <ul>
            {persona.outcomes.map((outcome) => (
              <li key={outcome}>
                <Check />
                {outcome}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="page-width inventory-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">TOLIV CATALOGUE</span>
            <h2>A few places to begin.</h2>
            <p>
              Public properties and locality discovery. Ask for a quote and confirm your room
              requirements.
            </p>
          </div>
        </div>
        {stays.length ? (
          <div
            className="stay-grid journey-stays"
            style={{ "--cols": Math.min(4, stays.length) } as CSSProperties}
          >
            {stays.map((stay) => (
              <StayCard key={stay.id} stay={stay} search={search} compare={false} />
            ))}
          </div>
        ) : catalogue.status === "ready" ? (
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
        ) : null}
      </section>
      <WhyXplore />
      <section className="persona-faq page-width">
        <div>
          <span className="eyebrow">BEFORE YOU CHOOSE</span>
          <h2>Questions for this chapter.</h2>
          <p>Rates, room requirements and written terms to confirm before choosing.</p>
        </div>
        <Accordion type="single" collapsible>
          {faqs.map((faq, index) => (
            <AccordionItem value={`faq-${index}`} key={faq.question}>
              <AccordionTrigger>{faq.question}</AccordionTrigger>
              <AccordionContent>{faq.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
      <section className="journey-next page-width">
        <div>
          <span className="eyebrow">OTHER CHAPTERS</span>
          <h2>Life rarely arrives in just one shape.</h2>
        </div>
        <PersonaStrip detailed />
      </section>
    </>
  );
}

export function PersonaLinks() {
  return (
    <div className="footer-personas">
      {personas.slice(0, 4).map((persona) => (
        <Button variant="link" asChild key={persona.slug}>
          <Link to="/journeys/$slug" params={{ slug: persona.slug }}>
            {persona.shortName}
          </Link>
        </Button>
      ))}
      <Button variant="link" asChild>
        <Link to="/explore/search" search={searchDefaults}>
          All stays
        </Link>
      </Button>
    </div>
  );
}

export type { Persona };
