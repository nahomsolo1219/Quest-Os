import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { PrintButton } from "@/components/kitchen/print-button";
import { SheetNav } from "@/components/kitchen/sheet-nav";
import { KitchenSheet, More, PhoneCards, WideTable } from "@/components/kitchen/sheet";
import { TickBox } from "@/components/kitchen/tick-box";
import { qty, units } from "@/components/kitchen/format";
import { Badge } from "@/components/ui/badge";
import { profileLabel } from "@/domain/format";
import { kDate } from "@/lib/kitchen-i18n";
import { kitchenT } from "@/server/kitchen-lang";
import { cn } from "@/lib/utils";
import { requirePageActor, serviceCtx } from "@/server/session";
import { productionForDate } from "@/server/services/kitchen";
import { cookDateParam } from "../../params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Production sheet" };

// Screen sizes first, then the unchanged print sizes (print:*).
const CELL = "px-3 py-3 print:p-2";
const STICKY = "sticky left-0 z-[1] bg-white print:static print:bg-transparent";
const isSwapPart = (name: string) => name.includes("→") || name.startsWith("Extra");

export default async function ProductionPage({ params }: { params: Promise<{ date: string }> }) {
  const date = await cookDateParam(params);
  const actor = await requirePageActor("owner", "operations", "kitchen");
  const [sheet, { lang, T: S }] = await Promise.all([productionForDate(await serviceCtx(actor), date), kitchenT(actor)]);
  const SLOT_LABEL = S.slots;
  const meals = [...new Map(sheet.rows.map((r) => [r.mealId, { mealId: r.mealId, mealName: r.mealName, slot: r.slot }])).values()];
  const tickId = (r: { mealId: string; partName: string; unit: string }) => `production:${date}:${r.mealId}|${r.partName}|${r.unit}`;

  return (
    <div className="mx-auto max-w-6xl">
      <SheetNav date={date} current="production" lang={lang} />
      <KitchenSheet>
        <PageHeader title={`${S.production} · ${kDate(date, lang, "long")}`}
          description={sheet.mealsCount ? <span className="text-base print:text-sm">{S.productionDesc(sheet.mealsCount, sheet.clientsCount)}{sheet.quickStartMeals ? S.includesQuickStart(sheet.quickStartMeals, sheet.quickStartClients) : null}</span> : undefined}
          actions={sheet.mealsCount ? <PrintButton tour="production-print" label={S.print} /> : null} />
        {sheet.mealsCount === 0 ? (
          <EmptyState title={S.emptyDay}>{S.emptyDayBody}</EmptyState>
        ) : (
          <>
            {sheet.clientNotes.length ? (
              <section aria-label={S.kitchenNotesTitle} className="mb-4 rounded-lg border bg-warning-soft p-3 print:border-black print:bg-transparent">
                <h2 className="text-base font-bold">{S.kitchenNotesTitle}</h2>
                <ul className="mt-1 space-y-1 text-base print:text-sm">
                  {sheet.clientNotes.map((n) => <li key={n.clientId} className="whitespace-pre-line"><span className="font-bold">{n.name}:</span> {n.note}</li>)}
                </ul>
              </section>
            ) : null}
            {/* Phones: one card per part, grouped by meal. */}
            <PhoneCards label={S.production}>
              {meals.map((m, mi) => (
                <li key={m.mealId}>
                  <h2 className="mb-2 text-lg font-bold leading-snug">
                    <span className="mr-1 text-sm font-semibold uppercase tracking-wide text-primary">{SLOT_LABEL[m.slot]}</span>{" "}{m.mealName}
                  </h2>
                  <ul className="divide-y rounded-xl border">
                    {sheet.rows.filter((r) => r.mealId === m.mealId).map((r, ri) => {
                      const portions = r.perProfile.reduce((n, c) => n + c.count, 0);
                      return (
                        <li key={`${r.partName}|${r.unit}`} data-tour={mi === 0 && ri === 0 ? "production-first-meal" : undefined} className="flex items-start gap-2 p-3 has-[input:checked]:bg-success-soft">
                          <TickBox id={tickId(r)} label={S.done(r.partName)} className="-ml-2 -mt-1" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className={cn("font-semibold leading-snug", isSwapPart(r.partName) && "text-warning")}>{r.partName}</p>
                              <p className="shrink-0 text-right font-bold tabular-nums">{qty(r.total, r.unit, true)}</p>
                            </div>
                            <p className="text-base text-muted-foreground">
                              {S.portions(portions)}
                              {r.quickStartCount > 0 ? <Badge variant="secondary" className="ml-2">QS {r.quickStartCount}</Badge> : null}
                            </p>
                            <More summary={S.perProfile}>
                              <ul className="space-y-1">
                                {r.perProfile.map((c) => (
                                  <li key={`${c.profile}|${c.qty}`} className="flex justify-between gap-2 tabular-nums">
                                    <span>{profileLabel(c.profile)}</span><span>{qty(c.qty, r.unit)} × {c.count}</span>
                                  </li>
                                ))}
                              </ul>
                            </More>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </PhoneCards>

            {/* md and up, and always in print: the full table. */}
            <WideTable>
              <table className="w-full min-w-[640px] text-base lg:text-lg print:text-sm">
                <thead className="bg-muted text-left print:bg-muted/60">
                  <tr>
                    <th scope="col" className={cn(CELL, STICKY, "bg-muted")}>{S.part}</th>
                    {sheet.profiles.map((p) => <th key={p} scope="col" className={cn(CELL, "whitespace-nowrap text-right print:whitespace-normal")}>{profileLabel(p)}</th>)}
                    <th scope="col" className={cn(CELL, "text-right")}>{S.total}</th>
                  </tr>
                </thead>
                {meals.map((m, mi) => {
                  const rows = sheet.rows.filter((r) => r.mealId === m.mealId);
                  return (
                    <tbody key={m.mealId} className="print-avoid-break border-t">
                      <tr className="bg-primary/5">
                        <th colSpan={sheet.profiles.length + 2} scope="colgroup" className={cn(CELL, "text-left")}>
                          <span className="sticky left-3 inline-block print:static print:inline">
                            <span className="text-sm font-semibold uppercase tracking-wide text-primary print:text-xs">{SLOT_LABEL[m.slot]}</span>{" "}
                            <span className="font-bold">{m.mealName}</span>
                          </span>
                        </th>
                      </tr>
                      {rows.map((r, ri) => (
                        <tr key={`${r.partName}|${r.unit}`} data-tour={mi === 0 && ri === 0 ? "production-first-meal" : undefined} className="border-t align-top has-[input:checked]:bg-success-soft">
                          <td className={cn("py-1 pr-3 pl-1 print:p-2", STICKY, "has-[input:checked]:bg-success-soft")}>
                            <div className="flex items-center gap-1 print:gap-1.5">
                              <TickBox id={tickId(r)} label={S.done(r.partName)} />
                              <span className={isSwapPart(r.partName) ? "font-semibold text-warning" : ""}>{r.partName}</span>
                              {r.quickStartCount > 0 ? <Badge variant="secondary" className="ml-1">QS {r.quickStartCount}</Badge> : null}
                            </div>
                          </td>
                          {sheet.profiles.map((p) => {
                            const cells = r.perProfile.filter((c) => c.profile === p);
                            return (
                              <td key={p} className={cn(CELL, "whitespace-nowrap text-right tabular-nums")}>
                                {cells.length === 0 ? <span className="text-muted-foreground">–</span> : cells.map((c) => (
                                  <div key={c.qty}>{qty(c.qty, r.unit)} × {c.count}</div>
                                ))}
                              </td>
                            );
                          })}
                          <td className={cn(CELL, "whitespace-nowrap text-right font-bold tabular-nums")}>{qty(r.total, r.unit, true)}</td>
                        </tr>
                      ))}
                    </tbody>
                  );
                })}
              </table>
            </WideTable>

            <section className="mt-8 print-break print:mt-6">
              <h2 className="text-xl font-bold print:text-lg" data-tour="production-ingredients">{S.ingredientTotals}</h2>
              <p className="mb-3 text-base text-muted-foreground print:mb-2 print:text-sm">{S.ingredientTotalsBody}</p>
              <ul aria-label={S.ingredientTotals} className="divide-y rounded-xl border md:hidden print:hidden">
                {sheet.ingredients.map((i) => (
                  <li key={i.ingredientId} className="flex items-baseline justify-between gap-3 p-3">
                    <span className="min-w-0">{i.name}<span className="block text-base text-muted-foreground tabular-nums">{qty(i.qty, i.unit)}</span></span>
                    <span className="shrink-0 font-semibold tabular-nums">{units(i.purchaseQty, i.purchaseUnit)}</span>
                  </li>
                ))}
              </ul>
              <WideTable>
                <table className="w-full min-w-[420px] text-base lg:text-lg print:text-sm">
                  <thead className="bg-muted text-left print:bg-muted/60">
                    <tr>
                      <th scope="col" className={cn(CELL, STICKY, "bg-muted")}>{S.ingredient}</th>
                      <th scope="col" className={cn(CELL, "text-right")}>{S.asWeighed}</th>
                      <th scope="col" className={cn(CELL, "text-right")}>{S.purchaseUnits}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.ingredients.map((i) => (
                      <tr key={i.ingredientId} className="border-t">
                        <td className={cn(CELL, STICKY)}>{i.name}</td>
                        <td className={cn(CELL, "text-right tabular-nums")}>{qty(i.qty, i.unit)}</td>
                        <td className={cn(CELL, "text-right font-semibold tabular-nums")}>{units(i.purchaseQty, i.purchaseUnit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </WideTable>
            </section>
          </>
        )}
      </KitchenSheet>
    </div>
  );
}
