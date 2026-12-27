// Owner-requested bonus days (D746): free extra days of meals for a client after their plan's last day. The plan's
// end moves to cover them, then the normal "cook on these days" service puts them on the production sheet at no
// charge, with an audit entry. Safe to run again: days already on the sheet, or already past, are left alone.
import { desc, eq, sql } from "drizzle-orm";
import { clients, subscriptions, user } from "@db/schema";
import type { DbOrTx } from "@db/client";
import type { Actor } from "@/server/authz";
import { addisDate } from "@/domain/time";
import type { DateStr } from "@/domain/types";
import { writeAudit } from "./audit";
import { ServiceError } from "./context";
import { cookForClientOnDays } from "./orders";

export async function addBonusDays(db: DbOrTx, now: Date, input: { clientId: string; dates: DateStr[]; reason: string; kitchenNote?: string }): Promise<string> {
  const today = addisDate(now);
  const dates = [...new Set(input.dates)].filter((d) => d >= today).sort();
  if (dates.length === 0) return "nothing to do: the days have passed";
  const [c] = await db.select().from(clients).where(eq(clients.id, input.clientId));
  if (!c) return "nothing to do: client not in this database";
  const [o] = await db.select({ id: user.id, name: user.name }).from(user).where(sql`'owner' = any(${user.roles})`).orderBy(user.createdAt).limit(1);
  if (!o) return "skipped: no owner account";
  const actor: Actor = { userId: o.id, roles: ["owner"], clientId: null, name: o.name };
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.clientId, c.id)).orderBy(desc(subscriptions.endDate)).limit(1);
  if (!sub) return "skipped: the client has no plan";
  const last = dates[dates.length - 1]!;
  if (sub.endDate < last || sub.status === "ended") {
    await db.update(subscriptions).set({ endDate: sub.endDate < last ? last : sub.endDate, status: sub.status === "ended" ? "active" : sub.status }).where(eq(subscriptions.id, sub.id));
    if (c.status === "ended") await db.update(clients).set({ status: "active", endedAt: null }).where(eq(clients.id, c.id));
    await writeAudit(db, actor, { action: "subscription.extend", entity: "subscriptions", entityId: sub.id, before: { endDate: sub.endDate, status: sub.status }, after: { endDate: last }, reason: input.reason });
  }
  try {
    const r = await cookForClientOnDays({ db, actor, now }, { clientId: c.id, dates, reason: input.reason });
    // a lead who is now being cooked for is a client (D751)
    if (c.status === "lead") await db.update(clients).set({ status: "active" }).where(eq(clients.id, c.id));
    if (input.kitchenNote && !c.kitchenNote) {
      await db.update(clients).set({ kitchenNote: input.kitchenNote }).where(eq(clients.id, c.id));
      await writeAudit(db, actor, { action: "clients.kitchen_note", entity: "clients", entityId: c.id, after: { kitchenNote: input.kitchenNote }, reason: input.reason });
    }
    return `added ${r.dates.join(", ")} (${r.meals} meals)`;
  } catch (e) {
    if (e instanceof ServiceError) return `not added: ${e.message}`;
    throw e;
  }
}
