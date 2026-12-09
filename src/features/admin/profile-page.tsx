import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { fetchSession, type SessionUser } from "@/features/auth/api";
import { ProfilePanel } from "@/features/auth/profile-panel";
import { PageHeading } from "./ui";

export function AdminProfilePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    void fetchSession().then((result) => {
      if (result.status === "authenticated") setUser(result.user);
      else
        setError(
          result.status === "unreachable"
            ? result.message
            : "Your session has ended. Sign in again.",
        );
    });
  };
  useEffect(load, []);

  return (
    <>
      <PageHeading
        eyebrow="YOUR ACCOUNT"
        title="Profile"
        description="Update your administrator details and password."
      />
      {error ? (
        <div className="ops-feedback error" role="alert">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={load}>
            Retry
          </Button>
        </div>
      ) : user ? (
        <ProfilePanel user={user} onUpdated={setUser} />
      ) : (
        <p role="status">Loading your profile…</p>
      )}
    </>
  );
}
