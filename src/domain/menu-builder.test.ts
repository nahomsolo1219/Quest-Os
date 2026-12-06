import { describe, expect, it } from "vitest";
import { mealCodeFor, mealSizeTable, partBaseQty } from "./menu-builder";
import { indexIngredients } from "./recipes";
import { seedIngredients, seedMeals } from "./seed-domain";

describe("menu builder (D709)", () => {
  const ings = indexIngredients(seedIngredients());
  const meal = seedMeals().find((m) => m.menu === "A" && m.slot === "lunch")!;

  it("gives the base recipe row and one row per size that has portions", () => {
    const double = Object.fromEntries(meal.parts.map((p) => [p.id, p.baseQty * 2]));
    const rows = mealSizeTable(meal, { M_BUILD: double }, ings);
    expect(rows.map((r) => r.profile)).toEqual(["base", "M_BUILD"]);
    expect(rows[1]!.kcal).toBeGreaterThan(rows[0]!.kcal * 1.9);
    if (rows[0]!.costBirr != null) expect(rows[1]!.costBirr!).toBeCloseTo(rows[0]!.costBirr * 2, 0);
  });

  it("adds ingredient quantities into the part's base, ignoring blanks", () => {
    expect(partBaseQty([120, 10.25, 0, -3])).toBe(130.3);
  });

  it("makes readable meal codes", () => {
    expect(mealCodeFor("Honey-garlic chicken & rice!", "lunch", "x7")).toBe("lunch-honey-garlic-chicken-rice-x7");
  });
});
