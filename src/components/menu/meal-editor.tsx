"use client";

// Meal editor (D709): parts made of ingredients, with the base recipe's calories, macros and cost worked out
// as you type. Saving recomputes every size on the server.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveMealAction } from "@/app/staff/menu/actions";
import { useAction } from "@/components/ops/use-action";
import { formatBirr } from "@/domain/money";
import { partBaseQty } from "@/domain/menu-builder";
import { indexIngredients, ingredientUse, itemMacros, mealCost, mealMacros, resolveMeal, roundMacros } from "@/domain/recipes";
import type { PricingSettings } from "@/domain/settings";
import { PART_CATEGORIES, SLOTS, type Ingredient, type Meal, type PartCategory, type Slot } from "@/domain/types";

type Row = { key: string; ingredientId: string; qty: string };
type PartDraft = { key: string; id: string | null; name: string; category: PartCategory; unit: "g" | "piece"; rows: Row[] };

const CATEGORY_LABEL: Record<PartCategory, string> = {
  protein: "Protein", carb: "Carb", fat: "Fat / oil", veg: "Vegetable", dairy: "Dairy", fruit: "Fruit", sauce: "Sauce", seasoning: "Seasoning",
};
const SLOT_LABEL: Record<Slot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
let n = 0;
const key = () => `k${++n}`;

function toDraft(meal: Meal | null): PartDraft[] {
  if (!meal) return [{ key: key(), id: null, name: "", category: "protein", unit: "g", rows: [{ key: key(), ingredientId: "", qty: "" }] }];
  return [...meal.parts].sort((a, b) => a.sort - b.sort).map((p) => ({
    key: key(), id: p.id, name: p.name, category: p.category, unit: p.unit,
    rows: p.ingredients.map((i) => ({ key: key(), ingredientId: i.ingredientId, qty: String(i.qty) })),
  }));
}

export function MealEditor({ meal, copy, ingredients, buffers, canEdit }: {
  meal: Meal | null; copy: boolean; ingredients: Ingredient[]; buffers: PricingSettings["buffers"]; canEdit: boolean;
}) {
  const router = useRouter();
  const { run, pending } = useAction();
  const editingId = meal && !copy ? meal.id : null;
  const [name, setName] = useState(meal ? (copy ? `${meal.name} (copy)` : meal.name) : "");
  const [description, setDescription] = useState(meal?.description ?? "");
  const [slot, setSlot] = useState<Slot>(meal?.slot ?? "lunch");
  const [keepsDays, setKeepsDays] = useState(String(meal?.keepsDays ?? 3));
  const [pantry, setPantry] = useState((meal?.pantry ?? []).join(", "));
  const [draft, setDraft] = useState<PartDraft[]>(() => toDraft(meal).map((p) => (copy ? { ...p, id: null } : p)));
  const onMenu = !!meal && !copy && meal.menu !== null;

  const idx = useMemo(() => indexIngredients(ingredients), [ingredients]);
  const byGroup = useMemo(() => {
    const g = new Map<string, Ingredient[]>();
    for (const i of [...ingredients].sort((a, b) => a.name.localeCompare(b.name))) g.set(i.foodGroup, [...(g.get(i.foodGroup) ?? []), i]);
    return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [ingredients]);

  // The base recipe as typed so far, worked out with the same maths the kitchen and pricing use.
  const live = useMemo(() => {
    const parts = draft.map((p, i) => {
      const ings = p.rows.map((r) => ({ ingredientId: r.ingredientId, qty: Number(r.qty) })).filter((r) => idx[r.ingredientId] && r.qty > 0);
      return { id: p.key, mealId: "draft", name: p.name || `Part ${i + 1}`, category: p.category, unit: p.unit, baseQty: partBaseQty(ings.map((x) => x.qty)), ingredients: ings, sort: i };
    });
    const m: Meal = { id: "draft", code: "draft", menu: null, slot, name, description, keepsDays: 3, parts };
    const resolved = resolveMeal(m);
    const cost = mealCost(ingredientUse(resolved, idx), idx, buffers);
    const perPart = Object.fromEntries(resolved.items.map((it) => {
      const c = mealCost(ingredientUse([it], idx), idx);
      return [it.partId, { macros: roundMacros(itemMacros(it, idx)), qty: it.qty, cost: c.costBirr }];
    }));
    return { macros: roundMacros(mealMacros(resolved, idx)), cost, perPart };
  }, [draft, idx, buffers, slot, name, description]);

  const setPart = (k: string, f: (p: PartDraft) => PartDraft) => setDraft((d) => d.map((p) => (p.key === k ? f(p) : p)));

  function save() {
    run(() => saveMealAction({
      id: editingId, name, description, slot, keepsDays: Number(keepsDays) || 3,
      pantry: pantry.split(",").map((s) => s.trim()).filter(Boolean),
      parts: draft.map((p) => ({ id: p.id, name: p.name, category: p.category, unit: p.unit,
        ingredients: p.rows.filter((r) => r.ingredientId).map((r) => ({ ingredientId: r.ingredientId, qty: Number(r.qty) || 0 })) })),
    }), { refresh: !!editingId, onDone: (d) => { if (!editingId) router.push(`/staff/menu/meals/${d.id}`); } });
  }

  const disabled = !canEdit;
  return (
    <form className="grid gap-6 lg:grid-cols-[1fr_320px]" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="space-y-5">
        <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="meal-name">Meal name</Label>
            <Input id="meal-name" className="h-11" value={name} onChange={(e) => setName(e.target.value)} disabled={disabled} required />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="meal-desc">Short description (clients see this)</Label>
            <Textarea id="meal-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} disabled={disabled} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="meal-slot">Meal of the day</Label>
            <select id="meal-slot" className="h-11 w-full rounded-md border bg-background px-3" value={slot} onChange={(e) => setSlot(e.target.value as Slot)} disabled={disabled || onMenu}>
              {SLOTS.map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}
            </select>
            {onMenu ? <p className="text-xs text-muted-foreground">On menu {meal!.menu}. Change the slot from the menu page.</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="meal-keeps">Keeps for (days)</Label>
            <Input id="meal-keeps" type="number" min={1} max={7} className="h-11" value={keepsDays} onChange={(e) => setKeepsDays(e.target.value)} disabled={disabled} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="meal-pantry">Pantry items (not weighed, comma separated)</Label>
            <Input id="meal-pantry" className="h-11" placeholder="salt, pepper, cinnamon" value={pantry} onChange={(e) => setPantry(e.target.value)} disabled={disabled} />
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Parts of the meal</h2>
          <p className="text-sm text-muted-foreground">One part per thing the kitchen cooks or portions: e.g. Chicken, Rice, Sauce. Amounts are for the base recipe; the app sizes them for each client.</p>
          {draft.map((p, pi) => {
            const pp = live.perPart[p.key];
            return (
              <fieldset key={p.key} className="space-y-3 rounded-2xl border bg-card p-4">
                <legend className="sr-only">Part {pi + 1}</legend>
                <div className="grid gap-2 sm:grid-cols-[1fr_150px_120px_auto]">
                  <Input aria-label={`Part ${pi + 1} name`} placeholder="Part name, e.g. Chicken" className="h-11" value={p.name} disabled={disabled}
                    onChange={(e) => setPart(p.key, (x) => ({ ...x, name: e.target.value }))} />
                  <select aria-label={`Part ${pi + 1} type`} className="h-11 rounded-md border bg-background px-2" value={p.category} disabled={disabled}
                    onChange={(e) => setPart(p.key, (x) => ({ ...x, category: e.target.value as PartCategory }))}>
                    {PART_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                  </select>
                  <select aria-label={`Part ${pi + 1} measured in`} className="h-11 rounded-md border bg-background px-2" value={p.unit} disabled={disabled}
                    onChange={(e) => setPart(p.key, (x) => ({ ...x, unit: e.target.value as "g" | "piece" }))}>
                    <option value="g">Grams</option>
                    <option value="piece">Pieces</option>
                  </select>
                  {canEdit && draft.length > 1 ? (
                    <Button type="button" variant="ghost" className="h-11" aria-label={`Remove part ${pi + 1}`} onClick={() => setDraft((d) => d.filter((x) => x.key !== p.key))}><Trash2 className="size-4" /></Button>
                  ) : <span />}
                </div>
                <ul className="space-y-2">
                  {p.rows.map((r, ri) => (
                    <li key={r.key} className="grid grid-cols-[1fr_110px_auto] gap-2">
                      <select aria-label={`Part ${pi + 1} ingredient ${ri + 1}`} className="h-11 min-w-0 rounded-md border bg-background px-2" value={r.ingredientId} disabled={disabled}
                        onChange={(e) => setPart(p.key, (x) => ({ ...x, rows: x.rows.map((y) => (y.key === r.key ? { ...y, ingredientId: e.target.value } : y)) }))}>
                        <option value="">Choose ingredient…</option>
                        {byGroup.map(([g, list]) => (
                          <optgroup key={g} label={g[0]!.toUpperCase() + g.slice(1)}>
                            {list.map((i) => <option key={i.id} value={i.id}>{i.name}{i.costPerUnitBirr == null ? " (no price)" : ""}</option>)}
                          </optgroup>
                        ))}
                      </select>
                      <div className="relative">
                        <Input aria-label={`Part ${pi + 1} ingredient ${ri + 1} amount`} inputMode="decimal" className="h-11 pr-9 text-right tabular-nums" value={r.qty} disabled={disabled}
                          onChange={(e) => setPart(p.key, (x) => ({ ...x, rows: x.rows.map((y) => (y.key === r.key ? { ...y, qty: e.target.value.replace(/[^\d.]/g, "") } : y)) }))} />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{p.unit === "g" ? "g" : "pc"}</span>
                      </div>
                      {canEdit ? (
                        <Button type="button" variant="ghost" className="h-11" aria-label="Remove ingredient"
                          onClick={() => setPart(p.key, (x) => ({ ...x, rows: x.rows.length > 1 ? x.rows.filter((y) => y.key !== r.key) : x.rows }))}><Trash2 className="size-4" /></Button>
                      ) : <span />}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {canEdit ? (
                    <Button type="button" variant="outline" size="sm" className="h-9"
                      onClick={() => setPart(p.key, (x) => ({ ...x, rows: [...x.rows, { key: key(), ingredientId: "", qty: "" }] }))}><Plus className="size-4" /> Ingredient</Button>
                  ) : <span />}
                  {pp ? (
                    <p className="text-sm tabular-nums text-muted-foreground">
                      {pp.qty} {p.unit === "g" ? "g" : "pc"} · {pp.macros.kcal} kcal · P {pp.macros.proteinG} · C {pp.macros.carbG} · F {pp.macros.fatG} · {pp.cost == null ? "price missing" : formatBirr(Math.round(pp.cost))}
                    </p>
                  ) : null}
                </div>
              </fieldset>
            );
          })}
          {canEdit ? (
            <Button type="button" variant="outline" className="h-11"
              onClick={() => setDraft((d) => [...d, { key: key(), id: null, name: "", category: "carb", unit: "g", rows: [{ key: key(), ingredientId: "", qty: "" }] }])}>
              <Plus className="size-4" /> Add a part
            </Button>
          ) : null}
        </div>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-2xl border bg-card p-4">
          <h2 className="text-sm font-semibold text-muted-foreground">Base recipe, one box</h2>
          <p className="stat-number mt-1 text-3xl">{live.macros.kcal} <span className="text-base font-semibold text-muted-foreground">kcal</span></p>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-lg bg-muted/60 p-2"><dt className="text-muted-foreground">Protein</dt><dd className="font-semibold tabular-nums">{live.macros.proteinG} g</dd></div>
            <div className="rounded-lg bg-muted/60 p-2"><dt className="text-muted-foreground">Carbs</dt><dd className="font-semibold tabular-nums">{live.macros.carbG} g</dd></div>
            <div className="rounded-lg bg-muted/60 p-2"><dt className="text-muted-foreground">Fat</dt><dd className="font-semibold tabular-nums">{live.macros.fatG} g</dd></div>
          </dl>
          <div className="mt-3 border-t pt-3 text-sm">
            {live.cost.costBirr == null ? (
              <p className="text-warning">No price yet for: {live.cost.missing.join(", ") || "—"}. Add it in Settings › Ingredients.</p>
            ) : (
              <>
                <p className="flex justify-between"><span>Ingredient cost</span><span className="font-semibold tabular-nums">{formatBirr(Math.round(live.cost.costBirr))}</span></p>
                <p className="flex justify-between text-muted-foreground"><span>With waste buffer</span><span className="tabular-nums">{formatBirr(Math.round(live.cost.bufferedBirr!))}</span></p>
              </>
            )}
          </div>
        </div>
        {canEdit ? (
          <Button type="submit" className="h-12 w-full text-base" disabled={pending}>{pending ? "Saving…" : editingId ? "Save meal" : "Create meal"}</Button>
        ) : null}
        <p className="text-xs text-muted-foreground">Saving recalculates every size, so it takes a few seconds.</p>
      </aside>
    </form>
  );
}
