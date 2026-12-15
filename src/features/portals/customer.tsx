import { useState, type FormEvent } from "react";
import {
  LogOut,
  UserRound,
  KeyRound,
  Heart,
  BriefcaseBusiness,
  FileText,
  Settings,
  MapPin,
  Wallet,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Portal, SessionUser } from "@/features/auth/api";
import { updateProfile } from "@/features/auth/api";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/features/explore/zone-select";
import { PortalLoginForm } from "@/features/auth/portal-login";
import { ProfilePanel } from "@/features/auth/profile-panel";
import { PasswordPanel } from "@/features/auth/profile-panel";
import { RequirePortal, useSessionUser } from "@/features/auth/session";
import { localities } from "@/features/explore/inventory";
import { budgetChoices } from "@/features/explore/budget";
import { MyRequests } from "./my-requests";
import { useQuery } from "@tanstack/react-query";
import { fetchCustomerQuotes, transitionCustomerQuote } from "@/features/operations/quotes-api";
import { fetchCustomerBookings } from "@/features/operations/bookings-api";
import { fetchCustomerInvoices } from "@/features/operations/invoices-api";

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export type AccountView =
  "profile" | "password" | "preferences" | "requests" | "quotes" | "bookings" | "invoices";

const ACCOUNT_TABS: { id: AccountView; label: string; icon: typeof UserRound }[] = [
  { id: "profile", label: "My Profile", icon: UserRound },
  { id: "password", label: "Change Password", icon: KeyRound },
  { id: "preferences", label: "Stay Preferences", icon: Settings },
  { id: "requests", label: "My Stay Requests", icon: FileText },
  { id: "quotes", label: "Quotations", icon: FileText },
  { id: "bookings", label: "My Trips", icon: BriefcaseBusiness },
  { id: "invoices", label: "Invoices & payments", icon: FileText },
];

function CustomerOperations({ view }: { view: "quotes" | "bookings" | "invoices" }) {
  const quotes = useQuery({ queryKey: ["customer-quotes"], queryFn: fetchCustomerQuotes });
  const bookings = useQuery({ queryKey: ["customer-bookings"], queryFn: fetchCustomerBookings });
  const invoices = useQuery({ queryKey: ["customer-invoices"], queryFn: fetchCustomerInvoices });
  const transition = async (id: string, status: "ACCEPTED" | "REJECTED") => {
    if (
      !window.confirm(
        `Confirm ${status === "ACCEPTED" ? "accepting" : "rejecting"} this quotation?`,
      )
    )
      return;
    await transitionCustomerQuote(id, status);
    await quotes.refetch();
  };
  return (
    <div className="grid gap-4">
      {view === "quotes" && (
        <section className="framed-tool">
          <h2>Quotations</h2>
          {quotes.isPending ? (
            <p>Loading…</p>
          ) : quotes.data?.quotes.length ? (
            <div className="grid gap-3">
              {quotes.data.quotes.map((q) => (
                <article key={q.id} className="rounded border p-3">
                  <div className="flex justify-between">
                    <strong>{q.number}</strong>
                    <span>{q.status}</span>
                  </div>
                  <p>
                    Property: {q.propertyName ?? "Unavailable"} · Room:{" "}
                    {q.unitName ?? "Unavailable"} ·{" "}
                    {q.accommodation ?? "Accommodation not specified"}
                  </p>
                  <p>
                    {q.checkIn} → {q.checkOut} · {q.pricing.nights} night(s) · {q.quantity} room(s)
                  </p>
                  <p>
                    Rent {inr(q.pricing.rentPaise)} · Discount −{inr(q.pricing.discountPaise)} ·
                    Deposit {inr(q.pricing.depositTotal)} · Total{" "}
                    <strong>{inr(q.pricing.grandTotal)}</strong>
                  </p>
                  <p>Valid until {q.validUntil}</p>
                  {q.terms && <p>Terms: {q.terms}</p>}
                  {q.status === "ISSUED" && (
                    <div className="flex gap-2">
                      <Button onClick={() => void transition(q.id, "ACCEPTED")}>
                        Accept quotation
                      </Button>
                      <Button variant="outline" onClick={() => void transition(q.id, "REJECTED")}>
                        Reject quotation
                      </Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="muted-copy">No quotations yet.</p>
          )}
        </section>
      )}
      {view === "bookings" && (
        <section className="framed-tool">
          <h2>My trips</h2>
          {bookings.isPending ? (
            <p>Loading…</p>
          ) : bookings.data?.bookings.length ? (
            <ul>
              {bookings.data.bookings.map((b) => (
                <li key={b.id} className="flex justify-between border-b py-2">
                  <span>
                    {b.number} · {b.checkIn} → {b.checkOut}
                  </span>
                  <strong>{b.status}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-copy">No confirmed trips yet.</p>
          )}
        </section>
      )}
      {view === "invoices" && (
        <section className="framed-tool">
          <h2>Invoices & payment history</h2>
          {invoices.isPending ? (
            <p>Loading…</p>
          ) : invoices.data?.invoices.length ? (
            invoices.data.invoices.map((i) => (
              <article key={i.id} className="border-b py-3">
                <div className="flex justify-between">
                  <strong>{i.number}</strong>
                  <span>{i.status}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 text-sm">
                  <span>Invoice total</span>
                  <span>₹{(i.pricing.grandTotal / 100).toLocaleString("en-IN")}</span>
                  <span>Gross collected</span>
                  <span>
                    ₹{((i.grossCollectedPaise ?? i.paidPaise) / 100).toLocaleString("en-IN")}
                  </span>
                  <span>Refunded</span>
                  <span>₹{(i.refundedPaise / 100).toLocaleString("en-IN")}</span>
                  <span>Net collected</span>
                  <span>₹{((i.netCollectedPaise ?? 0) / 100).toLocaleString("en-IN")}</span>
                  <span>Total outstanding</span>
                  <span>₹{((i.outstandingPaise ?? 0) / 100).toLocaleString("en-IN")}</span>
                  <span>Accommodation outstanding</span>
                  <span>
                    ₹{((i.accommodationOutstandingPaise ?? 0) / 100).toLocaleString("en-IN")}
                  </span>
                  <span>Unpaid security deposit</span>
                  <span>₹{((i.unpaidDepositPaise ?? 0) / 100).toLocaleString("en-IN")}</span>
                  <span>Remaining deposit liability</span>
                  <span>₹{((i.depositLiabilityPaise ?? 0) / 100).toLocaleString("en-IN")}</span>
                </div>
                <h3 className="mt-2 text-sm font-semibold">Transactions</h3>
                {i.entries?.length ? (
                  <ul className="text-sm">
                    {i.entries.map((entry, index) => (
                      <li key={`${i.id}-${index}`}>
                        {entry.type === "REFUND"
                          ? `${entry.refundType === "SECURITY_DEPOSIT" ? "Security deposit refund" : "Payment reversal"}${entry.reason ? ` — ${entry.reason}` : ""}`
                          : "Payment"}
                        : ₹{(entry.amountPaise / 100).toLocaleString("en-IN")} ·{" "}
                        {new Date(entry.createdAt).toLocaleDateString("en-IN")}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-copy">No transactions recorded.</p>
                )}
                <button type="button" onClick={() => window.print()} className="mt-2 underline">
                  Print invoice
                </button>
              </article>
            ))
          ) : (
            <p className="muted-copy">No invoices yet.</p>
          )}
        </section>
      )}
    </div>
  );
}

/** `/login`: customer panel (Customer or Corporate Employee) in a dedicated auth layout. */
export function CustomerLoginPage({ initial }: { initial?: Portal | undefined } = {}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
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
  const [editing, setEditing] = useState(false);
  const parsedMonthlyBudget = budget.trim() === "" ? null : Number(budget);
  const calculatedDailyBudget =
    parsedMonthlyBudget !== null && Number.isFinite(parsedMonthlyBudget) && parsedMonthlyBudget >= 0
      ? (parsedMonthlyBudget / 30).toFixed(2)
      : "";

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
      setEditing(false);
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
      {!editing ? (
        <div className="framed-tool profile-form grid gap-3">
          <p>
            Preferred area: <strong>{area || "No preference"}</strong>
          </p>
          <p>
            Monthly budget: <strong>{budget || "No preference"}</strong>
          </p>
          <p>
            Calculated daily budget:{" "}
            <strong>
              {(user.dailyBudget ?? calculatedDailyBudget)
                ? `₹${user.dailyBudget ?? calculatedDailyBudget}`
                : "No preference"}
            </strong>
          </p>
          <p>
            Additional daily budget preference:{" "}
            <strong>
              {budgetChoices.find((choice) => choice.id === band)?.label ?? "No preference"}
            </strong>
          </p>
          <Button type="button" variant="outline" onClick={() => setEditing(true)}>
            Edit Preferences
          </Button>
        </div>
      ) : (
        <form className="framed-tool profile-form" onSubmit={(e) => void submit(e)}>
          <OptionSelect
            label="Preferred area"
            icon={MapPin}
            options={["No preference", ...localities]}
            value={area || "No preference"}
            onChange={(v) => setArea(v === "No preference" ? "" : v)}
            searchPlaceholder="Search areas"
            emptyText="No matching area."
          />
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
            Calculated daily budget (₹)
            <Input
              type="text"
              value={calculatedDailyBudget}
              readOnly
              aria-readonly="true"
              placeholder="Enter a valid monthly budget"
            />
          </label>
          <OptionSelect
            label="Additional daily budget preference (Optional)"
            icon={Wallet}
            options={[
              "No preference",
              ...budgetChoices.filter((c) => c.id !== "custom").map((c) => `${c.label} per night`),
            ]}
            value={
              budgetChoices.find((c) => c.id === band)
                ? `${budgetChoices.find((c) => c.id === band)!.label} per night`
                : "No preference"
            }
            onChange={(v) =>
              setBand(
                v === "No preference"
                  ? ""
                  : (budgetChoices.find((c) => `${c.label} per night` === v)?.id ?? ""),
              )
            }
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save Changes"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setArea(user.preferredArea ?? "");
                setBudget(user.monthlyBudget ?? "");
                setBand(user.dailyBudgetBand ?? "");
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
          {feedback && (
            <p className="notice mt-2" role="status">
              {feedback}
            </p>
          )}
        </form>
      )}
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
        {(view === "quotes" || view === "bookings" || view === "invoices") && (
          <CustomerOperations view={view} />
        )}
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
