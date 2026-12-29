// Lead follow-up (D752): staff log each contact with a lead in one tap and the lead's stage follows from the log.
// A stage only moves forward (a missed call after the quote went out does not undo "Quote sent"); "Not interested"
// closes the lead, and any later contact reopens it.

export const LEAD_STAGES = ["new", "no_answer", "in_touch", "quote_sent", "lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const LEAD_ACTIONS = ["called_no_answer", "called_spoke", "message_sent", "quote_sent", "not_interested", "note"] as const;
export type LeadAction = (typeof LEAD_ACTIONS)[number];

export const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  new: "Not contacted", no_answer: "No answer", in_touch: "In touch", quote_sent: "Quote sent", lost: "Not interested",
};

export const LEAD_ACTION_LABEL: Record<LeadAction, string> = {
  called_no_answer: "Called, no answer", called_spoke: "Called, spoke", message_sent: "Sent a message",
  quote_sent: "Sent the quote", not_interested: "Not interested", note: "Note",
};

const RANK: Record<LeadStage, number> = { new: 0, no_answer: 1, in_touch: 2, quote_sent: 3, lost: 0 };
const TARGET: Record<LeadAction, LeadStage | null> = {
  called_no_answer: "no_answer", called_spoke: "in_touch", message_sent: "in_touch", quote_sent: "quote_sent", not_interested: "lost", note: null,
};

/** The stage after an action is logged. */
export function nextLeadStage(current: LeadStage, action: LeadAction): LeadStage {
  const target = TARGET[action];
  if (target === null) return current;
  if (target === "lost") return "lost";
  return RANK[target] > RANK[current] ? target : current === "lost" ? target : current;
}
