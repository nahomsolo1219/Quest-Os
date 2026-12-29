// Lead follow-up (D752): the contact log and the stage that follows from it.
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import { listClients } from "../../src/server/services/clients";
import { leadTimeline, logLeadActivity } from "../../src/server/services/leads";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}

describe("lead follow-up", () => {
  it("logs each contact, moves the stage, and shows on the clients list; the nutritionist can log too", async () => {
    await inRollback(db, async (tx) => {
      const now = new Date("2026-12-29T10:00:00Z");
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const nutri = await staff(tx, "nutritionist@questmeals.demo");
      const kitchen = await staff(tx, "kitchen@questmeals.demo");
      const [c] = await tx.insert(s.clients).values({ firstName: "Lead", lastName: "Tracker", phone: "+251955000752", status: "lead" }).returning();
      expect(c.leadStage).toBe("new");
      expect((await logLeadActivity({ db: tx, actor: ops, now }, { clientId: c.id, action: "called_no_answer" })).stage).toBe("no_answer");
      expect((await logLeadActivity({ db: tx, actor: nutri, now: new Date(now.getTime() + 60_000) }, { clientId: c.id, action: "quote_sent", note: " lunch and dinner " })).stage).toBe("quote_sent");
      expect((await logLeadActivity({ db: tx, actor: ops, now: new Date(now.getTime() + 120_000) }, { clientId: c.id, action: "called_no_answer" })).stage).toBe("quote_sent");
      await expect(logLeadActivity({ db: tx, actor: ops, now }, { clientId: c.id, action: "note" })).rejects.toThrow(/note/i);
      await expect(logLeadActivity({ db: tx, actor: kitchen, now }, { clientId: c.id, action: "called_spoke" })).rejects.toBeInstanceOf(ForbiddenError);
      const log = await leadTimeline({ db: tx, actor: nutri, now }, c.id);
      expect(log.map((e) => [e.action, e.note, e.byName])).toEqual([["called_no_answer", null, ops.name], ["quote_sent", "lunch and dinner", nutri.name], ["called_no_answer", null, ops.name]]);
      const row = (await listClients({ db: tx, actor: nutri, now })).find((r) => r.id === c.id)!;
      expect([row.leadStage, row.lastContact?.action]).toEqual(["quote_sent", "called_no_answer"]);
      const active = (await listClients({ db: tx, actor: nutri, now })).find((r) => r.status === "active")!;
      expect([active.leadStage, active.lastContact]).toEqual([null, null]);
    });
  });
});
