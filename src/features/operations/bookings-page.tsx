import { useEffect, useState } from "react";
import { Check, LogIn, LogOut, X, Ban, CalendarPlus, Eye, Plus } from "lucide-react";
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

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [detail, setDetail] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [extendTarget, setExtendTarget] = useState<Booking | null>(null);
  const [extendDate, setExtendDate] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(false);
  const [acceptedQuotes, setAcceptedQuotes] = useState<Quote[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState("");
  const [quoteSearch, setQuoteSearch] = useState("");
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const load = () => {
    setLoading(true);
    fetchBookings(statusFilter ? { status: statusFilter } : undefined)
      .then((r) => setBookings(r.bookings))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [statusFilter]);

  const openConfirm = async () => {
    setConfirmTarget(true);
    setQuoteLoading(true); setQuoteError("");
    try {
      const r = await fetchQuotes({ status: "ACCEPTED" });
      setAcceptedQuotes(r.quotes);
    } catch (e) { setQuoteError(e instanceof Error ? e.message : "Unable to load accepted quotations"); }
    finally { setQuoteLoading(false); }
  };

  const doConfirm = async () => {
    if (!selectedQuoteId) return;
    try {
      await confirmBooking(selectedQuoteId);
      setConfirmTarget(false);
      setSelectedQuoteId("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const selectedQuote = acceptedQuotes.find((q) => q.id === selectedQuoteId);
  const visibleQuotes = acceptedQuotes.filter((q) => `${q.number} ${q.customerName ?? ""} ${q.propertyName ?? ""} ${q.unitName ?? ""}`.toLowerCase().includes(quoteSearch.toLowerCase()));

  const doCheckIn = async (id: string) => {
    try { await checkInBooking(id); load(); } catch (e: any) { setError(e.message); }
  };

  const doCheckOut = async (id: string) => {
    try { await checkOutBooking(id); load(); } catch (e: any) { setError(e.message); }
  };

  const doCancel = async () => {
    if (!cancelTarget) return;
    try {
      await cancelBooking(cancelTarget.id, cancelReason, cancelTarget.updatedAt);
      setCancelTarget(null);
      setCancelReason("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const doExtend = async () => {
    if (!extendTarget || !extendDate) return;
    try {
      await extendBooking(extendTarget.id, extendDate, extendTarget.updatedAt);
      setExtendTarget(null);
      setExtendDate("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (loading && !bookings.length) return <p className="p-4">Loading bookings…</p>;

  return (
    <>
      <div className="ops-page-head">
        <div>
          <small className="ops-eyebrow">BOOKINGS</small>
          <h1>Bookings</h1>
        </div>
        <Button onClick={openConfirm}><Plus size={16} /> Confirm booking</Button>
      </div>

      {error && <p className="text-destructive text-sm px-1">{error}</p>}

      <div className="ops-toolbar">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {["CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "EXTENDED"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {bookings.length ? (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead><tr><th>Number</th><th>Guest</th><th>Dates</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.number}</strong></td>
                  <td>{b.guestName}<br /><small>{b.propertyName ?? "Property unavailable"} · {b.unitName ?? "Room unavailable"}</small></td>
                  <td>{b.checkIn} → {b.checkOut}</td>
                  <td>{inr(b.pricing.grandTotal)}</td>
                  <td><span className={`ops-badge ops-badge-${b.status.toLowerCase()}`}>{b.status}</span></td>
                  <td style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap" }}>
                    <Button variant="ghost" size="sm" onClick={() => setDetail(b)}><Eye size={14} /></Button>
                    {(b.status === "CONFIRMED" || b.status === "EXTENDED") && (
                      <Button variant="ghost" size="sm" onClick={() => doCheckIn(b.id)} title="Check in"><LogIn size={14} /></Button>
                    )}
                    {b.status === "CHECKED_IN" && (
                      <Button variant="ghost" size="sm" onClick={() => doCheckOut(b.id)} title="Check out"><LogOut size={14} /></Button>
                    )}
                    {(b.status === "CONFIRMED" || b.status === "CHECKED_IN" || b.status === "EXTENDED") && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => { setExtendTarget(b); setExtendDate(""); }} title="Extend"><CalendarPlus size={14} /></Button>
                        <Button variant="ghost" size="sm" onClick={() => { setCancelTarget(b); setCancelReason(""); }} title="Cancel"><Ban size={14} /></Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-muted-foreground p-4">No bookings found.</p>
      )}

      {/* Confirm booking from accepted quote */}
      {confirmTarget && (
        <div className="ops-modal-overlay" onClick={() => setConfirmTarget(false)}>
          <div className="ops-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Confirm booking from accepted quotation</h2>
            <Input placeholder="Search quotation, customer, property or room" value={quoteSearch} onChange={(e) => setQuoteSearch(e.target.value)} />
            <select value={selectedQuoteId} onChange={(e) => setSelectedQuoteId(e.target.value)} style={{ width: "100%", marginTop: "0.5rem" }}>
              <option value="">{quoteLoading ? "Loading…" : visibleQuotes.length ? "Select accepted quotation" : "No eligible accepted quotations"}</option>
              {visibleQuotes.map((q) => (
                <option key={q.id} value={q.id}>{q.number} · {q.customerName ?? "Customer unavailable"} · {q.propertyName ?? "Property unavailable"} · {q.unitName ?? "Room unavailable"} · {inr(q.pricing.grandTotal)}</option>
              ))}
            </select>
            {quoteLoading && <p role="status" className="text-sm">Loading eligible quotations…</p>}
            {quoteError && <p role="alert" className="text-sm text-destructive">Unable to load eligible quotations: {quoteError}</p>}
            {!quoteLoading && !quoteError && !visibleQuotes.length && <p className="text-sm text-muted-foreground">No quotation is explicitly customer-accepted, unexpired and unused. Legacy staff-accepted quotations remain blocked.</p>}
            {selectedQuote && <div className="grid grid-cols-[minmax(10rem,auto)_1fr] gap-x-4 gap-y-2 rounded border p-3 mt-3 text-sm"><div>Customer</div><strong>{selectedQuote.customerName}<small className="block font-normal text-muted-foreground">{selectedQuote.customerEmail ?? selectedQuote.customerPhone ?? ""}</small></strong><div>Property</div><strong>{selectedQuote.propertyName}</strong><div>Room / accommodation</div><strong>{selectedQuote.unitName} · {selectedQuote.accommodation ?? "Unknown"}</strong><div>Stay</div><strong>{selectedQuote.checkIn} → {selectedQuote.checkOut} · {selectedQuote.pricing.nights} nights</strong><div>Guests / reserved capacity</div><strong>{selectedQuote.guests} / {selectedQuote.quantity}</strong><div>Rent</div><strong>{inr(selectedQuote.pricing.rentPaise)}</strong><div>Discount</div><strong>−{inr(selectedQuote.pricing.discountPaise)}</strong><div>Deposit</div><strong>{inr(selectedQuote.pricing.depositTotal)}</strong><div className="rounded bg-primary/10 px-2 py-1 font-semibold">Total</div><strong className="rounded bg-primary/10 px-2 py-1 text-lg">{inr(selectedQuote.pricing.grandTotal)}</strong><div>Customer acceptance</div><strong>Verified</strong></div>}
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setConfirmTarget(false)}>Cancel</Button>
              <Button disabled={!selectedQuoteId} onClick={doConfirm}>Confirm booking</Button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel dialog */}
      {cancelTarget && (
        <div className="ops-modal-overlay" onClick={() => setCancelTarget(null)}>
          <div className="ops-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Cancel booking {cancelTarget.number}</h2>
            <label>Reason<Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} /></label>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setCancelTarget(null)}>Back</Button>
              <Button variant="destructive" disabled={!cancelReason} onClick={doCancel}>Cancel booking</Button>
            </div>
          </div>
        </div>
      )}

      {/* Extend dialog */}
      {extendTarget && (
        <div className="ops-modal-overlay" onClick={() => setExtendTarget(null)}>
          <div className="ops-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Extend booking {extendTarget.number}</h2>
            <p className="text-sm text-muted-foreground">Current check-out: {extendTarget.checkOut}</p>
            <label>New check-out<Input type="date" value={extendDate} onChange={(e) => setExtendDate(e.target.value)} min={extendTarget.checkOut} /></label>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setExtendTarget(null)}>Back</Button>
              <Button disabled={!extendDate || extendDate <= extendTarget.checkOut} onClick={doExtend}>Extend</Button>
            </div>
          </div>
        </div>
      )}

      {/* Detail dialog */}
      {detail && (
        <div className="ops-modal-overlay" onClick={() => setDetail(null)}>
          <div className="ops-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{detail.number}</h2>
            <div className="ops-detail-grid">
              <div><span>Status</span><strong>{detail.status}</strong></div>
              <div><span>Guest</span><strong>{detail.guestName}</strong></div>
              <div><span>Phone</span><strong>{detail.guestPhone}</strong></div>
              <div><span>Check-in</span><strong>{detail.checkIn}</strong></div>
              <div><span>Check-out</span><strong>{detail.checkOut}</strong></div>
              {detail.originalCheckOut && <div><span>Original check-out</span><strong>{detail.originalCheckOut}</strong></div>}
              <div><span>Guests</span><strong>{detail.guests}</strong></div>
              <div><span>Quantity</span><strong>{detail.quantity}</strong></div>
              <div><span>Rent</span><strong>{inr(detail.pricing.rentPaise)}</strong></div>
              <div><span>Deposit</span><strong>{inr(detail.pricing.depositTotal)}</strong></div>
              <div><span>Grand total</span><strong>{inr(detail.pricing.grandTotal)}</strong></div>
              {detail.statusReason && <div style={{ gridColumn: "1 / -1" }}><span>Reason</span><p>{detail.statusReason}</p></div>}
            </div>
            <Button variant="ghost" onClick={() => setDetail(null)} className="mt-4">Close</Button>
          </div>
        </div>
      )}
    </>
  );
}
