import type { Metadata } from "next";
import Link from "next/link";
import { Caveat, Noto_Sans_Ethiopic } from "next/font/google";
import { ArrowRight, ChevronDown, MapPin } from "lucide-react";
import { Logo } from "@/components/shell/logo";
import { db } from "@db/client";
import { getActor } from "@/server/session";
import { homePathFor } from "@/server/authz";
import { signUpOptions } from "@/server/services/signup";
import { HomeLabel } from "./home-label";
import { S } from "./strings";

// reads the session (header button) and the live packages and delivery areas per request
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: S.metaTitle }, description: S.metaDescription };

// Same look as the coming-soon page: oat background, forest ink, lime accents, handwritten label.
const hand = Caveat({ subsets: ["latin"], weight: ["600"], display: "swap", variable: "--font-hand" });
const ethiopic = Noto_Sans_Ethiopic({ subsets: ["ethiopic"], weight: ["600"], display: "swap", variable: "--font-ethiopic", preload: false });

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-8";
const h2 = "text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.05] tracking-[-0.035em] text-forest text-balance";
const pill = "inline-flex h-14 items-center justify-center gap-2 rounded-full px-7 text-[1.0625rem] font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lime";
const pillDark = `${pill} bg-forest text-mist hover:bg-[#1B4527]`;
const pillLine = `${pill} border-[1.5px] border-forest/30 text-forest hover:border-forest`;
/** Handwritten marker, as on the meal label. */
const ink = "font-[family-name:var(--font-hand)] font-semibold text-[#1D2A6B]";

export default async function Home() {
  const [actor, options] = await Promise.all([getActor(), signUpOptions(db)]);
  const appHref = actor ? homePathFor(actor.roles) : null;
  return (
    <main className={`${ethiopic.variable} ${hand.variable} min-h-dvh overflow-x-clip bg-oat text-[#2E3830]`}>
      <div className={wrap}>
        <header className="flex h-16 items-center justify-between gap-4">
          <Link href="/" aria-label="Quest Meals home" className="flex min-h-11 items-center"><Logo variant="horizontal" height={28} priority /></Link>
          <nav aria-label="Sections" className="hidden items-center gap-7 text-[0.9375rem] font-semibold text-forest md:flex">
            {S.nav.map((n) => <a key={n.href} href={n.href} className="flex min-h-11 items-center hover:underline hover:decoration-lime hover:decoration-[3px] hover:underline-offset-[6px]">{n.label}</a>)}
          </nav>
          <Link href={appHref ?? "/login"} className="flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-forest/30 px-5 text-sm font-semibold text-forest hover:border-forest">
            {appHref ? <>{S.ctaApp} <ArrowRight className="size-4" aria-hidden /></> : "Sign in"}
          </Link>
        </header>

        <section className="grid gap-10 pb-16 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-[4.5rem] lg:pb-24 lg:pt-8">
          <div className="lg:pt-6">
            <h1 className="max-w-[13em] text-[clamp(2.25rem,4.4vw,3.5rem)] font-extrabold leading-none tracking-[-0.04em] text-forest text-balance">{S.title}</h1>
            <p lang="am" className="mt-2.5 font-[family-name:var(--font-ethiopic)] text-[clamp(1.25rem,2.6vw,1.6rem)] font-semibold text-forest/80">{S.amharic}</p>
            <p className="mt-4 max-w-[34em] text-[1.0625rem] leading-relaxed">{S.intro}</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href="/calculator" className={pillDark}>{S.ctaCalc}</Link>
              <Link href={appHref ?? "/signup"} className={pillLine}>{appHref ? S.ctaApp : S.ctaSignup}</Link>
            </div>
            {actor ? null : <p className="mt-3 text-sm font-semibold text-forest">{S.cutoffNote}</p>}
          </div>
          <HomeLabel />
        </section>
      </div>

      <section id="how" aria-labelledby="how-title" className="scroll-mt-6 bg-mist py-16 lg:py-20">
        <div className={wrap}>
          <h2 id="how-title" className={h2}>{S.howTitle}</h2>
          <ol className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {S.steps.map((step, i) => (
              <li key={step.title} className="border-t-2 border-forest pt-4">
                <span className={`${ink} text-[2.5rem] leading-none`}>{i + 1}</span>
                <h3 className="mt-2 text-lg font-bold tracking-tight text-forest">{step.title}</h3>
                <p className="mt-1.5 text-[0.9375rem] leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="why-title" className="py-16 lg:py-20">
        <div className={wrap}>
          <h2 id="why-title" className={h2}>{S.whyTitle}</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {S.why.map((w, i) => (
              <div key={w.title} className={`rounded-md border-2 border-lime bg-[#FDFEFB] p-6 shadow-[0_12px_24px_-16px_rgba(17,48,26,.4)] ${["md:-rotate-1", "", "md:rotate-1"][i]}`}>
                <span className="inline-flex size-[18px] items-center justify-center rounded-[2px] border-[1.5px] border-forest text-sm font-extrabold text-[#1D2A6B]" aria-hidden>✓</span>
                <h3 className={`${ink} mt-2 text-[1.75rem] leading-tight`}>{w.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-forest">{w.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="plans" aria-labelledby="plans-title" className="scroll-mt-6 bg-forest py-16 text-mist lg:py-20">
        <div className={wrap}>
          <h2 id="plans-title" className={`${h2} !text-white`}>{S.plansTitle}</h2>
          <p className="mt-3 max-w-[40em] text-[1.0625rem] leading-relaxed text-mist/85">{S.plansIntro}</p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {options.packages.map((p) => (
              <div key={p.id} className="flex flex-col rounded-2xl bg-mist p-6 text-forest">
                <h3 className="text-2xl font-extrabold tracking-tight">{p.name}</h3>
                <ul className="mt-4 space-y-2.5 text-[0.9375rem] leading-snug">
                  {[S.swaps(p.swapLimit), S.checkins(p.checkinIntervalDays), p.deliveryOptions.some((d) => d === "pickup") && p.deliveryOptions.length > 1 ? `${S.delivery.delivery} or pick-up` : p.deliveryOptions.every((d) => d === "pickup") ? S.delivery.pickup : S.delivery.delivery, S.community].map((x) => (
                    <li key={x} className="flex gap-2.5"><span className="mt-[0.45em] size-2 shrink-0 rounded-full bg-lime" aria-hidden />{x}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-6 max-w-[44em] text-[0.9375rem] leading-relaxed text-mist/85">{S.priceNote}</p>
          <Link href={appHref ?? "/signup"} className={`${pill} mt-6 w-full bg-lime text-forest hover:bg-[#9BD251] sm:w-auto`}>{appHref ? S.ctaApp : S.ctaSignup}</Link>
        </div>
      </section>

      <section id="delivery" aria-labelledby="delivery-title" className="scroll-mt-6 bg-mist py-16 lg:py-20">
        <div className={`${wrap} grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-[4.5rem]`}>
          <div>
            <h2 id="delivery-title" className={h2}>{S.deliveryTitle}</h2>
            <p className="mt-3 text-[1.0625rem] leading-relaxed">{S.deliveryIntro}</p>
          </div>
          <div>
            {options.areas.length ? (
              <ul className="flex flex-wrap gap-2">
                {options.areas.map((a) => (
                  <li key={a.id} className="inline-flex min-h-11 items-center rounded-full border-[1.5px] border-forest/25 bg-white/60 px-[1.1rem] text-[0.9375rem] font-medium text-forest">{a.name}</li>
                ))}
              </ul>
            ) : null}
            <p className="mt-5 flex gap-2.5 text-[0.9375rem] leading-relaxed"><MapPin className="mt-0.5 size-5 shrink-0 text-forest" aria-hidden />{S.pickup}</p>
          </div>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-title" className="scroll-mt-6 py-16 lg:py-20">
        <div className={`${wrap} grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-[4.5rem]`}>
          <h2 id="faq-title" className={h2}>{S.faqTitle}</h2>
          <div className="border-t-[1.5px] border-forest/35">
            {S.faq.map((f) => (
              <details key={f.q} className="group border-b-[1.5px] border-forest/35">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[1.0625rem] font-bold text-forest focus-visible:outline-3 focus-visible:outline-lime [&::-webkit-details-marker]:hidden">
                  {f.q}<ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="max-w-[40em] pb-5 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {actor ? null : (
        <section className={`${wrap} pb-16 lg:pb-20`}>
          <div className="flex flex-col items-start gap-6 rounded-[18px] bg-forest p-8 sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className={`${h2} !text-white`}>{S.closeTitle}</h2>
              <p className="mt-2 text-[1.0625rem] text-mist/85">{S.closeText}</p>
            </div>
            <Link href="/calculator" className={`${pill} w-full shrink-0 bg-lime text-forest hover:bg-[#9BD251] sm:w-auto`}>{S.ctaCalc}</Link>
          </div>
        </section>
      )}

      <footer className="border-t border-forest/15">
        <div className={`${wrap} flex flex-col gap-3 py-6 text-sm text-[#2E3830]/75 sm:flex-row sm:items-center sm:justify-between`}>
          <p>{S.footer}</p>
          <nav aria-label="Footer" className="flex gap-5 font-semibold text-forest">
            <Link href="/calculator" className="flex min-h-11 items-center">Calculator</Link>
            <Link href="/signup" className="flex min-h-11 items-center">Sign up</Link>
            <Link href="/login" className="flex min-h-11 items-center">Sign in</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
