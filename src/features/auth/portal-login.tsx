import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { PasswordInput } from "@/components/password-input";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Lock } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  fetchSession,
  newPasswordError,
  registerCustomer,
  signIn,
  type Portal,
  type SessionUser,
} from "./api";
import {
  LOGIN_AS_LABELS,
  LOGIN_PANELS,
  PORTALS,
  ROLE_LABELS,
  ROLE_TO_PORTAL,
  type LoginPanel,
} from "./portals";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {children}
    </div>
  );
}

/**
 * Shared sign-in form for one login panel. The user must choose a role in "Login as";
 * the server rejects valid credentials whose account role differs from that choice.
 * Registration is offered only for the Customer role.
 */
export function PortalLoginForm({
  panel,
  initial,
}: {
  panel: LoginPanel;
  initial?: Portal | undefined;
}) {
  const options: readonly Portal[] = LOGIN_PANELS[panel];
  const navigate = useNavigate();
  const [portal, setPortal] = useState<Portal | "">(
    initial && options.includes(initial) ? initial : "",
  );
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(true);
  const [otherSession, setOtherSession] = useState<SessionUser | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const canRegister = portal === "customer";
  const registering = mode === "register" && canRegister;

  useEffect(() => {
    let active = true;
    void fetchSession().then((result) => {
      if (!active) return;
      if (result.status === "authenticated") {
        const own = ROLE_TO_PORTAL[result.user.role];
        if (options.includes(own)) {
          void navigate({ to: PORTALS[own].homePath, replace: true });
          return;
        }
        setOtherSession(result.user);
      }
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [navigate, options]);

  const choosePortal = (next: Portal | "") => {
    setPortal(next);
    setError("");
    if (next !== "customer") setMode("login");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!portal) {
      setError("Select who you are logging in as.");
      return;
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (registering) {
      if (name.trim().length < 2) {
        setError("Enter your name (at least 2 characters).");
        return;
      }
      const passwordProblem = newPasswordError(password);
      if (passwordProblem) {
        setError(passwordProblem);
        return;
      }
    } else if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const user = registering
        ? await registerCustomer({
            name: name.trim(),
            email: trimmedEmail,
            phone: phone.trim() || null,
            password,
          })
        : await signIn(portal, trimmedEmail, password);
      await navigate({ to: PORTALS[ROLE_TO_PORTAL[user.role]].homePath, replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Checking active session…
      </p>
    );
  }

  const otherPortal = otherSession ? PORTALS[ROLE_TO_PORTAL[otherSession.role]] : null;
  const idPrefix = `${panel}-${registering ? "register" : "login"}`;

  return (
    <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)} noValidate>
      {otherSession && otherPortal && (
        <p
          className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground"
          role="status"
        >
          You are signed in as {otherSession.email} ({ROLE_LABELS[otherSession.role]}).{" "}
          <Link className="text-primary underline" to={otherPortal.homePath}>
            Go to your portal
          </Link>{" "}
          or sign in with another account below.
        </p>
      )}
      {error && <FormAlert>{error}</FormAlert>}

      <div className="space-y-2">
        <Label htmlFor={`${panel}-login-as`}>Login as</Label>
        <Select
          name="loginAs"
          required
          value={portal}
          onValueChange={(value) => choosePortal(value as Portal)}
          disabled={submitting}
        >
          <SelectTrigger
            id={`${panel}-login-as`}
            aria-required="true"
            className="h-10 bg-background text-base md:text-sm"
          >
            <SelectValue placeholder="Select your role" />
          </SelectTrigger>
          <SelectContent className="bg-white text-slate-900">
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {LOGIN_AS_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {registering && (
        <>
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-name`}>Name</Label>
            <Input
              id={`${idPrefix}-name`}
              name="name"
              autoComplete="name"
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-phone`}>Phone (optional)</Label>
            <Input
              id={`${idPrefix}-phone`}
              name="phone"
              type="tel"
              autoComplete="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={submitting}
            />
          </div>
        </>
      )}

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-email`}>Email</Label>
        <Input
          id={`${idPrefix}-email`}
          name="email"
          type="email"
          autoComplete={registering ? "email" : "username"}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={submitting}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-password`}>Password</Label>
        <PasswordInput
          id={`${idPrefix}-password`}
          name="password"
          autoComplete={registering ? "new-password" : "current-password"}
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          required
        />
        {registering && (
          <p className="text-xs text-muted-foreground">
            At least 10 characters, with a letter and a number.
          </p>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting
          ? registering
            ? "Creating account…"
            : "Signing in…"
          : registering
            ? "Create account"
            : "Sign in"}
      </Button>

      {canRegister && (
        <p className="text-center text-sm text-muted-foreground">
          {registering ? "Already have an account?" : "New to TOLIV?"}{" "}
          <button
            type="button"
            className="font-medium text-primary underline"
            onClick={() => {
              setMode(registering ? "login" : "register");
              setError("");
            }}
          >
            {registering ? "Sign in" : "Create an account"}
          </button>
        </p>
      )}
      {portal === "corporate" && (
        <p className="text-center text-sm text-muted-foreground">
          Corporate accounts are created by invitation. Use the link from your invitation to set up
          your account.
        </p>
      )}
    </form>
  );
}

/** Operations login panel (`/admin/login`) for Admin, Company Staff and Property Owner. */
export function OperationsLoginPage({ initial }: { initial?: Portal | undefined }) {
  return (
    <main className="ops-theme flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center" aria-label="TOLIV home">
            <BrandLogo />
          </Link>
          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Customer site
            </Link>
          </Button>
        </div>

        <Card>
          <CardHeader className="space-y-2">
            <div className="inline-flex w-fit items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              <Lock className="h-3.5 w-3.5" />
              Operations access
            </div>
            <CardTitle className="text-2xl">
              <h1>Sign in to TOLIV Operations</h1>
            </CardTitle>
            <CardDescription>
              For TOLIV administrators, company staff and property owners. Accounts are created by
              an administrator.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PortalLoginForm panel="operations" initial={initial} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
