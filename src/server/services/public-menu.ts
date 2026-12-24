// Public home page (D742): this week's regular menu at every size and goal, with each dish's macros. Dish names and
// macros only. No prices, ingredients' costs or client data leave here.
import type { DbOrTx } from "@db/client";
import { mealMacros, roundMacros } from "@/domain/recipes";
import { addisDate } from "@/domain/time";
import { PROFILES, type Profile, type Slot } from "@/domain/types";
import { loadMenuData } from "./menu-data";
import { rotationWeek } from "./pricing";
import { loadSettings } from "./settings";

export type PublicDish = { slot: Slot; name: string; kcal: number; proteinG: number; carbG: number; fatG: number };
export type PublicWeek = { profiles: Record<Profile, PublicDish[][]>; dishCount: number } | null;

export async function publicWeekMenu(db: DbOrTx, now: Date): Promise<PublicWeek> {
  try {
    const [data, settings] = await Promise.all([loadMenuData(db), loadSettings(db)]);
    const names = new Set<string>();
    const profiles = {} as Record<Profile, PublicDish[][]>;
    for (const profile of PROFILES) {
      profiles[profile] = rotationWeek(data, settings, { profile }, addisDate(now)).map((day) => day.map((m) => {
        names.add(m.mealName);
        return { slot: m.slot, name: m.mealName, ...roundMacros(mealMacros(m, data.ingredients)) };
      }));
    }
    const full = Object.values(profiles).every((week) => week.length === 7 && week.every((d) => d.length >= 3));
    return full ? { profiles, dishCount: names.size } : null;
  } catch (e) {
    console.error("[public-menu] could not build the week", e);
    return null; // the home page simply leaves the section out
  }
}
