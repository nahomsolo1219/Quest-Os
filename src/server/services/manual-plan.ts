// A paid week of chosen meals, set up by hand (D749). The app cannot yet sell a plan of only some meals, so until
// per-meal plans exist this puts such a client on the production sheet for the days they paid for: a plan row for
// exactly those days, the days cooked through the normal cook-on-days service, the meals they did not buy removed,
// the money they paid recorded as received and used, and a note for the kitchen. All or nothing, and safe to re-run.
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { clients, invoices, orderDays, orderMeals, packages, subscriptions, user } from "@db/schema";
import type { DbOrTx } from "@db/client";
import type { Actor } from "@/server/authz";
import { serviceDaysBetween } from "@/domain/schedule";
import { addDays, addisDate } from "@/domain/time";
import type { DateStr, Slot } from "@/domain/types";
import { writeAudit } from "./audit";
import { adjustCredit, voidInvoice } from "./billing";
import { ServiceError } from "./context";
import { cookForClientOnDays } from "./orders";
import { loadSettings } from "./settings";
import { createSubscription } from "./subscriptions";

export type PaidWeekInput = {
  clientId: string; start: DateStr; days: number; slots: Slot[];
  paidBirr: number; paymentNote: string; kitchenNote: string;
};

export async function startPaidMealsWeek(db: DbOrTx, now: Date, input: PaidWeekInput): Promise<string> {
  const schedule = (await loadSettings(db)).schedule;
  const all = Array.from({ length: input.days }, (_, i) => addDays(input.start, i));
  const last = all[all.length - 1]!;
  // a day the kitchen is closed is left out and named in the result, rather than failing the whole week
  const dates = serviceDaysBetween(input.start, last, schedule);
  const closed = all.filter((d) => !dates.includes(d));
  if (dates.length === 0) return "nothing to do: no service days in that week";
  if (last < addisDate(now)) return "nothing to do: the days have passed";
  const [c] = await db.select().from(clients).where(eq(clients.id, input.clientId));
  if (!c) return "nothing to do: client not in this database";
  const on = await db.select({ id: orderDays.id }).from(orderDays).where(and(eq(orderDays.clientId, c.id), inArray(orderDays.serviceDate, dates)));
  if (on.length) return "nothing to do: already on the production sheet";
  const [o] = await db.select({ id: user.id, name: user.name }).from(user).where(sql`'owner' = any(${user.roles})`).orderBy(user.createdAt).limit(1);
  if (!o) return "skipped: no owner account";
  const actor: Actor = { userId: o.id, roles: ["owner"], clientId: null, name: o.name };
  const [pkg] = await db.select().from(packages).where(and(eq(packages.code, "essential"), eq(packages.active, true)));
  if (!pkg) return "skipped: the Essential package is not active";
  try {
    return await db.transaction(async (tx) => {
      const ctx = { db: tx, actor, now };
      const { subscription: sub } = await createSubscription(ctx, { clientId: c.id, packageId: pkg.id, deliveryOption: "daily", billingPeriod: "weekly", termMonths: 1, start: "next_week" });
      // the plan is exactly the paid days; the invoices the app wrote for a full four-meal plan do not apply
      await tx.update(subscriptions).set({ startDate: input.start, endDate: last, status: "active", isQuickStart: false, quickStartPeriodEnd: null }).where(eq(subscriptions.id, sub.id));
      await tx.update(clients).set({ status: "active", kitchenNote: [c.kitchenNote, input.kitchenNote].filter(Boolean).join("\n") }).where(eq(clients.id, c.id));
      const issued = await tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.subscriptionId, sub.id), eq(invoices.status, "issued")));
      for (const inv of issued) await voidInvoice(tx, inv.id, "replaced by a hand-set paid week");
      const cooked = await cookForClientOnDays(ctx, { clientId: c.id, dates, reason: input.paymentNote });
      const days = await tx.select({ id: orderDays.id }).from(orderDays).where(and(eq(orderDays.clientId, c.id), inArray(orderDays.serviceDate, dates)));
      const removed = await tx.delete(orderMeals).where(and(eq(orderMeals.clientId, c.id), inArray(orderMeals.orderDayId, days.map((d) => d.id)),
        notInArray(orderMeals.slot, input.slots))).returning({ id: orderMeals.id });
      // the money: received, then used for these days, so the dashboard counts it and no credit is left over
      await adjustCredit(ctx, { clientId: c.id, amountBirr: input.paidBirr, reason: input.paymentNote });
      await adjustCredit(ctx, { clientId: c.id, amountBirr: -input.paidBirr, reason: `Used for ${input.slots.join(" and ")}, ${input.start} to ${last}` });
      await writeAudit(tx, actor, { action: "plan.paid_week", entity: "clients", entityId: c.id,
        after: { start: input.start, last, slots: input.slots, paidBirr: input.paidBirr, mealsKept: cooked.meals - removed.length, mealsRemoved: removed.length }, reason: input.paymentNote });
      return `on the sheet ${input.start} to ${last}: ${cooked.meals - removed.length} meals (${input.slots.join(" and ")}), ${input.paidBirr} birr recorded`
        + (closed.length ? `; NOT cooked (kitchen closed): ${closed.join(", ")}` : "");
    });
  } catch (e) {
    if (e instanceof ServiceError) return `not done: ${e.message}`;
    throw e;
  }
}
