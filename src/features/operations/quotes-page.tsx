import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  BedDouble,
  Building2,
  CalendarDays,
  CalendarRange,
  CircleX,
  ClipboardList,
  Eye,
  FilePen,
  FileText,
  History,
  IndianRupee,
  Plus,
  Send,
  Timer,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchQuotes,
  createQuote,
  transitionQuote,
  calculatePrice,
  type Quote,
  type PriceCalcResult,
  type PricingSnapshot,
} from "./quotes-api";
import { fetchBookings, type Booking } from "./bookings-api";
import {
  fetchEnquiries,
  fetchInventory,
  inventoryPath,
  type AdminEnquiry,
  type InventoryUnit,
} from "./api";
import { ROOM_OPTION_LABELS, type RoomOption } from "@/features/admin/properties-api";
import {
  Chip,
  DetailSection,
  FilterBar,
  FormField,
  IconAction,
  KpiGrid,
  LoadState,
  OpsDialog,
  OpsHeader,
  OpsSelect,
  OpsTable,
  RowActions,
  SummaryCards,
  fmtDate,
  inr,
  todayIso,
  type Column,
  type Kpi,
  type Tone,
} from "./ops-kit";

interface DraftQuote {
  enquiryId: string;
  propertyId: string;
  unitId: string;
  customerId: string | null;
  checkIn: string;
  checkOut: string;
  guests: number;
  quantity: number;
  accommodation: RoomOption | null;
  validUntil: string;
  terms: string;
  discountPaise: number;
  previousId?: string;
}

const STATUS_OPTIONS = [
  "DRAFT",
  "ISSUED",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
  "EXPIRED",
  "SUPERSEDED",
] as const;
const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  ISSUED: "Issued",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  SUPERSEDED: "Superseded",
};
const CLOSED = ["REJECTED", "CANCELLED", "EXPIRED", "SUPERSEDED"];

/** Only a customer's own acceptance counts; legacy staff-accepted records are flagged. */
const customerAccepted = (q: Quote) =>
  q.status === "ACCEPTED" && q.statusReason === "CUSTOMER_ACCEPTED";

function QuoteStatus({ quote }: { quote: Quote }) {
  const lapsed = quote.status === "ISSUED" && quote.validUntil < todayIso();
  let tone: Tone = "neutral";
  let label = STATUS_LABEL[quote.status] ?? quote.status;
  if (quote.status === "DRAFT") tone = "muted";
  else if (quote.status === "ISSUED") tone = "info";
  else if (quote.status === "ACCEPTED") {
    tone = customerAccepted(quote) ? "success" : "warning";
    label = customerAccepted(quote) ? "Accepted by customer" : "Accepted (not customer-verified)";
  } else if (quote.status === "REJECTED" || quote.status === "CANCELLED") tone = "danger";
  else if (quote.status === "EXPIRED") tone = "warning";
  else tone = "muted";
  return (
    <span className="ops-x-chips">
      <Chip tone={tone}>{label}</Chip>
      {lapsed && (
        <Chip tone="warning" title={`Valid until ${quote.validUntil} has passed`}>
          Validity lapsed
        </Chip>
      )}
    </span>
  );
}

export function QuotesPage() {
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("");
  const [draft, setDraft] = useState<DraftQuote | null>(null);
  const [draftError, setDraftError] = useState("");
  const [calc, setCalc] = useState<PriceCalcResult | null>(null);
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<Quote | null>(null);
  const [inventory, setInventory] = useState<InventoryUnit[]>([]);
  const [roomSearch, setRoomSearch] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [roomError, setRoomError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = () => {
    setRefreshing(true);
    setLoadError("");
    // All quotations are loaded once and filtered here: the API's ACCEPTED filter applies
    // the booking-selector rules (unused, customer-accepted) and would hide booked quotes.
    Promise.all([fetchQuotes(), fetchBookings().catch(() => null)])
      .then(([q, b]) => {
        setQuotes(q.quotes);
        setBookings(b?.bookings ?? []);
      })
      .catch((e: unknown) =>
        setLoadError(e instanceof Error ? e.message : "Unable to load quotations"),
      )
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    fetchEnquiries({})
      .then((r) => setEnquiries(r.enquiries))
      .catch(() => {});
  }, []);

  const addDays = (d: string, n: number) => {
    const dt = new Date(d);
    dt.setDate(dt.getDate() + n);
    return dt.toISOString().slice(0, 10);
  };

  const beginDraft = () => {
    const today = new Date().toISOString().slice(0, 10);
    setDraft({
      enquiryId: "",
      propertyId: "",
      unitId: "",
      customerId: null,
      checkIn: today,
      checkOut: addDays(today, 5),
      guests: 1,
      quantity: 1,
      accommodation: null,
      validUntil: addDays(today, 3),
      terms: "",
      discountPaise: 0,
    });
    setCalc(null);
    setDraftError("");
    setRoomSearch("");
  };

  const applyEnquiry = (base: DraftQuote, enquiryId: string): DraftQuote => {
    const eq = enquiries.find((en) => en.id === enquiryId);
    return {
      ...base,
      enquiryId,
      propertyId: eq?.propertyId ?? base.propertyId,
      customerId: eq?.customerId ?? null,
      checkIn: eq?.checkIn ?? base.checkIn,
      checkOut: eq?.checkOut ?? base.checkOut,
      guests: eq?.guests ?? base.guests,
      accommodation: eq?.roomOption ?? null,
      unitId: "",
    };
  };

  // Quotation initiation from the Enquiries page: /admin/quotes?enquiry=<id>.
  useEffect(() => {
    if (typeof window === "undefined" || !enquiries.length) return;
    const params = new URLSearchParams(window.location.search);
    const enquiryId = params.get("enquiry");
    if (!enquiryId || !enquiries.some((e) => e.id === enquiryId)) return;
    const today = new Date().toISOString().slice(0, 10);
    setDraft(
      applyEnquiry(
        {
          enquiryId: "",
          propertyId: "",
          unitId: "",
          customerId: null,
          checkIn: today,
          checkOut: addDays(today, 5),
          guests: 1,
          quantity: 1,
          accommodation: null,
          validUntil: addDays(today, 3),
          terms: "",
          discountPaise: 0,
        },
        enquiryId,
      ),
    );
    setCalc(null);
    setDraftError("");
    params.delete("enquiry");
    const qs = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}`,
    );
  }, [enquiries]);

  const doCalc = async () => {
    if (!draft?.unitId || !draft.checkIn || !draft.checkOut) return;
    try {
      const r = await calculatePrice({
        unitId: draft.unitId,
        checkIn: draft.checkIn,
        checkOut: draft.checkOut,
        quantity: draft.quantity,
      });
      setCalc(r);
      setDraftError("");
    } catch (e) {
      setDraftError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    if (!draft?.propertyId || !draft.checkIn || !draft.checkOut) {
      setInventory([]);
      return;
    }
    setLoadingRooms(true);
    setRoomError("");
    fetchInventory(
      inventoryPath("admin", {
        propertyId: draft.propertyId,
        from: draft.checkIn,
        days: Math.max(
          1,
          Math.min(
            60,
            Math.ceil(
              (new Date(draft.checkOut).getTime() - new Date(draft.checkIn).getTime()) / 86400000,
            ),
          ),
        ),
      }),
    )
      .then((r) => setInventory(r.units))
      .catch((e) => {
        setInventory([]);
        setRoomError(e instanceof Error ? e.message : "Unable to load rooms");
      })
      .finally(() => setLoadingRooms(false));
  }, [draft?.propertyId, draft?.checkIn, draft?.checkOut]);

  useEffect(() => {
    if (draft?.unitId && draft.checkIn && draft.checkOut) void doCalc();
  }, [draft?.unitId, draft?.checkIn, draft?.checkOut, draft?.quantity]);

  const eligibleRooms = draft
    ? inventory.filter(
        (unit) =>
          unit.isActive &&
          unit.monthlyRent != null &&
          unit.dailyRate != null &&
          (!draft.accommodation || unit.roomOption === draft.accommodation) &&
          unit.capacity >= draft.guests &&
          unit.calendar.every((cell) => cell.availableQuantity >= draft.quantity) &&
          unit.name.toLowerCase().includes(roomSearch.toLowerCase()),
      )
    : [];

  useEffect(() => {
    if (
      draft?.unitId &&
      inventory.length &&
      !eligibleRooms.some((unit) => unit.id === draft.unitId)
    ) {
      setDraft({ ...draft, unitId: "" });
      setCalc(null);
    }
  }, [inventory, draft?.accommodation, draft?.guests, draft?.quantity]);

  const saveDraft = async () => {
    if (!draft || !calc) return;
    setSaving(true);
    try {
      const rentPaise = calc.rentPaise;
      const netPaise = rentPaise - draft.discountPaise;
      const pricing: PricingSnapshot = {
        nightlyPaise: calc.nightlyPaise,
        depositPaise: calc.depositPaise,
        nights: calc.nights,
        quantity: calc.quantity,
        basis: calc.basis,
        rentPaise,
        lines: [
          {
            label: `Stay rent · ${calc.basis}`,
            unitPaise: calc.nightlyPaise,
            quantity: calc.nights * calc.quantity,
            taxBps: 0,
            inclusive: false,
          },
        ],
        discountPaise: draft.discountPaise,
        netPaise,
        taxPaise: 0,
        totalPaise: netPaise,
        depositTotal: calc.depositTotal,
        grandTotal: netPaise + calc.depositTotal,
      };
      await createQuote({
        enquiryId: draft.enquiryId,
        customerId: draft.customerId,
        propertyId: draft.propertyId,
        unitId: draft.unitId,
        checkIn: draft.checkIn,
        checkOut: draft.checkOut,
        guests: draft.guests,
        quantity: draft.quantity,
        pricing,
        terms: draft.terms || null,
        validUntil: draft.validUntil,
        previousId: draft.previousId,
      });
      setDraft(null);
      setCalc(null);
      load();
    } catch (e) {
      setDraftError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const transition = async (q: Quote, status: string) => {
    if (
      status === "CANCELLED" &&
      !window.confirm(`Cancel quotation ${q.number}? This cannot be undone.`)
    )
      return;
    setBusyId(q.id);
    setError("");
    try {
      await transitionQuote(q.id, status);
      setDetail(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId("");
    }
  };

  const bookingFor = (q: Quote) => bookings.find((b) => b.quoteId === q.id);
  const all = quotes ?? [];
  const propertyOptions = useMemo(
    () =>
      Array.from(
        new Map(all.map((q) => [q.propertyId, q.propertyName ?? "Property unavailable"])).entries(),
      )
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [quotes],
  );
  const text = (q: Quote) =>
    `${q.number} ${q.customerName ?? ""} ${q.customerEmail ?? ""} ${q.customerPhone ?? ""} ${q.propertyName ?? ""} ${q.unitName ?? ""}`.toLowerCase();
  const filtered = all.filter(
    (q) =>
      (!statusFilter || q.status === statusFilter) &&
      (!propertyFilter || q.propertyId === propertyFilter) &&
      (!search.trim() || text(q).includes(search.trim().toLowerCase())),
  );
  const filtersActive = Boolean(search.trim() || statusFilter || propertyFilter);

  const columns: Column<Quote>[] = [
    {
      key: "number",
      label: "Quotation",
      text: (q) => q.number,
      render: (q) => (
        <>
          <strong>{q.number}</strong>
          <small>Version {q.version}</small>
        </>
      ),
    },
    {
      key: "customer",
      label: "Customer",
      text: (q) => `${q.customerName ?? ""} ${q.customerPhone ?? ""}`,
      render: (q) => (
        <>
          <strong>{q.customerName ?? "Customer unavailable"}</strong>
          <small>{q.customerPhone ?? q.customerEmail ?? "No contact on file"}</small>
        </>
      ),
    },
    {
      key: "property",
      label: "Property / room",
      text: (q) => `${q.propertyName ?? ""} ${q.unitName ?? ""}`,
      render: (q) => (
        <>
          <strong>{q.propertyName ?? "Property unavailable"}</strong>
          <small>
            {q.unitName ?? "Room unavailable"}
            {q.accommodation
              ? ` · ${ROOM_OPTION_LABELS[q.accommodation as RoomOption] ?? q.accommodation}`
              : ""}
          </small>
        </>
      ),
    },
    {
      key: "stay",
      label: "Stay",
      text: (q) => `${q.checkIn} ${q.checkOut}`,
      render: (q) => (
        <>
          <strong>
            {fmtDate(q.checkIn)} → {fmtDate(q.checkOut)}
          </strong>
          <small>
            {q.pricing.nights} night(s) · {q.guests} guest(s)
          </small>
        </>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      text: (q) => inr(q.pricing.grandTotal),
      render: (q) => (
        <>
          <strong>{inr(q.pricing.grandTotal)}</strong>
          <small>incl. {inr(q.pricing.depositTotal)} deposit</small>
        </>
      ),
    },
    {
      key: "valid",
      label: "Valid until",
      text: (q) => q.validUntil,
      render: (q) => fmtDate(q.validUntil),
    },
    {
      key: "status",
      label: "Status",
      text: (q) => STATUS_LABEL[q.status] ?? q.status,
      render: (q) => <QuoteStatus quote={q} />,
    },
  ];
  const tableColumns: Column<Quote>[] = [
    ...columns,
    {
      key: "actions",
      label: "Actions",
      render: (q) => (
        <RowActions>
          <IconAction title={`View ${q.number}`} onClick={() => setDetail(q)}>
            <Eye />
          </IconAction>
          {q.status === "DRAFT" && (
            <IconAction
              title="Issue quotation to customer"
              disabled={busyId === q.id}
              onClick={() => void transition(q, "ISSUED")}
            >
              <Send />
            </IconAction>
          )}
          {(q.status === "DRAFT" || q.status === "ISSUED") && (
            <IconAction
              title="Cancel quotation"
              tone="danger"
              disabled={busyId === q.id}
              onClick={() => void transition(q, "CANCELLED")}
            >
              <X />
            </IconAction>
          )}
        </RowActions>
      ),
    },
  ];

  const kpis: Kpi<Quote>[] = [
    {
      id: "all",
      label: "All quotations",
      icon: FileText,
      description: "Every quotation record, all versions and statuses.",
      rows: all,
    },
    {
      id: "draft",
      label: "Drafts",
      icon: FilePen,
      description: "Prepared but not yet issued to the customer.",
      rows: all.filter((q) => q.status === "DRAFT"),
    },
    {
      id: "issued",
      label: "Awaiting customer",
      icon: Timer,
      description: "Issued quotations waiting for the customer's decision.",
      rows: all.filter((q) => q.status === "ISSUED"),
    },
    {
      id: "accepted",
      label: "Customer accepted",
      icon: BadgeCheck,
      description:
        "Accepted by the customer through their own account (statusReason CUSTOMER_ACCEPTED).",
      rows: all.filter(customerAccepted),
    },
    {
      id: "booked",
      label: "Converted to booking",
      icon: CalendarRange,
      description: "Quotations referenced by a booking record.",
      rows: all.filter((q) => bookingFor(q)),
    },
    {
      id: "closed",
      label: "Closed",
      icon: CircleX,
      description: "Rejected, cancelled, expired or superseded quotations.",
      rows: all.filter((q) => CLOSED.includes(q.status)),
    },
  ];

  const draftEnquiry = enquiries.find((e) => e.id === draft?.enquiryId);
  const accommodationOptions = draft
    ? Array.from(
        new Set([
          ...(draft.accommodation ? [draft.accommodation] : []),
          ...inventory.map((unit) => unit.roomOption),
        ]),
      )
    : [];

  return (
    <section className="ops-x-page" aria-labelledby="quotes-title">
      <OpsHeader
        title="Quotations"
        description="Date-specific offers prepared from enquiries. Only customer-accepted, unexpired quotations can become bookings."
        actions={
          <Button onClick={beginDraft}>
            <Plus size={16} /> New quotation
          </Button>
        }
      />
      {error && (
        <div className="ops-x-alert" role="alert">
          <span>{error}</span>
          <Button size="sm" variant="ghost" onClick={() => setError("")}>
            Dismiss
          </Button>
        </div>
      )}

      {!quotes ? (
        <LoadState error={loadError} onRetry={load} label="quotations" />
      ) : (
        <>
          <KpiGrid kpis={kpis} columns={columns} rowKey={(q) => q.id} />
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Quotation, customer, property or room"
            active={filtersActive}
            onClear={() => {
              setSearch("");
              setStatusFilter("");
              setPropertyFilter("");
            }}
            onRefresh={load}
            refreshing={refreshing}
            shown={filtered.length}
            total={all.length}
            noun="quotations"
          >
            <OpsSelect
              label="Status"
              allLabel="All statuses"
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUS_OPTIONS.map((s) => ({ value: s, label: STATUS_LABEL[s]! }))}
            />
            <OpsSelect
              label="Property"
              allLabel="All properties"
              value={propertyFilter}
              onChange={setPropertyFilter}
              options={propertyOptions}
            />
          </FilterBar>
          {loadError && (
            <div className="ops-x-alert" role="alert">
              <span>Refresh failed: {loadError}</span>
            </div>
          )}
          <OpsTable
            label="Quotations"
            columns={tableColumns}
            rows={filtered}
            rowKey={(q) => q.id}
            empty={
              all.length
                ? "No quotations match these filters."
                : "No quotations yet. Create one from an enquiry."
            }
          />
        </>
      )}

      {/* Create quotation */}
      <OpsDialog
        open={!!draft}
        onClose={() => setDraft(null)}
        wide
        icon={FilePen}
        title="New quotation"
        description="Prices come from the selected room's configured rates for the chosen dates."
        footer={
          <>
            <Button variant="outline" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button
              disabled={!calc || !draft?.enquiryId || saving}
              onClick={() => void saveDraft()}
            >
              {saving ? "Saving…" : "Create draft"}
            </Button>
          </>
        }
      >
        {draft && (
          <>
            <div className="ops-x-form is-three">
              <div className="is-wide">
                <OpsSelect
                  variant="field"
                  label="Enquiry"
                  placeholder={enquiries.length ? "Select enquiry" : "No enquiries available"}
                  value={draft.enquiryId}
                  onChange={(v) => setDraft(applyEnquiry(draft, v))}
                  options={enquiries
                    .filter((e) => !["LOST", "CHECKED_OUT"].includes(e.stage))
                    .map((e) => ({
                      value: e.id,
                      label: `${e.guestName} — ${e.property?.name ?? e.preferredArea ?? "No area given"}`,
                    }))}
                />
              </div>
              <FormField label="Property">
                <Input
                  value={
                    draftEnquiry?.property?.name ??
                    (draft.enquiryId ? "No property on this enquiry" : "Select an enquiry")
                  }
                  readOnly
                />
              </FormField>
              <OpsSelect
                variant="field"
                label="Accommodation"
                value={draft.accommodation ?? "__any__"}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    accommodation: (v === "__any__" ? null : v) as RoomOption | null,
                    unitId: "",
                  })
                }
                options={[
                  { value: "__any__", label: "Any accommodation" },
                  ...accommodationOptions.map((o) => ({
                    value: o,
                    label: ROOM_OPTION_LABELS[o] ?? o,
                  })),
                ]}
              />
              <FormField label="Valid until">
                <Input
                  type="date"
                  value={draft.validUntil}
                  onChange={(e) => setDraft({ ...draft, validUntil: e.target.value })}
                />
              </FormField>
              <FormField label="Check-in">
                <Input
                  type="date"
                  value={draft.checkIn}
                  onChange={(e) => setDraft({ ...draft, checkIn: e.target.value })}
                />
              </FormField>
              <FormField label="Check-out">
                <Input
                  type="date"
                  value={draft.checkOut}
                  onChange={(e) => setDraft({ ...draft, checkOut: e.target.value })}
                />
              </FormField>
              <FormField label="Discount (INR)">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.discountPaise / 100 || ""}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      discountPaise: Math.round(Number(e.target.value || 0) * 100),
                    })
                  }
                />
              </FormField>
              <FormField label="Guests">
                <Input
                  type="number"
                  min={1}
                  value={draft.guests}
                  onChange={(e) => setDraft({ ...draft, guests: +e.target.value })}
                />
              </FormField>
              <FormField label="Places (quantity)">
                <Input
                  type="number"
                  min={1}
                  value={draft.quantity}
                  onChange={(e) => setDraft({ ...draft, quantity: +e.target.value })}
                />
              </FormField>
              <FormField label="Room search">
                <Input
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="Search eligible rooms"
                />
              </FormField>
              <div className="is-wide">
                <OpsSelect
                  variant="field"
                  label="Room"
                  disabled={
                    !draft.propertyId || loadingRooms || Boolean(roomError) || !eligibleRooms.length
                  }
                  placeholder={
                    loadingRooms
                      ? "Loading available rooms…"
                      : roomError
                        ? "Room availability unavailable"
                        : !draft.propertyId
                          ? "Select an enquiry with a property"
                          : eligibleRooms.length
                            ? "Select eligible room"
                            : "No rooms match the current criteria"
                  }
                  value={draft.unitId}
                  onChange={(v) => setDraft({ ...draft, unitId: v })}
                  options={eligibleRooms.map((unit) => ({
                    value: unit.id,
                    label: `${unit.name} · ${unit.calendar[0]?.availableQuantity ?? unit.capacity}/${unit.capacity} available · ${inr(unit.monthlyRent!)}/month · ${inr(unit.dailyRate!)}/day`,
                  }))}
                />
              </div>
              <FormField label="Terms" wide>
                <Textarea
                  value={draft.terms}
                  onChange={(e) => setDraft({ ...draft, terms: e.target.value })}
                />
              </FormField>
            </div>
            {roomError ? (
              <p role="alert" className="ops-x-alert">
                Unable to load room availability: {roomError}
              </p>
            ) : !loadingRooms &&
              draft.propertyId &&
              draft.checkIn &&
              draft.checkOut &&
              !eligibleRooms.length ? (
              <p className="ops-x-note is-warning">
                No available priced rooms match{" "}
                {draft.accommodation ? ROOM_OPTION_LABELS[draft.accommodation] : "the selected"}{" "}
                accommodation, {draft.guests} guest(s), quantity {draft.quantity}, and the requested
                dates. Adjust dates, guests, quantity or accommodation.
              </p>
            ) : null}
            {calc && (
              <DetailSection
                title="Price breakdown"
                icon={IndianRupee}
                rows={[
                  ["Stay", `${calc.nights} night(s) × ${calc.quantity} place(s)`],
                  ["Daily rate", inr(calc.nightlyPaise)],
                  ["Rent", inr(calc.rentPaise)],
                  ["Discount", `−${inr(draft.discountPaise)}`],
                  ["Security deposit", inr(calc.depositTotal)],
                  [
                    "Quotation total",
                    <strong key="t">
                      {inr(calc.rentPaise - draft.discountPaise + calc.depositTotal)}
                    </strong>,
                  ],
                ]}
              />
            )}
            {draftError && (
              <p role="alert" className="ops-x-alert">
                {draftError}
              </p>
            )}
          </>
        )}
      </OpsDialog>

      {/* Quotation detail */}
      <OpsDialog
        open={!!detail}
        onClose={() => setDetail(null)}
        wide
        icon={FileText}
        title={detail ? `${detail.number} · version ${detail.version}` : ""}
        description={
          detail
            ? `${detail.customerName ?? "Customer unavailable"} · ${detail.propertyName ?? "Property unavailable"}`
            : undefined
        }
        footer={
          detail && (
            <>
              {detail.status === "DRAFT" && (
                <Button
                  disabled={busyId === detail.id}
                  onClick={() => void transition(detail, "ISSUED")}
                >
                  <Send size={16} /> Issue to customer
                </Button>
              )}
              {(detail.status === "DRAFT" || detail.status === "ISSUED") && (
                <Button
                  variant="outline"
                  className="ops-x-danger"
                  disabled={busyId === detail.id}
                  onClick={() => void transition(detail, "CANCELLED")}
                >
                  <X size={16} /> Cancel quotation
                </Button>
              )}
              <Button variant="outline" onClick={() => setDetail(null)}>
                Close
              </Button>
            </>
          )
        }
      >
        {detail && (
          <>
            <SummaryCards
              items={[
                {
                  icon: ClipboardList,
                  label: "Status",
                  value: <QuoteStatus quote={detail} />,
                  text: true,
                },
                { icon: IndianRupee, label: "Grand total", value: inr(detail.pricing.grandTotal) },
                { icon: CalendarDays, label: "Valid until", value: fmtDate(detail.validUntil) },
              ]}
            />
            <div className="ops-x-sections">
              <DetailSection
                title="Customer"
                icon={User}
                rows={[
                  ["Name", detail.customerName ?? "Customer unavailable"],
                  ["Phone", detail.customerPhone ?? "—"],
                  ["Email", detail.customerEmail ?? "—"],
                ]}
              />
              <DetailSection
                title="Stay"
                icon={BedDouble}
                rows={[
                  ["Property", detail.propertyName ?? "Property unavailable"],
                  ["Room", detail.unitName ?? "Room unavailable"],
                  [
                    "Accommodation",
                    detail.accommodation
                      ? (ROOM_OPTION_LABELS[detail.accommodation as RoomOption] ??
                        detail.accommodation)
                      : "—",
                  ],
                  ["Dates", `${fmtDate(detail.checkIn)} → ${fmtDate(detail.checkOut)}`],
                  ["Nights", detail.pricing.nights],
                  ["Guests / places", `${detail.guests} / ${detail.quantity}`],
                ]}
              />
              <DetailSection
                title="Pricing"
                icon={IndianRupee}
                rows={[
                  ["Daily rate", inr(detail.pricing.nightlyPaise)],
                  ["Rent", inr(detail.pricing.rentPaise)],
                  ["Discount", `−${inr(detail.pricing.discountPaise)}`],
                  ["Net accommodation", inr(detail.pricing.netPaise)],
                  ["Security deposit", inr(detail.pricing.depositTotal)],
                  ["Grand total", <strong key="g">{inr(detail.pricing.grandTotal)}</strong>],
                ]}
              />
              <DetailSection
                title="Lifecycle"
                icon={History}
                rows={[
                  ["Created", fmtDate(detail.createdAt, true)],
                  ["Issued", fmtDate(detail.issuedAt, true)],
                  ["Accepted", fmtDate(detail.acceptedAt, true)],
                  detail.statusReason
                    ? [
                        "Status reason",
                        detail.statusReason === "CUSTOMER_ACCEPTED"
                          ? "Accepted by customer"
                          : detail.statusReason,
                      ]
                    : null,
                  ["Booking", bookingFor(detail)?.number ?? "Not booked"],
                ]}
              />
            </div>
            {detail.terms && (
              <DetailSection title="Terms" icon={Building2}>
                <p className="pv-text" style={{ padding: "0 12px 12px", textAlign: "center" }}>
                  {detail.terms}
                </p>
              </DetailSection>
            )}
          </>
        )}
      </OpsDialog>
    </section>
  );
}
