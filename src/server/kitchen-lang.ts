import "server-only";
import { cookies } from "next/headers";
import { defaultKitchenLang, isKLang, KITCHEN_LANG_COOKIE, KT, type KLang } from "@/lib/kitchen-i18n";
import type { Actor } from "@/server/authz";

/**
 * Language of the kitchen screens for this person (D703): their choice from the language buttons (cookie), else
 * Amharic for kitchen-only staff. KITCHEN_DEFAULT_LANG=en forces English as the default (the e2e suite sets it).
 */
export async function kitchenLang(actor: Actor): Promise<KLang> {
  const c = (await cookies()).get(KITCHEN_LANG_COOKIE)?.value;
  if (isKLang(c)) return c;
  if (process.env.KITCHEN_DEFAULT_LANG === "en") return "en";
  return defaultKitchenLang(actor.roles);
}

export async function kitchenT(actor: Actor) {
  const lang = await kitchenLang(actor);
  return { lang, T: KT[lang] };
}
