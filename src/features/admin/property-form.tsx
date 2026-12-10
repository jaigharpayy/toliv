// Shared Add/Edit Property form. All values live in one draft owned by the caller, so
// switching tabs never loses input, and Save works from any tab.
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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

function QuickAdd({
  children,
  onAdd,
  disabled,
}: {
  children: ReactNode;
  onAdd: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="pf-inline pf-quick">
      {children}
      <Button type="button" variant="secondary" size="sm" onClick={onAdd} disabled={disabled}>
        <Plus aria-hidden /> Add
      </Button>
    </div>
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
  onCreateAmenity: (name: string) => Promise<string>;
  creatingAmenity: boolean;
  saving: boolean;
  error: string;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<FormTab>("basic");
  const [attempted, setAttempted] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");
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
  const filteredOwners = useMemo(() => {
    const q = ownerSearch.trim().toLowerCase();
    return owners.filter(
      (o) => !q || `${o.name ?? ""} ${o.email}`.toLowerCase().includes(q) || o.id === draft.ownerId,
    );
  }, [owners, ownerSearch, draft.ownerId]);
  const assignedMissing = draft.ownerId && !owners.some((o) => o.id === draft.ownerId);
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
              {t.label}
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
            <FieldRow
              label="Locality *"
              htmlFor="pf-locality"
              error={fieldError("locality")}
              hint="Pick an existing locality or type a new one."
            >
              <Input
                id="pf-locality"
                list="pf-localities"
                value={draft.locality}
                onChange={(e) => set("locality", e.target.value)}
              />
              <datalist id="pf-localities">
                {knownLocalities.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </FieldRow>
            <FieldRow
              label="Zone *"
              htmlFor="pf-zone"
              error={fieldError("zone")}
              hint="Pick an existing zone or type a new one."
            >
              <Input
                id="pf-zone"
                list="pf-zones"
                value={draft.zone}
                onChange={(e) => set("zone", e.target.value)}
              />
              <datalist id="pf-zones">
                {knownZones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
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
            <FieldRow label="Gender policy" htmlFor="pf-gender">
              <select
                id="pf-gender"
                className="pf-select"
                value={draft.genderPolicy}
                onChange={(e) => set("genderPolicy", e.target.value as GenderPolicy)}
              >
                {GENDER_POLICIES.map((gp) => (
                  <option key={gp} value={gp}>
                    {GENDER_POLICY_LABELS[gp]}
                  </option>
                ))}
              </select>
            </FieldRow>
            <FieldRow label="Status" htmlFor="pf-status">
              <select
                id="pf-status"
                className="pf-select"
                value={draft.status}
                onChange={(e) => set("status", e.target.value as PropertyStatus)}
              >
                {PROPERTY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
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
              <FieldRow
                label="Property owner"
                htmlFor="pf-owner"
                wide
                hint="Only active property owner accounts are listed."
              >
                <div className="pf-inline">
                  <Input
                    aria-label="Search owners"
                    type="search"
                    placeholder="Search by name or email"
                    value={ownerSearch}
                    onChange={(e) => setOwnerSearch(e.target.value)}
                    className="pf-owner-search"
                  />
                  <select
                    id="pf-owner"
                    className="pf-select"
                    value={draft.ownerId}
                    onChange={(e) => set("ownerId", e.target.value)}
                    disabled={ownersState !== "ready"}
                  >
                    <option value="">
                      {ownersState === "loading" ? "Loading owners…" : "No owner assigned"}
                    </option>
                    {assignedMissing && (
                      <option value={draft.ownerId}>Current owner (inactive or unavailable)</option>
                    )}
                    {filteredOwners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name ? `${o.name} · ${o.email}` : o.email}
                      </option>
                    ))}
                  </select>
                  {draft.ownerId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => set("ownerId", "")}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                {ownersState === "error" && (
                  <small className="pf-error">Owner accounts could not be loaded.</small>
                )}
                {ownersState === "ready" && owners.length === 0 && (
                  <small className="pf-hint">
                    No active property owner accounts yet. Create one under Users.
                  </small>
                )}
              </FieldRow>
            )}
            <FieldRow label="Description" htmlFor="pf-description" wide>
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
                  Actual configured room range: ₹{draft.actualMonthlyMinPaise == null ? "?" : (draft.actualMonthlyMinPaise / 100).toFixed(2)} – ₹{draft.actualMonthlyMaxPaise == null ? "?" : (draft.actualMonthlyMaxPaise / 100).toFixed(2)} per month. Derived from active rooms with valid rates; published guidance above is separate.
                </small>
              )}
            </div>
          </TabsContent>

          <TabsContent value="policies" className="pf-grid">
            <ListEditor
              label="Check-in / check-out"
              placeholder="Custom policy"
              values={draft.checkInOutPolicy}
              onChange={(v) => set("checkInOutPolicy", v)}
              quickAdd={
                <>
                  <QuickAdd
                    onAdd={() => appendTo("checkInOutPolicy", `Check-in from ${checkIn}`)}
                    disabled={!checkIn}
                  >
                    <span className="pf-quick-label">Check-in from</span>
                    <Input
                      aria-label="Check-in time"
                      type="time"
                      value={checkIn}
                      onChange={(e) => setCheckIn(e.target.value)}
                    />
                  </QuickAdd>
                  <QuickAdd
                    onAdd={() => appendTo("checkInOutPolicy", `Check-out by ${checkOut}`)}
                    disabled={!checkOut}
                  >
                    <span className="pf-quick-label">Check-out by</span>
                    <Input
                      aria-label="Check-out time"
                      type="time"
                      value={checkOut}
                      onChange={(e) => setCheckOut(e.target.value)}
                    />
                  </QuickAdd>
                </>
              }
            />
            <ListEditor
              label="House rules"
              placeholder="Custom rule"
              values={draft.houseRules}
              onChange={(v) => set("houseRules", v)}
              quickAdd={
                <QuickAdd
                  onAdd={() => appendTo("houseRules", `Quiet hours from ${quietFrom}`)}
                  disabled={!quietFrom}
                >
                  <span className="pf-quick-label">Quiet hours from</span>
                  <Input
                    aria-label="Quiet hours start"
                    type="time"
                    value={quietFrom}
                    onChange={(e) => setQuietFrom(e.target.value)}
                  />
                </QuickAdd>
              }
            />
            <ListEditor
              label="Deposit terms"
              placeholder="Custom deposit term"
              values={draft.depositTerms}
              onChange={(v) => set("depositTerms", v)}
              quickAdd={
                <QuickAdd
                  onAdd={() =>
                    appendTo(
                      "depositTerms",
                      `${depositMonths} month${depositMonths === "1" ? "" : "s"} refundable deposit`,
                    )
                  }
                  disabled={!(Number(depositMonths) > 0)}
                >
                  <Input
                    aria-label="Deposit months"
                    type="number"
                    min={1}
                    max={12}
                    value={depositMonths}
                    onChange={(e) => setDepositMonths(e.target.value)}
                    className="pf-num"
                  />
                  <span className="pf-quick-label">month(s) refundable deposit</span>
                </QuickAdd>
              }
            />
            <ListEditor
              label="Cancellation terms"
              placeholder="Custom cancellation term"
              values={draft.cancellationTerms}
              onChange={(v) => set("cancellationTerms", v)}
              quickAdd={
                <QuickAdd
                  onAdd={() =>
                    appendTo("cancellationTerms", `${noticeDays} days' notice before check-in`)
                  }
                  disabled={!(Number(noticeDays) > 0)}
                >
                  <Input
                    aria-label="Notice days"
                    type="number"
                    min={1}
                    max={90}
                    value={noticeDays}
                    onChange={(e) => setNoticeDays(e.target.value)}
                    className="pf-num"
                  />
                  <span className="pf-quick-label">days&apos; notice before check-in</span>
                </QuickAdd>
              }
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
                        ←
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Move photo ${index + 1} later`}
                        disabled={index === draft.photos.length - 1}
                        onClick={() => movePhoto(index, 1)}
                      >
                        →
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
