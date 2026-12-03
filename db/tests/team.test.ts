// Team (D701): owners add staff with a username, staff sign in with username or email, owners reset passwords
// and switch accounts off; only owners can do any of it.
import { afterAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "../schema";
import { createAuth } from "../../src/server/auth";
import { ForbiddenError, type Actor } from "../../src/server/authz";
import type { Ctx } from "../../src/server/services/context";
import { bootstrapOwner, createStaff, listStaff, resetEmailFor, resetStaffPassword, resolveStaffLoginEmail, setStaffActive, updateStaff } from "../../src/server/services/team";
import { inRollback, testDb } from "./helpers";

const { db, sql: conn } = testDb();
afterAll(() => conn.end({ timeout: 5 }));
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const NOW = new Date("2026-12-03T05:00:00Z");
async function staff(tx: Tx, email: string): Promise<Actor> {
  const [u] = await tx.select().from(s.user).where(eq(s.user.email, email));
  return { userId: u.id, roles: u.roles, clientId: null, name: u.name };
}
const ctxOf = (tx: Tx, actor: Actor | null): Ctx => ({ db: tx, actor, now: NOW });
const OWNER = "fahim@questmeals.demo";

describe("team", () => {
  it("owner adds staff with a username; they sign in with it and the password", async () => {
    await inRollback(db, async (tx) => {
      const ctx = ctxOf(tx, await staff(tx, OWNER));
      const { userId } = await createStaff(ctx, { name: "Selam Kitchen", username: " Selam.K ", roles: ["kitchen"], password: "kitchen-pass-1" });
      const [u] = await tx.select().from(s.user).where(eq(s.user.id, userId));
      expect(u.username).toBe("selam.k");
      expect(u.email).toBe("selam.k@staff.questmeals.invalid");
      const email = await resolveStaffLoginEmail(ctxOf(tx, null), "SELAM.K");
      expect(email).toBe(u.email);
      const res = await createAuth(tx as never).api.signInEmail({ body: { email: email!, password: "kitchen-pass-1" } });
      expect(res.user.id).toBe(userId);
      const list = await listStaff(ctx);
      expect(list.find((r) => r.id === userId)).toMatchObject({ username: "selam.k", email: null, banned: false });
      const [log] = await tx.select().from(s.auditLog).where(eq(s.auditLog.entityId, userId));
      expect(log.action).toBe("staff.create");
      expect(JSON.stringify(log.after)).not.toContain("kitchen-pass-1");
    });
  });

  it("email still works, clients and unknown names do not", async () => {
    await inRollback(db, async (tx) => {
      expect(await resolveStaffLoginEmail(ctxOf(tx, null), "Fahim@QuestMeals.demo")).toBe(OWNER);
      expect(await resolveStaffLoginEmail(ctxOf(tx, null), "nobody")).toBeNull();
      const [client] = await tx.select().from(s.user).where(eq(s.user.roles, ["client"])).limit(1);
      if (client) expect(await resolveStaffLoginEmail(ctxOf(tx, null), client.email)).toBeNull();
    });
  });

  it("rejects bad and taken usernames", async () => {
    await inRollback(db, async (tx) => {
      const ctx = ctxOf(tx, await staff(tx, OWNER));
      await expect(createStaff(ctx, { name: "A B", username: "a b", roles: ["kitchen"], password: "password-1" })).rejects.toThrow(/Username/);
      await createStaff(ctx, { name: "First", username: "rider1", roles: ["delivery"], password: "password-1" });
      await expect(createStaff(ctx, { name: "Second", username: "Rider1", roles: ["delivery"], password: "password-1" })).rejects.toThrow(/taken/);
      await expect(createStaff(ctx, { name: "No role", username: "norole", roles: [], password: "password-1" })).rejects.toThrow(/role/);
    });
  });

  it("reset password signs the person out and the new password works", async () => {
    await inRollback(db, async (tx) => {
      const ctx = ctxOf(tx, await staff(tx, OWNER));
      const { userId } = await createStaff(ctx, { name: "Ops Two", username: "ops2", roles: ["operations"], password: "old-password-1" });
      const a = createAuth(tx as never);
      await a.api.signInEmail({ body: { email: "ops2@staff.questmeals.invalid", password: "old-password-1" } });
      await resetStaffPassword(ctx, userId, "new-password-1");
      expect(await tx.select().from(s.session).where(eq(s.session.userId, userId))).toHaveLength(0);
      await expect(a.api.signInEmail({ body: { email: "ops2@staff.questmeals.invalid", password: "old-password-1" } })).rejects.toThrow();
      const ok = await a.api.signInEmail({ body: { email: "ops2@staff.questmeals.invalid", password: "new-password-1" } });
      expect(ok.user.id).toBe(userId);
    });
  });

  it("switching off blocks sign-in; the last owner and yourself can't be switched off", async () => {
    await inRollback(db, async (tx) => {
      const me = await staff(tx, OWNER);
      const ctx = ctxOf(tx, me);
      const { userId } = await createStaff(ctx, { name: "Temp", username: "temp1", roles: ["kitchen"], password: "password-1" });
      await setStaffActive(ctx, userId, false);
      expect(await resolveStaffLoginEmail(ctxOf(tx, null), "temp1")).toBeNull();
      await setStaffActive(ctx, userId, true);
      expect(await resolveStaffLoginEmail(ctxOf(tx, null), "temp1")).not.toBeNull();
      await expect(setStaffActive(ctx, me.userId, false)).rejects.toThrow(/own account/);
      await expect(updateStaff(ctx, me.userId, { name: me.name, username: "fahim", roles: ["operations"] })).rejects.toThrow(/owner role/);
    });
  });

  it("only owners manage the team", async () => {
    await inRollback(db, async (tx) => {
      const [ops] = await tx.select().from(s.user).where(eq(s.user.roles, ["operations", "delivery"])).limit(1);
      const [anyOps] = ops ? [ops] : await tx.select().from(s.user).limit(1);
      const actor: Actor = { userId: anyOps.id, roles: ["operations"], clientId: null, name: anyOps.name };
      await expect(listStaff(ctxOf(tx, actor))).rejects.toBeInstanceOf(ForbiddenError);
      await expect(createStaff(ctxOf(tx, actor), { name: "X Y", username: "xy1", roles: ["owner"], password: "password-1" })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(resetStaffPassword(ctxOf(tx, actor), anyOps.id, "password-1")).rejects.toBeInstanceOf(ForbiddenError);
    });
  });
});

describe("password reset by email (D702)", () => {
  it("only staff with a real email get a reset link", async () => {
    await inRollback(db, async (tx) => {
      const ctx = ctxOf(tx, await staff(tx, OWNER));
      const { userId } = await createStaff(ctx, { name: "No Mail", username: "nomail", roles: ["kitchen"], password: "password-1" });
      expect(await resetEmailFor(ctxOf(tx, null), "nomail")).toBeNull();
      await updateStaff(ctx, userId, { name: "No Mail", username: "nomail", roles: ["kitchen"], email: "Cook@Example.com" });
      expect(await resetEmailFor(ctxOf(tx, null), "nomail")).toBe("cook@example.com");
      expect(await resetEmailFor(ctxOf(tx, null), "cook@example.com")).toBe("cook@example.com");
      await updateStaff(ctx, userId, { name: "No Mail", username: "nomail", roles: ["kitchen"], email: null });
      expect(await resetEmailFor(ctxOf(tx, null), "nomail")).toBeNull();
    });
  });

  it("emails a link through Resend and the token sets a new password", async () => {
    await inRollback(db, async (tx) => {
      const ctx = ctxOf(tx, await staff(tx, OWNER));
      await createStaff(ctx, { name: "Mail Cook", username: "mailcook", email: "mailcook@example.com", roles: ["kitchen"], password: "old-password-1" });
      const sent: { to: string[]; text: string }[] = [];
      const realFetch = globalThis.fetch;
      process.env.RESEND_API_KEY = "re_test";
      globalThis.fetch = vi.fn(async (_u: unknown, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)));
        return new Response("{}", { status: 200 });
      }) as typeof fetch;
      try {
        const a = createAuth(tx as never);
        await a.api.requestPasswordReset({ body: { email: "mailcook@example.com", redirectTo: "/reset-password" } });
        expect(sent).toHaveLength(1);
        expect(sent[0].to).toEqual(["mailcook@example.com"]);
        const token = /reset-password\/([^?\s]+)/.exec(sent[0].text)?.[1];
        expect(token).toBeTruthy();
        await a.api.resetPassword({ body: { newPassword: "new-password-1", token: token! } });
        const ok = await a.api.signInEmail({ body: { email: "mailcook@example.com", password: "new-password-1" } });
        expect(ok.user.email).toBe("mailcook@example.com");
      } finally {
        globalThis.fetch = realFetch;
        delete process.env.RESEND_API_KEY;
      }
    });
  });
});

describe("first owner from Railway variables (D702)", () => {
  it("creates the owner, then on a second deploy re-activates it and sets the password", async () => {
    await inRollback(db, async (tx) => {
      const r1 = await bootstrapOwner(tx, { username: "Nahom", password: "first-password-1", name: "Nahom", email: "nahom@example.com" });
      expect(r1).toEqual({ username: "nahom", created: true });
      const [u] = await tx.select().from(s.user).where(eq(s.user.username, "nahom"));
      expect(u.roles).toEqual(["owner"]);
      await tx.update(s.user).set({ banned: true, roles: ["kitchen"] }).where(eq(s.user.id, u.id));
      const r2 = await bootstrapOwner(tx, { username: "nahom", password: "second-password-1" });
      expect(r2.created).toBe(false);
      const [u2] = await tx.select().from(s.user).where(eq(s.user.id, u.id));
      expect(u2.banned).toBe(false);
      expect(u2.roles).toContain("owner");
      expect(await resolveStaffLoginEmail(ctxOf(tx, null), "nahom")).toBe("nahom@example.com");
      const ok = await createAuth(tx as never).api.signInEmail({ body: { email: "nahom@example.com", password: "second-password-1" } });
      expect(ok.user.id).toBe(u.id);
      await expect(bootstrapOwner(tx, { username: "nahom", password: "short" })).rejects.toThrow(/10 characters/);
    });
  });
});
