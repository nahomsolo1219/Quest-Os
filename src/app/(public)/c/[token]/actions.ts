"use server";

import { z } from "zod";
import { runAction } from "@/server/actions";
import { submitCheckinForm } from "@/server/services/checkin-forms";
import { DELIVERY, HUNGER, MEALS_EATEN } from "@/domain/checkin-form";

const scale = (label: string) => z.number({ error: `Choose ${label}.` }).int().min(1, `Choose ${label}.`).max(5);
const schema = z.object({
  token: z.string().min(20).max(64),
  answers: z.object({
    weightKg: z.number().min(30, "Enter your weight in kg (30–250), or leave it empty.").max(250, "Enter your weight in kg (30–250), or leave it empty.").nullable(),
    mealsEaten: z.enum(MEALS_EATEN, { message: "Choose how many meals you ate." }),
    hunger: z.enum(HUNGER, { message: "Choose how full the meals kept you." }),
    energy: scale("your energy"),
    taste: scale("how the food tasted"),
    delivery: z.enum(DELIVERY, { message: "Choose how the deliveries went." }),
    comment: z.string().max(1000),
  }),
});

/** Public: the client sends their weekly check-in. The token is the only key (no sign-in); the service checks it. */
export async function submitCheckinAction(input: unknown) {
  return runAction(schema, input, (ctx, d) => submitCheckinForm(ctx.db, ctx.now, d.token, d.answers), "Thank you!");
}
