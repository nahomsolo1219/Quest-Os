"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/components/owner/use-action";
import { reviewCheckinFormAction } from "@/app/staff/nutrition/actions";

/** Action items (one per line) and "Done". Items go to the owner and operations as a notification. */
export function ReviewCheckinForm({ id }: { id: string }) {
  const { pending, run } = useAction();
  const [items, setItems] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => reviewCheckinFormAction({ id, actionItems: items })); }}>
      <div className="space-y-1.5">
        <Label htmlFor="rv-items">Action items for the team (one per line, leave empty if nothing)</Label>
        <Textarea id="rv-items" rows={4} value={items} onChange={(e) => setItems(e.target.value)}
          placeholder={"Less rice for her lunches\nDelivery came late on Tuesday: check the rider"} />
      </div>
      <Button type="submit" className="h-12 w-full sm:w-auto" disabled={pending}>Done, mark as reviewed</Button>
    </form>
  );
}
