import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/shell/empty-state";
import { StockLine } from "@/components/kitchen/stock-line";
import { units } from "@/components/kitchen/format";
import { StatusBadge, TONE_PANEL } from "@/components/shell/status-badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { addisDate, isDateStr } from "@/domain/time";
import { kDate } from "@/lib/kitchen-i18n";
import { kitchenT } from "@/server/kitchen-lang";
import { requirePageActor, serviceCtx } from "@/server/session";
import { stockSheet } from "@/server/services/inventory";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stock count" };


export default async function StockPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const actor = await requirePageActor("owner", "operations", "kitchen");
  const ctx = await serviceCtx(actor);
  const today = addisDate(ctx.now);
  const sp = await searchParams;
  const date = sp.date && isDateStr(sp.date) && sp.date <= today ? sp.date : today;
  const [sheet, { lang, T: S }] = await Promise.all([stockSheet(ctx, date), kitchenT(actor)]);
  const GROUP_LABEL = S.groups;
  const canWrite = actor.roles.some((r) => r === "operations" || r === "kitchen");
  const groups = [...new Set(sheet.lines.map((l) => l.foodGroup))];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`${S.stockTitle} · ${kDate(date, lang, "long")}`} description={S.stockDescription} />
      <form className="no-print mb-4 flex flex-wrap items-end gap-2" method="get">
        <div className="space-y-1.5">
          <Label htmlFor="stock-date">{S.countDate}</Label>
          <Input id="stock-date" name="date" type="date" defaultValue={date} max={today} className="h-11 w-44" />
        </div>
        <Button type="submit" variant="outline" className="h-11">{S.show}</Button>
        {date !== today ? <Link href="/kitchen/stock" className="inline-flex h-11 items-center px-2 text-sm text-primary underline">{S.today}</Link> : null}
      </form>
      <div data-tour="stock-progress" className="sticky top-14 z-10 mb-2 rounded-xl border bg-background/95 p-3 backdrop-blur md:top-0">
        <p className="text-sm font-semibold" aria-live="polite">{S.counted(sheet.counted, sheet.total)}</p>
        <Progress value={sheet.total ? (sheet.counted / sheet.total) * 100 : 0} className="mt-2" aria-label={S.counted(sheet.counted, sheet.total)} />
      </div>
      {!canWrite && sheet.lines.length ? (
        <p role="note" className={cn("mb-2 rounded-xl border p-3 text-sm font-medium", TONE_PANEL.info)}>{S.stockReadOnly}</p>
      ) : null}
      {sheet.lines.length === 0 ? (
        <EmptyState title={S.noTracked}>{S.noTrackedBody}</EmptyState>
      ) : groups.map((g) => (
        <section key={g} className="mt-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{GROUP_LABEL[g] ?? g}</h2>
          {canWrite ? (
            <ul>
              {sheet.lines.filter((l) => l.foodGroup === g).map((l) => <StockLine key={`${l.ingredientId}:${date}`} line={l} date={date} lang={lang} />)}
            </ul>
          ) : (
            <ul>
              {sheet.lines.filter((l) => l.foodGroup === g).map((l) => (
                <li key={l.ingredientId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-1 py-3">
                  <span className="min-w-0">
                    <span className="block text-base font-semibold">{l.name}</span>
                    <span className="text-sm text-muted-foreground">{S.expected(units(l.expectedUnits, l.unit))}</span>
                  </span>
                  {l.countedUnits == null
                    ? <StatusBadge tone="paused">{S.notCounted}</StatusBadge>
                    : <StatusBadge tone="good">{S.countedAs(units(l.countedUnits, l.unit))}</StatusBadge>}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
