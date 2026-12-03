"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function ResetForm({ token }: { token: string }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <div className="space-y-3 text-sm">
        <p role="status" className="text-success">Password changed. Sign in with your new password.</p>
        <Link className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" href="/login">Go to sign in</Link>
      </div>
    );
  }
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setError(null);
      if (pw.length < 8) return setError("Use at least 8 characters.");
      if (pw !== again) return setError("The two passwords don't match.");
      setBusy(true);
      try {
        const { error: err } = await authClient.resetPassword({ newPassword: pw, token });
        if (err) setError("This reset link has expired or was already used. Ask for a new one."); else setDone(true);
      } catch {
        setError("Could not reach the server. Check the connection and try again.");
      } finally { setBusy(false); }
    }}>
      <div className="space-y-1.5">
        <Label htmlFor="new-pw">New password</Label>
        <Input id="new-pw" type="password" autoComplete="new-password" minLength={8} required className="h-11 bg-card" value={pw} onChange={(e) => setPw(e.target.value)} />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-pw-2">Type it again</Label>
        <Input id="new-pw-2" type="password" autoComplete="new-password" minLength={8} required className="h-11 bg-card" value={again} onChange={(e) => setAgain(e.target.value)} />
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <Button type="submit" className="h-12 w-full text-base" disabled={busy}>Save new password</Button>
    </form>
  );
}
