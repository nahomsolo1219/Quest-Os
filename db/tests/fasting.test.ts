// Fasting menu (D710): the starter menu F and the fish swap are added once; fasting clients are priced and
// ordered on menu F for Wednesday and Friday, "with fish" clients get tilapia instead of lentils.
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "../schema";
import { ensureFastingMenu } from "../../src/server/services/fasting-menu";
import { FASTING_FISH_RULE, loadClientPlanInputs } from "../../src/server/services/client-plan";
import { loadMenuData } from "../../src/server/services/menu-data";
import { loadSettings } from "../../src/server/services/settings";
import { rotationWeek } from "../../src/server/services/pricing";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));

describe("fasting menu", () => {
  it("is added once, and a second run adds nothing", async () => {
    await inRollback(db, async (tx) => {
      await ensureFastingMenu(tx);
      expect(await ensureFastingMenu(tx)).toEqual([]);
      const f = await tx.select().from(s.meals).where(eq(s.meals.menu, "F"));
      expect(f.map((m) => m.slot).sort()).toEqual(["breakfast", "dinner", "lunch", "snack"]);
      const g = await tx.select().from(s.meals).where(eq(s.meals.menu, "G"));
      expect(g.map((m) => m.slot).sort()).toEqual(["dinner", "lunch"]);
      const [rule] = await tx.select().from(s.swapRules).where(eq(s.swapRules.code, FASTING_FISH_RULE));
      expect(rule).toBeUndefined();
    });
  });

  it("fish eaters get menu F, others menu G with F's breakfast and snack; Thursday is normal", async () => {
    await inRollback(db, async (tx) => {
      await ensureFastingMenu(tx);
      const [data, settings] = await Promise.all([loadMenuData(tx), loadSettings(tx)]);
      const [c] = await tx.select().from(s.clients).limit(1);
      const weekFor = async (fasting: "with_fish" | "no_fish") => {
        await tx.update(s.clients).set({ fasting }).where(eq(s.clients.id, c.id));
        const plan = (await loadClientPlanInputs(tx, [c.id], "2026-12-07")).get(c.id)!;
        return rotationWeek(data, settings, { profile: plan.profile, swapRuleIds: plan.swapRuleIds, fasting: plan.fasting }, "2026-12-07");
      };
      const fish = await weekFor("with_fish");
      expect(fish[2]!.map((m) => m.mealCode).sort()).toEqual(["FF-breakfast", "FF-dinner", "FF-lunch", "FF-snack"]);
      expect(fish[3]!.some((m) => m.mealCode.startsWith("F"))).toBe(false);
      const tofu = await weekFor("no_fish");
      expect(tofu[4]!.map((m) => m.mealCode).sort()).toEqual(["FF-breakfast", "FF-snack", "FG-dinner", "FG-lunch"]); // Friday
    });
  });

  it("retires the untouched first draft and switches off its fish swap", async () => {
    await inRollback(db, async (tx) => {
      const [i] = await tx.select().from(s.ingredients).limit(1);
      const [m] = await tx.insert(s.meals).values({ code: "F-lunch", menu: "F", slot: "lunch", name: "Misir wot with rice and gomen", keepsDays: 3 }).returning();
      await tx.insert(s.swapRules).values({ code: FASTING_FISH_RULE, label: "x", fromKind: "ingredient", fromIngredientIds: [i.id], toIngredientId: i.id, qtyMode: "same", costMode: "zero" });
      const added = await ensureFastingMenu(tx);
      expect(added).toContain("retired F-lunch");
      expect(await tx.select().from(s.meals).where(eq(s.meals.id, m.id))).toHaveLength(0);
      const [rule] = await tx.select().from(s.swapRules).where(eq(s.swapRules.code, FASTING_FISH_RULE));
      expect(rule.active).toBe(false);
    });
  });

  it("rewrites an untouched draft with an earlier name, but never an edited one", async () => {
    await inRollback(db, async (tx) => {
      await ensureFastingMenu(tx);
      const [lunch] = await tx.select().from(s.meals).where(eq(s.meals.code, "FG-lunch"));
      await tx.update(s.meals).set({ name: "Tofu tibs with rice", updatedAt: lunch.createdAt }).where(eq(s.meals.id, lunch.id));
      const [dinner] = await tx.select().from(s.meals).where(eq(s.meals.code, "FG-dinner"));
      await tx.update(s.meals).set({ name: "Tofu bolognese pasta", updatedAt: new Date(dinner.createdAt.getTime() + 60_000) }).where(eq(s.meals.id, dinner.id));
      const added = await ensureFastingMenu(tx);
      expect(added).toContain("revised FG-lunch");
      expect(added).not.toContain("revised FG-dinner");
      const [l2] = await tx.select().from(s.meals).where(eq(s.meals.id, lunch.id));
      expect(l2.name).toBe("Garlic-ginger tofu stir-fry with rice");
    });
  });
});
