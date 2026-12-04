"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { removeLeadAction } from "@/app/staff/clients/actions";
import { useAction } from "./use-action";

/** Owner-only: remove a lead that never got a plan. Two taps, no browser dialog (D707). */
export function RemoveLeadButton({ clientId, name }: { clientId: string; name: string }) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return <Button variant="outline" className="h-11 text-destructive" onClick={() => setConfirming(true)}>Remove lead</Button>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
      <p className="text-sm">Remove {name} for good? This can&apos;t be undone.</p>
      <Button variant="destructive" className="h-11" disabled={pending}
        onClick={() => run(() => removeLeadAction({ clientId }), { refresh: false, onDone: () => router.push("/staff/clients") })}>
        Yes, remove
      </Button>
      <Button variant="ghost" className="h-11" onClick={() => setConfirming(false)}>Keep</Button>
    </div>
  );
}
