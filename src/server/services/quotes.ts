// Quotes sent to clients (D722): saved when the nutritionist (or anyone on the team) sends one, shown on the client
// page and the Plan step so operations sets up exactly what was offered, and listed for follow-up when there is no answer.
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { clients, packages, quotes, subscriptions, user } from "@db/schema";
import { assertCan } from "@/server/authz";
import { displayName } from "@/domain/format";
import type { DeliveryOption } from "@/domain/types";
import { actorUserId, type Ctx } from "./context";
import { quoteDocument } from "./ops";

const HOUR = 3600_000;
/** A quote with no plan after this long shows up for follow-up… */
export const QUOTE_FOLLOW_UP_HOURS = 48;
/** …until it is this old. */
export const QUOTE_FOLLOW_UP_DAYS = 14;

export type QuoteInput = { clientId: string; packageId: string; deliveryOption: DeliveryOption; quickStart: boolean; termMonths: number };

/** Save (or refresh) the quote that was just sent. The price is worked out here, never taken from the browser. */
export async function recordQuote(ctx: Ctx, input: QuoteInput & { via: "whatsapp" | "pdf" | "copy" }) {
  assertCan(ctx.actor, "subscriptions.read");
  const q = await quoteDocument(ctx, input);
  const values = {
    clientId: input.clientId, ref: q.ref, issuedOn: q.issued, packageId: input.packageId, deliveryOption: input.deliveryOption,
    quickStart: input.quickStart, termMonths: input.termMonths, priceDayBirr: q.priceDayBirr, planPriceBirr: q.planPrice,
    via: input.via, sentBy: actorUserId(ctx.actor), sentAt: ctx.now, isDemo: q.isDemo,
  };
  await ctx.db.insert(quotes).values(values).onConflictDoUpdate({
    target: [quotes.clientId, quotes.issuedOn, quotes.packageId, quotes.deliveryOption, quotes.termMonths, quotes.quickStart],
    set: { priceDayBirr: values.priceDayBirr, planPriceBirr: values.planPriceBirr, via: values.via, sentBy: values.sentBy, sentAt: values.sentAt },
  });
  return { ref: q.ref };
}

/** Quotes sent to one client, newest first. */
export async function quotesForClient(ctx: Ctx, clientId: string) {
  assertCan(ctx.actor, "subscriptions.read");
  return ctx.db.select({
    id: quotes.id, ref: quotes.ref, packageId: quotes.packageId, sentAt: quotes.sentAt, via: quotes.via, deliveryOption: quotes.deliveryOption, quickStart: quotes.quickStart,
    termMonths: quotes.termMonths, priceDayBirr: quotes.priceDayBirr, planPriceBirr: quotes.planPriceBirr, packageName: packages.name, sentByName: user.name,
  }).from(quotes).innerJoin(packages, eq(packages.id, quotes.packageId)).leftJoin(user, eq(user.id, quotes.sentBy))
    .where(eq(quotes.clientId, clientId)).orderBy(desc(quotes.sentAt)).limit(10);
}

/** Clients who got a quote 2–14 days ago and still have no plan: the latest quote for each. */
export async function quotesToFollowUp(ctx: Ctx) {
  assertCan(ctx.actor, "subscriptions.read");
  const since = new Date(ctx.now.getTime() - QUOTE_FOLLOW_UP_DAYS * 24 * HOUR);
  const rows = await ctx.db.select({
    clientId: quotes.clientId, sentAt: quotes.sentAt, planPriceBirr: quotes.planPriceBirr, packageName: packages.name,
    firstName: clients.firstName, lastName: clients.lastName, phone: clients.phone,
  }).from(quotes).innerJoin(packages, eq(packages.id, quotes.packageId)).innerJoin(clients, eq(clients.id, quotes.clientId))
    .where(and(gte(quotes.sentAt, since), eq(clients.status, "lead"))).orderBy(desc(quotes.sentAt));
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.clientId)) latest.set(r.clientId, r);
  const ids = [...latest.keys()];
  const withPlan = ids.length ? new Set((await ctx.db.selectDistinct({ id: subscriptions.clientId }).from(subscriptions)
    .where(and(inArray(subscriptions.clientId, ids), sql`${subscriptions.status} <> 'ended'`))).map((r) => r.id)) : new Set<string>();
  const cutoff = ctx.now.getTime() - QUOTE_FOLLOW_UP_HOURS * HOUR;
  return [...latest.values()].filter((r) => !withPlan.has(r.clientId) && r.sentAt.getTime() <= cutoff).map((r) => ({
    clientId: r.clientId, name: displayName(r.firstName, r.lastName), firstName: r.firstName, phone: r.phone, packageName: r.packageName,
    planPriceBirr: r.planPriceBirr, days: Math.floor((ctx.now.getTime() - r.sentAt.getTime()) / (24 * HOUR)),
  }));
}
