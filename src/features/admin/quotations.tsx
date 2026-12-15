import { dailyBudgetText } from "@/features/explore/budget";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, Check, Pencil, Share2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addNights, nights } from "@/features/explore/inventory";
import { useAdmin } from "./state";
import { today, matchingEnquiries, type Quote } from "./model";
import { priceStay, inr, quoteStatus, type QuoteInput } from "./finance-model";
import { AmountField, DocumentDialog, LinesEditor, newLine, TotalStrip } from "./finance-ui";
import {
  ActionIcon,
  Confirm,
  CreateButton,
  Editor,
  Empty,
  Field,
  PageHeading,
  Status,
  Table,
  Toolbar,
} from "./ui";
export function QuotesPage() {
  const { w, filters, dispatch } = useAdmin();
  const [draft, setDraft] = useState<QuoteInput | null>(null);
  const [doc, setDoc] = useState<Quote | null>(null);
  const [approval, setApproval] = useState<Quote | null>(null);
  const [shared, setShared] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [tax, setTax] = useState(false);
  const enquiryIds = new Set(matchingEnquiries(w, filters).map((e) => e.id));
  const rows = w.quotes.filter(
    (q) => !q.archived && enquiryIds.has(q.enquiryId) && (!status || quoteStatus(q) === status),
  );
  const priced = (input: QuoteInput) => {
    try {
      const p = priceStay(
        w,
        input.unitId,
        input.from,
        addNights(input.from, input.count),
        input.quantity,
        input.basis,
        input.custom,
      );
      setError("");
      return {
        ...input,
        lines: [newLine(`Stay rent · ${input.basis}`, p.rent), ...input.lines.slice(1)],
        deposit: p.deposit,
      };
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pricing unknown");
      return input;
    }
  };
  const begin = (quick = false, q?: Quote) => {
    const enquiry = q
      ? w.enquiries.find((e) => e.id === q.enquiryId)
      : quick
        ? undefined
        : w.enquiries.find(
            (e) => !e.archived && ["Qualified", "Quote", "Follow-up"].includes(e.stage),
          );
    const unit = q
      ? w.units.find((u) => u.id === q.unitId)
      : w.units.find(
          (u) =>
            !u.archived &&
            (!enquiry || (u.propertyId === enquiry.propertyId && u.roomType === enquiry.room)),
        );
    const input: QuoteInput = {
      enquiryId: enquiry?.id ?? "",
      unitId: unit?.id ?? "",
      from: enquiry?.from ?? today(),
      count: enquiry ? nights(enquiry.from, enquiry.to) : 5,
      guests: enquiry?.guests ?? 1,
      quantity: q?.quantity ?? 1,
      alias: enquiry?.alias ?? "",
      basis: q?.finance?.basis ?? "Nightly",
      custom: null,
      customReason: "",
      customApproved: false,
      lines: q?.finance?.lines ?? [newLine("Stay rent")],
      discount: q?.finance?.discount ?? 0,
      deposit: q?.finance?.deposit ?? 0,
      token: q?.finance?.token ?? 0,
      expiryIST: `${addNights(today(), 3)}T18:00`,
      terms: q?.finance?.terms ?? "",
      previousId: q?.id ?? "",
    };
    setTax(Boolean(q?.finance?.lines.some((l) => l.taxBps)));
    let next = priced(input);
    if (!q) {
      try {
        const p = priceStay(
          w,
          input.unitId,
          input.from,
          addNights(input.from, input.count),
          input.quantity,
          input.basis,
        );
        next = {
          ...next,
          lines: [
            newLine("Stay rent", p.rent),
            ...[
              ["Maintenance", p.maintenance],
              ["Food / add-ons", p.food],
              ["Fees", p.fees],
            ].flatMap(([label, value]) =>
              Number(value) > 0 ? [newLine(String(label), Number(value))] : [],
            ),
          ],
        };
      } catch {
        /* ignore parse errors */
      }
    }
    setDraft(next);
  };
  const patch = (value: Partial<QuoteInput>, reprice = false) => {
    if (!draft) return;
    const next = { ...draft, ...value };
    setDraft(reprice ? priced(next) : next);
  };
  return (
    <>
      <PageHeading
        eyebrow="PRICING → QUOTATION"
        title="Quotes"
        description="Training quotations with approved coverage and locked monetary snapshots."
        action={
          <div className="ops-row-actions">
            <Button variant="outline" onClick={() => begin(true)}>
              Quick quote from inventory
            </Button>
            <CreateButton label="Build quote" onClick={() => begin()} />
          </div>
        }
      />
      <Toolbar />
      <div className="ops-subbar">
        <Field label="Quote status">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {["Draft", "Approved", "Shared", "Expired", "Superseded"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Button asChild variant="outline">
          <Link to="/admin/inventory">
            Inventory pricing <ArrowRight />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/admin/invoices">
            Invoices <ArrowRight />
          </Link>
        </Button>
      </div>
      {rows.length ? (
        <Table
          headers={[
            "Quotation / alias",
            "Property / dates",
            "Charges / deposit / total",
            "Version / validity",
            "Status",
            "Actions",
          ]}
        >
          {rows.map((q) => (
            <tr key={q.id}>
              <td>
                <strong>{q.finance?.number ?? "Legacy quotation"}</strong>
                <small>{w.enquiries.find((e) => e.id === q.enquiryId)?.alias}</small>
              </td>
              <td>
                {q.finance?.propertyName ??
                  w.properties.find(
                    (p) => p.id === w.units.find((u) => u.id === q.unitId)?.propertyId,
                  )?.name}
                <small>
                  {q.from} → {q.to}
                </small>
                <small>
                  {q.quantity} units · {q.finance?.basis ?? "Legacy nightly"}
                </small>
              </td>
              <td>
                {inr(q.finance?.charges ?? Math.round((q.total - q.deposit) * 100))}
                <small>Deposit {inr(Math.round(q.deposit * 100))}</small>
                <strong>{inr(Math.round(q.total * 100))}</strong>
              </td>
              <td>
                v{q.version}
                <small>{q.finance?.expiryIST.replace("T", " ") ?? q.expiry} IST</small>
              </td>
              <td>
                <Status>{quoteStatus(q)}</Status>
              </td>
              <td>
                <div className="ops-row-actions">
                  <ActionIcon
                    title={`Preview quote version ${q.version}`}
                    onClick={() => setDoc(q)}
                  >
                    <Eye />
                  </ActionIcon>
                  <ActionIcon title={`New version ${q.version}`} onClick={() => begin(false, q)}>
                    <Pencil />
                  </ActionIcon>
                  <ActionIcon
                    title={`Approve quote version ${q.version}`}
                    disabled={quoteStatus(q) !== "Draft"}
                    onClick={() => setApproval(q)}
                  >
                    <Check />
                  </ActionIcon>
                  <ActionIcon
                    title={`Manually mark shared version ${q.version}`}
                    disabled={!q.finance || quoteStatus(q) !== "Approved"}
                    onClick={() => setShared(q)}
                  >
                    <Share2 />
                  </ActionIcon>
                  <Button asChild variant="link" size="sm">
                    <Link to="/admin/bookings">
                      Reservations <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No matching quotations" />
      )}
      <Editor
        open={Boolean(draft)}
        title="Quote builder / new version"
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft && dispatch({ type: "financeQuote", value: draft })) setDraft(null);
        }}
        wide
      >
        {draft && (
          <>
            {error && (
              <p role="alert" className="ops-feedback error">
                {error}
              </p>
            )}
            <div className="ops-form-grid">
              <Field label="Qualified enquiry">
                <select
                  value={draft.enquiryId}
                  onChange={(e) => {
                    const enquiry = w.enquiries.find((x) => x.id === e.target.value);
                    if (enquiry) {
                      const u = w.units.find(
                        (u) =>
                          !u.archived &&
                          u.propertyId === enquiry.propertyId &&
                          u.roomType === enquiry.room,
                      );
                      patch(
                        {
                          enquiryId: enquiry.id,
                          unitId: u?.id ?? "",
                          alias: enquiry.alias,
                          from: enquiry.from,
                          count: nights(enquiry.from, enquiry.to),
                          guests: enquiry.guests,
                        },
                        true,
                      );
                    } else patch({ enquiryId: "" });
                  }}
                >
                  <option value="">Inventory quick quote (synthetic alias)</option>
                  {w.enquiries
                    .filter(
                      (e) => !e.archived && ["Qualified", "Quote", "Follow-up"].includes(e.stage),
                    )
                    .map((e) => (
                      <option value={e.id} key={e.id}>
                        {e.alias}
                      </option>
                    ))}
                </select>
                {(() => {
                  const e = w.enquiries.find((x) => x.id === draft.enquiryId);
                  const text = e
                    ? dailyBudgetText({
                        band: e.budgetBand,
                        basis: e.budgetBasis,
                        custom: e.dailyBudget === null ? "" : String(e.dailyBudget),
                        total: "",
                      })
                    : "";
                  return text ? (
                    <small className="fine-print">
                      Customer daily budget preference: {text}. Preference only — not a rate.
                    </small>
                  ) : null;
                })()}
              </Field>
              <Field label="Synthetic customer alias">
                <Input
                  value={draft.alias}
                  readOnly={Boolean(draft.enquiryId)}
                  onChange={(e) => patch({ alias: e.target.value })}
                />
              </Field>
              <Field label="Property / room / bed">
                <select
                  value={draft.unitId}
                  onChange={(e) => patch({ unitId: e.target.value }, true)}
                >
                  <option value="">Choose inventory</option>
                  {w.units
                    .filter(
                      (u) =>
                        !u.archived &&
                        (!draft.enquiryId ||
                          u.propertyId ===
                            w.enquiries.find((e) => e.id === draft.enquiryId)?.propertyId),
                    )
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {w.properties.find((p) => p.id === u.propertyId)?.name} / {u.name} /{" "}
                        {u.roomType}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Check-in">
                <Input
                  type="date"
                  readOnly={Boolean(draft.enquiryId)}
                  value={draft.from}
                  onChange={(e) => patch({ from: e.target.value }, true)}
                />
              </Field>
              <Field label="Nights (5–28; 28 = month)">
                <Input
                  type="number"
                  min="5"
                  max="28"
                  readOnly={Boolean(draft.enquiryId)}
                  value={draft.count}
                  onChange={(e) => patch({ count: Number(e.target.value) }, true)}
                />
              </Field>
              <Field label="Auto check-out">
                <Input value={addNights(draft.from, draft.count)} readOnly />
              </Field>
              <Field label="Guests">
                <Input
                  type="number"
                  min="1"
                  value={draft.guests}
                  onChange={(e) => patch({ guests: Number(e.target.value) })}
                />
              </Field>
              <Field label="Units">
                <Input
                  type="number"
                  min="1"
                  value={draft.quantity}
                  onChange={(e) => patch({ quantity: Number(e.target.value) }, true)}
                />
              </Field>
              <Field label="Pricing basis">
                <select
                  value={draft.basis}
                  onChange={(e) => patch({ basis: e.target.value as QuoteInput["basis"] }, true)}
                >
                  <option>Nightly</option>
                  <option>Package</option>
                  <option>Custom</option>
                </select>
              </Field>
              {draft.basis === "Custom" && (
                <>
                  <AmountField
                    label="Custom stay INR / unit"
                    nullable
                    value={draft.custom}
                    onChange={(custom) => patch({ custom }, true)}
                  />
                  <Field label="Custom approval reason">
                    <Input
                      value={draft.customReason}
                      onChange={(e) => patch({ customReason: e.target.value })}
                    />
                  </Field>
                  <label className="ops-check">
                    <input
                      type="checkbox"
                      checked={draft.customApproved}
                      onChange={(e) => patch({ customApproved: e.target.checked })}
                    />
                    Explicit custom price approval
                  </label>
                </>
              )}
              <Field label="Expiry date and time IST">
                <Input
                  type="datetime-local"
                  value={draft.expiryIST}
                  onChange={(e) => patch({ expiryIST: e.target.value })}
                />
              </Field>
              <AmountField
                label="Discount INR"
                value={draft.discount}
                onChange={(discount) => patch({ discount: discount ?? 0 })}
              />
              <AmountField
                label="Refundable deposit INR (no default tax)"
                value={draft.deposit}
                onChange={(deposit) => patch({ deposit: deposit ?? 0 })}
              />
              <AmountField
                label="Booking token INR (not collected)"
                value={draft.token}
                onChange={(token) => patch({ token: token ?? 0 })}
              />
            </div>
            <h3>Itemized charges</h3>
            <label className="ops-check">
              <input
                type="checkbox"
                checked={tax}
                onChange={(e) => {
                  setTax(e.target.checked);
                  if (!e.target.checked)
                    patch({
                      lines: draft.lines.map((l) => ({ ...l, taxBps: 0, inclusive: false })),
                    });
                }}
              />
              Manually configure explicit line tax — no GST assumed
            </label>
            <LinesEditor
              lines={draft.lines}
              onChange={(lines) => patch({ lines })}
              lockRent
              taxEnabled={tax}
            />
            <Field label="Applicable lock-in / notice / cancellation / extension terms">
              <Textarea
                value={draft.terms}
                onChange={(e) => patch({ terms: e.target.value })}
                placeholder="Supply applicable terms explicitly, or state which remain unknown."
              />
            </Field>
            <TotalStrip
              lines={draft.lines}
              discount={draft.discount}
              deposit={draft.deposit}
              token={draft.token}
            />
          </>
        )}
      </Editor>
      <Confirm
        open={Boolean(approval)}
        title="Approve this training quote?"
        description="Explicit local approval of this immutable version only; not a reservation or customer confirmation."
        onClose={() => setApproval(null)}
        onConfirm={() => {
          if (approval && dispatch({ type: "approveQuote", id: approval.id })) setApproval(null);
        }}
      />
      <Confirm
        open={Boolean(shared)}
        title="Manually confirm quote shared?"
        description="Record only your manual training assertion. Opening a share intent never marks delivery or sends a message."
        onClose={() => setShared(null)}
        onConfirm={() => {
          if (shared && dispatch({ type: "shareQuote", id: shared.id })) setShared(null);
        }}
      />
      <DocumentDialog quote={doc} onClose={() => setDoc(null)} />
    </>
  );
}
