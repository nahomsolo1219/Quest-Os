// Client invite links (D740): staff make a one-time link, send it on WhatsApp, and the client sets their own
// password. Staff never see or choose the password. Only a hash of the token is stored; a new link replaces the old.
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { clientInvites, clients, user } from "@db/schema";
import type { DbOrTx } from "@db/client";
import { assertCan } from "@/server/authz";
import { createClientUser } from "@/server/auth";
import { writeAudit } from "./audit";
import { ServiceError, type Ctx } from "./context";

const INVITE_DAYS = 7;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const baseUrl = () => (process.env.APP_URL || process.env.BETTER_AUTH_URL || "https://questaddis.com").replace(/\/$/, "");

/** Owner or operations: make (or replace) the client's invite link. The link is returned once and never stored. */
export async function createClientInvite(ctx: Ctx, clientId: string) {
  assertCan(ctx.actor, "clients.resetPassword");
  const [c] = await ctx.db.select().from(clients).where(eq(clients.id, clientId));
  if (!c) throw new ServiceError("Client not found.", "not_found");
  if (c.userId) throw new ServiceError("This client already has an account. Reset the password instead.");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(ctx.now.getTime() + INVITE_DAYS * 86_400_000);
  await ctx.db.insert(clientInvites).values({ clientId, tokenHash: hash(token), expiresAt, createdBy: ctx.actor.userId })
    .onConflictDoUpdate({ target: clientInvites.clientId, set: { tokenHash: hash(token), expiresAt, usedAt: null, createdBy: ctx.actor.userId, updatedAt: ctx.now } });
  await writeAudit(ctx.db, ctx.actor, { action: "client.invite", entity: "clients", entityId: clientId, after: { expiresAt: expiresAt.toISOString() } });
  return { url: `${baseUrl()}/welcome/${token}`, firstName: c.firstName, phone: c.phone, expiresAt };
}

async function findInvite(db: DbOrTx, token: string, now: Date) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [row] = await db.select({ invite: clientInvites, client: clients }).from(clientInvites)
    .innerJoin(clients, eq(clients.id, clientInvites.clientId)).where(eq(clientInvites.tokenHash, hash(token)));
  if (!row || row.invite.usedAt || row.invite.expiresAt < now || row.client.userId) return null;
  return row;
}

/** Public: who the link is for (first name and phone to sign in with), or null when it is used, expired or unknown. */
export async function invitePreview(db: DbOrTx, token: string, now: Date) {
  const row = await findInvite(db, token, now);
  return row ? { firstName: row.client.firstName, phone: row.client.phone } : null;
}

/** Public: the client sets their password; the account is created and the link stops working. */
export async function acceptClientInvite(db: DbOrTx, token: string, password: string, now: Date) {
  if (password.length < 8) throw new ServiceError("Use at least 8 characters.");
  if (password.length > 128) throw new ServiceError("That password is too long.");
  const row = await findInvite(db, token, now);
  if (!row) throw new ServiceError("This link has expired or was already used. Ask Quest Meals for a new one.", "invite_invalid");
  const c = row.client;
  const [taken] = await db.select({ id: user.id }).from(user).where(eq(user.phoneNumber, c.phone));
  if (taken) throw new ServiceError("An account already uses this phone number. Ask Quest Meals for help.", "phone_taken");
  const u = await createClientUser(db, { name: `${c.firstName} ${c.lastName}`, phone: c.phone, password, isDemo: c.isDemo });
  await db.update(clients).set({ userId: u.id }).where(eq(clients.id, c.id));
  await db.update(clientInvites).set({ usedAt: now, updatedAt: now }).where(eq(clientInvites.id, row.invite.id));
  return { phone: c.phone };
}
