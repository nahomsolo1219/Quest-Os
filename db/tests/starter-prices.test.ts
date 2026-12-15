import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { ingredientPrices, ingredients, meals, partIngredients } from "@db/schema";
import { loadSettings } from "@/server/services/settings";
import { ensureFetaIsAyib, ensureStarterPrices, STARTER_PACKAGING_PER_BOX_BIRR, STARTER_PRICES } from "@/server/services/starter-prices";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));

describe("starter prices (D723)", () => {
  it("fills empty prices once and never overwrites a price that is already set", async () => {
    await inRollback(db, async (tx) => {
      await tx.update(ingredients).set({ costPerUnitBirr: null });
      await tx.update(ingredients).set({ costPerUnitBirr: 999 }).where(eq(ingredients.slug, "rice"));
      const first = await ensureStarterPrices(tx);
      expect(first).toContain("chicken-breast");
      expect(first).not.toContain("rice");
      const rows = await tx.select().from(ingredients);
      const cost = (slug: string) => rows.find((r) => r.slug === slug)?.costPerUnitBirr;
      expect(cost("rice")).toBe(999);
      expect(cost("cooking-oil")).toBe(STARTER_PRICES["cooking-oil"]);
      expect(cost("feta")).toBeNull();
      expect(cost("tuna-in-water") ?? STARTER_PRICES["tuna-in-water"]).toBe(4214);
      const chicken = rows.find((r) => r.slug === "chicken-breast")!;
      expect(await tx.select().from(ingredientPrices).where(eq(ingredientPrices.ingredientId, chicken.id))).not.toHaveLength(0);
      expect((await ensureStarterPrices(tx)).filter((c) => c !== "packaging per box")).toEqual([]);
    });
  });

  it("sets packaging only while it is still 0", async () => {
    await inRollback(db, async (tx) => {
      const before = (await loadSettings(tx)).pricing.packagingPerBoxBirr;
      await ensureStarterPrices(tx);
      expect((await loadSettings(tx)).pricing.packagingPerBoxBirr).toBe(before === 0 ? STARTER_PACKAGING_PER_BOX_BIRR : before);
    });
  });

  it("replaces feta with ayib in recipes once", async () => {
    await inRollback(db, async (tx) => {
      const first = await ensureFetaIsAyib(tx);
      expect(first.length).toBeGreaterThan(0);
      const [feta] = await tx.select().from(ingredients).where(eq(ingredients.slug, "feta"));
      expect(await tx.select().from(partIngredients).where(eq(partIngredients.ingredientId, feta.id))).toHaveLength(0);
      const named = (await tx.select().from(meals)).filter((m) => /feta/i.test(m.name + (m.description ?? "")));
      expect(named).toHaveLength(0);
      expect(await ensureFetaIsAyib(tx)).toEqual([]);
    });
  });
});
