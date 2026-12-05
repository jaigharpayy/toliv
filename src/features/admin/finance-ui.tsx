import { useEffect, useRef, useState } from "react";
import { Copy, Printer, Share2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAdmin } from "./state";
import { Field, Money, Table } from "./ui";
import { id, type Quote } from "./model";
import {
  inr,
  invoiceLedger,
  money,
  quoteMessage,
  totals,
  trainingShare,
  type Invoice,
  type Line,
  type Payment,
} from "./finance-model";
export function AmountInput({
  value,
  onChange,
  label,
  nullable = false,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  label: string;
  nullable?: boolean;
}) {
  const [raw, setRaw] = useState(value === null ? "" : String(value / 100));
  const written = useRef(value);
  useEffect(() => {
    if (value !== written.current) {
      setRaw(value === null ? "" : String(value / 100));
      written.current = value;
    }
  }, [value]);
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      value={raw}
      placeholder={nullable ? "Unknown" : "0.00"}
      onChange={(e) => {
        setRaw(e.target.value);
        let n: number | null;
        try {
          n = e.target.value === "" && nullable ? null : money(e.target.value);
        } catch {
          n = NaN;
        }
        written.current = n;
        onChange(n);
      }}
    />
  );
}
export function AmountField({
  label,
  value,
  onChange,
  nullable = false,
}: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
  nullable?: boolean;
}) {
  return (
    <Field label={label}>
      <AmountInput label={label} value={value} onChange={onChange} nullable={nullable} />
    </Field>
  );
}
export const newLine = (label = "Additional charge", amount = 0): Line => ({
  id: id("line"),
  label,
  quantity: 1,
  unitPaise: amount,
  taxBps: 0,
  inclusive: false,
});
export function LinesEditor({
  lines,
  onChange,
  lockRent = false,
  taxEnabled = false,
}: {
  lines: Line[];
  onChange: (v: Line[]) => void;
  lockRent?: boolean;
  taxEnabled?: boolean;
}) {
  const patch = (index: number, value: Partial<Line>) =>
    onChange(lines.map((l, i) => (i === index ? { ...l, ...value } : l)));
  return (
    <>
      <div className="finance-lines">
        {lines.map((l, i) => (
          <div className="finance-line" key={l.id}>
            <Field label={`Line ${i + 1} description`}>
              <Input value={l.label} onChange={(e) => patch(i, { label: e.target.value })} />
            </Field>
            <Field label={`Line ${i + 1} quantity`}>
              <Input
                type="number"
                min="1"
                readOnly={lockRent && i === 0}
                value={l.quantity}
                onChange={(e) => patch(i, { quantity: Number(e.target.value) })}
              />
            </Field>
            <Field label={`Line ${i + 1} unit INR`}>
              {lockRent && i === 0 ? (
                <Input readOnly value={inr(l.unitPaise)} />
              ) : (
                <AmountInput
                  label={`Line ${i + 1} unit INR`}
                  value={l.unitPaise}
                  onChange={(n) => patch(i, { unitPaise: n ?? 0 })}
                />
              )}
            </Field>
            <Field label={`Line ${i + 1} tax %`}>
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                disabled={!taxEnabled}
                value={l.taxBps / 100}
                onChange={(e) => patch(i, { taxBps: Math.round(Number(e.target.value) * 100) })}
              />
            </Field>
            <label className="ops-check">
              <input
                type="checkbox"
                disabled={!taxEnabled}
                checked={l.inclusive}
                onChange={(e) => patch(i, { inclusive: e.target.checked })}
              />
              Tax inclusive
            </label>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove line ${i + 1}`}
              disabled={lockRent && i === 0}
              onClick={() => onChange(lines.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
      <Button variant="outline" onClick={() => onChange([...lines, newLine()])}>
        <Plus />
        Add charge line
      </Button>
    </>
  );
}
export function TotalStrip({
  lines,
  discount,
  deposit,
  token,
}: {
  lines: Line[];
  discount: number;
  deposit: number;
  token: number;
}) {
  try {
    const t = totals(lines, discount, deposit, token);
    return (
      <div className="finance-totals">
        <span>
          Stay charges <strong>{inr(t.charges)}</strong>
        </span>
        <span>
          Included tax <strong>{inr(t.tax)}</strong>
        </span>
        <span>
          Refundable deposit <strong>{inr(deposit)}</strong>
        </span>
        <span>
          Total <strong>{inr(t.total)}</strong>
        </span>
        <span>
          Token requested <strong>{inr(token)}</strong>
        </span>
        <span>
          Balance after token <strong>{inr(t.balance)}</strong>
        </span>
      </div>
    );
  } catch (e) {
    return (
      <p role="alert" className="ops-feedback error">
        {e instanceof Error ? e.message : "Invalid totals"}
      </p>
    );
  }
}
export function invoiceMessage(w: ReturnType<typeof useAdmin>["w"], i: Invoice, p?: Payment) {
  const l = invoiceLedger(w, i);
  return `GHARPAYY — TRAINING ${p ? (p.kind === "Refund" ? "REFUND RECORD" : "RECEIPT") : i.kind.toUpperCase()}\n${p?.number ?? (i.number || "Unissued draft")}\nCustomer alias: ${i.snapshot.alias}\nProperty: ${i.snapshot.propertyName}\nDocument: ${i.number || "Draft"}\nStay charges: ${inr(i.snapshot.charges)}\nRefundable deposit (not revenue): ${inr(i.snapshot.deposit)}\n${p ? `Recorded ${p.kind.toLowerCase()}: ${inr(p.charges + p.deposit)}\nCharge allocation: ${inr(p.charges)} · deposit allocation: ${inr(p.deposit)}\nMethod: ${p.method}\nDate: ${p.date}\nSynthetic reference: ${p.reference}\n` : ""}Net charge collections: ${inr(l.paid)}\nDeposit held: ${inr(l.held)}\nBalance: ${inr(l.balance)}\nStatus: ${l.status}\nLocal training record only — no actual payment or delivery.`;
}
export function DocumentDialog({
  quote,
  invoice,
  payment,
  onClose,
}: {
  quote?: Quote | null;
  invoice?: Invoice | null;
  payment?: Payment | null;
  onClose: () => void;
}) {
  const { w } = useAdmin();
  const [notice, setNotice] = useState("");
  const snapshot = quote?.finance ?? invoice?.snapshot;
  const message = quote
    ? quoteMessage(quote)
    : invoice
      ? invoiceMessage(w, invoice, payment ?? undefined)
      : "";
  const ledger = invoice ? invoiceLedger(w, invoice) : null;
  const title = quote
    ? "Quotation"
    : payment
      ? payment.kind === "Refund"
        ? "Refund record"
        : "Receipt"
      : (invoice?.kind ?? "Document");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setNotice("Training summary copied; not sent.");
    } catch {
      setNotice("Clipboard unavailable. Select the document text to copy.");
    }
  };
  return (
    <Dialog
      open={Boolean(quote || invoice)}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="ops-dialog ops-dialog-wide finance-document-dialog">
        <DialogHeader className="finance-no-print">
          <DialogTitle>{title} preview</DialogTitle>
          <DialogDescription>
            Training document — no actual offer, tax compliance, payment or delivery.
          </DialogDescription>
        </DialogHeader>
        <div className="finance-document-scroll">
          <article className="finance-print-document">
            {snapshot ? (
              <>
                <header className="finance-paper-header">
                  <div>
                    <strong>Gharpayy</strong>
                    <small>xplore operations</small>
                  </div>
                  <div>
                    <h2>{title}</h2>
                    <p>
                      {payment?.number ?? invoice?.number ?? snapshot.number}
                      {quote ? ` / version ${quote.version}` : !invoice?.issued ? " · Draft" : ""}
                    </p>
                  </div>
                </header>
                <div className="finance-paper-banner">
                  TRAINING DOCUMENT — LOCAL ONLY · NOT A TAX-COMPLIANCE CLAIM
                </div>
                <dl className="finance-paper-details">
                  <div>
                    <dt>Customer alias</dt>
                    <dd>{snapshot.alias}</dd>
                  </div>
                  <div>
                    <dt>Property / room</dt>
                    <dd>
                      {snapshot.propertyName} / {snapshot.room}
                    </dd>
                  </div>
                  <div>
                    <dt>Stay dates</dt>
                    <dd>
                      {quote?.from ?? w.quotes.find((q) => q.id === invoice?.quoteId)?.from} →{" "}
                      {quote?.to ?? w.quotes.find((q) => q.id === invoice?.quoteId)?.to}
                    </dd>
                  </div>
                  <div>
                    <dt>{quote ? "Validity (IST)" : "Date / due"}</dt>
                    <dd>
                      {quote
                        ? snapshot.expiryIST.replace("T", " ")
                        : `${invoice?.date} / ${invoice?.due}`}
                    </dd>
                  </div>
                  <div>
                    <dt>Guests / pricing</dt>
                    <dd>
                      {snapshot.guests} · {snapshot.basis}
                    </dd>
                  </div>
                  {invoice?.issuer.verified && (
                    <div>
                      <dt>Training issuer</dt>
                      <dd>
                        {invoice.issuer.entity}
                        <br />
                        {invoice.issuer.address}
                        {invoice.issuer.gstin && (
                          <>
                            <br />
                            Training GSTIN field: {invoice.issuer.gstin}
                          </>
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
                {payment ? (
                  <div className="finance-receipt">
                    <h3>
                      {payment.kind} recorded locally: {inr(payment.charges + payment.deposit)}
                    </h3>
                    <p>
                      {payment.date} · {payment.method} · {payment.reference}
                    </p>
                    <p>Charge allocation: {inr(payment.charges)}</p>
                    <p>Refundable deposit allocation: {inr(payment.deposit)}</p>
                    {payment.reason && <p>Reason: {payment.reason}</p>}
                  </div>
                ) : (
                  <Table headers={["Description", "Qty", "Unit INR", "Tax", "Line total"]}>
                    {snapshot.lines.map((l, i) => {
                      const detail = totals(
                        snapshot.lines,
                        snapshot.discount,
                        snapshot.deposit,
                        snapshot.token,
                      ).details[i];
                      return (
                        <tr key={l.id}>
                          <td>{l.label}</td>
                          <td>{l.quantity}</td>
                          <td>{inr(l.unitPaise)}</td>
                          <td>
                            {l.taxBps / 100}% {l.inclusive ? "incl." : "excl."}
                          </td>
                          <td>{inr(detail?.total ?? 0)}</td>
                        </tr>
                      );
                    })}
                  </Table>
                )}
                <div className="finance-paper-summary">
                  <p>
                    Discount <strong>{inr(snapshot.discount)}</strong>
                  </p>
                  <p>
                    Net stay charges <strong>{inr(snapshot.net)}</strong>
                  </p>
                  <p>
                    Explicit line tax <strong>{inr(snapshot.tax)}</strong>
                  </p>
                  <p>
                    Refundable deposit (separate liability) <strong>{inr(snapshot.deposit)}</strong>
                  </p>
                  <p className="finance-paper-grand">
                    Total <strong>{inr(snapshot.total)}</strong>
                  </p>
                  {quote ? (
                    <>
                      <p>
                        Token requested — not collected <strong>{inr(snapshot.token)}</strong>
                      </p>
                      <p>
                        Balance after token <strong>{inr(snapshot.balance)}</strong>
                      </p>
                    </>
                  ) : (
                    ledger && (
                      <>
                        <p>
                          Credit notes <strong>{inr(ledger.credit)}</strong>
                        </p>
                        <p>
                          Net collected charges <strong>{inr(ledger.paid)}</strong>
                        </p>
                        <p>
                          Deposit held <strong>{inr(ledger.held)}</strong>
                        </p>
                        <p>
                          Outstanding <strong>{inr(ledger.balance)}</strong>
                        </p>
                      </>
                    )
                  )}
                </div>
                <section className="finance-paper-terms">
                  <h3>Applicable terms</h3>
                  <p>{snapshot.terms}</p>
                  {snapshot.customReason && <p>Custom pricing: {snapshot.customReason}</p>}
                  {snapshot.paymentInstruction && (
                    <p>Explicit training instructions: {snapshot.paymentInstruction}</p>
                  )}
                  {invoice?.reason && <p>Void reason: {invoice.reason}</p>}
                </section>
                <footer>
                  Training only · No live payment link · No actual funds collected · Delivery not
                  verified
                </footer>
              </>
            ) : (
              <pre>{message}</pre>
            )}
          </article>
        </div>
        <div className="finance-no-print finance-doc-actions">
          <Button variant="outline" onClick={copy}>
            <Copy />
            Copy summary
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer />
            Print / save PDF
          </Button>
          <Button asChild variant="outline">
            <a href={trainingShare(message)} target="_blank" rel="noopener noreferrer">
              <Share2 />
              Open share intent
            </a>
          </Button>
        </div>
        {notice && (
          <p className="finance-no-print" role="status">
            {notice}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
