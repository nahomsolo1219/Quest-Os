// The nutritionist's Today list (D717): everything she has to do, top to bottom, one button each.
// New sign-ups to call, sizes to confirm, check-ins to read, check-ins not filled in, swap requests.
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { clientSwaps, clients, consultations, nutritionProfiles } from "@db/schema";
import { assertCan, can } from "@/server/authz";
import { displayName } from "@/domain/format";
import { formatEthiopianPhone } from "@/domain/phone";
import type { Ctx } from "./context";
import { checkinFormsOverview } from "./checkin-forms";
import { loadSettings } from "./settings";
import { quotesToFollowUp } from "./quotes";

const HOUR = 3600_000;

export async function nutritionistToday(ctx: Ctx) {
  assertCan(ctx.actor, "nutrition.read");
  const settings = await loadSettings(ctx.db);
  const [open, consulted, setByPerson, provisional, swaps, forms, quoted] = await Promise.all([
    ctx.db.select({ id: clients.id, firstName: clients.firstName, lastName: clients.lastName, phone: clients.phone, status: clients.status, createdAt: clients.createdAt })
      .from(clients).where(inArray(clients.status, ["lead", "active"])).orderBy(asc(clients.createdAt)),
    ctx.db.selectDistinct({ id: consultations.clientId }).from(consultations),
    ctx.db.selectDistinct({ id: nutritionProfiles.clientId }).from(nutritionProfiles)
      .where(and(eq(nutritionProfiles.isCurrent, true), eq(nutritionProfiles.provisional, false), isNotNull(nutritionProfiles.setByUserId))),
    ctx.db.select({ p: nutritionProfiles, firstName: clients.firstName, lastName: clients.lastName }).from(nutritionProfiles)
      .innerJoin(clients, eq(clients.id, nutritionProfiles.clientId))
      .where(and(eq(nutritionProfiles.isCurrent, true), eq(nutritionProfiles.provisional, true))).orderBy(asc(nutritionProfiles.setAt)),
    ctx.db.select({ n: sql<number>`count(*)::int` }).from(clientSwaps).where(eq(clientSwaps.status, "requested")),
    checkinFormsOverview(ctx),
    can(ctx.actor, "subscriptions.read") ? quotesToFollowUp(ctx) : [],
  ]);
  const done = new Set([...consulted.map((r) => r.id), ...setByPerson.map((r) => r.id)]);
  const confirmMs = settings.schedule.quickStartConfirmHours * HOUR;
  return {
    /** signed up (or added by operations) and nobody has called them yet: no consultation, no size set by a person */
    toCall: open.filter((c) => !done.has(c.id)).map((c) => ({
      id: c.id, name: displayName(c.firstName, c.lastName), phone: c.phone, phoneLabel: c.phone ? formatEthiopianPhone(c.phone) : null,
      status: c.status, waitingHours: Math.floor((ctx.now.getTime() - c.createdAt.getTime()) / HOUR),
    })),
    toConfirm: provisional.map((r) => ({
      id: r.p.clientId, name: displayName(r.firstName, r.lastName), size: r.p.size, kcal: r.p.kcalTarget,
      hoursLeft: Math.floor((r.p.setAt.getTime() + confirmMs - ctx.now.getTime()) / HOUR),
    })),
    toReview: forms.toReview,
    notFilled: forms.notFilled,
    swapRequests: swaps[0]?.n ?? 0,
    /** got a quote 2–14 days ago and has no plan yet (D722) */
    quotesToFollowUp: quoted.map((q) => ({ ...q, phoneLabel: q.phone ? formatEthiopianPhone(q.phone) : null })),
  };
}
