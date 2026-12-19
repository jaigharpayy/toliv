import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getCatalogueState,
  loadCatalogue,
  primeCatalogue,
  useCatalogue,
} from "@/features/explore/catalogue";
import { filterStays, searchDefaults } from "@/features/explore/inventory";
import { RequestAction } from "@/features/explore/request-action";
import { stayEnquiryPayload } from "@/features/explore/request-payload";
import { EnquiriesManager } from "@/features/operations/enquiries-page";
import { InventoryManager } from "@/features/operations/inventory-page";
import { blankRequirement, requirementEnquiryPayload } from "@/features/stay-request/requirement";
import { fixtureProperties, fixtureStays } from "./catalogue-fixture";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const withQuery = (node: ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {node}
  </QueryClientProvider>
);

afterEach(() => vi.restoreAllMocks());

describe("public catalogue from the property API", () => {
  it("loads published properties from /api/properties and maps them to stays", async () => {
    primeCatalogue([]);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => json({ properties: fixtureProperties.slice(0, 2) }));
    await loadCatalogue(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/properties");
    const state = getCatalogueState();
    expect(state.status).toBe("ready");
    expect(state.properties.map((s) => s.id)).toEqual(["bellavent-coed", "bell-coed"]);
    expect(state.properties[0]).toMatchObject({
      propertyId: fixtureProperties[0]!.id,
      roomOptions: ["Private", "Shared"],
      monthlyBand: [12000, 17000],
      publishedStayMonths: null,
    });
    expect(
      state.properties[0]!.images.every((i) => i.url.startsWith("data:image/") && i.sourceUrl === ""),
    ).toBe(true);
  });

  it("exposes an error state with retry and never falls back to hardcoded records", async () => {
    primeCatalogue([]);
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => json({ error: "Down" }, 503));
    const { result } = renderHook(() => useCatalogue());
    await act(() => loadCatalogue(true));
    expect(result.current.status).toBe("error");
    expect(result.current.properties).toEqual([]);
    expect(filterStays(searchDefaults, result.current.properties)).toEqual([]);
  });
});

describe("customer enquiries are stored before any WhatsApp handoff", () => {
  it("maps a stay requirement to the stored enquiry without inventing fields", () => {
    const r = {
      ...blankRequirement(),
      area: "Bellandur",
      from: "2027-03-01",
      nights: 14,
      guests: 2,
      accommodation: "Private room",
      category: "Co-living",
      segment: "Student",
    };
    const payload = requirementEnquiryPayload(
      r,
      { name: " Asha ", phone: "+91 98765 43210" },
      "Internship",
      "key-0123456789abcdef",
      "Full message",
    );
    expect(payload).toMatchObject({
      guestName: "Asha",
      preferredArea: "Bellandur",
      roomOption: "PRIVATE",
      checkIn: "2027-03-01",
      checkOut: "2027-03-15",
      guests: 2,
      genderPreference: "COED",
      segment: "STUDENT",
      purpose: "Internship",
      notes: "Full message",
      channel: "STAY_REQUEST",
      consent: true,
      dailyBudget: null,
    });
    const flexible = requirementEnquiryPayload(
      { ...r, flexibleDates: true, accommodation: "Open to any" },
      { name: "Asha", phone: "+919876543210" },
      "",
      "k".repeat(20),
      "m",
    );
    expect(flexible).toMatchObject({
      checkIn: null,
      checkOut: null,
      roomOption: null,
      purpose: null,
    });
  });

  it("links a property request to the record id and keeps invalid dates out", () => {
    const stay = fixtureStays[0]!;
    const ok = stayEnquiryPayload(
      stay,
      { ...searchDefaults, from: "2027-03-01", to: "2027-03-08", room: "Shared" },
      { name: "A B", phone: "+919876543210" },
      "k".repeat(20),
    );
    expect(ok).toMatchObject({
      propertyId: stay.propertyId,
      checkIn: "2027-03-01",
      checkOut: "2027-03-08",
      roomOption: "SHARED",
      channel: "WEBSITE",
    });
    const bad = stayEnquiryPayload(
      stay,
      { ...searchDefaults, from: "2027-03-01", to: "2027-03-03" },
      { name: "A B", phone: "+919876543210" },
      "k".repeat(20),
    );
    expect(bad).toMatchObject({ checkIn: null, checkOut: null });
  });

  it("submits once with an idempotency key, then offers WhatsApp as an optional follow-up", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) =>
        String(input).includes("/api/auth/me")
          ? json({ error: "Unauthenticated" }, 401)
          : json({ enquiry: { id: "675400000000000000abc123" }, duplicate: false }, 201),
      );
    const enquiryCalls = () =>
      fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/enquiries"));
    render(<RequestAction stay={fixtureStays[0]!} search={searchDefaults} />);
    fireEvent.click(screen.getByRole("button", { name: /Request this stay/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit request" }));
    expect(await within(dialog).findByText(/Enter your name/)).toBeInTheDocument();
    expect(enquiryCalls()).toHaveLength(0);
    expect(within(dialog).queryByRole("link", { name: /WhatsApp/ })).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Your name"), { target: { value: "Asha Rao" } });
    fireEvent.change(within(dialog).getByLabelText("Phone (WhatsApp)"), {
      target: { value: "+91 98765 43210" },
    });
    expect(within(dialog).queryByRole("checkbox")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit request" }));
    expect(await within(dialog).findByText("ABC123")).toBeInTheDocument();
    expect(enquiryCalls()).toHaveLength(1);
    const [url, init] = enquiryCalls()[0]!;
    expect(String(url)).toContain("/api/enquiries");
    const body = JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      propertyId: fixtureStays[0]!.propertyId,
      guestName: "Asha Rao",
      consent: true,
    });
    expect(String(body["submissionKey"]).length).toBeGreaterThanOrEqual(16);
    expect(within(dialog).getByRole("link", { name: /Continue on WhatsApp/ })).toHaveAttribute(
      "href",
      expect.stringContaining("wa.me"),
    );
  });

  it("shows an error and no WhatsApp link when the request is not stored", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ error: "Unavailable" }, 503),
    );
    render(<RequestAction stay={fixtureStays[0]!} search={searchDefaults} />);
    fireEvent.click(screen.getByRole("button", { name: /Request this stay/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Your name"), { target: { value: "Asha Rao" } });
    fireEvent.change(within(dialog).getByLabelText("Phone (WhatsApp)"), {
      target: { value: "+919876543210" },
    });
    expect(within(dialog).queryByRole("checkbox")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit request" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("wasn’t saved");
    expect(within(dialog).queryByRole("link", { name: /WhatsApp/ })).not.toBeInTheDocument();
  });
});

const unit = {
  id: "u1",
  propertyId: "p1",
  property: { id: "p1", name: "Bellavent Coed", locality: "Bellandur", zone: "East" },
  name: "Dorm 1",
  roomOption: "SHARED",
  kind: "BED",
  capacity: 2,
  isActive: true,
  revision: 4,
  sellable: true,
  calendar: [
    {
      date: "2027-01-01",
      status: "PARTIAL",
      capacity: 2,
      allocatedQuantity: 1,
      blockedQuantity: 1,
      availableQuantity: 1,
    },
    {
      date: "2027-01-02",
      status: "AVAILABLE",
      capacity: 2,
      allocatedQuantity: 0,
      blockedQuantity: 0,
      availableQuantity: 2,
    },
    {
      date: "2027-01-03",
      status: "FULL",
      capacity: 2,
      allocatedQuantity: 2,
      blockedQuantity: 2,
      availableQuantity: 0,
    },
    {
      date: "2027-01-04",
      status: "INACTIVE",
      capacity: 2,
      allocatedQuantity: 0,
      blockedQuantity: 0,
      availableQuantity: 0,
    },
  ],
};

describe("inventory screens", () => {
  it("shows remaining capacity with available, partial, full and inactive states; owners get no edit controls", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).includes("/properties")
        ? json({ properties: [] })
        : json({
            from: "2027-01-01",
            windowEnd: "2027-01-04",
            dates: ["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"],
            units: [unit],
          }),
    );
    render(
      withQuery(<InventoryManager scope="owner" canEditUnits={false} canEditInventory={false} />),
    );
    const partial = await screen.findByTitle(/^2027-01-01: Partly blocked, 1 of 2 free/);
    expect(partial).toHaveTextContent("1/2");
    expect(partial.className).toContain("amber");
    expect(screen.getByTitle(/^2027-01-02: Fully available, 2 of 2 free/).className).toContain(
      "emerald",
    );
    expect(screen.getByTitle(/^2027-01-03: Full \/ blocked, 0 of 2 free/).className).toContain(
      "rose",
    );
    expect(screen.getByTitle(/2027-01-04: Not for sale/)).toHaveTextContent("–");
    expect(screen.queryByRole("button", { name: "Block" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Capacity of/)).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.map((c) => String(c[0])).some((u) => u.includes("/api/owner/inventory")),
    ).toBe(true);
  });

  it("sends the unit revision with inventory writes so stale views are rejected", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "POST")
        return json({ error: "This unit was changed by someone else. Reload and try again." }, 409);
      return url.includes("/properties")
        ? json({ properties: [] })
        : json({
            from: "2027-01-01",
            windowEnd: "2027-01-04",
            dates: ["2027-01-01"],
            units: [{ ...unit, blocks: [] }],
          });
    });
    render(withQuery(<InventoryManager scope="admin" canEditUnits canEditInventory />));
    await screen.findByTitle(/2027-01-01/);
    fireEvent.click(screen.getByRole("button", { name: /Block dates for Dorm 1/ }));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByLabelText("From", { selector: "form input" }), {
      target: { value: "2027-01-01" },
    });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2027-01-03" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Maintenance" } });
    fireEvent.click(screen.getByRole("button", { name: "Block" }));
    expect(await screen.findByText(/changed by someone else/)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find((c) => c[1]?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toMatchObject({
      unitId: "u1",
      blockedQuantity: 1,
      expectedRevision: 4,
    });
  });
});

describe("enquiry management", () => {
  // Radix Select relies on pointer-capture/scroll APIs that jsdom lacks.
  Object.assign(Element.prototype, {
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
  const enquiry = {
    id: "e1",
    guestName: "Asha Rao",
    guestPhone: "+919876543210",
    guestEmail: null,
    propertyId: null,
    property: null,
    preferredArea: "Bellandur",
    roomOption: null,
    checkIn: null,
    checkOut: null,
    guests: 1,
    budgetTotal: null,
    dailyBudget: null,
    purpose: null,
    notes: null,
    channel: "STAY_REQUEST",
    stage: "NEW",
    consent: "RECORDED",
    statusReason: null,
    assignedToId: null,
    assignedTo: null,
    customerId: "c1",
    followUpAt: null,
    followUpNote: null,
    createdAt: "2027-01-01T00:00:00.000Z",
    updatedAt: "2027-01-01T00:00:00.000Z",
  };

  it("offers only valid next stages, never Phase 3 booking stages", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).includes("assignees")
        ? json({ assignees: [{ id: "s1", name: "Ops", email: "ops@toliv.test" }] })
        : json({ enquiries: [enquiry] }),
    );
    render(withQuery(<EnquiriesManager canWrite currentUserId="s1" />));
    fireEvent.click(await screen.findByRole("button", { name: "Manage enquiry from Asha Rao" }));
    const dialog = await screen.findByRole("dialog");
    const stage = within(dialog).getByRole("combobox", { name: "Stage" });
    stage.focus();
    fireEvent.keyDown(stage, { key: "Enter" });
    const listbox = await screen.findByRole("listbox");
    expect(
      within(listbox)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["New", "Qualified", "Follow-up", "Closed"]);
    fireEvent.keyDown(listbox, { key: "Escape" });
    const assigned = within(dialog).getByRole("combobox", { name: "Assigned to" });
    await waitFor(() => {
      assigned.focus();
      fireEvent.keyDown(assigned, { key: "Enter" });
      expect(screen.getByRole("option", { name: "Ops" })).toBeInTheDocument();
    });
  });

  it("is read-only without enquiries.write", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => json({ enquiries: [enquiry] }));
    render(withQuery(<EnquiriesManager canWrite={false} currentUserId="s1" />));
    fireEvent.click(await screen.findByRole("button", { name: "View enquiry from Asha Rao" }));
    expect(screen.getByText(/read-only access/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
  });
});
