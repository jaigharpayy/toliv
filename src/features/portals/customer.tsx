import { LogOut, UserRound } from "lucide-react";
import type { Portal } from "@/features/auth/api";
import { Button } from "@/components/ui/button";
import { LocalProfilePage } from "@/features/explore/local-profile";
import { PortalLoginForm } from "@/features/auth/portal-login";
import { ProfilePanel } from "@/features/auth/profile-panel";
import { RequirePortal, useSessionUser } from "@/features/auth/session";

/** `/login`: customer panel (Customer or Corporate Employee) inside the existing customer shell. */
export function CustomerLoginPage({ initial }: { initial?: Portal | undefined } = {}) {
  return (
    <section className="page-width account-page">
      <span className="eyebrow">
        <UserRound /> YOUR TOLIV ACCOUNT
      </span>
      <h1>Sign in to TOLIV.</h1>
      <p className="muted-copy">
        Customers can sign in or create an account. Corporate employees sign in with the account set
        up from their company invitation.
      </p>
      <div className="framed-tool profile-form">
        <PortalLoginForm panel="customer" initial={initial} />
      </div>
    </section>
  );
}

function CustomerAccount() {
  const { user, setUser, logout } = useSessionUser();
  return (
    <>
      <section className="page-width account-page">
        <span className="eyebrow">
          <UserRound /> YOUR TOLIV ACCOUNT
        </span>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1>Hello{user.name ? `, ${user.name}` : ""}.</h1>
          <Button variant="outline" onClick={() => void logout()}>
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
        <p className="muted-copy">Signed in as {user.email}.</p>
        <div className="mt-6">
          <ProfilePanel user={user} onUpdated={setUser} />
        </div>
      </section>
      <LocalProfilePage mode="preferences" />
    </>
  );
}

/** `/account`: protected customer account. */
export function CustomerAccountPage() {
  return (
    <RequirePortal portal="customer">
      <CustomerAccount />
    </RequirePortal>
  );
}
