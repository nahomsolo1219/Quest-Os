// Remove lead (D707): only owners, only leads with no plan or invoice; a client-only login goes with it.
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import type { Ctx } from "../../src/server/services/context";
import { createLead, createClientAccount, removeLead } from "../../src/server/services/clients";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const NOW = new Date("2026-12-04T05:00:00Z");
async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}
const ctxOf = (tx: Tx, actor: Actor | null): Ctx => ({ db: tx, actor, now: NOW });

describe("remove lead", () => {
  it("owner removes a lead and its client-only login; the audit keeps the name", async () => {
    await inRollback(db, async (tx) => {
      const ctx = ctxOf(tx, await staff(tx, "fahim@questmeals.demo"));
      const c = await createLead(ctx, { firstName: "Test", lastName: "Lead", phone: "0911000777", source: "instagram" });
      const { userId } = await createClientAccount(ctx, c.id, "client-pass-1");
      await removeLead(ctx, c.id);
      expect(await tx.select().from(s.clients).where(eq(s.clients.id, c.id))).toHaveLength(0);
      expect(await tx.select().from(s.user).where(eq(s.user.id, userId))).toHaveLength(0);
      const logs = await tx.select().from(s.auditLog).where(eq(s.auditLog.entityId, c.id));
      const log = logs.find((l) => l.action === "client.remove_lead")!;
      expect(log.action).toBe("client.remove_lead");
      expect(JSON.stringify(log.before)).toContain("Test Lead");
    });
  });

  it("operations cannot remove; active clients cannot be removed", async () => {
    await inRollback(db, async (tx) => {
      const owner = ctxOf(tx, await staff(tx, "fahim@questmeals.demo"));
      const c = await createLead(owner, { firstName: "Op", lastName: "Test", phone: "0911000778", source: "instagram" });
      const ops = ctxOf(tx, { ...(await staff(tx, "fahim@questmeals.demo")), roles: ["operations"] });
      await expect(removeLead(ops, c.id)).rejects.toBeInstanceOf(ForbiddenError);
      const [active] = await tx.select().from(s.clients).where(eq(s.clients.status, "active")).limit(1);
      if (active) await expect(removeLead(owner, active.id)).rejects.toThrow(/Only leads/);
    });
  });
});
