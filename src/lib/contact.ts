// Public contact details for Quest Meals, shown on the public pages (D718).
export const CONTACT = {
  whatsapp: "+251907638003",
  whatsappLabel: "+251 907 638 003",
  email: "questaddis@gmail.com",
  instagram: "quest_addis",
} as const;

/** The WhatsApp button's opening message, ready for the client to finish. */
export const WHATSAPP_GREETING = "Hey Quest! 👋 My goal is ";

/** wa.me link to our number, with a message already typed. */
export function whatsappUrl(text: string = WHATSAPP_GREETING): string {
  return `https://wa.me/${CONTACT.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export const instagramUrl = `https://instagram.com/${CONTACT.instagram}`;
export const emailUrl = `mailto:${CONTACT.email}`;
