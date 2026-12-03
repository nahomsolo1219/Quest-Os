"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestResetAction } from "./actions";

export function ForgotForm() {
  const [login, setLogin] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setMsg(null);
      try {
        const r = await requestResetAction({ login });
        setMsg(r.ok ? { ok: true, text: r.message ?? "Check your email." } : { ok: false, text: r.error });
      } catch {
        setMsg({ ok: false, text: "Could not reach the server. Check the connection and try again." });
      } finally { setBusy(false); }
    }}>
      <div className="space-y-1.5">
        <Label htmlFor="login">Username or email</Label>
        <Input id="login" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required className="h-11 bg-card" value={login} onChange={(e) => setLogin(e.target.value)} />
      </div>
      {msg ? <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p> : null}
      <Button type="submit" className="h-12 w-full text-base" disabled={busy}>Email me a reset link</Button>
    </form>
  );
}
