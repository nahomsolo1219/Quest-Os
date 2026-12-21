// Fasting menus starter (D710, D711): first drafts of menu F (fasting with fish: Nile perch, tuna) and menu G
// (fasting without fish: tofu), no meat, eggs, dairy, injera or tibs. Added once if missing; the nutritionist
// edits them in Staff › Menu and this never overwrites her changes. It also retires the very first draft (D710:
// lentils, shiro, injera and a lentil → tilapia swap) when nobody has edited or ordered it.
import { and, eq, inArray } from "drizzle-orm";
import { ingredients, meals, orderMeals, partIngredients, parts, swapRules } from "@db/schema";
import type { DbOrTx } from "@db/client";
import type { FoodGroup, MenuCode, PartCategory, PurchaseUnit, Slot } from "@/domain/types";
import { FASTING_FISH_RULE } from "./client-plan";
import { recomputePortionsRaw } from "./portions";

type NewIngredient = { slug: string; name: string; foodGroup: FoodGroup; purchaseUnit: PurchaseUnit; gramsPerUnit: number; kcal: number; proteinG: number; carbG: number; fatG: number; shortShelfLife?: boolean };
const NEW_INGREDIENTS: NewIngredient[] = [
  { slug: "nile-perch-fillet", name: "Nile perch fillet", foodGroup: "fish", purchaseUnit: "kg", gramsPerUnit: 1000, kcal: 90, proteinG: 19, carbG: 0, fatG: 1.5, shortShelfLife: true },
  { slug: "tuna-in-water", name: "Tuna in water, drained", foodGroup: "fish", purchaseUnit: "kg", gramsPerUnit: 1000, kcal: 116, proteinG: 26, carbG: 0, fatG: 1 },
  { slug: "tofu-firm", name: "Tofu, firm", foodGroup: "legumes", purchaseUnit: "kg", gramsPerUnit: 1000, kcal: 144, proteinG: 15.7, carbG: 3.5, fatG: 8.7 },
  { slug: "fava-beans-dry", name: "Fava beans, dry (for ful)", foodGroup: "legumes", purchaseUnit: "kg", gramsPerUnit: 1000, kcal: 341, proteinG: 26, carbG: 58, fatG: 1.5 },
  { slug: "chickpeas", name: "Chickpeas, dry", foodGroup: "legumes", purchaseUnit: "kg", gramsPerUnit: 1000, kcal: 364, proteinG: 19, carbG: 61, fatG: 6 },
];

type DraftPart = { name: string; category: PartCategory; unit: "g" | "piece"; items: [slug: string, qty: number][] };
type DraftMeal = { code: string; menu: MenuCode; slot: Slot; name: string; description: string; keepsDays: number; pantry: string[]; parts: DraftPart[] };
const VEG = (tomatoes: number, onion: number, peppers: number): [string, number][] => [["tomatoes", tomatoes], ["onion", onion], ["green-peppers", peppers]];

const MEALS: DraftMeal[] = [
  // menu F: fasting with fish. Breakfast and snack are fish-free; menu G uses them too.
  { code: "FF-breakfast", menu: "F", slot: "breakfast", name: "Ful with bread", description: "Ethiopian-style ful: fava beans with onion, tomato, green pepper and garlic, with a whole-wheat roll.",
    keepsDays: 3, pantry: ["garlic", "cumin", "berbere", "salt"], parts: [
      { name: "Ful", category: "protein", unit: "g", items: [["fava-beans-dry", 60], ["onion", 30], ["tomatoes", 60], ["green-peppers", 30]] },
      { name: "Bread", category: "carb", unit: "g", items: [["whole-wheat-bread", 60]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "FF-lunch", menu: "F", slot: "lunch", name: "Lemon-garlic Nile perch with rice and vegetables", description: "Baked Nile perch with lemon, garlic and herbs, rice and sautéed zucchini, carrot and green beans.",
    keepsDays: 2, pantry: ["lemon", "garlic", "parsley"], parts: [
      { name: "Nile perch", category: "protein", unit: "g", items: [["nile-perch-fillet", 160]] },
      { name: "Rice", category: "carb", unit: "g", items: [["rice", 60]] },
      { name: "Vegetables", category: "veg", unit: "g", items: [["zucchini", 60], ["carrot", 40], ["green-beans", 40]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "FF-dinner", menu: "F", slot: "dinner", name: "Tuna pasta in tomato sauce", description: "Pasta with tuna in a garlic and tomato sauce.",
    keepsDays: 3, pantry: ["garlic", "oregano"], parts: [
      { name: "Tuna", category: "protein", unit: "g", items: [["tuna-in-water", 100]] },
      { name: "Pasta", category: "carb", unit: "g", items: [["pasta", 70]] },
      { name: "Tomato sauce", category: "veg", unit: "g", items: VEG(120, 20, 0).filter(([, q]) => q > 0) },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "FF-snack", menu: "F", slot: "snack", name: "Roasted chickpeas and papaya", description: "Crunchy spiced chickpeas with fresh papaya.",
    keepsDays: 3, pantry: ["mitmita", "salt"], parts: [
      { name: "Roasted chickpeas", category: "protein", unit: "g", items: [["chickpeas", 40]] },
      { name: "Papaya", category: "fruit", unit: "g", items: [["papaya", 150]] },
    ] },
  // menu G: fasting without fish. Only lunch and dinner; breakfast and snack come from menu F.
  { code: "FG-lunch", menu: "G", slot: "lunch", name: "Garlic-ginger tofu stir-fry with rice", description: "Tofu stir-fried with cabbage, carrot and green pepper in garlic and ginger, over rice.",
    keepsDays: 3, pantry: ["garlic", "ginger", "soy sauce"], parts: [
      { name: "Tofu", category: "protein", unit: "g", items: [["tofu-firm", 180]] },
      { name: "Rice", category: "carb", unit: "g", items: [["rice", 60]] },
      { name: "Vegetables", category: "veg", unit: "g", items: [["cabbage", 60], ["carrot", 40], ["green-peppers", 40]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 6]] },
    ] },
  { code: "FG-dinner", menu: "G", slot: "dinner", name: "Crispy tofu with roast potatoes and vegetables", description: "Oven-crisped tofu with rosemary roast potatoes, zucchini and broccoli.",
    keepsDays: 3, pantry: ["rosemary", "garlic", "paprika"], parts: [
      { name: "Crispy tofu", category: "protein", unit: "g", items: [["tofu-firm", 160]] },
      { name: "Roast potatoes", category: "carb", unit: "g", items: [["potatoes", 180]] },
      { name: "Vegetables", category: "veg", unit: "g", items: [["zucchini", 60], ["broccoli", 60]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  // Gena tsom with fish (D731): H Monday, I Tuesday and Friday, J Wednesday and Saturday, K Thursday and Sunday.
  // Slots left empty use the fish menu's meal: ful (H, K breakfast), Nile perch with rice (I lunch), chickpeas (K snack).
  { code: "GH-lunch", menu: "H", slot: "lunch", name: "Tuna pasta in tomato sauce", description: "Pasta with tuna in a garlic and tomato sauce.",
    keepsDays: 3, pantry: ["garlic", "oregano", "salt", "black pepper"], parts: [
      { name: "Tuna", category: "protein", unit: "g", items: [["tuna-in-water", 100]] },
      { name: "Pasta", category: "carb", unit: "g", items: [["pasta", 70]] },
      { name: "Tomato sauce", category: "veg", unit: "g", items: [["tomatoes", 120], ["onion", 20]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "GH-dinner", menu: "H", slot: "dinner", name: "Lemon-herb tilapia with mash", description: "Baked tilapia with lemon and herbs, mashed potato made with oil (no butter or milk), cauliflower and carrot.",
    keepsDays: 2, pantry: ["lemon", "garlic", "parsley", "salt"], parts: [
      { name: "Tilapia", category: "protein", unit: "g", items: [["tilapia-fillet", 180]] },
      { name: "Mashed potato", category: "carb", unit: "g", items: [["potatoes", 200]] },
      { name: "Cauliflower and carrot", category: "veg", unit: "g", items: [["cauliflower", 100], ["carrot", 50]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 13.5]] },
    ] },
  { code: "GH-snack", menu: "H", slot: "snack", name: "Cocoa banana oat bites (3)", description: "Oat, banana and cocoa bites sweetened with a little honey. No peanut butter, no milk.",
    keepsDays: 4, pantry: ["cinnamon", "salt"], parts: [
      { name: "Oat bites", category: "carb", unit: "g", items: [["oats", 35], ["banana", 60], ["cocoa", 4], ["honey", 8]] },
    ] },
  { code: "GI-breakfast", menu: "I", slot: "breakfast", name: "Tofu scramble with toast", description: "Crumbled tofu cooked with turmeric, tomato, onion and green pepper, with whole-wheat toast.",
    keepsDays: 3, pantry: ["turmeric", "garlic", "cumin", "salt", "black pepper"], parts: [
      { name: "Tofu", category: "protein", unit: "g", items: [["tofu-firm", 150]] },
      { name: "Vegetables", category: "veg", unit: "g", items: VEG(60, 30, 30) },
      { name: "Toast", category: "carb", unit: "g", items: [["whole-wheat-bread", 60]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "GI-dinner", menu: "I", slot: "dinner", name: "Awaze tilapia rice bowl", description: "Tilapia baked in awaze and lemon over rice with sautéed cabbage and carrot.",
    keepsDays: 2, pantry: ["awaze", "garlic", "lemon", "salt"], parts: [
      { name: "Tilapia", category: "protein", unit: "g", items: [["tilapia-fillet", 170]] },
      { name: "Rice", category: "carb", unit: "g", items: [["rice", 60]] },
      { name: "Cabbage and carrot", category: "veg", unit: "g", items: [["cabbage", 100], ["carrot", 60]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "GI-snack", menu: "I", slot: "snack", name: "Hummus with cucumber and carrot sticks", description: "Chickpea hummus made with oil, lemon and garlic (no tahini), with vegetable sticks.",
    keepsDays: 3, pantry: ["lemon", "garlic", "cumin", "salt"], parts: [
      { name: "Hummus", category: "protein", unit: "g", items: [["chickpeas", 40]] },
      { name: "Cucumber and carrot sticks", category: "veg", unit: "g", items: [["cucumber", 100], ["carrot", 60]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 6]] },
    ] },
  { code: "GJ-breakfast", menu: "J", slot: "breakfast", name: "Spiced chickpea and tomato bowl with bread", description: "Chickpeas simmered in a spiced tomato, onion and pepper sauce, with a whole-wheat roll.",
    keepsDays: 3, pantry: ["garlic", "cumin", "paprika", "berbere", "salt"], parts: [
      { name: "Chickpeas", category: "protein", unit: "g", items: [["chickpeas", 60]] },
      { name: "Tomato and pepper sauce", category: "veg", unit: "g", items: VEG(100, 30, 30) },
      { name: "Bread", category: "carb", unit: "g", items: [["whole-wheat-bread", 60]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "GJ-lunch", menu: "J", slot: "lunch", name: "Honey-garlic Nile perch with sweet potato", description: "Nile perch glazed with honey, garlic and a little soy sauce, roast sweet potato and green beans.",
    keepsDays: 2, pantry: ["garlic", "soy sauce", "lemon", "salt"], parts: [
      { name: "Nile perch", category: "protein", unit: "g", items: [["nile-perch-fillet", 160]] },
      { name: "Sweet potato", category: "carb", unit: "g", items: [["sweet-potatoes", 180], ["honey", 8]] },
      { name: "Green beans", category: "veg", unit: "g", items: [["green-beans", 150]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "GJ-dinner", menu: "J", slot: "dinner", name: "Tuna and bean chili with rice", description: "Beans in a spiced tomato and pepper sauce with tuna stirred in at the end, over rice.",
    keepsDays: 3, pantry: ["garlic", "cumin", "berbere", "salt"], parts: [
      { name: "Tuna and beans", category: "protein", unit: "g", items: [["tuna-in-water", 100], ["dry-beans", 40]] },
      { name: "Rice", category: "carb", unit: "g", items: [["rice", 40]] },
      { name: "Tomato and pepper sauce", category: "veg", unit: "g", items: VEG(100, 20, 30) },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "GJ-snack", menu: "J", slot: "snack", name: "Banana oat cookies and apple", description: "Three small banana and oat cookies with an apple.",
    keepsDays: 4, pantry: ["cinnamon", "salt"], parts: [
      { name: "Oat cookies", category: "carb", unit: "g", items: [["oats", 35], ["banana", 60]] },
      { name: "Apple", category: "fruit", unit: "g", items: [["apple", 120]] },
    ] },
  { code: "GK-lunch", menu: "K", slot: "lunch", name: "Tilapia tibs with gomen and rice", description: "Tilapia cubes fried with onion, garlic, rosemary and green chili, with gomen and rice. No injera, no ayib.",
    keepsDays: 2, pantry: ["garlic", "rosemary", "green chili", "salt"], parts: [
      { name: "Tilapia tibs", category: "protein", unit: "g", items: [["tilapia-fillet", 170]] },
      { name: "Rice", category: "carb", unit: "g", items: [["rice", 60]] },
      { name: "Gomen", category: "veg", unit: "g", items: [["habesha-gomen", 170], ["onion", 30]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 8]] },
    ] },
  { code: "GK-dinner", menu: "K", slot: "dinner", name: "Rosemary Nile perch with roast potatoes", description: "Baked Nile perch with rosemary roast potatoes, zucchini, carrot and onion. No yogurt sauce.",
    keepsDays: 2, pantry: ["rosemary", "garlic", "lemon", "salt", "black pepper"], parts: [
      { name: "Nile perch", category: "protein", unit: "g", items: [["nile-perch-fillet", 160]] },
      { name: "Roast potatoes", category: "carb", unit: "g", items: [["potatoes", 180]] },
      { name: "Vegetables", category: "veg", unit: "g", items: [["zucchini", 100], ["carrot", 60], ["onion", 40]] },
      { name: "Oil", category: "fat", unit: "g", items: [["cooking-oil", 10]] },
    ] },
];

/** Earlier names of draft meals (D712): an untouched draft with one of these names is rewritten to the current recipe. */
const EARLIER_NAMES: Record<string, string[]> = {
  "FF-breakfast": ["Peanut butter banana oats with soy milk", "Peanut butter banana oats with telba"],
  "FF-lunch": ["Nile perch tibs with rice"],
  "FG-lunch": ["Tofu tibs with rice"],
  "FG-dinner": ["Tofu bolognese pasta"],
};

async function reviseDrafts(tx: DbOrTx, idOf: Map<string, string>, added: string[]) {
  for (const m of MEALS) {
    const earlier = EARLIER_NAMES[m.code];
    if (!earlier) continue;
    const [row] = await tx.select().from(meals).where(eq(meals.code, m.code));
    if (!row || !earlier.includes(row.name) || row.updatedAt.getTime() - row.createdAt.getTime() >= 1000) continue;
    await tx.delete(parts).where(eq(parts.mealId, row.id));
    await insertParts(tx, row.id, m, idOf);
    // keep updatedAt = createdAt: still an untouched draft, so a later revision may replace it too
    await tx.update(meals).set({ name: m.name, description: m.description, pantry: m.pantry, keepsDays: m.keepsDays, updatedAt: row.createdAt })
      .where(eq(meals.id, row.id));
    added.push(`revised ${m.code}`);
  }
}

async function insertParts(tx: DbOrTx, mealId: string, m: DraftMeal, idOf: Map<string, string>) {
  for (const [pi, p] of m.parts.entries()) {
    const base = Math.round(p.items.reduce((n, [, q]) => n + q, 0) * 10) / 10;
    const [part] = await tx.insert(parts).values({ mealId, name: p.name, category: p.category, unit: p.unit, baseQty: base, sort: pi }).returning({ id: parts.id });
    await tx.insert(partIngredients).values(p.items.map(([slug, qty]) => ({ partId: part!.id, ingredientId: idOf.get(slug)!, qty })));
  }
}

/** The first draft (D710) and the names it was added with: removed only while still exactly that. */
const FIRST_DRAFT: Record<string, string> = {
  "F-breakfast": "Peanut butter banana oats", "F-lunch": "Misir wot with rice and gomen",
  "F-dinner": "Shiro with injera and tomato salad", "F-snack": "Roasted chickpeas and papaya",
};

async function retireFirstDraft(tx: DbOrTx, added: string[]) {
  const old = await tx.select({ id: meals.id, code: meals.code, name: meals.name, createdAt: meals.createdAt, updatedAt: meals.updatedAt })
    .from(meals).where(inArray(meals.code, Object.keys(FIRST_DRAFT)));
  for (const m of old) {
    const untouched = FIRST_DRAFT[m.code] === m.name && m.updatedAt.getTime() - m.createdAt.getTime() < 1000;
    if (!untouched) continue;
    const [used] = await tx.select({ id: orderMeals.id }).from(orderMeals).where(eq(orderMeals.mealId, m.id)).limit(1);
    if (used) await tx.update(meals).set({ menu: null }).where(eq(meals.id, m.id));
    else await tx.delete(meals).where(eq(meals.id, m.id));
    added.push(`retired ${m.code}`);
  }
  const off = await tx.update(swapRules).set({ active: false }).where(and(eq(swapRules.code, FASTING_FISH_RULE), eq(swapRules.active, true))).returning({ id: swapRules.id });
  if (off.length) added.push(`switched off ${FASTING_FISH_RULE}`);
}

/** Adds missing ingredients and, for each of the fasting menus (F, G and Gena H–K) that is empty, its draft meals. Returns what changed. */
export async function ensureFastingMenu(db: DbOrTx): Promise<string[]> {
  const added: string[] = [];
  return db.transaction(async (tx) => {
    for (const i of NEW_INGREDIENTS) {
      const r = await tx.insert(ingredients).values({
        slug: i.slug, name: i.name, foodGroup: i.foodGroup, purchaseUnit: i.purchaseUnit, gramsPerUnit: i.gramsPerUnit, nutritionBasis: "per_100g",
        kcal: i.kcal, proteinG: i.proteinG, carbG: i.carbG, fatG: i.fatG, shortShelfLife: i.shortShelfLife ?? false,
      }).onConflictDoNothing().returning({ id: ingredients.id });
      if (r.length) added.push(`ingredient ${i.slug}`);
    }
    await retireFirstDraft(tx, added);

    const slugs = [...new Set(MEALS.flatMap((m) => m.parts.flatMap((p) => p.items.map(([s]) => s))))];
    const rows = await tx.select({ id: ingredients.id, slug: ingredients.slug }).from(ingredients).where(inArray(ingredients.slug, slugs));
    const idOf = new Map(rows.map((r) => [r.slug, r.id]));
    if (slugs.some((s) => !idOf.has(s))) return added; // a stripped-down database (tests); nothing to build from
    await reviseDrafts(tx, idOf, added);

    for (const menu of ["F", "G", "H", "I", "J", "K"] as const) {
      const [onMenu] = await tx.select({ id: meals.id }).from(meals).where(eq(meals.menu, menu)).limit(1);
      if (onMenu) continue;
      for (const [mi, m] of MEALS.filter((x) => x.menu === menu).entries()) {
        const [exists] = await tx.select({ id: meals.id }).from(meals).where(eq(meals.code, m.code));
        if (exists) continue; // taken off the menu on purpose: leave it in the library
        const [meal] = await tx.insert(meals).values({ code: m.code, menu, slot: m.slot, name: m.name, description: m.description,
          keepsDays: m.keepsDays, pantry: m.pantry, sort: 500 + mi }).returning({ id: meals.id });
        await insertParts(tx, meal!.id, m, idOf);
        added.push(`meal ${m.code}`);
      }
    }
    if (added.length) await recomputePortionsRaw(tx, null);
    return added;
  });
}
