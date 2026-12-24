"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { BrandIcon } from "./brand-icon";
import { whatsappUrl } from "@/lib/contact";

const KEY = "qm-wa-bubble-closed";

/**
 * Floating WhatsApp button, bottom right (D718). A few seconds after the page opens, a speech bubble pops up:
 * "Psst… what's your goal? Tell us". Tapping either opens WhatsApp with "Hey Quest! 👋 My goal is " already typed.
 * Closing the bubble keeps it closed for the rest of the visit; the round button always stays.
 */
export function WhatsAppBubble() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let closed = false;
    try { closed = sessionStorage.getItem(KEY) === "1"; } catch { /* storage blocked */ }
    if (closed) return;
    const t = setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const close = () => {
    setOpen(false);
    try { sessionStorage.setItem(KEY, "1"); } catch { /* storage blocked */ }
  };
  const href = whatsappUrl();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open ? (
        <div className="qm-wa-pop pointer-events-auto relative max-w-[13.5rem] rounded-2xl rounded-br-sm bg-white py-2.5 pl-3.5 pr-8 text-[#11301A] shadow-lg ring-1 ring-[#11301A]/10">
          <a href={href} target="_blank" rel="noreferrer" className="block focus-visible:outline-2 focus-visible:outline-offset-4">
            <span className="block text-sm font-bold leading-snug">Psst… what&apos;s your goal?</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#2E3830]/80"><BrandIcon name="whatsapp" className="size-3.5 shrink-0 text-[#25D366]" />Tell us on WhatsApp</span>
          </a>
          <button type="button" onClick={close} aria-label="Close" className="absolute right-0.5 top-0.5 grid size-8 place-items-center rounded-full text-[#2E3830]/60 hover:bg-black/5">
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ) : null}
      <a href={href} target="_blank" rel="noreferrer" aria-label="Chat with Quest Meals on WhatsApp"
        className="qm-wa-btn pointer-events-auto grid size-12 place-items-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#11301A]">
        <BrandIcon name="whatsapp" className="size-6" />
      </a>
    </div>
  );
}
