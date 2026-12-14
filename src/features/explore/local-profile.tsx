import { budgetChoices } from "./budget";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, MapPin, UserRound, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "./zone-select";
import { localities } from "./inventory";

export interface LocalProfile {
  name: string;
  phone: string;
  preferredArea: string;
  budget: string;
  dailyBand?: string;
}
export const emptyProfile: LocalProfile = { name: "", phone: "", preferredArea: "", budget: "" };
const storageKey = "toliv-profile-v1";
const Context = createContext<{
  profile: LocalProfile;
  ready: boolean;
  storageError: boolean;
  save: (profile: LocalProfile) => void;
  clear: () => void;
} | null>(null);

export function LocalProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<LocalProfile>(emptyProfile);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalProfile>;
        setProfile({
          name: typeof parsed.name === "string" ? parsed.name : "",
          phone: typeof parsed.phone === "string" ? parsed.phone : "",
          preferredArea: typeof parsed.preferredArea === "string" ? parsed.preferredArea : "",
          budget: typeof parsed.budget === "string" ? parsed.budget : "",
          ...(typeof parsed.dailyBand === "string" &&
          budgetChoices.some((c) => c.id === parsed.dailyBand && c.id !== "custom")
            ? { dailyBand: parsed.dailyBand }
            : {}),
        });
      }
    } catch {
      setStorageError(true);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(storageKey, JSON.stringify(profile));
      } catch {
        setStorageError(true);
      }
  }, [profile, ready]);
  const save = (next: LocalProfile) =>
    setProfile({
      name: next.name.trim().slice(0, 100),
      phone: next.phone.trim().slice(0, 30),
      preferredArea: next.preferredArea,
      budget: next.budget.trim().slice(0, 12),
      ...(budgetChoices.some((c) => c.id === next.dailyBand && c.id !== "custom")
        ? { dailyBand: next.dailyBand }
        : {}),
    });
  return (
    <Context.Provider
      value={{ profile, ready, storageError, save, clear: () => setProfile(emptyProfile) }}
    >
      {children}
    </Context.Provider>
  );
}

export function useLocalProfile() {
  const value = useContext(Context);
  if (!value) throw new Error("LocalProfileProvider is required");
  return value;
}

/** `preferences` renders the device-only form inside the signed-in customer account page. */
export function LocalProfilePage({ mode }: { mode: "login" | "account" | "preferences" }) {
  const { profile, ready, storageError, save, clear } = useLocalProfile();
  const [draft, setDraft] = useState<LocalProfile>(profile);
  const [saved, setSaved] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    if (ready) setDraft(profile);
  }, [ready, profile]);
  const update = (field: keyof LocalProfile, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setSaved(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save(draft);
    setSaved(true);
    if (mode === "login") void navigate({ to: "/account", search: { view: "profile" } });
  };
  const clearProfile = () => {
    clear();
    setDraft(emptyProfile);
    setSaved(false);
  };
  return (
    <section className="page-width account-page">
      <span className="eyebrow">
        <UserRound /> YOUR LOCAL PROFILE
      </span>
      {mode === "preferences" ? (
        <h2>Stay preferences on this device</h2>
      ) : (
        <h1>
          {mode === "login" ? "Keep your preferences close." : "Your account on this device."}
        </h1>
      )}
      {mode === "preferences" ? (
        <p className="muted-copy">
          These preferences stay in this browser only. They are not sent to your TOLIV account; only
          a message you deliberately send in WhatsApp leaves this device.
        </p>
      ) : (
        <p className="muted-copy">
          Saved on this device only. No password, OTP, online account or payment. Your details are
          not transmitted by this app; only a message you deliberately send in WhatsApp leaves this
          device.
        </p>
      )}
      {storageError && (
        <p className="notice" role="status">
          This browser cannot save your profile. Your edits will last only while this page stays
          open.
        </p>
      )}
      {!ready ? (
        <p role="status">Loading your local profile…</p>
      ) : (
        <form className="framed-tool profile-form" onSubmit={submit}>
          <label className="field-label">
            Name
            <Input
              name="name"
              autoComplete="name"
              maxLength={100}
              value={draft.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="Your name"
            />
          </label>
          <label className="field-label">
            Phone
            <Input
              name="phone"
              type="tel"
              autoComplete="tel"
              maxLength={30}
              value={draft.phone}
              onChange={(event) => update("phone", event.target.value)}
              placeholder="Your phone number"
            />
          </label>
          <OptionSelect
            label="Preferred area"
            icon={MapPin}
            options={["No preference", ...localities]}
            value={draft.preferredArea || "No preference"}
            onChange={(v) => update("preferredArea", v === "No preference" ? "" : v)}
            searchPlaceholder="Search areas"
            emptyText="No matching area."
          />
          <label className="field-label">
            Monthly budget (₹)
            <Input
              name="budget"
              type="number"
              inputMode="numeric"
              min="0"
              max="999999999999"
              value={draft.budget}
              onChange={(event) => update("budget", event.target.value)}
              placeholder="Your monthly budget"
            />
          </label>
          <OptionSelect
            label="Daily budget preference"
            icon={Wallet}
            options={[
              "No preference",
              ...budgetChoices.filter((c) => c.id !== "custom").map((c) => `${c.label} per night`),
            ]}
            value={
              budgetChoices.find((c) => c.id === (draft.dailyBand ?? ""))
                ? `${budgetChoices.find((c) => c.id === draft.dailyBand)!.label} per night`
                : "No preference"
            }
            onChange={(v) =>
              update(
                "dailyBand",
                v === "No preference"
                  ? ""
                  : (budgetChoices.find((c) => `${c.label} per night` === v)?.id ?? ""),
              )
            }
          />
          <div className="hero-actions">
            <Button type="submit">
              {mode === "login" ? "Save and open account" : "Save changes"} <ArrowRight />
            </Button>
            <Button type="button" variant="outline" onClick={clearProfile}>
              Clear profile
            </Button>
          </div>
          {saved && mode !== "login" && (
            <p className="notice mt-4" role="status">
              Profile saved on this device.
            </p>
          )}
        </form>
      )}
      {mode === "account" && (
        <p className="fine-print mt-5">
          Need to start again?{" "}
          <Link className="text-primary underline" to="/login">
            Open local profile setup
          </Link>
          .
        </p>
      )}
    </section>
  );
}
