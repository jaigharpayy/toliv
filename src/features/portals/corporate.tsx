import { useEffect, useState, type FormEvent } from "react";
import { PasswordInput } from "@/components/password-input";
import { Link, useNavigate } from "@tanstack/react-router";
import { BriefcaseBusiness, LayoutDashboard, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { searchDefaults } from "@/features/explore/inventory";
import {
  acceptInvitation,
  fetchInvitation,
  newPasswordError,
  type InvitationPreview,
} from "@/features/auth/api";
import { PortalHeading, PortalLayout, type PortalNavItem } from "@/features/auth/portal-layout";
import { ProfilePanel } from "@/features/auth/profile-panel";
import { useSessionUser } from "@/features/auth/session";

const corporateNav: PortalNavItem[] = [
  { to: "/corporate/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/corporate/profile", label: "Profile", icon: UserRound },
];

export function CorporateLayout() {
  return <PortalLayout portal="corporate" nav={corporateNav} />;
}

export function CorporateDashboardPage() {
  const { user } = useSessionUser();
  return (
    <>
      <PortalHeading
        title={`Welcome${user.name ? `, ${user.name}` : ""}`}
        description="Your corporate account with TOLIV."
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BriefcaseBusiness className="h-5 w-5 text-primary" />
              <h2>Company</h2>
            </CardTitle>
            <CardDescription>Verified from your invitation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              <span className="text-muted-foreground">Company:</span>{" "}
              {user.companyName ?? "Not recorded"}
            </p>
            <p>
              <span className="text-muted-foreground">Email domain:</span>{" "}
              {user.companyDomain ?? "Not recorded"}
            </p>
            <p>
              <span className="text-muted-foreground">Signed in as:</span> {user.email}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>Find a stay</h2>
            </CardTitle>
            <CardDescription>Browse TOLIV stays for your relocation or project.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/relocate">Plan a relocation</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/explore/search" search={searchDefaults}>
                Search stays
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export function CorporateProfilePage() {
  const { user, setUser } = useSessionUser();
  return (
    <>
      <PortalHeading title="Your profile" description="Update your contact details and password." />
      <ProfilePanel user={user} onUpdated={setUser} />
    </>
  );
}

/** Invitation onboarding: the token proves the invite; the company comes from the server. */
export function CorporateInvitePage({ token }: { token: string }) {
  const navigate = useNavigate();
  const [invite, setInvite] = useState<InvitationPreview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchInvitation(token)
      .then((preview) => {
        if (!active) return;
        setInvite(preview);
        setName(preview.name ?? "");
      })
      .catch((err: unknown) => {
        if (active)
          setLoadError(err instanceof Error ? err.message : "This invitation link is invalid.");
      });
    return () => {
      active = false;
    };
  }, [token]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (name.trim().length < 2) {
      setError("Enter your name (at least 2 characters).");
      return;
    }
    const problem = newPasswordError(password);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    try {
      await acceptInvitation({ token, name: name.trim(), phone: phone.trim() || null, password });
      await navigate({ to: "/corporate/dashboard", replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to accept the invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="ops-theme flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2">
          <CardTitle className="text-2xl">
            <h1>Set up your corporate account</h1>
          </CardTitle>
          <CardDescription>
            {invite
              ? `You were invited as ${invite.email}${invite.companyName ? ` for ${invite.companyName}` : ""}.`
              : "Checking your invitation…"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadError ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-destructive">
                {loadError}
              </p>
              <Button asChild variant="outline">
                <Link to="/login" search={{ as: "corporate" }}>
                  Go to corporate sign in
                </Link>
              </Button>
            </div>
          ) : !invite ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading…
            </p>
          ) : (
            <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate>
              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" value={invite.email} readOnly disabled />
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-name">Name</Label>
                <Input
                  id="invite-name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-phone">Phone (optional)</Label>
                <Input
                  id="invite-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-password">Create password</Label>
                <PasswordInput
                  id="invite-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                />
                <p className="text-xs text-muted-foreground">
                  At least 10 characters, with a letter and a number.
                </p>
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Setting up…" : "Accept invitation"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
