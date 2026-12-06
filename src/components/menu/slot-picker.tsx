"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { assignMealAction } from "@/app/staff/menu/actions";
import { useAction } from "@/components/ops/use-action";
import type { MenuCode, Slot } from "@/domain/types";

/** Swap the meal in one menu slot for a meal from the library. */
export function SlotPicker({ menu, slot, options }: { menu: MenuCode; slot: Slot; options: { id: string; name: string; slot: Slot }[] }) {
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [mealId, setMealId] = useState("");
  if (!open) return <Button variant="ghost" size="sm" className="h-9" onClick={() => setOpen(true)}>Change</Button>;
  return (
    <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => assignMealAction({ menu, slot, mealId }), { onDone: () => setOpen(false) }); }}>
      <select aria-label={`Meal for menu ${menu} ${slot}`} className="h-10 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" value={mealId} onChange={(e) => setMealId(e.target.value)} required>
        <option value="">Choose a meal…</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}{o.slot !== slot ? ` (${o.slot})` : ""}</option>)}
      </select>
      <Button type="submit" size="sm" className="h-10" disabled={pending || !mealId}>Use it</Button>
      <Button type="button" variant="ghost" size="sm" className="h-10" onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}
