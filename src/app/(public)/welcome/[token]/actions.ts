"use server";

import { z } from "zod";
import { runAction } from "@/server/actions";
import { acceptClientInvite } from "@/server/services/invites";

const schema = z.object({ token: z.string().min(20).max(100), password: z.string().min(8, "Use at least 8 characters.").max(128) });

/** Public: the client sets their own password from an invite link. The token is the only credential. */
export async function acceptInviteAction(input: unknown) {
  return runAction(schema, input, (ctx, d) => acceptClientInvite(ctx.db, d.token, d.password, ctx.now));
}
