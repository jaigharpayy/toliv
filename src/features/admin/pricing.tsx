import { useState } from "react";
import { Pencil, History, Check, Layers, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdmin } from "./state";
import { id, today, dateWindow, type Unit } from "./model";
import { blankPricing, inr, rateAt, type Pricing } from "./finance-model";
import { AmountField } from "./finance-ui";
import { ActionIcon, Confirm, Editor, Empty, Field, Status, Table } from "./ui";
export function PricingPanel({ units, start }: { units: Unit[]; start: string }) {
  const { w, dispatch } = useAdmin();
  const [selected, setSelected] = useState<string[]>([]);
  const [draft, setDraft] = useState<Pricing | null>(null);
  const [bulk, setBulk] = useState(false);
  const [replace, setReplace] = useState(false);
  const [preview, setPreview] = useState<Pricing[] | null>(null);
  const [history, setHistory] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const all = w.finance.pricing.filter(
    (r) => units.some((u) => u.id === r.unitId) && (history || !r.archived),
  );
  const open = (unitId: string, multi = false) => {
    const r = rateAt(w, unitId, start, false);
    setDraft(
      r
        ? {
            ...structuredClone(r),
            id: id("pricing"),
            created: new Date().toISOString(),
            archived: false,
          }
        : blankPricing(unitId),
    );
    setBulk(multi);
    setReplace(false);
  };
  return (
    <section className="finance-pricing">
      <div className="ops-section-head">
        <h2>Inventory pricing · INR</h2>
        <div className="ops-row-actions">
          <Button
            variant="outline"
            disabled={!selected.length}
            onClick={() => open(selected[0] ?? "", true)}
          >
            <Layers />
            Bulk update ({selected.length})
          </Button>
          <ActionIcon title="Toggle pricing history" onClick={() => setHistory(!history)}>
            <History />
          </ActionIcon>
          <ActionIcon title="Toggle rate calendar" onClick={() => setCalendar(!calendar)}>
            <CalendarDays />
          </ActionIcon>
        </div>
      </div>
      {units.length ? (
        <Table
          headers={[
            "Select",
            "Property / room / bed",
            "Quantity",
            "Base / effective rate",
            "Packages (nights)",
            "Deposit / add-ons",
            "Rate source / approval / validity",
            "Action",
          ]}
        >
          {units.map((u) => {
            const effective = rateAt(w, u.id, start, false);
            const base = w.finance.pricing.find(
              (r) =>
                !r.archived &&
                r.unitId === u.id &&
                r.kind === "Base" &&
                r.from <= start &&
                r.to > start,
            );
            return (
              <tr key={u.id}>
                <td>
                  <input
                    aria-label={`Select pricing ${u.name}`}
                    type="checkbox"
                    checked={selected.includes(u.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? [...selected, u.id] : selected.filter((x) => x !== u.id),
                      )
                    }
                  />
                </td>
                <td>
                  <strong>{w.properties.find((p) => p.id === u.propertyId)?.name}</strong>
                  <small>
                    {u.name} · {u.roomType} · {u.kind}
                  </small>
                </td>
                <td>
                  {u.capacity}
                  <small>
                    {w.cells.find((c) => c.unitId === u.id && c.date === start)?.state ?? "Unknown"}
                  </small>
                </td>
                <td>
                  {base?.nightly === null || !base ? "Unknown" : inr(base.nightly)}
                  <small>
                    Effective:{" "}
                    {effective?.nightly === null || !effective ? "Unknown" : inr(effective.nightly)}{" "}
                    · {effective?.kind ?? "No rule"}
                  </small>
                </td>
                <td>
                  {[5, 7, 14, 21, 28].map((n) => (
                    <small key={n}>
                      {n === 28 ? "28 / month" : n}:{" "}
                      {base?.packages[String(n)] === undefined
                        ? "Unknown"
                        : inr(base.packages[String(n)] ?? 0)}
                    </small>
                  ))}
                </td>
                <td>
                  {base ? inr(base.deposit) : "Unknown"}
                  <small>Maintenance {base ? inr(base.maintenance) : "Unknown"}</small>
                  <small>
                    Food {base ? inr(base.food) : "Unknown"} · fees{" "}
                    {base ? inr(base.fees) : "Unknown"}
                  </small>
                </td>
                <td>
                  <Status>
                    {effective?.approved ? "Approved locally" : "Unknown / unapproved"}
                  </Status>
                  <small>{effective?.source || "No source"}</small>
                  <small>Valid {effective?.validUntil ?? "Unknown"}</small>
                </td>
                <td>
                  <Button variant="outline" size="sm" onClick={() => open(u.id)}>
                    <Pencil />
                    Edit pricing
                  </Button>
                </td>
              </tr>
            );
          })}
        </Table>
      ) : (
        <Empty title="Add inventory units before pricing" />
      )}
      {calendar && (
        <>
          <h3 className="ops-section-title">Effective rate calendar</h3>
          <Table headers={["Unit", ...dateWindow(start, 7)]}>
            {units.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                {dateWindow(start, 7).map((date) => {
                  const r = rateAt(w, u.id, date);
                  return (
                    <td key={date}>
                      {!r || r.nightly === null ? "Unknown" : inr(r.nightly)}
                      <small>{r?.kind ?? "Unapproved / missing"}</small>
                    </td>
                  );
                })}
              </tr>
            ))}
          </Table>
        </>
      )}
      {history && (
        <>
          <h3 className="ops-section-title">Immutable pricing history</h3>
          <Table headers={["Unit", "Rule / coverage", "Nightly", "State", "Source"]}>
            {all.map((r) => (
              <tr key={r.id}>
                <td>{w.units.find((u) => u.id === r.unitId)?.name}</td>
                <td>
                  {r.kind}
                  <small>
                    {r.from} → {r.to}
                  </small>
                </td>
                <td>{r.nightly === null ? "Unknown" : inr(r.nightly)}</td>
                <td>{r.archived ? "Replaced" : r.approved ? "Approved" : "Unapproved"}</td>
                <td>{r.source}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
      <Editor
        open={Boolean(draft)}
        title={bulk ? "Bulk inventory pricing" : "Edit inventory pricing"}
        onClose={() => setDraft(null)}
        onSave={() => {
          if (draft)
            setPreview(
              (bulk ? selected : [draft.unitId]).map((unitId) => ({
                ...draft,
                unitId,
                id: id("pricing"),
              })),
            );
        }}
        wide
      >
        {draft && (
          <>
            <div className="ops-form-grid">
              <Field label="Rule kind">
                <select
                  value={draft.kind}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      kind: e.target.value as Pricing["kind"],
                      packages: e.target.value === "Base" ? draft.packages : {},
                    })
                  }
                >
                  {["Base", "Weekday", "Weekend", "Seasonal"].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </Field>
              <AmountField
                label="Default / override nightly INR"
                nullable
                value={draft.nightly}
                onChange={(nightly) => setDraft({ ...draft, nightly })}
              />
              <Field label="Effective from">
                <Input
                  type="date"
                  value={draft.from}
                  onChange={(e) => setDraft({ ...draft, from: e.target.value })}
                />
              </Field>
              <Field label="Effective to (exclusive)">
                <Input
                  type="date"
                  value={draft.to}
                  onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                />
              </Field>
              <Field label="Price validity until">
                <Input
                  type="date"
                  value={draft.validUntil}
                  onChange={(e) => setDraft({ ...draft, validUntil: e.target.value })}
                />
              </Field>
              <Field label="Rate source (synthetic)">
                <Input
                  value={draft.source}
                  onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                />
              </Field>
              {draft.kind === "Base" &&
                [5, 7, 14, 21, 28].map((n) => (
                  <AmountField
                    key={n}
                    label={`${n}-night package INR${n === 28 ? " (1 month)" : ""}`}
                    nullable
                    value={draft.packages[String(n)] ?? null}
                    onChange={(value) => {
                      const packages = { ...draft.packages };
                      if (value === null) delete packages[String(n)];
                      else packages[String(n)] = value;
                      setDraft({ ...draft, packages });
                    }}
                  />
                ))}
              {(["deposit", "maintenance", "food", "fees", "maxDiscount"] as const).map((k) => (
                <AmountField
                  key={k}
                  label={`${k === "maxDiscount" ? "Maximum discount" : k} INR / unit / stay`}
                  value={draft[k]}
                  onChange={(value) => setDraft({ ...draft, [k]: value ?? 0 })}
                />
              ))}
            </div>
            <label className="ops-check">
              <input
                type="checkbox"
                checked={draft.approved}
                onChange={(e) => setDraft({ ...draft, approved: e.target.checked })}
              />
              Explicit local rate approval
            </label>
            <label className="ops-check">
              <input
                type="checkbox"
                checked={replace}
                onChange={(e) => setReplace(e.target.checked)}
              />
              Replace overlapping rules of the same kind (old history retained)
            </label>
            <p className="fine-print">
              Nightly precedence: seasonal → weekend / weekday → base. Explicit package basis
              replaces nightly overrides for the entire covered stay. Checkout is exclusive. Unknown
              prices remain unknown.
            </p>
          </>
        )}
      </Editor>
      <Confirm
        open={Boolean(preview)}
        title="Confirm pricing preview"
        description={
          preview
            ? `${preview.length} unit(s) · ${preview[0]?.kind} · ${preview[0]?.from} → ${preview[0]?.to}. Nightly: ${preview[0]?.nightly === null ? "Unknown" : inr(preview[0]?.nightly ?? 0)}. ${replace ? "Overlapping same-kind rules will be replaced in full; review date coverage." : "Overlapping same-kind rules will be rejected."} Approved quotations never change.`
            : ""
        }
        onClose={() => setPreview(null)}
        onConfirm={() => {
          if (preview && dispatch({ type: "pricing", values: preview, replace })) {
            setPreview(null);
            setDraft(null);
            setSelected([]);
          }
        }}
      />
    </section>
  );
}
