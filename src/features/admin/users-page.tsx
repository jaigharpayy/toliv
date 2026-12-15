import { useState, type FormEvent } from "react";
import { PasswordInput } from "@/components/password-input";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BriefcaseBusiness, Copy, KeyRound, LogOut, Pencil, Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { newPasswordError, type Role } from "@/features/auth/api";
import { ROLE_LABELS } from "@/features/auth/portals";
import { ActionIcon, Empty, Field, PageHeading, Status, Table } from "./ui";
import { listAdminProperties } from "./properties-api";
import {
  createUser,
  inviteCorporateEmployee,
  invitationLink,
  listPermissionDefinitions,
  listUsers,
  normalizeUserList,
  reissueInvitation,
  revokeUserSessions,
  updateUser,
  type ManagedUser,
  type PermissionDefinition,
} from "./users-api";

type ManagedRole = "COMPANY_STAFF" | "PROPERTY_OWNER";

/** Roles shown in User Management; customers manage their own accounts and are not listed. */
const LISTED_ROLES: Role[] = ["ADMIN", "COMPANY_STAFF", "PROPERTY_OWNER", "CORPORATE_EMPLOYEE"];

interface Draft {
  id: string | null;
  role: Role;
  name: string;
  email: string;
  phone: string;
  password: string;
  isActive: boolean;
  permissions: string[];
  propertyIds: string[];
}

const emptyDraft = (role: ManagedRole): Draft => ({
  id: null,
  role,
  name: "",
  email: "",
  phone: "",
  password: "",
  isActive: true,
  permissions: [],
  propertyIds: [],
});

const toDraft = (u: ManagedUser): Draft => ({
  id: u.id,
  role: u.role,
  name: u.name ?? "",
  email: u.email,
  phone: u.phone ?? "",
  password: "",
  isActive: u.isActive,
  permissions: [...u.permissions],
  propertyIds: [...u.propertyIds],
});

function statusLabel(u: ManagedUser) {
  if (u.invitationPending) return "Invitation pending";
  return u.isActive ? "Active" : "Inactive";
}

function accessSummary(u: ManagedUser) {
  switch (u.role) {
    case "ADMIN":
      return "Full access";
    case "COMPANY_STAFF":
      return u.permissions.length
        ? `${u.permissions.length} permission${u.permissions.length === 1 ? "" : "s"}`
        : "No permissions";
    case "PROPERTY_OWNER":
      return `${u.propertyIds.length} propert${u.propertyIds.length === 1 ? "y" : "ies"}`;
    case "CORPORATE_EMPLOYEE":
      return u.companyName ?? "—";
    default:
      return "—";
  }
}

/** Toggles a permission; write implies read and removing read removes write. */
function togglePermission(current: string[], key: string, checked: boolean): string[] {
  const set = new Set(current);
  const [resource, action] = key.split(".");
  if (checked) {
    set.add(key);
    if (action === "write") set.add(`${resource}.read`);
    if (key === "properties.write") set.add("amenities.read");
  } else {
    set.delete(key);
    if (action === "read") set.delete(`${resource}.write`);
  }
  return [...set];
}

function PermissionChecklist({
  definitions,
  value,
  onChange,
  disabled,
}: {
  definitions: PermissionDefinition[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const groups = Array.from(new Set(definitions.map((d) => d.group)));
  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="text-sm font-medium">Permissions</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.map((group) => (
          <div key={group} className="rounded-md border p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group}
            </p>
            {definitions
              .filter((d) => d.group === group)
              .map((d) => (
                <label key={d.key} className="flex items-center gap-2 py-1 text-sm">
                  <input
                    type="checkbox"
                    checked={value.includes(d.key)}
                    onChange={(e) => onChange(togglePermission(value, d.key, e.target.checked))}
                  />
                  {d.label}
                </label>
              ))}
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function PropertyChecklist({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const properties = useQuery({
    queryKey: ["admin", "properties", { includeArchived: true, forOwners: true }],
    queryFn: () => listAdminProperties({ includeArchived: true }),
  });
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium">Assigned properties</legend>
      {properties.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading properties…
        </p>
      ) : properties.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Unable to load properties.
        </p>
      ) : properties.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No properties exist yet. Create one on the Properties page.
        </p>
      ) : (
        <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-3">
          {properties.data.map((p) => (
            <label key={p.id} className="flex items-center gap-2 py-1 text-sm">
              <input
                type="checkbox"
                checked={value.includes(p.id)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...value, p.id] : value.filter((id) => id !== p.id))
                }
              />
              <span>
                {p.name}{" "}
                <span className="text-muted-foreground">
                  · {p.locality}
                  {p.archived ? " · archived" : ""}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function InvitationLinkBox({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  const link = invitationLink(token);
  return (
    <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-3">
      <p className="text-sm font-medium">Share this one-time link with the employee</p>
      <p className="text-xs text-muted-foreground">
        It expires in 7 days and is shown only now. TOLIV does not send it for you.
      </p>
      <div className="flex gap-2">
        <Input
          readOnly
          value={link}
          aria-label="Invitation link"
          onFocus={(e) => e.target.select()}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void navigator.clipboard?.writeText(link).then(() => setCopied(true));
          }}
        >
          <Copy className="h-4 w-4" />
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

export function UsersPage() {
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | "active" | "inactive">("");
  const [invitation, setInvitation] = useState<"" | "pending" | "accepted" | "none">("");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState({ name: "", email: "", companyName: "", companyDomain: "" });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteToken, setInviteToken] = useState("");
  const [inviteError, setInviteError] = useState("");

  const users = useQuery({
    queryKey: ["admin", "users", roleFilter, q],
    queryFn: async () =>
      normalizeUserList(
        await listUsers({
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(q ? { q } : {}),
          ...(status ? { status } : {}),
          ...(invitation ? { invitation } : {}),
          page,
        }),
      ),
  });
  const definitions = useQuery({
    queryKey: ["admin", "users", "permissions"],
    queryFn: listPermissionDefinitions,
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const phone = d.phone.trim() || null;
      if (!d.id) {
        return createUser({
          role: d.role as ManagedRole,
          email: d.email.trim().toLowerCase(),
          name: d.name.trim(),
          phone,
          password: d.password,
          permissions: d.role === "COMPANY_STAFF" ? d.permissions : [],
          propertyIds: d.role === "PROPERTY_OWNER" ? d.propertyIds : [],
        });
      }
      return updateUser(d.id, {
        name: d.name.trim(),
        phone,
        ...(d.role === "CORPORATE_EMPLOYEE" &&
        users.data?.users.find((u) => u.id === d.id)?.invitationPending
          ? {}
          : { isActive: d.isActive }),
        ...(d.password ? { password: d.password } : {}),
        ...(d.role === "COMPANY_STAFF" ? { permissions: d.permissions } : {}),
        ...(d.role === "PROPERTY_OWNER" ? { propertyIds: d.propertyIds } : {}),
      });
    },
    onSuccess: (saved, d) => {
      setDraft(null);
      setNotice(
        d.id
          ? `Saved ${saved.email}.`
          : `Created ${ROLE_LABELS[saved.role].toLowerCase()} account for ${saved.email}.`,
      );
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["admin", "properties"] });
    },
    onError: (err) =>
      setFormError(err instanceof Error ? err.message : "Unable to save the account."),
  });

  const revoke = useMutation({
    mutationFn: (u: ManagedUser) => revokeUserSessions(u.id),
    onSuccess: (_r, u) => setNotice(`Signed ${u.email} out of every device.`),
    onError: (err) => setNotice(err instanceof Error ? err.message : "Unable to revoke sessions."),
  });

  const sendInvite = useMutation({
    mutationFn: () =>
      inviteCorporateEmployee({
        name: invite.name.trim(),
        email: invite.email.trim().toLowerCase(),
        companyName: invite.companyName.trim(),
        companyDomain: invite.companyDomain.trim().toLowerCase(),
      }),
    onSuccess: (res) => {
      setInviteToken(res.invitationToken);
      refresh();
    },
    onError: (err) =>
      setInviteError(err instanceof Error ? err.message : "Unable to create the invitation."),
  });

  const reinvite = useMutation({
    mutationFn: (u: ManagedUser) => reissueInvitation(u.id),
    onSuccess: (res) => {
      setInvite({
        name: res.user.name ?? "",
        email: res.user.email,
        companyName: res.user.companyName ?? "",
        companyDomain: res.user.companyDomain ?? "",
      });
      setInviteToken(res.invitationToken);
      setInviteError("");
      setInviteOpen(true);
      refresh();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message : "Unable to reissue the invitation."),
  });

  const submitDraft = (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setFormError("");
    if (draft.name.trim().length < 2) return setFormError("Enter a name (at least 2 characters).");
    if (!draft.id && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
      return setFormError("Enter a valid email address.");
    }
    if (!draft.id || draft.password) {
      const problem = newPasswordError(draft.password);
      if (problem) return setFormError(problem);
    }
    save.mutate(draft);
  };

  const openInvite = () => {
    setInvite({ name: "", email: "", companyName: "", companyDomain: "" });
    setInviteToken("");
    setInviteError("");
    setInviteOpen(true);
  };

  const editable = (u: ManagedUser) => u.role !== "ADMIN";

  return (
    <>
      <PageHeading
        eyebrow="ACCESS CONTROL"
        title="Users"
        description="Create staff and owner accounts, grant permissions and invite corporate employees. Customers register themselves."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                setFormError("");
                const d = emptyDraft("COMPANY_STAFF");
                if (definitions.data) d.permissions = definitions.data.map((p) => p.key);
                setDraft(d);
              }}
            >
              <Plus />
              Add staff
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setFormError("");
                setDraft(emptyDraft("PROPERTY_OWNER"));
              }}
            >
              <Plus />
              Add owner
            </Button>
            <Button variant="outline" onClick={openInvite}>
              <BriefcaseBusiness />
              Invite corporate employee
            </Button>
          </div>
        }
      />

      <div className="ops-toolbar">
        <label className="ops-search">
          <Input
            aria-label="Search users"
            placeholder="Search name, email or company"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as Role | "")}
        >
          <option value="">All roles</option>
          {LISTED_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by account status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <select
          aria-label="Filter by invitation"
          value={invitation}
          onChange={(e) => {
            setInvitation(e.target.value as typeof invitation);
            setPage(1);
          }}
        >
          <option value="">All invitations</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="none">No invitation</option>
        </select>
        <Button
          variant="ghost"
          onClick={() => {
            setRoleFilter("");
            setQ("");
            setStatus("");
            setInvitation("");
            setPage(1);
          }}
        >
          Clear filters
        </Button>
      </div>

      {notice && (
        <div className="ops-feedback" role="status">
          <span>{notice}</span>
          <Button variant="ghost" size="sm" onClick={() => setNotice("")}>
            Dismiss
          </Button>
        </div>
      )}

      {users.isPending ? (
        <p role="status">Loading users…</p>
      ) : users.isError ? (
        <div className="ops-feedback error" role="alert">
          <span>
            {users.error instanceof Error ? users.error.message : "Unable to load users."}
          </span>
          <Button variant="outline" size="sm" onClick={() => void users.refetch()}>
            Retry
          </Button>
        </div>
      ) : users.data.users.length === 0 ? (
        <Empty title="No matching users" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4 mb-4">
            {[
              ["Managed accounts", users.data.total],
              ["Active", users.data.users.filter((u) => u.isActive).length],
              ["Inactive", users.data.users.filter((u) => !u.isActive).length],
              ["Pending invitations", users.data.users.filter((u) => u.invitationPending).length],
            ].map(([label, value]) => (
              <button
                type="button"
                className="rounded-lg border p-3 text-center"
                key={String(label)}
                onClick={() =>
                  label === "Active"
                    ? setStatus("active")
                    : label === "Inactive"
                      ? setStatus("inactive")
                      : label === "Pending invitations"
                        ? setInvitation("pending")
                        : undefined
                }
              >
                <span className="block text-xs text-muted-foreground">{label}</span>
                <strong className="text-xl">{value}</strong>
              </button>
            ))}
          </div>
          <Table headers={["Account", "Role", "Status", "Access", "Last sign-in", "Actions"]}>
            {users.data.users.map((u) => (
              <tr key={u.id}>
                <td>
                  <strong>{u.name || "—"}</strong>
                  <small>{u.email}</small>
                </td>
                <td>{ROLE_LABELS[u.role]}</td>
                <td>
                  <Status>{statusLabel(u)}</Status>
                </td>
                <td>{accessSummary(u)}</td>
                <td>{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "Never"}</td>
                <td>
                  {editable(u) ? (
                    <div className="ops-row-actions">
                      <ActionIcon
                        title={`Edit ${u.email}`}
                        onClick={() => {
                          setFormError("");
                          setDraft(toDraft(u));
                        }}
                      >
                        <Pencil />
                      </ActionIcon>
                      {u.invitationPending ? (
                        <ActionIcon
                          title={`New invitation link for ${u.email}`}
                          onClick={() => reinvite.mutate(u)}
                        >
                          <Send />
                        </ActionIcon>
                      ) : (
                        <ActionIcon
                          title={`Sign ${u.email} out everywhere`}
                          onClick={() => revoke.mutate(u)}
                        >
                          <LogOut />
                        </ActionIcon>
                      )}
                    </div>
                  ) : (
                    <small>Read-only</small>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          <div className="flex items-center justify-between py-3 text-sm">
            <span>
              {users.data.total} managed accounts · Page {users.data.page} of {users.data.pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= users.data.pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="ops-dialog ops-dialog-wide">
          <DialogHeader>
            <DialogTitle>
              {draft?.id
                ? `Edit ${draft.email}`
                : `Add ${draft ? ROLE_LABELS[draft.role].toLowerCase() : ""}`}
            </DialogTitle>
            <DialogDescription>
              {draft?.id
                ? "Changes apply on the user's next request. Deactivating or setting a new password signs them out."
                : "Share the temporary password privately; the user can change it from their profile."}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <form className="ops-dialog-form" onSubmit={submitDraft} noValidate>
              <div className="ops-editor-body space-y-4">
                {formError && (
                  <p className="ops-feedback error" role="alert">
                    {formError}
                  </p>
                )}
                <div className="ops-form-grid">
                  <Field label="Name">
                    <Input
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Email">
                    <Input
                      type="email"
                      value={draft.email}
                      disabled={Boolean(draft.id)}
                      onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    />
                  </Field>
                  <Field label="Phone (optional)">
                    <Input
                      type="tel"
                      value={draft.phone}
                      onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    />
                  </Field>
                  <Field label={draft.id ? "New password (optional)" : "Temporary password"}>
                    <PasswordInput
                      autoComplete="new-password"
                      value={draft.password}
                      onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                    />
                  </Field>
                </div>
                <p className="text-xs text-muted-foreground">
                  Passwords need 10+ characters with a letter and a number.
                </p>
                {draft.id &&
                  !(
                    draft.role === "CORPORATE_EMPLOYEE" &&
                    users.data?.users.find((u) => u.id === draft.id)?.invitationPending
                  ) && (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={draft.isActive}
                        onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                      />
                      Account active
                    </label>
                  )}
                {draft.role === "COMPANY_STAFF" &&
                  (definitions.isPending ? (
                    <p role="status" className="text-sm text-muted-foreground">
                      Loading permissions…
                    </p>
                  ) : definitions.isError ? (
                    <p role="alert" className="text-sm text-destructive">
                      Unable to load permissions.
                    </p>
                  ) : (
                    <PermissionChecklist
                      definitions={definitions.data}
                      value={draft.permissions}
                      onChange={(permissions) => setDraft({ ...draft, permissions })}
                    />
                  ))}
                {draft.role === "PROPERTY_OWNER" && (
                  <PropertyChecklist
                    value={draft.propertyIds}
                    onChange={(propertyIds) => setDraft({ ...draft, propertyIds })}
                  />
                )}
              </div>
              <div className="ops-editor-footer flex-wrap">
                <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={save.isPending}>
                  <KeyRound />
                  {save.isPending ? "Saving…" : draft.id ? "Save changes" : "Create account"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="ops-dialog max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invite corporate employee</DialogTitle>
            <DialogDescription>
              The employee's email must use the company's domain. They set their own password from
              the link.
            </DialogDescription>
          </DialogHeader>
          {inviteToken ? (
            <div className="space-y-4">
              <InvitationLinkBox token={inviteToken} />
              <div className="flex justify-end">
                <Button onClick={() => setInviteOpen(false)}>Done</Button>
              </div>
            </div>
          ) : (
            <form
              className="space-y-4"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                setInviteError("");
                const domain = invite.companyDomain.trim().toLowerCase();
                const emailDomain = invite.email.trim().toLowerCase().split("@")[1] ?? "";
                if (invite.name.trim().length < 2)
                  return setInviteError("Enter the employee's name.");
                if (invite.companyName.trim().length < 2)
                  return setInviteError("Enter the company name.");
                if (!domain || (emailDomain !== domain && !emailDomain.endsWith(`.${domain}`))) {
                  return setInviteError("The employee email must use the company domain.");
                }
                sendInvite.mutate();
              }}
            >
              {inviteError && (
                <p className="ops-feedback error" role="alert">
                  {inviteError}
                </p>
              )}
              <div className="ops-form-grid">
                <Field label="Employee name">
                  <Input
                    value={invite.name}
                    onChange={(e) => setInvite({ ...invite, name: e.target.value })}
                  />
                </Field>
                <Field label="Work email">
                  <Input
                    type="email"
                    value={invite.email}
                    onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                  />
                </Field>
                <Field label="Company name">
                  <Input
                    value={invite.companyName}
                    onChange={(e) => setInvite({ ...invite, companyName: e.target.value })}
                  />
                </Field>
                <Field label="Company email domain">
                  <Input
                    placeholder="example.com"
                    value={invite.companyDomain}
                    onChange={(e) => setInvite({ ...invite, companyDomain: e.target.value })}
                  />
                </Field>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={sendInvite.isPending}>
                  <Send />
                  {sendInvite.isPending ? "Creating…" : "Create invitation"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
