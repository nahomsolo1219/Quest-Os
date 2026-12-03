"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setKitchenLangAction } from "@/app/kitchen/actions";
import { KT, type KLang } from "@/lib/kitchen-i18n";
import { cn } from "@/lib/utils";

/** "አማርኛ | English" buttons at the top of the kitchen pages (D703). Hidden in print. */
export function LangToggle({ lang }: { lang: KLang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (l: KLang) => start(async () => {
    if (l === lang) return;
    await setKitchenLangAction({ lang: l });
    router.refresh();
  });
  return (
    <div role="group" aria-label={KT[lang].langLabel} className="no-print mb-3 flex justify-end gap-1">
      {(["am", "en"] as const).map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} disabled={pending} onClick={() => pick(l)}
          className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold",
            l === lang ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>
          {l === "am" ? "አማርኛ" : "English"}
        </button>
      ))}
    </div>
  );
}
