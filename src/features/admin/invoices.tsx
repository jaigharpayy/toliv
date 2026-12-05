import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Eye,
  Pencil,
  Check,
  Download,
  Receipt,
  Banknote,
  Undo2,
  X,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdmin } from "./state";
import { today } from "./model";
import {
  financeCsv,
  financeInvoices,
  financeMetrics,
  inr,
  invoiceLedger,
  quoteStatus,
  type Finance,
  type Invoice,
  type Payment,
} from "./finance-model";
import { AmountField, DocumentDialog, LinesEditor, TotalStrip } from "./finance-ui";
import {
  ActionIcon,
  Confirm,
  Editor,
  Empty,
  Field,
  PageHeading,
  Status,
  Table,
  Toolbar,
} from "./ui";
export function FinanceSummary() {
  const { w, filters } = useAdmin();
  const m = financeMetrics(w, filters);
  return (
    <section className="finance-summary">
      <div className="ops-section-head">
        <h2>Collections & receivables</h2>
        <Button asChild variant="link">
          <Link to="/admin/invoices">
            Invoices <ArrowRight />
          </Link>
        </Button>
      </div>
      <div className="ops-metrics">
        {[
          ["Charge receivables", inr(m.receivables)],
          ["Net collected charges", inr(m.collection)],
          ["Refundable deposit liability", inr(m.deposit)],
          ["Expected invoiced charges", inr(m.expected)],
          ["Due invoices", m.due],
          ["Quote expiry within 24h", m.expiring],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong className="finance-metric-value">{value}</strong>
            <small>
              {m.count} issued non-void invoices · {m.collections} collection/refund records
            </small>
          </div>
        ))}
      </div>
      <p className="fine-print mt-3">
        Collection is recorded cash flow, not recognized revenue. Expected charges exclude
        refundable deposits, pro formas, drafts and voids; credits reduce expected charges.
      </p>
    </section>
  );
}
export function InvoicesPage() {
  const { w, filters, dispatch } = useAdmin();
  const [status, setStatus] = useState("");
  const [create, setCreate] = useState(false);
  const [kind, setKind] = useState<Invoice["kind"]>("Pro forma");
  const [quoteId, setQuoteId] = useState("");
  const [draft, setDraft] = useState<Invoice | null>(null);
  const [tax, setTax] = useState(false);
  const [issue, setIssue] = useState<Invoice | null>(null);
  const [doc, setDoc] = useState<Invoice | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [payment, setPayment] = useState<Omit<Payment, "id" | "number"> | null>(null);
  const [adjust, setAdjust] = useState<{
    invoice: Invoice;
    mode: "void" | "credit";
    reason: string;
    amount: number;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const rows = financeInvoices(w, filters, status);
  const approved = w.quotes.filter(
    (q) => q.finance && q.approved && ["Approved", "Shared"].includes(quoteStatus(q)),
  );
  const choices = approved.filter(
    (q) =>
      kind === "Pro forma" ||
      w.bookings.some((b) => b.quoteId === q.id && !["Cancelled"].includes(b.status)),
  );
  const showDocument = (i: Invoice, p: Payment | null = null) => {
    setDoc(i);
    setReceipt(p);
  };
  const openPayment = (i: Invoice, refund = false) => {
    const l = invoiceLedger(w, i);
    setPayment({
      invoiceId: i.id,
      date: today(),
      method: "Cash record",
      reference: "",
      kind: refund ? "Refund" : "Collection",
      charges: refund ? Math.max(0, l.paid - l.adjusted) : l.chargeBalance,
      deposit: refund ? l.held : l.depositBalance,
      reason: "",
    });
  };
  const exportCsv = () => {
    const url = URL.createObjectURL(
      new Blob([financeCsv(w, filters, status)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "xplore-training-finance.csv";
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`${rows.length} training document records exported.`);
  };
  return (
    <>
      <PageHeading
        eyebrow="INVOICE → COLLECTION"
        title="Invoices & collections"
        description="Training documents, explicit issue actions and separate refundable deposit records."
        action={
          <div className="ops-row-actions">
            <Button variant="outline" onClick={exportCsv}>
              <Download />
              Export CSV
            </Button>
            <Button
              onClick={() => {
                setKind("Pro forma");
                setQuoteId(approved[0]?.id ?? "");
                setCreate(true);
              }}
            >
              Create document
            </Button>
          </div>
        }
      />
      <Toolbar />
      <div className="ops-subbar">
        <Field label="Invoice status">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {["Draft", "Issued", "Part-paid", "Paid", "Overdue", "Void"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <span>{rows.length} training documents</span>
      </div>
      {notice && (
        <p role="status" className="ops-feedback">
          {notice}
        </p>
      )}
      {rows.length ? (
        <Table
          headers={[
            "Document / customer alias",
            "Property / dates",
            "Charges / deposit",
            "Collected / held / balance",
            "Status",
            "Actions",
          ]}
        >
          {rows.map((i) => {
            const l = invoiceLedger(w, i);
            return (
              <tr key={i.id}>
                <td>
                  <strong>{i.number || "Unissued draft"}</strong>
                  <small>
                    {i.kind} · {i.snapshot.alias}
                  </small>
                </td>
                <td>
                  {i.snapshot.propertyName}
                  <small>
                    {i.date} · due {i.due}
                  </small>
                </td>
                <td>
                  {inr(i.snapshot.charges)}
                  <small>
                    Deposit {inr(i.snapshot.deposit)} · tax {inr(i.snapshot.tax)}
                  </small>
                </td>
                <td>
                  {inr(l.paid)}
                  <small>Held {inr(l.held)}</small>
                  <strong>{inr(l.balance)}</strong>
                </td>
                <td>
                  <Status>{l.status}</Status>
                </td>
                <td>
                  <div className="ops-row-actions">
                    <ActionIcon
                      title={`Preview ${i.number || "draft document"}`}
                      onClick={() => showDocument(i)}
                    >
                      <Eye />
                    </ActionIcon>
                    <ActionIcon
                      title="Edit document draft"
                      disabled={i.issued || i.void}
                      onClick={() => {
                        setDraft(structuredClone(i));
                        setTax(i.snapshot.lines.some((l) => l.taxBps > 0));
                      }}
                    >
                      <Pencil />
                    </ActionIcon>
                    <ActionIcon
                      title="Issue training document"
                      disabled={i.issued || i.void}
                      onClick={() => setIssue(i)}
                    >
                      <Check />
                    </ActionIcon>
                    <ActionIcon
                      title="Record collection"
                      disabled={!i.issued || i.void || i.kind !== "Invoice" || l.balance === 0}
                      onClick={() => openPayment(i)}
                    >
                      <Banknote />
                    </ActionIcon>
                    <ActionIcon
                      title="Record refund or deposit return"
                      disabled={
                        !i.issued || i.void || i.kind !== "Invoice" || l.paid + l.held === 0
                      }
                      onClick={() => openPayment(i, true)}
                    >
                      <Undo2 />
                    </ActionIcon>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!i.issued || i.void || i.kind !== "Invoice"}
                      onClick={() =>
                        setAdjust({ invoice: i, mode: "credit", reason: "", amount: 0 })
                      }
                    >
                      Credit note
                    </Button>
                    <ActionIcon
                      title="Void document"
                      disabled={i.void}
                      onClick={() => setAdjust({ invoice: i, mode: "void", reason: "", amount: 0 })}
                    >
                      <X />
                    </ActionIcon>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      ) : (
        <Empty title="No matching training documents" />
      )}
      <h2 className="ops-section-title">Collection, refund & deposit ledger</h2>
      {w.finance.payments.filter((p) => rows.some((i) => i.id === p.invoiceId)).length ? (
        <Table
          headers={[
            "Receipt / date",
            "Document",
            "Method / reference",
            "Charge allocation",
            "Deposit allocation",
            "Type",
            "Receipt",
          ]}
        >
          {w.finance.payments
            .filter((p) => rows.some((i) => i.id === p.invoiceId))
            .map((p) => (
              <tr key={p.id}>
                <td>
                  {p.number}
                  <small>{p.date}</small>
                </td>
                <td>{w.finance.invoices.find((i) => i.id === p.invoiceId)?.number}</td>
                <td>
                  {p.method}
                  <small>{p.reference}</small>
                </td>
                <td>{inr(p.charges)}</td>
                <td>{inr(p.deposit)}</td>
                <td>{p.kind}</td>
                <td>
                  <ActionIcon
                    title={`Receipt ${p.number}`}
                    onClick={() => {
                      const i = w.finance.invoices.find((i) => i.id === p.invoiceId);
                      if (i) showDocument(i, p);
                    }}
                  >
                    <Receipt />
                  </ActionIcon>
                </td>
              </tr>
            ))}
        </Table>
      ) : (
        <Empty title="No local collection records" />
      )}
      <h2 className="ops-section-title">Credit notes</h2>
      <Table headers={["Number", "Invoice", "Amount", "Reason / date"]}>
        {w.finance.credits
          .filter((c) => rows.some((i) => i.id === c.invoiceId))
          .map((c) => (
            <tr key={c.id}>
              <td>{c.number}</td>
              <td>{w.finance.invoices.find((i) => i.id === c.invoiceId)?.number}</td>
              <td>{inr(c.amount)}</td>
              <td>
                {c.reason}
                <small>{c.date}</small>
              </td>
            </tr>
          ))}
      </Table>
      <Editor
        open={create}
        title="Create training invoice / pro forma"
        onClose={() => setCreate(false)}
        onSave={() => {
          if (
            dispatch({
              type: "invoiceCreate",
              quoteId,
              kind,
              bookingId:
                w.bookings.find((b) => b.quoteId === quoteId && b.status !== "Cancelled")?.id ?? "",
            })
          )
            setCreate(false);
        }}
      >
        <div className="ops-form-grid">
          <Field label="Document kind">
            <select
              value={kind}
              onChange={(e) => {
                const next = e.target.value as Invoice["kind"];
                setKind(next);
                setQuoteId(
                  approved.find(
                    (q) =>
                      next === "Pro forma" ||
                      w.bookings.some((b) => b.quoteId === q.id && b.status !== "Cancelled"),
                  )?.id ?? "",
                );
              }}
            >
              <option>Pro forma</option>
              <option>Invoice</option>
            </select>
          </Field>
          <Field label="Approved quotation / reservation">
            <select value={quoteId} onChange={(e) => setQuoteId(e.target.value)}>
              <option value="">Choose approved quote</option>
              {choices.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.finance?.number} / v{q.version} · {q.finance?.alias}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Editor>
      <Editor
        open={Boolean(draft)}
        title="Edit unissued document"
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft && dispatch({ type: "invoiceEdit", value: draft })) setDraft(null);
        }}
        wide
      >
        {draft && (
          <>
            <div className="ops-form-grid">
              <Field label="Document date">
                <Input
                  type="date"
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                />
              </Field>
              <Field label="Collection due date">
                <Input
                  type="date"
                  value={draft.due}
                  onChange={(e) => setDraft({ ...draft, due: e.target.value })}
                />
              </Field>
              <AmountField
                label="Document discount INR"
                value={draft.snapshot.discount}
                onChange={(value) =>
                  setDraft({ ...draft, snapshot: { ...draft.snapshot, discount: value ?? 0 } })
                }
              />
              <AmountField
                label="Refundable document deposit INR"
                value={draft.snapshot.deposit}
                onChange={(value) =>
                  setDraft({ ...draft, snapshot: { ...draft.snapshot, deposit: value ?? 0 } })
                }
              />
            </div>
            <label className="ops-check">
              <input
                type="checkbox"
                checked={tax}
                onChange={(e) => {
                  setTax(e.target.checked);
                  if (!e.target.checked)
                    setDraft({
                      ...draft,
                      snapshot: {
                        ...draft.snapshot,
                        lines: draft.snapshot.lines.map((l) => ({
                          ...l,
                          taxBps: 0,
                          inclusive: false,
                        })),
                      },
                    });
                }}
              />
              Manually configure explicit line tax
            </label>
            <LinesEditor
              lines={draft.snapshot.lines}
              onChange={(lines) => setDraft({ ...draft, snapshot: { ...draft.snapshot, lines } })}
              taxEnabled={tax}
            />
            <TotalStrip
              lines={draft.snapshot.lines}
              discount={draft.snapshot.discount}
              deposit={draft.snapshot.deposit}
              token={draft.snapshot.token}
            />
          </>
        )}
      </Editor>
      <Confirm
        open={Boolean(issue)}
        title="Issue this training document?"
        description="Assign an immutable unique training number and lock the charge snapshot. No real invoice, tax compliance or payment is implied. This action cannot be undone."
        onClose={() => setIssue(null)}
        onConfirm={() => {
          if (issue && dispatch({ type: "invoiceIssue", id: issue.id })) setIssue(null);
        }}
      />
      <Editor
        open={Boolean(payment)}
        title={
          payment?.kind === "Refund"
            ? "Record training refund / deposit return"
            : "Record manual training collection"
        }
        onClose={() => setPayment(null)}
        onSave={() => {
          if (payment && dispatch({ type: "payment", value: payment })) setPayment(null);
        }}
      >
        {payment && (
          <div className="ops-form-grid">
            <Field label="Record date">
              <Input
                type="date"
                value={payment.date}
                onChange={(e) => setPayment({ ...payment, date: e.target.value })}
              />
            </Field>
            <Field label="Record method">
              <select
                value={payment.method}
                onChange={(e) =>
                  setPayment({ ...payment, method: e.target.value as Payment["method"] })
                }
              >
                <option>Cash record</option>
                <option>Bank record</option>
                <option>Other record</option>
              </select>
            </Field>
            <AmountField
              label="Charge allocation INR"
              value={payment.charges}
              onChange={(value) => setPayment({ ...payment, charges: value ?? 0 })}
            />
            <AmountField
              label="Deposit allocation INR"
              value={payment.deposit}
              onChange={(value) => setPayment({ ...payment, deposit: value ?? 0 })}
            />
            <Field label="Synthetic reference">
              <Input
                value={payment.reference}
                onChange={(e) => setPayment({ ...payment, reference: e.target.value })}
              />
            </Field>
            <Field label="Reason (required for refunds)">
              <Textarea
                value={payment.reason}
                onChange={(e) => setPayment({ ...payment, reason: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Editor>
      <Editor
        open={Boolean(adjust)}
        title={adjust?.mode === "credit" ? "Record charge credit note" : "Void training document"}
        onClose={() => setAdjust(null)}
        onSave={() => {
          if (
            adjust &&
            dispatch(
              adjust.mode === "credit"
                ? {
                    type: "credit",
                    invoiceId: adjust.invoice.id,
                    amount: adjust.amount,
                    reason: adjust.reason,
                  }
                : { type: "invoiceVoid", id: adjust.invoice.id, reason: adjust.reason },
            )
          )
            setAdjust(null);
        }}
      >
        {adjust && (
          <>
            {adjust.mode === "credit" && (
              <AmountField
                label="Credit amount INR (charges only)"
                value={adjust.amount}
                onChange={(amount) => setAdjust({ ...adjust, amount: amount ?? 0 })}
              />
            )}
            <Field label="Cancellation / credit / void reason">
              <Textarea
                value={adjust.reason}
                onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}
              />
            </Field>
            <p className="fine-print">
              Issued documents are never deleted. Charge refunds require credit notes; deposits are
              returned separately. Voiding requires no remaining collected funds.
            </p>
          </>
        )}
      </Editor>
      <DocumentDialog
        invoice={doc}
        payment={receipt}
        onClose={() => {
          setDoc(null);
          setReceipt(null);
        }}
      />
    </>
  );
}
export function FinanceSettings() {
  const { w, dispatch } = useAdmin();
  const [draft, setDraft] = useState<Finance["config"]>(w.finance.config);
  return (
    <section className="finance-settings">
      <h2 className="ops-section-title">Training document identity & instructions</h2>
      <div className="ops-form-grid">
        <Field label="Synthetic legal entity">
          <Input
            value={draft.entity}
            onChange={(e) => setDraft({ ...draft, entity: e.target.value })}
          />
        </Field>
        <Field label="Synthetic GSTIN field (optional)">
          <Input
            value={draft.gstin}
            onChange={(e) => setDraft({ ...draft, gstin: e.target.value })}
          />
        </Field>
        <Field label="Synthetic invoice address">
          <Input
            value={draft.address}
            onChange={(e) => setDraft({ ...draft, address: e.target.value })}
          />
        </Field>
        <label className="ops-check">
          <input
            type="checkbox"
            checked={draft.verified}
            onChange={(e) => setDraft({ ...draft, verified: e.target.checked })}
          />
          Staff-supplied identity verified — training assertion only
        </label>
        <Field label="Training payment instructions (no phone / live link)">
          <Textarea
            value={draft.paymentInstruction}
            onChange={(e) => setDraft({ ...draft, paymentInstruction: e.target.value })}
          />
        </Field>
        <label className="ops-check">
          <input
            type="checkbox"
            checked={draft.paymentVerified}
            onChange={(e) => setDraft({ ...draft, paymentVerified: e.target.checked })}
          />
          Explicitly verified training instructions
        </label>
      </div>
      <Button variant="outline" onClick={() => dispatch({ type: "financeConfig", value: draft })}>
        Save training document settings
      </Button>
      <p className="fine-print mt-3">
        All documents remain labelled training; no compliance claim. Tax is optional per charge line
        and never applied to refundable deposits by default. No live payment is configured.
      </p>
    </section>
  );
}
