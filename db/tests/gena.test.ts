// Gena tsom with fish (D731): a menu for every day of the week, and the owner's "cook on these days" tool.
import { afterAll, describe, expect, it } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import { DEFAULT_SCHEDULE } from "../../src/domain/settings";
import { menuForClient } from "../../src/domain/schedule";
import { runJob } from "../../src/server/jobs";
import { ensureFastingMenu } from "../../src/server/services/fasting-menu";
import { cookForClientOnDays } from "../../src/server/services/orders";
import { createSubscription } from "../../src/server/services/subscriptions";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const at = (iso: string) => new Date(iso);
async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}

describe("Gena tsom menu", () => {
  it("gives a Gena client that weekday's Gena menu every day, fasting weekday or not", () => {
    const sch = DEFAULT_SCHEDULE;
    // 19 Oct 2026 is a Monday
    expect(["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"].map((d) => menuForClient(d, "gena_fish", sch)))
      .toEqual(["H", "I", "J", "K", "I", "J", "K"]);
    expect(menuForClient("2026-10-20", "with_fish", sch)).toBe(sch.rotation[2]);
  });

  it("the owner puts an already-paid Gena client on the sheet after the cut-off; nothing is billed", async () => {
    await inRollback(db, async (tx) => {
      await ensureFastingMenu(tx);
      expect(await ensureFastingMenu(tx)).toEqual([]); // added once
      await tx.update(s.ingredients).set({ costPerUnitBirr: sql`case when ${s.ingredients.purchaseUnit} = 'piece' then 15 else 400 end` });
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const owner = await staff(tx, "fahim@questmeals.demo");
      const [c] = await tx.insert(s.clients).values({ firstName: "Gena", lastName: "Fish", phone: "+251955000731", status: "lead", sex: "male", age: 27, weightG: 88000,
        heightCm: 188, activity: "moderate", goal: "lean", fasting: "gena_fish", allergies: ["Peanut"] }).returning();
      await tx.insert(s.nutritionProfiles).values({ clientId: c.id, bmr: 1780, tdee: 2759, suggestedKcal: 2207, suggestedSize: "M", suggestedProteinG: 158,
        suggestedCarbG: 210, suggestedFatG: 70, kcalTarget: 2100, size: "M", goal: "lean", proteinG: 158, carbG: 210, fatG: 70, provisional: true, isCurrent: true });
      const [pkg] = await tx.select().from(s.packages).where(eq(s.packages.code, "essential"));
      const q = await createSubscription({ db: tx, actor: ops, now: at("2026-10-18T07:00:00Z") }, { clientId: c.id, packageId: pkg.id, deliveryOption: "pickup", billingPeriod: "weekly", termMonths: 1, start: "quick_start" });
      const monEve = at("2026-10-19T16:00:00Z"); // Monday 19:00 Addis, after the daily cut-off
      const dates = ["2026-10-20", "2026-10-21", "2026-10-22"];
      await expect(cookForClientOnDays({ db: tx, actor: ops, now: monEve }, { clientId: c.id, dates, reason: "Paid in cash" })).rejects.toThrow(ForbiddenError);
      await expect(cookForClientOnDays({ db: tx, actor: owner, now: monEve }, { clientId: c.id, dates: ["2026-10-18"], reason: "Paid in cash" })).rejects.toThrow(/passed/);
      const r = await cookForClientOnDays({ db: tx, actor: owner, now: monEve }, { clientId: c.id, dates, reason: "Paid 15,350 in cash for the week" });
      expect(r.dates).toEqual(dates);
      expect(r.meals).toBe(12);
      const days = await tx.select().from(s.orderDays).where(eq(s.orderDays.clientId, c.id)).orderBy(s.orderDays.serviceDate);
      expect(days.map((d) => d.menu)).toEqual(["I", "J", "K"]);
      const meals = await tx.select({ date: s.orderDays.serviceDate, slot: s.orderMeals.slot, name: s.meals.name, conflicts: s.orderMeals.conflicts }).from(s.orderMeals)
        .innerJoin(s.orderDays, eq(s.orderDays.id, s.orderMeals.orderDayId)).innerJoin(s.meals, eq(s.meals.id, s.orderMeals.mealId)).where(eq(s.orderMeals.clientId, c.id));
      const dish = (date: string, slot: string) => meals.find((m) => m.date === date && m.slot === slot)?.name;
      expect(dish("2026-10-20", "breakfast")).toBe("Tofu scramble with toast");
      expect(dish("2026-10-20", "lunch")).toBe("Lemon-garlic Nile perch with rice and vegetables"); // borrowed from the fish menu
      expect(dish("2026-10-20", "dinner")).toBe("Awaze tilapia rice bowl");
      expect(dish("2026-10-21", "dinner")).toBe("Tuna and bean chili with rice");
      expect(dish("2026-10-22", "breakfast")).toBe("Ful with bread");
      expect(dish("2026-10-22", "snack")).toBe("Roasted chickpeas and papaya");
      // no peanut anywhere in the Gena dishes
      expect(meals.flatMap((m) => m.conflicts as string[]).filter((x) => /peanut/i.test(x))).toEqual([]);
      // a delivery stop exists for each day
      expect(await tx.select().from(s.deliveryDrops).where(and(eq(s.deliveryDrops.clientId, c.id), inArray(s.deliveryDrops.dropDate, dates)))).toHaveLength(3);
      // nothing to pay for those days, now or after the next locks
      const live = () => tx.select().from(s.invoices).where(and(eq(s.invoices.clientId, c.id), eq(s.invoices.kind, "adjustment")));
      expect((await live()).map((i) => [i.periodStart, i.periodEnd, i.amountBirr, i.status])).toEqual([["2026-10-20", "2026-10-22", 0, "paid"]]);
      const [qs] = await tx.select().from(s.invoices).where(eq(s.invoices.id, q.invoice.id));
      expect(qs.serviceDays).toBe(q.invoice.serviceDays - 3); // the unpaid quick start no longer asks for those days
      expect(qs.amountBirr).toBeLessThan(q.invoice.amountBirr);
      await runJob(tx as never, "thursday-lock", at("2026-10-22T15:00:05Z"));
      const billed = await tx.select().from(s.invoices).where(and(eq(s.invoices.clientId, c.id), eq(s.invoices.status, "issued")));
      expect(billed.every((i) => i.periodEnd < "2026-10-20" || i.periodStart > "2026-10-22" || i.id === q.invoice.id)).toBe(true);
      await expect(cookForClientOnDays({ db: tx, actor: owner, now: monEve }, { clientId: c.id, dates, reason: "again" })).rejects.toThrow(/already on the production sheet/);
      // bonus days after the plan's last day (D746): the plan end moves and the days are cooked free
      const { addBonusDays } = await import("../../src/server/services/bonus-days");
      const [sub0] = await tx.select().from(s.subscriptions).where(eq(s.subscriptions.clientId, c.id));
      await tx.update(s.subscriptions).set({ endDate: "2026-10-22", status: "ended" }).where(eq(s.subscriptions.id, sub0.id));
      await tx.update(s.clients).set({ status: "ended" }).where(eq(s.clients.id, c.id));
      const bonus = { clientId: c.id, dates: ["2026-10-23", "2026-10-24"], reason: "Two bonus days" };
      expect(await addBonusDays(tx, at("2026-10-22T19:30:00Z"), bonus)).toMatch(/^added 2026-10-23, 2026-10-24 \(\d+ meals\)$/);
      const [sub1] = await tx.select().from(s.subscriptions).where(eq(s.subscriptions.id, sub0.id));
      expect([sub1.endDate, sub1.status]).toEqual(["2026-10-24", "active"]);
      expect((await tx.select().from(s.orderDays).where(and(eq(s.orderDays.clientId, c.id), inArray(s.orderDays.serviceDate, bonus.dates)))).length).toBe(2);
      expect(await addBonusDays(tx, at("2026-10-22T19:40:00Z"), bonus)).toMatch(/already on the production sheet/); // safe to run again
      expect(await addBonusDays(tx, at("2026-10-27T07:00:00Z"), bonus)).toMatch(/have passed/);
      expect(await addBonusDays(tx, at("2026-10-22T19:30:00Z"), { ...bonus, clientId: "00000000-0000-4000-8000-000000000000" })).toMatch(/not in this database/);
      // a day shortly before the plan starts is allowed (served while the plan is being set up); far outside is not
      const [other] = await tx.insert(s.clients).values({ firstName: "Early", lastName: "Bird", phone: "+251955000732", status: "lead", sex: "female", age: 39, weightG: 89000,
        heightCm: 162, activity: "light", goal: "lean" }).returning();
      await tx.insert(s.nutritionProfiles).values({ clientId: other.id, bmr: 1500, tdee: 2100, suggestedKcal: 1700, suggestedSize: "S", suggestedProteinG: 120,
        suggestedCarbG: 160, suggestedFatG: 53, kcalTarget: 1600, size: "S", goal: "lean", proteinG: 120, carbG: 160, fatG: 53, provisional: true, isCurrent: true });
      const late = await createSubscription({ db: tx, actor: ops, now: monEve }, { clientId: other.id, packageId: pkg.id, deliveryOption: "pickup", billingPeriod: "weekly", termMonths: 1, start: "quick_start" });
      expect(late.subscription.startDate).toBe("2026-10-21");
      expect((await cookForClientOnDays({ db: tx, actor: owner, now: monEve }, { clientId: other.id, dates: ["2026-10-20"], reason: "Already being served" })).meals).toBe(4);
      await expect(cookForClientOnDays({ db: tx, actor: owner, now: at("2026-10-01T07:00:00Z") }, { clientId: other.id, dates: ["2026-10-02"], reason: "Too early" })).rejects.toThrow(/outside the client's plan/);
    });
  });
});

describe("a paid week of chosen meals set up by hand (D749)", () => {
  it("puts a lead on the sheet for 7 days with only breakfast and dinner, records the money, and is safe to re-run", async () => {
    const { startPaidMealsWeek } = await import("../../src/server/services/manual-plan");
    await inRollback(db, async (tx) => {
      await tx.update(s.ingredients).set({ costPerUnitBirr: sql`case when ${s.ingredients.purchaseUnit} = 'piece' then 15 else 400 end` });
      await tx.insert(s.settings).values({ key: "schedule", value: { serviceDays: [1, 2, 3, 4, 5, 6, 7] } })
        .onConflictDoUpdate({ target: s.settings.key, set: { value: sql`${s.settings.value} || '{"serviceDays":[1,2,3,4,5,6,7]}'::jsonb` } });
      // a lead with a nutrition profile and no plan, like the real client
      const [c] = await tx.insert(s.clients).values({ firstName: "Two", lastName: "Meals", phone: "+251955000749", status: "lead", sex: "male", age: 31, weightG: 103000,
        heightCm: 177, activity: "light", goal: "lean", address: "Kore" }).returning();
      await tx.insert(s.nutritionProfiles).values({ clientId: c.id, bmr: 1900, tdee: 2600, suggestedKcal: 2100, suggestedSize: "M", suggestedProteinG: 158,
        suggestedCarbG: 210, suggestedFatG: 70, kcalTarget: 2100, size: "M", goal: "lean", proteinG: 158, carbG: 210, fatG: 70, provisional: true, isCurrent: true });
      const now = at("2026-11-01T16:30:00Z"); // Sunday evening in Addis, after the 18:00 lock
      const input = { clientId: c.id, start: "2026-11-02", days: 7, slots: ["breakfast" as const, "dinner" as const], paidBirr: 11625,
        paymentNote: "Paid 11,625 by CBE transfer (ref TEST) for one week of breakfast and dinner", kitchenNote: "2 meals a day only: breakfast and dinner." };
      expect(await startPaidMealsWeek(tx, now, input)).toBe("on the sheet 2026-11-02 to 2026-11-08: 14 meals (breakfast and dinner), 11625 birr recorded");
      const days = await tx.select().from(s.orderDays).where(and(eq(s.orderDays.clientId, c.id), inArray(s.orderDays.serviceDate, ["2026-11-02", "2026-11-08"])));
      expect(days).toHaveLength(2);
      const meals = await tx.select().from(s.orderMeals).where(and(eq(s.orderMeals.clientId, c.id), inArray(s.orderMeals.orderDayId, days.map((d) => d.id))));
      expect(meals.map((m) => m.slot).sort()).toEqual(["breakfast", "breakfast", "dinner", "dinner"]);
      const subs = await tx.select().from(s.subscriptions).where(and(eq(s.subscriptions.clientId, c.id), eq(s.subscriptions.status, "active")));
      expect(subs.map((x) => [x.startDate, x.endDate])).toEqual([["2026-11-02", "2026-11-08"]]);
      const inv = await tx.select().from(s.invoices).where(eq(s.invoices.subscriptionId, subs[0].id));
      expect(inv.filter((i) => i.status === "issued")).toHaveLength(0); // nothing left asking him for money
      const credits = await tx.select().from(s.accountCredits).where(and(eq(s.accountCredits.clientId, c.id), sql`${s.accountCredits.reason} like 'Owner correction:%'`));
      expect(credits.map((k) => k.amountBirr).sort((a, b) => a - b)).toEqual([-11625, 11625]);
      const [after] = await tx.select().from(s.clients).where(eq(s.clients.id, c.id));
      expect([after.status, after.kitchenNote]).toEqual(["active", "2 meals a day only: breakfast and dinner."]);
      const drops = await tx.select().from(s.deliveryDrops).where(and(eq(s.deliveryDrops.clientId, c.id), eq(s.deliveryDrops.dropDate, "2026-11-02")));
      expect(drops.length).toBeGreaterThan(0);
      expect(await startPaidMealsWeek(tx, now, input)).toMatch(/already on the production sheet/);
    });
  });
});
