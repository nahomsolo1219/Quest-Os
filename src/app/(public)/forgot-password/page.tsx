import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-dvh bg-leaf">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8">
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="Quest Meals home" className="inline-flex p-2"><Logo variant="full" height={64} /></Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-primary">Forgot your password?</h1>
          <p className="mt-1 text-sm text-muted-foreground">Staff: enter your username or email and we&apos;ll email you a link to choose a new one.</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-lg sm:p-6"><ForgotForm /></div>
        <p className="text-center text-sm text-forest">
          No email on your account, or you&apos;re a client? Ask the Quest team on WhatsApp to reset it for you.
        </p>
        <p className="text-center text-sm"><Link className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" href="/login">Back to sign in</Link></p>
      </main>
    </div>
  );
}
