"use server";

import { z } from "zod";
import { runAction } from "@/server/actions";
import { auth } from "@/server/auth";
import { resetEmailFor } from "@/server/services/team";

const schema = z.object({ login: z.string().trim().min(1, "Enter your username or email.").max(120) });

/** Emails a reset link to an active staff member with a real email (D702). Same answer whether or not one exists. */
export async function requestResetAction(input: z.input<typeof schema>) {
  return runAction(schema, input, async (ctx, d) => {
    const email = await resetEmailFor(ctx, d.login);
    if (!email) return;
    try {
      await auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } });
    } catch (e) {
      console.error("[reset] request failed", e);
    }
  }, "If that account has an email, a reset link is on its way. Check your inbox and spam folder.");
}
