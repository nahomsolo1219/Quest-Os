import { AtSign, Mail, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { CONTACT, emailUrl, instagramUrl, whatsappUrl } from "@/lib/contact";

/** WhatsApp, email and Instagram, for the public page footers (D718). */
export function ContactLinks({ className }: { className?: string }) {
  const item = "inline-flex min-h-11 items-center gap-2 rounded-full px-1 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2";
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-5 gap-y-1", className)} aria-label="Contact Quest Meals">
      <li><a className={item} href={whatsappUrl()} target="_blank" rel="noreferrer"><MessageCircle aria-hidden className="size-4" />WhatsApp {CONTACT.whatsappLabel}</a></li>
      <li><a className={item} href={emailUrl}><Mail aria-hidden className="size-4" />{CONTACT.email}</a></li>
      <li><a className={item} href={instagramUrl} target="_blank" rel="noreferrer"><AtSign aria-hidden className="size-4" />Instagram @{CONTACT.instagram}</a></li>
    </ul>
  );
}
