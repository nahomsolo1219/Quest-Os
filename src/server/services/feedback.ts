// Client feedback (D739): a client reports a problem from the app; owner, operations, the nutritionist and the kitchen
// see it and are notified. Meal ratings that are low or carry a comment show on the same staff page.
import { and, desc, eq, gte, isNotNull, lte, or } from "drizzle-orm";
import { clientFeedback, clients, mealRatings, meals } from "@db/schema";
import { assertCan, ForbiddenError } from "@/server/authz";
import { displayName } from "@/domain/format";
import { addDays, addisDate } from "@/domain/time";
import { ServiceError, type Ctx } from "./context";
import { notify, userIdsWithRoles } from "./notifications";

export const FEEDBACK_ABOUT = ["food", "delivery", "app", "other"] as const;
export type FeedbackAbout = (typeof FEEDBACK_ABOUT)[number];
const ABOUT_LABEL: Record<FeedbackAbout, string> = { food: "Food", delivery: "Delivery", app: "App", other: "Other" };
const STAFF_PAGE = "/staff/feedback";

/** First name and last initial, the way the community shows clients. */
const shortName = (first: string, last: string) => displayName(first, last ? `${last[0]}.` : "");

export async function sendFeedback(ctx: Ctx, input: { about: FeedbackAbout; message: string }) {
  assertCan(ctx.actor, "feedback.send");
  if (!ctx.actor.clientId) throw new ForbiddenError("Only clients send this.");
  if (!FEEDBACK_ABOUT.includes(input.about)) throw new ServiceError("Choose what it is about.");
  const message = input.message.trim().slice(0, 1000);
  if (message.length < 5) throw new ServiceError("Tell us a little more about what happened.");
  const [c] = await ctx.db.select({ firstName: clients.firstName, lastName: clients.lastName }).from(clients).where(eq(clients.id, ctx.actor.clientId));
  const [row] = await ctx.db.insert(clientFeedback).values({ clientId: ctx.actor.clientId, about: input.about, message }).returning();
  await notify(ctx.db, {
    userIds: await userIdsWithRoles(ctx.db, ["owner", "operations", "nutritionist", "kitchen"]),
    kind: "client_feedback", title: `${c ? shortName(c.firstName, c.lastName) : "A client"} reported a problem (${ABOUT_LABEL[input.about]})`,
    body: message.slice(0, 240), link: STAFF_PAGE, dedupeKey: `client_feedback:${row.id}`,
  });
  return row;
}

/** The client's own reports, newest first. */
export async function myFeedback(ctx: Ctx) {
  assertCan(ctx.actor, "feedback.send");
  if (!ctx.actor.clientId) return [];
  return ctx.db.select().from(clientFeedback).where(eq(clientFeedback.clientId, ctx.actor.clientId)).orderBy(desc(clientFeedback.createdAt)).limit(20);
}

/** Staff page: reported problems (open first) and recent meal ratings that are 3 or lower or carry a comment. No phones. */
export async function listFeedback(ctx: Ctx) {
  assertCan(ctx.actor, "feedback.read");
  const today = addisDate(ctx.now);
  const [reports, ratings] = await Promise.all([
    ctx.db.select({ id: clientFeedback.id, about: clientFeedback.about, message: clientFeedback.message, status: clientFeedback.status,
      reply: clientFeedback.reply, createdAt: clientFeedback.createdAt, resolvedAt: clientFeedback.resolvedAt,
      firstName: clients.firstName, lastName: clients.lastName })
      .from(clientFeedback).innerJoin(clients, eq(clients.id, clientFeedback.clientId))
      .orderBy(clientFeedback.status, desc(clientFeedback.createdAt)).limit(100),
    ctx.db.select({ id: mealRatings.id, rating: mealRatings.rating, comment: mealRatings.comment, serviceDate: mealRatings.serviceDate,
      mealName: meals.name, firstName: clients.firstName, lastName: clients.lastName })
      .from(mealRatings).innerJoin(clients, eq(clients.id, mealRatings.clientId)).innerJoin(meals, eq(meals.id, mealRatings.mealId))
      .where(and(gte(mealRatings.serviceDate, addDays(today, -30)), or(lte(mealRatings.rating, 3), isNotNull(mealRatings.comment))))
      .orderBy(desc(mealRatings.serviceDate)).limit(100),
  ]);
  return {
    canResolve: ctx.actor.roles.some((r) => r === "owner" || r === "operations" || r === "nutritionist"),
    reports: reports.map(({ firstName, lastName, ...r }) => ({ ...r, about: r.about as FeedbackAbout, status: r.status as "open" | "resolved", name: displayName(firstName, lastName) })),
    ratings: ratings.map(({ firstName, lastName, ...r }) => ({ ...r, name: displayName(firstName, lastName) })),
  };
}

/** Owner, operations or the nutritionist close a report with a short reply the client sees. */
export async function resolveFeedback(ctx: Ctx, input: { id: string; reply: string }) {
  assertCan(ctx.actor, "feedback.resolve");
  const reply = input.reply.trim().slice(0, 500);
  if (reply.length < 3) throw new ServiceError("Write a short reply for the client.");
  const [row] = await ctx.db.update(clientFeedback).set({ status: "resolved", reply, resolvedBy: ctx.actor.userId, resolvedAt: ctx.now, updatedAt: ctx.now })
    .where(and(eq(clientFeedback.id, input.id), eq(clientFeedback.status, "open"))).returning();
  if (!row) throw new ServiceError("That report was already closed.");
  const [c] = await ctx.db.select({ userId: clients.userId }).from(clients).where(eq(clients.id, row.clientId));
  if (c?.userId) await notify(ctx.db, { userIds: [c.userId], kind: "client_feedback_reply", title: "We replied to your message", body: reply.slice(0, 240), link: "/app/help", dedupeKey: `client_feedback_reply:${row.id}` });
  return row;
}

/** Called when a client rates a meal: a rating of 2 or lower, or any comment, alerts the staff who read feedback. */
export async function alertOnRating(ctx: Ctx, r: { id: string; clientId: string; mealId: string; rating: number; comment: string | null; serviceDate: string }) {
  if (r.rating > 2 && !r.comment) return;
  const [[c], [m]] = await Promise.all([
    ctx.db.select({ firstName: clients.firstName, lastName: clients.lastName }).from(clients).where(eq(clients.id, r.clientId)),
    ctx.db.select({ name: meals.name }).from(meals).where(eq(meals.id, r.mealId)),
  ]);
  await notify(ctx.db, {
    userIds: await userIdsWithRoles(ctx.db, ["owner", "operations", "nutritionist", "kitchen"]),
    kind: "meal_rating", title: `${c ? shortName(c.firstName, c.lastName) : "A client"} rated ${m?.name ?? "a meal"} ${r.rating} of 5`,
    body: r.comment ?? "", link: STAFF_PAGE, dedupeKey: `meal_rating:${r.id}:${r.rating}:${(r.comment ?? "").length}`, telegram: "digest",
  });
}
