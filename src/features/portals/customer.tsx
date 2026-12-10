import { useState, type FormEvent } from "react";
import {
  LogOut,
  UserRound,
  KeyRound,
  Heart,
  BriefcaseBusiness,
  FileText,
  Settings,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Portal, SessionUser } from "@/features/auth/api";
import { updateProfile } from "@/features/auth/api";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PortalLoginForm } from "@/features/auth/portal-login";
import { ProfilePanel } from "@/features/auth/profile-panel";
import { PasswordPanel } from "@/features/auth/profile-panel";
import { RequirePortal, useSessionUser } from "@/features/auth/session";
import { localities } from "@/features/explore/inventory";
import { budgetChoices } from "@/features/explore/budget";
import { MyRequests } from "./my-requests";

export type AccountView = "profile" | "password" | "preferences" | "requests";

const ACCOUNT_TABS: { id: AccountView; label: string; icon: typeof UserRound }[] = [
  { id: "profile", label: "My Profile", icon: UserRound },
  { id: "password", label: "Change Password", icon: KeyRound },
  { id: "preferences", label: "Stay Preferences", icon: Settings },
  { id: "requests", label: "My Stay Requests", icon: FileText },
];

/** `/login`: customer panel (Customer or Corporate Employee) in a dedicated auth layout. */
export function CustomerLoginPage({ initial }: { initial?: Portal | undefined } = {}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center" aria-label="TOLIV home">
            <BrandLogo />
          </Link>
          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <span className="mr-1.5">←</span>
              Back to website
            </Link>
          </Button>
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sign in to TOLIV</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Customers can sign in or create an account. Corporate employees sign in with the account
            set up from their company invitation.
          </p>
        </div>
        <PortalLoginForm panel="customer" initial={initial} />
      </div>
    </main>
  );
}

function StayPreferences({
  user,
  onUpdated,
}: {
  user: SessionUser;
  onUpdated: (u: SessionUser) => void;
}) {
  const [area, setArea] = useState(user.preferredArea ?? "");
  const [budget, setBudget] = useState(user.monthlyBudget ?? "");
  const [band, setBand] = useState(user.dailyBudgetBand ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback("");
    try {
      const updated = await updateProfile({
        preferredArea: area || null,
        monthlyBudget: budget || null,
        dailyBudgetBand: band || null,
      });
      onUpdated(updated);
      setFeedback("Preferences saved.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Unable to save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h2 className="text-lg font-semibold mb-1">Stay Preferences</h2>
      <p className="text-sm text-muted-foreground mb-4">
        Saved to your TOLIV account so they follow you across devices.
      </p>
      <form className="framed-tool profile-form" onSubmit={(e) => void submit(e)}>
        <label className="field-label">
          Preferred area
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">No preference</option>
            {localities.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label">
          Monthly budget (₹)
          <Input
            type="number"
            inputMode="numeric"
            min="0"
            max="999999999999"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="Your monthly budget"
          />
        </label>
        <label className="field-label">
          Daily budget preference
          <select value={band} onChange={(e) => setBand(e.target.value)}>
            <option value="">No preference</option>
            {budgetChoices
              .filter((c) => c.id !== "custom")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} per night
                </option>
              ))}
          </select>
        </label>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save preferences"}
        </Button>
        {feedback && (
          <p className="notice mt-2" role="status">
            {feedback}
          </p>
        )}
      </form>
    </div>
  );
}

function CustomerAccount({ view }: { view: AccountView }) {
  const { user, setUser, logout } = useSessionUser();
  const navigate = useNavigate();

  return (
    <section className="page-width account-page compact-account">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <span className="eyebrow">
            <UserRound /> YOUR TOLIV ACCOUNT
          </span>
          <h1>Hello{user.name ? `, ${user.name}` : ""}.</h1>
          <p className="muted-copy">Signed in as {user.email}.</p>
        </div>
      </div>

      <nav className="account-tabs" aria-label="Account sections">
        {ACCOUNT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`account-tab${view === tab.id ? " account-tab-active" : ""}`}
            onClick={() =>
              void navigate({ to: "/account", search: { view: tab.id }, replace: true })
            }
            aria-current={view === tab.id ? "page" : undefined}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="account-view">
        {view === "profile" && (
          <ProfilePanel user={user} onUpdated={setUser} passwordMode="hidden" />
        )}
        {view === "password" && <PasswordPanel user={user} />}
        {view === "preferences" && <StayPreferences user={user} onUpdated={setUser} />}
        {view === "requests" && <MyRequests />}
      </div>
    </section>
  );
}

/** `/account`: protected customer account. */
export function CustomerAccountPage({ view = "profile" }: { view?: AccountView }) {
  return (
    <RequirePortal portal="customer">
      <CustomerAccount view={view} />
    </RequirePortal>
  );
}
