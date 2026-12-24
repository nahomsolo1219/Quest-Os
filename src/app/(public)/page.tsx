import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Leaf } from "lucide-react";
import { BrandIcon } from "@/components/public/brand-icon";
import { ContactLinks } from "@/components/public/contact-links";
import { WhatsAppBubble } from "@/components/public/whatsapp-bubble";
import { Logo } from "@/components/shell/logo";
import { whatsappUrl } from "@/lib/contact";
import { db } from "@db/client";
import { WeekExplorer } from "@/components/public/week-explorer";
import { addisDate, isoWeekday } from "@/domain/time";
import { publicWeekMenu } from "@/server/services/public-menu";
import { getActor } from "@/server/session";
import { homePathFor } from "@/server/authz";
import { Reveal } from "@/components/public/reveal";
import styles from "./home.module.css";
import { S } from "./strings";

// reads the session for the header link
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: S.metaTitle }, description: S.metaDescription };

/** The brandmark's ring and leaf, drawn large behind the hero. Decorative only. Same marks as the waitlist page. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg viewBox="0 0 100 100" className="absolute -right-40 -top-24 w-[34rem] opacity-[0.22] sm:-right-24 sm:-top-32 sm:w-[46rem]">
        <circle className={styles.ring} pathLength={100} cx="50" cy="50" r="39.5" fill="none" stroke="#8BC53F" strokeWidth="21" />
      </svg>
      <svg viewBox="0 0 100 100" className="absolute -bottom-10 -left-28 w-[20rem] rotate-12 opacity-[0.14] sm:-left-16 sm:w-[26rem]">
        <path className={styles.leaf} d="M0 0C34 4 96 40 100 100C66 96 4 60 0 0Z" fill="#4E7A1F" />
      </svg>
    </div>
  );
}

const primaryBtn = "inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-[#11301A] px-7 text-base font-bold text-[#F3F9EB] transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#11301A]";
const quietBtn = "inline-flex min-h-13 items-center justify-center gap-2 rounded-full border-2 border-[#11301A]/25 bg-[#F3F9EB]/70 px-7 text-base font-bold text-[#11301A] hover:border-[#11301A]/50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#11301A]";

export default async function Home() {
  const now = new Date();
  const [actor, week] = await Promise.all([getActor(), publicWeekMenu(db, now)]);
  const facts = S.facts(week?.dishCount ?? null);
  return (
    <main className="relative overflow-x-clip bg-[#E4DFD0] text-[#2E3830]">
      <section className="relative">
        <Backdrop />
        <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-8">
          <header className="flex h-16 items-center justify-between gap-4">
            <Logo variant="horizontal" height={28} priority />
            <Link href={actor ? homePathFor(actor.roles) : "/login"} className="-mr-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[#11301A] hover:underline">
              {actor ? <>{S.ctaApp} <ArrowRight aria-hidden className="size-4" /></> : S.signIn}
            </Link>
          </header>
          <div className="mx-auto max-w-4xl pb-16 pt-10 text-center sm:pb-24 sm:pt-16">
            <h1 className={`${styles.headline} mx-auto`} aria-label={S.headlineLabel}>
              {S.headline.map((w, i) => (
                <span key={w} aria-hidden className={styles.word} style={{ "--i": i } as React.CSSProperties}>{w}&nbsp;</span>
              ))}
              <span aria-hidden className={styles.word} style={{ "--i": S.headline.length } as React.CSSProperties}><span className={styles.slaps}>{S.headlineLast}</span></span>
            </h1>
            <p className={`${styles.lede} ${styles.in} mx-auto`}>{S.lede}</p>
            <div className={`${styles.in} mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center`} style={{ "--i": 1 } as React.CSSProperties}>
              <Link href="/calculator" className={primaryBtn}>{S.ctaCalc} <ArrowRight aria-hidden className="size-5" /></Link>
              <a href={whatsappUrl()} target="_blank" rel="noreferrer" className={quietBtn}><BrandIcon name="whatsapp" className="size-5" /> {S.ctaWhatsApp}</a>
            </div>
            <p className={`${styles.in} mt-4 text-sm text-[#2E3830]/75`} style={{ "--i": 2 } as React.CSSProperties}>{S.heroNote}</p>
          </div>
        </div>
      </section>

      <section aria-label={S.factsLabel} className="bg-[#11301A] text-[#F3F9EB]">
        <dl className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-6 gap-y-6 px-4 py-8 sm:px-8 lg:grid-cols-4">
          {facts.map((f, i) => (
            <div key={f.label} className={`${styles.in} flex flex-col-reverse gap-1`} style={{ "--i": 3 + i } as React.CSSProperties}>
              <dt className="text-sm text-[#C9DCBE]">{f.label}</dt>
              <dd className="text-4xl font-extrabold leading-none tracking-tight tabular-nums text-[#8BC53F]">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {week ? (
        <section aria-labelledby="week" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
          <Reveal>
            <h2 id="week" className="text-3xl font-extrabold tracking-tight text-[#11301A] sm:text-4xl">{S.weekTitle}</h2>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed">{S.weekIntro}</p>
          </Reveal>
          <Reveal className="mt-8" index={1}><WeekExplorer profiles={week.profiles} today={isoWeekday(addisDate(now)) - 1} /></Reveal>
        </section>
      ) : null}

      <section aria-labelledby="how" className="bg-[#F3F9EB]">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
          <Reveal><h2 id="how" className="text-3xl font-extrabold tracking-tight text-[#11301A] sm:text-4xl">{S.howTitle}</h2></Reveal>
          <ol className="mt-8 grid gap-8 sm:grid-cols-3 sm:gap-10">
            {S.steps.map((s, i) => (
              <Reveal as="li" key={s.title} index={i} className="border-t-2 border-[#11301A]/15 pt-4">
                <span aria-hidden className="text-5xl font-extrabold leading-none tracking-tight text-[#8BC53F]">{i + 1}</span>
                <h3 className="mt-3 text-xl font-bold text-[#11301A]">{s.title}</h3>
                <p className="mt-1.5 leading-relaxed">{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="get" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
        <Reveal><h2 id="get" className="text-3xl font-extrabold tracking-tight text-[#11301A] sm:text-4xl">{S.getTitle}</h2></Reveal>
        <ul className="mt-8 grid gap-x-12 gap-y-7 sm:grid-cols-2">
          {S.gets.map((g, i) => (
            <Reveal as="li" key={g.title} index={i % 2} className="flex gap-4">
              <span aria-hidden className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-[#11301A] text-[#8BC53F]"><Leaf className="size-5" /></span>
              <div>
                <h3 className="text-lg font-bold text-[#11301A]">{g.title}</h3>
                <p className="mt-0.5 leading-relaxed">{g.text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq" className="bg-[#F3F9EB]">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-14 sm:px-8 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
          <Reveal><h2 id="faq" className="text-3xl font-extrabold tracking-tight text-[#11301A] sm:text-4xl">{S.faqTitle}</h2></Reveal>
          <Reveal index={1} className="divide-y divide-[#11301A]/15 border-y border-[#11301A]/15">
            {S.faqs.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-bold text-[#11301A] focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-[#11301A]/8 text-xl font-normal transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pb-5 pr-10 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </Reveal>
        </div>
      </section>

      <section aria-labelledby="close" className="bg-[#11301A] text-[#F3F9EB]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 py-14 sm:px-8 sm:py-20 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="close" className="text-3xl font-extrabold tracking-tight sm:text-4xl">{S.closeTitle}</h2>
            <p className="mt-2 text-lg text-[#C9DCBE]">{S.closeText}</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <a href={whatsappUrl()} target="_blank" rel="noreferrer" className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-[#8BC53F] px-7 text-base font-bold text-[#11301A] transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8BC53F]"><BrandIcon name="whatsapp" className="size-5" /> {S.ctaWhatsApp}</a>
            <Link href="/calculator" className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full border-2 border-[#F3F9EB]/35 px-7 text-base font-bold hover:border-[#F3F9EB]/70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F3F9EB]">{S.ctaCalc}</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#11301A]/15">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 pb-24 text-[#11301A] sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:pb-8">
          <p className="text-sm text-[#2E3830]/70">{S.footer}</p>
          <ContactLinks />
        </div>
      </footer>
      <WhatsAppBubble />
    </main>
  );
}
