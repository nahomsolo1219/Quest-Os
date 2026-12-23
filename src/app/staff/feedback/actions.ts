"use server";

import { z } from "zod";
import { runAction } from "@/server/actions";
import { resolveFeedback } from "@/server/services/feedback";
import { S } from "./strings";

const schema = z.object({ id: z.uuid(), reply: z.string().trim().min(3, "Write a short reply for the client.").max(500) });
export async function resolveFeedbackAction(input: z.input<typeof schema>) {
  return runAction(schema, input, (ctx, d) => resolveFeedback(ctx, d).then(() => undefined), S.closed);
}
