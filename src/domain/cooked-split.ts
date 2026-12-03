// "Weigh after cooking" (D704): cook one batch, weigh it, and give each box its share of the cooked weight in
// proportion to its raw share. Pure functions: no I/O.
import type { Profile } from "./types";

/** Rough raw grams for things counted in pieces, so eggs in a batter count toward the shares. */
const PIECE_GRAMS: { match: RegExp; grams: number }[] = [
  { match: /white/i, grams: 33 },
  { match: /egg/i, grams: 50 },
  { match: /tortilla/i, grams: 45 },
  { match: /injera/i, grams: 120 },
];
export function pieceGrams(name: string): number {
  return PIECE_GRAMS.find((p) => p.match.test(name))?.grams ?? 50;
}

export type SplitPart = { name: string; unit: "g" | "piece"; perProfile: { profile: Profile; qty: number | null }[] };
export type SplitRow = { profile: Profile; count: number; rawPerBox: number; cookedPerBox: number; cookedSubtotal: number };

/** Raw grams one box of each profile puts into the batch, from the parts cooked together. */
export function rawPerBox(parts: SplitPart[], profile: Profile): number {
  let g = 0;
  for (const p of parts) {
    const q = p.perProfile.find((x) => x.profile === profile)?.qty;
    if (q == null) continue;
    g += p.unit === "piece" ? q * pieceGrams(p.name) : q;
  }
  return g;
}

/**
 * Each box's cooked grams: cooked total × (box raw ÷ batch raw), rounded to whole grams.
 * Empty when nothing was weighed or the batch has no raw weight.
 */
export function splitCooked(cookedGrams: number, parts: SplitPart[], counts: { profile: Profile; count: number }[]): { rawTotal: number; rows: SplitRow[] } {
  const base = counts.map((c) => ({ ...c, raw: rawPerBox(parts, c.profile) }));
  const rawTotal = base.reduce((n, b) => n + b.raw * b.count, 0);
  if (!(cookedGrams > 0) || rawTotal <= 0) return { rawTotal: Math.round(rawTotal), rows: [] };
  const rows = base.map((b) => {
    const cookedPerBox = Math.round((cookedGrams * b.raw) / rawTotal);
    return { profile: b.profile, count: b.count, rawPerBox: Math.round(b.raw), cookedPerBox, cookedSubtotal: cookedPerBox * b.count };
  });
  return { rawTotal: Math.round(rawTotal), rows };
}

/** Parts cooked in their own pot and weighed after cooking: the protein base, the carb base, the vegetables. */
export const POT_CATEGORIES = ["protein", "carb", "veg"] as const;
/** Under this many grams per box (honey, a spoon of sauce) a part is measured raw, not weighed after cooking. */
export const MIN_POT_GRAMS = 25;
export type PotPart = SplitPart & { partId: string; category: string };

/**
 * Separate pots (D705): one batch per gram part in a pot category (chicken alone, sweet potato alone), so each base
 * is shared out on its own. Everything else (oil, sauce, fruit, dairy, seasoning, pieces, small amounts under 25 g a box) is
 * added as listed in the per-size grams.
 */
export function separatePots<P extends PotPart>(parts: P[]): { pots: P[][]; asListed: P[] } {
  const pots: P[][] = [];
  const asListed: P[] = [];
  for (const p of parts) {
    const most = Math.max(0, ...p.perProfile.map((x) => x.qty ?? 0));
    if (p.unit === "g" && most >= MIN_POT_GRAMS && (POT_CATEGORIES as readonly string[]).includes(p.category)) pots.push([p]);
    else asListed.push(p);
  }
  return { pots, asListed };
}
