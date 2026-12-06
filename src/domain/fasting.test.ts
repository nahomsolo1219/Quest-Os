import { describe, expect, it } from "vitest";
import { mealsForMenu } from "./recipes";
import { menuFallbacks, menuForClient } from "./schedule";
import { DEFAULT_SCHEDULE } from "./settings";

describe("fasting menu (D710)", () => {
  it("fasting clients get F (fish) or G (no fish) on Wednesday and Friday only", () => {
    expect(menuForClient("2026-12-09", "no_fish", DEFAULT_SCHEDULE)).toBe("G"); // Wednesday
    expect(menuForClient("2026-12-11", "with_fish", DEFAULT_SCHEDULE)).toBe("F"); // Friday
    expect(menuForClient("2026-12-10", "no_fish", DEFAULT_SCHEDULE)).toBe("D"); // Thursday
    expect(menuForClient("2026-12-09", "none", DEFAULT_SCHEDULE)).toBe("C");
    expect(menuForClient("2026-12-09", undefined, DEFAULT_SCHEDULE)).toBe("C");
  });

  it("G borrows from F, then the day's menu", () => {
    const meals = [
      { id: "c-b", menu: "C" as const, slot: "breakfast" as const }, { id: "c-d", menu: "C" as const, slot: "dinner" as const },
      { id: "f-b", menu: "F" as const, slot: "breakfast" as const }, { id: "g-l", menu: "G" as const, slot: "lunch" as const },
    ];
    expect(mealsForMenu(meals, "G", menuFallbacks("G", "C")).map((m) => m.id)).toEqual(["f-b", "g-l", "c-d"]);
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
