import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type KeyboardEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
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
import { Textarea } from "@/components/ui/textarea";
import { ActionIcon, CreateButton, Empty, Field, Money, PageHeading, Status, Table } from "./ui";
import {
  archiveAdminProperty,
  createAdminAmenity,
  createAdminProperty,
  GENDER_POLICIES,
  GENDER_POLICY_LABELS,
  listAdminAmenities,
  listAdminProperties,
  PROPERTY_STATUSES,
  ROOM_OPTIONS,
  ROOM_OPTION_LABELS,
  updateAdminAmenity,
  updateAdminProperty,
  type AdminAmenity,
  type AdminProperty,
  type AdminPropertyFilters,
  type GenderPolicy,
  type PropertyPhoto,
  type PropertyStatus,
  type PropertyUpsertInput,
  type RoomOption,
} from "./properties-api";

interface PropertyDraft {
  id?: string;
  slug: string;
  name: string;
  locality: string;
  zone: string;
  address: string;
  landmark: string;
  description: string;
  genderPolicy: GenderPolicy;
  roomOptions: RoomOption[];
  highlights: string[];
  houseRules: string[];
  checkInOutPolicy: string[];
  depositTerms: string[];
  cancellationTerms: string[];
  monthlyTier: string;
  monthlyMin: string;
  monthlyMax: string;
  photos: PropertyPhoto[];
  amenityIds: string[];
  status: PropertyStatus;
  statusReason: string;
}

function emptyDraft(): PropertyDraft {
  return {
    slug: "",
    name: "",
    locality: "",
    zone: "East",
    address: "",
    landmark: "",
    description: "",
    genderPolicy: "COED",
    roomOptions: ["PRIVATE"],
    highlights: [],
    houseRules: [],
    checkInOutPolicy: [],
    depositTerms: [],
    cancellationTerms: [],
    monthlyTier: "",
    monthlyMin: "",
    monthlyMax: "",
    photos: [],
    amenityIds: [],
    status: "DRAFT",
    statusReason: "",
  };
}

function toDraft(p: AdminProperty): PropertyDraft {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    locality: p.locality,
    zone: p.zone,
    address: p.address ?? "",
    landmark: p.landmark ?? "",
    description: p.description ?? "",
    genderPolicy: p.genderPolicy,
    roomOptions: [...p.roomOptions],
    highlights: [...p.highlights],
    houseRules: [...p.houseRules],
    checkInOutPolicy: [...p.checkInOutPolicy],
    depositTerms: [...p.depositTerms],
    cancellationTerms: [...p.cancellationTerms],
    monthlyTier: p.monthlyTier ?? "",
    monthlyMin: p.monthlyMin === null ? "" : String(p.monthlyMin),
    monthlyMax: p.monthlyMax === null ? "" : String(p.monthlyMax),
    photos: p.photos.map((photo) => ({ ...photo })),
    amenityIds: p.amenities.map((a) => a.id),
    status: p.status,
    statusReason: p.statusReason ?? "",
  };
}

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : NaN;
}

function buildPayload(draft: PropertyDraft): PropertyUpsertInput {
  const name = draft.name.trim();
  const locality = draft.locality.trim();
  const zone = draft.zone.trim();
  if (name.length < 2 || locality.length < 2 || zone.length < 2) {
    throw new Error("Name, locality, and zone must each be at least 2 characters.");
  }
  if (draft.roomOptions.length === 0) {
    throw new Error("Select at least one room option.");
  }

  const monthlyMin = parseOptionalInt(draft.monthlyMin);
  const monthlyMax = parseOptionalInt(draft.monthlyMax);
  if (Number.isNaN(monthlyMin) || Number.isNaN(monthlyMax)) {
    throw new Error("Monthly min and max must be non-negative whole numbers.");
  }
  if (monthlyMin !== null && monthlyMax !== null && monthlyMin > monthlyMax) {
    throw new Error("Monthly minimum cannot exceed monthly maximum.");
  }

  if (
    (draft.status === "REJECTED" || draft.status === "DISABLED") &&
    !draft.statusReason.trim()
  ) {
    throw new Error(`Provide a reason when setting status to ${draft.status}.`);
  }

  if (draft.photos.some((photo) => !photo.alt.trim())) {
    throw new Error("Every uploaded photo requires alt text.");
  }

  const slug = draft.slug.trim().toLowerCase();
  return {
    ...(slug ? { slug } : {}),
    name,
    locality,
    zone,
    address: draft.address.trim() || null,
    landmark: draft.landmark.trim() || null,
    description: draft.description.trim() || null,
    genderPolicy: draft.genderPolicy,
    roomOptions: draft.roomOptions,
    highlights: draft.highlights,
    houseRules: draft.houseRules,
    checkInOutPolicy: draft.checkInOutPolicy,
    depositTerms: draft.depositTerms,
    cancellationTerms: draft.cancellationTerms,
    monthlyTier: draft.monthlyTier.trim() || null,
    monthlyMin,
    monthlyMax,
    photos: draft.photos.map((photo, index) => ({
      id: photo.id,
      data: photo.data,
      alt: photo.alt.trim(),
      order: index,
    })),
    amenityIds: draft.amenityIds,
    status: draft.status,
    statusReason: draft.statusReason.trim() || null,
  };
}

function StringListEditor({
  label,
  placeholder,
  values,
  onChange,
}: {
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
}) {
  const [entry, setEntry] = useState("");

  const addItem = () => {
    const trimmed = entry.trim();
    if (trimmed.length < 2) return;
    onChange([...values, trimmed]);
    setEntry("");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addItem();
    }
  };

  return (
    <div className="ops-field">
      <span>
        {label} ({values.length})
      </span>
      <div className="flex gap-2">
        <Input
          aria-label={label}
          placeholder={placeholder}
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <Button type="button" variant="outline" size="sm" onClick={addItem}>
          Add
        </Button>
      </div>
      {values.length > 0 && (
        <ul className="space-y-1.5 pt-1">
          {values.map((item, idx) => (
            <li
              key={`${idx}-${item}`}
              className="flex items-center justify-between gap-2 rounded border bg-muted/40 px-2.5 py-1.5 text-xs"
            >
              <span className="break-words">{item}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(values.filter((_, i) => i !== idx))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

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
              <div key={amenity.id} className="flex items-center justify-between gap-2 p-2.5 text-xs">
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
            Live MongoDB record ({p?.status ?? ""}) — public pages still show static catalogue until wired.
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
                  <img key={photo.id} src={photo.data} alt={photo.alt} />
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
}: { canWrite?: boolean; canManageAmenities?: boolean } = {}) {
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
  const [inlineAmenityName, setInlineAmenityName] = useState("");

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
      const payload = buildPayload(currentDraft);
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

  const toggleRoomOption = (option: RoomOption) => {
    if (!draft) return;
    const exists = draft.roomOptions.includes(option);
    const next = exists
      ? draft.roomOptions.filter((x) => x !== option)
      : [...draft.roomOptions, option];
    setDraft({ ...draft, roomOptions: next });
  };

  const toggleAmenityId = (amenityId: string) => {
    if (!draft) return;
    const exists = draft.amenityIds.includes(amenityId);
    const next = exists
      ? draft.amenityIds.filter((x) => x !== amenityId)
      : [...draft.amenityIds, amenityId];
    setDraft({ ...draft, amenityIds: next });
  };

  const addInlineAmenity = async () => {
    const trimmed = inlineAmenityName.trim();
    if (trimmed.length < 2) {
      setFormError("Custom amenity name must be at least 2 characters.");
      return;
    }
    setFormError("");
    try {
      const created = await createAmenityMutation.mutateAsync(trimmed);
      setInlineAmenityName("");
      setDraft((current) =>
        current && !current.amenityIds.includes(created.id)
          ? { ...current, amenityIds: [...current.amenityIds, created.id] }
          : current,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create custom amenity.");
    }
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || !draft) return;
    const rejected: string[] = [];
    const accepted: PropertyPhoto[] = [];

    for (const file of Array.from(files)) {
      if (draft.photos.length + accepted.length >= 10) {
        rejected.push(`${file.name} (max 10 photos)`);
        continue;
      }
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        rejected.push(`${file.name} (only PNG/JPEG/WebP)`);
        continue;
      }
      if (file.size > 2_000_000) {
        rejected.push(`${file.name} (exceeds 2 MB)`);
        continue;
      }
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
        reader.readAsDataURL(file);
      });
      accepted.push({
        id: crypto.randomUUID(),
        data,
        alt: file.name.replace(/\.[^.]+$/, ""),
        order: draft.photos.length + accepted.length,
      });
    }

    if (accepted.length > 0) {
      setDraft((current) =>
        current ? { ...current, photos: [...current.photos, ...accepted] } : null,
      );
    }
    if (rejected.length > 0) {
      setFormError(`Skipped: ${rejected.join(", ")}`);
    }
  };

  return (
    <>
      <PageHeading
        eyebrow="MONGODB CATALOGUE"
        title="Properties"
        description="Manage live properties, room options, policies, and custom amenities in MongoDB."
        action={
          <div className="flex flex-wrap gap-2">
            {canManageAmenities && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setAmenitiesModalOpen(true)}
              >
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
        <Table headers={["Property", "Locality / Zone", "Rooms & Policy", "Monthly Band", "Amenities", "Status", "Actions"]}>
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
                <small>{p.amenities.slice(0, 3).map((a) => a.name).join(", ")}</small>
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
            <DialogDescription>
              Saves directly to MongoDB via Express API.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <>
              <div className="ops-editor-body space-y-5">
                {formError && (
                  <p className="ops-feedback error" role="alert">
                    {formError}
                  </p>
                )}

                <div className="ops-form-grid">
                  <Field label="Property name *">
                    <Input
                      aria-label="Property name"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Slug (optional, auto-generated if empty)">
                    <Input
                      aria-label="Slug"
                      placeholder="bellavent-coed"
                      value={draft.slug}
                      onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                    />
                  </Field>
                  <Field label="Locality *">
                    <Input
                      aria-label="Locality"
                      value={draft.locality}
                      onChange={(e) => setDraft({ ...draft, locality: e.target.value })}
                    />
                  </Field>
                  <Field label="Zone *">
                    <Input
                      aria-label="Zone"
                      value={draft.zone}
                      onChange={(e) => setDraft({ ...draft, zone: e.target.value })}
                    />
                  </Field>
                  <Field label="Address">
                    <Input
                      aria-label="Address"
                      value={draft.address}
                      onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                    />
                  </Field>
                  <Field label="Landmark">
                    <Input
                      aria-label="Landmark"
                      value={draft.landmark}
                      onChange={(e) => setDraft({ ...draft, landmark: e.target.value })}
                    />
                  </Field>
                  <Field label="Gender policy">
                    <select
                      aria-label="Gender policy"
                      value={draft.genderPolicy}
                      onChange={(e) =>
                        setDraft({ ...draft, genderPolicy: e.target.value as GenderPolicy })
                      }
                    >
                      {GENDER_POLICIES.map((gp) => (
                        <option key={gp} value={gp}>
                          {GENDER_POLICY_LABELS[gp]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Status">
                    <select
                      aria-label="Status"
                      value={draft.status}
                      onChange={(e) =>
                        setDraft({ ...draft, status: e.target.value as PropertyStatus })
                      }
                    >
                      {PROPERTY_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Monthly PG tier">
                    <Input
                      aria-label="Monthly PG tier"
                      placeholder="e.g. BASIC PLUS"
                      value={draft.monthlyTier}
                      onChange={(e) => setDraft({ ...draft, monthlyTier: e.target.value })}
                    />
                  </Field>
                  <Field label="Status reason (required for REJECTED / DISABLED)">
                    <Input
                      aria-label="Status reason"
                      placeholder="Reason if rejected or disabled"
                      value={draft.statusReason}
                      onChange={(e) => setDraft({ ...draft, statusReason: e.target.value })}
                    />
                  </Field>
                  <Field label="Monthly minimum (INR)">
                    <Input
                      aria-label="Monthly minimum"
                      type="number"
                      min="0"
                      value={draft.monthlyMin}
                      onChange={(e) => setDraft({ ...draft, monthlyMin: e.target.value })}
                    />
                  </Field>
                  <Field label="Monthly maximum (INR)">
                    <Input
                      aria-label="Monthly maximum"
                      type="number"
                      min="0"
                      value={draft.monthlyMax}
                      onChange={(e) => setDraft({ ...draft, monthlyMax: e.target.value })}
                    />
                  </Field>
                </div>

                <Field label="Description">
                  <Textarea
                    aria-label="Description"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  />
                </Field>

                <div className="ops-field">
                  <span>Room options *</span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ROOM_OPTIONS.map((option) => (
                      <label key={option} className="ops-check">
                        <input
                          type="checkbox"
                          checked={draft.roomOptions.includes(option)}
                          onChange={() => toggleRoomOption(option)}
                        />
                        {ROOM_OPTION_LABELS[option]}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="ops-field">
                  <span>Amenities ({draft.amenityIds.length} selected)</span>
                  {amenitiesQuery.isLoading ? (
                    <small>Loading amenities…</small>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {activeAmenities.map((amenity) => (
                        <label key={amenity.id} className="ops-check">
                          <input
                            type="checkbox"
                            checked={draft.amenityIds.includes(amenity.id)}
                            onChange={() => toggleAmenityId(amenity.id)}
                          />
                          {amenity.name}
                        </label>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2 pt-2">
                    <Input
                      aria-label="Add custom amenity"
                      placeholder="Add custom amenity (e.g. Balcony)"
                      value={inlineAmenityName}
                      onChange={(e) => setInlineAmenityName(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={createAmenityMutation.isPending}
                      onClick={() => void addInlineAmenity()}
                    >
                      <Plus /> Add amenity
                    </Button>
                  </div>
                </div>

                <div className="ops-form-grid">
                  <StringListEditor
                    label="Highlights"
                    placeholder="e.g. Meals Too"
                    values={draft.highlights}
                    onChange={(highlights) => setDraft({ ...draft, highlights })}
                  />
                  <StringListEditor
                    label="House rules"
                    placeholder="e.g. Quiet hours after 11 PM"
                    values={draft.houseRules}
                    onChange={(houseRules) => setDraft({ ...draft, houseRules })}
                  />
                  <StringListEditor
                    label="Check-in / out policy"
                    placeholder="e.g. Check-in 12:00 PM"
                    values={draft.checkInOutPolicy}
                    onChange={(checkInOutPolicy) => setDraft({ ...draft, checkInOutPolicy })}
                  />
                  <StringListEditor
                    label="Deposit terms"
                    placeholder="e.g. 1 month refundable deposit"
                    values={draft.depositTerms}
                    onChange={(depositTerms) => setDraft({ ...draft, depositTerms })}
                  />
                  <StringListEditor
                    label="Cancellation terms"
                    placeholder="e.g. 7 days notice before check-in"
                    values={draft.cancellationTerms}
                    onChange={(cancellationTerms) => setDraft({ ...draft, cancellationTerms })}
                  />
                </div>

                <div className="space-y-2">
                  <Field label="Photos (PNG / JPEG / WebP base64, max 2 MB each, up to 10)">
                    <Input
                      aria-label="Upload property photos"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      onChange={(e) => void handlePhotoUpload(e.target.files)}
                    />
                  </Field>
                  {draft.photos.length > 0 && (
                    <div className="ops-photo-grid">
                      {draft.photos.map((photo) => (
                        <div key={photo.id}>
                          <img src={photo.data} alt={photo.alt || "Property photo"} />
                          <Input
                            aria-label="Photo alt text"
                            placeholder="Photo alt text *"
                            value={photo.alt}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                photos: draft.photos.map((x) =>
                                  x.id === photo.id ? { ...x, alt: e.target.value } : x,
                                ),
                              })
                            }
                          />
                          <ActionIcon
                            title="Remove photo"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                photos: draft.photos.filter((x) => x.id !== photo.id),
                              })
                            }
                          >
                            <Trash2 />
                          </ActionIcon>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="ops-editor-footer">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDraft(null)}
                  disabled={savePropertyMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={savePropertyMutation.isPending}
                  onClick={() => {
                    setFormError("");
                    savePropertyMutation.mutate(draft);
                  }}
                >
                  {savePropertyMutation.isPending ? "Saving…" : "Save property"}
                </Button>
              </div>
            </>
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

      <Dialog open={Boolean(archiveTarget)} onOpenChange={(next) => !next && setArchiveTarget(null)}>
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
