"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Stat } from "@/components/shell/stat";
import { formatBirr } from "@/domain/money";
import { createPlanAction, provisionalProfileAction, quoteAction, recordQuoteAction } from "@/app/staff/clients/actions";
import { W } from "@/app/staff/clients/strings";
import { ClientProfileForm, type ProfileDefaults } from "./client-profile-form";
import { DELIVERY_LABEL } from "./labels";
import { useAction } from "./use-action";

export function IntakeStep({ clientId, defaults, areas }: { clientId: string; defaults: ProfileDefaults; areas: { id: string; name: string }[] }) {
  const router = useRouter();
  return <ClientProfileForm clientId={clientId} defaults={defaults} areas={areas} mode="intake" submitLabel={W.next}
    onSaved={() => router.push(`/staff/clients/${clientId}/onboard?step=nutrition`)} />;
}

export function ProvisionalButton({ clientId }: { clientId: string }) {
  const router = useRouter();
  const { run, pending } = useAction();
  return (
    <Button className="h-11 w-full sm:w-auto" disabled={pending}
      onClick={() => run(() => provisionalProfileAction({ clientId }), { refresh: false, onDone: () => router.push(`/staff/clients/${clientId}/onboard?step=plan`) })}>
      {W.saveProvisional}
    </Button>
  );
}

type Pkg = { id: string; name: string; swapLimit: number; coaching: string; deliveryOptions: string[] };
type Quote = { ok: true; priceDayBirr: number; priceMonth: number; planPrice: number; vatRate?: number; sizeLabel?: string; compare: { option: string; priceDayBirr: number; planPrice: number; offered: boolean }[] } | { ok: false; missing: string[] };

/**
 * Plan step. Owner and operations create the plan and first invoice; the nutritionist (canCreate false) only quotes:
 * she sees the client's price and sends it on WhatsApp. No costs or margins are shown to anyone here (D719).
 */
export function PlanStep({ clientId, packages, client, canCreate = true, lastQuote }: {
  clientId: string; packages: Pkg[]; client?: { firstName: string; phone: string | null }; canCreate?: boolean;
  /** the latest quote sent to this client (D722): the form starts on what was offered */
  lastQuote?: { packageId: string; deliveryOption: string; termMonths: number; quickStart: boolean } | null;
}) {
  const router = useRouter();
  const { run, pending } = useAction();
  const quoted = lastQuote && packages.some((p) => p.id === lastQuote.packageId) ? lastQuote : null;
  const [packageId, setPackageId] = useState(quoted?.packageId ?? packages[0]?.id ?? "");
  const pkg = packages.find((p) => p.id === packageId);
  const [deliveryOption, setDelivery] = useState(quoted && pkg?.deliveryOptions.includes(quoted.deliveryOption) ? quoted.deliveryOption : pkg?.deliveryOptions[0] ?? "");
  const [billingPeriod, setBilling] = useState<"weekly" | "monthly">("weekly");
  const [termMonths, setTerm] = useState(quoted?.termMonths ?? 1);
  const [start, setStart] = useState<"quick_start" | "next_week">(quoted?.quickStart ? "quick_start" : "next_week");
  const [quote, setQuote] = useState<Quote | null>(null);
  const options = pkg?.deliveryOptions ?? [];
  const reset = () => setQuote(null);
  const radio = "flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5";

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{W.package}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {packages.map((p) => (
            <label key={p.id} htmlFor={`pkg-${p.id}`} className={radio}>
              <input id={`pkg-${p.id}`} type="radio" name="package" className="accent-primary" checked={packageId === p.id}
                onChange={() => { setPackageId(p.id); setDelivery(p.deliveryOptions.includes(deliveryOption) ? deliveryOption : (p.deliveryOptions[0] ?? "")); reset(); }} />
              <span><span className="font-semibold">{p.name}</span><br /><span className="text-xs text-muted-foreground">{p.swapLimit} swaps · {p.coaching}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="plan-delivery">{W.delivery}</Label>
          <select id="plan-delivery" className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={deliveryOption} onChange={(e) => { setDelivery(e.target.value); reset(); }}>
            {options.map((o) => <option key={o} value={o}>{DELIVERY_LABEL[o]}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-billing">{W.billing}</Label>
          <select id="plan-billing" className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={billingPeriod} onChange={(e) => setBilling(e.target.value as "weekly" | "monthly")}>
            <option value="weekly">{W.weekly}</option>
            <option value="monthly">{W.monthly}</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-term">{W.term}</Label>
          <select id="plan-term" className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={termMonths} onChange={(e) => setTerm(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{W.start}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([["quick_start", W.startQuick], ["next_week", W.startNext]] as const).map(([v, l]) => (
            <label key={v} htmlFor={`start-${v}`} className={radio}>
              <input id={`start-${v}`} type="radio" name="start" className="accent-primary" checked={start === v} onChange={() => { setStart(v); reset(); }} />
              {l}
            </label>
          ))}
        </div>
      </fieldset>

      {quote && !quote.ok ? (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm font-medium text-danger">{W.priceMissing(quote.missing.join(", "))}</p>
      ) : null}
      {quote && quote.ok ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Stat label={W.priceDay} value={formatBirr(quote.priceDayBirr)} />
          <Stat label={W.priceMonth} value={formatBirr(quote.priceMonth)} />
          <Stat label={W.planPrice} value={formatBirr(quote.planPrice)} />
          {quote.vatRate ? <p className="text-xs text-muted-foreground sm:col-span-3">Prices include {Math.round(quote.vatRate * 100)}% VAT.</p> : null}
        </div>
      ) : null}
      {quote && quote.ok && quote.compare.length > 1 ? (
        <div className="rounded-lg border p-3 text-sm">
          <p className="font-semibold">The same plan by delivery choice</p>
          <table className="mt-2 w-full">
            <tbody>
              {quote.compare.map((c) => (
                <tr key={c.option} className={c.option === deliveryOption ? "font-semibold" : undefined}>
                  <td className="py-1 pr-2">{COMPARE_LABEL[c.option] ?? c.option}{c.option === deliveryOption ? " (this quote)" : ""}{c.offered ? "" : " · not offered on this package yet"}</td>
                  <td className="py-1 pr-2 text-right tabular-nums">{formatBirr(c.priceDayBirr)} a day</td>
                  <td className="py-1 text-right tabular-nums">{formatBirr(c.planPrice)} a month</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted-foreground">Three deliveries a day means each meal arrives fresh at its own time. The PDF shows these choices too.</p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-11" disabled={pending || !deliveryOption}
          onClick={() => run(() => quoteAction({ clientId, packageId, deliveryOption: deliveryOption as "daily", quickStart: start === "quick_start" }), { refresh: false, onDone: (q) => setQuote(q) })}>
          {W.getQuote}
        </Button>
        {quote && quote.ok && client ? <QuoteShare client={client} text={quoteMessage(client.firstName, pkg?.name ?? "", quote, DELIVERY_LABEL[deliveryOption] ?? deliveryOption)}
          pdfUrl={`/staff/clients/${clientId}/quote?package=${packageId}&delivery=${deliveryOption}&quick=${start === "quick_start" ? 1 : 0}&term=${termMonths}`}
          onSent={(via) => { void recordQuoteAction({ clientId, packageId, deliveryOption: deliveryOption as "daily", quickStart: start === "quick_start", termMonths, via }); }} /> : null}
        {canCreate ? (
          <Button className="h-11" disabled={pending || !quote || !quote.ok}
            onClick={() => run(() => createPlanAction({ clientId, packageId, deliveryOption: deliveryOption as "daily", billingPeriod, termMonths, start }),
              { refresh: false, onDone: () => router.push(`/staff/clients/${clientId}/onboard?step=swaps`) })}>
            {W.createPlan}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Client wording for the delivery choices compared on a quote (D724). */
const COMPARE_LABEL: Record<string, string> = { pickup: "Pick-up at the cafe", daily: "1 delivery a day", three_drops: "3 deliveries a day" };

const birr = (n: number) => `${n.toLocaleString("en-US")} ብር`;

/** The quote as a WhatsApp message, in Amharic with the plan names in English (D719). */
function quoteMessage(firstName: string, packageName: string, q: Extract<Quote, { ok: true }>, delivery: string): string {
  return [
    `ሰላም ${firstName}፣ የQuest Meals ዋጋዎ ይኸው:`,
    "",
    `Plan: ${packageName}${q.sizeLabel ? ` · ${q.sizeLabel}` : ""}`,
    `Delivery: ${delivery}`,
    `በቀን: ${birr(q.priceDayBirr)}`,
    `በወር (ሁሉንም ጨምሮ): ${birr(q.planPrice)}`,
    "",
    "ዋጋው ቫትን ያካትታል። ለመጀመር ዝግጁ ሲሆኑ ይንገሩኝ! 🙂",
  ].join("\n");
}

/** Send the quote: WhatsApp text, the branded PDF in English or Amharic (share straight to WhatsApp on a phone, or download), or copy (D719–D722). */
function QuoteShare({ client, text, pdfUrl, onSent }: {
  client: { firstName: string; phone: string | null }; text: string; pdfUrl: string; onSent: (via: "whatsapp" | "pdf" | "copy") => void;
}) {
  const digits = client.phone?.replace(/\D/g, "");
  const href = digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
  const [sharing, setSharing] = useState(false);
  const [lang, setLang] = useState<"en" | "am">("en");
  const url = `${pdfUrl}&lang=${lang}`;
  const canShareFiles = typeof navigator !== "undefined" && "canShare" in navigator;
  async function sharePdf() {
    setSharing(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(await res.text());
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "Quest-Meals-quote.pdf";
      const file = new File([await res.blob()], name, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Quest Meals quote" });
      else window.open(url, "_blank");
      onSent("pdf");
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message || "Could not make the PDF. Try again.");
    } finally { setSharing(false); }
  }
  return (
    <>
      {href ? <Button asChild className="h-11"><a href={href} target="_blank" rel="noreferrer" onClick={() => onSent("whatsapp")}>Send quote on WhatsApp</a></Button> : null}
      <select aria-label="PDF language" className="h-11 rounded-md border bg-card px-3 text-sm" value={lang} onChange={(e) => setLang(e.target.value as "en" | "am")}>
        <option value="en">PDF in English</option>
        <option value="am">PDF በአማርኛ</option>
      </select>
      {canShareFiles ? <Button type="button" variant="outline" className="h-11" disabled={sharing} onClick={sharePdf}>{sharing ? "Making PDF…" : "Share PDF"}</Button> : null}
      <Button asChild variant="outline" className="h-11"><a href={`${url}&download=1`} onClick={() => onSent("pdf")}>Download PDF</a></Button>
      <Button type="button" variant="outline" className="h-11" onClick={() => navigator.clipboard.writeText(text).then(() => { toast.success("Quote copied."); onSent("copy"); })}>Copy quote</Button>
    </>
  );
}
