"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { PhoneInput } from "@/components/public/phone-input";
import { joinWaitlistAction } from "./actions";
import type { Fasting, Goal } from "./boxes";
import styles from "./experience.module.css";

const GOALS: { value: Goal; label: string }[] = [
  { value: "lose", label: "Lose fat" },
  { value: "healthy", label: "Eat better" },
  { value: "build", label: "Build muscle" },
];

function Pills<T extends string>({ name, legend, value, onChange, options }: {
  name: string; legend: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[];
}) {
  return (
    <fieldset className={styles.pills}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.pillRow}>
        {options.map((o) => (
          <label key={o.value} className={`${styles.pill} ${value === o.value ? styles.pillOn : ""}`}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Experience({ source, daysLeft }: { source: string | null; daysLeft: number }) {
  const [goal, setGoal] = useState<Goal>("healthy");
  const [fasts, setFasts] = useState(false);
  const fasting: Fasting = fasts ? "wed_fri" : "none";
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
    <div className="mx-auto flex w-full max-w-lg flex-col gap-8 text-[#2E3830]">
      <div className="text-center">
        <h1 className={`${styles.headline} mx-auto`}>Macros on point. Food that actually slaps.</h1>
        <p className={styles.amharic} lang="am">ምግብዎ፣ በግብዎ ልክ።</p>
        <p className={`${styles.lede} mx-auto`}>Fresh meals weighed to your calories and protein, delivered in Addis Ababa.</p>
      </div>

      <div className="rounded-3xl bg-[#F3F9EB] p-5 shadow-sm sm:p-7">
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
            <Pills name="goal" legend="Your goal" value={goal} onChange={setGoal} options={GOALS} />
            <label className={styles.check}>
              <input type="checkbox" checked={fasts} onChange={(e) => setFasts(e.target.checked)} />
              I fast on Wednesdays and Fridays
            </label>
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
