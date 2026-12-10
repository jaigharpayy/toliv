import { photoSrc } from "@/features/admin/properties-api";
import { listUsers } from "./users-api";
import { PropertyForm } from "./property-form";
import { buildPayload, emptyDraft, toDraft, type PropertyDraft } from "./property-draft";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ActionIcon, CreateButton, Empty, Money, PageHeading, Status, Table } from "./ui";
import {
  archiveAdminProperty,
  createAdminAmenity,
  createAdminProperty,
  GENDER_POLICY_LABELS,
  listAdminAmenities,
  listAdminProperties,
  PROPERTY_STATUSES,
  ROOM_OPTION_LABELS,
  updateAdminAmenity,
  updateAdminProperty,
  type AdminAmenity,
  type AdminProperty,
  type AdminPropertyFilters,
  type PropertyStatus,
} from "./properties-api";

function AmenitiesManagerDialog({
  open,
  onClose,
  amenities,
  onCreate,
  onToggle,
  onRename,
}: {
  open: boolean;
  onClose: () => void;
  amenities: AdminAmenity[];
  onCreate: (name: string) => Promise<void>;
  onToggle: (amenity: AdminAmenity) => Promise<void>;
  onRename: (amenity: AdminAmenity, name: string) => Promise<void>;
}) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [localError, setLocalError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleAdd = async () => {
    const trimmed = newName.trim();
    if (trimmed.length < 2) {
      setLocalError("Amenity name must be at least 2 characters.");
      return;
    }
    setLocalError("");
    setBusy(true);
    try {
      await onCreate(trimmed);
      setNewName("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to add amenity.");
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (amenity: AdminAmenity) => {
    const trimmed = editingName.trim();
    if (trimmed.length < 2) {
      setLocalError("Amenity name must be at least 2 characters.");
      return;
    }
    setLocalError("");
    setBusy(true);
    try {
      await onRename(amenity, trimmed);
      setEditingId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to rename amenity.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="ops-dialog">
        <DialogHeader>
          <DialogTitle>Manage amenities</DialogTitle>
          <DialogDescription>
            Add custom amenities or enable/disable existing ones in MongoDB.
          </DialogDescription>
        </DialogHeader>
        <div className="ops-editor-body space-y-4">
          {localError && (
            <p className="ops-feedback error" role="alert">
              {localError}
            </p>
          )}
          <div className="flex gap-2">
            <Input
              aria-label="New amenity name"
              placeholder="e.g. Rooftop lounge"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              disabled={busy}
            />
            <Button type="button" onClick={() => void handleAdd()} disabled={busy}>
              <Plus /> Add
            </Button>
          </div>
          <div className="divide-y rounded border">
            {amenities.map((amenity) => (
              <div
                key={amenity.id}
                className="flex items-center justify-between gap-2 p-2.5 text-xs"
              >
                {editingId === amenity.id ? (
                  <div className="flex flex-1 items-center gap-2">
                    <Input
                      aria-label={`Edit ${amenity.name}`}
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      disabled={busy}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleRename(amenity)}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{amenity.name}</span>
                      {!amenity.isActive && <Status>Disabled</Status>}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          setEditingId(amenity.id);
                          setEditingName(amenity.name);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setLocalError("");
                          void onToggle(amenity).catch((err) =>
                            setLocalError(
                              err instanceof Error ? err.message : "Failed to update amenity.",
                            ),
                          );
                        }}
                      >
                        {amenity.isActive ? "Disable" : "Enable"}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function LivePropertyPreview({
  property: p,
  onClose,
}: {
  property: AdminProperty | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(p)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="ops-dialog ops-dialog-wide">
        <DialogHeader>
          <DialogTitle>Property record preview</DialogTitle>
          <DialogDescription>
            Live MongoDB record ({p?.status ?? ""}) — public pages still show static catalogue until
            wired.
          </DialogDescription>
        </DialogHeader>
        {p && (
          <div className="ops-editor-body space-y-4">
            <div>
              <h2 className="text-xl font-semibold">{p.name}</h2>
              <p className="text-xs text-muted-foreground">
                {p.locality} · {p.zone} · {GENDER_POLICY_LABELS[p.genderPolicy]} · slug: {p.slug}
              </p>
              {p.description && <p className="mt-2 text-sm">{p.description}</p>}
            </div>

            {p.photos.length > 0 ? (
              <div className="ops-photo-grid">
                {p.photos.map((photo) => (
                  <img key={photo.id} src={photoSrc(photo)} alt={photo.alt} />
                ))}
              </div>
            ) : (
              <Empty title="No photos uploaded" />
            )}

            <dl className="grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-semibold">Room options</dt>
                <dd>{p.roomOptions.map((r) => ROOM_OPTION_LABELS[r]).join(", ")}</dd>
              </div>
              <div>
                <dt className="font-semibold">Amenities</dt>
                <dd>{p.amenities.map((a) => a.name).join(", ") || "None linked"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Address / Landmark</dt>
                <dd>{[p.address, p.landmark].filter(Boolean).join(" · ") || "Not set"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Monthly PG guidance</dt>
                <dd>
                  {p.monthlyTier || "No tier"} · <Money value={p.monthlyMin} /> –{" "}
                  <Money value={p.monthlyMax} />
                </dd>
              </div>
              <div>
                <dt className="font-semibold">House rules</dt>
                <dd>{p.houseRules.join(" · ") || "None"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Check-in / out policy</dt>
                <dd>{p.checkInOutPolicy.join(" · ") || "None"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Deposit terms</dt>
                <dd>{p.depositTerms.join(" · ") || "None"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Cancellation terms</dt>
                <dd>{p.cancellationTerms.join(" · ") || "None"}</dd>
              </div>
            </dl>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * MongoDB property management. `canWrite` / `canManageAmenities` hide controls the
 * signed-in staff member has no permission for; the API enforces the same rules.
 */
export function PropertiesPage({
  canWrite = true,
  canManageAmenities = true,
  canAssignOwner = true,
}: { canWrite?: boolean; canManageAmenities?: boolean; canAssignOwner?: boolean } = {}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AdminPropertyFilters>({
    q: "",
    status: "",
    zone: "",
    locality: "",
    includeArchived: false,
  });
  const [draft, setDraft] = useState<PropertyDraft | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [archiveTarget, setArchiveTarget] = useState<AdminProperty | null>(null);
  const [previewTarget, setPreviewTarget] = useState<AdminProperty | null>(null);
  const [amenitiesModalOpen, setAmenitiesModalOpen] = useState(false);

  const propertiesQuery = useQuery({
    queryKey: ["admin", "properties", filters],
    queryFn: () => listAdminProperties(filters),
  });

  const amenitiesQuery = useQuery({
    queryKey: ["admin", "amenities"],
    queryFn: listAdminAmenities,
    enabled: canWrite,
  });

  const savePropertyMutation = useMutation({
    mutationFn: async (currentDraft: PropertyDraft) => {
      const payload = buildPayload(currentDraft, canAssignOwner);
      return currentDraft.id
        ? updateAdminProperty(currentDraft.id, payload)
        : createAdminProperty(payload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "properties"] });
      setDraft(null);
      setFormError("");
      setNotice(`Saved "${saved.name}" (${saved.status}) to MongoDB.`);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Failed to save property.");
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      archiveAdminProperty(id, archived),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "properties"] });
      setArchiveTarget(null);
      setNotice(saved.archived ? `Archived "${saved.name}".` : `Restored "${saved.name}".`);
    },
  });

  const createAmenityMutation = useMutation({
    mutationFn: (name: string) => createAdminAmenity({ name, isActive: true }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "amenities"] });
    },
  });

  const updateAmenityMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { name?: string; isActive?: boolean } }) =>
      updateAdminAmenity(id, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "amenities"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "properties"] });
    },
  });

  const properties = propertiesQuery.data ?? [];
  const amenities = amenitiesQuery.data ?? [];
  const activeAmenities = amenities.filter((a) => a.isActive);

  const propertyAmenities = amenities;
  const knownLocalities = Array.from(new Set(properties.map((p) => p.locality))).sort();
  const knownZones = Array.from(new Set(properties.map((p) => p.zone))).sort();
  const ownersQuery = useQuery({
    queryKey: ["admin", "users", "owners"],
    queryFn: () => listUsers({ role: "PROPERTY_OWNER" }),
    enabled: canAssignOwner && Boolean(draft),
  });
  const owners = (ownersQuery.data ?? [])
    .filter((u) => u.isActive)
    .map((u) => ({ id: u.id, name: u.name, email: u.email }));

  return (
    <>
      <PageHeading
        eyebrow="MONGODB CATALOGUE"
        title="Properties"
        description="Manage live properties, room options, policies, and custom amenities in MongoDB."
        action={
          <div className="flex flex-wrap gap-2">
            {canManageAmenities && (
              <Button type="button" variant="outline" onClick={() => setAmenitiesModalOpen(true)}>
                <SlidersHorizontal />
                Manage amenities
              </Button>
            )}
            {canWrite && (
              <CreateButton
                label="Create property"
                onClick={() => {
                  setFormError("");
                  setDraft(emptyDraft());
                }}
              />
            )}
          </div>
        }
      />

      <div className="ops-toolbar">
        <label className="ops-search">
          <Input
            aria-label="Search properties"
            placeholder="Search name, locality, landmark or zone"
            value={filters.q ?? ""}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
        </label>
        <label>
          Status
          <select
            aria-label="Filter by status"
            value={filters.status ?? ""}
            onChange={(e) =>
              setFilters({ ...filters, status: e.target.value as PropertyStatus | "" })
            }
          >
            <option value="">All statuses</option>
            {PROPERTY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Locality
          <Input
            aria-label="Filter by locality"
            placeholder="All localities"
            value={filters.locality ?? ""}
            onChange={(e) => setFilters({ ...filters, locality: e.target.value })}
          />
        </label>
        <label>
          Zone
          <Input
            aria-label="Filter by zone"
            placeholder="All zones"
            value={filters.zone ?? ""}
            onChange={(e) => setFilters({ ...filters, zone: e.target.value })}
          />
        </label>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title="Refresh properties"
          aria-label="Refresh properties"
          onClick={() => void propertiesQuery.refetch()}
        >
          <RefreshCw />
        </Button>
      </div>

      <div className="ops-subbar">
        <label>
          <input
            type="checkbox"
            checked={Boolean(filters.includeArchived)}
            onChange={(e) => setFilters({ ...filters, includeArchived: e.target.checked })}
          />{" "}
          Include archived
        </label>
        <span>{properties.length} properties</span>
      </div>

      {notice && (
        <div className="ops-feedback" role="status">
          <span>{notice}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Dismiss notice"
            onClick={() => setNotice("")}
          >
            <X />
          </Button>
        </div>
      )}

      {propertiesQuery.isError && (
        <div className="ops-feedback error" role="alert">
          <span>
            {propertiesQuery.error instanceof Error
              ? propertiesQuery.error.message
              : "Failed to load properties."}
          </span>
        </div>
      )}

      {propertiesQuery.isLoading ? (
        <p role="status" className="py-8 text-sm text-muted-foreground">
          Loading properties from MongoDB…
        </p>
      ) : properties.length > 0 ? (
        <Table
          headers={[
            "Property",
            "Locality / Zone",
            "Rooms & Policy",
            "Monthly Band",
            "Amenities",
            "Status",
            "Actions",
          ]}
        >
          {properties.map((p) => (
            <tr key={p.id}>
              <td>
                <strong>{p.name}</strong>
                <small>{p.slug}</small>
              </td>
              <td>
                {p.locality}
                <small>{p.zone}</small>
              </td>
              <td>
                {p.roomOptions.map((r) => ROOM_OPTION_LABELS[r]).join(", ")}
                <small>{GENDER_POLICY_LABELS[p.genderPolicy]}</small>
              </td>
              <td>
                {p.monthlyTier || "—"}
                <small>
                  <Money value={p.monthlyMin} /> – <Money value={p.monthlyMax} />
                </small>
              </td>
              <td>
                {p.amenities.length} linked
                <small>
                  {p.amenities
                    .slice(0, 3)
                    .map((a) => a.name)
                    .join(", ")}
                </small>
              </td>
              <td>
                <Status>{p.archived ? "Archived" : p.status}</Status>
                {p.statusReason && <small>{p.statusReason}</small>}
              </td>
              <td>
                <div className="ops-row-actions">
                  {canWrite && (
                    <ActionIcon
                      title={`Edit ${p.name}`}
                      onClick={() => {
                        setFormError("");
                        setDraft(toDraft(p));
                      }}
                    >
                      <Pencil />
                    </ActionIcon>
                  )}
                  <ActionIcon title={`Preview ${p.name}`} onClick={() => setPreviewTarget(p)}>
                    <Eye />
                  </ActionIcon>
                  {canWrite && (
                    <ActionIcon
                      title={p.archived ? `Restore ${p.name}` : `Archive ${p.name}`}
                      onClick={() => setArchiveTarget(p)}
                    >
                      {p.archived ? <ArchiveRestore /> : <Archive />}
                    </ActionIcon>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No matching properties in MongoDB">
          {canWrite && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFormError("");
                setDraft(emptyDraft());
              }}
            >
              Create first property
            </Button>
          )}
        </Empty>
      )}

      <Dialog open={Boolean(draft)} onOpenChange={(next) => !next && setDraft(null)}>
        <DialogContent className="ops-dialog ops-dialog-wide">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit property" : "Create property"}</DialogTitle>
            <DialogDescription>Saves directly to MongoDB via Express API.</DialogDescription>
          </DialogHeader>
          {draft && (
            <PropertyForm
              key={draft.id ?? "new"}
              draft={draft}
              setDraft={(update) => setDraft((current) => (current ? update(current) : current))}
              amenities={propertyAmenities}
              amenitiesLoading={amenitiesQuery.isLoading}
              owners={owners}
              ownersState={
                ownersQuery.isError ? "error" : ownersQuery.isSuccess ? "ready" : "loading"
              }
              canAssignOwner={canAssignOwner}
              knownLocalities={knownLocalities}
              knownZones={knownZones}
              onCreateAmenity={async (name) => (await createAmenityMutation.mutateAsync(name)).id}
              creatingAmenity={createAmenityMutation.isPending}
              saving={savePropertyMutation.isPending}
              error={formError}
              onSave={() => {
                setFormError("");
                savePropertyMutation.mutate(draft);
              }}
              onCancel={() => setDraft(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <AmenitiesManagerDialog
        open={amenitiesModalOpen}
        onClose={() => setAmenitiesModalOpen(false)}
        amenities={amenities}
        onCreate={async (name) => {
          await createAmenityMutation.mutateAsync(name);
        }}
        onToggle={async (amenity) => {
          await updateAmenityMutation.mutateAsync({
            id: amenity.id,
            data: { isActive: !amenity.isActive },
          });
        }}
        onRename={async (amenity, name) => {
          await updateAmenityMutation.mutateAsync({
            id: amenity.id,
            data: { name },
          });
        }}
      />

      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(next) => !next && setArchiveTarget(null)}
      >
        <DialogContent className="ops-dialog">
          <DialogHeader>
            <DialogTitle>
              {archiveTarget?.archived ? "Restore property?" : "Archive property?"}
            </DialogTitle>
            <DialogDescription>
              {archiveTarget?.archived
                ? "This will make the property active again in MongoDB."
                : "Archived properties stay in MongoDB and are hidden from public listings."}
            </DialogDescription>
          </DialogHeader>
          {archiveMutation.isError && (
            <p className="ops-feedback error" role="alert">
              {archiveMutation.error instanceof Error
                ? archiveMutation.error.message
                : "Failed to update archive status."}
            </p>
          )}
          <div className="ops-editor-footer">
            <Button
              type="button"
              variant="outline"
              onClick={() => setArchiveTarget(null)}
              disabled={archiveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={archiveTarget?.archived ? "default" : "destructive"}
              disabled={archiveMutation.isPending}
              onClick={() => {
                if (archiveTarget) {
                  archiveMutation.mutate({
                    id: archiveTarget.id,
                    archived: !archiveTarget.archived,
                  });
                }
              }}
            >
              {archiveMutation.isPending
                ? "Updating…"
                : archiveTarget?.archived
                  ? "Restore property"
                  : "Archive property"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <LivePropertyPreview property={previewTarget} onClose={() => setPreviewTarget(null)} />
    </>
  );
}
