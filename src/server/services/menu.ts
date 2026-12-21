// Menu builder (D709): staff create and edit meals from ingredients and choose which meal fills each slot of
// menus A–D. Every change recomputes the size portions, so the kitchen sheets, labels and prices follow.
import { and, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { meals, partIngredients, parts, swapRules } from "@db/schema";
import { assertCan, can } from "@/server/authz";
import { mealCodeFor, mealSizeTable, partBaseQty, type MealSizeRow } from "@/domain/menu-builder";
import { baseMealMacros, roundMacros } from "@/domain/recipes";
import { GENA_MENU_CODES, MENU_CODES, PART_CATEGORIES, ROTATION_MENU_CODES, SLOTS, type MenuCode, type PartCategory, type Slot } from "@/domain/types";
import { GENA_MENU_BY_WEEKDAY } from "@/domain/schedule";
import { writeAudit } from "./audit";
import { actorUserId, ServiceError, type Ctx } from "./context";
import { loadMenuData } from "./menu-data";
import { recomputePortionsRaw } from "./portions";
import { loadSettings } from "./settings";

const WEEKDAY = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type MealCard = { id: string; name: string; code: string; menu: MenuCode | null; slot: Slot; kcal: number; costRange: [number, number] | null; missingPrices: boolean };

function card(m: { id: string; name: string; code: string; menu: MenuCode | null; slot: Slot }, rows: MealSizeRow[]): MealCard {
  const sized = rows.filter((r) => r.profile !== "base");
  const costs = (sized.length ? sized : rows).map((r) => r.costBirr);
  const known = costs.filter((c): c is number => c != null);
  const base = rows[0]!;
  return {
    id: m.id, name: m.name, code: m.code, menu: m.menu, slot: m.slot, kcal: base.kcal,
    costRange: known.length ? [Math.round(Math.min(...known)), Math.round(Math.max(...known))] : null,
    missingPrices: known.length < costs.length,
  };
}

/** Menus A–D with their weekdays and the meal in each slot, plus meals not on any menu. */
export async function menuOverview(ctx: Ctx) {
  assertCan(ctx.actor, "menu.read");
  const [data, settings] = await Promise.all([loadMenuData(ctx.db), loadSettings(ctx.db)]);
  const cards = new Map(data.mealList.map((m) => [m.id, card(m, mealSizeTable(m, portionsFor(data.portions, m), data.ingredients))]));
  const { rotation, serviceDays, fastingWeekdays } = settings.schedule;
  const menus = MENU_CODES.map((menu) => ({
    menu,
    fasting: !(ROTATION_MENU_CODES as readonly string[]).includes(menu),
    days: (GENA_MENU_CODES as readonly string[]).includes(menu)
      ? ([1, 2, 3, 4, 5, 6, 7] as const).filter((d) => GENA_MENU_BY_WEEKDAY[d] === menu && serviceDays.includes(d)).map((d) => WEEKDAY[d]!)
      : menu === "F" || menu === "G"
      ? (fastingWeekdays ?? []).filter((d) => serviceDays.includes(d)).map((d) => WEEKDAY[d]!)
      : ([1, 2, 3, 4, 5, 6, 7] as const).filter((d) => rotation[d] === menu && serviceDays.includes(d)).map((d) => WEEKDAY[d]!),
    slots: SLOTS.map((slot) => {
      const m = data.mealList.find((x) => x.menu === menu && x.slot === slot);
      return { slot, meal: m ? cards.get(m.id)! : null };
    }),
  }));
  // replacement meals used by a swap (the savory snack) stay out of the library
  const swapTargets = new Set(data.swapRules.map((r) => r.toMealId).filter(Boolean));
  const library = data.mealList.filter((m) => m.menu === null && !swapTargets.has(m.id)).map((m) => cards.get(m.id)!);
  return { menus, library, canEdit: can(ctx.actor, "menu.write") };
}

function portionsFor(portions: Awaited<ReturnType<typeof loadMenuData>>["portions"], m: { parts: { id: string }[] }) {
  const ids = new Set(m.parts.map((p) => p.id));
  const out: typeof portions = {};
  for (const [profile, byPart] of Object.entries(portions)) {
    const mine = Object.fromEntries(Object.entries(byPart ?? {}).filter(([id]) => ids.has(id)));
    if (Object.keys(mine).length === ids.size && ids.size) out[profile as keyof typeof portions] = mine;
  }
  return out;
}

/** Everything the meal editor needs: the meal (or null for a new one), the ingredient list and the size table. */
export async function mealEditorData(ctx: Ctx, mealId: string | null) {
  assertCan(ctx.actor, "menu.read");
  const [data, settings] = await Promise.all([loadMenuData(ctx.db), loadSettings(ctx.db)]);
  const meal = mealId ? data.mealList.find((m) => m.id === mealId) ?? null : null;
  if (mealId && !meal) throw new ServiceError("Meal not found.", "not_found");
  const ingredientList = data.ingredientList.map((i) => ({
    id: i.id, name: i.name, foodGroup: i.foodGroup, perPiece: i.nutritionBasis === "per_piece", kcal: i.kcal, proteinG: i.proteinG, carbG: i.carbG, fatG: i.fatG,
    purchaseUnit: i.purchaseUnit, gramsPerUnit: i.gramsPerUnit, costPerUnitBirr: i.costPerUnitBirr, stockIngredientId: i.stockIngredientId,
    trackedInStock: i.trackedInStock, shortShelfLife: i.shortShelfLife, isSeasoning: i.isSeasoning, nutritionBasis: i.nutritionBasis,
  }));
  const sizes = meal ? mealSizeTable(meal, portionsFor(data.portions, meal), data.ingredients) : [];
  return { meal, ingredients: ingredientList, sizes, buffers: settings.pricing.buffers, canEdit: can(ctx.actor, "menu.write") };
}

export type SaveMealInput = {
  id: string | null;
  name: string;
  description: string;
  slot: Slot;
  keepsDays: number;
  pantry: string[];
  parts: { id: string | null; name: string; category: PartCategory; unit: "g" | "piece"; ingredients: { ingredientId: string; qty: number }[] }[];
};

/** Create or update a meal and its parts, then recompute every size's portions (manual cells are kept). */
export async function saveMeal(ctx: Ctx, input: SaveMealInput) {
  assertCan(ctx.actor, "menu.write");
  const name = input.name.trim();
  if (!name) throw new ServiceError("Give the meal a name.");
  if (!SLOTS.includes(input.slot)) throw new ServiceError("Choose breakfast, lunch, dinner or snack.");
  const partsIn = input.parts
    .map((p) => ({ ...p, name: p.name.trim(), ingredients: p.ingredients.filter((i) => i.ingredientId && i.qty > 0) }))
    .filter((p) => p.name || p.ingredients.length);
  if (!partsIn.length) throw new ServiceError("Add at least one part with an ingredient.");
  for (const p of partsIn) {
    if (!p.name) throw new ServiceError("Every part needs a name, e.g. Chicken or Rice.");
    if (!p.ingredients.length) throw new ServiceError(`Add an ingredient and amount to "${p.name}".`);
    if (!PART_CATEGORIES.includes(p.category)) throw new ServiceError(`Choose a type for "${p.name}".`);
  }
  const names = partsIn.map((p) => p.name.toLowerCase());
  if (new Set(names).size !== names.length) throw new ServiceError("Two parts have the same name. Give each part its own name.");

  return ctx.db.transaction(async (tx) => {
    let mealId = input.id;
    let before: unknown = null;
    if (mealId) {
      const [m] = await tx.select().from(meals).where(eq(meals.id, mealId));
      if (!m) throw new ServiceError("Meal not found.", "not_found");
      before = { name: m.name, slot: m.slot, menu: m.menu };
      // a meal on a menu keeps its slot there; moving slots happens by assigning it elsewhere
      const slot = m.menu ? m.slot : input.slot;
      await tx.update(meals).set({ name, description: input.description.trim(), slot, keepsDays: input.keepsDays, pantry: input.pantry, updatedAt: new Date() })
        .where(eq(meals.id, mealId));
    } else {
      const [m] = await tx.insert(meals).values({
        code: mealCodeFor(name, input.slot, Math.random().toString(36).slice(2, 6)), menu: null, slot: input.slot, name,
        description: input.description.trim(), keepsDays: input.keepsDays, pantry: input.pantry, sort: 1000,
      }).returning({ id: meals.id });
      mealId = m!.id;
    }

    const kept = partsIn.map((p) => p.id).filter((x): x is string => !!x);
    await tx.delete(parts).where(kept.length ? and(eq(parts.mealId, mealId), notInArray(parts.id, kept)) : eq(parts.mealId, mealId));
    for (const [i, p] of partsIn.entries()) {
      const fields = { name: p.name, category: p.category, unit: p.unit, baseQty: partBaseQty(p.ingredients.map((x) => x.qty)), sort: i, updatedAt: new Date() };
      let partId = p.id;
      if (partId) {
        const res = await tx.update(parts).set(fields).where(and(eq(parts.id, partId), eq(parts.mealId, mealId))).returning({ id: parts.id });
        if (!res.length) partId = null;
      }
      if (!partId) {
        const [row] = await tx.insert(parts).values({ mealId, ...fields }).returning({ id: parts.id });
        partId = row!.id;
      }
      await tx.delete(partIngredients).where(eq(partIngredients.partId, partId));
      const merged = new Map<string, number>();
      for (const x of p.ingredients) merged.set(x.ingredientId, (merged.get(x.ingredientId) ?? 0) + x.qty);
      await tx.insert(partIngredients).values([...merged].map(([ingredientId, qty]) => ({ partId: partId!, ingredientId, qty: Math.round(qty * 10) / 10 })));
    }

    await recomputePortionsRaw(tx, actorUserId(ctx.actor));
    const data = await loadMenuData(tx);
    const saved = data.mealList.find((m) => m.id === mealId)!;
    await writeAudit(tx, ctx.actor, {
      action: input.id ? "meal.update" : "meal.create", entity: "meals", entityId: mealId, before,
      after: { name, slot: saved.slot, parts: saved.parts.map((p) => `${p.name} ${p.baseQty}${p.unit === "g" ? "g" : " pc"}`), base: roundMacros(baseMealMacros(saved, data.ingredients)) },
    });
    return { id: mealId };
  });
}

/** Put a meal in a menu's slot; the meal that was there goes back to the library. Portions are recomputed. */
export async function assignMeal(ctx: Ctx, input: { menu: MenuCode; slot: Slot; mealId: string }) {
  assertCan(ctx.actor, "menu.write");
  if (!MENU_CODES.includes(input.menu) || !SLOTS.includes(input.slot)) throw new ServiceError("Choose a menu and a slot.");
  return ctx.db.transaction(async (tx) => {
    const [m] = await tx.select().from(meals).where(eq(meals.id, input.mealId));
    if (!m) throw new ServiceError("Meal not found.", "not_found");
    const current = await tx.select({ id: meals.id, name: meals.name }).from(meals).where(and(eq(meals.menu, input.menu), eq(meals.slot, input.slot)));
    if (current.some((c) => c.id === m.id)) return { changed: false };
    if (m.menu) throw new ServiceError(`${m.name} is already on menu ${m.menu}. Put another meal there first.`);
    const [usedBySwap] = await tx.select({ id: swapRules.id }).from(swapRules).where(eq(swapRules.toMealId, m.id)).limit(1);
    if (usedBySwap) throw new ServiceError(`${m.name} is a replacement meal for swaps, so it can't go on a menu.`);
    if (current.length) await tx.update(meals).set({ menu: null, updatedAt: new Date() }).where(inArray(meals.id, current.map((c) => c.id)));
    await tx.update(meals).set({ menu: input.menu, slot: input.slot, updatedAt: new Date() }).where(eq(meals.id, m.id));
    await recomputePortionsRaw(tx, actorUserId(ctx.actor));
    await writeAudit(tx, ctx.actor, {
      action: "menu.assign", entity: "meals", entityId: m.id,
      before: { menu: input.menu, slot: input.slot, meal: current.map((c) => c.name).join(", ") || null },
      after: { menu: input.menu, slot: input.slot, meal: m.name },
    });
    return { changed: true };
  });
}

/** Library meals that could go in a slot (same slot first). */
export async function libraryFor(ctx: Ctx, slot: Slot) {
  assertCan(ctx.actor, "menu.read");
  const targets = (await ctx.db.select({ id: swapRules.toMealId }).from(swapRules)).map((r) => r.id).filter((x): x is string => !!x);
  const rows = await ctx.db.select({ id: meals.id, name: meals.name, slot: meals.slot }).from(meals)
    .where(targets.length ? and(isNull(meals.menu), notInArray(meals.id, targets)) : isNull(meals.menu));
  return rows.sort((a, b) => Number(b.slot === slot) - Number(a.slot === slot) || a.name.localeCompare(b.name));
}
