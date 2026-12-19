import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PropertiesPage } from "@/features/admin/properties-page";
import { toDraft } from "@/features/admin/property-draft";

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

  const owner = (id: string, email: string, isActive = true) => ({
    id,
    email,
    role: "PROPERTY_OWNER",
    portal: "owner",
    isActive,
    name: email.split("@")[0],
    phone: null,
    permissions: [],
    companyName: null,
    companyDomain: null,
    preferredArea: null,
    monthlyBudget: null,
    dailyBudgetBand: null,
    invitationPending: false,
    invitationExpiresAt: null,
    lastLoginAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    propertyIds: [],
  });

  function mockApi(
    extra?: (url: string, method: string, body: Record<string, unknown>) => Response | undefined,
  ) {
    const amenities = [...sampleAmenities];
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      const custom = extra?.(url, method, body);
      if (custom) return custom;
      if (url.startsWith("/api/admin/properties/owner-options")) {
        return new Response(
          JSON.stringify({
            owners: [owner("o1", "asha@owner.test"), owner("o2", "ravi@owner.test")],
          }),
          { status: 200 },
        );
      }
      // Like the backend: list rows omit photos; GET /:id returns the full property.
      if (url === `/api/admin/properties/${sampleProperty.id}` && method === "GET") {
        return new Response(
          JSON.stringify({ property: { ...sampleProperty, ownerId: "o1" } }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/admin/properties") && method === "GET") {
        return new Response(
          JSON.stringify({
            properties: [
              {
                ...sampleProperty,
                ownerId: "o1",
                photos: [],
                thumbnail: sampleProperty.photos[0] ?? null,
                photosOmitted: true,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url === "/api/admin/amenities" && method === "GET") {
        return new Response(JSON.stringify({ amenities }), { status: 200 });
      }
      if (url === "/api/admin/amenities" && method === "POST") {
        const created = { ...sampleAmenities[0]!, id: "675400000000000000000012", name: "Balcony" };
        amenities.push(created);
        return new Response(JSON.stringify({ amenity: created }), { status: 201 });
      }
      if (url.startsWith("/api/admin/properties") && (method === "POST" || method === "PATCH")) {
        return new Response(
          JSON.stringify({
            property: { ...sampleProperty, ...body, id: "675400000000000000000022", amenities: [] },
          }),
          { status: 201 },
        );
      }
      return new Response("Not found", { status: 404 });
    });
  }
  // Radix Select relies on pointer-capture/scroll APIs that jsdom lacks.
  Object.assign(Element.prototype, {
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
  // cmdk (zone/locality picker) observes list size.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  /** Opens the searchable zone/locality picker, types, and picks the matching option. */
  const pickValue = async (
    modal: ReturnType<typeof within>,
    label: string,
    typed: string,
    option: RegExp,
  ) => {
    fireEvent.click(modal.getByLabelText(label));
    const search = await screen.findByPlaceholderText(/Search or add a/);
    fireEvent.change(search, { target: { value: typed } });
    fireEvent.click(await screen.findByRole("option", { name: option }));
    await waitFor(() => expect(screen.queryByPlaceholderText(/Search or add a/)).toBeNull());
  };
  const ownerValues = (modal: ReturnType<typeof within>) =>
    modal.getByRole("listbox", { name: "Property owner" }).querySelectorAll("[role=option]").length;
  const openTab = (modal: ReturnType<typeof within>, name: string) =>
    fireEvent.mouseDown(modal.getByRole("tab", { name: new RegExp(`^${name}`) }));
  const savedBody = (fetchMock: ReturnType<typeof mockApi>, method: string) => {
    const call = fetchMock.mock.calls.find(
      ([u, i]) => String(u).startsWith("/api/admin/properties") && i?.method === method,
    );
    return call ? (JSON.parse(String(call[1]!.body)) as Record<string, unknown>) : undefined;
  };

  it("creates a property across tabs, keeping values, with auto slug, owner and custom amenity", async () => {
    const fetchMock = mockApi();
    renderPropertiesPage();
    fireEvent.click(await screen.findByRole("button", { name: "Create property" }));
    const modal = within(await screen.findByRole("dialog"));
    expect(modal.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Basic Details",
      "Rooms & Amenities",
      "Pricing",
      "Policies",
      "Photos",
    ]);

    fireEvent.change(modal.getByLabelText("Property name *"), {
      target: { value: "New House Koramangala" },
    });
    expect(modal.getByLabelText("Slug")).toHaveValue("new-house-koramangala");
    await pickValue(modal, "Locality *", "Koramangala", /Add new locality “Koramangala”/);
    // An existing zone is offered from stored properties; a differently cased copy is not re-added.
    fireEvent.click(modal.getByLabelText("Zone *"));
    await screen.findByRole("option", { name: /^East$/ });
    fireEvent.change(await screen.findByPlaceholderText(/Search or add a/), {
      target: { value: "  east " },
    });
    expect(screen.queryByRole("option", { name: /Add new zone/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Search or add a/), {
      target: { value: "South" },
    });
    fireEvent.click(await screen.findByRole("option", { name: /Add new zone “South”/ }));
    expect(modal.getByLabelText("Zone *")).toHaveTextContent("South");
    expect(modal.getByLabelText("Zone *")).toHaveTextContent("New");
    // Only active owner accounts are offered; the search narrows the list.
    await modal.findByRole("listbox", { name: "Property owner" });
    expect(modal.getByText("No owner assigned")).toBeInTheDocument();
    expect(ownerValues(modal)).toBe(2);
    fireEvent.change(modal.getByLabelText("Search owners"), { target: { value: "ravi" } });
    expect(ownerValues(modal)).toBe(1);
    fireEvent.click(modal.getByRole("option", { name: /ravi@owner\.test/ }));
    expect(modal.getByRole("option", { name: /ravi@owner\.test/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    openTab(modal, "Rooms & Amenities");
    fireEvent.click(modal.getByLabelText("Shared"));
    fireEvent.change(modal.getByLabelText("New amenity name"), { target: { value: "Balcony" } });
    fireEvent.click(modal.getAllByRole("button", { name: "Add" })[0]!);
    await waitFor(() => expect(modal.getByLabelText("Balcony")).toBeChecked());

    openTab(modal, "Policies");
    fireEvent.change(modal.getByLabelText("Check-in time"), { target: { value: "13:00" } });
    fireEvent.click(modal.getAllByRole("button", { name: "Add" })[0]!);
    expect(modal.getByText("Check-in from 1:00 PM")).toBeInTheDocument();

    // Values survive tab switches.
    openTab(modal, "Basic Details");
    expect(modal.getByLabelText("Property name *")).toHaveValue("New House Koramangala");

    fireEvent.click(modal.getByRole("button", { name: "Create property" }));
    await waitFor(() => expect(savedBody(fetchMock, "POST")).toBeDefined());
    expect(savedBody(fetchMock, "POST")).toMatchObject({
      slug: "new-house-koramangala",
      ownerId: "o2",
      roomOptions: ["SHARED"],
      checkInOutPolicy: ["Check-in from 13:00"],
      amenityIds: ["675400000000000000000012"],
    });
  });

  it("validates all tabs before saving and jumps to the first problem", async () => {
    const fetchMock = mockApi();
    renderPropertiesPage();
    fireEvent.click(await screen.findByRole("button", { name: "Create property" }));
    const modal = within(await screen.findByRole("dialog"));
    expect(modal.queryByLabelText(/Status reason/)).not.toBeInTheDocument();
    fireEvent.change(modal.getByLabelText("Property name *"), { target: { value: "X House" } });
    await pickValue(modal, "Locality *", "HSR", /Add new locality “HSR”/);
    await pickValue(modal, "Zone *", "East", /^East$/);
    openTab(modal, "Pricing");
    fireEvent.change(modal.getByLabelText("Monthly minimum"), { target: { value: "20000" } });
    fireEvent.change(modal.getByLabelText("Monthly maximum"), { target: { value: "10000" } });
    openTab(modal, "Basic Details");
    const statusTrigger = modal.getByLabelText("Status");
    expect(statusTrigger).toHaveTextContent("Draft");
    statusTrigger.focus();
    fireEvent.keyDown(statusTrigger, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Rejected" }));
    expect(modal.getByLabelText("Status")).toHaveTextContent("Rejected");
    expect(modal.getByLabelText("Status reason *")).toBeInTheDocument();

    fireEvent.click(modal.getByRole("button", { name: "Create property" }));
    expect(
      await modal.findByText("Give a reason for setting the status to REJECTED."),
    ).toBeInTheDocument();
    expect(modal.getByText("Fix 3 issues before saving.")).toBeInTheDocument();
    expect(modal.getByRole("tab", { name: /Rooms & Amenities/ })).toHaveTextContent("1");
    expect(savedBody(fetchMock, "POST")).toBeUndefined();
  });

  it("edits from any tab, preserving slug and imported photo pointers, and can remove the owner", async () => {
    const fetchMock = mockApi();
    renderPropertiesPage();
    await screen.findByText("Bellavent Coed");
    fireEvent.click(screen.getByTitle(/Edit/));
    const modal = within(await screen.findByRole("dialog"));
    fireEvent.change(modal.getByLabelText("Property name *"), {
      target: { value: "Bellavent Coed Renamed" },
    });
    expect(modal.getByLabelText("Slug")).toHaveValue("bellavent-coed");
    await waitFor(() =>
      expect(modal.getByRole("option", { name: /asha@owner\.test/ })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    fireEvent.click(modal.getByRole("button", { name: "Remove" }));
    openTab(modal, "Photos");
    fireEvent.click(modal.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(savedBody(fetchMock, "PATCH")).toBeDefined());
    expect(savedBody(fetchMock, "PATCH")).toMatchObject({
      slug: "bellavent-coed",
      name: "Bellavent Coed Renamed",
      ownerId: null,
    });
  });

  it("loads the full property before editing, so saving keeps photos the list row omits", async () => {
    const photos = [
      { id: "p1", data: "data:image/jpeg;base64,AAAA", url: null, alt: "Front", order: 0 },
      { id: "p2", data: "data:image/jpeg;base64,BBBB", url: null, alt: "Room", order: 1 },
    ];
    const fetchMock = mockApi((url, method) =>
      url === `/api/admin/properties/${sampleProperty.id}` && method === "GET"
        ? new Response(JSON.stringify({ property: { ...sampleProperty, photos } }), {
            status: 200,
          })
        : undefined,
    );
    renderPropertiesPage();
    await screen.findByText("Bellavent Coed");
    fireEvent.click(screen.getByTitle(/Edit/));
    const modal = within(await screen.findByRole("dialog"));
    fireEvent.change(modal.getByLabelText("Property name *"), {
      target: { value: "Bellavent Coed Renamed" },
    });
    fireEvent.click(modal.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(savedBody(fetchMock, "PATCH")).toBeDefined());
    expect(savedBody(fetchMock, "PATCH")).toMatchObject({
      photos: [
        expect.objectContaining({ id: "p1", alt: "Front" }),
        expect.objectContaining({ id: "p2", alt: "Room" }),
      ],
    });
  });

  it("refuses to build an edit draft from a list row without photos", () => {
    expect(() => toDraft({ ...sampleProperty, photosOmitted: true } as never)).toThrow(
      /full property/,
    );
  });

  it("hides owner assignment from staff and never sends ownerId", async () => {
    const fetchMock = mockApi();
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <PropertiesPage canAssignOwner={false} />
      </QueryClientProvider>,
    );
    await screen.findByText("Bellavent Coed");
    fireEvent.click(screen.getByTitle(/Edit/));
    const modal = within(await screen.findByRole("dialog"));
    expect(modal.queryByRole("listbox", { name: "Property owner" })).not.toBeInTheDocument();
    fireEvent.click(modal.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(savedBody(fetchMock, "PATCH")).toBeDefined());
    expect(savedBody(fetchMock, "PATCH")).not.toHaveProperty("ownerId");
    expect(fetchMock.mock.calls.some(([u]) => String(u).startsWith("/api/admin/users"))).toBe(
      false,
    );
  });
});

describe("property draft limits", () => {
  it("counts inline upload bytes and rejects more than 8 MB in total", async () => {
    const { emptyDraft, inlinePhotoBytes, validateDraft } =
      await import("@/features/admin/property-draft");
    const big = {
      id: "p",
      data: `data:image/jpeg;base64,${"A".repeat(4 * 1024 * 1024)}`,
      alt: "x",
      order: 0,
    };
    const pointer = { id: "q", data: "", url: "/images/properties/a.jpg", alt: "y", order: 1 };
    expect(inlinePhotoBytes([big, pointer])).toBe(3 * 1024 * 1024);
    const draft = {
      ...emptyDraft(),
      name: "AB",
      locality: "AB",
      zone: "AB",
      roomOptions: ["PG" as const],
      photos: [big, { ...big, id: "r" }, { ...big, id: "s" }],
    };
    expect(validateDraft(draft).map((e) => e.field)).toEqual(["size"]);
  });
});
