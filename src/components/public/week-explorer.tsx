"use client";

import { useState } from "react";
import type { PublicDish } from "@/server/services/public-menu";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SLOT: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
const GOALS = [{ v: "LEAN", label: "Lose fat" }, { v: "BUILD", label: "Build muscle" }] as const;
const SIZES = ["S", "M", "L"] as const;
const n = (x: number) => x.toLocaleString("en-US");

function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly { v: T; label: string }[] }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 text-sm font-semibold text-[#11301A]">{label}</legend>
      <div className="inline-flex rounded-full bg-[#11301A]/8 p-1">
        {options.map((o) => (
          <label key={o.v} className={`relative inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm font-bold transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[#11301A] ${value === o.v ? "bg-[#11301A] text-[#F3F9EB]" : "text-[#11301A] hover:bg-[#11301A]/8"}`}>
            <input type="radio" name={label} value={o.v} checked={value === o.v} onChange={() => onChange(o.v)} className="absolute opacity-0" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * "See your week" (D742): the visitor picks a goal, a size and a day and sees that day's real dishes with their
 * calories and macros at that size. Numbers come from the live menu; portions for a real client are set by the nutritionist.
 */
export function WeekExplorer({ profiles, today }: { profiles: Record<string, PublicDish[][]>; today: number }) {
  const [goal, setGoal] = useState<(typeof GOALS)[number]["v"]>("LEAN");
  const [size, setSize] = useState<(typeof SIZES)[number]>("M");
  const [day, setDay] = useState(today);
  const dishes = profiles[`${size}_${goal}`]?.[day] ?? [];
  const total = dishes.reduce((t, d) => ({ kcal: t.kcal + d.kcal, p: t.p + d.proteinG, c: t.c + d.carbG, f: t.f + d.fatG }), { kcal: 0, p: 0, c: 0, f: 0 });
  const macroKcal = total.p * 4 + total.c * 4 + total.f * 9 || 1;
  const bars = [
    { label: "Protein", grams: total.p, share: (total.p * 4) / macroKcal, color: "#11301A" },
    { label: "Carbs", grams: total.c, share: (total.c * 4) / macroKcal, color: "#8BC53F" },
    { label: "Fat", grams: total.f, share: (total.f * 9) / macroKcal, color: "#F28C28" },
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-12">
      <div className="min-w-0 space-y-5">
        <Segmented label="Your goal" value={goal} onChange={setGoal} options={GOALS} />
        <Segmented label="Meal size" value={size} onChange={setSize} options={SIZES.map((s) => ({ v: s, label: s }))} />
        <div aria-live="polite" className="rounded-3xl bg-[#11301A] p-5 text-[#F3F9EB] sm:p-6">
          <p className="text-sm font-semibold text-[#C9DCBE]">{DAY_NAMES[day]}, the whole day</p>
          <p className="mt-1 text-5xl font-extrabold leading-none tracking-tight tabular-nums">{n(total.kcal)}<span className="ml-2 text-lg font-bold text-[#C9DCBE]">kcal</span></p>
          <div className="mt-5 flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={bars.map((b) => `${b.label} ${Math.round(b.share * 100)}%`).join(", ")}>
            {bars.map((b) => <span key={b.label} className="h-full transition-[width] duration-500 ease-out" style={{ width: `${b.share * 100}%`, background: b.label === "Protein" ? "#F3F9EB" : b.color }} />)}
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            {bars.map((b) => (
              <div key={b.label}>
                <dt className="flex items-center gap-1.5 text-sm text-[#C9DCBE]"><span aria-hidden className="size-2.5 rounded-full" style={{ background: b.label === "Protein" ? "#F3F9EB" : b.color }} />{b.label}</dt>
                <dd className="text-2xl font-extrabold tabular-nums">{n(b.grams)}<span className="text-base font-bold"> g</span></dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="text-sm text-[#2E3830]/75">This is the standard portion for that size. Our nutritionist sets yours on your first call.</p>
      </div>

      <div className="min-w-0">
        <div role="tablist" aria-label="Day of the week" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {DAYS.map((d, i) => (
            <button key={d} type="button" role="tab" aria-selected={day === i} aria-controls="week-panel" onClick={() => setDay(i)}
              className={`min-h-11 min-w-11 flex-1 rounded-full px-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#11301A] ${day === i ? "bg-[#8BC53F] text-[#11301A]" : "bg-[#11301A]/8 text-[#11301A] hover:bg-[#11301A]/15"}`}>
              {d}{i === today ? <span className="sr-only"> (today)</span> : null}
            </button>
          ))}
        </div>
        <ul id="week-panel" role="tabpanel" aria-label={DAY_NAMES[day]} className="mt-4 divide-y divide-[#11301A]/12 rounded-3xl bg-[#FDFEFB] ring-1 ring-[#11301A]/10">
          {dishes.map((d) => (
            <li key={d.slot + d.name} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#4E7A1F]">{SLOT[d.slot] ?? d.slot}</p>
                <p className="text-lg font-bold leading-snug text-[#11301A]">{d.name}</p>
              </div>
              <p className="shrink-0 text-sm tabular-nums text-[#2E3830]">
                <span className="text-base font-extrabold text-[#11301A]">{n(d.kcal)} kcal</span>
                <span className="mx-2 text-[#2E3830]/40" aria-hidden>|</span>
                {d.proteinG} g protein, {d.carbG} g carbs, {d.fatG} g fat
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
