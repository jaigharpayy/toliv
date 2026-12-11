// Shared Add/Edit Property form. All values live in one draft owned by the caller, so
// switching tabs never loses input, and Save works from any tab.
import { useState, type KeyboardEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarX,
  Clock,
  House,
  Wallet,
  BedDouble,
  Check,
  FileText,
  ImageIcon,
  IndianRupee,
  Info,
  KeyRound,
  MapPin,
  Plus,
  ScrollText,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ValueCombobox } from "./value-combobox";
import {
  GENDER_POLICIES,
  GENDER_POLICY_LABELS,
  PROPERTY_STATUSES,
  ROOM_OPTIONS,
  ROOM_OPTION_LABELS,
  photoSrc,
  type AdminAmenity,
  type GenderPolicy,
  type PropertyPhoto,
  type PropertyStatus,
} from "./properties-api";
import {
  FORM_TABS,
  PHOTO_LIMITS,
  inlinePhotoBytes,
  slugify,
  statusNeedsReason,
  validateDraft,
  type FormTab,
  type OwnerOption,
  type PropertyDraft,
} from "./property-draft";
import { formatPolicyTime } from "@/lib/format-policy-time";

const TAB_ICONS: Record<FormTab, LucideIcon> = {
  basic: Info,
  rooms: BedDouble,
  pricing: IndianRupee,
  policies: ScrollText,
  photos: ImageIcon,
};

const STATUS_LABELS: Record<PropertyStatus, string> = {
  DRAFT: "Draft",
  REVIEW: "In review",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  DISABLED: "Disabled",
};

function Section({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <h4 className="pf-section pf-wide">
      <Icon aria-hidden />
      {title}
    </h4>
  );
}

/** Radix select that always opens below its trigger, at the trigger's width. */
function FormSelect<T extends string>({
  id,
  value,
  options,
  onChange,
}: {
  id: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger id={id} className="pf-select-trigger">
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        position="popper"
        side="bottom"
        align="start"
        sideOffset={6}
        avoidCollisions={false}
        className="pf-select-menu"
      >
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function OwnerPicker({
  owners,
  ownersState,
  value,
  onChange,
}: {
  owners: OwnerOption[];
  ownersState: "loading" | "error" | "ready";
  value: string;
  onChange: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const matches = owners.filter(
    (o) => !q || `${o.name ?? ""} ${o.email}`.toLowerCase().includes(q),
  );
  const current = owners.find((o) => o.id === value);
  return (
    <div className="pf-owner">
      <label className="pf-owner-search">
        <Search aria-hidden />
        <Input
          aria-label="Search owners"
          type="search"
          placeholder={ownersState === "loading" ? "Loading owners…" : "Search by name or email"}
          value={search}
          disabled={ownersState !== "ready"}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="pf-owner-status">
        <span>
          {!value
            ? "No owner assigned"
            : current
              ? "Owner assigned"
              : "Current owner (inactive or unavailable)"}
        </span>
        {value && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
            Remove
          </Button>
        )}
      </div>
      {ownersState === "ready" && owners.length > 0 && (
        <ul className="pf-owner-list" role="listbox" aria-label="Property owner">
          {matches.length === 0 ? (
            <li className="pf-owner-empty">No owners match “{search}”.</li>
          ) : (
            matches.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.id === value}
                  onClick={() => onChange(o.id)}
                >
                  <span>
                    <strong>{o.name || o.email}</strong>
                    {o.name && <small>{o.email}</small>}
                  </span>
                  {o.id === value && <Check aria-hidden />}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function FieldRow({
  label,
  htmlFor,
  error,
  hint,
  children,
  wide,
}: {
  label: string;
  htmlFor?: string;
  error?: string | undefined;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`pf-field${wide ? " pf-wide" : ""}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <small className="pf-hint">{hint}</small>}
      {error && (
        <small className="pf-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

function CheckGrid<T extends string>({
  legend,
  options,
  selected,
  onToggle,
  label,
  error,
}: {
  legend: string;
  options: readonly T[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  label: (value: T) => string;
  error?: string | undefined;
}) {
  return (
    <fieldset className="pf-field pf-wide">
      <legend>
        {legend} <span className="pf-count">({selected.length} selected)</span>
      </legend>
      <div className="pf-checks">
        {options.map((option) => (
          <label key={option} className="pf-check">
            <input
              type="checkbox"
              checked={selected.includes(option)}
              onChange={() => onToggle(option)}
            />
            <span>{label(option)}</span>
          </label>
        ))}
      </div>
      {error && (
        <small className="pf-error" role="alert">
          {error}
        </small>
      )}
    </fieldset>
  );
}

/** A list of short statements with a structured quick-add and a free-text custom entry. */
function ListEditor({
  label,
  values,
  onChange,
  placeholder,
  quickAdd,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  quickAdd?: ReactNode;
}) {
  const [entry, setEntry] = useState("");
  const id = `pf-${slugify(label)}`;
  const add = () => {
    const value = entry.trim();
    if (value.length < 2 || values.includes(value)) return;
    onChange([...values, value]);
    setEntry("");
  };
  return (
    <div className="pf-field pf-wide">
      <label htmlFor={id}>
        {label} <span className="pf-count">({values.length})</span>
      </label>
      {quickAdd}
      <div className="pf-inline">
        <Input
          id={id}
          placeholder={placeholder}
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={add}>
          Add
        </Button>
      </div>
      {values.length > 0 && (
        <ul className="pf-chips">
          {values.map((item, idx) => (
            <li key={`${idx}-${item}`}>
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(values.filter((_, i) => i !== idx))}
              >
                <X aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One bordered Policies section: quick-add rows, a custom entry row and the added items. */
function PolicySection({
  icon: Icon,
  title,
  listLabel,
  placeholder,
  values,
  onChange,
  quickRows,
}: {
  icon: LucideIcon;
  title: string;
  listLabel: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
  quickRows: Array<{ label: string; control: ReactNode; onAdd: () => void; disabled: boolean }>;
}) {
  const [entry, setEntry] = useState("");
  const id = `pf-${slugify(listLabel)}`;
  const add = () => {
    const value = entry.trim();
    if (value.length < 2 || values.includes(value)) return;
    onChange([...values, value]);
    setEntry("");
  };
  return (
    <section className="pf-policy" aria-labelledby={`${id}-title`}>
      <h4 id={`${id}-title`} className="pf-policy-head">
        <Icon aria-hidden />
        {title}
        <span className="pf-count">({values.length})</span>
      </h4>
      <div className="pf-policy-rows">
        {quickRows.map((row) => (
          <div key={row.label} className="pf-policy-row">
            <span className="pf-policy-label">{row.label}</span>
            <div className="pf-policy-control">{row.control}</div>
            <Button
              type="button"
              className="pf-policy-add"
              onClick={row.onAdd}
              disabled={row.disabled}
            >
              <Plus aria-hidden /> Add
            </Button>
          </div>
        ))}
        <div className="pf-policy-row">
          <label className="pf-policy-label" htmlFor={id}>
            Custom
          </label>
          <div className="pf-policy-control">
            <Input
              id={id}
              placeholder={placeholder}
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
          </div>
          <Button type="button" className="pf-policy-add" onClick={add}>
            <Plus aria-hidden /> Add
          </Button>
        </div>
      </div>
      {values.length ? (
        <table className="pf-policy-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Policy</th>
              <th scope="col">Remove</th>
            </tr>
          </thead>
          <tbody>
            {values.map((item, idx) => (
              <tr key={`${idx}-${item}`}>
                <td>{idx + 1}</td>
                <td>{formatPolicyTime(item)}</td>
                <td>
                  <button
                    type="button"
                    className="pf-policy-remove"
                    aria-label={`Remove ${item}`}
                    title={`Remove ${item}`}
                    onClick={() => onChange(values.filter((_, i) => i !== idx))}
                  >
                    <X aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="pf-policy-empty">No {listLabel.toLowerCase()} added yet.</p>
      )}
    </section>
  );
}

export function PropertyForm({
  draft,
  setDraft,
  amenities,
  amenitiesLoading,
  owners,
  ownersState,
  canAssignOwner,
  knownLocalities,
  knownZones,
  optionsLoading,
  onCreateAmenity,
  creatingAmenity,
  saving,
  error,
  onSave,
  onCancel,
}: {
  draft: PropertyDraft;
  setDraft: (update: (current: PropertyDraft) => PropertyDraft) => void;
  amenities: AdminAmenity[];
  amenitiesLoading: boolean;
  owners: OwnerOption[];
  ownersState: "loading" | "error" | "ready";
  canAssignOwner: boolean;
  knownLocalities: string[];
  knownZones: string[];
  optionsLoading?: boolean;
  onCreateAmenity: (name: string) => Promise<string>;
  creatingAmenity: boolean;
  saving: boolean;
  error: string;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<FormTab>("basic");
  const [attempted, setAttempted] = useState(false);
  const [customAmenity, setCustomAmenity] = useState("");
  const [amenitySearch, setAmenitySearch] = useState("");
  const [photoNotice, setPhotoNotice] = useState("");
  const [checkIn, setCheckIn] = useState("12:00");
  const [checkOut, setCheckOut] = useState("11:00");
  const [depositMonths, setDepositMonths] = useState("1");
  const [noticeDays, setNoticeDays] = useState("7");
  const [quietFrom, setQuietFrom] = useState("22:00");

  const set = <K extends keyof PropertyDraft>(key: K, value: PropertyDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const errors = validateDraft(draft);
  const fieldError = (field: string) =>
    attempted ? errors.find((e) => e.field === field)?.message : undefined;
  const tabErrors = (t: FormTab) => (attempted ? errors.filter((e) => e.tab === t).length : 0);

  const save = () => {
    setAttempted(true);
    const first = errors[0];
    if (first) {
      setTab(first.tab);
      return;
    }
    onSave();
  };

  const toggle = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  const appendTo = (
    key: "checkInOutPolicy" | "depositTerms" | "cancellationTerms" | "houseRules",
    text: string,
  ) => setDraft((d) => (d[key].includes(text) ? d : { ...d, [key]: [...d[key], text] }));

  const activeAmenities = amenities.filter((a) => a.isActive || draft.amenityIds.includes(a.id));
  const visibleAmenities = activeAmenities.filter((a) =>
    a.name.toLowerCase().includes(amenitySearch.trim().toLowerCase()),
  );
  const usedBytes = inlinePhotoBytes(draft.photos);

  const uploadPhotos = async (files: FileList | null) => {
    if (!files) return;
    const rejected: string[] = [];
    const accepted: PropertyPhoto[] = [];
    let total = usedBytes;
    for (const file of Array.from(files)) {
      if (draft.photos.length + accepted.length >= PHOTO_LIMITS.count)
        rejected.push(`${file.name} (10 photos max)`);
      else if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
        rejected.push(`${file.name} (PNG, JPEG or WebP only)`);
      else if (file.size > PHOTO_LIMITS.eachBytes) rejected.push(`${file.name} (over 2 MB)`);
      else if (total + file.size > PHOTO_LIMITS.totalBytes)
        rejected.push(`${file.name} (8 MB total reached)`);
      else {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
          reader.readAsDataURL(file);
        });
        total += file.size;
        accepted.push({
          id: crypto.randomUUID(),
          data,
          alt: file.name.replace(/\.[^.]+$/, ""),
          order: 0,
        });
      }
    }
    if (accepted.length) setDraft((d) => ({ ...d, photos: [...d.photos, ...accepted] }));
    setPhotoNotice(
      rejected.length
        ? `Not added: ${rejected.join("; ")}`
        : accepted.length
          ? `${accepted.length} photo(s) added.`
          : "",
    );
  };

  const movePhoto = (index: number, delta: number) =>
    setDraft((d) => {
      const photos = [...d.photos];
      const target = index + delta;
      if (target < 0 || target >= photos.length) return d;
      [photos[index], photos[target]] = [photos[target]!, photos[index]!];
      return { ...d, photos };
    });

  return (
    <form
      className="pf-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as FormTab)} className="pf-tabs">
        <TabsList className="pf-tablist">
          {FORM_TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="pf-tab">
              {(() => {
                const TabIcon = TAB_ICONS[t.id];
                return <TabIcon aria-hidden />;
              })()}
              <span className="pf-tab-label">{t.label}</span>
              {tabErrors(t.id) > 0 && (
                <span className="pf-tab-badge" aria-label={`${tabErrors(t.id)} error(s)`}>
                  {tabErrors(t.id)}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="pf-body">
          {error && (
            <p className="ops-feedback error" role="alert">
              {error}
            </p>
          )}

          <TabsContent value="basic" className="pf-grid">
            <Section icon={FileText} title="Identity" />
            <FieldRow label="Property name *" htmlFor="pf-name" error={fieldError("name")}>
              <Input
                id="pf-name"
                value={draft.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setDraft((d) => ({
                    ...d,
                    name,
                    ...(d.id || d.slugTouched ? {} : { slug: slugify(name) }),
                  }));
                }}
              />
            </FieldRow>
            <FieldRow
              label="Slug"
              htmlFor="pf-slug"
              error={fieldError("slug")}
              hint={
                draft.id
                  ? "Changing it changes the public link."
                  : "Generated from the name; edit to customise."
              }
            >
              <Input
                id="pf-slug"
                value={draft.slug}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, slug: e.target.value.toLowerCase(), slugTouched: true }))
                }
              />
            </FieldRow>
            <Section icon={MapPin} title="Location" />
            <FieldRow
              label="Locality *"
              htmlFor="pf-locality"
              error={fieldError("locality")}
              hint="Search existing localities or add a new one. New values are saved with the property."
            >
              <ValueCombobox
                id="pf-locality"
                noun="locality"
                value={draft.locality}
                options={knownLocalities}
                loading={optionsLoading}
                maxLength={80}
                invalid={Boolean(fieldError("locality"))}
                onChange={(v) => set("locality", v)}
              />
            </FieldRow>
            <FieldRow
              label="Zone *"
              htmlFor="pf-zone"
              error={fieldError("zone")}
              hint="Search existing zones or add a new one. New values are saved with the property."
            >
              <ValueCombobox
                id="pf-zone"
                noun="zone"
                value={draft.zone}
                options={knownZones}
                loading={optionsLoading}
                maxLength={50}
                invalid={Boolean(fieldError("zone"))}
                onChange={(v) => set("zone", v)}
              />
            </FieldRow>
            <FieldRow label="Address" htmlFor="pf-address">
              <Input
                id="pf-address"
                value={draft.address}
                onChange={(e) => set("address", e.target.value)}
              />
            </FieldRow>
            <FieldRow label="Landmark" htmlFor="pf-landmark">
              <Input
                id="pf-landmark"
                value={draft.landmark}
                onChange={(e) => set("landmark", e.target.value)}
              />
            </FieldRow>
            <Section icon={SlidersHorizontal} title="Listing" />
            <FieldRow label="Gender policy" htmlFor="pf-gender">
              <FormSelect<GenderPolicy>
                id="pf-gender"
                value={draft.genderPolicy}
                options={GENDER_POLICIES.map((gp) => ({
                  value: gp,
                  label: GENDER_POLICY_LABELS[gp],
                }))}
                onChange={(v) => set("genderPolicy", v)}
              />
            </FieldRow>
            <FieldRow label="Status" htmlFor="pf-status">
              <FormSelect<PropertyStatus>
                id="pf-status"
                value={draft.status}
                options={PROPERTY_STATUSES.map((st) => ({ value: st, label: STATUS_LABELS[st] }))}
                onChange={(v) => set("status", v)}
              />
            </FieldRow>
            {(statusNeedsReason(draft.status) || draft.statusReason) && (
              <FieldRow
                label={statusNeedsReason(draft.status) ? "Status reason *" : "Status note"}
                htmlFor="pf-reason"
                error={fieldError("statusReason")}
                wide
                {...(statusNeedsReason(draft.status)
                  ? {}
                  : { hint: "Internal note. Clear it once resolved." })}
              >
                <Input
                  id="pf-reason"
                  value={draft.statusReason}
                  onChange={(e) => set("statusReason", e.target.value)}
                />
              </FieldRow>
            )}
            {canAssignOwner && (
              <>
                <Section icon={KeyRound} title="Ownership" />
                <div className="pf-field pf-wide">
                  <span className="pf-label">Property owner</span>
                  <OwnerPicker
                    owners={owners}
                    ownersState={ownersState}
                    value={draft.ownerId}
                    onChange={(id) => set("ownerId", id)}
                  />
                  {ownersState === "error" ? (
                    <small className="pf-error">Owner accounts could not be loaded.</small>
                  ) : ownersState === "ready" && owners.length === 0 ? (
                    <small className="pf-hint">
                      No active property owner accounts yet. Create one under Users.
                    </small>
                  ) : (
                    <small className="pf-hint">
                      Only active property owner accounts are listed.
                    </small>
                  )}
                </div>
              </>
            )}
            <Section icon={FileText} title="Description" />
            <FieldRow label="About this property" htmlFor="pf-description" wide>
              <Textarea
                id="pf-description"
                rows={3}
                value={draft.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </FieldRow>
          </TabsContent>

          <TabsContent value="rooms" className="pf-grid">
            <CheckGrid
              legend="Accommodation types *"
              options={ROOM_OPTIONS}
              selected={draft.roomOptions}
              onToggle={(o) => set("roomOptions", toggle(draft.roomOptions, o))}
              label={(o) => ROOM_OPTION_LABELS[o]}
              error={fieldError("roomOptions")}
            />
            <fieldset className="pf-field pf-wide">
              <legend>
                Amenities <span className="pf-count">({draft.amenityIds.length} selected)</span>
              </legend>
              {amenitiesLoading ? (
                <small>Loading amenities…</small>
              ) : (
                <>
                  {activeAmenities.length > 8 && (
                    <Input
                      aria-label="Search amenities"
                      type="search"
                      placeholder="Search amenities"
                      value={amenitySearch}
                      onChange={(e) => setAmenitySearch(e.target.value)}
                    />
                  )}
                  <div className="pf-checks">
                    {visibleAmenities.map((a) => (
                      <label key={a.id} className="pf-check">
                        <input
                          type="checkbox"
                          checked={draft.amenityIds.includes(a.id)}
                          onChange={() => set("amenityIds", toggle(draft.amenityIds, a.id))}
                        />
                        <span>
                          {a.name}
                          {!a.isActive && " (inactive)"}
                        </span>
                      </label>
                    ))}
                  </div>
                </>
              )}
              <div className="pf-inline">
                <Input
                  aria-label="New amenity name"
                  placeholder="Not listed? Add an amenity"
                  value={customAmenity}
                  onChange={(e) => setCustomAmenity(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={creatingAmenity || customAmenity.trim().length < 2}
                  onClick={() =>
                    void onCreateAmenity(customAmenity.trim()).then((id) => {
                      setCustomAmenity("");
                      setDraft((d) =>
                        d.amenityIds.includes(id) ? d : { ...d, amenityIds: [...d.amenityIds, id] },
                      );
                    })
                  }
                >
                  <Plus aria-hidden /> Add
                </Button>
              </div>
            </fieldset>
            <ListEditor
              label="Highlights"
              placeholder="e.g. Meals included"
              values={draft.highlights}
              onChange={(v) => set("highlights", v)}
            />
          </TabsContent>

          <TabsContent value="pricing" className="pf-grid">
            <FieldRow
              label="Monthly PG tier"
              htmlFor="pf-tier"
              hint="As published, e.g. BASIC PLUS."
            >
              <Input
                id="pf-tier"
                value={draft.monthlyTier}
                onChange={(e) => set("monthlyTier", e.target.value)}
              />
            </FieldRow>
            <div className="pf-field">
              <span className="pf-label">Monthly range (₹)</span>
              <div className="pf-inline">
                <Input
                  aria-label="Monthly minimum"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={500}
                  placeholder="Min"
                  value={draft.monthlyMin}
                  onChange={(e) => set("monthlyMin", e.target.value)}
                />
                <span aria-hidden>–</span>
                <Input
                  aria-label="Monthly maximum"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={500}
                  placeholder="Max"
                  value={draft.monthlyMax}
                  onChange={(e) => set("monthlyMax", e.target.value)}
                />
              </div>
              {fieldError("monthly") ? (
                <small className="pf-error" role="alert">
                  {fieldError("monthly")}
                </small>
              ) : (
                <small className="pf-hint">
                  Published guidance only, not a quote. Leave blank if unknown.
                </small>
              )}
              {(draft.actualMonthlyMinPaise != null || draft.actualMonthlyMaxPaise != null) && (
                <small className="pf-hint">
                  Actual room rent (from configured rooms): ₹
                  {draft.actualMonthlyMinPaise == null
                    ? "?"
                    : (draft.actualMonthlyMinPaise / 100).toLocaleString("en-IN")}{" "}
                  – ₹
                  {draft.actualMonthlyMaxPaise == null
                    ? "?"
                    : (draft.actualMonthlyMaxPaise / 100).toLocaleString("en-IN")}{" "}
                  per month. This is separate from the published guidance above.
                </small>
              )}
            </div>
          </TabsContent>

          <TabsContent value="policies" className="pf-policy-tab">
            <PolicySection
              icon={Clock}
              title="Check-in & Check-out"
              listLabel="Check-in / check-out"
              placeholder="Custom policy"
              values={draft.checkInOutPolicy}
              onChange={(v) => set("checkInOutPolicy", v)}
              quickRows={[
                {
                  label: "Check-in from",
                  onAdd: () => appendTo("checkInOutPolicy", `Check-in from ${checkIn}`),
                  disabled: !checkIn,
                  control: (
                    <Input
                      aria-label="Check-in time"
                      type="time"
                      value={checkIn}
                      onChange={(e) => setCheckIn(e.target.value)}
                    />
                  ),
                },
                {
                  label: "Check-out by",
                  onAdd: () => appendTo("checkInOutPolicy", `Check-out by ${checkOut}`),
                  disabled: !checkOut,
                  control: (
                    <Input
                      aria-label="Check-out time"
                      type="time"
                      value={checkOut}
                      onChange={(e) => setCheckOut(e.target.value)}
                    />
                  ),
                },
              ]}
            />
            <PolicySection
              icon={House}
              title="House Rules"
              listLabel="House rules"
              placeholder="Custom rule"
              values={draft.houseRules}
              onChange={(v) => set("houseRules", v)}
              quickRows={[
                {
                  label: "Quiet hours from",
                  onAdd: () => appendTo("houseRules", `Quiet hours from ${quietFrom}`),
                  disabled: !quietFrom,
                  control: (
                    <Input
                      aria-label="Quiet hours start"
                      type="time"
                      value={quietFrom}
                      onChange={(e) => setQuietFrom(e.target.value)}
                    />
                  ),
                },
              ]}
            />
            <PolicySection
              icon={Wallet}
              title="Deposit Terms"
              listLabel="Deposit terms"
              placeholder="Custom deposit term"
              values={draft.depositTerms}
              onChange={(v) => set("depositTerms", v)}
              quickRows={[
                {
                  label: "Refundable deposit (months)",
                  onAdd: () =>
                    appendTo(
                      "depositTerms",
                      `${depositMonths} month${depositMonths === "1" ? "" : "s"} refundable deposit`,
                    ),
                  disabled: !(Number(depositMonths) > 0),
                  control: (
                    <Input
                      aria-label="Deposit months"
                      type="number"
                      min={1}
                      max={12}
                      value={depositMonths}
                      onChange={(e) => setDepositMonths(e.target.value)}
                    />
                  ),
                },
              ]}
            />
            <PolicySection
              icon={CalendarX}
              title="Cancellation Terms"
              listLabel="Cancellation terms"
              placeholder="Custom cancellation term"
              values={draft.cancellationTerms}
              onChange={(v) => set("cancellationTerms", v)}
              quickRows={[
                {
                  label: "Notice before check-in (days)",
                  onAdd: () =>
                    appendTo("cancellationTerms", `${noticeDays} days' notice before check-in`),
                  disabled: !(Number(noticeDays) > 0),
                  control: (
                    <Input
                      aria-label="Notice days"
                      type="number"
                      min={1}
                      max={90}
                      value={noticeDays}
                      onChange={(e) => setNoticeDays(e.target.value)}
                    />
                  ),
                },
              ]}
            />
          </TabsContent>

          <TabsContent value="photos" className="pf-grid">
            <div className="pf-field pf-wide">
              <label htmlFor="pf-photos">Upload photos</label>
              <Input
                id="pf-photos"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => {
                  void uploadPhotos(e.target.files);
                  e.target.value = "";
                }}
              />
              <small className="pf-hint">
                {draft.photos.length}/{PHOTO_LIMITS.count} photos · uploads{" "}
                {(usedBytes / 1024 / 1024).toFixed(1)} of 8 MB · PNG, JPEG or WebP, 2 MB each
              </small>
              {photoNotice && (
                <small className="pf-hint" role="status">
                  {photoNotice}
                </small>
              )}
              {fieldError("size") && (
                <small className="pf-error" role="alert">
                  {fieldError("size")}
                </small>
              )}
              {fieldError("alt") && (
                <small className="pf-error" role="alert">
                  {fieldError("alt")}
                </small>
              )}
            </div>
            {draft.photos.length > 0 && (
              <ul className="pf-photos pf-wide">
                {draft.photos.map((photo, index) => (
                  <li key={photo.id}>
                    <img src={photoSrc(photo)} alt="" />
                    <Input
                      aria-label={`Description for photo ${index + 1}`}
                      placeholder="Description *"
                      value={photo.alt}
                      aria-invalid={attempted && !photo.alt.trim()}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          photos: d.photos.map((x) =>
                            x.id === photo.id ? { ...x, alt: e.target.value } : x,
                          ),
                        }))
                      }
                    />
                    <div className="pf-photo-actions">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Move photo ${index + 1} earlier`}
                        disabled={index === 0}
                        onClick={() => movePhoto(index, -1)}
                      >
                        <ArrowLeft aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Move photo ${index + 1} later`}
                        disabled={index === draft.photos.length - 1}
                        onClick={() => movePhoto(index, 1)}
                      >
                        <ArrowRight aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove photo ${index + 1}`}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            photos: d.photos.filter((x) => x.id !== photo.id),
                          }))
                        }
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </div>
      </Tabs>

      <div className="ops-editor-footer pf-footer">
        {attempted && errors.length > 0 && (
          <span className="pf-error pf-footer-error" role="alert">
            Fix {errors.length} issue{errors.length === 1 ? "" : "s"} before saving.
          </span>
        )}
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : draft.id ? "Save changes" : "Create property"}
        </Button>
      </div>
    </form>
  );
}
