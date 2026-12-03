import { describe, expect, it } from "vitest";
import { pieceGrams, rawPerBox, separatePots, splitCooked, type SplitPart } from "./cooked-split";

const pancakes: SplitPart[] = [
  { name: "Oats", unit: "g", perProfile: [{ profile: "S_LEAN", qty: 40 }, { profile: "M_LEAN", qty: 65 }, { profile: "M_BUILD", qty: 90 }, { profile: "L_BUILD", qty: 90 }] },
  { name: "Whole egg", unit: "piece", perProfile: [{ profile: "S_LEAN", qty: 1 }, { profile: "M_LEAN", qty: 1 }, { profile: "M_BUILD", qty: 1 }, { profile: "L_BUILD", qty: 1 }] },
  { name: "Egg whites", unit: "piece", perProfile: [{ profile: "S_LEAN", qty: 4 }, { profile: "M_LEAN", qty: 4 }, { profile: "M_BUILD", qty: 3 }, { profile: "L_BUILD", qty: 5 }] },
  { name: "Greek yogurt", unit: "g", perProfile: [{ profile: "S_LEAN", qty: 80 }, { profile: "M_LEAN", qty: 135 }, { profile: "M_BUILD", qty: 60 }, { profile: "L_BUILD", qty: 180 }] },
  { name: "Banana", unit: "g", perProfile: [{ profile: "S_LEAN", qty: 55 }, { profile: "M_LEAN", qty: 75 }, { profile: "M_BUILD", qty: 105 }, { profile: "L_BUILD", qty: 105 }] },
];
const counts = [{ profile: "S_LEAN" as const, count: 3 }, { profile: "M_LEAN" as const, count: 2 }, { profile: "M_BUILD" as const, count: 1 }, { profile: "L_BUILD" as const, count: 2 }];

describe("weigh after cooking (D704)", () => {
  it("counts pieces by rough weight: whites before eggs", () => {
    expect(pieceGrams("Egg whites")).toBe(33);
    expect(pieceGrams("Whole egg")).toBe(50);
    expect(pieceGrams("Something")).toBe(50);
  });

  it("raw grams per box add the parts cooked together", () => {
    // S-Lean: 40 + 50 + 4×33 + 80 + 55 = 357
    expect(rawPerBox(pancakes, "S_LEAN")).toBe(357);
  });

  it("splits the cooked batch in proportion to each box's raw share", () => {
    const { rawTotal, rows } = splitCooked(2400, pancakes, counts);
    // raw per box: S 357, M-Lean 457, M-Build 404, L-Build 590 → total 3×357 + 2×457 + 404 + 2×590 = 3569
    expect(rawTotal).toBe(3569);
    const s = rows.find((r) => r.profile === "S_LEAN")!;
    expect(s.cookedPerBox).toBe(Math.round((2400 * 357) / 3569)); // 240
    const sum = rows.reduce((n, r) => n + r.cookedSubtotal, 0);
    expect(Math.abs(sum - 2400)).toBeLessThanOrEqual(8); // rounding to whole grams per box
  });

  it("gives nothing until a cooked weight is entered", () => {
    expect(splitCooked(0, pancakes, counts).rows).toEqual([]);
    expect(splitCooked(500, [], counts).rows).toEqual([]);
  });
});

describe("separate pots (D705)", () => {
  it("gives each protein, carb and veg part its own pot; the rest is added as listed", () => {
    const parts = [
      { partId: "a", name: "Chicken breast", category: "protein", unit: "g" as const, perProfile: [{ profile: "S_LEAN" as const, qty: 120 }] },
      { partId: "b", name: "Sweet potato", category: "carb", unit: "g" as const, perProfile: [{ profile: "S_LEAN" as const, qty: 150 }] },
      { partId: "e", name: "Honey", category: "carb", unit: "g" as const, perProfile: [{ profile: "S_LEAN" as const, qty: 8 }] },
      { partId: "c", name: "Olive oil", category: "fat", unit: "g" as const, perProfile: [] },
      { partId: "d", name: "Whole egg", category: "protein", unit: "piece" as const, perProfile: [] },
    ];
    const { pots, asListed } = separatePots(parts);
    expect(pots.map((p) => p.map((x) => x.partId))).toEqual([["a"], ["b"]]);
    expect(asListed.map((x) => x.partId)).toEqual(["e", "c", "d"]);
  });
});
