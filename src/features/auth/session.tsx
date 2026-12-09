import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { fetchSession, signOut, type Portal, type SessionUser } from "./api";
import { PORTALS, ROLE_LABELS, ROLE_TO_PORTAL } from "./portals";

type GuardState =
  | { status: "checking" }
  | { status: "authenticated"; user: SessionUser }
  | { status: "unauthenticated" }
  | { status: "forbidden"; user: SessionUser }
  | { status: "unreachable"; message: string };

const SessionContext = createContext<{
  user: SessionUser;
  setUser: (user: SessionUser) => void;
  logout: () => Promise<void>;
} | null>(null);

export function useSessionUser() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSessionUser must be used inside a RequirePortal guard");
  return value;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md space-y-4 rounded-xl border bg-card p-6 text-center shadow">
        {children}
      </div>
    </main>
  );
}

/**
 * Client-side portal gate. The server enforces every permission; this only decides
 * what to render and where to redirect so each role lands in its own portal.
 */
export function RequirePortal({ portal, children }: { portal: Portal; children: ReactNode }) {
  const config = PORTALS[portal];
  const navigate = useNavigate();
  const [state, setState] = useState<GuardState>({ status: "checking" });

  const check = useCallback(async () => {
    setState({ status: "checking" });
    const result = await fetchSession();
    if (result.status === "authenticated") {
      setState(
        result.user.role === config.role
          ? { status: "authenticated", user: result.user }
          : { status: "forbidden", user: result.user },
      );
      return;
    }
    setState(result);
    if (result.status === "unauthenticated") {
      void navigate({ to: config.loginPath, search: { as: portal }, replace: true });
    }
  }, [config.role, config.loginPath, navigate, portal]);

  useEffect(() => {
    void check();
  }, [check]);

  const logout = useCallback(async () => {
    await signOut();
    setState({ status: "unauthenticated" });
    await navigate({ to: config.loginPath, search: { as: portal }, replace: true });
  }, [config.loginPath, navigate, portal]);

  if (state.status === "checking" || state.status === "unauthenticated") {
    return (
      <Centered>
        <p role="status" className="text-sm text-muted-foreground">
          {state.status === "checking" ? "Checking your session…" : "Redirecting to sign in…"}
        </p>
      </Centered>
    );
  }
  if (state.status === "unreachable") {
    return (
      <Centered>
        <h1 className="text-lg font-semibold">Sign-in service unavailable</h1>
        <p className="text-sm text-muted-foreground" role="alert">
          {state.message}
        </p>
        <Button onClick={() => void check()}>Retry</Button>
      </Centered>
    );
  }
  if (state.status === "forbidden") {
    const own = PORTALS[ROLE_TO_PORTAL[state.user.role]];
    return (
      <Centered>
        <h1 className="text-lg font-semibold">
          This area is for {config.label.toLowerCase()} accounts
        </h1>
        <p className="text-sm text-muted-foreground" role="alert">
          You are signed in as {state.user.email} ({ROLE_LABELS[state.user.role]}).
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link to={own.homePath}>Go to your portal</Link>
          </Button>
          <Button variant="outline" onClick={() => void logout()}>
            Sign out
          </Button>
        </div>
      </Centered>
    );
  }

  return (
    <SessionContext.Provider
      value={{
        user: state.user,
        setUser: (user) => setState({ status: "authenticated", user }),
        logout,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
