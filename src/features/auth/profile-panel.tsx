import { useState, type FormEvent } from "react";
import { UserRound } from "lucide-react";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePassword, newPasswordError, updateProfile, type SessionUser } from "./api";
import { ROLE_LABELS } from "./portals";

function Feedback({ error, success }: { error: string; success: string }) {
  if (error) {
    return (
      <p
        role="alert"
        className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
      >
        {error}
      </p>
    );
  }
  if (success) {
    return (
      <p
        role="status"
        className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm"
      >
        {success}
      </p>
    );
  }
  return null;
}

/** Account details and password change for any signed-in role. */
export function ProfilePanel({
  user,
  onUpdated,
  passwordMode = "change",
}: {
  user: SessionUser;
  onUpdated: (user: SessionUser) => void;
  /** "change": show password change form. "managed": show admin-managed notice. "hidden": no password card. */
  passwordMode?: "change" | "managed" | "hidden";
}) {
  const [name, setName] = useState(user.name ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileError("");
    setProfileSuccess("");
    if (name.trim().length < 2) {
      setProfileError("Enter your name (at least 2 characters).");
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await updateProfile({ name: name.trim(), phone: phone.trim() || null });
      onUpdated(updated);
      setProfileSuccess("Profile saved.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Unable to save your profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="portal-profile-layout">
      <Card className="portal-profile-card">
        <CardHeader>
          <CardTitle className="text-lg">
            <h2 className="portal-profile-title"><UserRound aria-hidden="true" /> Profile</h2>
          </CardTitle>
          <CardDescription>
            {user.email} · {ROLE_LABELS[user.role]}
            {user.companyName ? ` · ${user.companyName}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="portal-profile-form" onSubmit={(e) => void saveProfile(e)} noValidate>
            <Feedback error={profileError} success={profileSuccess} />
            <div className="portal-profile-fields">
              <div className="space-y-2">
                <Label htmlFor="profile-name">Name</Label>
                <Input id="profile-name" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} disabled={savingProfile} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-phone">Phone (optional)</Label>
                <Input id="profile-phone" type="tel" autoComplete="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={savingProfile} />
              </div>
            </div>
            <Button className="portal-profile-submit" type="submit" disabled={savingProfile}>
              {savingProfile ? "Saving…" : "Save profile"}
            </Button>
            <div className="grid gap-3 rounded-md bg-muted/40 p-3 text-sm sm:grid-cols-2">
              <div>
                <span className="block text-muted-foreground">Account status</span>
                <strong>{user.isActive ? "Active" : "Inactive"}</strong>
              </div>
              <div>
                <span className="block text-muted-foreground">Created</span>
                <strong>{new Date(user.createdAt).toLocaleDateString()}</strong>
              </div>
              <div>
                <span className="block text-muted-foreground">Last sign-in</span>
                <strong>
                  {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Never"}
                </strong>
              </div>
              <div>
                <span className="block text-muted-foreground">Email and role</span>
                <strong>Read-only</strong>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {passwordMode === "change" ? (
        <div className="portal-password-section"><PasswordChangeCard /></div>
      ) : passwordMode === "managed" ? (
        <Card className="portal-password-notice">
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>Password</h2>
            </CardTitle>
            <CardDescription>
              Your password is managed by a TOLIV administrator. Contact them if you need it reset.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}
    </div>
  );
}

function PasswordChangeCard() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    const problem = newPasswordError(newPassword);
    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (problem) {
      setPasswordError(problem);
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setPasswordSuccess("Password changed. Other devices have been signed out.");
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Unable to change your password.");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <h2>Change Password</h2>
        </CardTitle>
        <CardDescription>Changing your password signs out your other devices.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={(e) => void savePassword(e)} noValidate>
          <Feedback error={passwordError} success={passwordSuccess} />
          <div className="space-y-2">
            <Label htmlFor="profile-current-password">Current password</Label>
            <PasswordInput
              id="profile-current-password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={savingPassword}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-new-password">New password</Label>
            <PasswordInput
              id="profile-new-password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={savingPassword}
            />
            <p className="text-xs text-muted-foreground">
              At least 10 characters, with a letter and a number.
            </p>
          </div>
          <Button type="submit" variant="outline" disabled={savingPassword}>
            {savingPassword ? "Changing…" : "Change password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Standalone password change panel for use in tabbed account views. */
export function PasswordPanel({ user: _user }: { user: SessionUser }) {
  return <PasswordChangeCard />;
}
