"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useAction } from "@/components/owner/use-action";
import { setNutritionAction } from "@/app/staff/nutrition/actions";

type Macro = { kcal: number; proteinG: number; carbG: number; fatG: number };
type Size = "S" | "M" | "L";
type Goal = "lean" | "build";

const n = (label: string, max: number) => z.number({ error: `${label}: enter a number.` }).int(`${label}: whole numbers only.`).min(1, `${label} must be above 0.`).max(max, `${label} is too high.`);
const schema = z.object({
  size: z.enum(["S", "M", "L"]), goal: z.enum(["lean", "build"]),
  kcalTarget: n("Calories", 6000), proteinG: n("Protein", 600), carbG: n("Carbs", 900), fatG: n("Fat", 400), note: z.string().max(500).optional(),
});
type Values = z.infer<typeof schema>;

const SIZE_NAME: Record<Size, string> = { S: "Small", M: "Medium", L: "Large" };
const GOAL_NAME: Record<Goal, string> = { lean: "Lose fat (Lean)", build: "Build muscle (Build)" };

/**
 * Calories and size (D717). Two taps: pick the goal, pick the size (each size shows its calories; the calculator's pick is
 * marked "Suggested"). The numbers fill themselves. Typing different numbers by hand is tucked away and saved as an override.
 */
export function SetNutritionForm({ clientId, defaults, suggestion, presets, help, onSaved }: {
  clientId: string;
  defaults: Values;
  suggestion: (Macro & { size: Size; goal: Goal }) | null;
  presets: Record<Goal, Record<Size, Macro>>;
  help: string;
  onSaved?: () => void;
}) {
  const { pending, run } = useAction();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });
  const { register, handleSubmit, setValue, watch, formState: { errors } } = form;
  const size = watch("size");
  const goal = watch("goal");
  const kcal = watch("kcalTarget");
  const [p, c, f] = [watch("proteinG"), watch("carbG"), watch("fatG")];
  const choose = (s: Size, g: Goal) => {
    const m = presets[g][s];
    setValue("size", s); setValue("goal", g);
    setValue("kcalTarget", m.kcal); setValue("proteinG", m.proteinG); setValue("carbG", m.carbG); setValue("fatG", m.fatG);
  };
  const num = { valueAsNumber: true } as const;
  const err = (m?: string) => (m ? <p className="text-sm text-danger">{m}</p> : null);
  const tile = (on: boolean) => cn("relative flex min-h-16 flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center transition-colors",
    on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50");

  return (
    <form className="space-y-5" onSubmit={handleSubmit((v) => run(() => setNutritionAction({ clientId, ...v }), () => { form.reset(v); onSaved?.(); }))}>
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">1. Their goal</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["lean", "build"] as const).map((g) => (
            <button key={g} type="button" aria-pressed={goal === g} className={tile(goal === g)} onClick={() => choose(size, g)}>
              <span className="flex items-center gap-1 font-semibold">{goal === g ? <Check aria-hidden className="size-4" /> : null}{GOAL_NAME[g]}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">2. Their size</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["S", "M", "L"] as const).map((s) => {
            const on = size === s;
            const suggested = suggestion?.size === s && suggestion.goal === goal;
            return (
              <button key={s} type="button" aria-pressed={on} className={tile(on)} onClick={() => choose(s, goal)}>
                <span className="text-lg font-semibold">{SIZE_NAME[s]}</span>
                <span className={on ? "text-sm" : "text-sm text-muted-foreground"}>{presets[goal][s].kcal} kcal</span>
                {suggested ? <span className={cn("mt-1 rounded-full px-2 text-xs font-medium", on ? "bg-primary-foreground/20" : "bg-success/15 text-success")}>Suggested</span> : null}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="rounded-xl bg-muted/60 p-3">
        <p className="text-sm text-muted-foreground">Each day they get</p>
        <p className="text-lg font-semibold tabular-nums">{Number.isFinite(kcal) ? kcal : "–"} kcal</p>
        <p className="text-sm tabular-nums">Protein {Number.isFinite(p) ? p : "–"} g · Carbs {Number.isFinite(c) ? c : "–"} g · Fat {Number.isFinite(f) ? f : "–"} g</p>
      </div>

      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer font-medium">Type different numbers (rare)</summary>
        <p className="mt-2 text-sm text-muted-foreground">Only when you need exact numbers, for example for a medical reason. Picking a size again puts the standard numbers back.</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([["kcalTarget", "Calories (kcal)"], ["proteinG", "Protein (g)"], ["carbG", "Carbs (g)"], ["fatG", "Fat (g)"]] as const).map(([k, label]) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`nf-${k}`}>{label}</Label>
              <Input id={`nf-${k}`} type="number" inputMode="numeric" className="h-11" {...register(k, num)} />
              {err(errors[k]?.message)}
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="nf-note">Why (optional)</Label>
          <Textarea id="nf-note" rows={2} {...register("note")} />
        </div>
      </details>

      <p className="text-sm text-muted-foreground">{help}</p>
      <Button type="submit" className="h-12 w-full sm:w-auto" disabled={pending}>Save</Button>
    </form>
  );
}
