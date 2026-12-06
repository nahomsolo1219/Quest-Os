// Weekly check-in forms (D716): sent on the check-in day, one reminder, public submit by token, review with action items.
import { afterAll, describe, expect, it } from "vitest";
import { and, eq, isNotNull } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import type { Ctx } from "../../src/server/services/context";
import {
  checkinFormsOverview, formByToken, remindCheckinForms, reviewCheckinForm, sendCheckinForm, sendDueCheckinForms, submitCheckinForm,
} from "../../src/server/services/checkin-forms";
import { nutritionistToday } from "../../src/server/services/nutritionist-today";
import { isoWeekday, addisDate } from "../../src/domain/time";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const NOW = new Date("2026-12-07T06:00:00Z"); // Monday 09:00 Addis
const later = (h: number) => new Date(NOW.getTime() + h * 3600_000);
async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}
const ctxOf = (tx: Tx, actor: Actor | null, now = NOW): Ctx => ({ db: tx, actor, now });
const fine = { weightKg: 69.4, mealsEaten: "most" as const, hunger: "hungry" as const, energy: 4, taste: 5, delivery: "on_time" as const, comment: "More spice please" };

async function oneActiveClient(tx: Tx) {
  const [c] = await tx.select().from(s.clients).where(and(eq(s.clients.status, "active"), isNotNull(s.clients.userId))).limit(1);
  await tx.update(s.clients).set({ checkInWeekday: isoWeekday(addisDate(NOW)) }).where(eq(s.clients.id, c.id));
  return c;
}

describe("check-in forms", () => {
  it("goes out on the check-in day once, reminds once a day later, and is filled in by token", async () => {
    await inRollback(db, async (tx) => {
      const c = await oneActiveClient(tx);
      expect(await sendDueCheckinForms(tx, NOW)).toBeGreaterThanOrEqual(1);
      expect(await sendDueCheckinForms(tx, NOW)).toBe(0); // idempotent
      const [f] = await tx.select().from(s.checkinForms).where(eq(s.checkinForms.clientId, c.id));
      expect((await formByToken(tx, f.token, NOW))?.state).toBe("open");

      expect((await remindCheckinForms(tx, later(2))).reminded).toBe(0);
      const r = await remindCheckinForms(tx, later(25));
      expect(r.reminded).toBeGreaterThanOrEqual(1);
      expect((await remindCheckinForms(tx, later(26))).reminded).toBe(0);

      await submitCheckinForm(tx, later(26), f.token, fine);
      await expect(submitCheckinForm(tx, later(27), f.token, fine)).rejects.toThrow(/already sent/);
      expect((await formByToken(tx, f.token, later(27)))?.state).toBe("submitted");
      const [ci] = await tx.select().from(s.checkins).where(and(eq(s.checkins.clientId, c.id), eq(s.checkins.weightG, 69_400)));
      expect(ci.adherencePct).toBe(75);
      expect(ci.source).toBe("client");
    });
  });

  it("expires after 7 days and rejects unknown tokens", async () => {
    await inRollback(db, async (tx) => {
      const c = await oneActiveClient(tx);
      await sendDueCheckinForms(tx, NOW);
      const [f] = await tx.select().from(s.checkinForms).where(eq(s.checkinForms.clientId, c.id));
      expect((await formByToken(tx, f.token, later(24 * 7)))?.state).toBe("expired");
      await expect(submitCheckinForm(tx, later(24 * 7), f.token, fine)).rejects.toThrow(/expired/);
      expect(await formByToken(tx, "not-a-real-token-0000000000", NOW)).toBeNull();
    });
  });

  it("the nutritionist sees it on Today, reviews it, and action items reach the team", async () => {
    await inRollback(db, async (tx) => {
      const c = await oneActiveClient(tx);
      const hana = ctxOf(tx, await staff(tx, "nutritionist@questmeals.demo"), later(5));
      const { url } = await sendCheckinForm(hana, c.id);
      const token = url.split("/c/")[1];
      await submitCheckinForm(tx, later(4), token, fine);

      const today = await nutritionistToday(hana);
      const item = today.toReview.find((x) => x.clientId === c.id)!;
      expect(item.flags).toContain("Still hungry");

      const ops = ctxOf(tx, { ...(await staff(tx, "nutritionist@questmeals.demo")), roles: ["operations"] });
      await expect(reviewCheckinForm(ops, { id: item.id, actionItems: "x" })).rejects.toBeInstanceOf(ForbiddenError);

      const before = await tx.select().from(s.notifications).where(eq(s.notifications.kind, "nutrition.action_items"));
      await reviewCheckinForm(hana, { id: item.id, actionItems: "Add berbere to her lunches\n\n" });
      const after = await tx.select().from(s.notifications).where(eq(s.notifications.kind, "nutrition.action_items"));
      expect(after.length).toBeGreaterThan(before.length);
      const [f] = await tx.select().from(s.checkinForms).where(eq(s.checkinForms.id, item.id));
      expect(f.actionItems).toBe("Add berbere to her lunches");
      expect((await checkinFormsOverview(hana)).toReview.find((x) => x.id === item.id)).toBeUndefined();
    });
  });
});
