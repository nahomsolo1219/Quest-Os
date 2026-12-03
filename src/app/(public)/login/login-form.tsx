"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/public/phone-input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authClient } from "@/lib/auth-client";
import { staffSignInAction } from "./actions";
import { normalizeEthiopianPhone } from "@/domain/phone";
import { S } from "./strings";

const clientSchema = z.object({
  phone: z.string().refine((v) => normalizeEthiopianPhone(v) !== null, S.invalidPhone),
  password: z.string().min(1, "Enter your password."),
});
const staffSchema = z.object({ login: z.string().trim().min(1, S.enterLogin), password: z.string().min(1, "Enter your password.") });

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const clientForm = useForm<z.infer<typeof clientSchema>>({ resolver: zodResolver(clientSchema), defaultValues: { phone: "", password: "" } });
  const staffForm = useForm<z.infer<typeof staffSchema>>({ resolver: zodResolver(staffSchema), defaultValues: { login: "", password: "" } });
  const done = () => { router.replace(next ?? "/go"); router.refresh(); };

  return (
    <Tabs defaultValue="client" onValueChange={() => setError(null)}>
      <TabsList className="grid w-full grid-cols-2 bg-muted p-1 group-data-[orientation=horizontal]/tabs:h-13">
        <TabsTrigger value="client" className="h-11 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">{S.clientTab}</TabsTrigger>
        <TabsTrigger value="staff" className="h-11 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">{S.staffTab}</TabsTrigger>
      </TabsList>
      <TabsContent value="client">
        <form className="mt-4 space-y-4" onSubmit={clientForm.handleSubmit(async (v) => {
          setError(null);
          const { error: e } = await authClient.signIn.phoneNumber({ phoneNumber: normalizeEthiopianPhone(v.phone)!, password: v.password });
          if (e) setError(S.failed); else done();
        })}>
          <div className="space-y-1.5">
            <Label htmlFor="phone">{S.phone}</Label>
            <PhoneInput id="phone" placeholder={S.phoneHint} aria-invalid={clientForm.formState.errors.phone ? true : undefined} {...clientForm.register("phone")} />
            {clientForm.formState.errors.phone ? <p className="text-sm text-danger">{clientForm.formState.errors.phone.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="client-password">{S.password}</Label>
            <Input id="client-password" type="password" autoComplete="current-password" className="h-11 bg-card" {...clientForm.register("password")} />
            {clientForm.formState.errors.password ? <p className="text-sm text-danger">{clientForm.formState.errors.password.message}</p> : null}
          </div>
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <Button type="submit" className="h-12 w-full text-base" disabled={clientForm.formState.isSubmitting}>{S.submit}</Button>
        </form>
      </TabsContent>
      <TabsContent value="staff">
        <form className="mt-4 space-y-4" onSubmit={staffForm.handleSubmit(async (v) => {
          setError(null);
          try {
            const r = await staffSignInAction({ login: v.login, password: v.password });
            if (!r.ok) setError(r.error); else done();
          } catch {
            setError("Could not reach the server. Check the connection and try again.");
          }
        })}>
          <div className="space-y-1.5">
            <Label htmlFor="email">{S.email}</Label>
            <Input id="email" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-11 bg-card" {...staffForm.register("login")} />
            {staffForm.formState.errors.login ? <p className="text-sm text-danger">{staffForm.formState.errors.login.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="staff-password">{S.password}</Label>
            <Input id="staff-password" type="password" autoComplete="current-password" className="h-11 bg-card" {...staffForm.register("password")} />
          </div>
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <Button type="submit" className="h-12 w-full text-base" disabled={staffForm.formState.isSubmitting}>{S.submit}</Button>
          <p className="text-center text-sm"><a className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4" href="/forgot-password">Forgot password?</a></p>
        </form>
      </TabsContent>
    </Tabs>
  );
}
