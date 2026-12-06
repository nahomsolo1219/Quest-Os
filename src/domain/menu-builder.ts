// Menu builder (D709): what one box of a meal holds and costs at each size. Pure.
import { ingredientUse, mealCost, mealMacros, resolveMeal, roundMacros, type IngredientIndex } from "./recipes";
import type { PricingSettings } from "./settings";
import { PROFILES, type Macros, type Meal, type Profile } from "./types";

export type MealSizeRow = Macros & { profile: Profile | "base"; costBirr: number | null; bufferedBirr: number | null };

/** One row per size (and the base recipe): kcal, macros and ingredient cost of one box. */
export function mealSizeTable(
  meal: Meal,
  portions: Partial<Record<Profile, Record<string, number>>>,
  ingredients: IngredientIndex,
  buffers?: PricingSettings["buffers"],
): MealSizeRow[] {
  const row = (profile: Profile | "base", qty: Record<string, number> = {}): MealSizeRow => {
    const resolved = resolveMeal(meal, qty);
    const cost = mealCost(ingredientUse(resolved, ingredients), ingredients, buffers);
    return { profile, ...roundMacros(mealMacros(resolved, ingredients)), costBirr: cost.costBirr, bufferedBirr: cost.bufferedBirr };
  };
  return [row("base"), ...PROFILES.filter((p) => portions[p]).map((p) => row(p, portions[p]))];
}

/** A part's base quantity is the sum of its ingredient quantities (grams or pieces), one decimal. */
export function partBaseQty(ingredientQtys: number[]): number {
  return Math.round(ingredientQtys.reduce((n, q) => n + (q > 0 ? q : 0), 0) * 10) / 10;
}

/** A stable code for a new meal: slot + name slug + a short suffix. */
export function mealCodeFor(name: string, slot: string, suffix: string): string {
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "meal";
  return `${slot}-${slug}-${suffix}`;
}
