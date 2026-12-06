// Weekly check-in forms (D716). On each client's check-in day the 09:00 job sends a form link; a day later the client
// gets one automatic reminder and the nutritionist sees them under "Not filled in" with a WhatsApp button.
// The client answers without signing in (the link carries an unguessable token that expires after 7 days).
// The nutritionist reads the answers, writes action items for the team and marks the form reviewed.
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { checkinForms, checkins, clients, user } from "@db/schema";
import type { DbOrTx } from "@db/client";
import { assertCan } from "@/server/authz";
import {
  ADHERENCE, answersSummary, attentionFlags, checkinMessage, FORM_VALID_DAYS, formState, reminderDue, REMIND_AFTER_HOURS,
  whatsappLink, type CheckinAnswers,
} from "@/domain/checkin-form";
import { checkinDue } from "@/domain/checkins";
import { displayName } from "@/domain/format";
import { addisDate } from "@/domain/time";
import { writeAudit } from "./audit";
import { actorUserId, ServiceError, type Ctx } from "./context";
import { notify, userIdsWithRoles } from "./notifications";

const HOUR = 3600_000;
type Form = typeof checkinForms.$inferSelect;

export const formPath = (token: string) => `/c/${token}`;
const formUrl = (token: string) => `${process.env.APP_URL ?? ""}${formPath(token)}`;
const newToken = () => randomBytes(24).toString("base64url");

/** Create today's form for a client (or return the one already open) and tell the client in the app / Telegram. */
async function openForm(db: DbOrTx, now: Date, c: { id: string; userId: string | null; firstName: string; isDemo: boolean }): Promise<{ form: Form; created: boolean }> {
  const today = addisDate(now);
  const since = new Date(now.getTime() - FORM_VALID_DAYS * 24 * HOUR);
  const [open] = await db.select().from(checkinForms)
    .where(and(eq(checkinForms.clientId, c.id), isNull(checkinForms.submittedAt), gte(checkinForms.sentAt, since)))
    .orderBy(desc(checkinForms.sentAt)).limit(1);
  if (open) return { form: open, created: false };
  const [row] = await db.insert(checkinForms).values({ clientId: c.id, dueDate: today, token: newToken(), sentAt: now, isDemo: c.isDemo })
    .onConflictDoNothing().returning();
  if (!row) {
    // already filled in today: nothing new to send
    const [same] = await db.select().from(checkinForms).where(and(eq(checkinForms.clientId, c.id), eq(checkinForms.dueDate, today)));
    return { form: same, created: false };
  }
  if (c.userId) {
    await notify(db, { userIds: [c.userId], kind: "reminder.checkin", title: "Your weekly check-in",
      body: "A few quick questions about your week. It takes 1 minute.", link: formPath(row.token), dedupeKey: `checkin-form:${row.id}` });
  }
  return { form: row, created: true };
}

/** Staff "Send check-in" button: opens a form now and returns the link plus a WhatsApp link with the message filled in. */
export async function sendCheckinForm(ctx: Ctx, clientId: string) {
  assertCan(ctx.actor, "checkinForms.send");
  const [c] = await ctx.db.select().from(clients).where(eq(clients.id, clientId));
  if (!c) throw new ServiceError("That client was not found.");
  if (c.status === "ended") throw new ServiceError("This client has ended their plan.");
  const { form } = await openForm(ctx.db, ctx.now, c);
  if (form.submittedAt) throw new ServiceError(`${c.firstName} already filled in today's check-in.`);
  const url = formUrl(form.token);
  return { url, whatsapp: whatsappLink(c.phone, checkinMessage(c.firstName, url)) };
}

/** 09:00 job: send forms to active clients whose check-in day is today. */
export async function sendDueCheckinForms(db: DbOrTx, now: Date): Promise<number> {
  const today = addisDate(now);
  const rows = await db.select().from(clients).where(and(eq(clients.status, "active"), isNotNull(clients.checkInWeekday)));
  let sent = 0;
  for (const c of rows.filter((x) => checkinDue(x, today))) if ((await openForm(db, now, c)).created) sent++;
  return sent;
}

/** 09:00 job: one reminder to clients who have not filled in their form after a day; a to-do summary to the nutritionist. */
export async function remindCheckinForms(db: DbOrTx, now: Date) {
  const since = new Date(now.getTime() - FORM_VALID_DAYS * 24 * HOUR);
  const open = await db.select({ f: checkinForms, c: clients }).from(checkinForms).innerJoin(clients, eq(clients.id, checkinForms.clientId))
    .where(and(isNull(checkinForms.submittedAt), isNull(checkinForms.remindedAt), gte(checkinForms.sentAt, since),
      lt(checkinForms.sentAt, new Date(now.getTime() - REMIND_AFTER_HOURS * HOUR))));
  let reminded = 0;
  for (const { f, c } of open) {
    if (!reminderDue(f, now)) continue;
    if (c.userId) await notify(db, { userIds: [c.userId], kind: "reminder.checkin", title: "Reminder: your weekly check-in",
      body: "You haven't filled in this week's check-in yet. It takes 1 minute.", link: formPath(f.token), dedupeKey: `checkin-form-remind:${f.id}` });
    await db.update(checkinForms).set({ remindedAt: now }).where(eq(checkinForms.id, f.id));
    reminded++;
  }
  const o = await openCounts(db, now);
  const today = addisDate(now);
  if (o.toReview + o.notFilled > 0) {
    const parts = [o.toReview ? `${o.toReview} to review` : "", o.notFilled ? `${o.notFilled} not filled in` : ""].filter(Boolean);
    await notify(db, { userIds: await userIdsWithRoles(db, ["nutritionist"]), kind: "nutrition.checkins", title: `Check-ins: ${parts.join(", ")}`,
      body: "Open Today to go through them.", link: "/staff", dedupeKey: `checkin-digest:${today}` });
  }
  return { reminded, ...o };
}

async function openCounts(db: DbOrTx, now: Date) {
  const since = new Date(now.getTime() - FORM_VALID_DAYS * 24 * HOUR);
  const rows = await db.select({ sentAt: checkinForms.sentAt, submittedAt: checkinForms.submittedAt, reviewedAt: checkinForms.reviewedAt })
    .from(checkinForms).where(and(isNull(checkinForms.reviewedAt), sql`(${checkinForms.submittedAt} is not null or ${checkinForms.sentAt} >= ${since.toISOString()})`));
  const states = rows.map((r) => formState(r, now));
  return { toReview: states.filter((s) => s === "to_review").length, notFilled: states.filter((s) => s === "not_filled").length };
}

/** What the nutritionist's Today list and Check-ins screen show. */
export async function checkinFormsOverview(ctx: Ctx) {
  assertCan(ctx.actor, "checkins.read");
  const since = new Date(ctx.now.getTime() - FORM_VALID_DAYS * 24 * HOUR);
  const rows = await ctx.db.select({ f: checkinForms, firstName: clients.firstName, lastName: clients.lastName, phone: clients.phone })
    .from(checkinForms).innerJoin(clients, eq(clients.id, checkinForms.clientId))
    .where(and(isNull(checkinForms.reviewedAt), sql`(${checkinForms.submittedAt} is not null or ${checkinForms.sentAt} >= ${since.toISOString()})`))
    .orderBy(asc(checkinForms.sentAt));
  const items = rows.map((r) => {
    const name = displayName(r.firstName, r.lastName);
    const url = formUrl(r.f.token);
    return {
      id: r.f.id, clientId: r.f.clientId, name, firstName: r.firstName, sentAt: r.f.sentAt, submittedAt: r.f.submittedAt, remindedAt: r.f.remindedAt,
      state: formState(r.f, ctx.now), whatsapp: whatsappLink(r.phone, checkinMessage(r.firstName, url)),
      flags: r.f.answers ? attentionFlags(r.f.answers as CheckinAnswers) : [],
    };
  });
  return {
    toReview: items.filter((i) => i.state === "to_review"),
    notFilled: items.filter((i) => i.state === "not_filled"),
    waiting: items.filter((i) => i.state === "waiting"),
  };
}

/** One form for the review screen: answers, flags against the previous weight, and the client's recent check-ins. */
export async function checkinFormDetail(ctx: Ctx, id: string) {
  assertCan(ctx.actor, "checkins.read");
  const [r] = await ctx.db.select({ f: checkinForms, c: clients, reviewer: user.name }).from(checkinForms)
    .innerJoin(clients, eq(clients.id, checkinForms.clientId)).leftJoin(user, eq(user.id, checkinForms.reviewedBy))
    .where(eq(checkinForms.id, id));
  if (!r) throw new ServiceError("That check-in was not found.", "not_found");
  const history = await ctx.db.select().from(checkins).where(eq(checkins.clientId, r.c.id)).orderBy(desc(checkins.checkinDate), desc(checkins.createdAt)).limit(8);
  const answers = (r.f.answers as CheckinAnswers | null) ?? null;
  const prev = history.find((h) => h.id !== r.f.checkinId && h.weightG != null);
  const previousWeightKg = prev?.weightG != null ? prev.weightG / 1000 : null;
  const url = formUrl(r.f.token);
  return {
    form: r.f, client: r.c, reviewer: r.reviewer, answers, previousWeightKg, history, state: formState(r.f, ctx.now),
    flags: answers ? attentionFlags(answers, previousWeightKg) : [],
    whatsapp: whatsappLink(r.c.phone, checkinMessage(r.c.firstName, url)),
  };
}

/** Mark a form reviewed. Action items (one per line) go to owner and operations as a notification and stay on the form. */
export async function reviewCheckinForm(ctx: Ctx, input: { id: string; actionItems?: string | null }) {
  assertCan(ctx.actor, "checkinForms.review");
  const [r] = await ctx.db.select({ f: checkinForms, firstName: clients.firstName, lastName: clients.lastName }).from(checkinForms)
    .innerJoin(clients, eq(clients.id, checkinForms.clientId)).where(eq(checkinForms.id, input.id));
  if (!r) throw new ServiceError("That check-in was not found.", "not_found");
  if (!r.f.submittedAt) throw new ServiceError("The client hasn't filled this in yet.");
  if (r.f.reviewedAt) throw new ServiceError("This check-in is already reviewed.");
  const items = (input.actionItems ?? "").split("\n").map((l) => l.trim()).filter(Boolean).join("\n") || null;
  await ctx.db.update(checkinForms).set({ reviewedAt: ctx.now, reviewedBy: actorUserId(ctx.actor), actionItems: items }).where(eq(checkinForms.id, r.f.id));
  if (items) {
    const team = (await userIdsWithRoles(ctx.db, ["owner", "operations"])).filter((u) => u !== actorUserId(ctx.actor));
    await notify(ctx.db, { userIds: team, kind: "nutrition.action_items", title: `Action items: ${displayName(r.firstName, r.lastName)}`,
      body: items, link: `/staff/nutrition/checkins/${r.f.id}`, dedupeKey: `checkin-actions:${r.f.id}` });
  }
  await writeAudit(ctx.db, ctx.actor, { action: "checkin_form.review", entity: "checkin_form", entityId: r.f.id, after: { actionItems: items } });
  return { hasActions: !!items };
}

// ---- public form (no sign-in; the token is the key) ----

/** What the public form page needs. Null when the link is unknown. */
export async function formByToken(db: DbOrTx, token: string, now: Date) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const [r] = await db.select({ f: checkinForms, firstName: clients.firstName }).from(checkinForms)
    .innerJoin(clients, eq(clients.id, checkinForms.clientId)).where(eq(checkinForms.token, token));
  if (!r) return null;
  const state = r.f.submittedAt ? "submitted" : formState(r.f, now) === "expired" ? "expired" : "open";
  return { firstName: r.firstName, dueDate: r.f.dueDate, state } as const;
}

/** The client submits the form: saved as a check-in (weight, adherence, summary) and the nutritionist is told. */
export async function submitCheckinForm(db: DbOrTx, now: Date, token: string, a: CheckinAnswers) {
  const [r] = await db.select({ f: checkinForms, c: clients }).from(checkinForms).innerJoin(clients, eq(clients.id, checkinForms.clientId))
    .where(eq(checkinForms.token, token));
  if (!r) throw new ServiceError("This link doesn't work. Ask Quest Meals for a new one.");
  if (r.f.submittedAt) throw new ServiceError("You already sent this check-in. Thank you!");
  if (formState(r.f, now) === "expired") throw new ServiceError("This link has expired. Ask Quest Meals for a new one.");
  if (a.weightKg != null && (a.weightKg < 30 || a.weightKg > 250)) throw new ServiceError("Enter your weight in kg (30–250), or leave it empty.");
  const weightG = a.weightKg == null ? null : Math.round(a.weightKg * 1000);
  const [ci] = await db.insert(checkins).values({
    clientId: r.c.id, checkinDate: addisDate(now), weightG, adherencePct: ADHERENCE[a.mealsEaten], notes: answersSummary(a),
    byUserId: r.c.userId, source: "client", isDemo: r.c.isDemo,
  }).returning();
  const answers = { ...a, comment: a.comment.trim().slice(0, 1000) };
  const [done] = await db.update(checkinForms).set({ submittedAt: now, answers, checkinId: ci.id })
    .where(and(eq(checkinForms.id, r.f.id), isNull(checkinForms.submittedAt))).returning();
  if (!done) throw new ServiceError("You already sent this check-in. Thank you!");
  const flags = attentionFlags(answers);
  await notify(db, { userIds: await userIdsWithRoles(db, ["nutritionist"]), kind: "nutrition.checkin_in",
    title: `${displayName(r.c.firstName, r.c.lastName)} filled in their check-in`, body: flags.length ? flags.join(" · ") : "All looks fine.",
    link: `/staff/nutrition/checkins/${r.f.id}`, dedupeKey: `checkin-in:${r.f.id}`, telegram: "none" });
  return { ok: true };
}

/** Forms per client for the client page (latest first). */
export async function formsForClient(ctx: Ctx, clientId: string) {
  assertCan(ctx.actor, "checkins.read");
  const rows = await ctx.db.select().from(checkinForms).where(eq(checkinForms.clientId, clientId)).orderBy(desc(checkinForms.sentAt)).limit(10);
  return rows.map((f) => ({ id: f.id, sentAt: f.sentAt, state: formState(f, ctx.now), actionItems: f.actionItems }));
}

