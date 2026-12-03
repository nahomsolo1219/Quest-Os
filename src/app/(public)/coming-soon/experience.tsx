"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Dumbbell, Flame, Salad } from "lucide-react";
import { PhoneInput } from "@/components/public/phone-input";
import { joinWaitlistAction } from "./actions";
import type { Fasting, Goal } from "./boxes";
import styles from "./experience.module.css";

const GOALS = [
  { value: "lose", label: "Lose fat", hint: "Lighter portions, high protein", Icon: Flame },
  { value: "healthy", label: "Eat better", hint: "Balanced meals, every day", Icon: Salad },
  { value: "build", label: "Build muscle", hint: "Bigger portions, more protein", Icon: Dumbbell },
] as const satisfies readonly { value: Goal; label: string; hint: string; Icon: unknown }[];

/** Three goal cards: icon, name, one line on what it means. Radio inputs underneath, so keyboards work. */
function GoalCards({ value, onChange }: { value: Goal; onChange: (g: Goal) => void }) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className={styles.legend}>What’s your goal?</legend>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {GOALS.map(({ value: v, label, hint, Icon }, i) => {
          const on = value === v;
          return (
            <label key={v} style={{ "--i": i } as React.CSSProperties} className={`${styles.goalIn} relative flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors has-[input:focus-visible]:outline has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[#8BC53F] sm:flex-col sm:items-start sm:gap-2 sm:py-4 ${on ? "border-[#11301A] bg-[#11301A] text-[#F3F9EB]" : "border-[#11301A]/15 bg-white/70 text-[#11301A] hover:border-[#11301A]/50"}`}>
              <input type="radio" name="goal" value={v} checked={on} onChange={() => onChange(v)} className="absolute opacity-0" />
              <span className={`${on ? styles.picked : ""} flex size-10 shrink-0 items-center justify-center rounded-full ${on ? "bg-[#8BC53F] text-[#11301A]" : "bg-[#EAF3DD] text-[#4E7A1F]"}`}>
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-base font-bold leading-tight">{label}</span>
                <span className={`text-sm leading-snug ${on ? "text-[#C9DCBE]" : "text-[#4A574C]"}`}>{hint}</span>
              </span>
              {on ? <Check className="ml-auto size-5 text-[#8BC53F] sm:absolute sm:right-3 sm:top-3" aria-hidden /> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Experience({ source, daysLeft }: { source: string | null; daysLeft: number }) {
  const [goal, setGoal] = useState<Goal>("healthy");
  const fasting: Fasting = "none"; // not asked on the waitlist; asked at sign-up
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<{ position: number | null } | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await joinWaitlistAction({ name, phone, areaId: null, goal, fasting, telegram: false, source, website });
      if (r.ok) setJoined({ position: r.data.position });
      else setError(r.error);
    });
  }

  return (
    <div className="relative mx-auto flex w-full max-w-xl flex-col gap-8 text-[#2E3830]">
      <div className="text-center">
        <h1 className={`${styles.headline} mx-auto`} aria-label="Macros on point. Food that actually slaps.">
          {["Macros", "on", "point.", "Food", "that", "actually"].map((w, i) => (
            <span key={w} aria-hidden className={styles.word} style={{ "--i": i } as React.CSSProperties}>{w}&nbsp;</span>
          ))}
          <span aria-hidden className={styles.word} style={{ "--i": 6 } as React.CSSProperties}><span className={styles.slaps}>slaps.</span></span>
        </h1>
        <p className={`${styles.lede} ${styles.fadeUp} mx-auto`}>Fresh meals weighed to your calories and protein, delivered in Addis Ababa.</p>
      </div>

      <div className={`${styles.cardIn} rounded-3xl bg-[#F3F9EB]/95 p-5 shadow-[0_30px_60px_-30px_rgba(17,48,26,0.45)] ring-1 ring-[#11301A]/10 backdrop-blur sm:p-8`}>
        {joined ? (
          <div className={styles.done} role="status">
            <h2 className={styles.formTitle}>{joined.position ? `You’re number ${joined.position} on the waitlist.` : "You’re on the waitlist."}</h2>
            <p>We’ll message you on WhatsApp before we open on Monday 7 December.</p>
            <p className={styles.doneLinks}><Link href="/calculator">Find my exact calories</Link></p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className={styles.form}>
            <p className={styles.opens}>
              We open Monday 7 December{daysLeft > 0 ? `, in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}` : ""}.
            </p>
            <label className={styles.field}>
              <span>Your name</span>
              <input className={styles.input} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label className={styles.field}>
              <span>WhatsApp number</span>
              <PhoneInput placeholder="9XX XXX XXX" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </label>
            <GoalCards value={goal} onChange={setGoal} />
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={website} onChange={(e) => setWebsite(e.target.value)} />
            {error ? <p className={styles.error} role="alert">{error}</p> : null}
            <button type="submit" disabled={pending} className={styles.submit}>{pending ? "Joining…" : "Join the free waitlist"}</button>
            <p className={styles.reassure}>No payment now. We’ll WhatsApp you when we open.</p>
          </form>
        )}
      </div>
    </div>
  );
}
