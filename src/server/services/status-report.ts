// A read-only status report for named clients, written to the deploy log (D750). It changes nothing: it only reads
// plans, invoices, payments, credit and the days on the production sheet, so the owner can ask "who is paid up to when".
import { and, asc, eq, gte, ilike, inArray, isNull, or } from "drizzle-orm";
import { accountCredits, clients, invoices, orderDays, orderMeals, payments, subscriptions } from "@db/schema";
import type { DbOrTx } from "@db/client";
import type { DateStr } from "@/domain/types";

export async function clientStatusReport(db: DbOrTx, names: string[], daysFrom: DateStr): Promise<string[]> {
  const out: string[] = [];
  const found = await db.select().from(clients).where(or(...names.map((n) => ilike(clients.firstName, `${n}%`))));
  if (!found.length) return ["no such clients in this database"];
  for (const c of found) {
    out.push(`${c.firstName} ${c.lastName ?? ""} | status ${c.status}`);
    const subs = await db.select().from(subscriptions).where(eq(subscriptions.clientId, c.id)).orderBy(asc(subscriptions.startDate));
    for (const s of subs) out.push(`  plan ${s.startDate} to ${s.endDate} | ${s.status} | ${s.deliveryOption}`);
    const inv = await db.select().from(invoices).where(eq(invoices.clientId, c.id)).orderBy(asc(invoices.periodStart));
    const pays = inv.length ? await db.select().from(payments).where(inArray(payments.invoiceId, inv.map((i) => i.id))) : [];
    for (const i of inv) {
      const p = pays.filter((x) => x.invoiceId === i.id).map((x) => `${x.amountBirr} ${x.method} ${x.status} ${x.submittedAt.toISOString().slice(0, 10)}`).join("; ");
      out.push(`  invoice ${i.periodStart} to ${i.periodEnd} | ${i.serviceDays} days | ${i.amountBirr} birr (credit used ${i.creditAppliedBirr}) | ${i.status} | ${i.kind}${p ? ` | payments: ${p}` : ""}`);
    }
    const credit = await db.select().from(accountCredits).where(and(eq(accountCredits.clientId, c.id), isNull(accountCredits.appliedInvoiceId)));
    out.push(`  open credit ${credit.reduce((n, k) => n + k.amountBirr, 0)} birr`);
    const days = await db.select({ d: orderDays.serviceDate, id: orderDays.id }).from(orderDays)
      .where(and(eq(orderDays.clientId, c.id), gte(orderDays.serviceDate, daysFrom))).orderBy(asc(orderDays.serviceDate));
    const meals = days.length ? await db.select({ day: orderMeals.orderDayId }).from(orderMeals).where(inArray(orderMeals.orderDayId, days.map((d) => d.id))) : [];
    out.push(`  on the sheet since ${daysFrom}: ${days.map((d) => `${d.d.slice(5)}(${meals.filter((m) => m.day === d.id).length})`).join(" ") || "no days"}`);
  }
  return out;
}
