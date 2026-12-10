import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import {
  fetchAssignees,
  fetchEnquiries,
  updateEnquiry,
  type AdminEnquiry,
  type EnquiryFilters,
} from "./api";

/** Enquiry management backed by the `enquiries` collection (Admin and permitted Staff). */
export function EnquiriesManager({
  canWrite,
  currentUserId,
}: {
  canWrite: boolean;
  currentUserId: string;
}) {
  const [filters, setFilters] = useState<EnquiryFilters>({});
  const [search, setSearch] = useState("");
  const enquiries = useQuery({
    queryKey: ["enquiries", filters],
    queryFn: () => fetchEnquiries(filters).then((d) => d.enquiries),
  });
  const assignees = useQuery({
    queryKey: ["enquiry-assignees"],
    queryFn: () => fetchAssignees().then((d) => d.assignees),
    enabled: canWrite,
  });
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section className="grid gap-5" aria-labelledby="enquiries-title">
      <div>
        <h1 id="enquiries-title" className="text-2xl font-semibold">
          Enquiries
        </h1>
        <p className="text-sm text-muted-foreground">
          Requests from the website and stay-request form, plus enquiries captured by the team.
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...filters, q: search });
        }}
      >
        <label className="grid gap-1 text-sm">
          Search
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, phone, area…"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Stage
          <select
            className="h-10 rounded-md border bg-background px-3"
            value={filters.stage ?? ""}
            onChange={(e) => setFilters({ ...filters, stage: e.target.value || undefined })}
          >
            <option value="">All stages</option>
            {ENQUIRY_STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Assigned
          <select
            className="h-10 rounded-md border bg-background px-3"
            value={filters.assignedToId ?? ""}
            onChange={(e) => setFilters({ ...filters, assignedToId: e.target.value || undefined })}
          >
            <option value="">Anyone</option>
            <option value={currentUserId}>Me</option>
            <option value="unassigned">Unassigned</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(filters.followUpDue)}
            onChange={(e) => setFilters({ ...filters, followUpDue: e.target.checked || undefined })}
          />
          Follow-up due
        </label>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {enquiries.isPending ? (
        <p role="status">Loading enquiries…</p>
      ) : enquiries.isError ? (
        <div role="alert" className="grid gap-2">
          <p>Couldn’t load enquiries: {enquiries.error.message}</p>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => void enquiries.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : enquiries.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No enquiries match these filters.</p>
      ) : (
        <ul className="grid gap-3">
          {enquiries.data.map((enquiry) => (
            <li key={enquiry.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <strong>{enquiry.guestName}</strong>{" "}
                  <span className="text-sm text-muted-foreground">· {enquiry.guestPhone}</span>
                  <p className="text-xs text-muted-foreground">
                    {enquiry.property?.name ?? enquiry.preferredArea ?? "No area given"}
                    {enquiry.checkIn && enquiry.checkOut
                      ? ` · ${enquiry.checkIn} → ${enquiry.checkOut}`
                      : " · dates flexible"}
                    {` · ${enquiry.guests} guest(s)`}
                    {enquiry.roomOption ? ` · ${ROOM_OPTION_LABELS[enquiry.roomOption]}` : ""}
                    {` · ${enquiry.channel.replace("_", " ").toLowerCase()}`}
                    {enquiry.customerId ? " · customer account" : ""}
                  </p>
                  <p className="text-xs">
                    {enquiry.assignedTo
                      ? `Assigned to ${enquiry.assignedTo.name ?? enquiry.assignedTo.email}`
                      : "Unassigned"}
                    {enquiry.followUpAt ? ` · follow up ${enquiry.followUpAt}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-muted px-2 py-1 text-xs font-medium">
                    {STAGE_LABELS[enquiry.stage]}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setOpenId(openId === enquiry.id ? null : enquiry.id)}
                  >
                    {openId === enquiry.id ? "Close" : canWrite ? "Manage" : "Details"}
                  </Button>
                </div>
              </div>
              {openId === enquiry.id && (
                <EnquiryEditor
                  enquiry={enquiry}
                  canWrite={canWrite}
                  assignees={assignees.data ?? []}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EnquiryEditor({
  enquiry,
  canWrite,
  assignees,
}: {
  enquiry: AdminEnquiry;
  canWrite: boolean;
  assignees: { id: string; name: string | null; email: string }[];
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

  return (
    <div className="mt-3 grid gap-3 border-t pt-3 text-sm">
      {enquiry.purpose && <p>Purpose: {enquiry.purpose}</p>}
      {enquiry.notes && (
        <p className="whitespace-pre-line text-muted-foreground">{enquiry.notes}</p>
      )}
      {canWrite ? (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <label className="grid gap-1">
            Stage
            <select
              className="h-10 rounded-md border bg-background px-3"
              value={stage}
              onChange={(e) => setStage(e.target.value as EnquiryStage)}
            >
              {next.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Assigned to
            <select
              className="h-10 rounded-md border bg-background px-3"
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {assignees.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name ?? a.email}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Follow-up date
            <Input type="date" value={followUpAt} onChange={(e) => setFollowUpAt(e.target.value)} />
          </label>
          <label className="grid gap-1">
            Guest consent
            <select
              className="h-10 rounded-md border bg-background px-3"
              value={consent}
              onChange={(e) => setConsent(e.target.value as typeof consent)}
            >
              <option value="UNKNOWN">Unknown</option>
              <option value="RECORDED">Recorded</option>
              <option value="DECLINED">Declined</option>
            </select>
          </label>
          <label className="grid gap-1 sm:col-span-2">
            Follow-up note
            <Textarea
              rows={2}
              value={followUpNote}
              onChange={(e) => setFollowUpNote(e.target.value)}
            />
          </label>
          {(stage === "LOST" || enquiry.statusReason) && (
            <label className="grid gap-1 sm:col-span-2">
              Reason {stage === "LOST" && "(required to close)"}
              <Input value={statusReason} onChange={(e) => setStatusReason(e.target.value)} />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
            {mutation.isSuccess && <span role="status">Saved.</span>}
            {mutation.isError && (
              <span role="alert" className="text-destructive">
                {mutation.error.message}
              </span>
            )}
          </div>
        </form>
      ) : (
        <p className="text-muted-foreground">You have read-only access to enquiries.</p>
      )}
    </div>
  );
}
