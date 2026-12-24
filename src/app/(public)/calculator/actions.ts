"use server";

import { z } from "zod";
import { runAction } from "@/server/actions";
import { calculatorLead } from "@/server/services/waitlist";
import { GOAL_REASONS } from "@/domain/nutrition";
import { ACTIVITIES, GOALS, SEXES, SIZES } from "@/domain/types";

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  phone: z.string().trim().min(7, "Enter your WhatsApp number.").max(20),
  body: z.object({
    sex: z.enum(SEXES), age: z.number().int().min(14).max(90), weightKg: z.number().min(30).max(250), heightCm: z.number().min(120).max(230),
    activity: z.enum(ACTIVITIES), goal: z.enum(GOALS),
  }),
  result: z.object({ size: z.enum(SIZES), targetKcal: z.number().min(800).max(6000) }),
  targetKg: z.number().min(30).max(250).nullable().optional(),
  reason: z.enum(GOAL_REASONS).nullable().optional(),
  website: z.string().max(0, "Something went wrong."), // honeypot: real people leave it empty
});

/** The calculator's gate (D744): name and WhatsApp number in, lead created, then the page shows the result. No price leaves the server. */
export async function calculatorLeadAction(input: unknown) {
  return runAction(schema, input, (ctx, d) => calculatorLead(ctx, { name: d.name, phone: d.phone, body: d.body, result: d.result, targetKg: d.targetKg ?? null, reason: d.reason ?? null }));
}
