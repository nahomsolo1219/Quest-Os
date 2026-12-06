import type { Metadata } from "next";
import { Logo } from "@/components/shell/logo";
import { db } from "@db/client";
import { formByToken } from "@/server/services/checkin-forms";
import { CheckinFormClient } from "./form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Weekly check-in · Quest Meals" }, robots: { index: false } };

/** The client's weekly check-in form (D716). Opened from a link in the app, Telegram or WhatsApp; no sign-in. */
export default async function CheckinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const f = await formByToken(db, token, new Date());
  return (
    <main className="min-h-dvh bg-[#F3F6EC] px-4 py-6">
      <div className="mx-auto w-full max-w-md space-y-5">
        <Logo />
        {!f ? (
          <Note title="This link doesn't work" body="Ask Quest Meals to send you a new check-in link." />
        ) : f.state === "submitted" ? (
          <Note title={`Thank you, ${f.firstName}!`} body="Your check-in is in. Your nutritionist will read it and get back to you if anything needs changing." />
        ) : f.state === "expired" ? (
          <Note title="This link has expired" body="Ask Quest Meals to send you a new check-in link." />
        ) : (
          <>
            <header className="space-y-1">
              <h1 className="text-2xl font-semibold">Hi {f.firstName}, how was your week?</h1>
              <p className="text-muted-foreground">A few quick taps. It takes 1 minute.</p>
            </header>
            <CheckinFormClient token={token} firstName={f.firstName} />
          </>
        )}
      </div>
    </main>
  );
}

function Note({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border bg-card p-6 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{body}</p>
    </div>
  );
}
