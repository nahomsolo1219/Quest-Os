import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { CheckinForm } from "@/components/nutrition/checkin-form";
import { requirePageActor, serviceCtx } from "@/server/session";
import { can } from "@/server/authz";
import { checkinList } from "@/server/services/nutrition";
import { checkinFormsOverview } from "@/server/services/checkin-forms";
import { SendCheckinButton } from "@/components/nutrition/send-checkin";
import { Button } from "@/components/ui/button";
import { addisDate } from "@/domain/time";
import { displayName } from "@/domain/format";
import { daysBetween, formatDate } from "@/domain/time";
import { S } from "../strings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-ins" };

export default async function CheckinsPage() {
  const actor = await requirePageActor("owner", "operations", "nutritionist");
  const ctx = await serviceCtx(actor);
  const [d, forms] = await Promise.all([checkinList(ctx), checkinFormsOverview(ctx)]);
  const openForms = [...forms.toReview, ...forms.notFilled, ...forms.waiting];
  const stateLabel = { to_review: "Filled in: read it", not_filled: "Not filled in", waiting: "Sent, waiting" } as const;
  return (
    <div className="space-y-6">
      <PageHeader title={S.tabs.checkins} description={S.checkinsIntro} />
      <Card>
        <CardHeader><CardTitle>Weekly check-in forms</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">Each client gets a short form on their check-in day and one reminder the next day. Filled-in forms show up on Today.</p>
          {openForms.length === 0 ? <EmptyState title="No open check-ins." /> : (
            <ul className="divide-y">
              {openForms.map((f) => (
                <li key={f.id} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2">
                  <span><span className="font-medium">{f.name}</span> <span className="text-sm text-muted-foreground">· sent {formatDate(addisDate(f.sentAt))} · {stateLabel[f.state as keyof typeof stateLabel]}</span></span>
                  {f.state === "to_review" ? <Button asChild className="h-11"><Link href={`/staff/nutrition/checkins/${f.id}`}>Read</Link></Button>
                    : f.whatsapp ? <Button asChild variant="outline" className="h-11"><a href={f.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a></Button> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card data-tour="checkins-due">
          <CardHeader><CardTitle>{S.overdueTitle} ({d.overdue.length})</CardTitle></CardHeader>
          <CardContent>
            {d.overdue.length === 0 ? <EmptyState title={S.overdueEmpty} /> : (
              <ul className="divide-y">
                {d.overdue.map((c) => (
                  <li key={c.id}>
                    <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2">
                      <Link href={`/staff/nutrition/clients/${c.id}`} className="hover:text-primary">
                        <span className="font-medium">{displayName(c.firstName, c.lastName)}</span>
                        <span className="block text-sm text-warning">{c.last ? `Last ${formatDate(c.last)} (${daysBetween(c.last, d.today)} days)` : "Never checked in"}</span>
                      </Link>
                      {can(actor, "checkinForms.send") ? <SendCheckinButton clientId={c.id} variant="outline" /> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        {can(actor, "checkins.write") ? (
          <Card>
            <CardHeader><CardTitle>{S.logCheckin}</CardTitle><p className="text-sm text-muted-foreground">Only for a check-in you did on the phone. Normally the client fills in the form.</p></CardHeader>
            <CardContent>
              {d.clients.length === 0 ? <EmptyState title="No active clients to check in." /> :
                <CheckinForm today={d.today} clients={d.clients.map((c) => ({ id: c.id, name: displayName(c.firstName, c.lastName) }))} />}
            </CardContent>
          </Card>
        ) : null}
      </div>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{S.recentTitle}</h2>
        {d.recent.length === 0 ? <EmptyState title={S.recentEmpty} /> : (
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Client</TableHead><TableHead>Weight</TableHead><TableHead>Adherence</TableHead><TableHead>Notes</TableHead></TableRow></TableHeader>
              <TableBody>
                {d.recent.map((r) => (
                  <TableRow key={r.c.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(r.c.checkinDate)}</TableCell>
                    <TableCell><Link className="font-medium hover:text-primary" href={`/staff/nutrition/clients/${r.c.clientId}`}>{displayName(r.firstName, r.lastName)}</Link></TableCell>
                    <TableCell className="tabular-nums">{r.c.weightG != null ? `${(r.c.weightG / 1000).toFixed(1)} kg` : "–"}</TableCell>
                    <TableCell className="tabular-nums">{r.c.adherencePct != null ? `${r.c.adherencePct}%` : "–"}</TableCell>
                    <TableCell className="max-w-64 text-sm text-muted-foreground">{r.c.source === "client" ? "Client" : r.byName ?? "Nutritionist"}{r.c.notes ? ` · ${r.c.notes}` : ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
