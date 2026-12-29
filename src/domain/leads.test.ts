import { describe, expect, it } from "vitest";
import { nextLeadStage } from "./leads";

describe("lead stage follows the contact log", () => {
  it("moves forward as contact is made", () => {
    expect(nextLeadStage("new", "called_no_answer")).toBe("no_answer");
    expect(nextLeadStage("no_answer", "message_sent")).toBe("in_touch");
    expect(nextLeadStage("in_touch", "quote_sent")).toBe("quote_sent");
  });
  it("never moves backward: a missed call after the quote keeps Quote sent", () => {
    expect(nextLeadStage("quote_sent", "called_no_answer")).toBe("quote_sent");
    expect(nextLeadStage("in_touch", "called_no_answer")).toBe("in_touch");
  });
  it("a note changes nothing", () => expect(nextLeadStage("in_touch", "note")).toBe("in_touch"));
  it("not interested closes it, and a later contact reopens it", () => {
    expect(nextLeadStage("quote_sent", "not_interested")).toBe("lost");
    expect(nextLeadStage("lost", "called_spoke")).toBe("in_touch");
    expect(nextLeadStage("lost", "note")).toBe("lost");
  });
});
