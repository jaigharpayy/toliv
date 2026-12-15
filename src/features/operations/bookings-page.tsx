import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  BedDouble,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarRange,
  CircleX,
  ClipboardList,
  DoorOpen,
  Eye,
  History,
  IndianRupee,
  LogIn,
  LogOut,
  Moon,
  Plus,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchBookings,
  confirmBooking,
  checkInBooking,
  checkOutBooking,
  cancelBooking,
  extendBooking,
  type Booking,
} from "./bookings-api";
import { fetchQuotes, type Quote } from "./quotes-api";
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
  SelectTable,
  SummaryCards,
  fmtDate,
  inr,
  nightsBetween,
  type Column,
  type Kpi,
  type Tone,
} from "./ops-kit";

const STATUSES = ["CONFIRMED", "CHECKED_IN", "EXTENDED", "CHECKED_OUT", "CANCELLED"] as const;
const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  CONFIRMED: { label: "Confirmed", tone: "info" },
  CHECKED_IN: { label: "Checked in", tone: "success" },
  EXTENDED: { label: "Extended", tone: "warning" },
  CHECKED_OUT: { label: "Checked out", tone: "muted" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
};
const roomLabel = (option?: string | null) =>
  option ? (ROOM_OPTION_LABELS[option as RoomOption] ?? option) : null;

function BookingStatus({ status, checkedInAt }: { status: string; checkedInAt?: string | null }) {
  const meta = STATUS_META[status] ?? { label: status, tone: "neutral" as Tone };
  return (
    <span className="ops-x-chips">
      <Chip tone={meta.tone}>{meta.label}</Chip>
      {status === "EXTENDED" && checkedInAt && (
        <Chip tone="success" title={`Checked in `}>
          Guest checked in
        </Chip>
      )}
    </span>
  );
}

export function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("");
  const [detail, setDetail] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [extendTarget, setExtendTarget] = useState<Booking | null>(null);
  const [extendDate, setExtendDate] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(false);
  const [acceptedQuotes, setAcceptedQuotes] = useState<Quote[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState("");
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [busy, setBusy] = useState("");

  const load = () => {
    setRefreshing(true);
    setLoadError("");
    fetchBookings()
      .then((r) => setBookings(r.bookings))
      .catch((e: unknown) =>
        setLoadError(e instanceof Error ? e.message : "Unable to load bookings"),
      )
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    load();
  }, []);

  const loadEligibleQuotes = async () => {
    setQuoteLoading(true);
    setQuoteError("");
    try {
      // The API's ACCEPTED filter returns only customer-accepted, unexpired, unused quotations.
      const r = await fetchQuotes({ status: "ACCEPTED" });
      setAcceptedQuotes(r.quotes);
    } catch (e) {
      setQuoteError(e instanceof Error ? e.message : "Unable to load accepted quotations");
    } finally {
      setQuoteLoading(false);
    }
  };
  const openConfirm = async () => {
    setConfirmTarget(true);
    setSelectedQuoteId("");
    setDialogError("");
    await loadEligibleQuotes();
  };

  const doConfirm = async () => {
    if (!selectedQuote || busy === "confirm") return;
    setBusy("confirm");
    try {
      await confirmBooking(selectedQuoteId);
      setConfirmTarget(false);
      setSelectedQuoteId("");
      load();
    } catch (e) {
      // The quotation may have been booked, expired or lost availability meanwhile:
      // show the reason and re-read the eligible list so stale rows disappear.
      setDialogError(e instanceof Error ? e.message : String(e));
      setSelectedQuoteId("");
      void loadEligibleQuotes();
    } finally {
      setBusy("");
    }
  };
  const selectedQuote = acceptedQuotes.find((q) => q.id === selectedQuoteId);
  const quoteColumns: Column<Quote>[] = [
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
          <small>{q.customerPhone ?? q.customerEmail ?? "No contact"}</small>
        </>
      ),
    },
    {
      key: "property",
      label: "Property",
      text: (q) => q.propertyName ?? "",
      render: (q) => q.propertyName ?? "Property unavailable",
    },
    {
      key: "room",
      label: "Room",
      text: (q) => q.unitName ?? "",
      render: (q) => (
        <>
          {q.unitName ?? "Room unavailable"}
          <small>{roomLabel(q.accommodation) ?? ""}</small>
        </>
      ),
    },
    {
      key: "stay",
      label: "Stay",
      text: (q) => `${q.checkIn} ${q.checkOut}`,
      render: (q) => (
        <>
          {fmtDate(q.checkIn)} → {fmtDate(q.checkOut)}
          <small>{q.pricing.nights} night(s)</small>
        </>
      ),
    },
    {
      key: "guests",
      label: "Guests",
      text: (q) => String(q.guests),
      render: (q) => (
        <>
          {q.guests}
          <small>{q.quantity} place(s)</small>
        </>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      text: (q) => inr(q.pricing.grandTotal),
      render: (q) => <strong>{inr(q.pricing.grandTotal)}</strong>,
    },
    {
      key: "valid",
      label: "Valid until",
      text: (q) => q.validUntil,
      render: (q) => <Chip tone="success">{fmtDate(q.validUntil)}</Chip>,
    },
  ];

  const runAction = async (b: Booking, kind: "in" | "out") => {
    const verb = kind === "in" ? "Check in" : "Check out";
    if (!window.confirm(`${verb} ${b.guestName} for booking ${b.number}?`)) return;
    setBusy(b.id);
    setError("");
    try {
      if (kind === "in") await checkInBooking(b.id);
      else await checkOutBooking(b.id);
      setDetail(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const doCancel = async () => {
    if (!cancelTarget) return;
    setBusy("cancel");
    try {
      await cancelBooking(cancelTarget.id, cancelReason, cancelTarget.updatedAt);
      setCancelTarget(null);
      setCancelReason("");
      load();
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const doExtend = async () => {
    if (!extendTarget || !extendDate) return;
    setBusy("extend");
    try {
      await extendBooking(extendTarget.id, extendDate, extendTarget.updatedAt);
      setExtendTarget(null);
      setExtendDate("");
      load();
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const all = bookings ?? [];
  const propertyOptions = useMemo(
    () =>
      Array.from(
        new Map(all.map((b) => [b.propertyId, b.propertyName ?? "Property unavailable"])).entries(),
      )
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [bookings],
  );
  const text = (b: Booking) =>
    `${b.number} ${b.guestName} ${b.guestPhone} ${b.propertyName ?? ""} ${b.unitName ?? ""}`.toLowerCase();
  const filtered = all.filter(
    (b) =>
      (!statusFilter || b.status === statusFilter) &&
      (!propertyFilter || b.propertyId === propertyFilter) &&
      (!search.trim() || text(b).includes(search.trim().toLowerCase())),
  );
  const filtersActive = Boolean(search.trim() || statusFilter || propertyFilter);
  const canCheckIn = (b: Booking) => b.status === "CONFIRMED" || b.status === "EXTENDED";
  const isLive = (b: Booking) =>
    b.status === "CONFIRMED" || b.status === "CHECKED_IN" || b.status === "EXTENDED";

  const columns: Column<Booking>[] = [
    {
      key: "number",
      label: "Booking",
      text: (b) => b.number,
      render: (b) => (
        <>
          <strong>{b.number}</strong>
          <small>Booked {fmtDate(b.createdAt)}</small>
        </>
      ),
    },
    {
      key: "guest",
      label: "Guest",
      text: (b) => `${b.guestName} ${b.guestPhone}`,
      render: (b) => (
        <>
          <strong>{b.guestName}</strong>
          <small>{b.guestPhone}</small>
        </>
      ),
    },
    {
      key: "property",
      label: "Property / room",
      text: (b) => `${b.propertyName ?? ""} ${b.unitName ?? ""}`,
      render: (b) => (
        <>
          <strong>{b.propertyName ?? "Property unavailable"}</strong>
          <small>
            {b.unitName ?? "Room unavailable"}
            {roomLabel(b.accommodation) ? ` · ${roomLabel(b.accommodation)}` : ""}
          </small>
        </>
      ),
    },
    {
      key: "stay",
      label: "Stay",
      text: (b) => `${b.checkIn} ${b.checkOut}`,
      render: (b) => (
        <>
          <strong>
            {fmtDate(b.checkIn)} → {fmtDate(b.checkOut)}
          </strong>
          <small>
            {nightsBetween(b.checkIn, b.checkOut)} night(s) · {b.guests} guest(s) · {b.quantity}{" "}
            place(s)
          </small>
        </>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      text: (b) => inr(b.pricing.grandTotal),
      render: (b) => (
        <>
          <strong>{inr(b.pricing.grandTotal)}</strong>
          <small>incl. {inr(b.pricing.depositTotal)} deposit</small>
        </>
      ),
    },
    {
      key: "status",
      label: "Status",
      text: (b) => STATUS_META[b.status]?.label ?? b.status,
      render: (b) => <BookingStatus status={b.status} checkedInAt={b.checkedInAt} />,
    },
  ];
  const tableColumns: Column<Booking>[] = [
    ...columns,
    {
      key: "actions",
      label: "Actions",
      render: (b) => (
        <RowActions>
          <IconAction title={`View ${b.number}`} onClick={() => setDetail(b)}>
            <Eye />
          </IconAction>
          {canCheckIn(b) && (
            <IconAction
              title="Check in"
              disabled={busy === b.id}
              onClick={() => void runAction(b, "in")}
            >
              <LogIn />
            </IconAction>
          )}
          {b.status === "CHECKED_IN" && (
            <IconAction
              title="Check out"
              disabled={busy === b.id}
              onClick={() => void runAction(b, "out")}
            >
              <LogOut />
            </IconAction>
          )}
          {isLive(b) && (
            <IconAction
              title="Extend stay"
              onClick={() => {
                setExtendTarget(b);
                setExtendDate("");
                setDialogError("");
              }}
            >
              <CalendarPlus />
            </IconAction>
          )}
          {canCheckIn(b) && (
            <IconAction
              title="Cancel booking"
              tone="danger"
              onClick={() => {
                setCancelTarget(b);
                setCancelReason("");
                setDialogError("");
              }}
            >
              <Ban />
            </IconAction>
          )}
        </RowActions>
      ),
    },
  ];

  const kpis: Kpi<Booking>[] = [
    {
      id: "all",
      label: "All bookings",
      icon: CalendarRange,
      description: "Every booking record.",
      rows: all,
    },
    {
      id: "confirmed",
      label: "Confirmed",
      icon: CalendarCheck,
      description: "Confirmed bookings not yet checked in.",
      rows: all.filter((b) => b.status === "CONFIRMED"),
    },
    {
      id: "in",
      label: "Checked in",
      icon: DoorOpen,
      description: "Guests currently checked in.",
      rows: all.filter((b) => b.status === "CHECKED_IN"),
    },
    {
      id: "extended",
      label: "Extended",
      icon: CalendarClock,
      description:
        "Bookings in EXTENDED status (check-out moved later). A guest extended after check-in also appears here; see Checked in date in the booking.",
      rows: all.filter((b) => b.status === "EXTENDED"),
    },
    {
      id: "out",
      label: "Checked out",
      icon: LogOut,
      description: "Completed stays.",
      rows: all.filter((b) => b.status === "CHECKED_OUT"),
    },
    {
      id: "cancelled",
      label: "Cancelled",
      icon: CircleX,
      description: "Cancelled bookings (capacity released).",
      rows: all.filter((b) => b.status === "CANCELLED"),
    },
  ];

  return (
    <section className="ops-x-page" aria-labelledby="bookings-title">
      <OpsHeader
        title="Bookings"
        description="Reservations confirmed from customer-accepted quotations. Active bookings hold room capacity."
        actions={
          <Button onClick={() => void openConfirm()}>
            <Plus size={16} /> Confirm booking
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

      {!bookings ? (
        <LoadState error={loadError} onRetry={load} label="bookings" />
      ) : (
        <>
          <KpiGrid kpis={kpis} columns={columns} rowKey={(b) => b.id} />
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Booking, guest, phone, property or room"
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
            noun="bookings"
          >
            <OpsSelect
              label="Status"
              allLabel="All statuses"
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUSES.map((s) => ({ value: s, label: STATUS_META[s]!.label }))}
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
            label="Bookings"
            columns={tableColumns}
            rows={filtered}
            rowKey={(b) => b.id}
            empty={
              all.length
                ? "No bookings match these filters."
                : "No bookings yet. Confirm one from a customer-accepted quotation."
            }
          />
        </>
      )}

      {/* Confirm booking from accepted quote */}
      <OpsDialog
        open={confirmTarget}
        onClose={() => setConfirmTarget(false)}
        wide
        icon={CalendarCheck}
        title="Confirm booking"
        description="Only quotations the customer accepted themselves, that are unexpired and not yet booked, are eligible."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmTarget(false)}>
              Cancel
            </Button>
            <Button
              disabled={!selectedQuote || busy === "confirm"}
              onClick={() => void doConfirm()}
            >
              {busy === "confirm" ? "Confirming…" : "Confirm booking"}
            </Button>
          </>
        }
      >
        <SelectTable
          rows={acceptedQuotes}
          columns={quoteColumns}
          rowKey={(q) => q.id}
          selectedId={selectedQuoteId}
          onSelect={(id) => {
            setSelectedQuoteId(id);
            setDialogError("");
          }}
          loading={quoteLoading}
          error={quoteError}
          onRetry={() => void loadEligibleQuotes()}
          noun="quotations"
          emptyText="No quotation is customer-accepted, unexpired and not yet booked. Legacy staff-accepted quotations remain blocked."
        />
        {selectedQuote && (
          <div className="ops-x-sections">
            <DetailSection
              title="Customer & stay"
              icon={User}
              rows={[
                ["Customer", selectedQuote.customerName ?? "Customer unavailable"],
                ["Contact", selectedQuote.customerPhone ?? selectedQuote.customerEmail ?? "—"],
                ["Property", selectedQuote.propertyName ?? "Property unavailable"],
                [
                  "Room",
                  `${selectedQuote.unitName ?? "Room unavailable"} · ${roomLabel(selectedQuote.accommodation) ?? "Unknown"}`,
                ],
                [
                  "Stay",
                  `${fmtDate(selectedQuote.checkIn)} → ${fmtDate(selectedQuote.checkOut)} · ${selectedQuote.pricing.nights} night(s)`,
                ],
                ["Guests / reserved places", `${selectedQuote.guests} / ${selectedQuote.quantity}`],
                ["Customer acceptance", "Verified"],
              ]}
            />
            <DetailSection
              title="Pricing"
              icon={IndianRupee}
              rows={[
                ["Rent", inr(selectedQuote.pricing.rentPaise)],
                ["Discount", `−${inr(selectedQuote.pricing.discountPaise)}`],
                ["Security deposit", inr(selectedQuote.pricing.depositTotal)],
                ["Total", <strong key="t">{inr(selectedQuote.pricing.grandTotal)}</strong>],
              ]}
            />
          </div>
        )}
        {dialogError && confirmTarget && (
          <p role="alert" className="ops-x-alert">
            {dialogError}
          </p>
        )}
      </OpsDialog>

      {/* Cancel */}
      <OpsDialog
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        icon={Ban}
        title={`Cancel booking ${cancelTarget?.number ?? ""}`}
        description={
          cancelTarget
            ? `${cancelTarget.guestName} · ${fmtDate(cancelTarget.checkIn)} → ${fmtDate(cancelTarget.checkOut)}. Cancelling releases the reserved capacity.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Back
            </Button>
            <Button
              variant="destructive"
              disabled={!cancelReason || busy === "cancel"}
              onClick={() => void doCancel()}
            >
              {busy === "cancel" ? "Cancelling…" : "Cancel booking"}
            </Button>
          </>
        }
      >
        <FormField label="Reason (required)">
          <Input
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Why is this booking cancelled?"
          />
        </FormField>
        {dialogError && cancelTarget && (
          <p role="alert" className="ops-x-alert">
            {dialogError}
          </p>
        )}
      </OpsDialog>

      {/* Extend */}
      <OpsDialog
        open={!!extendTarget}
        onClose={() => setExtendTarget(null)}
        icon={CalendarPlus}
        title={`Extend booking ${extendTarget?.number ?? ""}`}
        description={
          extendTarget
            ? `Current check-out: ${fmtDate(extendTarget.checkOut)}. The room must be available for the added nights.`
            : undefined
        }
        footer={
          extendTarget && (
            <>
              <Button variant="outline" onClick={() => setExtendTarget(null)}>
                Back
              </Button>
              <Button
                disabled={!extendDate || extendDate <= extendTarget.checkOut || busy === "extend"}
                onClick={() => void doExtend()}
              >
                {busy === "extend" ? "Extending…" : "Extend"}
              </Button>
            </>
          )
        }
      >
        {extendTarget && (
          <FormField label="New check-out">
            <Input
              type="date"
              value={extendDate}
              onChange={(e) => setExtendDate(e.target.value)}
              min={extendTarget.checkOut}
            />
          </FormField>
        )}
        {dialogError && extendTarget && (
          <p role="alert" className="ops-x-alert">
            {dialogError}
          </p>
        )}
      </OpsDialog>

      {/* Detail */}
      <OpsDialog
        open={!!detail}
        onClose={() => setDetail(null)}
        wide
        icon={CalendarRange}
        title={detail?.number ?? ""}
        description={
          detail
            ? `${detail.guestName} · ${detail.propertyName ?? "Property unavailable"}`
            : undefined
        }
        footer={
          detail && (
            <>
              {canCheckIn(detail) && (
                <Button disabled={busy === detail.id} onClick={() => void runAction(detail, "in")}>
                  <LogIn size={16} /> Check in
                </Button>
              )}
              {detail.status === "CHECKED_IN" && (
                <Button disabled={busy === detail.id} onClick={() => void runAction(detail, "out")}>
                  <LogOut size={16} /> Check out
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
                  value: <BookingStatus status={detail.status} checkedInAt={detail.checkedInAt} />,
                  text: true,
                },
                { icon: IndianRupee, label: "Total", value: inr(detail.pricing.grandTotal) },
                {
                  icon: Moon,
                  label: "Nights",
                  value: nightsBetween(detail.checkIn, detail.checkOut),
                },
              ]}
            />
            <div className="ops-x-sections">
              <DetailSection
                title="Guest"
                icon={User}
                rows={[
                  ["Name", detail.guestName],
                  ["Phone", detail.guestPhone],
                  ["Guests", detail.guests],
                  ["Places reserved", detail.quantity],
                ]}
              />
              <DetailSection
                title="Stay"
                icon={BedDouble}
                rows={[
                  ["Property", detail.propertyName ?? "Property unavailable"],
                  ["Room", detail.unitName ?? "Room unavailable"],
                  ["Accommodation", roomLabel(detail.accommodation) ?? "—"],
                  ["Check-in", fmtDate(detail.checkIn)],
                  ["Check-out", fmtDate(detail.checkOut)],
                  detail.originalCheckOut
                    ? ["Original check-out", fmtDate(detail.originalCheckOut)]
                    : null,
                ]}
              />
              <DetailSection
                title="Pricing"
                icon={IndianRupee}
                rows={[
                  ["Daily rate", inr(detail.pricing.nightlyPaise)],
                  ["Rent", inr(detail.pricing.rentPaise)],
                  ["Discount", `−${inr(detail.pricing.discountPaise)}`],
                  ["Security deposit", inr(detail.pricing.depositTotal)],
                  ["Total", <strong key="t">{inr(detail.pricing.grandTotal)}</strong>],
                ]}
              />
              <DetailSection
                title="Lifecycle"
                icon={History}
                rows={[
                  ["Booked", fmtDate(detail.createdAt, true)],
                  ["Checked in", fmtDate(detail.checkedInAt, true)],
                  ["Checked out", fmtDate(detail.checkedOutAt, true)],
                  detail.cancelledAt ? ["Cancelled", fmtDate(detail.cancelledAt, true)] : null,
                  detail.statusReason ? ["Reason", detail.statusReason] : null,
                ]}
              />
            </div>
          </>
        )}
      </OpsDialog>
    </section>
  );
}
