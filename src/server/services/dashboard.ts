// Owners' dashboard (module 13): loads inputs and calls the domain KPI functions (DSH-01…06).
import { and, asc, eq, gt, gte, isNull, like, lte, sql } from "drizzle-orm";
import { accountCredits, checkins, clients, deliveryDrops, invoices, mealRatings, meals, orderDays, orderMeals, payments, purchases, subscriptions } from "@db/schema";
import { assertCan } from "@/server/authz";
import { clientsNeedingAttention, dashboardKpis, mealRatingAverages, type AttentionReason } from "@/domain/kpis";
import { addDays, addisDate, daysBetween, monthEndOf, monthStartOf, weekStartOf } from "@/domain/time";
import type { Ctx } from "./context";
import { loadSettings } from "./settings";

export async function ownerDashboard(ctx: Ctx) {
  assertCan(ctx.actor, "dashboard.read");
  const today = addisDate(ctx.now);
  const ms = monthStartOf(today);
  const me = monthEndOf(today);
  const settings = await loadSettings(ctx.db);
  const weekStart = weekStartOf(today);
  const ratingSince = addDays(today, -27);

  const [clientRows, subRows, invoiceRows, paymentRows, purchaseRows, dropRows, ratingRows, mealRows, conflictRows, lastRows] = await Promise.all([
    ctx.db.select({ id: clients.id, status: clients.status, endedAt: clients.endedAt, firstName: clients.firstName, lastName: clients.lastName }).from(clients),
    ctx.db.select().from(subscriptions),
    ctx.db.select({ clientId: invoices.clientId, amountBirr: invoices.amountBirr, status: invoices.status, createdAt: invoices.createdAt, dueAt: invoices.dueAt }).from(invoices),
    ctx.db.select({ amountBirr: payments.amountBirr, status: payments.status, confirmedAt: payments.confirmedAt }).from(payments).where(eq(payments.status, "confirmed")),
    ctx.db.select({ totalPriceBirr: purchases.totalPriceBirr, purchasedOn: purchases.purchasedOn }).from(purchases).where(and(gte(purchases.purchasedOn, ms), lte(purchases.purchasedOn, me))),
    ctx.db.select({ dropDate: deliveryDrops.dropDate, status: deliveryDrops.status, kind: deliveryDrops.kind, deliveredAt: deliveryDrops.deliveredAt })
      .from(deliveryDrops).where(and(gte(deliveryDrops.dropDate, ms), lte(deliveryDrops.dropDate, me))),
    ctx.db.select({ mealId: mealRatings.mealId, serviceDate: mealRatings.serviceDate, rating: mealRatings.rating }).from(mealRatings)
      .where(and(gte(mealRatings.serviceDate, ratingSince), lte(mealRatings.serviceDate, today))),
    ctx.db.select({ id: meals.id, name: meals.name, menu: meals.menu, slot: meals.slot }).from(meals).orderBy(asc(meals.sort)),
    ctx.db.select({ clientId: orderMeals.clientId, conflicts: orderMeals.conflicts }).from(orderMeals)
      .innerJoin(orderDays, eq(orderDays.id, orderMeals.orderDayId))
      .where(and(gte(orderDays.serviceDate, weekStart), lte(orderDays.serviceDate, addDays(weekStart, 13)), sql`exists (select 1 from unnest(${orderMeals.conflicts}) c where c not like 'Kitchen note:%')`)),
    ctx.db.select({ clientId: checkins.clientId, last: sql<string>`max(${checkins.checkinDate})::text` }).from(checkins).groupBy(checkins.clientId),
  ]);

  const kpis = dashboardKpis({
    month: today, today,
    clients: clientRows.map((c) => ({ id: c.id, status: c.status, endedAt: c.endedAt })),
    subscriptions: subRows.map((s) => ({ clientId: s.clientId, status: s.status, startDate: s.startDate, planPriceBirr: s.planPriceBirr,
      discountMonthBirr: s.discountMonthBirr, isQuickStart: s.isQuickStart })),
    invoices: invoiceRows.map((i) => ({ amountBirr: i.amountBirr, status: i.status, issuedOn: addisDate(i.createdAt) })),
    payments: paymentRows.map((p) => ({ amountBirr: p.amountBirr, status: p.status, confirmedOn: p.confirmedAt ? addisDate(p.confirmedAt) : null })),
    purchases: purchaseRows,
    drops: dropRows.map((d) => ({ ...d, kind: d.kind as "delivery" | "pickup" })),
    pricing: settings.pricing,
    schedule: settings.schedule,
  });

  const ratings = mealRatingAverages(ratingRows, today).map((r) => ({ ...r, meal: mealRows.find((m) => m.id === r.mealId) ?? null }));

  const active = clientRows.filter((c) => c.status === "active");
  const activeSince = new Map<string, string>();
  for (const s of subRows) {
    if (s.status === "cancelled") continue;
    const prev = activeSince.get(s.clientId);
    if (!prev || s.startDate < prev) activeSince.set(s.clientId, s.startDate);
  }
  const attention = clientsNeedingAttention({
    now: ctx.now, today,
    clients: active.map((c) => ({ clientId: c.id, activeSince: activeSince.get(c.id) ?? today })),
    invoices: invoiceRows.map((i) => ({ clientId: i.clientId, status: i.status, dueAt: i.dueAt })),
    currentOrderConflicts: conflictRows,
    lastCheckins: Object.fromEntries(lastRows.map((r) => [r.clientId, r.last])),
  }).map((a) => {
    const c = clientRows.find((x) => x.id === a.clientId)!;
    return { ...a, firstName: c.firstName, lastName: c.lastName };
  });

  // The plain-numbers view (D734): money that came in, who is eating, who owes, what it cost.
  const [onAccountRows, openCreditRows, owedRows, cookRows] = await Promise.all([
    // money recorded straight onto a client's account by the owner (not against one invoice) is money received too
    ctx.db.select({ amountBirr: accountCredits.amountBirr, createdAt: accountCredits.createdAt }).from(accountCredits)
      .where(and(gt(accountCredits.amountBirr, 0), like(accountCredits.reason, "Owner correction:%"))),
    ctx.db.select({ clientId: accountCredits.clientId, amountBirr: accountCredits.amountBirr }).from(accountCredits).where(isNull(accountCredits.appliedInvoiceId)),
    ctx.db.select({ id: invoices.id, clientId: invoices.clientId, amountBirr: invoices.amountBirr, dueAt: invoices.dueAt, periodStart: invoices.periodStart, periodEnd: invoices.periodEnd })
      .from(invoices).where(and(eq(invoices.status, "issued"), gt(invoices.amountBirr, 0))).orderBy(asc(invoices.dueAt)),
    ctx.db.select({ date: orderDays.serviceDate, clients: sql<number>`count(distinct ${orderDays.clientId})::int`, meals: sql<number>`count(${orderMeals.id})::int` })
      .from(orderDays).leftJoin(orderMeals, eq(orderMeals.orderDayId, orderDays.id))
      .where(and(gte(orderDays.serviceDate, today), lte(orderDays.serviceDate, addDays(today, 6)))).groupBy(orderDays.serviceDate),
  ]);
  const inMonth = (d: string) => d >= ms && d <= me;
  const received = new Map<string, number>();
  let paymentsBirr = 0, onAccountBirr = 0;
  for (const p of paymentRows) {
    const d = p.confirmedAt ? addisDate(p.confirmedAt) : null;
    if (!d || !inMonth(d)) continue;
    paymentsBirr += p.amountBirr; received.set(d, (received.get(d) ?? 0) + p.amountBirr);
  }
  for (const c of onAccountRows) {
    const d = addisDate(c.createdAt);
    if (!inMonth(d)) continue;
    onAccountBirr += c.amountBirr; received.set(d, (received.get(d) ?? 0) + c.amountBirr);
  }
  const byDay: { date: string; birr: number }[] = [];
  for (let d = ms; d <= today; d = addDays(d, 1)) byDay.push({ date: d, birr: received.get(d) ?? 0 });
  const nameOf = (id: string) => { const c = clientRows.find((x) => x.id === id); return c ? { firstName: c.firstName, lastName: c.lastName } : { firstName: "Client", lastName: "" }; };
  const owed = owedRows.map((i) => ({ ...i, ...nameOf(i.clientId), overdue: i.dueAt < ctx.now }));
  const creditOf = (id: string) => openCreditRows.filter((c) => c.clientId === id).reduce((n, c) => n + c.amountBirr, 0);
  const roster = subRows.filter((s) => ["active", "paused", "pending_payment"].includes(s.status) && s.endDate >= today).map((s) => ({
    clientId: s.clientId, ...nameOf(s.clientId), status: s.status, deliveryOption: s.deliveryOption, startDate: s.startDate, endDate: s.endDate,
    daysLeft: daysBetween(today, s.endDate) + 1, creditBirr: creditOf(s.clientId), owesBirr: owed.filter((o) => o.clientId === s.clientId).reduce((n, o) => n + o.amountBirr, 0),
  })).sort((a, b) => a.endDate.localeCompare(b.endDate));
  const cooking: { date: string; clients: number; meals: number }[] = [];
  for (let i = 0; i < 7; i++) { const d = addDays(today, i); const r = cookRows.find((x) => x.date === d); cooking.push({ date: d, clients: r?.clients ?? 0, meals: r?.meals ?? 0 }); }
  const totalIn = paymentsBirr + onAccountBirr;
  const vatRate = settings.pricing.vatRate ?? 0;
  const purchasesBirr = purchaseRows.reduce((n, p) => n + p.totalPriceBirr, 0);
  const simple = {
    moneyIn: { totalBirr: totalIn, paymentsBirr, onAccountBirr, vatBirr: Math.round(totalIn - totalIn / (1 + vatRate)), byDay },
    owed: { totalBirr: owed.reduce((n, o) => n + o.amountBirr, 0), rows: owed },
    roster, cooking,
    costs: { purchasesBirr, purchaseCount: purchaseRows.length },
  };

  return { today, monthStart: ms, kpis, ratings, attention, simple, deliveryDeadlineTime: settings.schedule.deliveryDeadlineTime };
}

export const ATTENTION_LABELS: Record<AttentionReason, string> = {
  unpaid: "Unpaid past due",
  allergy_conflict: "Allergy or dislike conflict",
  no_checkin_2w: "No check-in for 2 weeks",
};

