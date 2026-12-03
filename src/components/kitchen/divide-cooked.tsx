"use client";

import { useEffect, useState } from "react";
import { separatePots, splitCooked, type PotPart } from "@/domain/cooked-split";
import { profileLabel } from "@/domain/format";
import type { Profile } from "@/domain/types";
import { DIVIDE_T, type KLang } from "@/lib/kitchen-i18n";

type Counts = { profile: Profile; count: number }[];
type Strings = (typeof DIVIDE_T)["en"];

/**
 * "Weigh after cooking" (D704, D705). Separate pots by default: the protein base, the carb base and the vegetables
 * are each cooked alone, weighed and shared out by box size. "One mix" is for dishes mixed before cooking. Nothing is saved.
 */
export function DivideCooked({ mealId, parts, counts, lang }: { mealId: string; parts: PotPart[]; counts: Counts; lang: KLang }) {
  const T = DIVIDE_T[lang];
  const { pots, asListed } = separatePots(parts);
  const key = `qm-cook-mode:${mealId}`;
  const [mode, setModeState] = useState<"separate" | "mix">(pots.length ? "separate" : "mix");
  // Remember the choice per meal on this device, so baked oats stay "One mix" next week.
  useEffect(() => { try { const v = localStorage.getItem(key); if (v === "separate" || v === "mix") setModeState(v); } catch { /* private mode */ } }, [key]);
  const setMode = (m: "separate" | "mix") => { setModeState(m); try { localStorage.setItem(key, m); } catch { /* private mode */ } };

  return (
    <details className="mt-4 rounded-xl border-2 border-primary/30 bg-primary/5 p-4 print:hidden" data-tour="divide-cooked">
      <summary className="cursor-pointer text-lg font-semibold text-primary">{T.title}</summary>

      <div role="radiogroup" className="mt-3 inline-flex rounded-lg border bg-white p-1">
        {(["separate", "mix"] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
            className={`min-h-11 rounded-md px-4 text-base font-semibold ${mode === m ? "bg-primary text-primary-foreground" : "text-foreground"}`}>
            {m === "separate" ? T.separate : T.oneMix}
          </button>
        ))}
      </div>
      <p className="mt-2 text-base text-muted-foreground">{mode === "separate" ? T.separateHint : T.oneMixHint}</p>

      {mode === "separate" ? (
        <div className="mt-3 space-y-3">
          {pots.length === 0 ? <p className="text-base">{T.noPots}</p> : pots.map((pot) => (
            <Pot key={pot[0]!.partId} title={pot.map((p) => p.name).join(" + ")} parts={pot} counts={counts} T={T} />
          ))}
          {asListed.length ? (
            <p className="text-sm text-muted-foreground"><span className="font-semibold">{T.asListed}:</span> {asListed.map((p) => p.name).join(", ")}</p>
          ) : null}
        </div>
      ) : <OneMix parts={parts} counts={counts} T={T} />}
    </details>
  );
}

/** One pot: type its cooked weight, read each box's grams. */
function Pot({ title, parts, counts, T }: { title?: string; parts: PotPart[]; counts: Counts; T: Strings }) {
  const [cooked, setCooked] = useState("");
  const { rawTotal, rows } = splitCooked(Number(cooked.replace(/[^\d.]/g, "")), parts, counts);
  const sum = rows.reduce((n, r) => n + r.cookedSubtotal, 0);
  return (
    <div className="rounded-lg border bg-white p-3">
      {title ? <p className="text-lg font-semibold">{title} <span className="text-sm font-normal text-muted-foreground">· {T.rawBatch} {rawTotal} g</span></p> : null}
      <label className="mt-2 block">
        <span className="text-sm font-semibold">{T.potWeight}</span>
        <input type="text" inputMode="decimal" value={cooked} onChange={(e) => setCooked(e.target.value)} placeholder={T.placeholder}
          className="mt-1 block h-14 w-full max-w-xs rounded-lg border px-4 text-2xl font-semibold tabular-nums" />
      </label>
      {rows.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{T.empty}</p> : (
        <>
          <table className="mt-3 w-full max-w-lg text-lg">
            <thead className="text-left text-sm text-muted-foreground">
              <tr><th className="py-1 pr-3">{T.size}</th><th className="py-1 pr-3 text-right">{T.boxes}</th><th className="py-1 pr-3 text-right">{T.eachBox}</th><th className="py-1 text-right">{T.total}</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.profile} className="border-t">
                  <td className="py-2 pr-3 font-medium">{profileLabel(r.profile)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">× {r.count}</td>
                  <td className="py-2 pr-3 text-right text-2xl font-bold tabular-nums text-primary">{r.cookedPerBox} g</td>
                  <td className="whitespace-nowrap py-2 text-right tabular-nums text-muted-foreground">{r.cookedSubtotal} g</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t text-sm text-muted-foreground"><td className="py-1" colSpan={3}>{T.check}</td><td className="py-1 text-right tabular-nums">{sum} g</td></tr></tfoot>
          </table>
        </>
      )}
    </div>
  );
}

/** Everything mixed before cooking: tick what went in, one weight for the lot. */
function OneMix({ parts, counts, T }: { parts: PotPart[]; counts: Counts; T: Strings }) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(parts.map((p) => p.partId)));
  const chosen = parts.filter((p) => ticked.has(p.partId));
  return (
    <div className="mt-3">
      <fieldset>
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
        <p className="mt-1 text-sm text-muted-foreground">{T.untickHint}{chosen.some((p) => p.unit === "piece") ? ` ${T.piecesNote}` : ""}</p>
      </fieldset>
      <div className="mt-3"><Pot parts={chosen} counts={counts} T={T} /></div>
    </div>
  );
}
