import { distinctValues as distinctNormalized } from "./value-combobox";
import { photoSrc } from "@/features/admin/properties-api";
import { PropertyForm } from "./property-form";
import { buildPayload, emptyDraft, toDraft, type PropertyDraft } from "./property-draft";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  Archive,
  ArchiveRestore,
  BedDouble,
  CircleCheck,
  Eye,
  ImageOff,
  IndianRupee,
  Info,
  KeyRound,
  MapPin,
  ScrollText,
  Sparkles,
  type LucideIcon,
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
import { PropertyKpis, usePropertyOverview, type PropertyOverviewRow } from "./property-overview";
import { PropertyFilterBar } from "./property-filter-bar";
import {
  archiveAdminProperty,
  createAdminAmenity,
  createAdminProperty,
  getAdminProperty,
  GENDER_POLICY_LABELS,
  listAdminAmenities,
  listAdminProperties,
  listPropertyOwners,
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

function PreviewSection({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="pv-section">
      <h3>
        <Icon aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  );
}

function PreviewRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{children}</td>
    </tr>
  );
}

const Missing = ({ children = "Not provided" }: { children?: ReactNode }) => (
  <span className="pv-missing">{children}</span>
);

function PreviewList({ items }: { items: string[] }) {
  return items.length ? (
    <ul className="pv-list">
      {items.map((item, i) => (
        <li key={`${i}-${item}`}>{item}</li>
      ))}
    </ul>
  ) : (
    <Missing>None recorded</Missing>
  );
}

const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

function LivePropertyPreview({
  property: p,
  photosState = "ready",
  onClose,
  ownerName,
  rooms,
}: {
  property: AdminProperty | null;
  /** The list row has no photos; the gallery waits for the full property to load. */
  photosState?: "loading" | "error" | "ready";
  onClose: () => void;
  /** Resolved owner display name, when the caller has it. */
  ownerName?: string | null | undefined;
  rooms?: PropertyOverviewRow | undefined;
}) {
  const statusKey = p ? (p.archived ? "ARCHIVED" : p.status) : "";
  return (
    <Dialog open={Boolean(p)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="ops-dialog ops-dialog-wide pv-dialog">
        {p && (
          <>
            <DialogHeader className="pv-head">
              <div className="pv-title">
                <DialogTitle>{p.name}</DialogTitle>
                <span className="property-status" data-status={statusKey}>
                  {statusKey.toLowerCase()}
                </span>
              </div>
              <DialogDescription className="pv-location">
                <MapPin aria-hidden />
                {[p.locality, p.zone !== p.locality ? p.zone : null].filter(Boolean).join(", ")}
              </DialogDescription>
            </DialogHeader>

            <div className="pv-body">
              {photosState !== "ready" ? (
                <div className="pv-no-photos" role="status">
                  <ImageOff aria-hidden />
                  {photosState === "loading" ? "Loading photos…" : "Could not load photos"}
                </div>
              ) : p.photos.length > 0 ? (
                <div className="pv-gallery">
                  {p.photos.map((photo) => (
                    <figure key={photo.id}>
                      <img src={photoSrc(photo)} alt={photo.alt} loading="lazy" />
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="pv-no-photos">
                  <ImageOff aria-hidden />
                  No photos uploaded yet
                </div>
              )}

              <PreviewSection icon={Info} title="Basic details">
                <table className="pv-table">
                  <tbody>
                    <PreviewRow label="Address">{p.address || <Missing />}</PreviewRow>
                    <PreviewRow label="Landmark">{p.landmark || <Missing />}</PreviewRow>
                    <PreviewRow label="Description">
                      {p.description ? (
                        <span className="pv-text">{p.description}</span>
                      ) : (
                        <Missing />
                      )}
                    </PreviewRow>
                    <PreviewRow label="Gender policy">
                      {GENDER_POLICY_LABELS[p.genderPolicy]}
                    </PreviewRow>
                    {p.statusReason && (
                      <PreviewRow label="Status note">{p.statusReason}</PreviewRow>
                    )}
                  </tbody>
                </table>
              </PreviewSection>

              <PreviewSection icon={KeyRound} title="Ownership">
                <table className="pv-table">
                  <tbody>
                    <PreviewRow label="Property owner">
                      {!p.ownerId ? (
                        <Missing>Not assigned</Missing>
                      ) : ownerName ? (
                        ownerName
                      ) : (
                        "Assigned"
                      )}
                    </PreviewRow>
                  </tbody>
                </table>
              </PreviewSection>

              <PreviewSection icon={BedDouble} title="Rooms">
                <table className="pv-table">
                  <tbody>
                    <PreviewRow label="Accommodation types">
                      {p.roomOptions.length ? (
                        <span className="pv-badges">
                          {p.roomOptions.map((r) => (
                            <span key={r} className="pv-badge">
                              {ROOM_OPTION_LABELS[r]}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <Missing />
                      )}
                    </PreviewRow>
                    <PreviewRow label="Highlights">
                      {p.highlights.length ? (
                        <span className="pv-badges">
                          {p.highlights.map((h) => (
                            <span key={h} className="pv-badge pv-badge-soft">
                              <Sparkles aria-hidden />
                              {h}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <Missing>None recorded</Missing>
                      )}
                    </PreviewRow>
                    {rooms && (
                      <>
                        <PreviewRow label="Configured rooms">
                          {rooms.configuredRooms || <Missing>Not configured</Missing>}
                        </PreviewRow>
                        {rooms.configuredRooms > 0 && (
                          <PreviewRow label="Capacity">
                            {rooms.totalCapacity} beds
                            {rooms.availableCapacity !== null
                              ? ` · ${rooms.availableCapacity} available tonight`
                              : " · not sellable"}
                          </PreviewRow>
                        )}
                      </>
                    )}
                  </tbody>
                </table>
              </PreviewSection>

              <PreviewSection icon={Sparkles} title={`Amenities (${p.amenities.length})`}>
                {p.amenities.length ? (
                  <div className="pv-badges">
                    {p.amenities.map((a) => (
                      <span key={a.id} className="pv-badge">
                        <CircleCheck aria-hidden />
                        {a.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <Missing>No amenities linked</Missing>
                )}
              </PreviewSection>

              <PreviewSection icon={IndianRupee} title="Pricing">
                <table className="pv-table">
                  <tbody>
                    <PreviewRow label="Published guidance (monthly)">
                      {p.monthlyMin === null && p.monthlyMax === null ? (
                        <Missing />
                      ) : (
                        <>
                          <Money value={p.monthlyMin} /> – <Money value={p.monthlyMax} />
                          {p.monthlyTier && <span className="pv-sub">{p.monthlyTier}</span>}
                        </>
                      )}
                    </PreviewRow>
                    <PreviewRow label="Actual room rent (configured rooms)">
                      {p.actualMonthlyMinPaise == null && p.actualMonthlyMaxPaise == null ? (
                        <Missing>No priced rooms</Missing>
                      ) : (
                        <>
                          {p.actualMonthlyMinPaise == null ? "?" : rupees(p.actualMonthlyMinPaise)}{" "}
                          –{" "}
                          {p.actualMonthlyMaxPaise == null ? "?" : rupees(p.actualMonthlyMaxPaise)}
                        </>
                      )}
                    </PreviewRow>
                  </tbody>
                </table>
                <p className="pv-note">
                  Published guidance is what customers see on the listing. It is not a quote or a
                  room rate.
                </p>
              </PreviewSection>

              <PreviewSection icon={ScrollText} title="Policies">
                <table className="pv-table">
                  <tbody>
                    <PreviewRow label="Check-in / check-out">
                      <PreviewList items={p.checkInOutPolicy} />
                    </PreviewRow>
                    <PreviewRow label="House rules">
                      <PreviewList items={p.houseRules} />
                    </PreviewRow>
                    <PreviewRow label="Deposit terms">
                      <PreviewList items={p.depositTerms} />
                    </PreviewRow>
                    <PreviewRow label="Cancellation terms">
                      <PreviewList items={p.cancellationTerms} />
                    </PreviewRow>
                  </tbody>
                </table>
              </PreviewSection>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * MongoDB property management. `canWrite` / `canManageAmenities` hide controls the
 * signed-in staff member has no permission for; the API enforces the same rules.
 */
const EMPTY_FILTERS: AdminPropertyFilters = {
  q: "",
  status: "",
  zone: "",
  locality: "",
  includeArchived: false,
};

function hasActiveFilters(f: AdminPropertyFilters) {
  return Boolean(f.q?.trim() || f.status || f.zone || f.locality || f.includeArchived);
}

/** Case-insensitive distinct values (the API matches locality/zone case-insensitively). */
const distinctValues = distinctNormalized;

export function PropertiesPage({
  canWrite = true,
  canManageAmenities = true,
  canAssignOwner = true,
  operationalView = false,
}: {
  canWrite?: boolean;
  canManageAmenities?: boolean;
  canAssignOwner?: boolean;
  /** Admin-only compact table with capacity data and KPI cards. */
  operationalView?: boolean;
} = {}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AdminPropertyFilters>(EMPTY_FILTERS);
  const [draft, setDraft] = useState<PropertyDraft | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [archiveTarget, setArchiveTarget] = useState<AdminProperty | null>(null);
  const [previewTarget, setPreviewTarget] = useState<AdminProperty | null>(null);
  const [openingEditId, setOpeningEditId] = useState<string | null>(null);
  const [amenitiesModalOpen, setAmenitiesModalOpen] = useState(false);

  const propertiesQuery = useQuery({
    queryKey: ["admin", "properties", filters],
    queryFn: () => listAdminProperties(filters),
  });

  // List rows carry only a thumbnail; the preview loads the full property for its gallery.
  const previewQuery = useQuery({
    queryKey: ["admin", "properties", "detail", previewTarget?.id],
    queryFn: () => getAdminProperty(previewTarget!.id),
    enabled: Boolean(previewTarget),
  });

  // Editing always starts from the full property (with photos), never from a list row.
  const openEdit = async (p: AdminProperty) => {
    setFormError("");
    setNotice("");
    setOpeningEditId(p.id);
    try {
      const full = await queryClient.fetchQuery({
        queryKey: ["admin", "properties", "detail", p.id],
        queryFn: () => getAdminProperty(p.id),
        staleTime: 0,
      });
      setDraft(toDraft(full));
    } catch (err) {
      setNotice(
        `Could not open "${p.name}" for editing: ${err instanceof Error ? err.message : "load failed"}.`,
      );
    } finally {
      setOpeningEditId(null);
    }
  };

  const overviewQuery = usePropertyOverview(operationalView);
  const overviewById = new Map((overviewQuery.data?.properties ?? []).map((o) => [o.id, o]));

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
  // Filter options come from every stored property, independent of the active filters.
  const filterOptionsQuery = useQuery({
    queryKey: ["admin", "properties", "filter-options"],
    queryFn: () => listAdminProperties({ includeArchived: true }),
    enabled: operationalView || Boolean(draft),
  });
  const filterLocalities = distinctValues((filterOptionsQuery.data ?? []).map((p) => p.locality));
  const filterZones = distinctValues((filterOptionsQuery.data ?? []).map((p) => p.zone));
  // Form options also come from every stored property, never the filtered table.
  const knownLocalities = filterLocalities;
  const knownZones = filterZones;
  const ownersQuery = useQuery({
    queryKey: ["admin", "properties", "owner-options"],
    queryFn: () => listPropertyOwners(),
    enabled: canAssignOwner && Boolean(draft),
  });
  const owners = ownersQuery.data ?? [];

  return (
    <>
      <PageHeading
        {...(operationalView ? { eyebrow: "OPERATIONS" } : {})}
        compact
        title="Properties"
        description={
          operationalView
            ? "Rooms, capacity and tonight's availability for every property."
            : "Manage live properties, room options, policies, and custom amenities in MongoDB."
        }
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

      {operationalView && <PropertyKpis overview={overviewQuery.data} />}
      {operationalView && overviewQuery.isError && (
        <div className="ops-feedback error" role="alert">
          <span>Capacity overview unavailable. Room and capacity columns show “—”.</span>
        </div>
      )}

      {operationalView ? (
        <PropertyFilterBar
          filters={filters}
          onChange={setFilters}
          onRefresh={() => {
            void propertiesQuery.refetch();
            void overviewQuery.refetch();
            void filterOptionsQuery.refetch();
          }}
          localities={filterLocalities}
          zones={filterZones}
        />
      ) : (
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
            onClick={() => {
              void propertiesQuery.refetch();
              if (operationalView) void overviewQuery.refetch();
            }}
          >
            <RefreshCw />
          </Button>
        </div>
      )}

      <div className="ops-subbar">
        <label>
          <input
            type="checkbox"
            checked={Boolean(filters.includeArchived)}
            onChange={(e) => setFilters({ ...filters, includeArchived: e.target.checked })}
          />{" "}
          Include archived
        </label>
        <span>
          {propertiesQuery.isLoading
            ? "Loading…"
            : `${properties.length} ${properties.length === 1 ? "property" : "properties"}${operationalView && hasActiveFilters(filters) ? " match these filters" : ""}`}
        </span>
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
      ) : properties.length > 0 && operationalView ? (
        <div className="property-ops-table">
          <Table
            headers={[
              "Property",
              "Locality",
              "Owner",
              "Rooms",
              "Capacity",
              "Available tonight",
              "Published rent range",
              "Status",
              "Actions",
            ]}
          >
            {properties.map((p) => {
              const o = overviewById.get(p.id);
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td>{p.locality}</td>
                  <td>
                    {o ? (o.owner ?? <span className="property-muted">Unassigned</span>) : "—"}
                  </td>
                  <td>
                    {!o ? (
                      "—"
                    ) : o.configuredRooms === 0 ? (
                      <span className="property-flag" title="No room or bed records yet">
                        Not configured
                      </span>
                    ) : (
                      o.configuredRooms
                    )}
                  </td>
                  <td>{o && o.configuredRooms > 0 ? o.totalCapacity : "—"}</td>
                  <td>
                    {!o || o.configuredRooms === 0 ? (
                      "—"
                    ) : o.availableCapacity === null ? (
                      <span
                        className="property-muted"
                        title="Only active rooms in published properties can be sold"
                      >
                        Not sellable
                      </span>
                    ) : (
                      <span className={o.availableCapacity === 0 ? "property-full" : undefined}>
                        {o.availableCapacity} of {o.totalCapacity}
                      </span>
                    )}
                  </td>
                  <td title="Published guidance shown to customers, not a room rent">
                    {p.monthlyMin === null && p.monthlyMax === null ? (
                      "—"
                    ) : (
                      <>
                        <Money value={p.monthlyMin} /> – <Money value={p.monthlyMax} />
                      </>
                    )}
                  </td>
                  <td>
                    <span
                      className="property-status"
                      data-status={p.archived ? "ARCHIVED" : p.status}
                      title={p.statusReason ?? undefined}
                    >
                      {(p.archived ? "Archived" : p.status).toLowerCase()}
                    </span>
                  </td>
                  <td>
                    <div className="ops-row-actions">
                      {canWrite && (
                        <ActionIcon
                          title={`Edit ${p.name}`}
                          disabled={openingEditId !== null}
                          onClick={() => void openEdit(p)}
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
              );
            })}
          </Table>
        </div>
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
                      disabled={openingEditId !== null}
                      onClick={() => void openEdit(p)}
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
        <Empty
          title={
            operationalView
              ? hasActiveFilters(filters)
                ? "No properties match these filters"
                : "No properties yet"
              : "No matching properties in MongoDB"
          }
        >
          {operationalView && hasActiveFilters(filters) && (
            <Button type="button" variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </Button>
          )}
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
              {draft?.id
                ? "Update the details below, then save your changes."
                : "Fill in the details below, then create the property."}
            </DialogDescription>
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
              optionsLoading={filterOptionsQuery.isLoading}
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

      <LivePropertyPreview
        property={previewQuery.data ?? previewTarget}
        photosState={
          previewQuery.data ? "ready" : previewQuery.isError ? "error" : "loading"
        }
        onClose={() => setPreviewTarget(null)}
        ownerName={previewTarget ? overviewById.get(previewTarget.id)?.owner : undefined}
        rooms={previewTarget ? overviewById.get(previewTarget.id) : undefined}
      />
    </>
  );
}
