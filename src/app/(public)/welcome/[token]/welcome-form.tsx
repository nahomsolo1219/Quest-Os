"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { acceptInviteAction } from "./actions";

export function WelcomeForm({ token, phone }: { token: string; phone: string }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <div className="space-y-3">
        <p role="status" className="font-semibold text-success">You are all set.</p>
        <p className="text-sm">Sign in with your phone number <span className="font-semibold tabular-nums">{phone}</span> and the password you just chose.</p>
        <Button asChild className="h-12 w-full"><Link href="/login">Sign in</Link></Button>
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
        const r = await acceptInviteAction({ token, password: pw });
        if (r.ok) setDone(true); else setError(r.error);
      } catch {
        setError("Could not reach the server. Check the connection and try again.");
      } finally { setBusy(false); }
    }}>
      <p className="text-sm">You will sign in with your phone number <span className="font-semibold tabular-nums">{phone}</span>.</p>
      <div className="space-y-1.5">
        <Label htmlFor="w-pw">Choose a password</Label>
        <Input id="w-pw" type="password" autoComplete="new-password" minLength={8} required className="h-11 bg-card" value={pw} onChange={(e) => setPw(e.target.value)} />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="w-pw-2">Type it again</Label>
        <Input id="w-pw-2" type="password" autoComplete="new-password" minLength={8} required className="h-11 bg-card" value={again} onChange={(e) => setAgain(e.target.value)} />
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <Button type="submit" className="h-12 w-full" disabled={busy}>Open my account</Button>
    </form>
  );
}
