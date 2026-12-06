import { describe, expect, it } from "vitest";
import { mealsForMenu } from "./recipes";
import { menuForClient } from "./schedule";
import { DEFAULT_SCHEDULE } from "./settings";

describe("fasting menu (D710)", () => {
  it("fasting clients get menu F on Wednesday and Friday only", () => {
    expect(menuForClient("2026-12-09", "no_fish", DEFAULT_SCHEDULE)).toBe("F"); // Wednesday
    expect(menuForClient("2026-12-11", "with_fish", DEFAULT_SCHEDULE)).toBe("F"); // Friday
    expect(menuForClient("2026-12-10", "no_fish", DEFAULT_SCHEDULE)).toBe("D"); // Thursday
    expect(menuForClient("2026-12-09", "none", DEFAULT_SCHEDULE)).toBe("C");
    expect(menuForClient("2026-12-09", undefined, DEFAULT_SCHEDULE)).toBe("C");
  });

  it("a slot the fasting menu doesn't have falls back to the day's normal meal", () => {
    const meals = [
      { id: "c-b", menu: "C" as const, slot: "breakfast" as const }, { id: "c-l", menu: "C" as const, slot: "lunch" as const },
      { id: "f-l", menu: "F" as const, slot: "lunch" as const },
    ];
    expect(mealsForMenu(meals, "F", "C").map((m) => m.id)).toEqual(["c-b", "f-l"]);
    expect(mealsForMenu(meals, "C").map((m) => m.id)).toEqual(["c-b", "c-l"]);
  });
});
