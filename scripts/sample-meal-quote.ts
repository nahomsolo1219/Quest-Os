// Prints a sample per-meal quote from the local database (D737). Usage: npx tsx scripts/sample-meal-quote.ts [profile]
import "./env";
import { db } from "../db/client";
import { priceByMeal, mealPlanPrice, priceClient } from "../src/domain/pricing";
import { loadMenuData } from "../src/server/services/menu-data";
import { rotationWeek } from "../src/server/services/pricing";
import { loadSettings } from "../src/server/services/settings";
import type { Profile, Slot } from "../src/domain/types";

async function main() {
  const profile = (process.argv[2] ?? "S_LEAN") as Profile;
  const [data, settings] = await Promise.all([loadMenuData(db), loadSettings(db)]);
  const weekMenu = rotationWeek(data, settings, { profile }, "2026-12-28");
  const p = priceByMeal({ weekMenu, ingredients: data.ingredients, settings: settings.pricing });
  const full = priceClient({ weekMenu, ingredients: data.ingredients, settings: settings.pricing, deliveryOption: "daily", serviceFeeMonthBirr: 0 });
  if (!p.ok || !full.ok) { console.log("missing prices", p.ok ? "" : p.missing); process.exit(1); }
  console.log(profile, "today's month price, one delivery:", full.priceMonth);
  console.log("per meal a day:", Object.fromEntries(Object.entries(p.mealDay).map(([k, v]) => [k, Math.round(v!)])), "per drop:", Math.round(p.drop));
  const combos: Slot[][] = [["breakfast", "lunch", "dinner", "snack"], ["breakfast", "lunch", "dinner"], ["lunch", "dinner", "snack"], ["lunch", "dinner"], ["breakfast", "lunch"]];
  for (const slots of combos) for (const days of [7, 26]) {
    const row = [0, 1, 2, 3, 4].filter((d) => d <= slots.length).map((d) => `${d} drop: ${mealPlanPrice(p, { slots, days, dropsPerDay: d }, settings.pricing).totalBirr}`);
    console.log(slots.join("+"), `${days} days`, "meals", mealPlanPrice(p, { slots, days, dropsPerDay: 0 }, settings.pricing).mealsBirr, "|", row.join(", "));
  }
  process.exit(0);
}
main();
