import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  const usable = !!token && !error;
  return (
    <div className="min-h-dvh bg-leaf">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8">
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="Quest Meals home" className="inline-flex p-2"><Logo variant="full" height={64} /></Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-primary">Choose a new password</h1>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-lg sm:p-6">
          {usable ? <ResetForm token={token!} /> : (
            <div className="space-y-3 text-sm">
              <p role="alert" className="text-danger">This reset link has expired or was already used.</p>
              <Link className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" href="/forgot-password">Send a new link</Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
