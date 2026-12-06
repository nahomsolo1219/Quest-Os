// Fasting menu starter (D710): the first draft of menu F (no meat, eggs or dairy) and the "fasting with fish" swap,
// added once if missing. The nutritionist edits the meals in Staff › Menu; this never overwrites them.
import { eq, inArray } from "drizzle-orm";
import { ingredients, meals, partIngredients, parts, swapRules } from "@db/schema";
import type { DbOrTx } from "@db/client";
import type { PartCategory, Slot } from "@/domain/types";
import { FASTING_FISH_RULE } from "./client-plan";
import { recomputePortionsRaw } from "./portions";

const NEW_INGREDIENTS = [
  { slug: "red-lentils", name: "Red lentils (misir)", kcal: 352, proteinG: 24.6, carbG: 63, fatG: 1.1 },
  { slug: "shiro-powder", name: "Shiro powder", kcal: 380, proteinG: 20, carbG: 58, fatG: 6 },
  { slug: "chickpeas", name: "Chickpeas, dry", kcal: 364, proteinG: 19, carbG: 61, fatG: 6 },
];

type DraftPart = { name: string; category: PartCategory; unit: "g" | "piece"; items: [slug: string, qty: number][] };
const MEALS: { code: string; slot: Slot; name: string; description: string; keepsDays: number; pantry: string[]; parts: DraftPart[] }[] = [
  { code: "F-breakfast", slot: "breakfast", name: "Peanut butter banana oats", description: "Oats cooked with banana and cinnamon, peanut butter on top. No dairy.", keepsDays: 3,
    pantry: ["cinnamon"], parts: [
      { name: "Oats", category: "carb", unit: "g", items: [["oats", 60]] },
      { name: "Banana", category: "fruit", unit: "g", items: [["banana", 90]] },
      { name: "Peanut butter", category: "fat", unit: "g", items: [["peanut-butter", 20]] },
    ] },
  { code: "F-lunch", slot: "lunch", name: "Misir wot with rice and gomen", description: "Red lentil wot with rice and Habesha gomen.", keepsDays: 3,
    pantry: ["berbere", "garlic", "ginger"], parts: [
      { name: "Misir wot", category: "protein", unit: "g", items: [["red-lentils", 70], ["onion", 30]] },
      { name: "Rice", category: "carb", unit: "g", items: [["rice", 60]] },
      { name: "Gomen", category: "veg", unit: "g", items: [["habesha-gomen", 120]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "F-dinner", slot: "dinner", name: "Shiro with injera and tomato salad", description: "Shiro wot with injera and a fresh tomato and onion salad.", keepsDays: 2,
    pantry: ["berbere", "garlic"], parts: [
      { name: "Shiro", category: "protein", unit: "g", items: [["shiro-powder", 50]] },
      { name: "Injera", category: "carb", unit: "piece", items: [["injera", 1]] },
      { name: "Tomato salad", category: "veg", unit: "g", items: [["tomatoes", 80], ["onion", 20]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "F-snack", slot: "snack", name: "Roasted chickpeas and papaya", description: "Crunchy spiced chickpeas with fresh papaya.", keepsDays: 3,
    pantry: ["mitmita", "salt"], parts: [
      { name: "Roasted chickpeas", category: "protein", unit: "g", items: [["chickpeas", 40]] },
      { name: "Papaya", category: "fruit", unit: "g", items: [["papaya", 150]] },
    ] },
];

/** Adds the missing ingredients, the fasting meals (only when menu F is empty) and the fish swap. Returns what it added. */
export async function ensureFastingMenu(db: DbOrTx): Promise<string[]> {
  const added: string[] = [];
  return db.transaction(async (tx) => {
    for (const i of NEW_INGREDIENTS) {
      const r = await tx.insert(ingredients).values({
        slug: i.slug, name: i.name, foodGroup: "legumes", purchaseUnit: "kg", gramsPerUnit: 1000, nutritionBasis: "per_100g",
        kcal: i.kcal, proteinG: i.proteinG, carbG: i.carbG, fatG: i.fatG,
      }).onConflictDoNothing().returning({ id: ingredients.id });
      if (r.length) added.push(`ingredient ${i.slug}`);
    }
    const slugs = [...new Set(MEALS.flatMap((m) => m.parts.flatMap((p) => p.items.map(([s]) => s))).concat("tilapia-fillet"))];
    const rows = await tx.select({ id: ingredients.id, slug: ingredients.slug }).from(ingredients).where(inArray(ingredients.slug, slugs));
    const idOf = new Map(rows.map((r) => [r.slug, r.id]));
    const missing = slugs.filter((s) => !idOf.has(s));
    if (missing.length) return added; // a stripped-down database (tests); nothing to build from

    const onF = await tx.select({ id: meals.id }).from(meals).where(eq(meals.menu, "F"));
    const existingCodes = new Set((await tx.select({ code: meals.code }).from(meals).where(inArray(meals.code, MEALS.map((m) => m.code)))).map((r) => r.code));
    if (onF.length === 0 && existingCodes.size === 0) {
      for (const [mi, m] of MEALS.entries()) {
        const [meal] = await tx.insert(meals).values({ code: m.code, menu: "F", slot: m.slot, name: m.name, description: m.description,
          keepsDays: m.keepsDays, pantry: m.pantry, sort: 500 + mi }).returning({ id: meals.id });
        for (const [pi, p] of m.parts.entries()) {
          const base = Math.round(p.items.reduce((n, [, q]) => n + q, 0) * 10) / 10;
          const [part] = await tx.insert(parts).values({ mealId: meal!.id, name: p.name, category: p.category, unit: p.unit, baseQty: base, sort: pi }).returning({ id: parts.id });
          await tx.insert(partIngredients).values(p.items.map(([slug, qty]) => ({ partId: part!.id, ingredientId: idOf.get(slug)!, qty })));
        }
        added.push(`meal ${m.code}`);
      }
    }

    const [rule] = await tx.select({ id: swapRules.id }).from(swapRules).where(eq(swapRules.code, FASTING_FISH_RULE));
    if (!rule) {
      await tx.insert(swapRules).values({
        code: FASTING_FISH_RULE, label: "Fasting with fish: tilapia instead of lentils", fromKind: "ingredient",
        fromIngredientIds: [idOf.get("red-lentils")!], fromMealCodes: ["F-lunch"], toIngredientId: idOf.get("tilapia-fillet")!,
        qtyMode: "multiply", qtyValue: 2, costMode: "price_difference", active: true, sort: 900,
      });
      added.push(`swap ${FASTING_FISH_RULE}`);
    }
    if (added.length) await recomputePortionsRaw(tx, null);
    return added;
  });
}
