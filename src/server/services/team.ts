// Team (D701): owners add staff, give them a username, set roles, reset passwords and switch accounts off.
// Staff sign in with a username or an email; passwords never reach the audit log.
import { and, arrayOverlaps, asc, eq, ne } from "drizzle-orm";
import { session, user } from "@db/schema";
import { assertCan, STAFF_ROLES } from "@/server/authz";
import { createStaffUser, setUserPassword } from "@/server/auth";
import type { Role } from "@/domain/types";
import { writeAudit } from "./audit";
import { actorUserId, ServiceError, type Ctx } from "./context";

export type StaffRole = (typeof STAFF_ROLES)[number];
export const STAFF_EMAIL_DOMAIN = "staff.questmeals.invalid";
/** 3–30 characters: lowercase letters, digits, dot, dash, underscore; starts with a letter or digit. */
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export function normalizeUsername(v: string): string {
  return v.trim().toLowerCase();
}

/** Staff created with a username only get a placeholder address that never receives mail. */
export function placeholderStaffEmail(username: string): string {
  return `${username}@${STAFF_EMAIL_DOMAIN}`;
}

const isStaff = (roles: Role[]) => roles.some((r) => (STAFF_ROLES as readonly string[]).includes(r));

/**
 * The email Better Auth should check for a staff login typed as a username or an email.
 * Null when there is no such active staff account (the caller shows one generic error).
 */
export async function resolveStaffLoginEmail(ctx: Ctx, login: string): Promise<string | null> {
  const v = login.trim().toLowerCase();
  if (!v) return null;
  const [u] = await ctx.db
    .select({ email: user.email, roles: user.roles, banned: user.banned })
    .from(user)
    .where(v.includes("@") ? eq(user.email, v) : eq(user.username, v));
  if (!u || u.banned || !isStaff(u.roles)) return null;
  return u.email;
}

/**
 * Email to send a reset link to for a username or email typed on "Forgot password": active staff with a real
 * email only (not the placeholder given to username-only accounts). Null otherwise; the caller shows the same
 * message either way so nobody can probe which accounts exist.
 */
export async function resetEmailFor(ctx: Ctx, login: string): Promise<string | null> {
  const email = await resolveStaffLoginEmail(ctx, login);
  if (!email || email.endsWith(`@${STAFF_EMAIL_DOMAIN}`)) return null;
  return email;
}

export async function listStaff(ctx: Ctx) {
  assertCan(ctx.actor, "staff.manage");
  const rows = await ctx.db
    .select({ id: user.id, name: user.name, username: user.username, email: user.email, roles: user.roles, banned: user.banned, isDemo: user.isDemo })
    .from(user)
    .where(arrayOverlaps(user.roles, [...STAFF_ROLES]))
    .orderBy(asc(user.banned), asc(user.name));
  return rows.map((r) => ({ ...r, email: r.email.endsWith(`@${STAFF_EMAIL_DOMAIN}`) ? null : r.email, isMe: r.id === actorUserId(ctx.actor) }));
}

function checkRoles(roles: string[]): StaffRole[] {
  const out = [...new Set(roles)].filter((r): r is StaffRole => (STAFF_ROLES as readonly string[]).includes(r));
  if (out.length === 0) throw new ServiceError("Pick at least one role.");
  return out;
}

async function checkUsername(ctx: Ctx, username: string, exceptUserId?: string): Promise<string> {
  const u = normalizeUsername(username);
  if (!USERNAME_RE.test(u)) throw new ServiceError("Username: 3 to 30 letters or numbers (dot, dash and underscore allowed), no spaces.");
  const [taken] = await ctx.db.select({ id: user.id }).from(user)
    .where(exceptUserId ? and(eq(user.username, u), ne(user.id, exceptUserId)) : eq(user.username, u));
  if (taken) throw new ServiceError("That username is taken. Choose another.");
  return u;
}

async function checkEmail(ctx: Ctx, email: string, exceptUserId?: string): Promise<string> {
  const e = email.trim().toLowerCase();
  const [taken] = await ctx.db.select({ id: user.id }).from(user)
    .where(exceptUserId ? and(eq(user.email, e), ne(user.id, exceptUserId)) : eq(user.email, e));
  if (taken) throw new ServiceError("Another account already uses that email.");
  return e;
}

async function loadStaff(ctx: Ctx, userId: string) {
  const [u] = await ctx.db.select().from(user).where(eq(user.id, userId));
  if (!u || !isStaff(u.roles)) throw new ServiceError("Staff member not found.", "not_found");
  return u;
}

async function signOutEverywhere(ctx: Ctx, userId: string) {
  await ctx.db.delete(session).where(eq(session.userId, userId));
}

export async function createStaff(ctx: Ctx, input: { name: string; username: string; email?: string | null; roles: string[]; password: string }) {
  assertCan(ctx.actor, "staff.manage");
  const name = input.name.trim();
  if (name.length < 2) throw new ServiceError("Enter the person's name.");
  if (input.password.length < 8) throw new ServiceError("Password must be at least 8 characters.");
  const roles = checkRoles(input.roles);
  const username = await checkUsername(ctx, input.username);
  const email = input.email?.trim() ? await checkEmail(ctx, input.email) : await checkEmail(ctx, placeholderStaffEmail(username));
  const u = await createStaffUser(ctx.db, { name, email, password: input.password, roles });
  await ctx.db.update(user).set({ username }).where(eq(user.id, u.id));
  await writeAudit(ctx.db, ctx.actor, { action: "staff.create", entity: "user", entityId: u.id, after: { name, username, roles } });
  return { userId: u.id };
}

export async function updateStaff(ctx: Ctx, userId: string, input: { name: string; username: string; roles: string[]; email?: string | null }) {
  assertCan(ctx.actor, "staff.manage");
  const before = await loadStaff(ctx, userId);
  const name = input.name.trim();
  if (name.length < 2) throw new ServiceError("Enter the person's name.");
  const roles = checkRoles(input.roles);
  const username = await checkUsername(ctx, input.username, userId);
  if (userId === actorUserId(ctx.actor) && !roles.includes("owner")) throw new ServiceError("You can't remove your own owner role.");
  // keep any non-staff role (e.g. a coach who is also a client) untouched
  const kept = before.roles.filter((r) => !(STAFF_ROLES as readonly string[]).includes(r));
  // email: a real address (used for password-reset emails) or empty for a username-only account
  const email = input.email === undefined ? before.email
    : input.email?.trim() ? await checkEmail(ctx, input.email, userId) : await checkEmail(ctx, placeholderStaffEmail(username), userId);
  await ctx.db.update(user).set({ name, username, email, roles: [...roles, ...kept], updatedAt: ctx.now }).where(eq(user.id, userId));
  await writeAudit(ctx.db, ctx.actor, {
    action: "staff.update", entity: "user", entityId: userId,
    before: { name: before.name, username: before.username, email: before.email, roles: before.roles }, after: { name, username, email, roles: [...roles, ...kept] },
  });
}

/** Owner resets a staff password; the person is signed out everywhere. The audit row never contains the password. */
export async function resetStaffPassword(ctx: Ctx, userId: string, newPassword: string) {
  assertCan(ctx.actor, "staff.manage");
  if (newPassword.length < 8) throw new ServiceError("Password must be at least 8 characters.");
  await loadStaff(ctx, userId);
  await setUserPassword(ctx.db, userId, newPassword);
  if (userId !== actorUserId(ctx.actor)) await signOutEverywhere(ctx, userId);
  await writeAudit(ctx.db, ctx.actor, { action: "staff.reset_password", entity: "user", entityId: userId, after: { by: actorUserId(ctx.actor) } });
}

/** Switch a staff account off (signed out, cannot sign in) or back on. */
export async function setStaffActive(ctx: Ctx, userId: string, active: boolean) {
  assertCan(ctx.actor, "staff.manage");
  const u = await loadStaff(ctx, userId);
  if (!active && userId === actorUserId(ctx.actor)) throw new ServiceError("You can't switch off your own account.");
  if (!active && u.roles.includes("owner")) {
    const [other] = await ctx.db.select({ id: user.id }).from(user)
      .where(and(arrayOverlaps(user.roles, ["owner"]), eq(user.banned, false), ne(user.id, userId)));
    if (!other) throw new ServiceError("Keep at least one owner switched on.");
  }
  await ctx.db.update(user).set({ banned: !active, updatedAt: ctx.now }).where(eq(user.id, userId));
  if (!active) await signOutEverywhere(ctx, userId);
  await writeAudit(ctx.db, ctx.actor, { action: active ? "staff.switch_on" : "staff.switch_off", entity: "user", entityId: userId, before: { banned: u.banned }, after: { banned: !active } });
}


/**
 * First owner (D702): run by `npm run db:migrate` on every deploy when BOOTSTRAP_OWNER_USERNAME and
 * BOOTSTRAP_OWNER_PASSWORD are set on Railway. Creates that owner, or if the username exists, makes sure it is an
 * active owner and sets the password. Remove the two variables once you can sign in.
 */
export async function bootstrapOwner(db: Ctx["db"], input: { username: string; password: string; name?: string; email?: string }) {
  const username = normalizeUsername(input.username);
  if (!USERNAME_RE.test(username)) throw new Error("BOOTSTRAP_OWNER_USERNAME: 3 to 30 lowercase letters or numbers");
  if (input.password.length < 10) throw new Error("BOOTSTRAP_OWNER_PASSWORD: at least 10 characters");
  const [u] = await db.select().from(user).where(eq(user.username, username));
  if (u) {
    const roles = u.roles.includes("owner") ? u.roles : [...u.roles, "owner" as const];
    await db.update(user).set({ roles, banned: false, ...(input.email ? { email: input.email.trim().toLowerCase() } : {}) }).where(eq(user.id, u.id));
    await setUserPassword(db, u.id, input.password);
    await writeAudit(db, null, { action: "staff.bootstrap_owner", entity: "user", entityId: u.id, after: { username, existing: true } });
    return { username, created: false };
  }
  const email = (input.email?.trim() || placeholderStaffEmail(username)).toLowerCase();
  const created = await createStaffUser(db, { name: input.name?.trim() || username, email, password: input.password, roles: ["owner"] });
  await db.update(user).set({ username }).where(eq(user.id, created.id));
  await writeAudit(db, null, { action: "staff.bootstrap_owner", entity: "user", entityId: created.id, after: { username, existing: false } });
  return { username, created: true };
}
