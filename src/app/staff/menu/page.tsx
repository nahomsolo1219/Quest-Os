import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { SlotPicker } from "@/components/menu/slot-picker";
import { requirePageActor, serviceCtx } from "@/server/session";
import { libraryFor, menuOverview, type MealCard } from "@/server/services/menu";
import { formatBirr } from "@/domain/money";
import { SLOTS } from "@/domain/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Menu" };

const SLOT_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" } as const;

function cost(m: MealCard) {
  if (!m.costRange) return <span className="text-warning">Price missing</span>;
  const [lo, hi] = m.costRange;
  return <>{lo === hi ? formatBirr(lo) : `${formatBirr(lo)}–${formatBirr(hi)}`} a box{m.missingPrices ? <span className="text-warning"> · some prices missing</span> : null}</>;
}

export default async function MenuPage() {
  const actor = await requirePageActor("owner", "nutritionist");
  const ctx = await serviceCtx(actor);
  const o = await menuOverview(ctx);
  const options = Object.fromEntries(await Promise.all(SLOTS.map(async (s) => [s, await libraryFor(ctx, s)] as const)));

  return (
    <div className="space-y-6">
      <PageHeader title="Menu" description="Build meals from ingredients and choose what's on each menu. Every change recalculates the sizes, the kitchen sheets and the prices."
        actions={o.canEdit ? <Button asChild className="h-11"><Link href="/staff/menu/meals/new">New meal</Link></Button> : null} />
      <p className="rounded-xl border bg-muted/40 p-3 text-sm text-muted-foreground">
        Changes reach clients from the next week that locks (Thursday 18:00). Weeks already locked keep the meals that were ordered.
        Cost is ingredients only, from the smallest to the largest size.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        {o.menus.map((m) => (
          <section key={m.menu} aria-label={`Menu ${m.menu}`} className="rounded-2xl border bg-card p-4">
            <h2 className="text-lg font-semibold">{m.menu === "F" ? "Fasting, with fish" : m.menu === "G" ? "Fasting, no fish" : "HIJK".includes(m.menu) ? "Gena tsom, with fish" : `Menu ${m.menu}`} <span className="text-sm font-normal text-muted-foreground">· {m.days.length ? m.days.join(", ") : "not on any day"}{m.fasting ? ", for fasting clients" : ""}</span></h2>
            {m.menu === "F" ? <p className="mt-1 text-sm text-muted-foreground">No meat, eggs, dairy or injera. Fish: Nile perch and tuna. Keep breakfast and snack fish-free: the no-fish menu uses them too.</p> : null}
            {m.menu === "G" ? <p className="mt-1 text-sm text-muted-foreground">Tofu instead of fish. An empty slot uses the fish menu&apos;s meal, so only lunch and dinner need their own.</p> : null}
            <ul className="mt-3 divide-y">
              {m.slots.map(({ slot, meal }) => (
                <li key={slot} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase text-muted-foreground">{SLOT_LABEL[slot]}</p>
                      {meal ? (
                        <>
                          <Link href={`/staff/menu/meals/${meal.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{meal.name}</Link>
                          <p className="text-sm text-muted-foreground">{meal.kcal} kcal base · {cost(meal)}</p>
                        </>
                      ) : m.menu === "G" || "HIJK".includes(m.menu) ? <p className="text-sm text-muted-foreground">Same as the fish menu</p>
                        : m.menu === "F" ? <p className="text-sm text-muted-foreground">Same as that day&apos;s normal menu</p>
                        : <p className="text-sm text-warning">No meal. Choose one.</p>}
                    </div>
                    {o.canEdit ? <SlotPicker menu={m.menu} slot={slot} options={options[slot] ?? []} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section aria-label="Meal library" className="space-y-2">
        <h2 className="text-lg font-semibold">Meal library</h2>
        <p className="text-sm text-muted-foreground">Meals not on a menu right now. Use Change on a menu slot to put one on.</p>
        {o.library.length ? (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {o.library.map((meal) => (
              <li key={meal.id} className="rounded-xl border bg-card p-3">
                <p className="text-xs font-semibold uppercase text-muted-foreground">{SLOT_LABEL[meal.slot]}</p>
                <Link href={`/staff/menu/meals/${meal.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{meal.name}</Link>
                <p className="text-sm text-muted-foreground">{meal.kcal} kcal base · {cost(meal)}</p>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No spare meals yet. Make one with New meal.</p>}
      </section>
    </div>
  );
}
