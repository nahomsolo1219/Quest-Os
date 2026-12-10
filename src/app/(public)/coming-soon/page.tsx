import type { Metadata } from "next";
import { Logo } from "@/components/shell/logo";
import { ContactLinks } from "@/components/public/contact-links";
import { WhatsAppBubble } from "@/components/public/whatsapp-bubble";
import { Experience } from "./experience";
import styles from "./experience.module.css";

// Served at "/" on questaddis.com before launch (see src/middleware.ts).
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Quest Meals: opening 7 December in Addis Ababa" },
  description: "Fresh, weighed meals portioned to your calories and protein, planned by Dagi and Kidus. Fasting menu included. Save your spot.",
};


/** Monday 7 December 2026, 00:00 Addis Ababa. */
const LAUNCH = Date.UTC(2026, 11, 6, 21, 0, 0);

/** The brandmark's ring and leaf, drawn large behind the page. Decorative only. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg viewBox="0 0 100 100" className="absolute -right-40 -top-24 w-[34rem] opacity-[0.22] sm:-right-24 sm:-top-32 sm:w-[46rem]">
        <circle className={styles.ring} pathLength={100} cx="50" cy="50" r="39.5" fill="none" stroke="#8BC53F" strokeWidth="21" />
      </svg>
      <svg viewBox="0 0 100 100" className="absolute -bottom-24 -left-28 w-[24rem] rotate-12 opacity-[0.14] sm:-left-16 sm:w-[32rem]">
        <path className={`${styles.leaf} ${styles.leafLate}`} d="M0 0C34 4 96 40 100 100C66 96 4 60 0 0Z" fill="#4E7A1F" />
      </svg>
      <svg viewBox="0 0 100 100" className="absolute left-[8%] top-[38%] hidden w-24 -rotate-12 opacity-30 lg:block">
        <path className={`${styles.leaf} ${styles.leafEarly}`} d="M0 0C34 4 96 40 100 100C66 96 4 60 0 0Z" fill="#8BC53F" />
      </svg>
    </div>
  );
}

export default async function ComingSoon({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const daysLeft = Math.max(0, Math.ceil((LAUNCH - Date.now()) / 86_400_000));
  return (
    <main className={`relative min-h-dvh overflow-x-clip bg-[#E4DFD0]`}>
      <Backdrop />
      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-8">
        <header className="flex h-16 items-center justify-between gap-4">
          <Logo variant="horizontal" height={28} priority />
          <p className="text-sm font-semibold text-[#11301A]">Opens Monday 7 December</p>
        </header>
        <div className="pb-16 pt-8 lg:pb-24 lg:pt-14">
          <Experience source={q.src ?? q.utm_source ?? null} daysLeft={daysLeft} />
        </div>
      </div>
      <footer className="relative border-t border-[#11301A]/15">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 pb-24 text-[#11301A] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="text-sm text-[#2E3830]/70">Quest Meals, Addis Ababa</p>
          <ContactLinks />
        </div>
      </footer>
      <WhatsAppBubble />
    </main>
  );
}
