"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendCheckinFormAction } from "@/app/staff/nutrition/actions";

/** "Send check-in": makes the form link, then offers WhatsApp (message filled in) and Copy link (D716). */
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
  return (
    <Button type="button" variant={variant} className="h-11" disabled={pending} onClick={() => start(async () => {
      const r = await sendCheckinFormAction({ clientId });
      if (r.ok) setLink(r.data); else toast.error(r.error);
    })}><Send aria-hidden className="size-4" />{label}</Button>
  );
}
