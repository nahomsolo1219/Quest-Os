import { describe, expect, it } from "vitest";
import { defaultKitchenLang, kDate, KT } from "./kitchen-i18n";
import { kitchenTour } from "@/components/tour/tours/kitchen";
import { kitchenTourAm } from "@/components/tour/tours/kitchen-am";

describe("kitchen language (D703)", () => {
  it("defaults to Amharic only for kitchen-only staff", () => {
    expect(defaultKitchenLang(["kitchen"])).toBe("am");
    expect(defaultKitchenLang(["kitchen", "delivery"])).toBe("am");
    expect(defaultKitchenLang(["owner"])).toBe("en");
    expect(defaultKitchenLang(["operations", "kitchen"])).toBe("en");
    expect(defaultKitchenLang(["nutritionist"])).toBe("en");
  });

  it("formats dates in Amharic and English", () => {
    expect(kDate("2026-12-03", "am", "long")).toContain("ዲሴምበር");
    expect(kDate("2026-12-03", "en", "long")).toContain("December");
  });

  it("has every English string in Amharic", () => {
    expect(Object.keys(KT.am).sort()).toEqual(Object.keys(KT.en).sort());
    for (const k of ["groups", "reasons", "slots"] as const) expect(Object.keys(KT.am[k]).sort()).toEqual(Object.keys(KT.en[k]).sort());
  });

  it("the Amharic kitchen tour has the same steps and targets as the English one", () => {
    expect(kitchenTourAm.steps.map((s) => [s.id, s.target ?? null])).toEqual(kitchenTour.steps.map((s) => [s.id, s.target ?? null]));
    expect(kitchenTourAm.steps.every((s, i) => s.title !== kitchenTour.steps[i].title)).toBe(true);
  });
});
