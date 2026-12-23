import { PageHeader } from "@/components/shell/page-header";
import { StatusBadge } from "@/components/shell/status-badge";
import { BackToPlan } from "@/components/client/plan-links";
import { FeedbackForm } from "@/components/client/feedback-form";
import { requirePageActor, serviceCtx } from "@/server/session";
import { myFeedback } from "@/server/services/feedback";
import { formatAddisDateTime } from "@/domain/time";
import { T } from "../strings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tell us about a problem" };

export default async function HelpPage() {
  const actor = await requirePageActor("client");
  const mine = await myFeedback(await serviceCtx(actor));
  return (
    <div className="space-y-4">
      <div>
        <BackToPlan />
        <PageHeader title={T.help.title} description={T.help.intro} />
      </div>
      <section className="rounded-2xl border bg-card p-4"><FeedbackForm /></section>
      {mine.length ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{T.help.yours}</h2>
          <ul className="space-y-2">
            {mine.map((f) => (
              <li key={f.id} className="space-y-2 rounded-2xl border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">{T.help.abouts[f.about]} · {formatAddisDateTime(f.createdAt)}</span>
                  <StatusBadge tone={f.status === "resolved" ? "good" : "warn"}>{f.status === "resolved" ? T.help.resolved : T.help.open}</StatusBadge>
                </div>
                <p className="whitespace-pre-line">{f.message}</p>
                {f.reply ? <p className="rounded-xl bg-accent p-3 text-sm"><span className="font-semibold">{T.help.reply}:</span> {f.reply}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
