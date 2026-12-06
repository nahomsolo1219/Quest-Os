import { describe, expect, it } from "vitest";
import { attentionFlags, answersSummary, formState, reminderDue, whatsappLink, type CheckinAnswers } from "./checkin-form";

const fine: CheckinAnswers = { weightKg: 70, mealsEaten: "all", hunger: "right", energy: 4, taste: 5, delivery: "on_time", comment: "" };
const H = 3600_000;
const sent = new Date("2026-12-07T06:00:00Z");

describe("check-in form", () => {
  it("flags nothing when everything is fine", () => {
    expect(attentionFlags(fine, 70.5)).toEqual([]);
  });

  it("flags hunger, low energy, taste, delivery, meals and a big weight change", () => {
    const f = attentionFlags({ ...fine, mealsEaten: "few", hunger: "hungry", energy: 2, taste: 1, delivery: "late", weightKg: 68, comment: "less rice" }, 70);
    expect(f).toEqual(["Ate only a few of the meals", "Still hungry", "Low energy", "Doesn't like the taste", "Delivery: late", "Lost 2.0 kg since last time", "Left a comment"]);
  });

  it("summarises answers in one line", () => {
    expect(answersSummary({ ...fine, comment: " more spice " })).toBe('Meals: all of them, hunger: just right, energy 4/5, taste 5/5, delivery: on time. "more spice"');
  });

  it("moves from waiting to not filled after 24 hours and expires after 7 days", () => {
    const f = { sentAt: sent, submittedAt: null, reviewedAt: null };
    expect(formState(f, new Date(sent.getTime() + 23 * H))).toBe("waiting");
    expect(formState(f, new Date(sent.getTime() + 24 * H))).toBe("not_filled");
    expect(formState(f, new Date(sent.getTime() + 7 * 24 * H))).toBe("expired");
    expect(formState({ ...f, submittedAt: sent }, sent)).toBe("to_review");
    expect(formState({ ...f, submittedAt: sent, reviewedAt: sent }, sent)).toBe("done");
  });

  it("reminds once", () => {
    const at = new Date(sent.getTime() + 25 * H);
    expect(reminderDue({ sentAt: sent, submittedAt: null, remindedAt: null }, at)).toBe(true);
    expect(reminderDue({ sentAt: sent, submittedAt: null, remindedAt: at }, at)).toBe(false);
    expect(reminderDue({ sentAt: sent, submittedAt: at, remindedAt: null }, at)).toBe(false);
  });

  it("builds a WhatsApp link", () => {
    expect(whatsappLink("+251911234567", "Hi there")).toBe("https://wa.me/251911234567?text=Hi%20there");
    expect(whatsappLink(null, "x")).toBeNull();
  });
});
