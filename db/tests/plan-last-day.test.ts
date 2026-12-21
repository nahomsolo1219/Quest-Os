// Set a plan's last day of meals (D728): the kitchen stops cooking after it; unpaid days come off invoices.
import { afterAll, describe, expect, it } from "vitest";
import { and, eq, gt } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import { runJob } from "../../src/server/jobs";
import type { Ctx } from "../../src/server/services/context";
import { setPlanLastDay } from "../../src/server/services/subscriptions";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const at = (iso: string) => new Date(iso);
async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}

describe("setPlanLastDay", () => {
  it("removes locked days after the last day, keeps earlier ones, and the next lock does not cook past it", async () => {
    await inRollback(db, async (tx) => {
      // The test database's demo seed is anchored to October 2026: the Thursday 22 Oct lock cooks the week of 26 Oct.
      const thu = at("2026-10-22T15:00:05Z");
      const iso = (d: Date, plus: number) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + plus); return x.toISOString().slice(0, 10); };
      const mon = iso(thu, 4), tue = iso(thu, 5), LAST = iso(thu, 7), fri = iso(thu, 8); // Mon, Tue, Thu, Fri of the locked week
      await runJob(tx as never, "thursday-lock", thu);
      const [day] = await tx.select().from(s.orderDays).where(eq(s.orderDays.serviceDate, fri)).limit(1);
      expect(day, `someone is locked for ${fri} (week of ${mon})`).toBeDefined();
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const ctx: Ctx = { db: tx, actor: ops, now: at(`${tue}T07:00:00Z`) };
      const before = await tx.select().from(s.orderDays).where(eq(s.orderDays.clientId, day.clientId));
      const r = await setPlanLastDay(ctx, { clientId: day.clientId, lastDay: LAST, reason: "One-week trial" });
      expect(r.shortened).toBe(true);
      expect(r.removedDays).toBe(before.filter((d) => d.serviceDate > LAST).length);
      const left = await tx.select().from(s.orderDays).where(eq(s.orderDays.clientId, day.clientId));
      expect(left.every((d) => d.serviceDate <= LAST)).toBe(true);
      expect(left.some((d) => d.serviceDate === LAST)).toBe(true);
      expect(await tx.select().from(s.deliveryDrops).where(and(eq(s.deliveryDrops.clientId, day.clientId), gt(s.deliveryDrops.dropDate, LAST)))).toHaveLength(0);
      const [sub] = await tx.select().from(s.subscriptions).where(eq(s.subscriptions.id, (await tx.select().from(s.weeklyOrders).where(eq(s.weeklyOrders.id, day.weeklyOrderId)))[0].subscriptionId));
      expect(sub.endDate).toBe(LAST);
      const audit = await tx.select().from(s.auditLog).where(and(eq(s.auditLog.action, "subscription.last_day"), eq(s.auditLog.entityId, sub.id)));
      expect(audit).toHaveLength(1);
      // the following Thursday's lock leaves this client out of the next week
      await runJob(tx as never, "thursday-lock", at(`${LAST}T15:00:05Z`));
      const next = await tx.select().from(s.orderDays).where(and(eq(s.orderDays.clientId, day.clientId), gt(s.orderDays.serviceDate, LAST)));
      expect(next).toHaveLength(0);
    });
  });

  it("refuses a past day, needs a reason, and is owner or operations only", async () => {
    await inRollback(db, async (tx) => {
      const [sub] = await tx.select().from(s.subscriptions).where(eq(s.subscriptions.status, "active")).limit(1);
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const ctx: Ctx = { db: tx, actor: ops, now: at("2026-10-20T07:00:00Z") };
      await expect(setPlanLastDay(ctx, { clientId: sub.clientId, lastDay: "2026-10-01", reason: "x" })).rejects.toThrow(/past|before the plan/);
      await expect(setPlanLastDay(ctx, { clientId: sub.clientId, lastDay: "2026-10-25", reason: "  " })).rejects.toThrow(/why/);
      const hana = await staff(tx, "nutritionist@questmeals.demo");
      await expect(setPlanLastDay({ ...ctx, actor: hana }, { clientId: sub.clientId, lastDay: "2026-10-25", reason: "Trial" })).rejects.toBeInstanceOf(ForbiddenError);
    });
  });
});
