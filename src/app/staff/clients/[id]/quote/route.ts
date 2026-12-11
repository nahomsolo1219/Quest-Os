// The client's branded quote as a PDF (D720). Same price as the Plan step; no costs or margins.
import { z } from "zod";
import { ForbiddenError } from "@/server/authz";
import { ServiceError } from "@/server/services/context";
import { quoteDocument } from "@/server/services/ops";
import { renderQuotePdf } from "@/server/pdf/quote-pdf";
import { getActor, serviceCtx } from "@/server/session";
import { DELIVERY_OPTIONS } from "@/domain/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  clientId: z.uuid(), packageId: z.uuid(), deliveryOption: z.enum(DELIVERY_OPTIONS), quickStart: z.enum(["0", "1"]).transform((v) => v === "1"),
  termMonths: z.coerce.number().int().min(1).max(12),
  lang: z.enum(["en", "am"]),
});

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return new Response("Sign in again.", { status: 401 });
  const url = new URL(req.url);
  const parsed = schema.safeParse({ clientId: (await params).id, packageId: url.searchParams.get("package"),
    deliveryOption: url.searchParams.get("delivery"), quickStart: url.searchParams.get("quick") ?? "0", termMonths: url.searchParams.get("term") ?? "1", lang: url.searchParams.get("lang") ?? "en" });
  if (!parsed.success) return new Response("Pick a package and delivery first.", { status: 400 });
  try {
    const q = await quoteDocument(await serviceCtx(actor), parsed.data);
    const pdf = await renderQuotePdf(q, parsed.data.lang);
    const file = `Quest-Meals-quote-${q.client.firstName.replace(/[^A-Za-z0-9]+/g, "")}-${q.ref}.pdf`;
    return new Response(new Uint8Array(pdf), { headers: {
      "content-type": "application/pdf",
      "content-disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${file}"`,
      "cache-control": "no-store",
    } });
  } catch (e) {
    if (e instanceof ForbiddenError) return new Response("You don't have access to quotes.", { status: 403 });
    if (e instanceof ServiceError) return new Response(e.message, { status: 400 });
    throw e;
  }
}
