import Link from "next/link";
import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { PrintButton } from "@/components/kitchen/print-button";
import { SheetNav } from "@/components/kitchen/sheet-nav";
import { SLOT_LABEL } from "@/components/kitchen/format";
import { formatDate } from "@/domain/time";
import { requirePageActor, serviceCtx } from "@/server/session";
import { labelsForDate } from "@/server/services/kitchen";
import { cookDateParam } from "../../params";
import { kDate } from "@/lib/kitchen-i18n";
import { kitchenT } from "@/server/kitchen-lang";

export const dynamic = "force-dynamic";
export const metadata = { title: "Labels" };

type LabelRow = Awaited<ReturnType<typeof labelsForDate>>[number];
const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;

function LabelCard({ l }: { l: LabelRow }) {
  return (
    <div className="flex flex-col rounded-md border bg-card p-2 text-[13px] leading-tight print:rounded-none print:text-[8.5pt]">
      <div className="flex items-baseline justify-between gap-1">
        <span className="truncate text-base font-extrabold print:text-[11pt]">{l.name}</span>
        <span className="shrink-0 font-semibold">{l.profileLabel}</span>
      </div>
      <p className="truncate font-semibold">{l.mealName}</p>
      <p>{SLOT_LABEL[l.slot]}{l.serviceDate !== l.cookDate ? ` · for ${formatDate(l.serviceDate)}` : ""}</p>
      <p className="tabular-nums">{l.kcal} kcal · P {l.proteinG} g · C {l.carbG} g · F {l.fatG} g</p>
      <p>Cooked {formatDate(l.cookDate)} · <span className="font-bold">Eat by {formatDate(l.eatBy)}</span></p>
      {l.allergyNote ? <p className="truncate font-bold text-danger print:text-black">{l.allergyNote}</p> : null}
      <p className="mt-auto italic">{l.reheat}</p>
    </div>
  );
}

export default async function LabelsPage({ params, searchParams }: { params: Promise<{ date: string }>; searchParams: Promise<{ by?: string }> }) {
  const date = await cookDateParam(params);
  const byMeal = (await searchParams).by === "meal";
  const actor = await requirePageActor("owner", "operations", "kitchen");
  const [list, { lang, T: S }] = await Promise.all([labelsForDate(await serviceCtx(actor), date), kitchenT(actor)]);

  // One group per client (breakfast to snack in a row), or one per meal (every client's breakfast together). In print
  // each group is its own 3-across grid, so a group always starts on a new row and sheets can be cut per group.
  const groups: { key: string; title: string; side: string; allergy: string | null; note: string | null; rows: LabelRow[] }[] = [];
  if (byMeal) {
    for (const slot of SLOTS) {
      const rows = list.filter((l) => l.slot === slot);
      if (rows.length) groups.push({ key: slot, title: SLOT_LABEL[slot]!, side: S.labelsCount(rows.length), allergy: null, note: null, rows });
    }
  } else {
    for (const l of list) {
      let g = groups.find((x) => x.key === l.clientId);
      if (!g) { g = { key: l.clientId, title: l.name, side: l.profileLabel, allergy: l.allergyNote, note: l.kitchenNote, rows: [] }; groups.push(g); }
      g.rows.push(l);
    }
  }
  const tab = (on: boolean) => `inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-medium ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`;

  return (
    <div className="mx-auto max-w-6xl">
      <SheetNav date={date} current="labels" lang={lang} />
      <PageHeader title={`${S.labels} · ${kDate(date, lang, "long")}`}
        description={list.length ? S.labelsDesc(list.length) : undefined}
        actions={list.length ? <PrintButton label={S.printLabels} tour="labels-print" /> : null} />
      {list.length === 0 ? <EmptyState title={S.emptyDay}>{S.emptyDayBody}</EmptyState> : (
        <>
          <nav aria-label={S.labelsGroup} className="no-print mb-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{S.labelsGroup}</span>
            <Link href={`/kitchen/labels/${date}`} className={tab(!byMeal)} aria-current={!byMeal ? "page" : undefined}>{S.labelsByClient}</Link>
            <Link href={`/kitchen/labels/${date}?by=meal`} className={tab(byMeal)} aria-current={byMeal ? "page" : undefined}>{S.labelsByMeal}</Link>
          </nav>
          <div className="space-y-5 print:space-y-0">
            {groups.map((g) => (
              <section key={g.key} aria-label={g.title}>
                <div className="no-print mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-b pb-1.5">
                  <h2 className="text-lg font-bold">{g.title}</h2>
                  <span className="text-sm font-medium text-muted-foreground">{g.side}</span>
                  {byMeal ? null : g.allergy
                    ? <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-sm font-bold text-danger">{g.allergy}</span>
                    : <span className="text-sm text-muted-foreground">{S.labelsNoAllergy}</span>}
                  {g.note ? <p className="basis-full whitespace-pre-line text-sm font-medium"><span className="font-bold">{S.kitchenNote}:</span> {g.note}</p> : null}
                </div>
                <div className={`label-sheet grid grid-cols-1 gap-2 sm:grid-cols-2 ${byMeal ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
                  {g.rows.map((l, i) => <LabelCard key={`${l.clientId}|${l.serviceDate}|${l.slot}|${i}`} l={l} />)}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
