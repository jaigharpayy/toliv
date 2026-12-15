import { useEffect, useMemo, useState } from "react";
import {
  BedDouble,
  CircleDollarSign,
  FilePlus2,
  Eye,
  History,
  IndianRupee,
  Landmark,
  Printer,
  ReceiptIndianRupee,
  ReceiptText,
  Undo2,
  User,
  Wallet,
  ShieldCheck,
  ClipboardList,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchInvoices,
  createInvoice,
  issueInvoice,
  fetchPayments,
  recordPayment,
  recordRefund,
  paymentIdempotencyKey,
  type Invoice,
  type LedgerEntry,
} from "./invoices-api";
import { fetchBookings, type Booking } from "./bookings-api";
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
  type Column,
  type Kpi,
  type Tone,
} from "./ops-kit";

type Row = Invoice & { chargeRefundedPaise?: number | undefined; booking?: Booking | undefined };

const STATUSES = ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "CANCELLED"] as const;
const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Draft", tone: "muted" },
  ISSUED: { label: "Issued", tone: "info" },
  PARTIALLY_PAID: { label: "Partially paid", tone: "warning" },
  PAID: { label: "Paid", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
};
const SECURITY_MARKER = "SECURITY_DEPOSIT_REFUND";

const gross = (i: Invoice) => i.grossCollectedPaise ?? i.paidPaise;
const refunded = (i: Invoice) => i.refundedPaise;
const depositRefunded = (i: Invoice) => i.securityRefundedPaise ?? 0;
const chargeRefunded = (i: Row) =>
  i.chargeRefundedPaise ?? Math.max(0, i.refundedPaise - depositRefunded(i));
const deposit = (i: Invoice) => i.pricing.depositTotal ?? 0;
const accommodation = (i: Invoice) => Math.max(0, i.pricing.grandTotal - deposit(i));

function InvoiceStatus({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, tone: "neutral" as Tone };
  return <Chip tone={meta.tone}>{meta.label}</Chip>;
}

function ledgerKind(e: LedgerEntry) {
  if (e.type === "PAYMENT") return { label: "Payment", tone: "success" as Tone };
  if (e.type === "REFUND")
    return e.notes?.startsWith(SECURITY_MARKER)
      ? { label: "Deposit refund", tone: "warning" as Tone }
      : { label: "Charge refund", tone: "danger" as Tone };
  return { label: "Credit", tone: "info" as Tone };
}
const ledgerNote = (e: LedgerEntry) =>
  (e.notes ?? "").replace(/^(SECURITY_DEPOSIT_REFUND|CHARGE_REFUND):?\s*/, "") || "—";

export function ActualInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("");
  // generate
  const [generateOpen, setGenerateOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState("");
  // detail + ledger
  const [detail, setDetail] = useState<Row | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[] | null>(null);
  const [ledgerError, setLedgerError] = useState("");
  const [printPending, setPrintPending] = useState(false);
  // payment / refund
  const [ledgerTarget, setLedgerTarget] = useState<Row | null>(null);
  const [mode, setMode] = useState<"payment" | "refund">("payment");
  const [amount, setAmount] = useState("");
  const [refundKind, setRefundKind] = useState<"CHARGE" | "SECURITY_DEPOSIT">("CHARGE");
  const [reason, setReason] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setRefreshing(true);
    setLoadError("");
    // Bookings only add names to invoice rows; without bookings access the invoice list still loads.
    return Promise.all([fetchInvoices(), fetchBookings().catch(() => null)])
      .then(([i, b]) => {
        setInvoices(i.invoices);
        if (b) setBookings(b.bookings);
        return i.invoices;
      })
      .catch((e: unknown) => {
        setLoadError(e instanceof Error ? e.message : "Unable to load invoices");
        return null;
      })
      .finally(() => setRefreshing(false));
  };
  useEffect(() => {
    void load();
  }, []);

  const rows: Row[] = useMemo(
    () =>
      (invoices ?? []).map((i) => ({ ...i, booking: bookings.find((b) => b.id === i.bookingId) })),
    [invoices, bookings],
  );

  // Generate invoice (unchanged rules: confirmed, in-house, extended or completed bookings
  // that have no invoice yet; the API enforces the same one-invoice-per-booking rule).
  const eligible = bookings.filter(
    (b) =>
      ["CONFIRMED", "CHECKED_IN", "EXTENDED", "CHECKED_OUT"].includes(b.status) &&
      !invoices?.some((i) => i.bookingId === b.id),
  );
  const selected = eligible.find((b) => b.id === selectedBooking);
  const openGenerate = async () => {
    setGenerateOpen(true);
    setDialogError("");
    setSelectedBooking("");
    setGenError("");
    setGenLoading(true);
    try {
      // Always re-read both collections so eligibility reflects the latest records.
      const [i, b] = await Promise.all([fetchInvoices(), fetchBookings()]);
      setInvoices(i.invoices);
      setBookings(b.bookings);
    } catch (e) {
      setGenError(e instanceof Error ? e.message : "Unable to load bookings");
    } finally {
      setGenLoading(false);
    }
  };
  const generate = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setDialogError("");
    try {
      const created = await createInvoice(selected.id);
      await issueInvoice(created.invoice.id);
      setSelectedBooking("");
      setGenerateOpen(false);
      await load();
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : "Unable to generate invoice");
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (invoice: Row, print = false) => {
    setDetail(invoice);
    setLedger(null);
    setLedgerError("");
    setPrintPending(print);
    try {
      setLedger((await fetchPayments(invoice.id)).entries);
    } catch (e) {
      setLedgerError(e instanceof Error ? e.message : "Unable to load transactions");
      setLedger([]);
    }
  };

  // Print only the invoice dialog once its transactions have loaded.
  useEffect(() => {
    if (!printPending || !detail || ledger === null) return;
    const t = setTimeout(() => {
      document.documentElement.classList.add("ops-printing");
      const done = () => {
        document.documentElement.classList.remove("ops-printing");
        window.removeEventListener("afterprint", done);
      };
      window.addEventListener("afterprint", done);
      window.print();
      setPrintPending(false);
    }, 150);
    return () => clearTimeout(t);
  }, [printPending, detail, ledger]);

  const openLedger = (invoice: Row, nextMode: "payment" | "refund") => {
    setLedgerTarget(invoice);
    setMode(nextMode);
    setAmount("");
    setRefundKind("CHARGE");
    setReason("");
    setDialogError("");
  };

  // Mirrors the limits the API enforces (payments: total − recorded payments; refunds: the
  // server's eligible balance for the selected refund type).
  const paymentMaximum = ledgerTarget
    ? Math.max(0, ledgerTarget.pricing.grandTotal - ledgerTarget.paidPaise)
    : 0;
  const refundMaximum = ledgerTarget
    ? refundKind === "SECURITY_DEPOSIT"
      ? Math.max(0, (ledgerTarget.collectedDepositPaise ?? 0) - depositRefunded(ledgerTarget))
      : Math.max(0, gross(ledgerTarget) - chargeRefunded(ledgerTarget))
    : 0;
  const amountPaise = Math.round(Number(amount) * 100);

  const saveLedger = async () => {
    if (!ledgerTarget || !amount) return;
    if (!(amountPaise > 0)) {
      setDialogError("Enter an amount greater than zero.");
      return;
    }
    if (mode === "refund" && (!reason.trim() || amountPaise > refundMaximum)) {
      setDialogError(
        "Select a valid refund type, enter a reason, and stay within the eligible refundable amount.",
      );
      return;
    }
    if (
      mode === "refund" &&
      !window.confirm(
        `Confirm ${refundKind === "SECURITY_DEPOSIT" ? "security deposit refund" : "payment reversal"} of ₹${amount}?`,
      )
    )
      return;
    setBusy(true);
    setDialogError("");
    try {
      const input = {
        invoiceId: ledgerTarget.id,
        idempotencyKey: paymentIdempotencyKey(),
        amountPaise,
        ...(mode === "refund" ? { refundKind, notes: reason.trim() } : {}),
      };
      if (mode === "payment") await recordPayment(input);
      else await recordRefund(input);
      const target = ledgerTarget;
      setLedgerTarget(null);
      const fresh = await load();
      if (detail?.id === target.id && fresh) {
        const next = fresh.find((i) => i.id === target.id);
        if (next) void openDetail({ ...next, booking: detail.booking });
      }
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : "Unable to save ledger entry");
    } finally {
      setBusy(false);
    }
  };

  const propertyName = (i: Row) => i.booking?.propertyName ?? "Property unavailable";
  const propertyOptions = useMemo(
    () =>
      Array.from(new Map(rows.map((i) => [i.propertyId, propertyName(i)])).entries())
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [rows],
  );
  const text = (i: Row) =>
    `${i.number} ${i.booking?.number ?? ""} ${i.booking?.guestName ?? ""} ${i.booking?.guestPhone ?? ""} ${propertyName(i)}`.toLowerCase();
  const filtered = rows.filter(
    (i) =>
      (!statusFilter || i.status === statusFilter) &&
      (!propertyFilter || i.propertyId === propertyFilter) &&
      (!search.trim() || text(i).includes(search.trim().toLowerCase())),
  );
  const filtersActive = Boolean(search.trim() || statusFilter || propertyFilter);
  const eligibleColumns: Column<Booking>[] = [
    {
      key: "number",
      label: "Booking",
      text: (b) => b.number,
      render: (b) => <strong>{b.number}</strong>,
    },
    {
      key: "customer",
      label: "Customer",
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
      label: "Property",
      text: (b) => b.propertyName ?? "",
      render: (b) => b.propertyName ?? "Property unavailable",
    },
    {
      key: "room",
      label: "Room",
      text: (b) => b.unitName ?? "",
      render: (b) => b.unitName ?? "Room unavailable",
    },
    {
      key: "stay",
      label: "Stay",
      text: (b) => `${b.checkIn} ${b.checkOut}`,
      render: (b) => (
        <>
          {fmtDate(b.checkIn)} → {fmtDate(b.checkOut)}
          <small>{b.pricing.nights} night(s)</small>
        </>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      text: (b) => inr(b.pricing.grandTotal),
      render: (b) => <strong>{inr(b.pricing.grandTotal)}</strong>,
    },
    {
      key: "status",
      label: "Status",
      text: (b) => b.status,
      render: (b) => (
        <Chip
          tone={
            b.status === "CHECKED_OUT"
              ? "muted"
              : b.status === "CHECKED_IN"
                ? "success"
                : b.status === "EXTENDED"
                  ? "warning"
                  : "info"
          }
        >
          {b.status === "CHECKED_IN"
            ? "Checked in"
            : b.status === "CHECKED_OUT"
              ? "Checked out"
              : b.status === "EXTENDED"
                ? "Extended"
                : "Confirmed"}
        </Chip>
      ),
    },
  ];
  const canCollect = (i: Invoice) => i.status !== "CANCELLED" && i.status !== "DRAFT";

  const columns: Column<Row>[] = [
    {
      key: "number",
      label: "Invoice",
      text: (i) => i.number,
      render: (i) => (
        <>
          <strong>{i.number}</strong>
          <small>Issued {fmtDate(i.issuedAt)}</small>
        </>
      ),
    },
    {
      key: "customer",
      label: "Customer / booking",
      text: (i) => `${i.booking?.guestName ?? ""} ${i.booking?.number ?? ""}`,
      render: (i) => (
        <>
          <strong>{i.booking?.guestName ?? "Customer unavailable"}</strong>
          <small>{i.booking?.number ?? "Booking unavailable"}</small>
        </>
      ),
    },
    {
      key: "property",
      label: "Property",
      text: propertyName,
      render: (i) => (
        <>
          <strong>{propertyName(i)}</strong>
          <small>{i.booking?.unitName ?? "Room unavailable"}</small>
        </>
      ),
    },
    {
      key: "amount",
      label: "Invoiced",
      text: (i) => inr(i.pricing.grandTotal),
      render: (i) => (
        <>
          <strong>{inr(i.pricing.grandTotal)}</strong>
          <small>
            {inr(accommodation(i))} stay · {inr(deposit(i))} deposit
          </small>
        </>
      ),
    },
    {
      key: "collected",
      label: "Collected",
      text: (i) => inr(gross(i)),
      render: (i) => inr(gross(i)),
    },
    {
      key: "refunded",
      label: "Refunded",
      text: (i) => inr(refunded(i)),
      render: (i) => (
        <>
          <strong>{inr(refunded(i))}</strong>
          {refunded(i) > 0 && (
            <small>
              {inr(chargeRefunded(i))} charge · {inr(depositRefunded(i))} deposit
            </small>
          )}
        </>
      ),
    },
    {
      key: "status",
      label: "Status",
      text: (i) => STATUS_META[i.status]?.label ?? i.status,
      render: (i) => <InvoiceStatus status={i.status} />,
    },
  ];
  const tableColumns: Column<Row>[] = [
    ...columns,
    {
      key: "actions",
      label: "Actions",
      render: (i) => (
        <RowActions>
          <IconAction title={`View ${i.number}`} onClick={() => void openDetail(i)}>
            <Eye />
          </IconAction>
          {canCollect(i) && (
            <IconAction title="Record payment" onClick={() => openLedger(i, "payment")}>
              <Wallet />
            </IconAction>
          )}
          {canCollect(i) && (
            <IconAction title="Record refund" onClick={() => openLedger(i, "refund")}>
              <Undo2 />
            </IconAction>
          )}
          <IconAction title={`Print ${i.number}`} onClick={() => void openDetail(i, true)}>
            <Printer />
          </IconAction>
        </RowActions>
      ),
    },
  ];

  const kpis: Kpi<Row>[] = [
    {
      id: "count",
      label: "Invoices",
      icon: ReceiptText,
      description: "Every invoice record.",
      rows,
    },
    {
      id: "invoiced",
      label: "Invoiced",
      icon: ReceiptIndianRupee,
      description: "Sum of invoice totals (accommodation + security deposit).",
      rows,
      amount: (i) => i.pricing.grandTotal,
    },
    {
      id: "stay",
      label: "Accommodation",
      icon: BedDouble,
      description: "Accommodation charges: invoice total minus security deposit.",
      rows,
      amount: accommodation,
    },
    {
      id: "deposit",
      label: "Security deposits",
      icon: ShieldCheck,
      description: "Refundable security deposits billed on invoices.",
      rows,
      amount: deposit,
    },
    {
      id: "collected",
      label: "Collected",
      icon: Landmark,
      description: "Gross payments recorded in the ledger.",
      rows: rows.filter((i) => gross(i) > 0),
      amount: gross,
    },
    {
      id: "refunded",
      label: "Refunded",
      icon: Undo2,
      description: "Refunds recorded in the ledger (charge reversals and deposit refunds).",
      rows: rows.filter((i) => refunded(i) > 0),
      amount: refunded,
    },
  ];

  return (
    <section className="ops-x-page" aria-labelledby="invoices-title">
      <OpsHeader
        title="Invoices & payments"
        description="Issued invoices and their payment ledger. Amounts are stored in integer paise."
        actions={
          <Button onClick={() => void openGenerate()}>
            <FilePlus2 size={16} /> Generate invoice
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

      {!invoices ? (
        <LoadState error={loadError} onRetry={() => void load()} label="invoices" />
      ) : (
        <>
          <KpiGrid kpis={kpis} columns={columns} rowKey={(i) => i.id} />
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Invoice, booking, guest, phone or property"
            active={filtersActive}
            onClear={() => {
              setSearch("");
              setStatusFilter("");
              setPropertyFilter("");
            }}
            onRefresh={() => void load()}
            refreshing={refreshing}
            shown={filtered.length}
            total={rows.length}
            noun="invoices"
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
            label="Invoices"
            columns={tableColumns}
            rows={filtered}
            rowKey={(i) => i.id}
            empty={
              rows.length
                ? "No invoices match these filters."
                : "No invoices yet. Generate one from a booking."
            }
          />
        </>
      )}

      {/* Generate */}
      <OpsDialog
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        wide
        icon={FilePlus2}
        title="Generate invoice"
        description="Creates and issues an invoice for a confirmed, in-house, extended or completed booking that has none yet."
        footer={
          <>
            <Button variant="outline" onClick={() => setGenerateOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!selected || busy} onClick={() => void generate()}>
              {busy ? "Generating…" : "Generate and issue invoice"}
            </Button>
          </>
        }
      >
        <SelectTable
          rows={eligible}
          columns={eligibleColumns}
          rowKey={(b) => b.id}
          selectedId={selectedBooking}
          onSelect={(id) => {
            setSelectedBooking(id);
            setDialogError("");
          }}
          loading={genLoading}
          error={genError}
          onRetry={() => void openGenerate()}
          noun="bookings"
          emptyText="No eligible bookings. Every confirmed, in-house, extended or completed booking already has an invoice."
        />
        {selected && (
          <DetailSection
            title="Invoice preview"
            icon={ReceiptText}
            rows={[
              ["Customer", selected.guestName],
              [
                "Booking / stay",
                `${selected.number} · ${fmtDate(selected.checkIn)} → ${fmtDate(selected.checkOut)}`,
              ],
              [
                "Property / room",
                `${selected.propertyName ?? "Property unavailable"} · ${selected.unitName ?? "Room unavailable"}`,
              ],
              [
                "Rent",
                `${inr(selected.pricing.rentPaise)} (${selected.pricing.nights} night(s) × ${inr(selected.pricing.nightlyPaise)} × ${selected.pricing.quantity})`,
              ],
              ["Discount", `−${inr(selected.pricing.discountPaise)}`],
              ["Tax", inr(selected.pricing.taxPaise)],
              [
                "Accommodation",
                inr(Math.max(0, selected.pricing.grandTotal - selected.pricing.depositTotal)),
              ],
              ["Security deposit", inr(selected.pricing.depositTotal)],
              ["Invoice total", <strong key="t">{inr(selected.pricing.grandTotal)}</strong>],
            ]}
          />
        )}
        {dialogError && generateOpen && (
          <p role="alert" className="ops-x-alert">
            {dialogError}
          </p>
        )}
      </OpsDialog>

      {/* Detail */}
      <OpsDialog
        open={!!detail}
        onClose={() => {
          setDetail(null);
          setPrintPending(false);
        }}
        wide
        printable
        icon={ReceiptText}
        title={detail ? `Invoice ${detail.number}` : ""}
        description={
          detail
            ? `${detail.booking?.guestName ?? "Customer unavailable"} · ${detail.booking?.number ?? "Booking unavailable"}`
            : undefined
        }
        footer={
          detail && (
            <>
              {canCollect(detail) && (
                <Button variant="outline" onClick={() => openLedger(detail, "payment")}>
                  <Wallet size={16} /> Record payment
                </Button>
              )}
              {canCollect(detail) && (
                <Button variant="outline" onClick={() => openLedger(detail, "refund")}>
                  <Undo2 size={16} /> Record refund
                </Button>
              )}
              <Button variant="outline" onClick={() => setPrintPending(true)}>
                <Printer size={16} /> Print
              </Button>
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
                  value: <InvoiceStatus status={detail.status} />,
                  text: true,
                },
                {
                  icon: ReceiptIndianRupee,
                  label: "Invoiced",
                  value: inr(detail.pricing.grandTotal),
                },
                { icon: Landmark, label: "Collected", value: inr(gross(detail)) },
                { icon: Undo2, label: "Refunded", value: inr(refunded(detail)) },
              ]}
            />
            <div className="ops-x-sections">
              <DetailSection
                title="Customer & booking"
                icon={User}
                rows={[
                  ["Customer", detail.booking?.guestName ?? "Customer unavailable"],
                  ["Phone", detail.booking?.guestPhone ?? "—"],
                  ["Booking", detail.booking?.number ?? "Booking unavailable"],
                  [
                    "Property / room",
                    `${propertyName(detail)} · ${detail.booking?.unitName ?? "Room unavailable"}`,
                  ],
                  [
                    "Stay",
                    detail.booking
                      ? `${fmtDate(detail.booking.checkIn)} → ${fmtDate(detail.booking.checkOut)}`
                      : "—",
                  ],
                  ["Issued", fmtDate(detail.issuedAt, true)],
                  detail.dueDate ? ["Due", fmtDate(detail.dueDate)] : null,
                ]}
              />
              <DetailSection
                title="Accommodation charges"
                icon={BedDouble}
                rows={[
                  [
                    "Rent",
                    `${inr(detail.pricing.rentPaise)} (${detail.pricing.nights} night(s) × ${inr(detail.pricing.nightlyPaise)} × ${detail.pricing.quantity})`,
                  ],
                  ["Discount", `−${inr(detail.pricing.discountPaise)}`],
                  ["Tax", inr(detail.pricing.taxPaise)],
                  ["Accommodation total", <strong key="a">{inr(accommodation(detail))}</strong>],
                ]}
              />
              <DetailSection
                title="Security deposit"
                icon={ShieldCheck}
                rows={[
                  ["Deposit billed", inr(deposit(detail))],
                  ["Deposit refunded", inr(depositRefunded(detail))],
                ]}
              />
              <DetailSection
                title="Collections & refunds"
                icon={CircleDollarSign}
                rows={[
                  ["Payments collected", inr(gross(detail))],
                  ["Charge refunds", inr(chargeRefunded(detail))],
                  ["Deposit refunds", inr(depositRefunded(detail))],
                  [
                    "Net collected",
                    <strong key="n">{inr(gross(detail) - refunded(detail))}</strong>,
                  ],
                ]}
              />
            </div>
            <p className="ops-x-note is-warning">
              Outstanding balance and deposit-held figures are not shown: they depend on an
              unconfirmed allocation rule (payments applied to accommodation first; charge refunds
              re-open the balance), and the ledger cannot accept further payments once recorded
              payments reach the invoice total.
            </p>
            <DetailSection title="Transaction history" icon={History}>
              {ledger === null ? (
                <p className="admin-kpi-dialog-state">Loading transactions…</p>
              ) : ledgerError ? (
                <p className="admin-kpi-dialog-state admin-kpi-dialog-error" role="alert">
                  {ledgerError}
                </p>
              ) : ledger.length === 0 ? (
                <p className="admin-kpi-dialog-state">No payments or refunds recorded.</p>
              ) : (
                <div className="admin-kpi-table-scroll">
                  <table className="admin-kpi-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Amount</th>
                        <th>Method</th>
                        <th>Reference</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.map((e) => {
                        const kind = ledgerKind(e);
                        return (
                          <tr key={e.id}>
                            <td>{fmtDate(e.createdAt, true)}</td>
                            <td>
                              <Chip tone={kind.tone}>{kind.label}</Chip>
                            </td>
                            <td>
                              {e.type === "REFUND" ? "−" : ""}
                              {inr(e.amountPaise)}
                            </td>
                            <td>{e.method ?? "—"}</td>
                            <td>{e.reference ?? "—"}</td>
                            <td>{ledgerNote(e)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </DetailSection>
          </>
        )}
      </OpsDialog>

      {/* Payment / refund */}
      <OpsDialog
        open={!!ledgerTarget}
        onClose={() => setLedgerTarget(null)}
        icon={mode === "payment" ? Wallet : Undo2}
        title={`Record ${mode} · ${ledgerTarget?.number ?? ""}`}
        description={
          ledgerTarget
            ? `Collected so far ${inr(gross(ledgerTarget))} of ${inr(ledgerTarget.pricing.grandTotal)} invoiced.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setLedgerTarget(null)}>
              Cancel
            </Button>
            <Button disabled={busy || !amount} onClick={() => void saveLedger()}>
              {busy ? "Saving…" : `Save ${mode}`}
            </Button>
          </>
        }
      >
        <div className="ops-x-form">
          {mode === "refund" && (
            <OpsSelect
              variant="field"
              label="Refund type"
              value={refundKind}
              onChange={(v) => setRefundKind(v as "CHARGE" | "SECURITY_DEPOSIT")}
              options={[
                { value: "CHARGE", label: "Payment reversal" },
                { value: "SECURITY_DEPOSIT", label: "Security deposit refund" },
              ]}
            />
          )}
          <FormField
            label="Amount (INR)"
            hint={
              mode === "payment"
                ? `Maximum the ledger accepts: ${inr(paymentMaximum)}`
                : `Maximum eligible: ${inr(refundMaximum)}`
            }
          >
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </FormField>
          {mode === "refund" && (
            <FormField label="Reason (required)" wide>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Refund reason"
              />
            </FormField>
          )}
        </div>
        {dialogError && ledgerTarget && (
          <p role="alert" className="ops-x-alert">
            {dialogError}
          </p>
        )}
      </OpsDialog>
    </section>
  );
}
