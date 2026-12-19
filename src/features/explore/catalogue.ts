// The public property catalogue is read from the backend (`GET /api/properties`), the same
// MongoDB records the Admin, Staff and Owner portals edit. Nothing here is hardcoded: until
// the request resolves the catalogue is empty and pages render their loading state.
import { useEffect, useSyncExternalStore } from "react";
import { apiJson, apiUrl } from "@/features/admin/auth-api";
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
  address?: string | null;
  landmark?: string | null;
  genderPolicy?: string;
  amenities?: { id: string; name: string }[];
  houseRules?: string[];
  checkInOutPolicy?: string[];
  depositTerms?: string[];
  cancellationTerms?: string[];
  roomPrices?: {
    name: string;
    roomOption: string;
    kind: string;
    capacity: number;
    monthlyRentPaise: number;
    dailyRatePaise: number;
  }[];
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
    zone: property.zone,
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
        // Backend image endpoints are relative to the API origin, not the site origin.
        url: photo.url?.startsWith("/api/") ? apiUrl(photo.url) : photo.url || photo.data,
        sourceUrl: "",
        matchedHeading: photo.alt,
        verifiedAt: property.updatedAt.slice(0, 10),
      }))
      .filter((image) => image.url),
    ...(property.address ? { address: property.address } : {}),
    ...(property.landmark ? { landmark: property.landmark } : {}),
    ...(property.description ? { description: property.description } : {}),
    ...(property.amenities ? { amenities: property.amenities.map((item) => item.name) } : {}),
    ...(property.genderPolicy ? { genderPolicy: property.genderPolicy } : {}),
    ...(property.houseRules ? { houseRules: property.houseRules } : {}),
    ...(property.checkInOutPolicy ? { checkInOutPolicy: property.checkInOutPolicy } : {}),
    ...(property.depositTerms ? { depositTerms: property.depositTerms } : {}),
    ...(property.cancellationTerms ? { cancellationTerms: property.cancellationTerms } : {}),
    ...(property.roomPrices ? { roomPrices: property.roomPrices } : {}),
  };
}

export async function fetchPropertyDetail(slug: string) {
  const response = await apiJson<{ property: PublicProperty }>(
    `/api/properties/${encodeURIComponent(slug)}`,
  );
  return propertyToStay(response.property);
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

export interface CatalogueSearch {
  zone?: string | undefined;
  locality?: string | undefined;
  q?: string | undefined;
  checkIn?: string | undefined;
  checkOut?: string | undefined;
  guests?: number | undefined;
  roomOption?: string | undefined;
}
export async function searchCatalogue(input: CatalogueSearch) {
  const query = new URLSearchParams();
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const response = await apiJson<{ properties: PublicProperty[]; availabilityChecked: boolean }>(
    `/api/properties/search?${query}`,
  );
  return { ...response, properties: response.properties.map(propertyToStay) };
}

export interface CatalogueLocationsResponse {
  zones: string[];
  localities: string[];
  properties: { id: string; name: string; zone: string; locality: string }[];
}
export function normalizeCatalogueLocations(
  input: Partial<CatalogueLocationsResponse> | null | undefined,
): CatalogueLocationsResponse {
  const clean = (values: unknown) =>
    Array.isArray(values)
      ? [
          ...new Set(
            values
              .filter((value): value is string => typeof value === "string")
              .map((value) => value.trim())
              .filter(Boolean),
          ),
        ].sort((a, b) => a.localeCompare(b))
      : [];
  const properties = Array.isArray(input?.properties)
    ? input.properties.filter(
        (property): property is CatalogueLocationsResponse["properties"][number] =>
          Boolean(property) &&
          typeof property.id === "string" &&
          typeof property.name === "string" &&
          typeof property.zone === "string" &&
          typeof property.locality === "string",
      )
    : [];
  return { zones: clean(input?.zones), localities: clean(input?.localities), properties };
}
export async function loadCatalogueLocations() {
  return normalizeCatalogueLocations(
    await apiJson<CatalogueLocationsResponse>("/api/properties/locations"),
  );
}

export interface CatalogueLocationsState {
  status: CatalogueStatus;
  zones: string[];
  localities: string[];
  properties: { id: string; name: string; zone: string; locality: string }[];
  error: string;
}
let locationState: CatalogueLocationsState = {
  status: "idle",
  zones: [],
  localities: [],
  properties: [],
  error: "",
};
const locationListeners = new Set<() => void>();
let locationInflight: Promise<void> | null = null;
function setLocationState(next: CatalogueLocationsState) {
  locationState = next;
  locationListeners.forEach((listener) => listener());
}
function subscribeLocations(listener: () => void) {
  locationListeners.add(listener);
  return () => locationListeners.delete(listener);
}
export function useCatalogueLocations(enabled = true) {
  const snapshot = useSyncExternalStore(
    subscribeLocations,
    () => locationState,
    () => locationState,
  );
  useEffect(() => {
    if (
      !enabled ||
      (snapshot.status === "ready" && snapshot.properties.length > 0) ||
      locationInflight
    )
      return;
    setLocationState({ ...locationState, status: "loading", error: "" });
    locationInflight = loadCatalogueLocations()
      .then((result) => setLocationState({ status: "ready", ...result, error: "" }))
      .catch((error: unknown) =>
        setLocationState({
          ...locationState,
          status: "error",
          error: error instanceof Error ? error.message : "Unable to load published locations.",
        }),
      )
      .finally(() => {
        locationInflight = null;
      });
  }, [enabled, snapshot.status, snapshot.properties.length]);
  return snapshot;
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
