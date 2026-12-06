import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shell/page-header";
import { ReviewCheckinForm } from "@/components/nutrition/review-checkin";
import { SendCheckinButton } from "@/components/nutrition/send-checkin";
import { requirePageActor, serviceCtx } from "@/server/session";
import { can } from "@/server/authz";
import { ServiceError } from "@/server/services/context";
import { checkinFormDetail } from "@/server/services/checkin-forms";
import { DELIVERY_LABEL, HUNGER_LABEL, MEALS_EATEN_LABEL, SCALE_LABEL } from "@/domain/checkin-form";
import { displayName } from "@/domain/format";
import { formatAddisDateTime, formatDate } from "@/domain/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-in" };

/** One weekly check-in: what the client answered, what needs attention, and "Done" with action items (D716). */
export default async function CheckinFormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePageActor("owner", "operations", "nutritionist");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let d;
  try { d = await checkinFormDetail(await serviceCtx(actor), id); } catch (e) { if (e instanceof ServiceError) notFound(); throw e; }
  const name = displayName(d.client.firstName, d.client.lastName);
  const a = d.answers;
  const rows: [string, string][] = a ? [
    ["Weight", a.weightKg != null ? `${a.weightKg.toFixed(1)} kg${d.previousWeightKg != null ? ` (last time ${d.previousWeightKg.toFixed(1)} kg)` : ""}` : "Skipped"],
    ["Meals eaten", MEALS_EATEN_LABEL[a.mealsEaten]],
    ["Fullness", HUNGER_LABEL[a.hunger]],
    ["Energy", `${a.energy}/5 · ${SCALE_LABEL[a.energy]}`],
    ["Taste", `${a.taste}/5 · ${SCALE_LABEL[a.taste]}`],
    ["Deliveries", DELIVERY_LABEL[a.delivery]],
  ] : [];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={`${name}: check-in`} description={`Sent ${formatAddisDateTime(d.form.sentAt)}${d.form.submittedAt ? ` · filled in ${formatAddisDateTime(d.form.submittedAt)}` : ""}`}
        actions={<Button asChild variant="outline" className="h-11"><Link href={`/staff/nutrition/clients/${d.client.id}`}>Client</Link></Button>} />

      {!a ? (
        <Card>
          <CardContent className="space-y-3">
            <p className="font-medium">{d.client.firstName} hasn&apos;t filled this in yet.{d.form.remindedAt ? " The app already sent one reminder." : ""}</p>
            <p className="text-sm text-muted-foreground">Send it to them on WhatsApp, or give them a call.</p>
            {d.whatsapp ? <Button asChild className="h-11"><a href={d.whatsapp} target="_blank" rel="noreferrer">Send on WhatsApp</a></Button>
              : <SendCheckinButton clientId={d.client.id} />}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className={d.flags.length ? "border-warning" : "border-success"}>
            <CardContent className="flex items-start gap-3">
              {d.flags.length ? <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" /> : <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />}
              <div>
                <p className="font-semibold">{d.flags.length ? "Look at these" : "All looks fine"}</p>
                {d.flags.length ? <ul className="mt-1 list-disc pl-5 text-sm">{d.flags.map((f) => <li key={f}>{f}</li>)}</ul> : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Answers</CardTitle></CardHeader>
            <CardContent>
              <dl className="divide-y text-sm">
                {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
              </dl>
              {a.comment ? <blockquote className="mt-3 rounded-lg bg-muted p-3 text-sm">{a.comment}</blockquote> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{d.form.reviewedAt ? "Reviewed" : "Your review"}</CardTitle></CardHeader>
            <CardContent>
              {d.form.reviewedAt ? (
                <div className="space-y-2 text-sm">
                  <p className="text-muted-foreground">By {d.reviewer ?? "–"} on {formatAddisDateTime(d.form.reviewedAt)}</p>
                  {d.form.actionItems ? <ul className="list-disc pl-5">{d.form.actionItems.split("\n").map((l) => <li key={l}>{l}</li>)}</ul> : <p>No action items.</p>}
                </div>
              ) : can(actor, "checkinForms.review") ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">If something needs to change, call {d.client.firstName} first. Then write what the team should do and press Done.
                    To change calories or size, open the <Link className="underline" href={`/staff/nutrition/clients/${d.client.id}`}>client page</Link>.</p>
                  <ReviewCheckinForm id={d.form.id} />
                </div>
              ) : <p className="text-sm text-muted-foreground">The nutritionist reviews this check-in.</p>}
            </CardContent>
          </Card>
        </>
      )}

      {d.history.length ? (
        <Card>
          <CardHeader><CardTitle>Weight so far</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {d.history.map((h) => (
                <li key={h.id} className="flex justify-between py-2"><span>{formatDate(h.checkinDate)}</span>
                  <span className="tabular-nums font-medium">{h.weightG != null ? `${(h.weightG / 1000).toFixed(1)} kg` : "–"}</span></li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
