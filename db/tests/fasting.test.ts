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
      const [rule] = await tx.select().from(s.swapRules).where(eq(s.swapRules.code, FASTING_FISH_RULE));
      expect(rule.fromMealCodes).toEqual(["F-lunch"]);
    });
  });

  it("fasting clients eat menu F on Wed and Fri; with fish swaps lentils for tilapia", async () => {
    await inRollback(db, async (tx) => {
      await ensureFastingMenu(tx);
      const [c] = await tx.select().from(s.clients).limit(1);
      await tx.update(s.clients).set({ fasting: "with_fish" }).where(eq(s.clients.id, c.id));
      const plan = (await loadClientPlanInputs(tx, [c.id], "2026-12-07")).get(c.id)!;
      expect(plan.fasting).toBe("with_fish");
      const [data, settings] = await Promise.all([loadMenuData(tx), loadSettings(tx)]);
      const week = rotationWeek(data, settings, { profile: plan.profile, swapRuleIds: plan.swapRuleIds, fasting: plan.fasting }, "2026-12-07");
      const wed = week[2]!; // Monday + 2
      expect(wed.map((m) => m.mealCode).sort()).toEqual(["F-breakfast", "F-dinner", "F-lunch", "F-snack"]);
      const tilapia = data.ingredientList.find((i) => i.name === "Tilapia fillet")!;
      expect(wed.find((m) => m.mealCode === "F-lunch")!.items.some((it) => it.ingredients.some((x) => x.ingredientId === tilapia.id))).toBe(true);
      expect(week[3]!.some((m) => m.mealCode.startsWith("F-"))).toBe(false); // Thursday is normal
    });
  });
});
