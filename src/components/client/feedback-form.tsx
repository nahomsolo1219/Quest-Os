"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendFeedbackAction } from "@/app/app/actions";
import { T } from "@/app/app/strings";
import { useAction } from "./use-action";

const ABOUT = ["food", "delivery", "app", "other"] as const;

/** "Tell us about a problem" (D739): what it is about, what happened. Goes to management and the kitchen. */
export function FeedbackForm() {
  const router = useRouter();
  const [about, setAbout] = useState<(typeof ABOUT)[number]>("food");
  const [message, setMessage] = useState("");
  const { pending, run } = useAction();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => sendFeedbackAction({ about, message }), () => { setMessage(""); router.refresh(); }); }}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{T.help.about}</legend>
        <div className="grid grid-cols-2 gap-2">
          {ABOUT.map((a) => (
            <button key={a} type="button" aria-pressed={about === a} onClick={() => setAbout(a)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${about === a ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>
              {T.help.abouts[a]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="fb-message">{T.help.message}</Label>
        <Textarea id="fb-message" rows={4} maxLength={1000} placeholder={T.help.messageHint} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <Button type="submit" className="h-12 w-full" disabled={pending || message.trim().length < 5}>{T.help.send}</Button>
    </form>
  );
}
