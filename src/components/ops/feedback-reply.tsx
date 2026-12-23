"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { resolveFeedbackAction } from "@/app/staff/feedback/actions";
import { S } from "@/app/staff/feedback/strings";
import { useAction } from "./use-action";

export function FeedbackReply({ id }: { id: string }) {
  const [reply, setReply] = useState("");
  const { run, pending } = useAction();
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => resolveFeedbackAction({ id, reply })); }}>
      <Label htmlFor={`reply-${id}`}>{S.replyLabel}</Label>
      <Textarea id={`reply-${id}`} rows={2} maxLength={500} placeholder={S.replyHint} value={reply} onChange={(e) => setReply(e.target.value)} />
      <Button type="submit" variant="outline" className="h-11" disabled={pending || reply.trim().length < 3}>{S.close}</Button>
    </form>
  );
}
