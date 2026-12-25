"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendCheckinFormAction } from "@/app/staff/nutrition/actions";

/** "Send check-in": makes the form link, then offers WhatsApp (message filled in) and Copy link (D716). "Copy link" beside it does both in one tap (D747). */
export function SendCheckinButton({ clientId, label = "Send check-in", variant = "default" }: { clientId: string; label?: string; variant?: "default" | "outline" }) {
  const [pending, start] = useTransition();
  const [link, setLink] = useState<{ url: string; whatsapp: string | null } | null>(null);
  if (link) {
    return (
      <span className="flex flex-wrap gap-2">
        {link.whatsapp ? (
          <Button asChild className="h-11"><a href={link.whatsapp} target="_blank" rel="noreferrer"><MessageCircle aria-hidden className="size-4" />Send on WhatsApp</a></Button>
        ) : null}
        <Button type="button" variant="outline" className="h-11" onClick={() => navigator.clipboard.writeText(link.url).then(() => toast.success("Link copied."))}>
          <Copy aria-hidden className="size-4" />Copy link
        </Button>
      </span>
    );
  }
  const make = (then: (d: { url: string; whatsapp: string | null }) => void | Promise<void>) => start(async () => {
    const r = await sendCheckinFormAction({ clientId });
    if (r.ok) await then(r.data); else toast.error(r.error);
  });
  return (
    <span className="flex flex-wrap gap-2">
      <Button type="button" variant={variant} className="h-11" disabled={pending} onClick={() => make(setLink)}><Send aria-hidden className="size-4" />{label}</Button>
      {/* one tap: make the form's link and copy it, to paste anywhere (D747) */}
      <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={() => make(async (d) => {
        setLink(d);
        try { await navigator.clipboard.writeText(d.url); toast.success("Check-in link copied."); }
        catch { toast.message("Link ready. Tap Copy link."); } // some phones only copy on a direct tap
      })}><Copy aria-hidden className="size-4" />Copy link</Button>
    </span>
  );
}
