import { addDays, parseISO } from "date-fns";
import { iso, searchDefaults, clampNights, type SearchValues, type Stay } from "./inventory";

export interface Persona {
  slug: string;
  name: string;
  shortName: string;
  headline: string;
  intro: string;
  job: string;
  pain: string;
  outcomes: string[];
  duration: string;
  suggestedNights: number;
  q: string;
  type: string;
  amenities: string[];
  collection: string;
  /** Locality used to pick matching published properties. */
  locality?: string;
  priority?: boolean;
}

const journeyDefinitions: Persona[] = [
  {
    slug: "relocating-employee",
    name: "Relocating for a new role",
    shortName: "New job",
    headline: "Start the job before you solve the whole city.",
    intro:
      "A furnished base near work while you learn the commute, the neighbourhood and where you want to live next.",
    job: "Arrive with a workable home base, begin work on time and search for a permanent home without a rushed lease.",
    pain: "A new job already brings enough decisions. A long lease, furniture and an unfamiliar commute should not all land on day one.",
    outcomes: [
      "A practical first base near an office landmark",
      "A written quote and deposit to confirm",
      "Time for a gentler start",
    ],
    duration: "14 nights to start; choose anywhere within 5–28 nights",
    suggestedNights: 14,
    q: "RMZ Ecoworld",
    type: "All stays",
    amenities: ["WiFi", "Workspace"],
    collection: "",
    priority: true,
  },
  {
    slug: "internship",
    name: "Starting an internship",
    shortName: "Internship",
    headline: "Your first work chapter needs more than a suitcase.",
    intro: "A manageable room, everyday essentials and a total you can understand before you move.",
    job: "Find a furnished, practical base for the internship without buying furniture or committing beyond the placement.",
    pain: "Short placement dates, setup costs and unfamiliar localities make the usual rental search difficult to plan.",
    outcomes: [
      "Meals or a kitchen, depending on the stay",
      "Workspace and WiFi for workdays",
      "A price for the full placement, not only a nightly rate",
    ],
    duration: "5–28 nights, matched to the placement",
    suggestedNights: 28,
    q: "Bellandur",
    type: "All stays",
    amenities: ["WiFi", "Workspace"],
    collection: "Interns",
    priority: true,
  },
  {
    slug: "short-course",
    name: "Studying a short course",
    shortName: "Short course",
    headline: "Make room for the course, not the move.",
    intro: "A study-ready base close to your campus for the weeks that matter.",
    job: "Stay near campus with a workable study routine and no long rental setup.",
    pain: "Course dates rarely fit standard leases, and daily logistics can eat into study time.",
    outcomes: [
      "A campus-area search",
      "Workspace and WiFi",
      "A requested quote for your full duration",
    ],
    duration: "5–28 nights",
    suggestedNights: 21,
    q: "Christ University",
    type: "All stays",
    amenities: ["WiFi", "Workspace"],
    collection: "",
  },
  {
    slug: "project-assignment",
    name: "Consulting on a project",
    shortName: "Project",
    headline: "A working base for the assignment ahead.",
    intro:
      "Space to work, cook and reset between project days, with room for colleagues when needed.",
    job: "Set up a dependable temporary base for an assignment, alone or with a project team.",
    pain: "Hotel rooms can separate work from everyday routines during a long assignment.",
    outcomes: ["Workspace and kitchen options", "Team-capacity filters", "Clear extension rules"],
    duration: "5–28 nights",
    suggestedNights: 28,
    q: "ITPL",
    type: "Serviced apartment",
    amenities: ["WiFi", "Workspace", "Kitchen"],
    collection: "Project teams",
  },
  {
    slug: "remote-worker",
    name: "Working remotely",
    shortName: "Remote work",
    headline: "Change the view. Keep your rhythm.",
    intro: "A neighbourhood base with a real work spot and the essentials for ordinary days.",
    job: "Live in a different neighbourhood without giving up a dependable work routine.",
    pain: "A beautiful room is not enough when calls, meals and laundry still need to work.",
    outcomes: [
      "A dedicated workspace",
      "Kitchen and laundry options",
      "A quote for your proposed duration",
    ],
    duration: "5–28 nights",
    suggestedNights: 28,
    q: "Koramangala",
    type: "All stays",
    amenities: ["WiFi", "Workspace", "Laundry"],
    collection: "",
  },
  {
    slug: "business-visitor",
    name: "Building a business",
    shortName: "Founder",
    headline: "Stay close to the next conversation.",
    intro: "A flexible Bengaluru base for meetings, prototypes and the work between them.",
    job: "Base yourself near an office hub for a business visit without locking into a lease.",
    pain: "Meeting locations shift, and a visit can become longer than planned.",
    outcomes: [
      "Office-landmark search",
      "Move-in-ready furnishings",
      "Availability-dependent extensions",
    ],
    duration: "5–28 nights",
    suggestedNights: 14,
    q: "Manyata Tech Park",
    type: "All stays",
    amenities: ["WiFi", "Workspace"],
    collection: "",
  },
  {
    slug: "house-hunting",
    name: "Looking for a permanent home",
    shortName: "House hunting",
    headline: "Visit the neighbourhood before you sign the lease.",
    intro: "Live locally while you compare homes, routes and daily routines.",
    job: "Create breathing room to choose a permanent home with firsthand local knowledge.",
    pain: "Remote viewings and rushed decisions hide the everyday reality of a locality.",
    outcomes: [
      "A base in the target locality",
      "Kitchen and laundry for normal routines",
      "Flexible next steps without pressure",
    ],
    duration: "5–28 nights",
    suggestedNights: 21,
    q: "Koramangala",
    type: "All stays",
    amenities: ["Kitchen", "Laundry"],
    collection: "Relocation",
  },
  {
    slug: "between-homes",
    name: "Between homes or renovating",
    shortName: "Between homes",
    headline: "Life can stay upright while home is in progress.",
    intro: "A furnished pause between addresses, with room for everyday essentials.",
    job: "Keep a stable routine while a move, handover or renovation is completed.",
    pain: "Dates can move, and living out of boxes makes delays harder.",
    outcomes: [
      "Furnished move-in-ready spaces",
      "Family-capacity options",
      "Extensions subject to a new quote",
    ],
    duration: "5–28 nights",
    suggestedNights: 28,
    q: "Brookfield",
    type: "All stays",
    amenities: ["Kitchen", "Laundry"],
    collection: "Monthly living",
  },
  {
    slug: "family-visit",
    name: "Visiting with family",
    shortName: "Family visit",
    headline: "More togetherness. Less checking out.",
    intro: "A shared home base with the space and kitchen routine a longer family visit needs.",
    job: "Stay together comfortably for a family visit without living out of separate hotel rooms.",
    pain: "Hotel layouts and meal schedules can make a longer visit feel fragmented.",
    outcomes: ["Multi-guest homes", "Kitchen and laundry", "One full-stay quote"],
    duration: "5–28 nights",
    suggestedNights: 14,
    q: "YPR",
    type: "Entire home",
    amenities: ["Kitchen", "Laundry"],
    collection: "",
  },
  {
    slug: "caregiver-visitor",
    name: "Supporting someone you care for",
    shortName: "Caregiver",
    headline: "A calmer base while you show up for someone.",
    intro:
      "A practical furnished stay for family caregivers and visitors. TOLIV provides accommodation discovery only, not medical advice or services.",
    job: "Find a practical temporary home base while supporting a family member or visiting someone in Bengaluru.",
    pain: "Unfamiliar dates and daily responsibilities leave little energy for complex accommodation arrangements.",
    outcomes: [
      "Clear house policies",
      "Kitchen and laundry options",
      "A transparent stay duration and total",
    ],
    duration: "5–28 nights; choose dates around your own plans",
    suggestedNights: 14,
    q: "YPR",
    type: "All stays",
    amenities: ["Kitchen", "Laundry"],
    collection: "",
  },
  {
    slug: "returning-expat",
    name: "Returning from abroad",
    shortName: "Returning home",
    headline: "Land softly. Rebuild your everyday.",
    intro:
      "A local base while you reconnect with the city and organise your next permanent address.",
    job: "Re-establish everyday routines after an international move before choosing a long-term home.",
    pain: "A return brings admin, neighbourhood choices and household setup all at once.",
    outcomes: [
      "A furnished first address",
      "Time to revisit neighbourhoods",
      "A clear transition checklist",
    ],
    duration: "5–28 nights",
    suggestedNights: 21,
    q: "Koramangala",
    type: "All stays",
    amenities: ["WiFi", "Kitchen", "Laundry"],
    collection: "Relocation",
  },
  {
    slug: "extended-leisure",
    name: "Taking an extended break",
    shortName: "Long break",
    headline: "Stay long enough to find your favourite corner.",
    intro: "A home base for slower mornings, neighbourhood routines and unhurried exploring.",
    job: "Experience Bengaluru at a slower pace with a practical home base rather than a short holiday room.",
    pain: "Short-stay pricing and hotel routines can work against a longer, quieter break.",
    outcomes: [
      "Neighbourhood-led discovery",
      "Kitchen and laundry options",
      "A full-stay quote and written rules to request",
    ],
    duration: "5–28 nights",
    suggestedNights: 28,
    q: "Koramangala",
    type: "All stays",
    amenities: ["Kitchen", "Laundry"],
    collection: "",
  },
];

export const personas: Persona[] = journeyDefinitions.map((persona) => {
  const locality =
    persona.q === "RMZ Ecoworld"
      ? "Bellandur"
      : persona.q === "ITPL"
        ? "Whitefield"
        : persona.q === "Christ University"
          ? "Koramangala"
          : persona.q === "Manyata Tech Park"
            ? "Manyata"
            : persona.q;
  return {
    ...persona,
    locality,
    type: "All stays",
    collection: "",
    suggestedNights: clampNights(persona.suggestedNights),
  };
});

/** Up to three published properties (or the locality guide row) for the persona, from the live catalogue. */
/** Genuine published catalogue properties only (never locality guidance rows), de-duplicated by id.
 *  Properties in the journey's preferred locality come first; every other published property follows as a
 *  general alternative, in catalogue order. No fixed limit, so newly published properties appear on refresh. */
export function personaStays(persona: Persona, properties: readonly Stay[]) {
  const unique = new Map<string, Stay>();
  for (const stay of properties)
    if (stay.kind === "property" && !unique.has(stay.id)) unique.set(stay.id, stay);
  const preferred = (persona.locality ?? "").trim().toLowerCase();
  const inLocality = (stay: Stay) =>
    stay.locality.trim().toLowerCase() === preferred ||
    (stay.zone ?? "").trim().toLowerCase() === preferred;
  const all = [...unique.values()];
  return [...all.filter(inLocality), ...all.filter((stay) => !inLocality(stay))];
}

export function getPersona(slug: string) {
  return personas.find((persona) => persona.slug === slug);
}

export function personaSearch(persona: Persona, from = ""): SearchValues {
  const checkIn = from || iso(addDays(new Date(), 7));
  return {
    ...searchDefaults,
    purpose: persona.slug,
    q: persona.q,
    from: checkIn,
    to: iso(addDays(parseISO(checkIn), clampNights(persona.suggestedNights))),
    type: persona.type,
    amenities: persona.amenities.join(","),
    collection: persona.collection,
    programme: persona.slug === "relocating-employee" ? "first-14-days" : "",
  };
}

export const commonFaqs = [
  {
    question: "What does the displayed price mean?",
    answer:
      "General monthly PG bands are published by TOLIV, not nightly rates or exact TOLIV quotes. A property price appears only when its official source ties that range to the property. Request the total for your dates, room, deposit and inclusions directly. Public location pages advertise 1–12 month stays; shorter requests require confirmation.",
  },
  {
    question: "Why not a hotel or a standard rental?",
    answer:
      "Hotels can suit short visits; rentals can suit a settled long-term address. Compare your actual dates, location, setup costs, deposit and written agreement. No option is universally better or cheaper.",
  },
  {
    question: "Can I extend the stay?",
    answer:
      "Propose extra dates in your local plan, then ask TOLIV for availability, a fresh quote and approval. No extension is guaranteed.",
  },
  {
    question: "Where do these listings and photos come from?",
    answer:
      "Property names and matched photographs come from official TOLIV location pages, with source links and retrieval dates. Room suitability and availability still need confirmation. No ratings or verification claims are supplied.",
  },
];
