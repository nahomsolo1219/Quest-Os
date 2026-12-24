import { siInstagram, siWhatsapp } from "simple-icons";

const ICONS = { whatsapp: siWhatsapp, instagram: siInstagram } as const;

/** The official WhatsApp and Instagram glyphs (from the simple-icons package), for links to our own accounts. */
export function BrandIcon({ name, className }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      <path d={ICONS[name].path} />
    </svg>
  );
}
