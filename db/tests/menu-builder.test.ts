// Menu builder (D709): create and edit meals, put them on a menu; every change recomputes the size portions.
import { afterAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import type { Ctx } from "../../src/server/services/context";
import { assignMeal, mealEditorData, menuOverview, saveMeal } from "../../src/server/services/menu";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const NOW = new Date("2026-12-06T05:00:00Z");
async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}
const ctxOf = (tx: Tx, actor: Actor): Ctx => ({ db: tx, actor, now: NOW });
async function ing(tx: Tx, slug: string) {
  const [r] = await tx.select().from(s.ingredients).where(eq(s.ingredients.slug, slug));
  return r.id;
}

describe("menu builder", () => {
  it("nutritionist creates a meal, sees its sizes, edits it keeping part ids, and puts it on a menu", async () => {
    await inRollback(db, async (tx) => {
      const ctx = ctxOf(tx, await staff(tx, "nutritionist@questmeals.demo"));
      const [chicken, rice] = await Promise.all([ing(tx, "chicken-breast"), ing(tx, "rice")]);
      const { id } = await saveMeal(ctx, {
        id: null, name: "Test chicken bowl", description: "", slot: "lunch", keepsDays: 3, pantry: ["salt"],
        parts: [
          { id: null, name: "Chicken", category: "protein", unit: "g", ingredients: [{ ingredientId: chicken, qty: 150 }] },
          { id: null, name: "Rice", category: "carb", unit: "g", ingredients: [{ ingredientId: rice, qty: 120 }] },
        ],
      });
      const d = await mealEditorData(ctx, id);
      expect(d.meal!.parts.map((p) => [p.name, p.baseQty])).toEqual([["Chicken", 150], ["Rice", 120]]);
      expect(d.sizes.length).toBeGreaterThan(1); // base + sizes from the recompute
      const ids = d.meal!.parts.map((p) => p.id);

      await saveMeal(ctx, {
        id, name: "Test chicken bowl", description: "New", slot: "lunch", keepsDays: 3, pantry: [],
        parts: [{ id: ids[0]!, name: "Chicken", category: "protein", unit: "g", ingredients: [{ ingredientId: chicken, qty: 160 }] }],
      });
      const after = await mealEditorData(ctx, id);
      expect(after.meal!.parts.map((p) => [p.id, p.baseQty])).toEqual([[ids[0], 160]]);

      const [old] = await tx.select().from(s.meals).where(and(eq(s.meals.menu, "A"), eq(s.meals.slot, "lunch")));
      await assignMeal(ctx, { menu: "A", slot: "lunch", mealId: id });
      const o = await menuOverview(ctx);
      expect(o.menus.find((m) => m.menu === "A")!.slots.find((x) => x.slot === "lunch")!.meal!.id).toBe(id);
      expect(o.library.map((m) => m.id)).toContain(old.id);
      const logs = await tx.select().from(s.auditLog).where(eq(s.auditLog.entityId, id));
      expect(logs.map((l) => l.action).sort()).toEqual(["meal.create", "meal.update", "menu.assign"]);
    });
  });

  it("operations can't edit meals; a part with no ingredient is refused", async () => {
    await inRollback(db, async (tx) => {
      const ops = ctxOf(tx, await staff(tx, "nebiyou@questmeals.demo"));
      const input = { id: null, name: "X", description: "", slot: "lunch" as const, keepsDays: 3, pantry: [], parts: [{ id: null, name: "Chicken", category: "protein" as const, unit: "g" as const, ingredients: [] }] };
      await expect(saveMeal(ops, input)).rejects.toBeInstanceOf(ForbiddenError);
      const nut = ctxOf(tx, await staff(tx, "nutritionist@questmeals.demo"));
      await expect(saveMeal(nut, input)).rejects.toThrow(/ingredient/);
    });
  });
});
