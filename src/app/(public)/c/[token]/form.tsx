"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  DELIVERY, DELIVERY_LABEL, HUNGER, HUNGER_LABEL, MEALS_EATEN, MEALS_EATEN_LABEL, SCALE_LABEL,
  type Delivery, type Hunger, type MealsEaten,
} from "@/domain/checkin-form";
import { submitCheckinAction } from "./actions";

type Choice<T extends string | number> = { value: T; label: string };

/** A row of big tap buttons for one question. */
function Pick<T extends string | number>({ name, question, options, value, onChange, columns = 2 }: {
  name: string; question: string; options: Choice<T>[]; value: T | null; onChange: (v: T) => void; columns?: 2 | 3 | 5;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-semibold">{question}</legend>
      <div className={cn("grid gap-2", columns === 2 ? "grid-cols-2" : columns === 3 ? "grid-cols-3" : "grid-cols-5")}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button key={String(o.value)} type="button" name={name} aria-pressed={on} onClick={() => onChange(o.value)}
              className={cn("flex min-h-12 items-center justify-center gap-1 rounded-xl border-2 bg-card px-2 text-center text-sm font-medium transition-colors",
                on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/50")}>
              {on ? <Check aria-hidden className="size-4 shrink-0" /> : null}{o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const scale: Choice<number>[] = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n}` }));

export function CheckinFormClient({ token, firstName }: { token: string; firstName: string }) {
  const [weight, setWeight] = useState("");
  const [meals, setMeals] = useState<MealsEaten | null>(null);
  const [hunger, setHunger] = useState<Hunger | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [taste, setTaste] = useState<number | null>(null);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <div className="rounded-2xl border bg-card p-6 text-center">
        <h2 className="text-2xl font-semibold">Thank you, {firstName}!</h2>
        <p className="mt-2 text-muted-foreground">Your check-in is in. Your nutritionist will read it and get back to you if anything needs changing.</p>
      </div>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const missing = !meals ? "how many meals you ate" : !hunger ? "how full the meals kept you" : !energy ? "your energy"
      : !taste ? "how the food tasted" : !delivery ? "how the deliveries went" : null;
    if (missing) return setError(`Choose ${missing}.`);
    const w = weight.trim() ? Number(weight.replace(",", ".")) : null;
    if (w != null && (!Number.isFinite(w) || w < 30 || w > 250)) return setError("Enter your weight in kg (30–250), or leave it empty.");
    setError(null);
    start(async () => {
      const r = await submitCheckinAction({ token, answers: { weightKg: w, mealsEaten: meals, hunger, energy, taste, delivery, comment } });
      if (r.ok) setDone(true); else setError(r.error);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6 rounded-2xl border bg-card p-4 sm:p-6">
      <div className="space-y-2">
        <label htmlFor="ci-weight" className="font-semibold">Your weight this morning (kg)</label>
        <Input id="ci-weight" inputMode="decimal" placeholder="e.g. 68.5 (you can skip this)" className="h-12 text-base" value={weight} onChange={(e) => setWeight(e.target.value)} />
      </div>
      <Pick name="meals" question="How many of your meals did you eat this week?" value={meals} onChange={setMeals}
        options={MEALS_EATEN.map((v) => ({ value: v, label: MEALS_EATEN_LABEL[v] }))} />
      <Pick name="hunger" question="How full did the meals keep you?" value={hunger} onChange={setHunger} columns={3}
        options={HUNGER.map((v) => ({ value: v, label: HUNGER_LABEL[v] }))} />
      <div className="space-y-1">
        <Pick name="energy" question="Your energy this week (1 = very low, 5 = great)" value={energy} onChange={setEnergy} columns={5} options={scale} />
        {energy ? <p className="text-sm text-muted-foreground">{SCALE_LABEL[energy]}</p> : null}
      </div>
      <div className="space-y-1">
        <Pick name="taste" question="How did the food taste? (1 = bad, 5 = loved it)" value={taste} onChange={setTaste} columns={5} options={scale} />
        {taste ? <p className="text-sm text-muted-foreground">{SCALE_LABEL[taste]}</p> : null}
      </div>
      <Pick name="delivery" question="How did your deliveries go?" value={delivery} onChange={setDelivery} columns={3}
        options={DELIVERY.map((v) => ({ value: v, label: DELIVERY_LABEL[v] }))} />
      <div className="space-y-2">
        <label htmlFor="ci-comment" className="font-semibold">Anything we should change? (optional)</label>
        <Textarea id="ci-comment" rows={3} maxLength={1000} placeholder="A meal you loved or didn't like, more spice, less rice…" value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}
      <Button type="submit" className="h-12 w-full text-base" disabled={pending}>{pending ? "Sending…" : "Send check-in"}</Button>
    </form>
  );
}
