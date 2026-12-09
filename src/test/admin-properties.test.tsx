import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PropertiesPage } from "@/features/admin/properties-page";

function renderPropertiesPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <PropertiesPage />
    </QueryClientProvider>,
  );
}

const sampleAmenities = [
  {
    id: "675400000000000000000011",
    name: "Wi-Fi",
    isActive: true,
    createdAt: "2026-12-07T00:00:00.000Z",
    updatedAt: "2026-12-07T00:00:00.000Z",
  },
];

const sampleProperty = {
  id: "675400000000000000000021",
  slug: "bellavent-coed",
  name: "Bellavent Coed",
  locality: "Bellandur",
  zone: "East",
  address: "Green Glen Layout",
  landmark: "RMZ Ecoworld",
  description: "Co-living stay",
  genderPolicy: "COED",
  roomOptions: ["PRIVATE", "SHARED"],
  highlights: ["Meals Too"],
  houseRules: ["Quiet hours after 11 PM"],
  checkInOutPolicy: ["Check-in 12:00 PM"],
  depositTerms: ["1 month refundable deposit"],
  cancellationTerms: ["7 days notice"],
  monthlyTier: "BASIC PLUS",
  monthlyMin: 12000,
  monthlyMax: 17000,
  photos: [],
  amenities: [{ id: "675400000000000000000011", name: "Wi-Fi", isActive: true }],
  status: "PUBLISHED",
  statusReason: null,
  archived: false,
  createdById: "675400000000000000000001",
  updatedById: null,
  createdAt: "2026-12-07T00:00:00.000Z",
  updatedAt: "2026-12-07T00:00:00.000Z",
};

describe("Admin PropertiesPage (MongoDB API)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("loads and renders live properties from /api/admin/properties", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/admin/properties")) {
        return new Response(JSON.stringify({ properties: [sampleProperty] }), { status: 200 });
      }
      if (url.startsWith("/api/admin/amenities")) {
        return new Response(JSON.stringify({ amenities: sampleAmenities }), { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    });

    renderPropertiesPage();

    expect(await screen.findByText("Bellavent Coed")).toBeInTheDocument();
    expect(screen.getByText("Private, Shared")).toBeInTheDocument();
    expect(screen.getByText("1 linked")).toBeInTheDocument();
  });

  it("creates a property with array policies, custom amenity, and validates REJECTED reason", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.startsWith("/api/admin/properties") && method === "GET") {
        return new Response(JSON.stringify({ properties: [] }), { status: 200 });
      }
      if (url === "/api/admin/amenities" && method === "GET") {
        return new Response(JSON.stringify({ amenities: sampleAmenities }), { status: 200 });
      }
      if (url === "/api/admin/amenities" && method === "POST") {
        return new Response(
          JSON.stringify({
            amenity: {
              id: "675400000000000000000012",
              name: "Balcony",
              isActive: true,
              createdAt: "2026-12-07T00:00:00.000Z",
              updatedAt: "2026-12-07T00:00:00.000Z",
            },
          }),
          { status: 201 },
        );
      }
      if (url === "/api/admin/properties" && method === "POST") {
        return new Response(
          JSON.stringify({
            property: {
              ...sampleProperty,
              id: "675400000000000000000022",
              name: "New House",
              slug: "new-house",
              status: "DRAFT",
            },
          }),
          { status: 201 },
        );
      }
      return new Response("Not found", { status: 404 });
    });

    renderPropertiesPage();

    const createBtn = await screen.findByRole("button", { name: "Create property" });
    fireEvent.click(createBtn);

    const dialog = await screen.findByRole("dialog");
    const modal = within(dialog);

    fireEvent.change(modal.getByLabelText("Property name"), { target: { value: "New House" } });
    fireEvent.change(modal.getByLabelText("Locality"), { target: { value: "Koramangala" } });
    fireEvent.change(modal.getByLabelText("Zone"), { target: { value: "Central" } });

    // Add a house rule item
    fireEvent.change(modal.getByLabelText("House rules"), {
      target: { value: "No smoking indoors" },
    });
    const addButtons = modal.getAllByRole("button", { name: "Add" });
    fireEvent.click(addButtons[1]!);
    expect(modal.getByText("No smoking indoors")).toBeInTheDocument();

    // Add custom amenity inline
    fireEvent.change(modal.getByLabelText("Add custom amenity"), {
      target: { value: "Balcony" },
    });
    fireEvent.click(modal.getByRole("button", { name: "Add amenity" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/amenities",
        expect.objectContaining({ method: "POST" }),
      );
    });

    // Reject without reason should fail client validation before POST
    fireEvent.change(modal.getByLabelText("Status"), { target: { value: "REJECTED" } });
    fireEvent.click(modal.getByRole("button", { name: "Save property" }));
    expect(await modal.findByRole("alert")).toHaveTextContent(
      "Provide a reason when setting status to REJECTED.",
    );

    // Switch back to DRAFT and save
    fireEvent.change(modal.getByLabelText("Status"), { target: { value: "DRAFT" } });
    fireEvent.click(modal.getByRole("button", { name: "Save property" }));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([u, i]) => u === "/api/admin/properties" && i?.method === "POST",
      );
      expect(postCall).toBeDefined();
      const body = JSON.parse(String(postCall?.[1]?.body ?? "{}"));
      expect(body.houseRules).toEqual(["No smoking indoors"]);
      expect(body.amenityIds).toContain("675400000000000000000012");
    });
  });
});
