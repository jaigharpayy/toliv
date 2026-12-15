import { budgetBases, budgetChoices } from "@/features/explore/budget";
import { accommodationTypes, segments, stayCategories } from "@/features/stay-request/requirement";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Pencil, Archive, Columns3, List, Check, Copy, ArrowRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addNights, nights } from "@/features/explore/inventory";
import { useAdmin } from "./state";
import {
  blankEnquiry,
  id,
  matchingEnquiries,
  parseEnquiry,
  quoteMath,
  stages,
  today,
  type Enquiry,
  type Quote,
  type Rate,
  type Stage,
  type Booking,
} from "./model";
import {
  ActionIcon,
  Confirm,
  CreateButton,
  Editor,
  Empty,
  Field,
  Money,
  OperatorSelect,
  PageHeading,
  PropertySelect,
  Status,
  Table,
  Toolbar,
} from "./ui";
export function EnquiriesPage() {
  const { w, filters, dispatch } = useAdmin();
  const [draft, setDraft] = useState<Enquiry | null>(null);
  const [paste, setPaste] = useState("");
  const [board, setBoard] = useState(false);
  const [archive, setArchive] = useState<Enquiry | null>(null);
  const rows = matchingEnquiries(w, filters);
  const update = (key: keyof Enquiry, value: unknown) =>
    draft && setDraft({ ...draft, [key]: value });
  const open = (e: Enquiry) => {
    setDraft(structuredClone(e));
    setPaste("");
  };
  const actions = (e: Enquiry) => (
    <div className="ops-row-actions">
      <ActionIcon title={`Edit ${e.alias}`} onClick={() => open(e)}>
        <Pencil />
      </ActionIcon>
      <ActionIcon title={`Archive ${e.alias}`} onClick={() => setArchive(e)}>
        <Archive />
      </ActionIcon>
      {["New", "Quote"].includes(e.stage) && (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            dispatch({
              type: "enquiry",
              value: { ...e, stage: e.stage === "New" ? "Qualified" : "Follow-up" },
            })
          }
        >
          {e.stage === "New" ? "Qualify" : "Follow up"}
        </Button>
      )}
    </div>
  );
  return (
    <>
      <PageHeading
        eyebrow="MANUAL CAPTURE"
        title="Enquiries"
        description="Synthetic enquiries only. No WhatsApp ingestion or outbound sending."
        action={<CreateButton label="Capture enquiry" onClick={() => open(blankEnquiry())} />}
      />
      <Toolbar />
      <div className="ops-subbar">
        <span>{rows.length} enquiries</span>
        <div className="flex gap-1">
          <ActionIcon title="Table view" onClick={() => setBoard(false)}>
            <List />
          </ActionIcon>
          <ActionIcon title="Kanban view" onClick={() => setBoard(true)}>
            <Columns3 />
          </ActionIcon>
          <Button asChild variant="outline">
            <Link to="/admin/quotes">
              Build a quote <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
      {!rows.length ? (
        <Empty title="No matching enquiries" />
      ) : board ? (
        <div className="ops-kanban">
          {stages.map((stage) => (
            <section key={stage}>
              <h3>
                {stage}
                <Status>{rows.filter((e) => e.stage === stage).length}</Status>
              </h3>
              {rows
                .filter((e) => e.stage === stage)
                .map((e) => (
                  <article key={e.id}>
                    <strong>{e.alias}</strong>
                    <p>
                      {w.properties.find((p) => p.id === e.propertyId)?.name ?? "Property unknown"}
                    </p>
                    <small>
                      {e.from || "Dates unknown"} · {e.owner || "Unassigned"}
                    </small>
                    {actions(e)}
                  </article>
                ))}
            </section>
          ))}
        </div>
      ) : (
        <Table
          headers={[
            "Enquiry",
            "Property / dates",
            "Guests / budget",
            "Stage / consent",
            "Owner / source",
            "Actions",
          ]}
        >
          {rows.map((e) => (
            <tr key={e.id}>
              <td>
                <strong>{e.alias}</strong>
                <small>{e.purpose || "Purpose unknown"}</small>
              </td>
              <td>
                {w.properties.find((p) => p.id === e.propertyId)?.name ?? "Unknown"}
                <small>
                  {e.from || "Unknown"} → {e.to || "Unknown"} · {nights(e.from, e.to) || "?"} nights
                </small>
              </td>
              <td>
                {e.guests} guest(s)
                <small>
                  <Money value={e.budget} />
                </small>
              </td>
              <td>
                <Status>{e.stage}</Status>
                <small>Consent: {e.consent}</small>
              </td>
              <td>
                {e.owner || "Unassigned"}
                <small>{e.channel}</small>
              </td>
              <td>{actions(e)}</td>
            </tr>
          ))}
        </Table>
      )}
      <Editor
        open={Boolean(draft)}
        title="Capture / edit synthetic enquiry"
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft && dispatch({ type: "enquiry", value: draft })) setDraft(null);
        }}
        wide
      >
        {draft && (
          <>
            <Field label="Paste structured training request (never real PII)">
              <Textarea
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                placeholder={
                  "Property: Training House A\nRoom type: Private\nCheck-in: YYYY-MM-DD\nDuration: 5 nights\nGuests: 1"
                }
              />
            </Field>
            <Button
              variant="outline"
              onClick={() => setDraft({ ...draft, ...parseEnquiry(paste, w) })}
            >
              Parse editable fields
            </Button>
            <div className="ops-form-grid mt-4">
              <Field label="Synthetic guest alias">
                <Input value={draft.alias} onChange={(e) => update("alias", e.target.value)} />
              </Field>
              <Field label="Property">
                <PropertySelect
                  value={draft.propertyId}
                  onChange={(propertyId) => {
                    const p = w.properties.find((p) => p.id === propertyId);
                    setDraft({
                      ...draft,
                      propertyId,
                      area: p?.locality ?? "",
                      room: p?.rooms[0] ?? "",
                    });
                  }}
                />
              </Field>
              <Field label="Area">
                <Input value={draft.area} onChange={(e) => update("area", e.target.value)} />
              </Field>
              <Field label="Room type">
                <select value={draft.room} onChange={(e) => update("room", e.target.value)}>
                  <option value="">Unknown</option>
                  {w.properties
                    .find((p) => p.id === draft.propertyId)
                    ?.rooms.map((room) => (
                      <option key={room}>{room}</option>
                    ))}
                </select>
              </Field>
              <Field label="Check-in">
                <Input
                  type="date"
                  value={draft.from}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      from: e.target.value,
                      to: addNights(e.target.value, nights(draft.from, draft.to) || 5),
                    })
                  }
                />
              </Field>
              <Field label="Duration (5–28 nights)">
                <Input
                  type="number"
                  min="5"
                  max="28"
                  value={nights(draft.from, draft.to) || ""}
                  onChange={(e) => update("to", addNights(draft.from, Number(e.target.value)))}
                />
                <small>1 month = 28 nights</small>
              </Field>
              <Field label="Check-out">
                <Input
                  type="date"
                  value={draft.to}
                  onChange={(e) => update("to", e.target.value)}
                />
              </Field>
              <Field label="Guests">
                <Input
                  type="number"
                  min="1"
                  value={draft.guests}
                  onChange={(e) => update("guests", Number(e.target.value))}
                />
              </Field>
              <Field label="Total budget INR (optional)">
                <Input
                  type="number"
                  min="0"
                  value={draft.budget ?? ""}
                  onChange={(e) => update("budget", e.target.value ? Number(e.target.value) : null)}
                />
              </Field>
              <Field label="Daily budget band (preference)">
                <select
                  value={draft.budgetBand}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      budgetBand: e.target.value,
                      dailyBudget: e.target.value === "custom" ? draft.dailyBudget : null,
                    })
                  }
                >
                  <option value="">Unknown</option>
                  {budgetChoices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              {draft.budgetBand === "custom" && (
                <Field label="Custom daily budget INR">
                  <Input
                    type="number"
                    min="100"
                    value={draft.dailyBudget ?? ""}
                    onChange={(e) =>
                      update("dailyBudget", e.target.value ? Number(e.target.value) : null)
                    }
                  />
                </Field>
              )}
              <Field label="Budget basis">
                <select
                  value={draft.budgetBasis}
                  onChange={(e) => update("budgetBasis", e.target.value)}
                >
                  <option value="">Unknown</option>
                  {budgetBases.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Accommodation preference">
                <select
                  value={draft.accommodation}
                  onChange={(e) => update("accommodation", e.target.value)}
                >
                  <option value="">Unknown</option>
                  {accommodationTypes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Stay category">
                <select
                  value={draft.stayCategory}
                  onChange={(e) => update("stayCategory", e.target.value)}
                >
                  <option value="">Unknown</option>
                  {stayCategories.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Must-have amenities (preference)">
                <Input
                  value={draft.amenityMust}
                  onChange={(e) => update("amenityMust", e.target.value)}
                />
              </Field>
              <Field label="Nice-to-have amenities (preference)">
                <Input
                  value={draft.amenityNice}
                  onChange={(e) => update("amenityNice", e.target.value)}
                />
              </Field>
              <Field label="Deposit preference">
                <Input
                  value={draft.depositPreference}
                  onChange={(e) => update("depositPreference", e.target.value)}
                />
              </Field>
              <Field label="Meals / kitchen / laundry">
                <Input
                  value={draft.homePreferences}
                  onChange={(e) => update("homePreferences", e.target.value)}
                />
              </Field>
              <Field label="Segment">
                <select value={draft.segment} onChange={(e) => update("segment", e.target.value)}>
                  <option value="">Unknown</option>
                  {segments.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Purpose">
                <Input value={draft.purpose} onChange={(e) => update("purpose", e.target.value)} />
              </Field>
              <Field label="Assigned operator">
                <OperatorSelect value={draft.owner} onChange={(owner) => update("owner", owner)} />
              </Field>
              <Field label="Channel">
                <select value={draft.channel} onChange={(e) => update("channel", e.target.value)}>
                  {[
                    "WhatsApp manual",
                    "Phone manual",
                    "Owner referral",
                    "Employer request",
                    "Unknown",
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Consent">
                <select value={draft.consent} onChange={(e) => update("consent", e.target.value)}>
                  {["Unknown", "Recorded", "Declined"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Stage">
                <select value={draft.stage} onChange={(e) => update("stage", e.target.value)}>
                  {stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="Exception / lost reason">
                <Textarea value={draft.reason} onChange={(e) => update("reason", e.target.value)} />
              </Field>
              <Field label="Canonical property link (no personal data)">
                <Input
                  value={draft.propertyLink}
                  onChange={(e) => update("propertyLink", e.target.value)}
                />
              </Field>
            </div>
          </>
        )}
      </Editor>
      <Confirm
        open={Boolean(archive)}
        title="Archive enquiry?"
        description="Local history remains. Active reservations must be resolved first."
        onClose={() => setArchive(null)}
        onConfirm={() => {
          if (archive && dispatch({ type: "archive", collection: "enquiries", id: archive.id }))
            setArchive(null);
        }}
      />
    </>
  );
}
export { QuotesPage } from "./quotations";
export function BookingsPage() {
  const { w, filters, dispatch } = useAdmin();
  const [confirm, setConfirm] = useState<Quote | null>(null);
  const [edit, setEdit] = useState<Booking | null>(null);
  const [mode, setMode] = useState<"extend" | "cancel">("extend");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const enquiryIds = new Set(matchingEnquiries(w, filters).map((e) => e.id));
  const rows = w.bookings.filter((b) => !b.archived && enquiryIds.has(b.enquiryId));
  const available = w.quotes.filter(
    (q) =>
      q.approved &&
      !q.archived &&
      !w.bookings.some((b) => b.enquiryId === q.enquiryId && b.status !== "Cancelled"),
  );
  return (
    <>
      <PageHeading
        eyebrow="EXPLICIT RESERVATIONS"
        title="Bookings"
        description="Training confirmations only. Unknown inventory and overlapping holds cannot be reserved."
      />
      <Toolbar />
      <h2 className="ops-section-title">Approved quotes awaiting local confirmation</h2>
      {available.length ? (
        <div className="ops-approval-list">
          {available.map((q) => (
            <div key={q.id}>
              <span>
                {w.enquiries.find((e) => e.id === q.enquiryId)?.alias} · v{q.version} ·{" "}
                <Money value={q.total} />
              </span>
              <Button variant="outline" onClick={() => setConfirm(q)}>
                Confirm reservation locally
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <Empty title="No approved quotes awaiting confirmation" />
      )}
      <h2 className="ops-section-title">Reservations</h2>
      {rows.length ? (
        <Table headers={["Guest alias / room", "Dates", "Status", "Actions"]}>
          {rows.map((b) => (
            <tr key={b.id}>
              <td>
                <strong>{w.enquiries.find((e) => e.id === b.enquiryId)?.alias}</strong>
                <small>
                  {w.units.find((u) => u.id === b.unitId)?.name} · quantity {b.quantity}
                </small>
              </td>
              <td>
                {b.from} → {b.to}
                <small>{nights(b.from, b.to)} nights</small>
              </td>
              <td>
                <Status>{b.status}</Status>
                <small>{b.reason}</small>
              </td>
              <td>
                <div className="ops-row-actions">
                  {b.status === "Confirmed" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        dispatch({
                          type: "booking",
                          id: b.id,
                          status: "Checked-in",
                          reason: "Explicit training arrival action",
                        })
                      }
                    >
                      Check in
                    </Button>
                  )}
                  {b.status === "Checked-in" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        dispatch({
                          type: "booking",
                          id: b.id,
                          status: "Checked-out",
                          reason: "Explicit training departure action",
                        })
                      }
                    >
                      Check out
                    </Button>
                  )}
                  {["Confirmed", "Checked-in"].includes(b.status) && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEdit(b);
                          setMode("extend");
                          setTo(addNights(b.to, 1));
                          setReason("");
                        }}
                      >
                        Extend
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEdit(b);
                          setMode("cancel");
                          setReason("");
                        }}
                      >
                        Cancel booking
                      </Button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No locally confirmed reservations" />
      )}
      <Confirm
        open={Boolean(confirm)}
        title="Confirm local training reservation?"
        description="Rechecks every date for capacity conflicts. This creates a local hold only, not a customer confirmation."
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm && dispatch({ type: "confirm", quoteId: confirm.id })) setConfirm(null);
        }}
      />
      <Editor
        open={Boolean(edit)}
        title={mode === "extend" ? "Extend local reservation" : "Cancel local reservation"}
        onClose={() => setEdit(null)}
        onSave={() => {
          if (
            edit &&
            dispatch(
              mode === "extend"
                ? { type: "booking", id: edit.id, status: edit.status, to, reason }
                : { type: "booking", id: edit.id, status: "Cancelled", reason },
            )
          )
            setEdit(null);
        }}
      >
        {mode === "extend" && (
          <Field label="New checkout (total reservation 5–28 nights)">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        )}
        <Field
          label={mode === "extend" ? "Agreed extension terms / reason" : "Cancellation reason"}
        >
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Editor>
    </>
  );
}
