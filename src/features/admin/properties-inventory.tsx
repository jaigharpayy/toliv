import { PricingPanel } from "./pricing";
import { useState } from "react";
import { Copy, Archive, Pencil, Eye, Check, ImagePlus, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdmin } from "./state";
import {
  blankProperty,
  completeness,
  dateWindow,
  id,
  reserved,
  today,
  type Property,
  type Unit,
  type Cell,
} from "./model";
import { addNights } from "@/features/explore/inventory";
import {
  ActionIcon,
  Confirm,
  CreateButton,
  Editor,
  Empty,
  Field,
  Money,
  PageHeading,
  PropertyPreview,
  PropertySelect,
  Status,
  Table,
  Toolbar,
} from "./ui";
export function PropertiesPage() {
  const { w, filters, dispatch } = useAdmin();
  const [draft, setDraft] = useState<Property | null>(null);
  const [archive, setArchive] = useState<Property | null>(null);
  const [preview, setPreview] = useState<Property | null>(null);
  const [all, setAll] = useState(false);
  const [review, setReview] = useState(false);
  const rows = w.properties.filter(
    (p) =>
      (all || !p.archived) &&
      (!review || p.state === "Review") &&
      (!filters.zone || p.zone === filters.zone) &&
      (!filters.property || p.id === filters.property) &&
      p.name.toLowerCase().includes(filters.query.toLowerCase()),
  );
  const update = (field: keyof Property, value: unknown) => {
    if (!draft) return;
    setDraft({
      ...draft,
      [field]: value,
      provenance: {
        ...draft.provenance,
        [field]: {
          source: "Local synthetic entry",
          checked: today(),
          note: "Training only — no public verification",
        },
      },
    });
  };
  const save = () => {
    if (draft && dispatch({ type: "property", value: draft })) setDraft(null);
  };
  return (
    <>
      <PageHeading
        eyebrow="CATALOGUE OPERATIONS"
        title="Properties"
        description="Local drafts, field provenance and listing readiness."
        action={<CreateButton label="Create property" onClick={() => setDraft(blankProperty())} />}
      />
      <Toolbar />
      <div className="ops-subbar">
        <label>
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Include
          archived
        </label>
        <label>
          <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />{" "}
          Review queue
        </label>
        <span>{rows.length} properties</span>
      </div>
      {rows.length ? (
        <Table
          headers={[
            "Property",
            "Locality / zone",
            "Rooms",
            "PG tier / month",
            "Completeness",
            "Local state",
            "Actions",
          ]}
        >
          {rows.map((p) => (
            <tr key={p.id}>
              <td>
                <strong>{p.name}</strong>
                <small>{p.sourceUrl || "Source not supplied"}</small>
              </td>
              <td>
                {p.locality}
                <small>{p.zone}</small>
              </td>
              <td>{p.rooms.join(", ")}</td>
              <td>
                {p.pgTier || "Unknown"}
                <small>
                  <Money value={p.pgMin} /> – <Money value={p.pgMax} />
                </small>
              </td>
              <td>
                <progress max={100} value={completeness(p).percent} />
                <small>
                  {completeness(p).percent}% · {Object.keys(p.provenance).length} field sources
                </small>
              </td>
              <td>
                <Status>{p.archived ? "Archived" : p.state}</Status>
              </td>
              <td>
                <div className="ops-row-actions">
                  <ActionIcon title={`Edit ${p.name}`} onClick={() => setDraft(structuredClone(p))}>
                    <Pencil />
                  </ActionIcon>
                  <ActionIcon
                    title={`Duplicate ${p.name}`}
                    onClick={() => {
                      const next = {
                        ...structuredClone(p),
                        id: id("property"),
                        name: p.name + " copy",
                        state: "Draft" as const,
                        archived: false,
                        photos: [],
                        catalogueId: "",
                      };
                      dispatch({ type: "property", value: next });
                    }}
                  >
                    <Copy />
                  </ActionIcon>
                  <ActionIcon title={`Preview ${p.name}`} onClick={() => setPreview(p)}>
                    <Eye />
                  </ActionIcon>
                  <ActionIcon
                    title={`Archive ${p.name}`}
                    disabled={p.archived}
                    onClick={() => setArchive(p)}
                  >
                    <Archive />
                  </ActionIcon>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No matching properties">
          <Button variant="outline" onClick={() => setDraft(blankProperty())}>
            Create local property
          </Button>
        </Empty>
      )}
      <Editor
        open={Boolean(draft)}
        title={w.properties.some((p) => p.id === draft?.id) ? "Edit property" : "Create property"}
        onClose={() => setDraft(null)}
        onSave={save}
        wide
      >
        {draft && (
          <>
            <div className="ops-form-grid">
              <Field label="Property name (synthetic)">
                <Input value={draft.name} onChange={(e) => update("name", e.target.value)} />
              </Field>
              <Field label="Locality">
                <Input
                  value={draft.locality}
                  onChange={(e) => update("locality", e.target.value)}
                />
              </Field>
              <Field label="Zone">
                <select value={draft.zone} onChange={(e) => update("zone", e.target.value)}>
                  {w.settings.zones.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </Field>
              <Field label="Landmark (training / verified source)">
                <Input
                  value={draft.landmark}
                  onChange={(e) => update("landmark", e.target.value)}
                />
              </Field>
              <Field label="Room types (comma separated)">
                <Input
                  value={draft.rooms.join(", ")}
                  onChange={(e) =>
                    update(
                      "rooms",
                      e.target.value
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean),
                    )
                  }
                />
              </Field>
              <Field label="Source URL">
                <Input
                  value={draft.sourceUrl}
                  onChange={(e) => update("sourceUrl", e.target.value)}
                />
              </Field>
              <Field label="Customer catalogue ID (optional, existing only)">
                <Input
                  value={draft.catalogueId}
                  onChange={(e) => update("catalogueId", e.target.value)}
                />
              </Field>
              <Field label="Local publication state">
                <select value={draft.state} onChange={(e) => update("state", e.target.value)}>
                  {["Draft", "Review", "Published"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="Amenities">
                <Textarea
                  value={draft.amenities}
                  onChange={(e) => update("amenities", e.target.value)}
                />
              </Field>
              <Field label="House rules">
                <Textarea value={draft.rules} onChange={(e) => update("rules", e.target.value)} />
              </Field>
              <Field label="Check-in / out policy">
                <Input value={draft.policy} onChange={(e) => update("policy", e.target.value)} />
              </Field>
              <Field label="Deposit terms">
                <Input
                  value={draft.depositTerms}
                  onChange={(e) => update("depositTerms", e.target.value)}
                />
              </Field>
              <Field label="Written cancellation terms">
                <Textarea
                  value={draft.cancellation}
                  onChange={(e) => update("cancellation", e.target.value)}
                />
              </Field>
              <Field label="Published PG tier (not TOLIV quote)">
                <Input value={draft.pgTier} onChange={(e) => update("pgTier", e.target.value)} />
              </Field>
              <Field label="PG monthly minimum (INR)">
                <Input
                  type="number"
                  min="0"
                  value={draft.pgMin ?? ""}
                  onChange={(e) =>
                    update("pgMin", e.target.value === "" ? null : Number(e.target.value))
                  }
                />
              </Field>
              <Field label="PG monthly maximum (INR)">
                <Input
                  type="number"
                  min="0"
                  value={draft.pgMax ?? ""}
                  onChange={(e) =>
                    update("pgMax", e.target.value === "" ? null : Number(e.target.value))
                  }
                />
              </Field>
            </div>
            <h3>Own property gallery</h3>
            <p className="fine-print">
              Use training-only images you own. No catalogue images are borrowed. Images remain in
              this browser (2 MB maximum each).
            </p>
            <Field label="Add own training photos">
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={async (e) => {
                  for (const file of Array.from(e.target.files ?? [])) {
                    if (
                      file.size > 2_000_000 ||
                      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
                    )
                      continue;
                    const data = await new Promise<string>((resolve) => {
                      const reader = new FileReader();
                      reader.onload = () => resolve(String(reader.result));
                      reader.readAsDataURL(file);
                    });
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            photos: [
                              ...current.photos,
                              {
                                id: id("photo"),
                                data,
                                alt: "",
                                source: "Local owned training upload",
                              },
                            ],
                          }
                        : null,
                    );
                  }
                }}
              />
            </Field>
            <div className="ops-photo-grid">
              {draft.photos.map((photo) => (
                <div key={photo.id}>
                  <img src={photo.data} alt={photo.alt || "Training photo awaiting alt text"} />
                  <Input
                    aria-label="Photo alt text"
                    placeholder="Photo alt text"
                    value={photo.alt}
                    onChange={(e) =>
                      update(
                        "photos",
                        draft.photos.map((x) =>
                          x.id === photo.id ? { ...x, alt: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Input
                    aria-label="Photo provenance"
                    value={photo.source}
                    onChange={(e) =>
                      update(
                        "photos",
                        draft.photos.map((x) =>
                          x.id === photo.id ? { ...x, source: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <ActionIcon
                    title="Remove training photo"
                    onClick={() =>
                      update(
                        "photos",
                        draft.photos.filter((x) => x.id !== photo.id),
                      )
                    }
                  >
                    <Trash2 />
                  </ActionIcon>
                </div>
              ))}
            </div>
            <h3>Field provenance</h3>
            <div className="ops-provenance">
              {(
                [
                  "name",
                  "zone",
                  "locality",
                  "landmark",
                  "rooms",
                  "amenities",
                  "rules",
                  "policy",
                  "pgTier",
                  "pgMin",
                  "pgMax",
                  "depositTerms",
                  "cancellation",
                  "photos",
                ] as const
              ).map((field) => (
                <div key={field}>
                  <strong>{field}</strong>
                  <Input
                    aria-label={`${field} source`}
                    placeholder="Exact source or local synthetic entry"
                    value={draft.provenance[field]?.source ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        provenance: {
                          ...draft.provenance,
                          [field]: {
                            source: e.target.value,
                            checked: draft.provenance[field]?.checked ?? today(),
                            note: draft.provenance[field]?.note ?? "",
                          },
                        },
                      })
                    }
                  />
                  <Input
                    aria-label={`${field} checked date`}
                    type="date"
                    value={draft.provenance[field]?.checked ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        provenance: {
                          ...draft.provenance,
                          [field]: {
                            source: draft.provenance[field]?.source ?? "",
                            checked: e.target.value,
                            note: draft.provenance[field]?.note ?? "",
                          },
                        },
                      })
                    }
                  />
                  <Input
                    aria-label={`${field} source note`}
                    placeholder="Source scope / unknown"
                    value={draft.provenance[field]?.note ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        provenance: {
                          ...draft.provenance,
                          [field]: {
                            source: draft.provenance[field]?.source ?? "",
                            checked: draft.provenance[field]?.checked ?? "",
                            note: e.target.value,
                          },
                        },
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </>
        )}
      </Editor>
      <Confirm
        open={Boolean(archive)}
        title="Archive this local property?"
        description="Existing history is retained. Resolve active reservations first. Undo is available after this action."
        onClose={() => setArchive(null)}
        onConfirm={() => {
          if (archive && dispatch({ type: "archive", collection: "properties", id: archive.id }))
            setArchive(null);
        }}
      />
      <PropertyPreview property={preview} onClose={() => setPreview(null)} />
    </>
  );
}
export function InventoryPage() {
  const { w, dispatch, filters } = useAdmin();
  const [start, setStart] = useState(today());
  const [draft, setDraft] = useState<Unit | null>(null);
  const [range, setRange] = useState<{
    unitId: string;
    from: string;
    to: string;
    state: Cell["state"];
    quantity: number;
    reason: string;
  } | null>(null);
  const dates = dateWindow(start || today(), 14);
  const units = w.units.filter(
    (u) =>
      !u.archived &&
      (!filters.property || u.propertyId === filters.property) &&
      (!filters.zone ||
        w.properties.some((p) => p.id === u.propertyId && p.zone === filters.zone)) &&
      u.name.toLowerCase().includes(filters.query.toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="ROOMS & BEDS"
        title="Inventory"
        description="Confirmed quantity, unknown coverage and local blackouts. Checkout dates are exclusive."
        action={
          <CreateButton
            label="Add room or bed"
            onClick={() =>
              setDraft({
                id: id("unit"),
                propertyId: w.properties.find((p) => !p.archived)?.id ?? "",
                name: "",
                roomType: "Private",
                kind: "Room",
                capacity: 1,
                archived: false,
              })
            }
          />
        }
      />
      <Toolbar />
      <PricingPanel units={units} start={start || today()} />
      <div className="ops-subbar">
        <label>
          Calendar starts
          <Input
            type="date"
            aria-label="Calendar starts"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <div className="ops-legend">
          <span className="known">Confirmed</span>
          <span>Unknown</span>
          <span className="blocked">Blocked</span>
        </div>
      </div>
      {units.length ? (
        <div className="ops-calendar-scroll" tabIndex={0}>
          <table className="ops-calendar">
            <thead>
              <tr>
                <th>Room / bed</th>
                {dates.map((d) => (
                  <th key={d}>{d.slice(5)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.id}>
                  <th>
                    <strong>{u.name}</strong>
                    <small>
                      {w.properties.find((p) => p.id === u.propertyId)?.name} · {u.roomType} ·
                      capacity {u.capacity}
                    </small>
                    <div className="flex gap-1">
                      <ActionIcon
                        title={`Edit ${u.name}`}
                        onClick={() => setDraft(structuredClone(u))}
                      >
                        <Pencil />
                      </ActionIcon>
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() =>
                          setRange({
                            unitId: u.id,
                            from: start,
                            to: addNights(start, 14),
                            state: "Confirmed",
                            quantity: u.capacity,
                            reason: "",
                          })
                        }
                      >
                        Set range
                      </Button>
                    </div>
                  </th>
                  {dates.map((date) => {
                    const c = w.cells.find((c) => c.unitId === u.id && c.date === date);
                    const used = reserved(w, u.id, date);
                    return (
                      <td key={date}>
                        <Button
                          variant="ghost"
                          className={`ops-cell ${c?.state === "Confirmed" ? "known" : c?.state === "Blocked" ? "blocked" : ""}`}
                          title={`${u.name} ${date}: ${c?.state ?? "Unknown"}`}
                          onClick={() =>
                            setRange({
                              unitId: u.id,
                              from: date,
                              to: addNights(date, 1),
                              state: c?.state ?? "Unknown",
                              quantity: c?.quantity ?? u.capacity,
                              reason: c?.reason ?? "",
                            })
                          }
                        >
                          <span>
                            {c?.state === "Confirmed"
                              ? `${c.quantity - used}/${c.quantity}`
                              : c?.state === "Blocked"
                                ? "—"
                                : "?"}
                          </span>
                          {used > 0 && <small>{used} held</small>}
                        </Button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Add a property, then its rooms or beds" />
      )}
      <Editor
        open={Boolean(draft)}
        title="Room / bed configuration"
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft && dispatch({ type: "unit", value: draft })) setDraft(null);
        }}
      >
        {draft && (
          <div className="ops-form-grid">
            <Field label="Room or bed name">
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <Field label="Property">
              <PropertySelect
                value={draft.propertyId}
                onChange={(propertyId) =>
                  setDraft({
                    ...draft,
                    propertyId,
                    roomType: w.properties.find((p) => p.id === propertyId)?.rooms[0] ?? "",
                  })
                }
              />
            </Field>
            <Field label="Room type">
              <select
                value={draft.roomType}
                onChange={(e) => setDraft({ ...draft, roomType: e.target.value })}
              >
                {w.properties
                  .find((p) => p.id === draft.propertyId)
                  ?.rooms.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
              </select>
            </Field>
            <Field label="Inventory kind">
              <select
                value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as Unit["kind"] })}
              >
                <option>Room</option>
                <option>Bed</option>
              </select>
            </Field>
            <Field label="Capacity (quantity)">
              <Input
                type="number"
                min="1"
                max="50"
                value={draft.capacity}
                onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) })}
              />
            </Field>
          </div>
        )}
      </Editor>
      <Editor
        open={Boolean(range)}
        title="Set date availability / blackout"
        onClose={() => setRange(null)}
        onSave={() => {
          if (range && dispatch({ type: "cells", ...range })) setRange(null);
        }}
      >
        {range && (
          <div className="ops-form-grid">
            <Field label="Start date">
              <Input
                type="date"
                value={range.from}
                onChange={(e) => setRange({ ...range, from: e.target.value })}
              />
            </Field>
            <Field label="End date (exclusive)">
              <Input
                type="date"
                value={range.to}
                onChange={(e) => setRange({ ...range, to: e.target.value })}
              />
            </Field>
            <Field label="Availability state">
              <select
                value={range.state}
                onChange={(e) => setRange({ ...range, state: e.target.value as Cell["state"] })}
              >
                <option>Confirmed</option>
                <option>Unknown</option>
                <option>Blocked</option>
              </select>
            </Field>
            <Field label="Per-date quantity">
              <Input
                type="number"
                min="0"
                value={range.quantity}
                onChange={(e) => setRange({ ...range, quantity: Number(e.target.value) })}
              />
            </Field>
            <Field label="Reason / blackout terms">
              <Textarea
                value={range.reason}
                onChange={(e) => setRange({ ...range, reason: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Editor>
    </>
  );
}
