"use server";

import { z } from "zod";
import { runAction } from "@/server/actions";
import { MENU_CODES, PART_CATEGORIES, SLOTS } from "@/domain/types";
import { assignMeal, saveMeal } from "@/server/services/menu";

const saveSchema = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().min(1, "Give the meal a name.").max(80),
  description: z.string().max(400),
  slot: z.enum(SLOTS, "Choose breakfast, lunch, dinner or snack."),
  keepsDays: z.number().int().min(1, "Keeps for at least 1 day.").max(7),
  pantry: z.array(z.string().trim().min(1).max(40)).max(20),
  parts: z.array(z.object({
    id: z.uuid().nullable(),
    name: z.string().max(60),
    category: z.enum(PART_CATEGORIES, "Choose a type for each part."),
    unit: z.enum(["g", "piece"]),
    ingredients: z.array(z.object({ ingredientId: z.string(), qty: z.number().min(0).max(5000) })).max(15),
  })).min(1, "Add at least one part.").max(12),
});
export async function saveMealAction(input: z.input<typeof saveSchema>) {
  return runAction(saveSchema, input, (ctx, d) => saveMeal(ctx, d), "Meal saved. Sizes recalculated.");
}

const assignSchema = z.object({ menu: z.enum(MENU_CODES), slot: z.enum(SLOTS), mealId: z.uuid("Choose a meal.") });
export async function assignMealAction(input: z.input<typeof assignSchema>) {
  return runAction(assignSchema, input, (ctx, d) => assignMeal(ctx, d), "Menu updated. Sizes recalculated.");
}
