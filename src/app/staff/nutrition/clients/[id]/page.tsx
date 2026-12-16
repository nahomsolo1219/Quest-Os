import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { CheckinForm } from "@/components/nutrition/checkin-form";
import { ConsultationForm } from "@/components/nutrition/consultation-form";
import { SetNutritionForm } from "@/components/nutrition/set-nutrition-form";
import { requirePageActor, serviceCtx } from "@/server/session";
import { ServiceError } from "@/server/services/context";
import { clientNutrition } from "@/server/services/nutrition";
import { formsForClient } from "@/server/services/checkin-forms";
import { SendCheckinButton } from "@/components/nutrition/send-checkin";
import { can } from "@/server/authz";
import { displayName } from "@/domain/format";
import { addisDate, addisTime, formatAddisDateTime, formatDate } from "@/domain/time";
import { S } from "../../strings";
import { StatusBadge } from "@/components/shell/status-badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Client nutrition" };

const ACTIVITY: Record<string, string> = { sedentary: "Sedentary", light: "Light", moderate: "Moderate", very_active: "Very active", athlete: "Athlete" };
const SIZE_NAME: Record<string, string> = { S: "Small", M: "Medium", L: "Large" };
const WEEKDAY = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const FORM_STATE = { waiting: "sent, waiting", not_filled: "not filled in", expired: "not filled in (expired)", to_review: "filled in, not read yet", done: "read" } as const;
const goalLabel = (g: string | null) => (g === "lean" ? "Lean" : g === "build" ? "Build" : "–");

export default async function ClientNutritionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePageActor("owner", "operations", "nutritionist");
  const ctx = await serviceCtx(actor);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let d, forms;
  try { [d, forms] = await Promise.all([clientNutrition(ctx, id), formsForClient(ctx, id)]); } catch (e) { if (e instanceof ServiceError) notFound(); throw e; }
  const c = d.client;
  const cur = d.current?.p ?? null;
  const sug = d.suggestion;
  const today = addisDate(ctx.now);
  const nowLocal = `${today}T${addisTime(ctx.now)}`;
  const statRows: [string, string][] = [
    ["Sex", c.sex === "male" ? "Male" : c.sex === "female" ? "Female" : "–"], ["Age", c.age ? `${c.age}` : "–"], ["Weight", c.weightG ? `${(c.weightG / 1000).toFixed(1)} kg` : "–"],
    ["Height", c.heightCm ? `${c.heightCm} cm` : "–"], ["Activity", c.activity ? ACTIVITY[c.activity] : "–"], ["Goal", goalLabel(c.goal)],
    ["Allergies", c.allergies.join(", ") || "None"], ["Dislikes", c.dislikes.join(", ") || "None"],
    ["Health conditions", c.healthConditions.join(", ") || "None"], ["Body recomposition", c.bodyRecomp ? "Yes" : "No"],
  ];
  const defaults = cur
    ? { size: cur.size, goal: cur.goal, kcalTarget: cur.kcalTarget, proteinG: cur.proteinG, carbG: cur.carbG, fatG: cur.fatG, note: "" }
    : sug && c.goal ? { size: sug.size, goal: c.goal, kcalTarget: sug.sizeKcal, proteinG: sug.proteinG, carbG: sug.carbG, fatG: sug.fatG, note: "" } : null;
  const weights = d.checkins.filter((r) => r.c.weightG != null);

  return (
    <div className="space-y-6">
      <PageHeader title={displayName(c.firstName, c.lastName)}
        description={<>
          {d.subscription ? `${d.subscription.pkg} · ` : ""}{c.status}
          {cur?.provisional ? <StatusBadge tone="warn" className="ml-2">{S.provisional}</StatusBadge> : null}
          {cur?.isOverride ? <Badge className="ml-2" variant="outline">{S.override}</Badge> : null}
        </>}
        actions={<Link href={`/staff/clients/${c.id}`} className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-medium hover:bg-muted">Full client record</Link>} />

      <Card data-tour="client-nutrition-targets">
        <CardHeader>
          <CardTitle>Calories and size</CardTitle>
          {cur ? (
            <p className="text-base">Now: <span className="font-semibold">{SIZE_NAME[cur.size]} · {cur.goal === "lean" ? "Lean" : "Build"} · {cur.kcalTarget} kcal</span>
              <span className="text-sm text-muted-foreground"> (set by {d.current?.setByName ?? "the app"}, {formatDate(addisDate(cur.setAt))})</span></p>
          ) : <p className="text-base font-medium text-warning">No size yet. Pick one below.</p>}
          {cur?.provisional ? <p className="text-sm font-medium text-warning">The app picked this when they signed up. Check it and press Save to confirm.</p> : null}
        </CardHeader>
        <CardContent>
          {!d.canWrite ? <p className="text-sm text-muted-foreground">{S.readOnly}</p>
            : !defaults ? <p className="text-sm text-warning">{S.noStats}</p>
            : <SetNutritionForm clientId={c.id} defaults={defaults} presets={d.presets} help={S.setFormHelp(formatDate(d.effectiveWeek, "long"))}
                suggestion={sug && c.goal ? { size: sug.size, goal: c.goal, kcal: sug.sizeKcal, proteinG: sug.proteinG, carbG: sug.carbG, fatG: sug.fatG } : null} />}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader><CardTitle>{S.stats}</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {statRows.map(([k, v]) => (<div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>))}
            </dl>
            {sug ? (
              <details className="mt-3 text-sm text-muted-foreground">
                <summary className="cursor-pointer">How the app picked the size</summary>
                <p className="mt-1">Burns about {sug.tdee} kcal a day. For their goal that is {sug.targetKcal} kcal, and the closest size is {SIZE_NAME[sug.size]} ({sug.sizeKcal} kcal).</p>
              </details>
            ) : <p className="mt-3 text-sm text-warning">{S.noStats}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Weekly check-in</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>{c.checkInWeekday ? `The form goes out every ${WEEKDAY[c.checkInWeekday]} at 9:00.` : "No check-in day set, so no form goes out by itself. Set one on the intake step."}</p>
            {forms.length ? (
              <ul className="divide-y">
                {forms.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{formatDate(addisDate(f.sentAt))} · {FORM_STATE[f.state]}</span>
                    {f.state === "to_review" || f.state === "done" ? <Link className="font-medium underline" href={`/staff/nutrition/checkins/${f.id}`}>Open</Link> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {can(actor, "checkinForms.send") && c.status !== "ended" ? <SendCheckinButton clientId={c.id} variant="outline" label="Send a check-in now" /> : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader><CardTitle>{S.checkins}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {d.checkins.length === 0 ? <EmptyState title={S.checkinEmpty} /> : (
              <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Weight</TableHead><TableHead>Adherence</TableHead><TableHead>By</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.checkins.map((r) => (
                    <TableRow key={r.c.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(r.c.checkinDate)}</TableCell>
                      <TableCell className="tabular-nums">{r.c.weightG != null ? `${(r.c.weightG / 1000).toFixed(1)} kg` : "–"}</TableCell>
                      <TableCell className="tabular-nums">{r.c.adherencePct != null ? `${r.c.adherencePct}%` : "–"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.c.source === "client" ? "Client" : r.byName ?? "Nutritionist"}{r.c.notes ? ` · ${r.c.notes}` : ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {weights.length >= 2 ? (
              <p className="text-sm">Change since {formatDate(weights[weights.length - 1].c.checkinDate)}: <span className="stat-number">
                {((weights[0].c.weightG! - weights[weights.length - 1].c.weightG!) / 1000).toFixed(1).replace("-", "−")} kg</span></p>
            ) : null}
            {d.canWrite ? <><h3 className="font-semibold">{S.logCheckin}</h3><CheckinForm clientId={c.id} today={today} /></> : null}
          </CardContent>
        </Card>
        <Card data-tour="client-nutrition-consultations">
          <CardHeader><CardTitle>{S.consultations}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {d.consultations.length === 0 ? <EmptyState title={S.consultEmpty} /> : (
              <ul className="divide-y text-sm">
                {d.consultations.map((r) => (
                  <li key={r.c.id} className="py-2">
                    <p className="font-medium">{formatAddisDateTime(r.c.heldAt)} · {r.c.mode === "phone" ? "Phone" : "In person"} · {r.byName ?? "–"}</p>
                    {r.c.notes ? <p className="text-muted-foreground">{r.c.notes}</p> : null}
                  </li>
                ))}
              </ul>
            )}
            {d.canWrite ? <><h3 className="font-semibold">{S.logConsult}</h3><ConsultationForm clientId={c.id} nowLocal={nowLocal} /></> : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader><CardTitle>{S.swaps}</CardTitle></CardHeader>
          <CardContent>
            {d.swaps.length === 0 ? <EmptyState title={S.swapsEmpty} /> : (
              <ul className="divide-y text-sm">
                {d.swaps.map((r) => (
                  <li key={r.s.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{r.label ?? r.s.customRequest ?? "Custom request"} <span className="text-muted-foreground">· from {formatDate(r.s.effectiveWeekStart)}</span></span>
                    <StatusBadge status={r.s.status} />
                  </li>
                ))}
              </ul>
            )}
            {d.subscription ? <p className="mt-2 text-xs text-muted-foreground">Swap limit on {d.subscription.pkg}: {d.subscription.swapLimit}</p> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{S.history}</CardTitle></CardHeader>
          <CardContent>
            {d.history.length === 0 ? <EmptyState title="No targets yet." /> : (
              <ul className="divide-y text-sm">
                {d.history.map((r) => (
                  <li key={r.p.id} className="py-2">
                    <p className="font-medium">{r.p.size} {goalLabel(r.p.goal)} · {r.p.kcalTarget} kcal · P {r.p.proteinG} / C {r.p.carbG} / F {r.p.fatG} g
                      {r.p.isCurrent ? <Badge className="ml-2">Current</Badge> : null}{r.p.isOverride ? <Badge variant="outline" className="ml-2">{S.override}</Badge> : null}</p>
                    <p className="text-muted-foreground">{formatAddisDateTime(r.p.setAt)} · {r.setByName ?? "Calculator"} · suggested {r.p.suggestedSize}, {r.p.suggestedKcal} kcal</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
