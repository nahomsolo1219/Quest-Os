"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { runAction } from "@/server/actions";
import { auth } from "@/server/auth";
import { ServiceError } from "@/server/services/context";
import { resolveStaffLoginEmail } from "@/server/services/team";
import { S } from "./strings";

const schema = z.object({ login: z.string().trim().min(1, S.enterLogin).max(120), password: z.string().min(1, "Enter your password.").max(200) });

/** Staff sign in with a username or an email (D701). One generic error for every failure. */
export async function staffSignInAction(input: z.input<typeof schema>) {
  return runAction(schema, input, async (ctx, d) => {
    const email = await resolveStaffLoginEmail(ctx, d.login);
    if (!email) throw new ServiceError(S.failedStaff);
    try {
      await auth.api.signInEmail({ body: { email, password: d.password }, headers: await headers() });
    } catch {
      throw new ServiceError(S.failedStaff);
    }
  });
}
