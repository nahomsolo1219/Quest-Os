import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { MealEditor } from "@/components/menu/meal-editor";
import { requirePageActor, serviceCtx } from "@/server/session";
import { mealEditorData } from "@/server/services/menu";
import { ServiceError } from "@/server/services/context";
import { profileLabel } from "@/domain/format";
import { formatBirr } from "@/domain/money";
import type { Ingredient } from "@/domain/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meal" };

export default async function MealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const actor = await requirePageActor("owner", "nutritionist");
  const ctx = await serviceCtx(actor);
  const { id } = await params;
  const { from } = await searchParams;
  const isNew = id === "new";
  const uuidRe = /^[0-9a-f-]{36}$/i;
  if (!isNew && !uuidRe.test(id)) notFound();
  let d;
  try {
    d = await mealEditorData(ctx, isNew ? (from && uuidRe.test(from) ? from : null) : id);
  } catch (e) {
    if (e instanceof ServiceError && e.code === "not_found") notFound();
    throw e;
  }
  const copy = isNew && !!d.meal;
  const title = isNew ? (copy ? "Copy of a meal" : "New meal") : d.meal!.name;

  return (
    <div className="space-y-5">
      <p><Link href="/staff/menu" className="text-sm text-primary underline-offset-4 hover:underline">← Menu</Link></p>
      <PageHeader title={title}
        description={isNew ? "Add the parts and ingredients. You'll see calories, macros and cost as you go." : d.meal!.menu ? `On menu ${d.meal!.menu}.` : "In the meal library (not on a menu)."}
        actions={!isNew && d.canEdit ? <Button asChild variant="outline" className="h-11"><Link href={`/staff/menu/meals/new?from=${d.meal!.id}`}>Make a copy</Link></Button> : null} />

      <MealEditor key={d.meal?.id ?? "new"} meal={d.meal} copy={copy} ingredients={d.ingredients as Ingredient[]} buffers={d.buffers} canEdit={d.canEdit} />

      {!isNew && d.sizes.length > 1 ? (
        <section aria-label="Each size" className="space-y-2">
          <h2 className="text-lg font-semibold">One box at each size</h2>
          <p className="text-sm text-muted-foreground">Worked out from the portions on the Profile table after the last save. Cost is ingredients only, before the waste buffer.</p>
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-muted/60 text-left">
                <tr><th className="p-3">Size</th><th className="p-3 text-right">kcal</th><th className="p-3 text-right">Protein</th><th className="p-3 text-right">Carbs</th><th className="p-3 text-right">Fat</th><th className="p-3 text-right">Cost a box</th></tr>
              </thead>
              <tbody>
                {d.sizes.map((r) => (
                  <tr key={r.profile} className="border-t">
                    <td className="p-3 font-medium">{r.profile === "base" ? "Base recipe" : profileLabel(r.profile)}</td>
                    <td className="p-3 text-right tabular-nums">{r.kcal}</td>
                    <td className="p-3 text-right tabular-nums">{r.proteinG} g</td>
                    <td className="p-3 text-right tabular-nums">{r.carbG} g</td>
                    <td className="p-3 text-right tabular-nums">{r.fatG} g</td>
                    <td className="p-3 text-right font-semibold tabular-nums">{r.costBirr == null ? "—" : formatBirr(Math.round(r.costBirr))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
