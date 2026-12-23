// Credit a client already paid is put to work (D730): a moved quick start is paid from it, staff can pay an invoice
// from it, and the owner can correct it with a reason.
import { afterAll, describe, expect, it } from "vitest";
import { and, eq, isNull, sql } from "drizzle-orm";
import * as s from "../schema";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import { runJob } from "../../src/server/jobs";
import { adjustCredit, confirmPayment, listClientCredits, payInvoiceFromCredit, submitPayment } from "../../src/server/services/billing";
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
async function openCredit(tx: Tx, clientId: string) {
  const rows = await tx.select().from(s.accountCredits).where(and(eq(s.accountCredits.clientId, clientId), isNull(s.accountCredits.appliedInvoiceId)));
  return rows.reduce((n, r) => n + r.amountBirr, 0);
}
async function lead(tx: Tx, phone: string) {
  await tx.update(s.ingredients).set({ costPerUnitBirr: sql`case when ${s.ingredients.purchaseUnit} = 'piece' then 15 else 400 end` });
  const [c] = await tx.insert(s.clients).values({ firstName: "Paid", lastName: "Wrong", phone, status: "lead", sex: "male", age: 30, weightG: 80000,
    heightCm: 180, activity: "moderate", goal: "lean" }).returning();
  await tx.insert(s.nutritionProfiles).values({ clientId: c.id, bmr: 1780, tdee: 2759, suggestedKcal: 2207, suggestedSize: "M", suggestedProteinG: 158,
    suggestedCarbG: 210, suggestedFatG: 70, kcalTarget: 2100, size: "M", goal: "lean", proteinG: 158, carbG: 210, fatG: 70, provisional: true, isCurrent: true });
  const [pkg] = await tx.select().from(s.packages).where(eq(s.packages.code, "essential"));
  return { c, pkg };
}

describe("credit", () => {
  it("a client who paid the following week's invoice instead of the quick start is still cooked for after the quick start moves", async () => {
    await inRollback(db, async (tx) => {
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const { c, pkg } = await lead(tx, "+251955000730");
      // Tuesday 20 Oct, 20:45 Addis: after the daily lock, so the quick start is Thursday 22 Oct
      const tueEve = at("2026-10-20T17:45:00Z");
      const q = await createSubscription({ db: tx, actor: ops, now: tueEve }, { clientId: c.id, packageId: pkg.id, deliveryOption: "pickup", billingPeriod: "weekly", termMonths: 1, start: "quick_start" });
      expect(q.subscription.startDate).toBe("2026-10-22");
      const [weekly] = await tx.select().from(s.invoices).where(and(eq(s.invoices.subscriptionId, q.subscription.id), eq(s.invoices.kind, "weekly")));
      expect(weekly, "the first regular week is billed when the plan is made").toBeDefined();
      // the cash is recorded on the wrong invoice: next week's, not the quick start
      const p = await submitPayment({ db: tx, actor: ops, now: tueEve }, { invoiceId: weekly.id, method: "cash" });
      await confirmPayment({ db: tx, actor: ops, now: tueEve }, p.id);
      await runJob(tx as never, "daily-quick-start", at("2026-10-21T15:00:05Z")); // Wed: quick start unpaid, not cooked
      await runJob(tx as never, "daily-quick-start", at("2026-10-22T15:00:05Z")); // Thu: the start has passed, it moves
      const [qs] = await tx.select().from(s.invoices).where(eq(s.invoices.id, q.invoice.id));
      const [wk] = await tx.select().from(s.invoices).where(eq(s.invoices.id, weekly.id));
      expect(wk.status).toBe("void"); // covered by the moved quick start
      expect(qs.status).not.toBe("void");
      expect(qs.creditAppliedBirr).toBeGreaterThan(0);
      // nothing is lost: what he paid is on the quick start or still open credit
      expect(qs.creditAppliedBirr + (await openCredit(tx, c.id))).toBe(weekly.amountBirr);
      if (qs.amountBirr === 0) {
        expect(qs.status).toBe("paid");
        // the next lock that reaches the new start cooks for him
        const [sub] = await tx.select().from(s.subscriptions).where(eq(s.subscriptions.id, q.subscription.id));
        const lock = new Date(`${sub.startDate}T15:00:05Z`); lock.setUTCDate(lock.getUTCDate() - 1);
        await runJob(tx as never, "daily-quick-start", lock);
        const days = await tx.select().from(s.orderDays).where(eq(s.orderDays.clientId, c.id));
        expect(days.length).toBeGreaterThan(0);
      }
    });
  });

  it("staff pay an open invoice from credit; the owner corrects credit with a reason and never below zero", async () => {
    await inRollback(db, async (tx) => {
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const owner = await staff(tx, "fahim@questmeals.demo");
      const { c, pkg } = await lead(tx, "+251955000731");
      const now = at("2026-10-19T07:00:00Z");
      const q = await createSubscription({ db: tx, actor: ops, now }, { clientId: c.id, packageId: pkg.id, deliveryOption: "pickup", billingPeriod: "weekly", termMonths: 1, start: "quick_start" });
      await expect(payInvoiceFromCredit({ db: tx, actor: ops, now }, q.invoice.id)).rejects.toThrow(/no credit/);
      await expect(adjustCredit({ db: tx, actor: ops, now }, { clientId: c.id, amountBirr: 500, reason: "test" })).rejects.toThrow(ForbiddenError);
      await expect(adjustCredit({ db: tx, actor: owner, now }, { clientId: c.id, amountBirr: -1, reason: "nothing to take" })).rejects.toThrow(/only has/);
      await adjustCredit({ db: tx, actor: owner, now }, { clientId: c.id, amountBirr: 1000, reason: "Paid 1,000 more in cash than the invoice" });
      expect((await listClientCredits({ db: tx, actor: ops, now }, c.id)).balanceBirr).toBe(1000);
      const part = await payInvoiceFromCredit({ db: tx, actor: ops, now }, q.invoice.id);
      expect(part).toEqual({ appliedBirr: 1000, leftBirr: q.invoice.amountBirr - 1000 });
      expect(await openCredit(tx, c.id)).toBe(0);
      await adjustCredit({ db: tx, actor: owner, now }, { clientId: c.id, amountBirr: q.invoice.amountBirr + 300, reason: "Paid ahead" });
      const rest = await payInvoiceFromCredit({ db: tx, actor: ops, now }, q.invoice.id);
      expect(rest.leftBirr).toBe(0);
      const [inv] = await tx.select().from(s.invoices).where(eq(s.invoices.id, q.invoice.id));
      expect(inv.status).toBe("paid");
      expect(inv.creditAppliedBirr).toBe(q.invoice.amountBirr);
      const [sub] = await tx.select().from(s.subscriptions).where(eq(s.subscriptions.id, q.subscription.id));
      expect(sub.status).toBe("active");
      expect(await openCredit(tx, c.id)).toBe(1300);
      await adjustCredit({ db: tx, actor: owner, now }, { clientId: c.id, amountBirr: -1300, reason: "Used for meals served before the app" });
      expect(await openCredit(tx, c.id)).toBe(0);
      const audits = await tx.select().from(s.auditLog).where(eq(s.auditLog.entityId, c.id));
      expect(audits.filter((a) => a.action === "credit.adjust")).toHaveLength(3);
    });
  });
});

describe("leads", () => {
  it("the nutritionist can add a lead (D732); the kitchen cannot", async () => {
    const { createLead } = await import("../../src/server/services/clients");
    await inRollback(db, async (tx) => {
      const now = at("2026-10-19T07:00:00Z");
      const lead = await createLead({ db: tx, actor: await staff(tx, "nutritionist@questmeals.demo"), now }, { firstName: "From", lastName: "Nutritionist", phone: "0955000732", source: "referral" });
      expect(lead.status).toBe("lead");
      await expect(createLead({ db: tx, actor: await staff(tx, "kitchen@questmeals.demo"), now }, { firstName: "No", lastName: "Way", phone: "0955000733", source: "other" })).rejects.toThrow(ForbiddenError);
    });
  });
});

describe("client phone", () => {
  it("operations change a client's phone and their sign-in moves with it; duplicates and the nutritionist are refused (D736)", async () => {
    const { changeClientPhone, createLead, createClientAccount } = await import("../../src/server/services/clients");
    await inRollback(db, async (tx) => {
      const now = at("2026-10-19T07:00:00Z");
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const a = await createLead({ db: tx, actor: ops, now }, { firstName: "Phone", lastName: "One", phone: "0955000741", source: "other" });
      const b = await createLead({ db: tx, actor: ops, now }, { firstName: "Phone", lastName: "Two", phone: "0955000742", source: "other" });
      await createClientAccount({ db: tx, actor: ops, now }, a.id, "a-long-password");
      await expect(changeClientPhone({ db: tx, actor: await staff(tx, "nutritionist@questmeals.demo"), now }, { clientId: a.id, phone: "0955000743" })).rejects.toThrow(ForbiddenError);
      await expect(changeClientPhone({ db: tx, actor: ops, now }, { clientId: a.id, phone: "0955000742" })).rejects.toThrow(/already has this phone/);
      await expect(changeClientPhone({ db: tx, actor: ops, now }, { clientId: a.id, phone: "12345" })).rejects.toThrow(/Ethiopian mobile/);
      expect(await changeClientPhone({ db: tx, actor: ops, now }, { clientId: a.id, phone: "0955 000 743" })).toEqual({ phone: "+251955000743", changed: true });
      const [c] = await tx.select().from(s.clients).where(eq(s.clients.id, a.id));
      expect(c.phone).toBe("+251955000743");
      const [u] = await tx.select().from(s.user).where(eq(s.user.id, c.userId!));
      expect(u.phoneNumber).toBe("+251955000743");
      expect(u.email).toContain("251955000743");
      expect((await changeClientPhone({ db: tx, actor: ops, now }, { clientId: b.id, phone: "0955000742" })).changed).toBe(false);
    });
  });
});

describe("kitchen note", () => {
  it("the nutritionist saves a client's kitchen note; blank clears it (D738)", async () => {
    const { createLead, updateClient } = await import("../../src/server/services/clients");
    await inRollback(db, async (tx) => {
      const now = at("2026-10-19T07:00:00Z");
      const nutri = await staff(tx, "nutritionist@questmeals.demo");
      const a = await createLead({ db: tx, actor: nutri, now }, { firstName: "Note", lastName: "One", phone: "0955000751", source: "other" });
      await updateClient({ db: tx, actor: nutri, now }, a.id, { kitchenNote: "  Less carrot. Always pack the sauce.  " });
      expect((await tx.select().from(s.clients).where(eq(s.clients.id, a.id)))[0].kitchenNote).toBe("Less carrot. Always pack the sauce.");
      await updateClient({ db: tx, actor: nutri, now }, a.id, { kitchenNote: "  " });
      expect((await tx.select().from(s.clients).where(eq(s.clients.id, a.id)))[0].kitchenNote).toBeNull();
    });
  });
});

describe("client feedback", () => {
  it("a client reports a problem; management and the kitchen are notified and can read it; staff reply and the client sees it (D739)", async () => {
    const { sendFeedback, listFeedback, resolveFeedback, myFeedback } = await import("../../src/server/services/feedback");
    await inRollback(db, async (tx) => {
      const now = at("2026-10-19T07:00:00Z");
      const [c] = await tx.select().from(s.clients).where(sql`${s.clients.userId} is not null`).limit(1);
      const client = { userId: c.userId!, roles: ["client" as const], clientId: c.id, name: c.firstName };
      const kitchen = await staff(tx, "kitchen@questmeals.demo");
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      await expect(sendFeedback({ db: tx, actor: ops, now }, { about: "food", message: "The sauce was missing" })).rejects.toThrow(ForbiddenError);
      await expect(sendFeedback({ db: tx, actor: client, now }, { about: "food", message: "no" })).rejects.toThrow(/little more/);
      const row = await sendFeedback({ db: tx, actor: client, now }, { about: "food", message: "The sauce was missing from dinner." });
      const notes = await tx.select().from(s.notifications).where(eq(s.notifications.kind, "client_feedback"));
      expect(notes.some((n) => n.userId === kitchen.userId)).toBe(true);
      expect(notes.some((n) => n.userId === ops.userId)).toBe(true);
      const seen = await listFeedback({ db: tx, actor: kitchen, now });
      expect(seen.canResolve).toBe(false);
      expect(seen.reports[0]).toMatchObject({ message: "The sauce was missing from dinner.", status: "open" });
      expect(JSON.stringify(seen)).not.toContain(c.phone);
      await expect(resolveFeedback({ db: tx, actor: kitchen, now }, { id: row.id, reply: "Sorry, fixed." })).rejects.toThrow(ForbiddenError);
      await resolveFeedback({ db: tx, actor: ops, now }, { id: row.id, reply: "Sorry about that. The kitchen now checks sauces before packing." });
      const mine = await myFeedback({ db: tx, actor: client, now });
      expect(mine[0]).toMatchObject({ status: "resolved", reply: "Sorry about that. The kitchen now checks sauces before packing." });
      expect((await tx.select().from(s.notifications).where(eq(s.notifications.kind, "client_feedback_reply")))[0].userId).toBe(c.userId);
      await expect(listFeedback({ db: tx, actor: client, now })).rejects.toThrow(ForbiddenError);
    });
  });
});

describe("client invite link", () => {
  it("operations make a one-time link; the client sets their own password; the link then stops working (D740)", async () => {
    const { createLead } = await import("../../src/server/services/clients");
    const { createClientInvite, invitePreview, acceptClientInvite } = await import("../../src/server/services/invites");
    await inRollback(db, async (tx) => {
      const now = at("2026-10-19T07:00:00Z");
      const ops = await staff(tx, "nebiyou@questmeals.demo");
      const a = await createLead({ db: tx, actor: ops, now }, { firstName: "Invite", lastName: "One", phone: "0955000761", source: "other" });
      await expect(createClientInvite({ db: tx, actor: await staff(tx, "kitchen@questmeals.demo"), now }, a.id)).rejects.toThrow(ForbiddenError);
      const first = await createClientInvite({ db: tx, actor: ops, now }, a.id);
      const second = await createClientInvite({ db: tx, actor: ops, now }, a.id); // a new link replaces the old one
      const token = (u: string) => u.split("/welcome/")[1];
      expect(await invitePreview(tx, token(first.url), now)).toBeNull();
      expect(await invitePreview(tx, token(second.url), now)).toEqual({ firstName: "Invite", phone: "+251955000761" });
      expect(await invitePreview(tx, token(second.url), at("2026-10-27T07:00:00Z"))).toBeNull(); // 8 days later
      const stored = await tx.select().from(s.clientInvites).where(eq(s.clientInvites.clientId, a.id));
      expect(stored).toHaveLength(1);
      expect(stored[0].tokenHash).not.toContain(token(second.url));
      await expect(acceptClientInvite(tx, token(second.url), "short", now)).rejects.toThrow(/8 characters/);
      await expect(acceptClientInvite(tx, "not-a-real-token-not-a-real-token", "a-long-password", now)).rejects.toThrow(/expired or was already used/);
      expect(await acceptClientInvite(tx, token(second.url), "a-long-password", now)).toEqual({ phone: "+251955000761" });
      const [c] = await tx.select().from(s.clients).where(eq(s.clients.id, a.id));
      expect(c.userId).not.toBeNull();
      await expect(acceptClientInvite(tx, token(second.url), "another-password", now)).rejects.toThrow(/expired or was already used/);
      await expect(createClientInvite({ db: tx, actor: ops, now }, a.id)).rejects.toThrow(/already has an account/);
    });
  });
});
