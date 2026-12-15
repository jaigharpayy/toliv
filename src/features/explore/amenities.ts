// Shared amenity and deposit preferences. These are customer wishes, never confirmed property inclusions.
// "official-card" = the phrase appears on official TOLIV property cards ("Meals Too", "Always Clean"),
// which is still property-specific; everything else is "selected" (available at selected properties only).
export type AmenitySource = "official-card" | "selected";
export interface Amenity {
  id: string;
  label: string;
  icon: string;
  benefit: string;
  source: AmenitySource;
}
export const amenityGroups: { id: string; title: string; items: Amenity[] }[] = [
  {
    id: "everyday",
    title: "Everyday living",
    items: [
      {
        id: "furnished-bed",
        label: "Furnished bed",
        icon: "BedDouble",
        benefit: "Arrive with a suitcase, not a moving truck.",
        source: "selected",
      },
      {
        id: "wardrobe",
        label: "Wardrobe",
        icon: "Shirt",
        benefit: "Somewhere to unpack properly from day one.",
        source: "selected",
      },
      {
        id: "desk",
        label: "Study / work desk",
        icon: "Laptop",
        benefit: "A real spot for calls, classes and exam prep.",
        source: "selected",
      },
      {
        id: "wifi",
        label: "Wi-Fi",
        icon: "Wifi",
        benefit: "Stay connected for work, study and home.",
        source: "selected",
      },
      {
        id: "attached-washroom",
        label: "Attached washroom options",
        icon: "Bath",
        benefit: "More privacy, if that matters to you.",
        source: "selected",
      },
    ],
  },
  {
    id: "food",
    title: "Food & home",
    items: [
      {
        id: "meals",
        label: "Meal options",
        icon: "UtensilsCrossed",
        benefit: "Skip the daily “what’s for dinner?” in a new city.",
        source: "official-card",
      },
      {
        id: "kitchen",
        label: "Kitchen access",
        icon: "CookingPot",
        benefit: "Cook your own food when you want to.",
        source: "selected",
      },
      {
        id: "water",
        label: "Drinking water",
        icon: "GlassWater",
        benefit: "One less thing to arrange on arrival.",
        source: "selected",
      },
      {
        id: "housekeeping",
        label: "Housekeeping",
        icon: "Sparkles",
        benefit: "Come back to a tidy space.",
        source: "official-card",
      },
      {
        id: "laundry",
        label: "Laundry / washing machine",
        icon: "WashingMachine",
        benefit: "Fresh clothes without hunting for a laundromat.",
        source: "selected",
      },
    ],
  },
  {
    id: "comfort",
    title: "Comfort & convenience",
    items: [
      {
        id: "ac",
        label: "AC options",
        icon: "AirVent",
        benefit: "Cooler nights in warmer months.",
        source: "selected",
      },
      {
        id: "power-backup",
        label: "Power backup",
        icon: "BatteryCharging",
        benefit: "Fewer interruptions to work and rest.",
        source: "selected",
      },
      {
        id: "lift",
        label: "Lift",
        icon: "ArrowUpDown",
        benefit: "Easier with luggage, groceries or family.",
        source: "selected",
      },
      {
        id: "parking",
        label: "Parking",
        icon: "Car",
        benefit: "A place for your bike or car.",
        source: "selected",
      },
    ],
  },
  {
    id: "safety",
    title: "Safety & community",
    items: [
      {
        id: "secure-entry",
        label: "CCTV / access-controlled entry",
        icon: "Cctv",
        benefit: "Added peace of mind, where available.",
        source: "selected",
      },
      {
        id: "common-spaces",
        label: "Common spaces",
        icon: "Sofa",
        benefit: "Room to unwind or meet people.",
        source: "selected",
      },
      {
        id: "gym",
        label: "Gym / recreation",
        icon: "Dumbbell",
        benefit: "Keep your routine going, where available.",
        source: "selected",
      },
    ],
  },
];
export const allAmenities = amenityGroups.flatMap((g) => g.items);
export const amenitySourceLabel = (s: AmenitySource) =>
  s === "official-card"
    ? "Listed on some TOLIV property cards — confirm per property"
    : "Available at selected properties — tell us what you need";

export type AmenityPriority = "must" | "nice";
export type AmenitySelection = Record<string, AmenityPriority>;
/** Cycle a chip: not selected → Must have → Nice to have → not selected. */
export function cycleAmenity(sel: AmenitySelection, id: string): AmenitySelection {
  if (!allAmenities.some((a) => a.id === id)) return sel;
  const next = { ...sel };
  const cur = sel[id];
  if (!cur) next[id] = "must";
  else if (cur === "must") next[id] = "nice";
  else delete next[id];
  return next;
}
export function amenityLists(sel: AmenitySelection) {
  const pick = (p: AmenityPriority) =>
    allAmenities.filter((a) => sel[a.id] === p).map((a) => a.label);
  return { must: pick("must"), nice: pick("nice") };
}

export const mealPreferences = [
  "Meals included",
  "Vegetarian meals",
  "Non-vegetarian OK",
  "No meals needed",
] as const;
export const kitchenPreferences = ["Need kitchen access", "Nice to have", "Not needed"] as const;
export const laundryPreferences = [
  "Need washing machine / laundry",
  "Nice to have",
  "Not needed",
] as const;
export interface DepositPreference {
  low: boolean;
  max: string;
}
export const depositMaxLimit = 500000;
export function depositError(d: DepositPreference) {
  const t = d.max.trim();
  if (!t) return "";
  if (!/^\d+$/.test(t) || Number(t) > depositMaxLimit)
    return "Enter the maximum refundable deposit as a whole ₹ amount (up to ₹5,00,000).";
  return "";
}
export function depositText(d: DepositPreference) {
  const parts = [
    d.low ? "Low-deposit options preferred" : "",
    d.max.trim() && !depositError(d)
      ? `max refundable deposit ₹${Number(d.max).toLocaleString("en-IN")} (preference)`
      : "",
  ].filter(Boolean);
  return parts.join(", ");
}
