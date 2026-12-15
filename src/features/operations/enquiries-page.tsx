import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  BellRing,
  CalendarClock,
  CircleX,
  ClipboardList,
  Eye,
  FilePlus2,
  Inbox,
  MessageSquareText,
  Pencil,
  Sparkles,
  User,
  UserX,
  BedDouble,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ROOM_OPTION_LABELS } from "@/features/admin/properties-api";
import {
  ENQUIRY_STAGES,
  ENQUIRY_TRANSITIONS,
  STAGE_LABELS,
  type EnquiryStage,
} from "@/features/enquiries/api";
import { fetchAssignees, fetchEnquiries, updateEnquiry, type AdminEnquiry } from "./api";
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
  SummaryCards,
  fmtDate,
  humanize,
  todayIso,
  type Column,
  type Kpi,
  type Tone,
} from "./ops-kit";

const STAGE_TONE: Record<EnquiryStage, Tone> = {
  NEW: "info",
  QUALIFIED: "info",
  FOLLOW_UP: "warning",
  QUOTE: "info",
  CONFIRMED: "success",
  CHECKED_IN: "success",
  CHECKED_OUT: "muted",
  LOST: "danger",
};
/** Enquiries that are finished; follow-ups on them are no longer actionable. */
const FINISHED: EnquiryStage[] = ["LOST", "CHECKED_OUT"];
const CONVERTED: EnquiryStage[] = ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"];
const isOpen = (e: AdminEnquiry) => !FINISHED.includes(e.stage);
const followUpDue = (e: AdminEnquiry, today: string) =>
  isOpen(e) && !!e.followUpAt && e.followUpAt <= today;
const assigneeName = (e: AdminEnquiry) =>
  e.assignedTo ? (e.assignedTo.name ?? e.assignedTo.email) : "Unassigned";
const placeOf = (e: AdminEnquiry) => e.property?.name ?? e.preferredArea ?? "No area given";

function StageChip({ stage }: { stage: EnquiryStage }) {
  return <Chip tone={STAGE_TONE[stage]}>{STAGE_LABELS[stage]}</Chip>;
}

/** Enquiry management backed by the `enquiries` collection (Admin and permitted Staff). */
export function EnquiriesManager({
  canWrite,
  currentUserId,
  quotePath,
}: {
  canWrite: boolean;
  currentUserId: string;
  /** Quotations page for this portal; omitted when the user cannot create quotations. */
  quotePath?: string;
}) {
  const enquiries = useQuery({
    queryKey: ["enquiries", "all"],
    queryFn: () => fetchEnquiries({}).then((d) => d.enquiries),
  });
  const assignees = useQuery({
    queryKey: ["enquiry-assignees"],
    queryFn: () => fetchAssignees().then((d) => d.assignees),
    enabled: canWrite,
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [assigned, setAssigned] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [property, setProperty] = useState("");
  const today = todayIso();

  const all = enquiries.data ?? [];
  const open = all.find((e) => e.id === openId) ?? null;
  const propertyOptions = useMemo(
    () => [
      ...Array.from(
        new Map(
          all.filter((e) => e.property).map((e) => [e.property!.id, e.property!.name]),
        ).entries(),
      )
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      ...(all.some((e) => !e.property)
        ? [{ value: "__none__", label: "No specific property" }]
        : []),
    ],
    [enquiries.data],
  );
  const assigneeOptions = [
    ...(currentUserId ? [{ value: currentUserId, label: "Me" }] : []),
    { value: "unassigned", label: "Unassigned" },
    ...(assignees.data ?? [])
      .filter((a) => a.id !== currentUserId)
      .map((a) => ({ value: a.id, label: a.name ?? a.email })),
  ];
  const text = (e: AdminEnquiry) =>
    `${e.guestName} ${e.guestPhone} ${e.guestEmail ?? ""} ${e.preferredArea ?? ""} ${e.property?.name ?? ""} ${e.purpose ?? ""}`.toLowerCase();
  const filtered = all.filter(
    (e) =>
      (!stage || e.stage === stage) &&
      (!assigned || (assigned === "unassigned" ? !e.assignedToId : e.assignedToId === assigned)) &&
      (!followUp ||
        (followUp === "due" && followUpDue(e, today)) ||
        (followUp === "upcoming" && !!e.followUpAt && e.followUpAt > today) ||
        (followUp === "none" && !e.followUpAt)) &&
      (!property || (property === "__none__" ? !e.property : e.property?.id === property)) &&
      (!search.trim() || text(e).includes(search.trim().toLowerCase())),
  );
  const filtersActive = Boolean(search.trim() || stage || assigned || followUp || property);
  const canQuote = (e: AdminEnquiry) => Boolean(quotePath) && isOpen(e);

  const columns: Column<AdminEnquiry>[] = [
    {
      key: "customer",
      label: "Customer",
      text: (e) => e.guestName,
      render: (e) => (
        <>
          <strong>{e.guestName}</strong>
          <small>
            {humanize(e.channel)}
            {e.customerId ? " · account" : ""}
          </small>
        </>
      ),
    },
    {
      key: "contact",
      label: "Contact",
      text: (e) => `${e.guestPhone} ${e.guestEmail ?? ""}`,
      render: (e) => (
        <>
          <strong>{e.guestPhone}</strong>
          <small>{e.guestEmail ?? "No email"}</small>
        </>
      ),
    },
    {
      key: "property",
      label: "Property / area",
      text: placeOf,
      render: (e) => (
        <>
          <strong>{placeOf(e)}</strong>
          <small>{e.property?.locality ?? (e.property ? "" : "Area preference")}</small>
        </>
      ),
    },
    {
      key: "stay",
      label: "Requirement",
      text: (e) => `${e.checkIn ?? ""} ${e.checkOut ?? ""}`,
      render: (e) => (
        <>
          <strong>
            {e.checkIn && e.checkOut
              ? `${fmtDate(e.checkIn)} → ${fmtDate(e.checkOut)}`
              : "Dates flexible"}
          </strong>
          <small>
            {e.guests} guest(s){e.roomOption ? ` · ${ROOM_OPTION_LABELS[e.roomOption]}` : ""}
          </small>
        </>
      ),
    },
    {
      key: "assigned",
      label: "Assigned",
      text: assigneeName,
      render: (e) => (e.assignedTo ? assigneeName(e) : <Chip tone="muted">Unassigned</Chip>),
    },
    {
      key: "followup",
      label: "Follow-up",
      text: (e) => e.followUpAt ?? "",
      render: (e) =>
        e.followUpAt ? (
          <>
            <strong>{fmtDate(e.followUpAt)}</strong>
            {followUpDue(e, today) ? (
              <Chip tone="warning">Due</Chip>
            ) : (
              <small>
                {e.followUpAt > today ? "Scheduled" : e.followUpAt === today ? "Today" : "Past"}
              </small>
            )}
          </>
        ) : (
          "—"
        ),
    },
    {
      key: "stage",
      label: "Stage",
      text: (e) => STAGE_LABELS[e.stage],
      render: (e) => <StageChip stage={e.stage} />,
    },
  ];
  const tableColumns: Column<AdminEnquiry>[] = [
    ...columns,
    {
      key: "actions",
      label: "Actions",
      render: (e) => (
        <RowActions>
          <IconAction
            title={
              canWrite ? `Manage enquiry from ${e.guestName}` : `View enquiry from ${e.guestName}`
            }
            onClick={() => setOpenId(e.id)}
          >
            {canWrite ? <Pencil /> : <Eye />}
          </IconAction>
          {canQuote(e) && (
            <Button
              asChild
              variant="ghost"
              size="icon"
              title="Create quotation"
              aria-label={`Create quotation for ${e.guestName}`}
            >
              <a href={`${quotePath}?enquiry=${e.id}`}>
                <FilePlus2 />
              </a>
            </Button>
          )}
        </RowActions>
      ),
    },
  ];

  const kpis: Kpi<AdminEnquiry>[] = [
    {
      id: "all",
      label: "All enquiries",
      icon: Inbox,
      description: "Every non-archived enquiry.",
      rows: all,
    },
    {
      id: "new",
      label: "New",
      icon: Sparkles,
      description: "Enquiries in the New stage.",
      rows: all.filter((e) => e.stage === "NEW"),
    },
    {
      id: "due",
      label: "Follow-up due",
      icon: BellRing,
      description: "Open enquiries with a follow-up date today or earlier.",
      rows: all.filter((e) => followUpDue(e, today)),
    },
    {
      id: "unassigned",
      label: "Unassigned",
      icon: UserX,
      description: "Open enquiries without an assigned team member.",
      rows: all.filter((e) => isOpen(e) && !e.assignedToId),
    },
    {
      id: "quote",
      label: "Quote stage",
      icon: ClipboardList,
      description: "Enquiries with a quotation in progress.",
      rows: all.filter((e) => e.stage === "QUOTE"),
    },
    {
      id: "converted",
      label: "Converted",
      icon: BadgeCheck,
      description: "Enquiries that became bookings (confirmed, checked in or checked out).",
      rows: all.filter((e) => CONVERTED.includes(e.stage)),
    },
    {
      id: "closed",
      label: "Closed",
      icon: CircleX,
      description: "Enquiries closed as lost.",
      rows: all.filter((e) => e.stage === "LOST"),
    },
  ];

  return (
    <section className="ops-x-page" aria-labelledby="enquiries-title">
      <OpsHeader
        title="Enquiries"
        description="Requests from the website and stay-request form, plus enquiries captured by the team."
      />
      {enquiries.isPending || (enquiries.isError && !enquiries.data) ? (
        <LoadState
          error={enquiries.isError ? enquiries.error.message : undefined}
          onRetry={() => void enquiries.refetch()}
          label="enquiries"
        />
      ) : (
        <>
          <KpiGrid kpis={kpis} columns={columns} rowKey={(e) => e.id} />
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Name, phone, email, area or property"
            active={filtersActive}
            onClear={() => {
              setSearch("");
              setStage("");
              setAssigned("");
              setFollowUp("");
              setProperty("");
            }}
            onRefresh={() => void enquiries.refetch()}
            refreshing={enquiries.isFetching}
            shown={filtered.length}
            total={all.length}
            noun="enquiries"
          >
            <OpsSelect
              label="Stage"
              allLabel="All stages"
              value={stage}
              onChange={setStage}
              options={ENQUIRY_STAGES.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
            />
            <OpsSelect
              label="Assigned"
              allLabel="Anyone"
              value={assigned}
              onChange={setAssigned}
              options={assigneeOptions}
            />
            <OpsSelect
              label="Follow-up"
              allLabel="Any follow-up"
              value={followUp}
              onChange={setFollowUp}
              options={[
                { value: "due", label: "Due (today or earlier)" },
                { value: "upcoming", label: "Scheduled later" },
                { value: "none", label: "Not scheduled" },
              ]}
            />
            <OpsSelect
              label="Property"
              allLabel="All properties"
              value={property}
              onChange={setProperty}
              options={propertyOptions}
            />
          </FilterBar>
          {enquiries.isError && (
            <div className="ops-x-alert" role="alert">
              <span>Refresh failed: {enquiries.error.message}</span>
            </div>
          )}
          <OpsTable
            label="Enquiries"
            columns={tableColumns}
            rows={filtered}
            rowKey={(e) => e.id}
            empty={all.length ? "No enquiries match these filters." : "No enquiries yet."}
          />
        </>
      )}
      {open && (
        <EnquiryEditor
          key={open.id}
          enquiry={open}
          canWrite={canWrite}
          assignees={assignees.data ?? []}
          quoteHref={canQuote(open) ? `${quotePath}?enquiry=${open.id}` : undefined}
          onClose={() => setOpenId(null)}
        />
      )}
    </section>
  );
}

function EnquiryEditor({
  enquiry,
  canWrite,
  assignees,
  quoteHref,
  onClose,
}: {
  enquiry: AdminEnquiry;
  canWrite: boolean;
  assignees: { id: string; name: string | null; email: string }[];
  quoteHref?: string | undefined;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [stage, setStage] = useState<EnquiryStage>(enquiry.stage);
  const [assignedToId, setAssignedToId] = useState(enquiry.assignedToId ?? "");
  const [followUpAt, setFollowUpAt] = useState(enquiry.followUpAt ?? "");
  const [followUpNote, setFollowUpNote] = useState(enquiry.followUpNote ?? "");
  const [statusReason, setStatusReason] = useState(enquiry.statusReason ?? "");
  const [consent, setConsent] = useState(enquiry.consent);
  const next = [enquiry.stage, ...ENQUIRY_TRANSITIONS[enquiry.stage]];
  const mutation = useMutation({
    mutationFn: () =>
      updateEnquiry(enquiry.id, {
        expectedUpdatedAt: enquiry.updatedAt,
        ...(stage !== enquiry.stage ? { stage } : {}),
        assignedToId: assignedToId || null,
        followUpAt: followUpAt || null,
        followUpNote: followUpNote.trim() || null,
        statusReason: statusReason.trim() || null,
        consent,
      }),
    onSettled: () => void client.invalidateQueries({ queryKey: ["enquiries"] }),
  });
  const today = todayIso();
  const formId = `enquiry-form-${enquiry.id}`;

  return (
    <OpsDialog
      open
      onClose={onClose}
      wide
      icon={MessageSquareText}
      title={`Enquiry · ${enquiry.guestName}`}
      description={`${humanize(enquiry.channel)} · received ${fmtDate(enquiry.createdAt, true)}`}
      footer={
        <>
          {mutation.isSuccess && (
            <span role="status" className="ops-x-count">
              Saved.
            </span>
          )}
          {quoteHref && (
            <Button asChild variant="outline">
              <a href={quoteHref}>
                <FilePlus2 size={16} /> Create quotation
              </a>
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {canWrite && (
            <Button type="submit" form={formId} disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          )}
        </>
      }
    >
      <SummaryCards
        items={[
          {
            icon: ClipboardList,
            label: "Stage",
            value: <StageChip stage={enquiry.stage} />,
            text: true,
          },
          { icon: User, label: "Assigned", value: assigneeName(enquiry), text: true },
          {
            icon: CalendarClock,
            label: "Follow-up",
            value: enquiry.followUpAt
              ? `${fmtDate(enquiry.followUpAt)}${followUpDue(enquiry, today) ? " · due" : ""}`
              : "Not scheduled",
            text: true,
          },
        ]}
      />
      <div className="ops-x-sections">
        <DetailSection
          title="Customer"
          icon={User}
          rows={[
            ["Name", enquiry.guestName],
            ["Phone", enquiry.guestPhone],
            ["Email", enquiry.guestEmail ?? "—"],
            ["Customer account", enquiry.customerId ? "Linked" : "Not linked"],
            ["Contact consent", humanize(enquiry.consent)],
          ]}
        />
        <DetailSection
          title="Stay requirement"
          icon={BedDouble}
          rows={[
            [
              "Property",
              enquiry.property
                ? `${enquiry.property.name} · ${enquiry.property.locality}`
                : "No specific property",
            ],
            ["Preferred area", enquiry.preferredArea ?? "—"],
            [
              "Dates",
              enquiry.checkIn && enquiry.checkOut
                ? `${fmtDate(enquiry.checkIn)} → ${fmtDate(enquiry.checkOut)}`
                : "Flexible",
            ],
            ["Guests", enquiry.guests],
            [
              "Room preference",
              enquiry.roomOption ? ROOM_OPTION_LABELS[enquiry.roomOption] : "Any",
            ],
            enquiry.purpose ? ["Purpose", enquiry.purpose] : null,
          ]}
        />
      </div>
      {(enquiry.notes || enquiry.followUpNote || enquiry.statusReason) && (
        <DetailSection
          title="Notes"
          icon={MessageSquareText}
          rows={[
            enquiry.notes
              ? [
                  "Enquiry notes",
                  <span key="n" className="whitespace-pre-line">
                    {enquiry.notes}
                  </span>,
                ]
              : null,
            enquiry.followUpNote ? ["Follow-up note", enquiry.followUpNote] : null,
            enquiry.statusReason ? ["Status reason", enquiry.statusReason] : null,
          ]}
        />
      )}
      {canWrite ? (
        <form
          id={formId}
          className="ops-x-form"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <OpsSelect
            variant="field"
            id={`${formId}-stage`}
            label="Stage"
            value={stage}
            onChange={(v) => setStage(v as EnquiryStage)}
            options={next.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
          />
          <OpsSelect
            variant="field"
            label="Assigned to"
            value={assignedToId || "__none__"}
            onChange={(v) => setAssignedToId(v === "__none__" ? "" : v)}
            options={[
              { value: "__none__", label: "Unassigned" },
              ...assignees.map((a) => ({ value: a.id, label: a.name ?? a.email })),
            ]}
          />
          <FormField label="Follow-up date">
            <Input type="date" value={followUpAt} onChange={(e) => setFollowUpAt(e.target.value)} />
          </FormField>
          <OpsSelect
            variant="field"
            label="Guest consent"
            value={consent}
            onChange={(v) => setConsent(v as typeof consent)}
            options={[
              { value: "UNKNOWN", label: "Unknown" },
              { value: "RECORDED", label: "Recorded" },
              { value: "DECLINED", label: "Declined" },
            ]}
          />
          <FormField label="Follow-up note" wide>
            <Textarea
              rows={2}
              value={followUpNote}
              onChange={(e) => setFollowUpNote(e.target.value)}
            />
          </FormField>
          {(stage === "LOST" || enquiry.statusReason) && (
            <FormField label={`Reason${stage === "LOST" ? " (required to close)" : ""}`} wide>
              <Input value={statusReason} onChange={(e) => setStatusReason(e.target.value)} />
            </FormField>
          )}
          {next.length === 1 && (
            <p className="ops-x-note is-wide">
              Stage {STAGE_LABELS[enquiry.stage]} is managed by quotations and bookings; it cannot
              be changed here.
            </p>
          )}
          {mutation.isError && (
            <p role="alert" className="ops-x-alert is-wide">
              {mutation.error.message}
            </p>
          )}
        </form>
      ) : (
        <p className="ops-x-note">You have read-only access to enquiries.</p>
      )}
    </OpsDialog>
  );
}
