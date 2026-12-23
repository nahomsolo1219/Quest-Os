"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatEthiopianPhone } from "@/domain/phone";
import { toast } from "sonner";
import { changePhoneAction, createAccountAction, createInviteAction, resetPasswordAction } from "@/app/staff/clients/actions";
import { S } from "@/app/staff/clients/strings";
import { useAction } from "./use-action";

export function AccountBox({ clientId, phone, hasAccount }: { clientId: string; phone: string; hasAccount: boolean }) {
  const { run, pending } = useAction();
  const [password, setPassword] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const reset = () => setPassword("");
      if (hasAccount) run(() => resetPasswordAction({ clientId, password }), { onDone: reset });
      else run(() => createAccountAction({ clientId, password }), { onDone: reset });
    }}>
      <p className="text-sm text-muted-foreground">{hasAccount ? S.accountHas(formatEthiopianPhone(phone)) : S.accountNone}</p>
      <div className="space-y-1.5">
        <Label htmlFor="acct-password">{S.password}</Label>
        <Input id="acct-password" type="text" autoComplete="new-password" minLength={8} required className="h-11" value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className="text-xs text-muted-foreground">{S.passwordHint}</p>
      </div>
      <Button type="submit" variant={hasAccount ? "outline" : "default"} className="h-11 w-full" disabled={pending}>
        {hasAccount ? S.resetPassword : S.createAccount}
      </Button>
    </form>
  );
}

export function PhoneBox({ clientId, phone }: { clientId: string; phone: string }) {
  const { run, pending } = useAction();
  const [value, setValue] = useState(formatEthiopianPhone(phone));
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => changePhoneAction({ clientId, phone: value })); }}>
      <div className="space-y-1.5">
        <Label htmlFor="client-phone">{S.phoneTitle}</Label>
        <Input id="client-phone" type="tel" inputMode="tel" autoComplete="off" required className="h-11" value={value} onChange={(e) => setValue(e.target.value)} />
        <p className="text-xs text-muted-foreground">{S.phoneHelp}</p>
      </div>
      <Button type="submit" variant="outline" className="h-11 w-full" disabled={pending}>{S.phoneSave}</Button>
    </form>
  );
}

/** Self-serve sign-up (D740): make a one-time link, copy it or open WhatsApp with the message ready. */
export function InviteBox({ clientId, firstName, phone }: { clientId: string; firstName: string; phone: string }) {
  const { run, pending } = useAction();
  const [url, setUrl] = useState<string | null>(null);
  const message = url ? S.inviteMessage(firstName, url) : "";
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{S.inviteHelp}</p>
      {url ? (
        <div className="space-y-2">
          <Input readOnly aria-label={S.inviteTitle} className="h-11 text-sm" value={url} onFocus={(e) => e.currentTarget.select()} />
          <div className="grid gap-2">
            <Button type="button" variant="outline" className="h-11" onClick={() => { void navigator.clipboard.writeText(url).then(() => toast.success(S.inviteCopied)); }}>{S.inviteCopy}</Button>
            <Button asChild className="h-11"><a href={`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">{S.inviteWhatsApp}</a></Button>
          </div>
        </div>
      ) : (
        <Button type="button" className="h-11 w-full" disabled={pending}
          onClick={() => run(() => createInviteAction({ clientId }), { refresh: false, onDone: (d) => setUrl(d.url) })}>
          {S.inviteMake}
        </Button>
      )}
    </div>
  );
}
