import Link from "next/link";
import { db } from "@db/client";
import { Logo } from "@/components/shell/logo";
import { formatEthiopianPhone } from "@/domain/phone";
import { invitePreview } from "@/server/services/invites";
import { WelcomeForm } from "./welcome-form";

export const metadata = { title: "Welcome to Quest Meals", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WelcomePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await invitePreview(db, token, new Date());
  return (
    <div className="min-h-dvh bg-leaf">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8">
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="Quest Meals home" className="inline-flex p-2"><Logo variant="full" height={64} /></Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-primary">{invite ? `Welcome, ${invite.firstName}` : "This link no longer works"}</h1>
          {invite ? <p className="mt-1 text-sm text-muted-foreground">Set a password to see your meals, menu and payments.</p> : null}
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-lg sm:p-6">
          {invite ? <WelcomeForm token={token} phone={formatEthiopianPhone(invite.phone)} /> : (
            <div className="space-y-3 text-sm">
              <p role="alert">It has expired or was already used. Ask Quest Meals for a new link, or sign in if you already set your password.</p>
              <Link className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" href="/login">Go to sign in</Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
