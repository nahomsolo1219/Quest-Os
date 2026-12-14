// The first ingredient price list (D723): the owner's supplier list from about mid-November 2026,
// loaded once at deploy so quotes work. Only fills prices that are still empty; never overwrites
// a price someone entered in Settings or that came from a purchase.
import { eq, inArray } from "drizzle-orm";
import { auditLog, ingredientPrices, ingredients, settings } from "@db/schema";
import type { DbOrTx } from "@db/client";
import { SETTINGS_DEFAULTS } from "@/domain/settings";

const SOURCE = "Owner's price list, November 2026 (D723)";

/** slug -> whole birr per purchase unit (kg, litre or piece). */
export const STARTER_PRICES: Record<string, number> = {
  "chicken-breast": 1600, "lean-beef-diced": 1600, "lean-minced-beef": 1600, "tilapia-fillet": 650,
  eggs: 23, // per egg
  "greek-yogurt": 556, // 139 birr per 250 g tub
  ayib: 900, mozzarella: 950,
  "dry-beans": 245, oats: 455, rice: 300, pasta: 150,
  potatoes: 45, "sweet-potatoes": 135,
  "whole-wheat-bread": 122, // 30.43 birr per baguette, taken as 250 g until one is weighed
  injera: 32, // per piece
  cabbage: 80, carrot: 80, zucchini: 140, onion: 105, spinach: 400, tomatoes: 70, "green-peppers": 350,
  broccoli: 220, cauliflower: 200, "green-beans": 65, "habesha-gomen": 100,
  banana: 80, apple: 1400, papaya: 60,
  "cooking-oil": 346, // 1,730 birr per 5-litre jug
  cinnamon: 2500, milk: 165,
};

/** Packaging per box: 29,276 birr for 1,000 boxes plus 48,000 birr shipping. */
export const STARTER_PACKAGING_PER_BOX_BIRR = 77;

/** Fills empty ingredient prices and an unset packaging cost. Returns what it changed. */
export async function ensureStarterPrices(db: DbOrTx, now = new Date()): Promise<string[]> {
  const changed: string[] = [];
  return db.transaction(async (tx) => {
    const rows = await tx.select({ id: ingredients.id, slug: ingredients.slug, cost: ingredients.costPerUnitBirr, unit: ingredients.purchaseUnit })
      .from(ingredients).where(inArray(ingredients.slug, Object.keys(STARTER_PRICES)));
    for (const r of rows) {
      if (r.cost !== null) continue;
      const cost = STARTER_PRICES[r.slug];
      await tx.update(ingredients).set({ costPerUnitBirr: cost, updatedAt: now }).where(eq(ingredients.id, r.id));
      await tx.insert(ingredientPrices).values({ ingredientId: r.id, costPerUnitBirr: cost, source: "manual", setAt: now });
      await tx.insert(auditLog).values({ action: "price.update", entity: "ingredients", entityId: r.slug,
        before: { costPerUnitBirr: null, unit: r.unit }, after: { costPerUnitBirr: cost, unit: r.unit }, reason: SOURCE });
      changed.push(r.slug);
    }
    const [row] = await tx.select().from(settings).where(eq(settings.key, "pricing"));
    const before = { ...SETTINGS_DEFAULTS.pricing, ...((row?.value as object | undefined) ?? {}) };
    if (before.packagingPerBoxBirr === 0) {
      const after = { ...before, packagingPerBoxBirr: STARTER_PACKAGING_PER_BOX_BIRR };
      await tx.insert(settings).values({ key: "pricing", value: after as never, updatedAt: now })
        .onConflictDoUpdate({ target: settings.key, set: { value: after as never, updatedAt: now } });
      await tx.insert(auditLog).values({ action: "settings.update", entity: "settings", entityId: "pricing", before, after,
        reason: "Packaging per box: 29,276 birr for 1,000 boxes plus 48,000 birr shipping (D723)" });
      changed.push("packaging per box");
    }
    return changed;
  });
}
