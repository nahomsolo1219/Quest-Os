"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LEAD_ACTION_LABEL, type LeadAction, type LeadStage } from "@/domain/leads";
import { logLeadActivityAction } from "@/app/staff/clients/actions";
import { S } from "@/app/staff/clients/strings";
import { LeadStageBadge } from "./badges";
import { useAction } from "./use-action";

export type LeadLogEntry = { id: string; action: LeadAction; note: string | null; byName: string; when: string };

const BUTTONS: LeadAction[] = ["called_no_answer", "called_spoke", "message_sent", "quote_sent", "not_interested"];

export function LeadHistory({ entries }: { entries: LeadLogEntry[] }) {
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{S.leadEmpty}</p>;
  return (
    <ul className="divide-y">
      {entries.map((e) => (
        <li key={e.id} className="py-2 text-sm">
          <p className="font-medium">{LEAD_ACTION_LABEL[e.action]}</p>
          {e.note ? <p className="whitespace-pre-wrap">{e.note}</p> : null}
          <p className="text-xs text-muted-foreground">{e.when} · {e.byName}</p>
        </li>
      ))}
    </ul>
  );
}

/** One-tap follow-up log for a lead: what happened, an optional note, and the history. */
export function LeadFollowUp({ clientId, stage, entries }: { clientId: string; stage: LeadStage; entries: LeadLogEntry[] }) {
  const [note, setNote] = useState("");
  const { run, pending } = useAction();
  const log = (action: LeadAction) => run(() => logLeadActivityAction({ clientId, action, note }), { onDone: () => setNote("") });
  return (
    <Card className="mb-4" data-testid="lead-follow-up">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{S.leadTitle}</CardTitle>
        <LeadStageBadge stage={stage} />
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{S.leadHint}</p>
        <div className="space-y-1">
          <Label htmlFor="lead-note">{S.leadNoteLabel}</Label>
          <Input id="lead-note" className="h-11" maxLength={500} placeholder={S.leadNoteHint} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {BUTTONS.map((a) => (
            <Button key={a} type="button" variant={a === "not_interested" ? "ghost" : "outline"} className="h-11 whitespace-normal" disabled={pending} onClick={() => log(a)}>
              {LEAD_ACTION_LABEL[a]}
            </Button>
          ))}
          <Button type="button" variant="ghost" className="h-11 whitespace-normal" disabled={pending || note.trim().length === 0} onClick={() => log("note")}>{S.leadSaveNote}</Button>
        </div>
        <LeadHistory entries={entries} />
      </CardContent>
    </Card>
  );
}
