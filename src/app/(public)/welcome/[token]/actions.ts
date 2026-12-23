"use server";

import { db } from "@db/client";
import { acceptClientInvite } from "@/server/services/invites";
import { ServiceError } from "@/server/services/context";

/** Public: the client sets their own password from an invite link. The token is the only credential. */
export async function acceptInviteAction(input: { token: string; password: string }): Promise<{ ok: true; phone: string } | { ok: false; error: string }> {
  try {
    if (typeof input?.token !== "string" || typeof input?.password !== "string") return { ok: false, error: "Something went wrong. Try again." };
    const r = await acceptClientInvite(db, input.token, input.password, new Date());
    return { ok: true, phone: r.phone };
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, error: e.message };
    console.error("[invite] accept failed", e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
