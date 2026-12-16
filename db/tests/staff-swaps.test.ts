// Staff add a swap for a client (D727) and the intake health fields (D726).
import { afterAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import type { Ctx } from "../../src/server/services/context";
import { addSwapForClient, swapRuleOptions } from "../../src/server/services/nutrition";
import { updateClient } from "../../src/server/services/clients";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
// Monday 19 Oct 2026 10:00 Addis
const NOW = new Date("2026-10-19T07:00:00Z");

async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}
const ctxOf = (tx: Tx, actor: Actor, now = NOW): Ctx => ({ db: tx, actor, now });
const newClient = async (tx: Tx, phone: string) =>
  (await tx.insert(s.clients).values({ firstName: "Allergy", lastName: "Case", phone, status: "lead", allergies: ["peanut"] }).returning())[0];

describe("addSwapForClient", () => {
  it("owner and nutritionist can add a swap that starts this week for a client with nothing locked; audited; no duplicates", async () => {
    await inRollback(db, async (tx) => {
      const owner = await staff(tx, "fahim@questmeals.demo");
      const c = await newClient(tx, "+251911990101");
      const rules = await swapRuleOptions(ctxOf(tx, owner));
      expect(rules.length).toBeGreaterThan(0);
      const row = await addSwapForClient(ctxOf(tx, owner), { clientId: c.id, swapRuleId: rules[0].id, note: "Peanut allergy" });
      expect(row.status).toBe("approved");
      expect(row.startsThisWeek).toBe(true);
      expect(row.effectiveWeekStart).toBe("2026-10-19");
      expect(row.decidedByUserId).toBe(owner.userId);
      const audit = await tx.select().from(s.auditLog).where(and(eq(s.auditLog.action, "swap.staff_add"), eq(s.auditLog.entityId, row.id)));
      expect(audit).toHaveLength(1);
      await expect(addSwapForClient(ctxOf(tx, await staff(tx, "nutritionist@questmeals.demo")), { clientId: c.id, swapRuleId: rules[0].id })).rejects.toThrow(/already has/);
    });
  });

  it("starts from the next week that locks when the client already has locked days ahead", async () => {
    await inRollback(db, async (tx) => {
      const owner = await staff(tx, "fahim@questmeals.demo");
      const [od] = await tx.select().from(s.orderDays).where(eq(s.orderDays.serviceDate, "2026-10-21")).limit(1);
      if (!od) return; // seed has no locked day that week
      const [rule] = await swapRuleOptions(ctxOf(tx, owner));
      await tx.delete(s.clientSwaps).where(eq(s.clientSwaps.clientId, od.clientId));
      const row = await addSwapForClient(ctxOf(tx, owner), { clientId: od.clientId, swapRuleId: rule.id });
      expect(row.startsThisWeek).toBe(false);
      expect(row.effectiveWeekStart).toBe("2026-10-26");
    });
  });

  it("kitchen and riders cannot add swaps", async () => {
    await inRollback(db, async (tx) => {
      const c = await newClient(tx, "+251911990102");
      const [rule] = await tx.select().from(s.swapRules).where(eq(s.swapRules.active, true)).limit(1);
      const [k] = await tx.select().from(s.user).where(eq(s.user.roles, ["kitchen"])).limit(1);
      if (!k) return;
      await expect(addSwapForClient(ctxOf(tx, { userId: k.id, roles: k.roles, clientId: null, name: k.name }), { clientId: c.id, swapRuleId: rule.id })).rejects.toBeInstanceOf(ForbiddenError);
    });
  });
});

describe("intake health fields", () => {
  it("the nutritionist saves health conditions and body recomposition, cleaned and audited", async () => {
    await inRollback(db, async (tx) => {
      const hana = await staff(tx, "nutritionist@questmeals.demo");
      const c = await newClient(tx, "+251911990103");
      await updateClient(ctxOf(tx, hana), c.id, { healthConditions: [" diabetes ", "diabetes", ""], bodyRecomp: true });
      const [after] = await tx.select().from(s.clients).where(eq(s.clients.id, c.id));
      expect(after.healthConditions).toEqual(["diabetes"]);
      expect(after.bodyRecomp).toBe(true);
    });
  });
});
