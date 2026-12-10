import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Building2, CalendarDays, Inbox, FileText, KeyRound, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchDashboard, fetchRevenueReport, type DashboardMetrics } from "./dashboard-api";
import { fetchInvoices, createInvoice, issueInvoice, fetchPayments, recordPayment, recordRefund, paymentIdempotencyKey, type Invoice, type LedgerEntry } from "./invoices-api";
import { fetchBookings, type Booking } from "./bookings-api";
import { Input } from "@/components/ui/input";

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export function AdminDashboardPage() {
  const [data, setData] = useState<DashboardMetrics | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchDashboard().then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="text-destructive p-4">{error}</p>;
  if (!data) return <p className="p-4">Loading dashboard…</p>;

  const sections = [
    {
      title: "Properties & Capacity",
      icon: Building2,
      metrics: [
        { label: "Properties", value: data.properties },
        { label: "Published", value: data.publishedProperties },
        { label: "Rooms / beds", value: data.units },
        { label: "Total capacity", value: data.totalCapacity },
        { label: "Available", value: data.availableCapacity },
        { label: "Occupied", value: data.occupiedCapacity },
        { label: "Occupancy", value: `${data.occupancyPercent}%` },
      ],
    },
    {
      title: "Enquiries",
      icon: Inbox,
      metrics: [
        { label: "Total", value: data.enquiries },
        { label: "New", value: data.newEnquiries },
        { label: "Follow-up due", value: data.followUpDue },
      ],
    },
    {
      title: "Quotations",
      icon: FileText,
      metrics: [
        { label: "Total", value: data.quotes },
        { label: "Issued", value: data.issuedQuotes },
      ],
    },
    {
      title: "Bookings",
      icon: KeyRound,
      metrics: [
        { label: "Total", value: data.bookings },
        { label: "Confirmed", value: data.confirmedBookings },
        { label: "Checked in", value: data.checkedIn },
        { label: "Today check-ins", value: data.upcomingCheckIns },
        { label: "Today check-outs", value: data.upcomingCheckOuts },
        { label: "Cancelled", value: data.cancelledBookings },
        { label: "Completed", value: data.completedBookings },
      ],
    },
    {
      title: "Finance",
      icon: DollarSign,
      metrics: [
        { label: "Invoices", value: data.invoices },
        { label: "Collected", value: inr(data.collectedPaise) },
        { label: "Refunded", value: inr(data.refundedPaise) },
        { label: "Outstanding", value: inr(data.outstandingPaise) },
      ],
    },
  ];

  return (
    <>
      <div className="ops-page-head">
        <div>
          <small className="ops-eyebrow">OPERATIONS DASHBOARD</small>
          <h1>Overview</h1>
          <p className="text-muted-foreground text-sm">Live metrics from actual records.</p>
        </div>
        <Button asChild>
          <Link to="/admin/enquiries">
            Open inbox <ArrowRight />
          </Link>
        </Button>
      </div>

      <div className="ops-overview-grid" style={{ gap: "1rem" }}>
        {sections.map((s) => (
          <section key={s.title} className="ops-card">
            <div className="ops-section-head">
              <h2 style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <s.icon size={18} />
                {s.title}
              </h2>
            </div>
            <div className="ops-metrics">
              {s.metrics.map((m) => (
                <div key={m.label}>
                  <span>{m.label}</span>
                  <strong>{m.value}</strong>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="ops-overview-grid" style={{ marginTop: "1rem" }}>
        <section className="ops-card">
          <h2 className="ops-section-title">Today's movement</h2>
          <div className="ops-metrics">
            <div>
              <span>Check-ins today</span>
              <strong>{data.upcomingCheckIns}</strong>
            </div>
            <div>
              <span>Check-outs today</span>
              <strong>{data.upcomingCheckOuts}</strong>
            </div>
          </div>
        </section>
        <section className="ops-card">
          <h2 className="ops-section-title">Quick links</h2>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", padding: "0.5rem 0" }}>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/quotes">Quotations</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/bookings">Bookings</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/invoices">Invoices</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/reports">Reports</Link>
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}

export function ActualInvoicesPage() {
  const [rows, setRows] = useState<Invoice[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState("");
  const [selectedBooking, setSelectedBooking] = useState(""); const [search, setSearch] = useState(""); const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null); const [amount, setAmount] = useState(""); const [refundKind, setRefundKind] = useState<"CHARGE" | "SECURITY_DEPOSIT">("CHARGE"); const [reason, setReason] = useState(""); const [ledger, setLedger] = useState<LedgerEntry[]>([]); const [mode, setMode] = useState<"payment" | "refund">("payment"); const [busy, setBusy] = useState(false);
  const load = () => Promise.all([fetchInvoices(), fetchBookings()]).then(([i, b]) => { setRows(i.invoices); setBookings(b.bookings); }).catch((e) => setError(e.message));
  useEffect(() => { void load(); }, []);
  const eligible = bookings.filter((b) => ["CONFIRMED", "CHECKED_IN", "EXTENDED", "CHECKED_OUT"].includes(b.status) && !rows?.some((i) => i.bookingId === b.id) && `${b.number} ${b.guestName} ${b.propertyName ?? ""} ${b.unitName ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const selected = bookings.find((b) => b.id === selectedBooking);
  const generate = async () => { if (!selected) return; setBusy(true); try { const created = await createInvoice(selected.id); await issueInvoice(created.invoice.id); setSelectedBooking(""); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Unable to generate invoice"); } finally { setBusy(false); } };
  const openLedger = async (invoice: Invoice, nextMode: "payment" | "refund") => { setSelectedInvoice(invoice); setMode(nextMode); setAmount(""); setRefundKind("CHARGE"); setReason(""); try { setLedger((await fetchPayments(invoice.id)).entries); } catch (e) { setError(e instanceof Error ? e.message : "Unable to load ledger"); } };
  const refundMaximum = selectedInvoice ? (refundKind === "SECURITY_DEPOSIT" ? Math.max(0, (selectedInvoice.pricing.depositTotal ?? 0) - (selectedInvoice.securityRefundedPaise ?? 0)) : Math.max(0, (selectedInvoice.grossCollectedPaise ?? selectedInvoice.paidPaise) - Math.max(0, (selectedInvoice.refundedPaise ?? 0) - (selectedInvoice.securityRefundedPaise ?? 0)))) : 0;
  const saveLedger = async () => { if (!selectedInvoice || !amount) return; if (mode === "refund" && (!reason.trim() || Math.round(Number(amount) * 100) > refundMaximum)) { setError("Select a valid refund type, enter a reason, and stay within the eligible refundable amount."); return; } if (mode === "refund" && !window.confirm(`Confirm ${refundKind === "SECURITY_DEPOSIT" ? "security deposit refund" : "payment reversal"} of ₹${amount}?`)) return; setBusy(true); try { const input = { invoiceId: selectedInvoice.id, idempotencyKey: paymentIdempotencyKey(), amountPaise: Math.round(Number(amount) * 100), ...(mode === "refund" ? { refundKind, notes: reason.trim() } : {}) }; const result = mode === "payment" ? await recordPayment(input) : await recordRefund(input); setLedger((existing) => [result.entry, ...existing]); setSelectedInvoice(null); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Unable to save ledger entry"); } finally { setBusy(false); } };
  if (error) return <p className="text-destructive p-4">{error}</p>;
  if (!rows) return <p className="p-4">Loading invoices…</p>;
  const gross = (i: Invoice) => i.grossCollectedPaise ?? i.paidPaise;
  const refunded = (i: Invoice) => i.refundedPaise;
  const outstanding = (i: Invoice) => i.outstandingPaise ?? Math.max(0, i.pricing.grandTotal - i.paidPaise);
  return <section className="ops-card"><h1>Invoices & payments</h1><p className="text-muted-foreground">Live invoices and ledger actions. Amounts are persisted in integer paise.</p><div className="grid gap-3 rounded border p-3 mt-4"><h2 className="text-base font-semibold">Generate invoice</h2><Input placeholder="Search booking, customer, property or room" value={search} onChange={(e) => setSearch(e.target.value)} /><select value={selectedBooking} onChange={(e) => setSelectedBooking(e.target.value)}><option value="">{eligible.length ? "Select eligible booking" : "No eligible bookings"}</option>{eligible.map((b) => <option key={b.id} value={b.id}>{b.number} · {b.guestName} · {b.propertyName ?? "Property unavailable"} · {b.unitName ?? "Room unavailable"}</option>)}</select>{selected && <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm"><span>Customer</span><strong>{selected.guestName}</strong><span>Booking / stay</span><strong>{selected.number} · {selected.checkIn} → {selected.checkOut}</strong><span>Property / room</span><strong>{selected.propertyName ?? "Property unavailable"} · {selected.unitName ?? "Room unavailable"}</strong><span>Amount</span><strong>{inr(selected.pricing.grandTotal)}</strong></div>}<Button className="w-fit" disabled={!selected || busy} onClick={() => void generate()}>{busy ? "Generating…" : "Generate and issue invoice"}</Button></div><div className="ops-metrics mt-4">{[ ["Invoiced", rows.reduce((s, i) => s + i.pricing.grandTotal, 0)], ["Collected", rows.reduce((s, i) => s + gross(i), 0)], ["Refunded", rows.reduce((s, i) => s + refunded(i), 0)], ["Outstanding", rows.reduce((s, i) => s + outstanding(i), 0)]].map(([label, value]) => <div key={label as string}><span>{label}</span><strong>{inr(value as number)}</strong></div>)}</div><table className="w-full mt-4"><thead><tr><th>Invoice</th><th>Customer / booking</th><th>Status</th><th>Invoiced</th><th>Collected</th><th>Refunded</th><th>Outstanding</th><th>Actions</th></tr></thead><tbody>{rows.map((i) => { const b = bookings.find((booking) => booking.id === i.bookingId); return <tr key={i.id}><td>{i.number}</td><td>{b?.guestName ?? "Customer unavailable"}<br /><small>{b?.number ?? "Booking unavailable"} · {b?.propertyName ?? "Property unavailable"}</small></td><td>{i.status}</td><td>{inr(i.pricing.grandTotal)}</td><td>{inr(gross(i))}</td><td>{inr(refunded(i))}</td><td>{inr(outstanding(i))}</td><td><Button size="sm" variant="outline" onClick={() => void openLedger(i, "payment")}>Payment</Button><Button size="sm" variant="ghost" onClick={() => void openLedger(i, "refund")}>Refund</Button><Button size="sm" variant="ghost" onClick={() => window.print()}>Print</Button></td></tr>; })}</tbody></table>{selectedInvoice && <div className="ops-modal-overlay" onClick={() => setSelectedInvoice(null)}><div className="ops-modal" onClick={(e) => e.stopPropagation()}><h2>Record {mode}</h2><p>{selectedInvoice.number} · current collected {inr(gross(selectedInvoice))}</p>{mode === "refund" && <><label>Refund type<select value={refundKind} onChange={(e) => setRefundKind(e.target.value as "CHARGE" | "SECURITY_DEPOSIT")}><option value="CHARGE">Payment reversal</option><option value="SECURITY_DEPOSIT">Security deposit refund</option></select></label><p className="text-sm text-muted-foreground">Maximum eligible: {inr(refundMaximum)}</p><label>Reason required<Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Refund reason" /></label></>}<label>Amount (INR)<Input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></label><div className="flex justify-end gap-2 mt-3"><Button variant="ghost" onClick={() => setSelectedInvoice(null)}>Cancel</Button><Button disabled={busy || !amount} onClick={() => void saveLedger()}>Save {mode}</Button></div></div></div>}</section>;
}

export function ActualReportsPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchRevenueReport>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { fetchRevenueReport().then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return <p className="text-destructive p-4">{error}</p>;
  if (!data) return <p className="p-4">Loading reports…</p>;
  const csv = () => { const body = ["invoice,property,status,invoiced,paid,refunded", ...data.invoices.map((i: any) => `${i.number},${i.propertyId},${i.status},${i.pricing?.grandTotal ?? 0},${i.paidPaise},${i.refundedPaise}`)].join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" })); a.download = "toliv-revenue-report.csv"; a.click(); URL.revokeObjectURL(a.href); };
  return <section className="ops-card"><div className="flex justify-between"><div><h1>Reports</h1><p>Live revenue report from persisted invoices.</p></div><Button onClick={csv}>Export CSV</Button></div><div className="ops-metrics mt-4"><div><span>Invoiced</span><strong>{inr(data.totalInvoiced)}</strong></div><div><span>Collected</span><strong>{inr(data.totalCollected)}</strong></div><div><span>Refunded</span><strong>{inr(data.totalRefunded)}</strong></div><div><span>Outstanding</span><strong>{inr(data.outstanding)}</strong></div></div></section>;
}
