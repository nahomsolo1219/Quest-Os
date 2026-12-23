// Pricing formula (SPEC document 6), reproduced exactly.
import { addMonths } from "./time";
import { roundToNearest } from "./money";
import { ingredientUse, mealCost, type IngredientIndex } from "./recipes";
import type { PricingSettings } from "./settings";
import type { DateStr, DeliveryOption, ResolvedMeal, Slot } from "./types";

export type PriceInput = {
  /** the client's rotation week: one entry per menu day (7), each the day's meals after profile portions, swaps and add-ons */
  weekMenu: ResolvedMeal[][];
  ingredients: IngredientIndex;
  settings: PricingSettings;
  deliveryOption: DeliveryOption;
  /** package plan_service_fee per month (default 0) */
  serviceFeeMonthBirr: number;
};

export type PriceLine = { ingredientId: string; name: string; foodGroup: string; qtyPerWeek: number; costWeek: number; bufferedWeek: number };

export type PriceBreakdown = {
  ok: true;
  foodDay: number;
  bufferedFoodDay: number;
  deliveryDay: number;
  /** boxes per day × packaging per box (D708) */
  packagingDay: number;
  consultDay: number;
  fixedDay: number;
  /** unrounded price per service day before VAT */
  priceDayExVat: number;
  /** VAT rate applied (settings.pricing.vatRate) */
  vatRate: number;
  /** unrounded price per service day, VAT included */
  priceDay: number;
  /** price_day rounded to whole birr (stored as price_day_birr) */
  priceDayBirr: number;
  priceMonth: number;
  planPrice: number;
  lines: PriceLine[];
};

export type PriceResult = PriceBreakdown | { ok: false; missing: string[] };

/**
 * food_day        = Σ over the week's menu days of ingredient cost ÷ menu days per week (7)
 * buffered_food   = Σ over ingredients of cost × (1 + buffer[food_group])
 * delivery_day    = drops_per_month × drop_cost ÷ service_days_per_month
 * packaging_day   = boxes per day (meals in the rotation week ÷ menu days) × packaging_per_box     (D708)
 * consult_day     = consult_per_month ÷ service_days_per_month
 * fixed_day       = fixed_costs_per_month ÷ (capacity_clients × service_days_per_month)
 * price_day_ex    = (buffered_food_day + delivery_day + packaging_day + consult_day + fixed_day) ÷ (1 − margin_floor)
 * price_day       = price_day_ex × (1 + vat_rate)                     (VAT, 15% by default; every client price includes it)
 * price_month     = round_to_nearest(price_day × service_days_per_month, 100)
 * plan_price      = price_month + round(plan_service_fee[package] × (1 + vat_rate))
 * Any ingredient without a price -> { ok: false, missing } (a client price cannot be published).
 */
export function priceClient(i: PriceInput): PriceResult {
  const s = i.settings;
  const allItems = i.weekMenu.flatMap((day) => day.flatMap((m) => m.items));
  const uses = ingredientUse(allItems, i.ingredients);
  const cost = mealCost(uses, i.ingredients, s.buffers);
  if (cost.missing.length) return { ok: false, missing: cost.missing };

  const days = s.menuDaysPerWeek;
  const boxesPerDay = i.weekMenu.reduce((n, day) => n + day.length, 0) / days;
  return {
    ok: true,
    foodDay: cost.costBirr! / days,
    ...priceFromFoodDay(cost.bufferedBirr! / days, i.deliveryOption, i.serviceFeeMonthBirr, s, boxesPerDay),
    lines: cost.lines.map((l) => ({
      ingredientId: l.ingredientId,
      name: l.name,
      foodGroup: i.ingredients[l.ingredientId].foodGroup,
      qtyPerWeek: l.qty,
      costWeek: l.costBirr!,
      bufferedWeek: l.bufferedBirr!,
    })),
  };
}

/** Same formula from a known buffered food cost per day (used by the calculator's indicative price and tests). */
export function priceFromFoodDay(
  bufferedFoodDay: number,
  deliveryOption: DeliveryOption,
  serviceFeeMonthBirr: number,
  s: PricingSettings,
  /** meal boxes per day (3 meals + a snack = 4) */
  boxesPerDay = 4,
): Omit<PriceBreakdown, "ok" | "foodDay" | "lines"> {
  const deliveryDay = (s.dropsPerMonth[deliveryOption] * s.dropCostBirr) / s.serviceDaysPerMonth;
  const packagingDay = boxesPerDay * (s.packagingPerBoxBirr ?? 0);
  const consultDay = s.consultPerMonthBirr / s.serviceDaysPerMonth;
  const fixedDay = s.fixedCostsPerMonthBirr / (s.capacityClients * s.serviceDaysPerMonth);
  const priceDayExVat = (bufferedFoodDay + deliveryDay + packagingDay + consultDay + fixedDay) / (1 - s.marginFloor);
  const priceDay = withVat(priceDayExVat, s.vatRate);
  const priceMonth = roundToNearest(priceDay * s.serviceDaysPerMonth, s.roundMonthTo);
  return {
    bufferedFoodDay, deliveryDay, packagingDay, consultDay, fixedDay, priceDayExVat, vatRate: s.vatRate, priceDay,
    priceDayBirr: Math.round(priceDay), priceMonth, planPrice: priceMonth + Math.round(withVat(serviceFeeMonthBirr, s.vatRate)),
  };
}

/** An amount before VAT plus VAT at the given rate (unrounded). */
export function withVat(exVat: number, vatRate: number): number {
  return exVat * (1 + vatRate);
}

/** The VAT inside a VAT-inclusive whole-birr amount, in whole birr (e.g. 57,500 at 15% -> 7,500). */
export function vatIncluded(amountInclBirr: number, vatRate: number): number {
  if (vatRate <= 0) return 0;
  return amountInclBirr - Math.round(amountInclBirr / (1 + vatRate));
}

/** first_week_quick_start = price_day × service days, rounded to the nearest 10 (quickStartRoundTo). */
export function quickStartAmount(priceDay: number, serviceDays: number, s?: Pick<PricingSettings, "quickStartRoundTo">): number {
  return roundToNearest(priceDay * serviceDays, s?.quickStartRoundTo ?? 10);
}

/**
 * Invoice amount for a billing period (DECISIONS D021): a full month = plan price − monthly discount;
 * any other period = round to nearest 10 of (plan price − discount) × service days ÷ service days per month.
 */
export function periodAmount(
  i: { planPriceBirr: number; discountMonthBirr?: number; serviceDays: number; isFullMonth: boolean },
  s: Pick<PricingSettings, "serviceDaysPerMonth">,
): number {
  const monthly = i.planPriceBirr - (i.discountMonthBirr ?? 0);
  if (i.isFullMonth) return monthly;
  return roundToNearest((monthly * i.serviceDays) / s.serviceDaysPerMonth, 10);
}

/** Price is locked for priceLockMonths (default 4) from the subscription start. */
export function priceLockedUntil(start: DateStr, months = 4): DateStr {
  return addMonths(start, months);
}

// ── Per-meal pricing (D737) ─────────────────────────────────────────────────────────────────────────────────────────

export type MealPrices =
  | {
      ok: true;
      /** unrounded VAT-inclusive price of one day's meal in each slot on the menu, averaged over the rotation week */
      mealDay: Partial<Record<Slot, number>>;
      /** unrounded VAT-inclusive price of one delivery drop */
      drop: number;
    }
  | { ok: false; missing: string[] };

/**
 * The day price split by meal (D737). Each slot carries its own buffered ingredient cost (averaged over the rotation
 * week) plus a share of the per-day overheads (consult, fixed costs, packaging) in proportion to that cost, then the
 * margin and VAT. Delivery is priced apart, per drop. All slots together plus one drop a day equal `priceClient`'s
 * price per day for daily delivery, so a full plan costs what it does today.
 */
export function priceByMeal(i: Pick<PriceInput, "weekMenu" | "ingredients" | "settings">): MealPrices {
  const s = i.settings;
  const days = s.menuDaysPerWeek;
  const food: Partial<Record<Slot, number>> = {};
  const missing = new Set<string>();
  let boxes = 0;
  for (const day of i.weekMenu) {
    for (const meal of day) {
      const cost = mealCost(ingredientUse(meal.items, i.ingredients), i.ingredients, s.buffers);
      cost.missing.forEach((m) => missing.add(m));
      food[meal.slot] = (food[meal.slot] ?? 0) + (cost.bufferedBirr ?? 0) / days;
      boxes += 1;
    }
  }
  if (missing.size) return { ok: false, missing: [...missing] };
  const foodDay = Object.values(food).reduce((a, b) => a + b, 0);
  const overheadDay =
    (boxes / days) * (s.packagingPerBoxBirr ?? 0) + s.consultPerMonthBirr / s.serviceDaysPerMonth +
    s.fixedCostsPerMonthBirr / (s.capacityClients * s.serviceDaysPerMonth);
  const up = (exVat: number) => withVat(exVat / (1 - s.marginFloor), s.vatRate);
  const mealDay: Partial<Record<Slot, number>> = {};
  for (const [slot, f] of Object.entries(food) as [Slot, number][]) {
    mealDay[slot] = up(f + (foodDay > 0 ? (overheadDay * f) / foodDay : 0));
  }
  return { ok: true, mealDay, drop: up(s.dropCostBirr) };
}

/** Fewest meals a client may take a day (D737). */
export const MIN_MEALS_PER_DAY = 2;

/**
 * Price of a plan built from chosen meals (D737): meals a day × days, plus drops a day × days, each rounded to 10 birr
 * (a 26-day plan to `roundMonthTo`, so today's month prices stay as they are).
 */
export function mealPlanPrice(
  p: Extract<MealPrices, { ok: true }>,
  i: { slots: Slot[]; days: number; dropsPerDay: number },
  s: Pick<PricingSettings, "serviceDaysPerMonth" | "roundMonthTo">,
): { mealsDay: number; mealsBirr: number; deliveryBirr: number; totalBirr: number } {
  const mealsDay = i.slots.reduce((n, slot) => n + (p.mealDay[slot] ?? 0), 0);
  const to = i.days === s.serviceDaysPerMonth ? s.roundMonthTo : 10;
  const totalBirr = roundToNearest((mealsDay + p.drop * i.dropsPerDay) * i.days, to);
  const deliveryBirr = roundToNearest(p.drop * i.dropsPerDay * i.days, 10);
  return { mealsDay, mealsBirr: totalBirr - deliveryBirr, deliveryBirr, totalBirr };
}
