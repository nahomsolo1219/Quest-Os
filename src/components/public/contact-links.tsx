import { Mail } from "lucide-react";
import { cn } from "@/lib/utils";
import { CONTACT, emailUrl, instagramUrl, whatsappUrl } from "@/lib/contact";
import { BrandIcon } from "./brand-icon";

/** WhatsApp, Instagram and email as round icon buttons, for the public page footers (D718, D743). */
export function ContactLinks({ className }: { className?: string }) {
  const item = "grid size-11 place-items-center rounded-full bg-[#11301A] text-[#F3F9EB] transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#11301A]";
  return (
    <ul className={cn("flex items-center gap-3", className)} aria-label="Contact Quest Meals">
      <li><a className={item} href={whatsappUrl()} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${CONTACT.whatsappLabel}`} title={`WhatsApp ${CONTACT.whatsappLabel}`}><BrandIcon name="whatsapp" className="size-5" /></a></li>
      <li><a className={item} href={instagramUrl} target="_blank" rel="noreferrer" aria-label={`Instagram @${CONTACT.instagram}`} title={`Instagram @${CONTACT.instagram}`}><BrandIcon name="instagram" className="size-5" /></a></li>
      <li><a className={item} href={emailUrl} aria-label={`Email ${CONTACT.email}`} title={CONTACT.email}><Mail aria-hidden className="size-5" /></a></li>
    </ul>
  );
}
