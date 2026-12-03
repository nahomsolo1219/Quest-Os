import Link from "next/link";
import { addDays } from "@/domain/time";
import type { DateStr } from "@/domain/types";
import { kDate, KT, type KLang } from "@/lib/kitchen-i18n";
import { cn } from "@/lib/utils";

const SHEETS = ["production", "recipes", "packing", "labels"] as const;
export type SheetKey = (typeof SHEETS)[number];

/** Tabs between the four sheets of a cook day, plus previous / next day. Hidden in print. */
export function SheetNav({ date, current, lang = "en" }: { date: DateStr; current: SheetKey; lang?: KLang }) {
  const T = KT[lang];
  return (
    <nav aria-label={T.sheetsLabel} className="no-print mb-4 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 text-sm sm:gap-2">
        <Link href="/kitchen" className="inline-flex min-h-11 items-center rounded-md px-1 font-medium text-primary underline-offset-4 hover:underline sm:px-2">{T.cookDaysBack}</Link>
        <span className="flex-1" />
        <Link href={`/kitchen/${current}/${addDays(date, -1)}`} className="inline-flex min-h-11 items-center rounded-md border bg-background px-2.5 hover:bg-muted sm:px-3">← {kDate(addDays(date, -1), lang)}</Link>
        <Link href={`/kitchen/${current}/${addDays(date, 1)}`} className="inline-flex min-h-11 items-center rounded-md border bg-background px-2.5 hover:bg-muted sm:px-3">{kDate(addDays(date, 1), lang)} →</Link>
      </div>
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
        {SHEETS.map((key) => (
          <Link key={key} href={`/kitchen/${key}/${date}`} data-tour={`sheet-tab-${key}`} aria-current={key === current ? "page" : undefined}
            className={cn("inline-flex min-h-11 shrink-0 items-center rounded-md border px-3 text-sm font-medium",
              key === current ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>
            {T[key]}
          </Link>
        ))}
      </div>
    </nav>
  );
}
