import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { LoginForm } from "./login-form";
import { S } from "./strings";
import { TryARole } from "@/components/demo/try-a-role";
import { DEMO_ACCOUNTS, DEMO_ROLE_OF, demoOnlyRoles, isDemoMode } from "@/lib/demo";

export const metadata = { title: "Sign in" };
// DEMO_MODE is read per request (the demo copy shares the production build).
export const dynamic = "force-dynamic";

/** Demo links for partners show only the roles they need: /login?for=delivery → the rider and the clients. */
const PARTNER_ROLES: Record<string, string[]> = { delivery: ["delivery", "client"] };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; for?: string }> }) {
  const { next, for: partner } = await searchParams;
  // The partner demo service (DEMO_ONLY_ROLES, D706) always filters; ?for= only tidies the shared demo.
  const only = demoOnlyRoles() ?? (isDemoMode() && partner ? PARTNER_ROLES[partner] : undefined);
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;
  return (
    <div className="min-h-dvh bg-leaf">
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8">
      <div className="flex flex-col items-center text-center">
        <Link href="/" aria-label="Quest Meals home" className="inline-flex p-2"><Logo variant="full" height={80} priority /></Link>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-primary">{S.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{S.intro}</p>
      </div>
      {isDemoMode() ? <TryARole accounts={only ? DEMO_ACCOUNTS.filter((a) => only.includes(DEMO_ROLE_OF[a.role] ?? "")) : DEMO_ACCOUNTS} /> : null}
      {only ? null : (
        <>
          <div className="rounded-2xl border bg-card p-4 shadow-lg sm:p-6">
            <LoginForm next={safeNext} />
          </div>
          <p className="text-center text-sm text-forest">
            {S.noAccount}{" "}
            <Link className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" href="/signup">{S.signup}</Link>
          </p>
        </>
      )}
    </main>
    </div>
  );
}
