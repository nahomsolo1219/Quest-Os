// Lead follow-up (D752): the owner, operations and the nutritionist log each contact with a lead; the lead's stage
// follows from the log (rules in src/domain/leads.ts). The log stays on the profile after the lead becomes a client.
import { desc, eq } from "drizzle-orm";
import { clients, leadActivities } from "@db/schema";
import { assertCan } from "@/server/authz";
import { LEAD_ACTIONS, LEAD_STAGES, nextLeadStage, type LeadAction, type LeadStage } from "@/domain/leads";
import { ServiceError, type Ctx } from "./context";

export const asLeadStage = (v: string): LeadStage => ((LEAD_STAGES as readonly string[]).includes(v) ? (v as LeadStage) : "new");

export async function logLeadActivity(ctx: Ctx, input: { clientId: string; action: LeadAction; note?: string }) {
  assertCan(ctx.actor, "leads.log");
  if (!ctx.actor) throw new ServiceError("Please sign in.");
  if (!LEAD_ACTIONS.includes(input.action)) throw new ServiceError("Choose what happened.");
  const note = input.note?.trim().slice(0, 500) || null;
  if (input.action === "note" && !note) throw new ServiceError("Write the note first.");
  const actor = ctx.actor;
  return ctx.db.transaction(async (tx) => {
    const [c] = await tx.select({ id: clients.id, leadStage: clients.leadStage }).from(clients).where(eq(clients.id, input.clientId)).for("update");
    if (!c) throw new ServiceError("Client not found.", "not_found");
    const stage = nextLeadStage(asLeadStage(c.leadStage), input.action);
    await tx.insert(leadActivities).values({ clientId: c.id, action: input.action, note, byUserId: actor.userId, byName: actor.name, createdAt: ctx.now });
    if (stage !== c.leadStage) await tx.update(clients).set({ leadStage: stage }).where(eq(clients.id, c.id));
    return { stage };
  });
}

/** A client's contact log, newest first. */
export async function leadTimeline(ctx: Ctx, clientId: string) {
  assertCan(ctx.actor, "clients.read");
  return ctx.db.select().from(leadActivities).where(eq(leadActivities.clientId, clientId)).orderBy(desc(leadActivities.createdAt)).limit(50);
}
