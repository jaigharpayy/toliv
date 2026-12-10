// The public property catalogue is read from the backend (`GET /api/properties`), the same
// MongoDB records the Admin, Staff and Owner portals edit. Nothing here is hardcoded: until
// the request resolves the catalogue is empty and pages render their loading state.
import { useEffect, useSyncExternalStore } from "react";
import { apiJson } from "@/features/admin/auth-api";
import { ROOM_OPTION_LABELS, type RoomOption } from "@/features/admin/properties-api";
import type { Stay } from "./inventory";

/** Shape returned by the public property API (admin-only fields are never included). */
export interface PublicProperty {
  id: string;
  slug: string;
  name: string;
  locality: string;
  zone: string;
  description: string | null;
  roomOptions: RoomOption[];
  highlights: string[];
  monthlyTier: string | null;
  monthlyMin: number | null;
  monthlyMax: number | null;
  photos: { id: string; data: string; url?: string | null; alt: string; order: number }[];
  updatedAt: string;
}

export type CatalogueStatus = "idle" | "loading" | "ready" | "error";
export interface CatalogueState {
  status: CatalogueStatus;
  properties: Stay[];
  error: string;
}

/** Maps an authoritative property record to the customer site's Stay view model. */
export function propertyToStay(property: PublicProperty): Stay {
  const band =
    property.monthlyMin !== null && property.monthlyMax !== null
      ? ([property.monthlyMin, property.monthlyMax] as const)
      : null;
  return {
    id: property.slug,
    propertyId: property.id,
    name: property.name,
    locality: property.locality,
    kind: "property",
    sourceUrl: "",
    retrievedAt: property.updatedAt.slice(0, 10),
    // Stay duration is not a stored property fact, so it is never asserted.
    publishedStayMonths: null,
    monthlyBand: band,
    roomOptions: property.roomOptions.map((option) => ROOM_OPTION_LABELS[option] ?? option),
    ...(property.monthlyTier ? { monthlyTier: property.monthlyTier } : {}),
    ...(property.highlights.length ? { publishedFacts: property.highlights } : {}),
    // Photos belong to this property only; self-hosted pointers or inline data, never outbound links.
    images: [...property.photos]
      .sort((a, b) => a.order - b.order)
      .map((photo) => ({
        url: photo.url || photo.data,
        sourceUrl: "",
        matchedHeading: photo.alt,
        verifiedAt: property.updatedAt.slice(0, 10),
      }))
      .filter((image) => image.url),
  };
}

let state: CatalogueState = { status: "idle", properties: [], error: "" };
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

function setState(next: CatalogueState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function getCatalogueState() {
  return state;
}

/** Published properties currently loaded from the backend. */
export function catalogueProperties(): Stay[] {
  return state.properties;
}

export function loadCatalogue(force = false): Promise<void> {
  if (inflight) return inflight;
  if (state.status === "ready" && !force) return Promise.resolve();
  setState({ ...state, status: "loading", error: "" });
  inflight = apiJson<{ properties: PublicProperty[] }>("/api/properties")
    .then(({ properties }) =>
      setState({ status: "ready", properties: properties.map(propertyToStay), error: "" }),
    )
    .catch((error: unknown) =>
      setState({
        status: "error",
        properties: state.properties,
        error: error instanceof Error ? error.message : "Unable to load stays.",
      }),
    )
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Test/SSR hook: replace the loaded catalogue without a network request. */
export function primeCatalogue(properties: Stay[]) {
  inflight = null;
  setState({ status: "ready", properties, error: "" });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React binding: triggers the first load and re-renders when the catalogue changes. */
export function useCatalogue() {
  const snapshot = useSyncExternalStore(subscribe, getCatalogueState, getCatalogueState);
  useEffect(() => {
    if (snapshot.status === "idle") void loadCatalogue();
  }, [snapshot.status]);
  return { ...snapshot, retry: () => loadCatalogue(true) };
}
