import { FinanceSummary, FinanceSettings } from "./invoices";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Download,
  Pencil,
  Archive,
  Check,
  AlertTriangle,
  CalendarDays,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addNights, nights } from "@/features/explore/inventory";
import { useAdmin } from "./state";
import {
  id,
  metrics,
  reportCsv,
  today,
  type Task,
  type Owner,
  type Cohort,
  type Settings,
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
export function OverviewPage() {
  const { w, filters, dispatch } = useAdmin();
  const m = metrics(w, filters);
  return (
    <>
      <PageHeading
        eyebrow="DAILY OPERATIONS"
        title="Your operating picture"
        description="Counts and denominators from this browser’s training records only."
        action={
          <Button asChild>
            <Link to="/admin/enquiries">
              Open inbox <ArrowRight />
            </Link>
          </Button>
        }
      />
      <Toolbar />
      {!w.properties.length && !w.enquiries.length && (
        <div className="ops-first-run">
          <div>
            <h2>Start with a clear workspace.</h2>
            <p>No actual metrics or operational data are connected.</p>
          </div>
          <Button variant="outline" onClick={() => dispatch({ type: "training" })}>
            Load synthetic training records
          </Button>
        </div>
      )}
      <div className="ops-metrics">
        {[
          ["Enquiries", m.total, "All matching records"],
          ["Locally confirmed", m.confirmed, `${m.confirmed} / ${m.total} enquiries`],
          [
            "Conversion",
            m.conversion === null ? "Unknown" : `${m.conversion}%`,
            "Local confirmations / enquiries",
          ],
          ["Inventory coverage", `${m.known} / ${m.units}`, "Known room-days today"],
        ].map(([label, value, note]) => (
          <div key={String(label)}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </div>
        ))}
      </div>
      <FinanceSummary />
      <div className="ops-overview-grid">
        <section>
          <div className="ops-section-head">
            <h2>Enquiry pipeline</h2>
            <Button variant="link" asChild>
              <Link to="/admin/enquiries">
                View <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="ops-pipeline">
            {m.stageCounts.map((s) => (
              <div key={s.stage}>
                <span>{s.stage}</span>
                <div>
                  <progress value={s.count} max={s.denominator || 1} />
                  <strong>{s.count}</strong>
                </div>
                <small>of {s.denominator} enquiries</small>
              </div>
            ))}
          </div>
        </section>
        <section>
          <div className="ops-section-head">
            <h2>Inventory & listing readiness</h2>
            <Button asChild variant="link">
              <Link to="/admin/properties">
                Review <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="ops-readiness">
            <BuildingMark />
            <strong>
              {m.complete} / {m.properties}
            </strong>
            <p>Properties with all tracked fields filled</p>
            <small>Published PG tiers never become exact stay quotes.</small>
          </div>
        </section>
      </div>
      <div className="ops-overview-grid">
        <section>
          <h2 className="ops-section-title">Today’s movement</h2>
          <Table headers={["Action", "Reservation", "Date"]}>
            {[
              ...m.arrivals.map((b) => ({ ...b, action: "Arrival" })),
              ...m.departures.map((b) => ({ ...b, action: "Departure" })),
            ].map((b) => (
              <tr key={b.id + b.action}>
                <td>{b.action}</td>
                <td>{w.enquiries.find((e) => e.id === b.enquiryId)?.alias}</td>
                <td>{b.action === "Arrival" ? b.from : b.to}</td>
              </tr>
            ))}
          </Table>
          {!m.arrivals.length && !m.departures.length && (
            <Empty title="No arrivals or departures today" />
          )}
        </section>
        <section>
          <h2 className="ops-section-title">Attention queue</h2>
          <div className="ops-attention">
            <div aria-disabled="true">
              <AlertTriangle />
              <span>
                <strong>{m.overdue.length} overdue actions</strong>
                <small>Open tasks past SLA date</small>
              </span>
            </div>
            <Link to="/admin/enquiries">
              <Activity />
              <span>
                <strong>{m.exceptions.length} enquiry exceptions</strong>
                <small>Missing property, dates or consent</small>
              </span>
              <ArrowRight />
            </Link>
          </div>
        </section>
      </div>
      <h2 className="ops-section-title">Source conversion</h2>
      <Table headers={["Source", "Enquiries", "Confirmed stage", "Denominator"]}>
        {m.channels.map((c) => (
          <tr key={c.channel}>
            <td>{c.channel}</td>
            <td>{c.count}</td>
            <td>{c.confirmed}</td>
            <td>
              {c.confirmed} / {c.count}
            </td>
          </tr>
        ))}
      </Table>
      {!m.channels.length && <Empty title="No source records yet" />}
    </>
  );
}
function BuildingMark() {
  return <CalendarDays className="text-primary" />;
}
export function TasksPage() {
  const { w, filters, dispatch } = useAdmin();
  const [draft, setDraft] = useState<Task | null>(null);
  const [archive, setArchive] = useState<Task | null>(null);
  const rows = w.tasks.filter(
    (t) =>
      !t.archived &&
      (!filters.from || t.due >= filters.from) &&
      (!filters.to || t.due <= filters.to) &&
      `${t.title} ${t.owner} ${t.reason}`.toLowerCase().includes(filters.query.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="SLA & HANDOFFS"
        title="Tasks"
        description="Assignment, due dates, exception reasons and local follow-through."
        action={
          <CreateButton
            label="Add task"
            onClick={() =>
              setDraft({
                id: id("task"),
                archived: false,
                title: "",
                enquiryId: "",
                owner: w.settings.team[0] ?? "",
                due: today(),
                priority: "Normal",
                status: "Open",
                reason: "",
              })
            }
          />
        }
      />
      <Toolbar />
      {rows.length ? (
        <Table
          headers={["Action", "Assigned / linked enquiry", "Due / priority", "Status", "Controls"]}
        >
          {rows.map((t) => (
            <tr key={t.id}>
              <td>
                <strong>{t.title}</strong>
                <small>{t.reason || "No exception noted"}</small>
              </td>
              <td>
                {t.owner}
                <small>{w.enquiries.find((e) => e.id === t.enquiryId)?.alias ?? "Unlinked"}</small>
              </td>
              <td>
                {t.due}
                <small>
                  {t.priority} {t.status === "Open" && t.due < today() ? "· Overdue" : ""}
                </small>
              </td>
              <td>
                <Status>{t.status}</Status>
              </td>
              <td>
                <ActionIcon
                  title={`Edit task ${t.title}`}
                  onClick={() => setDraft(structuredClone(t))}
                >
                  <Pencil />
                </ActionIcon>
                <ActionIcon
                  title={`Complete task ${t.title}`}
                  disabled={t.status === "Done"}
                  onClick={() => dispatch({ type: "task", value: { ...t, status: "Done" } })}
                >
                  <Check />
                </ActionIcon>
                <ActionIcon title={`Archive task ${t.title}`} onClick={() => setArchive(t)}>
                  <Archive />
                </ActionIcon>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No matching tasks" />
      )}
      <Editor
        open={Boolean(draft)}
        title="Task / follow-up"
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft && dispatch({ type: "task", value: draft })) setDraft(null);
        }}
      >
        {draft && (
          <div className="ops-form-grid">
            <Field label="Task title">
              <Input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </Field>
            <Field label="Assigned operator">
              <OperatorSelect
                value={draft.owner}
                onChange={(owner) => setDraft({ ...draft, owner })}
              />
            </Field>
            <Field label="SLA due date">
              <Input
                type="date"
                value={draft.due}
                onChange={(e) => setDraft({ ...draft, due: e.target.value })}
              />
            </Field>
            <Field label="Priority">
              <select
                value={draft.priority}
                onChange={(e) =>
                  setDraft({ ...draft, priority: e.target.value as Task["priority"] })
                }
              >
                {["High", "Normal", "Low"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="Linked enquiry">
              <select
                value={draft.enquiryId}
                onChange={(e) => setDraft({ ...draft, enquiryId: e.target.value })}
              >
                <option value="">None</option>
                {w.enquiries
                  .filter((e) => !e.archived)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.alias}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Handoff / exception reason">
              <Textarea
                value={draft.reason}
                onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Editor>
      <Confirm
        open={Boolean(archive)}
        title="Archive task?"
        description="This local training task remains in archive history."
        onClose={() => setArchive(null)}
        onConfirm={() => {
          if (archive && dispatch({ type: "archive", collection: "tasks", id: archive.id }))
            setArchive(null);
        }}
      />
    </>
  );
}
export function OwnersPage() {
  const { w, filters, dispatch } = useAdmin();
  const [draft, setDraft] = useState<Owner | null>(null);
  const [archive, setArchive] = useState<Owner | null>(null);
  const rows = w.owners.filter(
    (o) =>
      !o.archived &&
      (!filters.property || o.propertyId === filters.property) &&
      o.alias.toLowerCase().includes(filters.query.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="ONBOARDING"
        title="Owners"
        description="Synthetic property contacts and agreement checklists. No real contact details."
        action={
          <CreateButton
            label="Add training owner"
            onClick={() =>
              setDraft({
                id: id("owner"),
                archived: false,
                alias: "",
                propertyId: "",
                contact: "Training contact alias only",
                agreement: false,
                identity: false,
                photos: false,
                terms: false,
                status: "New",
              })
            }
          />
        }
      />
      <Toolbar />
      {rows.length ? (
        <Table headers={["Owner alias", "Property", "Agreement readiness", "State", "Actions"]}>
          {rows.map((o) => (
            <tr key={o.id}>
              <td>
                <strong>{o.alias}</strong>
                <small>{o.contact}</small>
              </td>
              <td>{w.properties.find((p) => p.id === o.propertyId)?.name}</td>
              <td>
                {[o.agreement, o.identity, o.photos, o.terms].filter(Boolean).length} / 4 checks
              </td>
              <td>
                <Status>{o.status}</Status>
              </td>
              <td>
                <ActionIcon
                  title={`Edit owner ${o.alias}`}
                  onClick={() => setDraft(structuredClone(o))}
                >
                  <Pencil />
                </ActionIcon>
                <ActionIcon title={`Archive owner ${o.alias}`} onClick={() => setArchive(o)}>
                  <Archive />
                </ActionIcon>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No training owner records" />
      )}
      <Editor
        open={Boolean(draft)}
        title="Training owner onboarding"
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft && dispatch({ type: "owner", value: draft })) setDraft(null);
        }}
      >
        {draft && (
          <div className="ops-form-grid">
            <Field label="Synthetic owner alias">
              <Input
                value={draft.alias}
                onChange={(e) => setDraft({ ...draft, alias: e.target.value })}
              />
            </Field>
            <Field label="Synthetic contact alias (no phone/email)">
              <Input
                value={draft.contact}
                onChange={(e) => setDraft({ ...draft, contact: e.target.value })}
              />
            </Field>
            <Field label="Property">
              <PropertySelect
                value={draft.propertyId}
                onChange={(propertyId) => setDraft({ ...draft, propertyId })}
              />
            </Field>
            <Field label="Readiness state">
              <select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as Owner["status"] })}
              >
                {["New", "Review", "Ready"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            {(["agreement", "identity", "photos", "terms"] as const).map((k) => (
              <label className="ops-check" key={k}>
                <input
                  type="checkbox"
                  checked={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })}
                />
                {k} checklist complete (training only)
              </label>
            ))}
          </div>
        )}
      </Editor>
      <Confirm
        open={Boolean(archive)}
        title="Archive training owner?"
        description="No external listing or contact is changed."
        onClose={() => setArchive(null)}
        onConfirm={() => {
          if (archive && dispatch({ type: "archive", collection: "owners", id: archive.id }))
            setArchive(null);
        }}
      />
    </>
  );
}
export function RelocationPage() {
  const { w, filters, dispatch } = useAdmin();
  const [draft, setDraft] = useState<Cohort | null>(null);
  const rows = w.cohorts.filter(
    (c) =>
      !c.archived &&
      (!filters.from || c.from >= filters.from) &&
      (!filters.to || c.from <= filters.to) &&
      (!filters.property || c.propertyId === filters.property) &&
      `${c.name} ${c.employer}`.toLowerCase().includes(filters.query.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="EMPLOYER REQUESTS"
        title="Relocation"
        description="14-night defaults, synthetic cohorts, funding and local approval states."
        action={
          <CreateButton
            label="Create cohort"
            onClick={() =>
              setDraft({
                id: id("cohort"),
                archived: false,
                name: "",
                employer: "",
                propertyId: "",
                from: today(),
                to: addNights(today(), 14),
                members: 1,
                allowance: 0,
                funding: "Employer",
                approval: "Requested",
                quoteId: "",
              })
            }
          />
        }
      />
      <Toolbar />
      {rows.length ? (
        <Table
          headers={[
            "Cohort / employer",
            "Dates / members",
            "Funding / allowance",
            "Linked quote",
            "Approval",
            "Edit",
          ]}
        >
          {rows.map((c) => (
            <tr key={c.id}>
              <td>
                <strong>{c.name}</strong>
                <small>{c.employer}</small>
              </td>
              <td>
                {c.from} → {c.to}
                <small>
                  {nights(c.from, c.to)} nights · {c.members} member(s)
                </small>
              </td>
              <td>
                {c.funding}
                <small>
                  <Money value={c.allowance} />
                </small>
              </td>
              <td>
                {w.quotes.find((q) => q.id === c.quoteId)
                  ? `Version ${w.quotes.find((q) => q.id === c.quoteId)?.version}`
                  : "Unknown"}
              </td>
              <td>
                <Status>{c.approval} locally</Status>
              </td>
              <td>
                <ActionIcon
                  title={`Edit cohort ${c.name}`}
                  onClick={() => setDraft(structuredClone(c))}
                >
                  <Pencil />
                </ActionIcon>
                <ActionIcon
                  title={`Archive cohort ${c.name}`}
                  onClick={() => setDraft({ ...c, archived: true })}
                >
                  <Archive />
                </ActionIcon>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No employer training requests" />
      )}
      <Editor
        open={Boolean(draft)}
        title="Relocation cohort"
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft && dispatch({ type: "cohort", value: draft })) setDraft(null);
        }}
      >
        {draft && (
          <div className="ops-form-grid">
            <Field label="Synthetic cohort name">
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <Field label="Synthetic employer alias">
              <Input
                value={draft.employer}
                onChange={(e) => setDraft({ ...draft, employer: e.target.value })}
              />
            </Field>
            <Field label="Property">
              <PropertySelect
                value={draft.propertyId}
                onChange={(propertyId) => setDraft({ ...draft, propertyId })}
              />
            </Field>
            <Field label="Arrival">
              <Input
                type="date"
                value={draft.from}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    from: e.target.value,
                    to: addNights(e.target.value, nights(draft.from, draft.to) || 14),
                  })
                }
              />
            </Field>
            <Field label="Duration (5–28 nights)">
              <Input
                type="number"
                min="5"
                max="28"
                value={nights(draft.from, draft.to)}
                onChange={(e) =>
                  setDraft({ ...draft, to: addNights(draft.from, Number(e.target.value)) })
                }
              />
              <small>1 month = 28 nights</small>
            </Field>
            <Field label="Members">
              <Input
                type="number"
                min="1"
                value={draft.members}
                onChange={(e) => setDraft({ ...draft, members: Number(e.target.value) })}
              />
            </Field>
            <Field label="Allowance INR">
              <Input
                type="number"
                min="0"
                value={draft.allowance}
                onChange={(e) => setDraft({ ...draft, allowance: Number(e.target.value) })}
              />
            </Field>
            <Field label="Funding">
              <select
                value={draft.funding}
                onChange={(e) =>
                  setDraft({ ...draft, funding: e.target.value as Cohort["funding"] })
                }
              >
                {["Employer", "Allowance", "Employee"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="Linked local quote">
              <select
                value={draft.quoteId}
                onChange={(e) => setDraft({ ...draft, quoteId: e.target.value })}
              >
                <option value="">No quote</option>
                {w.quotes.map((q) => (
                  <option key={q.id} value={q.id}>
                    {w.enquiries.find((e) => e.id === q.enquiryId)?.alias} v{q.version}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Local approval">
              <select
                value={draft.approval}
                onChange={(e) =>
                  setDraft({ ...draft, approval: e.target.value as Cohort["approval"] })
                }
              >
                {["Requested", "Approved", "Declined"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
          </div>
        )}
      </Editor>
    </>
  );
}
export function ReportsPage() {
  const { w, filters, setFilters } = useAdmin();
  const m = metrics(w, filters);
  const [exported, setExported] = useState("");
  const download = () => {
    const blob = new Blob([reportCsv(w, filters)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "toliv-training-enquiries.csv";
    a.click();
    URL.revokeObjectURL(url);
    setExported(`${m.total} local enquiry records exported.`);
  };
  return (
    <>
      <PageHeading
        eyebrow="LOCAL RECORDS, EXPLICIT DENOMINATORS"
        title="Reports"
        description="Date, zone, property, source and cohort analysis. No actual company performance is implied."
        action={
          <Button onClick={download}>
            <Download />
            Export local CSV
          </Button>
        }
      />
      <Toolbar />
      <div className="ops-subbar">
        <Field label="Channel">
          <select
            value={filters.channel}
            onChange={(e) => setFilters({ ...filters, channel: e.target.value })}
          >
            <option value="">All channels</option>
            {Array.from(new Set(w.enquiries.map((e) => e.channel))).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <span>{m.total} matching local enquiries</span>
      </div>
      {exported && (
        <p className="ops-feedback" role="status">
          {exported}
        </p>
      )}
      <h2 className="ops-section-title">Current-stage distribution</h2>
      <Table headers={["Pipeline stage", "Records at stage", "Denominator", "Share"]}>
        {m.stageCounts.map((s) => (
          <tr key={s.stage}>
            <td>{s.stage}</td>
            <td>{s.count}</td>
            <td>{s.denominator} enquiries</td>
            <td>{s.denominator ? `${Math.round((s.count / s.denominator) * 100)}%` : "Unknown"}</td>
          </tr>
        ))}
      </Table>
      <h2 className="ops-section-title">Source conversion</h2>
      <Table headers={["Channel", "Enquiries", "Confirmed / checked in / out", "Conversion"]}>
        {m.channels.map((c) => (
          <tr key={c.channel}>
            <td>{c.channel}</td>
            <td>{c.count}</td>
            <td>
              {c.confirmed} / {c.count}
            </td>
            <td>{c.count ? `${Math.round((c.confirmed / c.count) * 100)}%` : "Unknown"}</td>
          </tr>
        ))}
      </Table>
      <h2 className="ops-section-title">Employer cohorts</h2>
      <Table headers={["Cohort", "Members", "Allowance", "Funding", "Local approval"]}>
        {w.cohorts
          .filter(
            (c) =>
              !c.archived &&
              (!filters.property || c.propertyId === filters.property) &&
              (!filters.from || c.from >= filters.from) &&
              (!filters.to || c.from <= filters.to),
          )
          .map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td>{c.members}</td>
              <td>
                <Money value={c.allowance} />
              </td>
              <td>{c.funding}</td>
              <td>{c.approval}</td>
            </tr>
          ))}
      </Table>
      <p className="fine-print mt-4">
        Pipeline figures are current-stage counts, not historical conversion events. Export excludes
        contact information and protects CSV formula cells.
      </p>
    </>
  );
}
export function SettingsPage() {
  const { w, dispatch } = useAdmin();
  const [draft, setDraft] = useState<Settings>(structuredClone(w.settings));
  const [saved, setSaved] = useState(false);
  const capabilities = [
    "Read",
    "Capture enquiry",
    "Manage tasks",
    "Edit inventory",
    "Approve quote",
    "Confirm booking",
  ];
  return (
    <>
      <PageHeading
        eyebrow="CONFIGURATION PREVIEW"
        title="Settings & audit"
        description="Role configuration does not enforce permissions. This console has no staff authentication."
      />
      <div className="ops-security-warning">
        <AlertTriangle />
        <div>
          <strong>Publication blocked</strong>
          <p>
            Verified server-side staff authentication, RBAC, access controls, audit retention and a
            protected admin deployment are required before real operational use.
          </p>
        </div>
      </div>
      <div className="ops-form-grid ops-settings-form">
        <Field label="Zones (comma separated)">
          <Input
            value={draft.zones.join(", ")}
            onChange={(e) =>
              setDraft({
                ...draft,
                zones: e.target.value
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
        <Field label="Synthetic team aliases (comma separated)">
          <Input
            value={draft.team.join(", ")}
            onChange={(e) =>
              setDraft({
                ...draft,
                team: e.target.value
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
        <Field label="Business hours open">
          <Input
            type="time"
            value={draft.open}
            onChange={(e) => setDraft({ ...draft, open: e.target.value })}
          />
        </Field>
        <Field label="Business hours close">
          <Input
            type="time"
            value={draft.close}
            onChange={(e) => setDraft({ ...draft, close: e.target.value })}
          />
        </Field>
        <Field label="WhatsApp routing number (configuration only)">
          <Input
            value={draft.routing}
            onChange={(e) => setDraft({ ...draft, routing: e.target.value })}
          />
        </Field>
      </div>
      <h2 className="ops-section-title">Roles matrix — not access enforcement</h2>
      <Table headers={["Capability", ...Object.keys(draft.roles)]}>
        {capabilities.map((cap) => (
          <tr key={cap}>
            <td>{cap}</td>
            {Object.entries(draft.roles).map(([role, values]) => (
              <td key={role}>
                <input
                  type="checkbox"
                  aria-label={`${role} ${cap}`}
                  checked={values.includes(cap)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      roles: {
                        ...draft.roles,
                        [role]: e.target.checked
                          ? [...values, cap]
                          : values.filter((x) => x !== cap),
                      },
                    })
                  }
                />
              </td>
            ))}
          </tr>
        ))}
      </Table>
      <Button
        className="mt-5"
        onClick={() => {
          if (dispatch({ type: "settings", value: draft })) setSaved(true);
        }}
      >
        Save local configuration
      </Button>
      {saved && (
        <p role="status" className="ops-feedback">
          Configuration saved locally; no permissions are enforced.
        </p>
      )}
      <FinanceSettings />
      <h2 className="ops-section-title">Local change timeline</h2>
      {w.audit.length ? (
        <Table headers={["Time", "Local actor", "Action", "Record"]}>
          {[...w.audit]
            .reverse()
            .slice(0, 100)
            .map((a) => (
              <tr key={a.id}>
                <td>{a.at.replace("T", " ").slice(0, 19)} UTC</td>
                <td>{a.actor}</td>
                <td>{a.action}</td>
                <td>{a.entity}</td>
              </tr>
            ))}
        </Table>
      ) : (
        <Empty title="No local changes yet" />
      )}
      <p className="fine-print mt-4">
        Browser audit history is editable and resettable, not tamper-proof or a production audit
        service.
      </p>
    </>
  );
}
