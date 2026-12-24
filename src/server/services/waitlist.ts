// Pre-launch waitlist on questaddis.com: a signed-out visitor leaves their name and phone and becomes a lead.
// One client per phone: a repeat sign-up is accepted quietly and changes nothing.
import { and, count, eq, like, sql } from "drizzle-orm";
import { areas, clients } from "@db/schema";
import { can, ForbiddenError } from "@/server/authz";
import { normalizeEthiopianPhone } from "@/domain/phone";
import { goalTimeline, timelineLabel, type GoalReason } from "@/domain/nutrition";
import type { Activity, Goal, Sex } from "@/domain/types";
import { ServiceError, type Ctx } from "./context";
import { notify, userIdsWithRoles } from "./notifications";

export const WAITLIST_GOALS = ["lose", "build", "healthy"] as const;
export const WAITLIST_FASTING = ["wed_fri", "seasons", "none"] as const;

export type WaitlistInput = {
  name: string;
  phone: string;
  areaId: string | null;
  goal: (typeof WAITLIST_GOALS)[number];
  fasting: (typeof WAITLIST_FASTING)[number];
  telegram: boolean;
  source: string | null;
};

const GOAL_NOTE = { lose: "lose fat", build: "build muscle", healthy: "eat healthier" } as const;
const FASTING_NOTE = { wed_fri: "fasts Wed & Fri", seasons: "fasts Wed & Fri and fasting seasons", none: "" } as const; // the waitlist no longer asks: "none" adds nothing

const WAITLIST_PREFIX = "Waitlist (questaddis.com";

/** Returns the visitor's place on the list (1-based, by sign-up time); `already` when the phone was on file. */
export async function joinWaitlist(ctx: Ctx, input: WaitlistInput): Promise<{ already: boolean; position: number | null }> {
  if (!can(ctx.actor, "clients.createLead")) throw new ForbiddenError(undefined, "clients.createLead");
  const phone = normalizeEthiopianPhone(input.phone);
  if (!phone) throw new ServiceError("Enter an Ethiopian mobile number starting 9 or 7.", "phone_invalid");
  const [firstName, ...rest] = input.name.trim().split(/\s+/);
  if (!firstName) throw new ServiceError("Enter your name.");

  let areaId: string | null = null;
  if (input.areaId) {
    const [a] = await ctx.db.select({ id: areas.id }).from(areas).where(and(eq(areas.id, input.areaId), eq(areas.active, true)));
    areaId = a?.id ?? null;
  }

  const source = input.source?.replace(/[^\w-]/g, "").slice(0, 40) || null;
  const notes = [`${WAITLIST_PREFIX}${source ? `, ${source}` : ""})`, GOAL_NOTE[input.goal], FASTING_NOTE[input.fasting]].filter(Boolean).join(" · ");

  const [row] = await ctx.db.insert(clients).values({
    firstName,
    lastName: rest.join(" "),
    phone,
    status: "lead",
    leadSource: source === "ig" || source === "instagram" ? "instagram" : source === "ref" || source === "referral" ? "referral" : "other",
    leadNotes: notes,
    goal: input.goal === "lose" ? "lean" : input.goal === "build" ? "build" : null,
    areaId,
    telegramOptIn: input.telegram,
  }).onConflictDoNothing({ target: clients.phone }).returning({ id: clients.id, createdAt: clients.createdAt });

  const [me] = row ? [row] : await ctx.db.select({ id: clients.id, createdAt: clients.createdAt, notes: clients.leadNotes }).from(clients).where(eq(clients.phone, phone));
  let position: number | null = null;
  if (me && (row || (me as { notes?: string | null }).notes?.startsWith(WAITLIST_PREFIX))) {
    const [c] = await ctx.db.select({ n: count() }).from(clients)
      // compare in SQL: created_at has microseconds, a JS Date only milliseconds
      .where(and(like(clients.leadNotes, `${WAITLIST_PREFIX}%`), sql`${clients.createdAt} <= (select c.created_at from clients c where c.id = ${me.id})`));
    position = c?.n ?? null;
  }
  return { already: !row, position };
}

export type CalculatorLeadInput = {
  name: string;
  phone: string;
  body: { sex: Sex; age: number; weightKg: number; heightCm: number; activity: Activity; goal: Goal };
  result: { size: string; targetKcal: number };
  targetKg?: number | null;
  reason?: GoalReason | null;
};

const REASON_NOTE: Record<GoalReason, string> = { health: "to feel healthier", confidence: "to look and feel confident", event: "for an event coming up", performance: "for sport or the gym", other: "other reason" };

/**
 * The public calculator's gate (D744): the visitor leaves a name and WhatsApp number before seeing their result and
 * becomes a lead with their body details filled in. A phone already on file is left untouched (anyone can type a
 * number), but the team is still told that person used the calculator.
 */
export async function calculatorLead(ctx: Ctx, input: CalculatorLeadInput): Promise<{ already: boolean }> {
  if (!can(ctx.actor, "clients.createLead")) throw new ForbiddenError(undefined, "clients.createLead");
  const phone = normalizeEthiopianPhone(input.phone);
  if (!phone) throw new ServiceError("Enter an Ethiopian mobile number starting 9 or 7.", "phone_invalid");
  const [firstName, ...rest] = input.name.trim().split(/\s+/);
  if (!firstName) throw new ServiceError("Enter your name.");
  const b = input.body;
  const t = goalTimeline({ weightKg: b.weightKg, targetKg: input.targetKg, heightCm: b.heightCm, goal: b.goal });
  const summary = [
    `size ${input.result.size}, ${Math.round(input.result.targetKcal).toLocaleString("en-US")} kcal target, goal ${b.goal}`,
    input.targetKg ? `now ${b.weightKg} kg, wants ${input.targetKg} kg${t.kind === "ok" ? ` (${timelineLabel(t)})` : t.kind === "too_low" ? " (low for their height: talk it through)" : ""}` : "",
    input.reason ? `why: ${REASON_NOTE[input.reason]}` : "",
  ].filter(Boolean).join(" · ");
  const [row] = await ctx.db.insert(clients).values({
    firstName, lastName: rest.join(" "), phone, status: "lead", leadSource: "other",
    leadNotes: `Calculator (questaddis.com) · ${summary}`,
    sex: b.sex, age: b.age, weightG: Math.round(b.weightKg * 1000), heightCm: Math.round(b.heightCm), activity: b.activity, goal: b.goal,
  }).onConflictDoNothing({ target: clients.phone }).returning({ id: clients.id });
  const [me] = row ? [row] : await ctx.db.select({ id: clients.id }).from(clients).where(eq(clients.phone, phone));
  if (me) {
    await notify(ctx.db, {
      userIds: await userIdsWithRoles(ctx.db, ["owner", "operations", "nutritionist"]),
      kind: "calculator_lead",
      title: row ? `New lead from the website calculator: ${firstName}` : `${firstName} used the website calculator again`,
      body: `${summary}. Message them on WhatsApp with their plan details.`,
      link: `/staff/clients/${me.id}`,
      dedupeKey: `calculator_lead:${me.id}:${ctx.now.toISOString().slice(0, 10)}`,
    });
  }
  return { already: !row };
}
