"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAction } from "@/components/owner/use-action";
import { addSwapForClientAction } from "@/app/staff/nutrition/actions";

/** Staff add a swap-table swap for a client, e.g. for an allergy taken on a call (D727). */
export function AddSwap({ clientId, rules }: { clientId: string; rules: { id: string; label: string }[] }) {
  const [ruleId, setRuleId] = useState("");
  const [note, setNote] = useState("");
  const { pending, run } = useAction();
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="add-swap-rule">Swap</Label>
        <select id="add-swap-rule" className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={ruleId} onChange={(e) => setRuleId(e.target.value)}>
          <option value="">Choose a swap</option>
          {rules.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="add-swap-note">Reason (optional)</Label>
        <Input id="add-swap-note" className="h-11" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: peanut allergy" />
      </div>
      <Button className="h-11 w-full sm:w-auto" disabled={pending || !ruleId}
        onClick={() => run(() => addSwapForClientAction({ clientId, swapRuleId: ruleId, note }), () => { setRuleId(""); setNote(""); })}>
        {pending ? "Adding…" : "Add swap"}
      </Button>
    </div>
  );
}
