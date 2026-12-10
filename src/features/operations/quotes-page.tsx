import { useEffect, useState } from "react";
import { Check, FileText, Pencil, Send, X, ArrowRight, Plus, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchQuotes,
  createQuote,
  updateQuote,
  transitionQuote,
  calculatePrice,
  type Quote,
  type PriceCalcResult,
  type PricingSnapshot,
} from "./quotes-api";
import { fetchEnquiries, fetchInventory, inventoryPath, type AdminEnquiry, type InventoryUnit } from "./api";
import type { RoomOption } from "@/features/admin/properties-api";

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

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

export function QuotesPage() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [draft, setDraft] = useState<DraftQuote | null>(null);
  const [calc, setCalc] = useState<PriceCalcResult | null>(null);
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<Quote | null>(null);
  const [inventory, setInventory] = useState<InventoryUnit[]>([]);
  const [roomSearch, setRoomSearch] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [roomError, setRoomError] = useState("");

  const load = () => {
    setLoading(true);
    fetchQuotes(statusFilter ? { status: statusFilter } : undefined)
      .then((r) => setQuotes(r.quotes))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [statusFilter]);
  useEffect(() => { fetchEnquiries({}).then((r) => setEnquiries(r.enquiries)).catch(() => {}); }, []);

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
  };

  const doCalc = async () => {
    if (!draft?.unitId || !draft.checkIn || !draft.checkOut) return;
    try {
      const r = await calculatePrice({ unitId: draft.unitId, checkIn: draft.checkIn, checkOut: draft.checkOut, quantity: draft.quantity });
      setCalc(r);
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (!draft?.propertyId || !draft.checkIn || !draft.checkOut) { setInventory([]); return; }
    setLoadingRooms(true);
    setRoomError("");
    fetchInventory(inventoryPath("admin", { propertyId: draft.propertyId, from: draft.checkIn, days: Math.max(1, Math.min(60, Math.ceil((new Date(draft.checkOut).getTime() - new Date(draft.checkIn).getTime()) / 86400000))) }))
      .then((r) => setInventory(r.units)).catch((e) => { setInventory([]); setRoomError(e instanceof Error ? e.message : "Unable to load rooms"); }).finally(() => setLoadingRooms(false));
  }, [draft?.propertyId, draft?.checkIn, draft?.checkOut]);

  useEffect(() => {
    if (draft?.unitId && draft.checkIn && draft.checkOut) void doCalc();
  }, [draft?.unitId, draft?.checkIn, draft?.checkOut, draft?.quantity]);

  const eligibleRooms = draft ? inventory.filter((unit) =>
    unit.isActive && unit.monthlyRent != null && unit.dailyRate != null &&
    (!draft.accommodation || unit.roomOption === draft.accommodation) &&
    unit.capacity >= draft.guests && unit.calendar.every((cell) => cell.availableQuantity >= draft.quantity) &&
    unit.name.toLowerCase().includes(roomSearch.toLowerCase()),
  ) : [];

  useEffect(() => {
    if (draft?.unitId && inventory.length && !eligibleRooms.some((unit) => unit.id === draft.unitId)) {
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
        lines: [{ label: `Stay rent · ${calc.basis}`, unitPaise: calc.nightlyPaise, quantity: calc.nights * calc.quantity, taxBps: 0, inclusive: false }],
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
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const transition = async (id: string, status: string) => {
    try {
      await transitionQuote(id, status);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (loading && !quotes.length) return <p className="p-4">Loading quotations…</p>;

  return (
    <>
      <div className="ops-page-head">
        <div>
          <small className="ops-eyebrow">QUOTATIONS</small>
          <h1>Quotations</h1>
        </div>
        <Button onClick={beginDraft}><Plus size={16} /> New quotation</Button>
      </div>

      {error && <p className="text-destructive text-sm px-1">{error}</p>}

      <div className="ops-toolbar">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {["DRAFT", "ISSUED", "ACCEPTED", "REJECTED", "CANCELLED", "EXPIRED", "SUPERSEDED"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {quotes.length ? (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead><tr><th>Number</th><th>Customer / enquiry</th><th>Dates</th><th>Amount</th><th>Status</th><th>Valid until</th><th>Actions</th></tr></thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.id}>
                  <td><strong>{q.number}</strong><br /><small>v{q.version}</small></td>
                  <td><strong>{enquiries.find((enquiry) => enquiry.id === q.enquiryId)?.guestName ?? "Customer unavailable"}</strong><br /><small>{enquiries.find((enquiry) => enquiry.id === q.enquiryId)?.guestEmail ?? "Customer contact unavailable"}</small></td>
                  <td>{q.checkIn} → {q.checkOut}</td>
                  <td>{inr(q.pricing.grandTotal)}</td>
                  <td><span className={`ops-badge ops-badge-${q.status.toLowerCase()}`}>{q.status}</span></td>
                  <td>{q.validUntil}</td>
                  <td style={{ display: "flex", gap: "0.25rem" }}>
                    <Button variant="ghost" size="sm" onClick={() => setDetail(q)}><Eye size={14} /></Button>
                    {q.status === "DRAFT" && (
                      <Button title="Issue quotation to customer" aria-label="Issue quotation to customer" variant="ghost" size="sm" onClick={() => transition(q.id, "ISSUED")}><Send size={14} /></Button>
                    )}
                    {q.status === "ISSUED" && <span title="Customer decision required" className="text-xs text-muted-foreground">Awaiting customer</span>}
                    {(q.status === "DRAFT" || q.status === "ISSUED") && (
                      <Button title="Cancel quotation" aria-label="Cancel quotation" variant="ghost" size="sm" onClick={() => transition(q.id, "CANCELLED")}><X size={14} /></Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-muted-foreground p-4">No quotations found.</p>
      )}

      {/* Draft dialog */}
      {draft && (
        <div className="ops-modal-overlay" onClick={() => setDraft(null)}>
          <div className="ops-modal" onClick={(e) => e.stopPropagation()}>
            <h2>New quotation</h2>
            <div className="ops-form-grid">
              <label>
                Enquiry
                <select value={draft.enquiryId} onChange={(e) => {
                  const eq = enquiries.find((en) => en.id === e.target.value);
                  setDraft({
                    ...draft,
                    enquiryId: e.target.value,
                    propertyId: eq?.propertyId ?? draft.propertyId,
                    customerId: eq?.customerId ?? null,
                    checkIn: eq?.checkIn ?? draft.checkIn,
                    checkOut: eq?.checkOut ?? draft.checkOut,
                    guests: eq?.guests ?? draft.guests,
                    accommodation: eq?.roomOption ?? null,
                    unitId: "",
                  });
                }}>
                  <option value="">Select enquiry</option>
                  {enquiries.filter((e) => !["LOST", "CHECKED_OUT"].includes(e.stage)).map((e) => (
                    <option key={e.id} value={e.id}>{e.guestName} — {e.property?.name ?? e.preferredArea}</option>
                  ))}
                </select>
              </label>
              <label>Property<Input value={enquiries.find((e) => e.id === draft.enquiryId)?.property?.name ?? "Select an enquiry"} readOnly /></label>
              <label>Accommodation<select value={draft.accommodation ?? ""} onChange={(e) => setDraft({ ...draft, accommodation: (e.target.value || null) as RoomOption | null, unitId: "" })}><option value="">Any accommodation</option>{Array.from(new Set([...(draft.accommodation ? [draft.accommodation] : []), ...inventory.map((unit) => unit.roomOption)])).map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
              <label>Check-in<Input type="date" value={draft.checkIn} onChange={(e) => setDraft({ ...draft, checkIn: e.target.value })} /></label>
              <label>Check-out<Input type="date" value={draft.checkOut} onChange={(e) => setDraft({ ...draft, checkOut: e.target.value })} /></label>
              <label>Guests<Input type="number" min={1} value={draft.guests} onChange={(e) => setDraft({ ...draft, guests: +e.target.value })} /></label>
              <label>Quantity<Input type="number" min={1} value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: +e.target.value })} /></label>
              <label>Valid until<Input type="date" value={draft.validUntil} onChange={(e) => setDraft({ ...draft, validUntil: e.target.value })} /></label>
              <label>Discount (INR)<Input type="number" min={0} step="0.01" value={draft.discountPaise / 100 || ""} onChange={(e) => setDraft({ ...draft, discountPaise: Math.round(Number(e.target.value || 0) * 100) })} /></label>
              <label className="md:col-span-2">Room search<Input value={roomSearch} onChange={(e) => setRoomSearch(e.target.value)} placeholder="Search eligible rooms" /></label>
              <label className="md:col-span-2">Room<select value={draft.unitId} onChange={(e) => setDraft({ ...draft, unitId: e.target.value })} disabled={!draft.propertyId || loadingRooms || Boolean(roomError)}><option value="">{loadingRooms ? "Loading available rooms…" : roomError ? "Room availability unavailable" : eligibleRooms.length ? "Select eligible room" : "No rooms match the current criteria"}</option>{eligibleRooms.map((unit) => <option key={unit.id} value={unit.id}>{unit.name} · {unit.calendar[0]?.availableQuantity ?? unit.capacity}/{unit.capacity} available · ₹{(unit.monthlyRent! / 100).toFixed(2)}/month · ₹{(unit.dailyRate! / 100).toFixed(2)}/day</option>)}</select></label>
              <label>Terms<Textarea value={draft.terms} onChange={(e) => setDraft({ ...draft, terms: e.target.value })} /></label>
            </div>
            {roomError ? <p role="alert" className="text-sm text-destructive">Unable to load room availability: {roomError}</p> : !loadingRooms && draft.propertyId && draft.checkIn && draft.checkOut && !eligibleRooms.length && <p className="text-sm text-muted-foreground">No available priced rooms match {draft.accommodation ?? "the selected"} accommodation, {draft.guests} guest(s), quantity {draft.quantity}, and the requested dates. Adjust dates, guests, quantity or accommodation.</p>}
            <div style={{ display: "grid", gap: "0.25rem", marginTop: "1rem" }}>
              {calc && <><span className="text-sm">Stay: {calc.nights} night(s) × {calc.quantity} · Daily rate: {inr(calc.nightlyPaise)}</span><span className="text-sm">Rent: {inr(calc.rentPaise)} · Discount: −{inr(draft.discountPaise)} · Deposit: {inr(calc.depositTotal)}</span><strong>Quotation total: {inr(calc.rentPaise - draft.discountPaise + calc.depositTotal)}</strong></>}
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
              <Button disabled={!calc || saving} onClick={saveDraft}>{saving ? "Saving…" : "Create draft"}</Button>
            </div>
          </div>
        </div>
      )}

      {/* Detail dialog */}
      {detail && (
        <div className="ops-modal-overlay" onClick={() => setDetail(null)}>
          <div className="ops-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{detail.number} — v{detail.version}</h2>
            <div className="ops-detail-grid">
              <div><span>Status</span><strong>{detail.status}</strong></div>
              <div><span>Check-in</span><strong>{detail.checkIn}</strong></div>
              <div><span>Check-out</span><strong>{detail.checkOut}</strong></div>
              <div><span>Guests</span><strong>{detail.guests}</strong></div>
              <div><span>Quantity</span><strong>{detail.quantity}</strong></div>
              <div><span>Rent</span><strong>{inr(detail.pricing.rentPaise)}</strong></div>
              <div><span>Discount</span><strong>{inr(detail.pricing.discountPaise)}</strong></div>
              <div><span>Deposit</span><strong>{inr(detail.pricing.depositTotal)}</strong></div>
              <div><span>Grand total</span><strong>{inr(detail.pricing.grandTotal)}</strong></div>
              <div><span>Valid until</span><strong>{detail.validUntil}</strong></div>
              {detail.terms && <div style={{ gridColumn: "1 / -1" }}><span>Terms</span><p>{detail.terms}</p></div>}
            </div>
            <Button variant="ghost" onClick={() => setDetail(null)} className="mt-4">Close</Button>
          </div>
        </div>
      )}
    </>
  );
}
