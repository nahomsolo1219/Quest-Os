import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/shell/empty-state";
import { StatusBadge } from "@/components/shell/status-badge";
import { FeedbackReply } from "@/components/ops/feedback-reply";
import { requirePageActor, serviceCtx } from "@/server/session";
import { listFeedback } from "@/server/services/feedback";
import { formatAddisDateTime, formatDate } from "@/domain/time";
import { S } from "./strings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Client feedback" };

export default async function FeedbackPage() {
  const actor = await requirePageActor("owner", "operations", "nutritionist", "kitchen");
  const v = await listFeedback(await serviceCtx(actor));
  const open = v.reports.filter((r) => r.status === "open").length;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={S.title} description={S.description(open)} />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{S.reports}</h2>
        {v.reports.length === 0 ? <EmptyState title={S.noReports}>{S.noReportsBody}</EmptyState> : (
          <ul className="space-y-2">
            {v.reports.map((r) => (
              <li key={r.id} className="space-y-2 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{r.name} <span className="font-normal text-muted-foreground">· {S.abouts[r.about]} · {formatAddisDateTime(r.createdAt)}</span></p>
                  <StatusBadge tone={r.status === "open" ? "warn" : "good"}>{r.status === "open" ? S.open : S.resolved}</StatusBadge>
                </div>
                <p className="whitespace-pre-line">{r.message}</p>
                {r.reply ? <p className="rounded-lg bg-accent p-3 text-sm"><span className="font-semibold">{S.reply}:</span> {r.reply}</p> : null}
                {r.status === "open" && v.canResolve ? <FeedbackReply id={r.id} /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{S.ratings}</h2>
        <p className="text-sm text-muted-foreground">{S.ratingsHint}</p>
        {v.ratings.length === 0 ? <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">{S.noRatings}</p> : (
          <ul className="divide-y rounded-xl border bg-card">
            {v.ratings.map((r) => (
              <li key={r.id} className="p-3">
                <p><span className="font-semibold">{r.name}</span> · {r.mealName} · <span className="tabular-nums font-semibold">{S.of5(r.rating)}</span> <span className="text-muted-foreground">· {formatDate(r.serviceDate)}</span></p>
                {r.comment ? <p className="mt-1 whitespace-pre-line text-sm">{r.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
