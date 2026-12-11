import Link from "next/link";
import { CheckCircle2, ChevronRight, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shell/page-header";
import { ToneBadge } from "@/components/ops/badges";
import type { Ctx } from "@/server/services/context";
import { nutritionistToday } from "@/server/services/nutritionist-today";
import { addisDate, formatDate } from "@/domain/time";
import { formatBirr } from "@/domain/money";

/** One job on the list: who, what, and one button. */
function Row({ name, detail, children, tone }: { name: string; detail?: React.ReactNode; children: React.ReactNode; tone?: "warn" | "bad" }) {
  return (
    <li className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold">{name}</p>
        {detail ? <p className={tone === "bad" ? "text-sm text-danger" : "text-sm text-muted-foreground"}>{detail}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </li>
  );
}

function Section({ title, hint, count, children }: { title: string; hint: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
        <span className="stat-number w-8 text-center text-2xl text-primary">{count}</span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
      </div>
      <ul className="divide-y">{children}</ul>
    </section>
  );
}

const waited = (h: number) => (h < 1 ? "Signed up just now" : h < 24 ? `Waiting ${h} h` : `Waiting ${Math.floor(h / 24)} day${h < 48 ? "" : "s"}`);

/** The nutritionist's home (D717): everything to do today as one list, top to bottom. */
export async function NutritionistToday({ ctx }: { ctx: Ctx }) {
  const t = await nutritionistToday(ctx);
  const total = t.toCall.length + t.toConfirm.length + t.toReview.length + t.notFilled.length + t.quotesToFollowUp.length + (t.swapRequests ? 1 : 0);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Today" description={formatDate(addisDate(ctx.now), "long")} />
      {total === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border bg-card px-4 py-10 text-center">
          <CheckCircle2 aria-hidden className="size-12 text-success" />
          <p className="text-xl font-semibold">All done for today</p>
          <p className="text-sm text-muted-foreground">New sign-ups and check-ins will show up here. You get a notification too.</p>
        </div>
      ) : <p className="text-muted-foreground">Work down the list. Each item goes away when it&apos;s done.</p>}

      <Section count={t.toCall.length} title="Call new sign-ups" hint="Call them, then press Onboard and fill in what they tell you.">
        {t.toCall.map((c) => (
          <Row key={c.id} name={c.name} detail={<>{c.phoneLabel ?? "No phone number"} · {waited(c.waitingHours)}</>} tone={c.waitingHours >= 24 ? "bad" : undefined}>
            {c.phone ? <Button asChild variant="outline" className="h-11"><a href={`tel:${c.phone}`}><Phone aria-hidden className="size-4" />Call</a></Button> : null}
            <Button asChild className="h-11"><Link href={`/staff/clients/${c.id}/onboard`}>Onboard<ChevronRight aria-hidden className="size-4" /></Link></Button>
          </Row>
        ))}
      </Section>

      <Section count={t.toConfirm.length} title="Confirm sizes" hint="The app picked a size when they signed up. Check it and press Save.">
        {t.toConfirm.map((c) => (
          <Row key={c.id} name={c.name} detail={`Size ${c.size} · ${c.kcal} kcal · ${c.hoursLeft <= 0 ? "overdue" : `${c.hoursLeft} h left`}`} tone={c.hoursLeft <= 0 ? "bad" : undefined}>
            <Button asChild className="h-11"><Link href={`/staff/nutrition/clients/${c.id}`}>Check size<ChevronRight aria-hidden className="size-4" /></Link></Button>
          </Row>
        ))}
      </Section>

      <Section count={t.toReview.length} title="Read check-ins" hint="Clients filled in their weekly check-in. Read it, write action items, press Done.">
        {t.toReview.map((f) => (
          <Row key={f.id} name={f.name} detail={f.flags.length ? f.flags.join(" · ") : "All looks fine"}>
            {f.flags.length ? <ToneBadge tone="warn">Look</ToneBadge> : null}
            <Button asChild className="h-11"><Link href={`/staff/nutrition/checkins/${f.id}`}>Read<ChevronRight aria-hidden className="size-4" /></Link></Button>
          </Row>
        ))}
      </Section>

      <Section count={t.notFilled.length} title="Check-ins not filled in" hint="The app reminded them once. Send it on WhatsApp or call them.">
        {t.notFilled.map((f) => (
          <Row key={f.id} name={f.name} detail={`Sent ${formatDate(addisDate(f.sentAt))}`}>
            {f.whatsapp ? <Button asChild className="h-11"><a href={f.whatsapp} target="_blank" rel="noreferrer"><MessageCircle aria-hidden className="size-4" />WhatsApp</a></Button> : null}
          </Row>
        ))}
      </Section>

      <Section count={t.quotesToFollowUp.length} title="Follow up on quotes" hint="They got a price and haven't started. Call or message to ask if they have questions.">
        {t.quotesToFollowUp.map((q) => (
          <Row key={q.clientId} name={q.name} detail={`${q.packageName} · ${formatBirr(q.planPriceBirr)} · sent ${q.days} days ago`}>
            {q.phone ? <Button asChild variant="outline" className="h-11"><a href={`tel:${q.phone}`}><Phone aria-hidden className="size-4" />Call</a></Button> : null}
            {q.phone ? <Button asChild variant="outline" className="h-11"><a href={`https://wa.me/${q.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`ሰላም ${q.firstName}፣ ከQuest Meals ነው። የላክንልዎትን ዋጋ አይተውታል? ጥያቄ ካለዎት ለመመለስ ዝግጁ ነኝ 🙂`)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden className="size-4" />WhatsApp</a></Button> : null}
            <Button asChild className="h-11"><Link href={`/staff/clients/${q.clientId}/onboard?step=plan`}>Quote<ChevronRight aria-hidden className="size-4" /></Link></Button>
          </Row>
        ))}
      </Section>

      <Section count={t.swapRequests ? 1 : 0} title="Swap requests" hint="Clients asked to swap a meal. Approve or say no.">
        <Row name={`${t.swapRequests} request${t.swapRequests === 1 ? "" : "s"} waiting`}>
          <Button asChild className="h-11"><Link href="/staff/nutrition/swaps">Decide<ChevronRight aria-hidden className="size-4" /></Link></Button>
        </Row>
      </Section>
    </div>
  );
}
