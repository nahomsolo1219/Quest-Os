// Weekly check-in form (D716): the questions, how answers map to adherence, which answers need the
// nutritionist's attention, and when a form is late. Pure: no I/O.

export const MEALS_EATEN = ["all", "most", "half", "few"] as const;
export const HUNGER = ["hungry", "right", "full"] as const;
export const DELIVERY = ["on_time", "late", "missed"] as const;
export type MealsEaten = (typeof MEALS_EATEN)[number];
export type Hunger = (typeof HUNGER)[number];
export type Delivery = (typeof DELIVERY)[number];

export type CheckinAnswers = {
  weightKg: number | null;
  mealsEaten: MealsEaten;
  hunger: Hunger;
  /** 1 (very low) to 5 (great) */
  energy: number;
  /** 1 (bad) to 5 (loved it) */
  taste: number;
  delivery: Delivery;
  /** anything to change, a meal they loved or hated, a question */
  comment: string;
};

export const MEALS_EATEN_LABEL: Record<MealsEaten, string> = { all: "All of them", most: "Most of them", half: "About half", few: "Only a few" };
export const HUNGER_LABEL: Record<Hunger, string> = { hungry: "Still hungry", right: "Just right", full: "Too much food" };
export const DELIVERY_LABEL: Record<Delivery, string> = { on_time: "On time", late: "Late", missed: "Missed a delivery" };
export const SCALE_LABEL = ["", "Very bad", "Bad", "OK", "Good", "Great"] as const;

/** Meals eaten → the adherence % stored on the check-in. */
export const ADHERENCE: Record<MealsEaten, number> = { all: 100, most: 75, half: 50, few: 25 };

/** A form link works for this long after it was sent. */
export const FORM_VALID_DAYS = 7;
/** The client gets one automatic reminder this long after the form was sent. */
export const REMIND_AFTER_HOURS = 24;

const HOUR = 3600_000;

/** Short plain-language flags for the nutritionist ("Still hungry", "Lost 2.1 kg"). Empty when everything looks fine. */
export function attentionFlags(a: CheckinAnswers, previousWeightKg: number | null = null): string[] {
  const out: string[] = [];
  if (a.mealsEaten === "half" || a.mealsEaten === "few") out.push(`Ate ${MEALS_EATEN_LABEL[a.mealsEaten].toLowerCase()} of the meals`);
  if (a.hunger !== "right") out.push(HUNGER_LABEL[a.hunger]);
  if (a.energy <= 2) out.push("Low energy");
  if (a.taste <= 2) out.push("Doesn't like the taste");
  if (a.delivery !== "on_time") out.push(`Delivery: ${DELIVERY_LABEL[a.delivery].toLowerCase()}`);
  if (a.weightKg != null && previousWeightKg != null) {
    const d = Math.round((a.weightKg - previousWeightKg) * 10) / 10;
    if (Math.abs(d) >= 1.5) out.push(`${d < 0 ? "Lost" : "Gained"} ${Math.abs(d).toFixed(1)} kg since last time`);
  }
  if (a.comment.trim()) out.push("Left a comment");
  return out;
}

/** One line for the check-in notes column. */
export function answersSummary(a: CheckinAnswers): string {
  const parts = [
    `Meals: ${MEALS_EATEN_LABEL[a.mealsEaten].toLowerCase()}`, `hunger: ${HUNGER_LABEL[a.hunger].toLowerCase()}`,
    `energy ${a.energy}/5`, `taste ${a.taste}/5`, `delivery: ${DELIVERY_LABEL[a.delivery].toLowerCase()}`,
  ];
  return `${parts.join(", ")}.${a.comment.trim() ? ` "${a.comment.trim()}"` : ""}`;
}

export type FormState = "waiting" | "not_filled" | "expired" | "to_review" | "done";

/** Where a form stands: waiting (sent < 24 h ago), not filled (24 h – 7 days), expired, to review, done. */
export function formState(f: { sentAt: Date; submittedAt: Date | null; reviewedAt: Date | null }, now: Date): FormState {
  if (f.submittedAt) return f.reviewedAt ? "done" : "to_review";
  const age = now.getTime() - f.sentAt.getTime();
  if (age >= FORM_VALID_DAYS * 24 * HOUR) return "expired";
  return age >= REMIND_AFTER_HOURS * HOUR ? "not_filled" : "waiting";
}

/** The automatic reminder is due once: not filled in, not reminded yet, and still open. */
export function reminderDue(f: { sentAt: Date; submittedAt: Date | null; remindedAt: Date | null; reviewedAt?: Date | null }, now: Date): boolean {
  return !f.remindedAt && formState({ ...f, reviewedAt: f.reviewedAt ?? null }, now) === "not_filled";
}

/** wa.me link with the message filled in, for an Ethiopian number in E.164 (+2519…). Null when there is no number. */
export function whatsappLink(phoneE164: string | null, message: string): string | null {
  const digits = phoneE164?.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function checkinMessage(firstName: string, link: string): string {
  return `Hi ${firstName}, it's your weekly Quest Meals check-in. It takes 1 minute: ${link}`;
}
