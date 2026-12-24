"use client";

import { whatsappUrl } from "@/lib/contact";
import { useEffect, useRef, useState, useTransition } from "react";
import { Calculator } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChoiceGroup } from "@/components/public/choice-group";
import { ACTIVITY_LABELS, GOAL_LABELS, SEX_LABELS, SIZE_LABELS } from "@/components/public/labels";
import { NativeSelect } from "@/components/client/native-select";
import { FieldError } from "@/components/client/field-error";
import { GOAL_REASONS, goalTimeline, suggestNutrition, timelineLabel, type GoalReason, type NutritionSuggestion } from "@/domain/nutrition";
import type { NutritionSettings } from "@/domain/settings";
import { ACTIVITIES, GOALS, SEXES } from "@/domain/types";
import { PhoneInput } from "@/components/public/phone-input";
import { calculatorLeadAction } from "./actions";
import { S } from "./strings";

export const bodySchema = z.object({
  sex: z.enum(SEXES, "Choose male or female."),
  age: z.number("Enter your age.").int("Whole years.").min(14, "Age 14 to 90.").max(90, "Age 14 to 90."),
  weightKg: z.number("Enter your weight.").min(30, "Weight 30 to 250 kg.").max(250, "Weight 30 to 250 kg."),
  heightCm: z.number("Enter your height.").min(120, "Height 120 to 230 cm.").max(230, "Height 120 to 230 cm."),
  activity: z.enum(ACTIVITIES, "Choose how active you are."),
  goal: z.enum(GOALS, "Choose Lean or Build."),
});
type Body = z.infer<typeof bodySchema>;

export function CalculatorForm({ nutrition }: { nutrition: NutritionSettings }) {
  const form = useForm<Body>({ resolver: zodResolver(bodySchema), defaultValues: { activity: "moderate" } });
  const [result, setResult] = useState<{ body: Body; targetKg: number | null; s: NutritionSuggestion } | null>(null);
  const [target, setTarget] = useState("");
  const [targetError, setTargetError] = useState<string | null>(null);
  // the gate (D744): the result shows once the visitor has left a name and WhatsApp number
  const [reason, setReason] = useState<GoalReason | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const e = form.formState.errors;
  const resultRef = useRef<HTMLElement>(null);
  // on phones the result is below the form: bring it into view after Calculate and after the gate opens
  useEffect(() => {
    if (result && window.matchMedia("(max-width: 1023px)").matches) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result, unlocked]);

  const onSubmit = form.handleSubmit((body) => {
    // target weight is optional: empty means none
    const t = target.trim() === "" ? null : Number(target);
    if (t !== null && (!Number.isFinite(t) || t < 30 || t > 250)) { setTargetError(S.targetError); return; }
    setTargetError(null);
    setResult({ body, targetKg: t, s: suggestNutrition(body, nutrition) });
  });

  function openGate(ev: React.FormEvent) {
    ev.preventDefault();
    if (!result) return;
    setGateError(null);
    start(async () => {
      const r = await calculatorLeadAction({ name, phone, body: result.body, result: { size: result.s.size, targetKcal: result.s.targetKcal }, targetKg: result.targetKg, reason, website });
      if (r.ok) setUnlocked(true); else setGateError(r.error);
    });
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2 lg:items-start">
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-6" noValidate>
        <ChoiceGroup name="sex" legend={S.sex} value={form.watch("sex")} onChange={(v) => form.setValue("sex", v, { shouldValidate: true })}
          options={SEXES.map((v) => ({ value: v, label: SEX_LABELS[v] }))} />
        <FieldError message={e.sex?.message} />
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="age">{S.age}</Label>
            <Input id="age" type="number" inputMode="numeric" className="h-11" {...form.register("age", { valueAsNumber: true })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="weightKg">{S.weight}</Label>
            <Input id="weightKg" type="number" inputMode="decimal" step="0.1" className="h-11" {...form.register("weightKg", { valueAsNumber: true })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="heightCm">{S.height}</Label>
            <Input id="heightCm" type="number" inputMode="numeric" className="h-11" {...form.register("heightCm", { valueAsNumber: true })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="targetKg">{S.targetWeight}</Label>
            <Input id="targetKg" type="number" inputMode="decimal" step="0.1" className="h-11" placeholder={S.optionalPlaceholder} value={target} onChange={(ev) => setTarget(ev.target.value)} />
          </div>
        </div>
        <FieldError message={e.age?.message ?? e.weightKg?.message ?? e.heightCm?.message ?? targetError ?? undefined} />
        <div className="space-y-1.5">
          <Label htmlFor="activity">{S.activity}</Label>
          <NativeSelect id="activity" className="bg-card" {...form.register("activity")}>
            {ACTIVITIES.map((a) => <option key={a} value={a}>{ACTIVITY_LABELS[a]}</option>)}
          </NativeSelect>
        </div>
        <ChoiceGroup name="goal" legend={S.goal} value={form.watch("goal")} onChange={(v) => form.setValue("goal", v, { shouldValidate: true })}
          options={GOALS.map((g) => ({ value: g, label: GOAL_LABELS[g].title, hint: GOAL_LABELS[g].hint }))} />
        <FieldError message={e.goal?.message} />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{S.reasonLegend(form.watch("goal"))} <span className="font-normal text-muted-foreground">{S.optional}</span></legend>
          <div className="flex flex-wrap gap-2">
            {GOAL_REASONS.map((r) => (
              <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(reason === r ? null : r)}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${reason === r ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>
                {S.reasons[r]}
              </button>
            ))}
          </div>
        </fieldset>
        <Button type="submit" className="h-12 w-full text-base">{S.calculate}</Button>
      </form>

      {result && !unlocked ? (
        <section ref={resultRef} aria-live="polite" className="scroll-mt-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-6 lg:sticky lg:top-6">
          <h2 className="text-2xl font-bold tracking-tight text-primary">{S.gateTitle}</h2>
          <p className="mt-1 text-muted-foreground">{S.gateText}</p>
          <form onSubmit={openGate} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="gate-name">{S.gateName}</Label>
              <Input id="gate-name" autoComplete="name" required maxLength={80} className="h-11" value={name} onChange={(ev) => setName(ev.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gate-phone">{S.gatePhone}</Label>
              <PhoneInput id="gate-phone" placeholder="9XX XXX XXX" required value={phone} onChange={(ev) => setPhone(ev.target.value)} />
            </div>
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(ev) => setWebsite(ev.target.value)} className="absolute left-[-9999px] h-0 w-0 opacity-0" />
            {gateError ? <p role="alert" className="text-sm text-danger">{gateError}</p> : null}
            <Button type="submit" className="h-12 w-full text-base" disabled={pending}>{S.gateButton}</Button>
            <p className="text-center text-xs text-muted-foreground">{S.gateNote}</p>
          </form>
        </section>
      ) : result ? (
        <section ref={resultRef} aria-live="polite" className="scroll-mt-4 space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-6 lg:sticky lg:top-6">
          <h2 className="text-lg font-bold text-primary">{S.resultTitle}</h2>
          <p className="rounded-lg bg-success-soft p-3 text-sm font-medium text-success">{S.sentNote}</p>
          {(() => {
            const t = goalTimeline({ weightKg: result.body.weightKg, targetKg: result.targetKg, heightCm: result.body.heightCm, goal: result.body.goal });
            if (t.kind === "none") return null;
            return (
              <div className="rounded-xl border-2 border-lime/60 bg-accent p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{S.timelineTitle(result.targetKg!)}</p>
                {t.kind === "ok" ? (
                  <>
                    <p className="stat-number mt-1 text-3xl">{timelineLabel(t)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{S.timelineNote(t.kg, t.direction)}</p>
                  </>
                ) : <p className="mt-1 text-sm">{t.kind === "too_low" ? S.timelineTooLow : S.timelineMismatch}</p>}
              </div>
            );
          })()}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{S.tdee}</p>
              <p className="stat-number text-3xl">{result.s.tdee.toLocaleString("en-US")}</p>
              <p className="text-xs text-muted-foreground">{S.tdeeUnit}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{S.target}</p>
              <p className="stat-number text-3xl">{result.s.targetKcal.toLocaleString("en-US")}</p>
              <p className="text-xs text-muted-foreground">kcal · {GOAL_LABELS[result.body.goal].title}</p>
            </div>
          </div>
          <div className="rounded-xl bg-primary p-4 text-primary-foreground">
            <p className="text-xs font-medium uppercase tracking-wide text-lime">{S.size}</p>
            <p className="stat-number text-5xl">{result.s.size}<span className="ml-2 text-xl font-bold">{SIZE_LABELS[result.s.size]}</span></p>
            <p className="mt-1 text-sm text-primary-foreground/90">{S.sizeNote(result.s.sizeKcal)}</p>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{S.macros}</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[["Protein", result.s.proteinG], ["Carbs", result.s.carbG], ["Fat", result.s.fatG]].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-muted p-2">
                  <p className="stat-number text-2xl">{v} g</p>
                  <p className="text-xs text-muted-foreground">{l}</p>
                </div>
              ))}
            </div>
          </div>
          <Button asChild className="h-12 w-full text-base"><a href={whatsappUrl(S.whatsappMessage(result.s.size, result.s.targetKcal, GOAL_LABELS[result.body.goal].title))} target="_blank" rel="noreferrer">{S.cta}</a></Button>
          <p className="text-center text-sm text-muted-foreground">{S.ctaNote}</p>
        </section>
      ) : (
        <section className="hidden rounded-2xl border border-dashed border-sage/60 p-6 text-center lg:block">
          <Calculator className="mx-auto size-8 text-sage" aria-hidden />
          <p className="mt-2 font-semibold text-primary">{S.emptyTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">{S.emptyText}</p>
        </section>
      )}
    </div>
  );
}
