import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { addDays } from "@/domain/time";
import { kDate } from "@/lib/kitchen-i18n";
import { kitchenT } from "@/server/kitchen-lang";
import { requirePageActor, serviceCtx } from "@/server/session";
import { cookDays } from "@/server/services/kitchen";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kitchen" };

export default async function KitchenHome() {
  const actor = await requirePageActor("owner", "operations", "kitchen");
  const [{ today, days }, { lang, T: S }] = await Promise.all([cookDays(await serviceCtx(actor)), kitchenT(actor)]);
  const label = (d: string) => (d === today ? S.today : d === addDays(today, 1) ? S.tomorrow : null);
  // Guided tour: the first day with meals (today when it has any) carries the targets the kitchen tour follows.
  const tourDay = Math.max(0, days.findIndex((d) => d.meals > 0));
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={S.pickerTitle} description={S.pickerDescription} actions={
        <>
          <Link href="/kitchen/stock" data-tour="kitchen-stock-link" className="inline-flex h-11 items-center rounded-md border bg-background px-4 text-sm font-medium hover:bg-muted">{S.stock}</Link>
          <Link href="/kitchen/waste" className="inline-flex h-11 items-center rounded-md border bg-background px-4 text-sm font-medium hover:bg-muted">{S.waste}</Link>
        </>
      } />
      <ul className="grid gap-3 sm:grid-cols-2">
        {days.map((d, di) => (
          <li key={d.date} data-tour={di === tourDay ? "kitchen-day-first" : undefined} className={cn("rounded-xl border bg-card p-4", d.date === today && "border-primary/40 ring-1 ring-primary/30")}>
            <div className="flex items-start justify-between gap-2">
              <div>
                {label(d.date) ? <p className="text-xs font-semibold uppercase tracking-wide text-primary">{label(d.date)}</p> : null}
                <h2 className="text-lg font-bold">{kDate(d.date, lang, "long")}</h2>
              </div>
              {d.quickStartMeals > 0 ? <Badge variant="secondary">{S.quickStart}: {d.quickStartMeals}</Badge> : null}
            </div>
            {d.meals > 0 ? (
              <>
                <p className="mt-1 text-sm text-muted-foreground"><span className="stat-number text-2xl text-foreground">{d.meals}</span> {S.mealsClients(d.meals, d.clients).replace(/^\d+ /, "")}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(["production", "recipes", "packing", "labels"] as const).map((k) => (
                    <Link key={k} href={`/kitchen/${k}/${d.date}`} data-tour={di === tourDay ? `sheet-tab-${k}` : undefined}
                      className="inline-flex min-h-11 items-center justify-center rounded-md border bg-background px-2 text-center text-sm font-medium hover:bg-muted">
                      {S[k]}
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">{S.noMeals}{lang === "am" ? "።" : "."} {S.noMealsBody}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
