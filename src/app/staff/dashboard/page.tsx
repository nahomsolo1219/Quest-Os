import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { requirePageActor, serviceCtx } from "@/server/session";
import { ATTENTION_LABELS, ownerDashboard } from "@/server/services/dashboard";
import { displayName } from "@/domain/format";
import { formatBirr } from "@/domain/money";
import { formatDate } from "@/domain/time";
import { S } from "./strings";
import { JobsCard } from "@/components/owner/jobs-card";
import { jobsHealth } from "@/server/services/jobs-health";
import { StatusBadge } from "@/components/shell/status-badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DELIVERY: Record<string, string> = { daily: "1 delivery a day", three_drops: "3 deliveries a day", every_3_days: "Every 3 days", weekly: "Weekly", pickup: "Pick-up" };
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const weekday = (d: string) => WEEKDAY[new Date(`${d}T12:00:00Z`).getUTCDay()]!;

/** One big number with a line under it. */
function Big({ label, value, help, tone }: { label: string; value: string; help?: string; tone?: "bad" }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className={`stat-number mt-1 text-3xl sm:text-4xl ${tone === "bad" ? "text-danger" : ""}`}>{value}</p>
      {help ? <p className="mt-1 text-sm text-muted-foreground">{help}</p> : null}
    </div>
  );
}

/** Single-series bar chart: thin rounded bars on one baseline, hover shows the value, the same numbers in a table for screen readers. */
function Bars({ rows, caption }: { rows: { key: string; label: string; value: number; text: string; show: boolean; peak: boolean; short?: string }[]; caption: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure>
      <div className="flex h-40 items-end gap-0.5 border-b" aria-hidden>
        {rows.map((r) => (
          <div key={r.key} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={r.text}>
            {r.peak && r.value > 0 ? <span className="mb-1 whitespace-nowrap text-xs font-medium">{r.short ?? r.text}</span> : null}
            <div className="w-full max-w-10 rounded-t bg-primary group-hover:opacity-80" style={{ height: `${r.value > 0 ? Math.max(2, (r.value / max) * 78) : 0}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5 text-xs text-muted-foreground" aria-hidden>
        {rows.map((r) => <span key={r.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{r.show ? r.label : ""}</span>)}
      </div>
      <table className="sr-only"><caption>{caption}</caption><tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{r.label}</th><td>{r.text}</td></tr>)}</tbody></table>
    </figure>
  );
}

export default async function DashboardPage() {
  const actor = await requirePageActor("owner");
  const ctx = await serviceCtx(actor);
  const [d, jobs] = await Promise.all([ownerDashboard(ctx), jobsHealth(ctx.db, ctx.now)]);
  const k = d.kpis, v = d.simple;
  const [y, m] = d.monthStart.split("-");
  const cookingToday = v.cooking[0]?.clients ?? 0;
  const peak = Math.max(...v.moneyIn.byDay.map((x) => x.birr));
  const moneyRows = v.moneyIn.byDay.map((x, i, all) => ({ key: x.date, label: String(Number(x.date.slice(8))), value: x.birr, text: `${formatDate(x.date)}: ${formatBirr(x.birr)}`, short: formatBirr(x.birr),
    show: all.length <= 10 || i === 0 || i === all.length - 1 || (Number(x.date.slice(8)) % 5 === 0 && all.length - 1 - i > 2) }));
  // the value is printed only on the tallest bar, so the chart stays readable; hover shows any day
  const moneyBars = moneyRows.map((r) => ({ ...r, label: r.show ? r.label : "", peak: r.value === peak && peak > 0 }));
  const cookRows = v.cooking.map((x) => ({ key: x.date, label: `${weekday(x.date)} ${Number(x.date.slice(8))}`, value: x.meals, text: `${weekday(x.date)} ${Number(x.date.slice(8))}: ${x.meals} meals for ${x.clients} ${x.clients === 1 ? "client" : "clients"}`, short: String(x.meals), show: true }));
  return (
    <div className="space-y-6">
      <PageHeader title={S.title} description={S.simpleIntro(`${MONTHS[Number(m) - 1]} ${y}`)} />

      <section className="grid gap-3 md:grid-cols-3" data-tour="dashboard-kpis">
        <Big label={S.moneyIn} value={formatBirr(v.moneyIn.totalBirr)} help={v.moneyIn.totalBirr > 0 ? S.moneyInHelp(formatBirr(v.moneyIn.vatBirr)) : undefined} />
        <Big label={S.owedTotal} value={formatBirr(v.owed.totalBirr)} tone={v.owed.rows.some((o) => o.overdue) ? "bad" : undefined}
          help={v.owed.rows.length === 0 ? S.owedNone : `${v.owed.rows.length} open ${v.owed.rows.length === 1 ? "invoice" : "invoices"}`} />
        <Big label={S.eating} value={String(v.roster.length)} help={S.eatingHelp(cookingToday)} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2" data-tour="dashboard-money">
        <Card>
          <CardHeader><CardTitle>{S.moneyChart}</CardTitle></CardHeader>
          <CardContent>
            {v.moneyIn.totalBirr === 0 ? <EmptyState title={S.moneyChartEmpty} /> : (
              <Bars caption={S.moneyChart} rows={moneyBars} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{S.cookChart}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {v.cooking.every((x) => x.meals === 0) ? <EmptyState title={S.cookChartEmpty} /> : <Bars caption={S.cookChart} rows={cookRows.map((r) => ({ ...r, peak: true }))} />}
            <p className="text-sm text-muted-foreground">{S.cookChartHelp}</p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{S.rosterTitle}</CardTitle></CardHeader>
          <CardContent>
            {v.roster.length === 0 ? <EmptyState title={S.rosterEmpty} /> : (
              <ul className="divide-y">
                {v.roster.map((r) => (
                  <li key={r.clientId}>
                    <Link href={`/staff/clients/${r.clientId}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 hover:text-primary">
                      <span><span className="font-medium">{displayName(r.firstName, r.lastName)}</span> <span className="text-sm text-muted-foreground">· {DELIVERY[r.deliveryOption] ?? r.deliveryOption}</span></span>
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted-foreground">until {formatDate(r.endDate)} · {r.daysLeft} {r.daysLeft === 1 ? "day" : "days"} left</span>
                        {r.owesBirr > 0 ? <StatusBadge tone="bad">Owes {formatBirr(r.owesBirr)}</StatusBadge> : <StatusBadge tone="good">Paid</StatusBadge>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{S.owedTitle}</CardTitle></CardHeader>
          <CardContent>
            {v.owed.rows.length === 0 ? <EmptyState title={S.owedNone} /> : (
              <ul className="divide-y">
                {v.owed.rows.map((o) => (
                  <li key={o.id}>
                    <Link href={`/staff/clients/${o.clientId}?tab=payments`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 hover:text-primary">
                      <span><span className="font-medium">{displayName(o.firstName, o.lastName)}</span> <span className="text-sm text-muted-foreground">· meals {formatDate(o.periodStart)} to {formatDate(o.periodEnd)}</span></span>
                      <span className="flex items-center gap-2"><span className="stat-number text-lg">{formatBirr(o.amountBirr)}</span>{o.overdue ? <StatusBadge tone="bad">Overdue</StatusBadge> : null}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader><CardTitle>{S.costsTitle}</CardTitle></CardHeader>
        <CardContent>
          {v.costs.purchaseCount === 0 ? <EmptyState title={S.costsEmpty} /> : (
            <div className="grid gap-3 md:grid-cols-3">
              <Big label={S.purchases} value={formatBirr(v.costs.purchasesBirr)} />
              <Big label={S.foodShare} value={k.foodCostPct === null ? "–" : `${Math.round(k.foodCostPct * 100)}%`} />
              <Big label={S.profit} value={formatBirr(k.marginEstimate).replace("-", "−")} tone={k.marginEstimate < 0 ? "bad" : undefined} help={S.profitHelp} />
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader data-tour="dashboard-attention"><CardTitle>{S.attention} ({d.attention.length})</CardTitle></CardHeader>
          <CardContent>
            {d.attention.length === 0 ? <EmptyState title={S.attentionEmpty} /> : (
              <ul className="divide-y">
                {d.attention.map((a) => (
                  <li key={a.clientId}>
                    <Link href={`/staff/clients/${a.clientId}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 hover:text-primary">
                      <span className="font-medium">{displayName(a.firstName, a.lastName)}</span>
                      <span className="flex flex-wrap gap-1">
                        {a.reasons.map((r) => (
                          <StatusBadge key={r} tone={r === "allergy_conflict" || r === "unpaid" ? "bad" : "warn"}>{ATTENTION_LABELS[r]}</StatusBadge>
                        ))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        {d.ratings.length > 0 ? (
          <Card>
            <CardHeader><CardTitle>{S.ratings}</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {d.ratings.map((r) => (
                  <li key={r.mealId} className="flex min-h-11 items-center justify-between gap-2 py-2">
                    <span className="min-w-0">{r.meal?.name ?? "Meal"} <span className="text-sm capitalize text-muted-foreground">· {r.meal?.slot}</span></span>
                    <span className="whitespace-nowrap"><span className="stat-number text-lg">{r.avg.toFixed(1)}</span> <span className="text-sm text-muted-foreground">/ 5 · {r.count}</span></span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
        <JobsCard jobs={jobs} />
      </div>
    </div>
  );
}
