"use client";

import { useMemo, useState } from "react";
import { splitCooked, type SplitPart } from "@/domain/cooked-split";
import { profileLabel } from "@/domain/format";
import type { Profile } from "@/domain/types";
import { DIVIDE_T, type KLang } from "@/lib/kitchen-i18n";

type Part = SplitPart & { partId: string };

/** "Weigh after cooking" (D704): tick what went into the pot, type the cooked weight, read each box's grams. Nothing is saved. */
export function DivideCooked({ parts, counts, lang }: { parts: Part[]; counts: { profile: Profile; count: number }[]; lang: KLang }) {
  const T = DIVIDE_T[lang];
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(parts.map((p) => p.partId)));
  const [cooked, setCooked] = useState("");
  const grams = Number(cooked.replace(/[^\d.]/g, ""));
  const chosen = parts.filter((p) => ticked.has(p.partId));
  const { rawTotal, rows } = useMemo(() => splitCooked(grams, chosen, counts), [grams, chosen, counts]);
  const hasPieces = chosen.some((p) => p.unit === "piece");
  const sum = rows.reduce((n, r) => n + r.cookedSubtotal, 0);

  return (
    <details className="mt-4 rounded-xl border-2 border-primary/30 bg-primary/5 p-4 print:hidden" data-tour="divide-cooked">
      <summary className="cursor-pointer text-lg font-semibold text-primary">{T.title}</summary>
      <p className="mt-2 text-base text-muted-foreground">{T.intro}</p>

      <fieldset className="mt-3">
        <legend className="text-sm font-semibold">{T.cookedTogether}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {parts.map((p) => (
            <label key={p.partId} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-base has-[input:checked]:border-primary">
              <input type="checkbox" className="size-5 accent-primary" checked={ticked.has(p.partId)}
                onChange={(e) => setTicked((s) => { const n = new Set(s); if (e.target.checked) n.add(p.partId); else n.delete(p.partId); return n; })} />
              {p.name}
            </label>
          ))}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{T.untickHint}{hasPieces ? ` ${T.piecesNote}` : ""}</p>
      </fieldset>

      <label className="mt-4 block">
        <span className="text-sm font-semibold">{T.cookedWeight}</span>
        <input type="text" inputMode="decimal" value={cooked} onChange={(e) => setCooked(e.target.value)} placeholder={T.placeholder}
          className="mt-1 block h-14 w-full max-w-xs rounded-lg border bg-white px-4 text-2xl font-semibold tabular-nums" />
      </label>

      {rows.length === 0 ? <p className="mt-3 text-base text-muted-foreground">{T.empty}</p> : (
        <div className="mt-4">
          <table className="w-full max-w-lg text-lg">
            <thead className="text-left text-sm text-muted-foreground">
              <tr><th className="py-1 pr-3">{T.size}</th><th className="py-1 pr-3 text-right">{T.boxes}</th><th className="py-1 pr-3 text-right">{T.eachBox}</th><th className="py-1 text-right">{T.total}</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.profile} className="border-t">
                  <td className="py-2 pr-3 font-medium">{profileLabel(r.profile)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">× {r.count}</td>
                  <td className="py-2 pr-3 text-right text-2xl font-bold tabular-nums text-primary">{r.cookedPerBox} g</td>
                  <td className="py-2 text-right tabular-nums text-muted-foreground">{r.cookedSubtotal} g</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t text-sm text-muted-foreground"><td className="py-1" colSpan={3}>{T.rawBatch}: {rawTotal} g</td><td className="py-1 text-right tabular-nums">{sum} g</td></tr></tfoot>
          </table>
          <p className="mt-2 text-sm text-muted-foreground">{T.check}</p>
        </div>
      )}
    </details>
  );
}
