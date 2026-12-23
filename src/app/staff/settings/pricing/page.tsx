import { PageHeader } from "@/components/shell/page-header";
import { SettingsForm } from "@/components/owner/settings-form";
import { serviceCtx } from "@/server/session";
import { readSettings } from "@/server/services/catalog";
import { mealPricePreview } from "@/server/services/pricing";
import { formatBirr } from "@/domain/money";
import { profileLabel } from "@/domain/format";
import { SLOTS } from "@/domain/types";
import { savePricingAction } from "../actions";
import { PRICING_FIELDS } from "../fields";
import { requireSettingsTab } from "../guard";
import { S } from "../strings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pricing settings" };

export default async function PricingSettingsPage() {
  const actor = await requireSettingsTab("pricing.write");
  const ctx = await serviceCtx(actor);
  const s = await readSettings(ctx);
  const preview = await mealPricePreview(ctx);
  // weekly delivery cannot be enabled while food must be eaten within 3 days (updateSettings enforces it too)
  const groups = PRICING_FIELDS.map((g) => ({ ...g, fields: g.fields.map((f) => f.path !== "enabledDeliveryOptions" ? f
    : { ...f, options: f.options!.map((o) => ({ ...o, disabled: o.value === "weekly" && s.schedule.freshnessDays <= 3 && !s.pricing.enabledDeliveryOptions.includes("weekly") })) }) }));
  return (
    <div>
      <PageHeader title={S.tabs.pricing} description={S.pricingIntro} />
      <SettingsForm settingsKey="pricing" value={s.pricing} groups={groups} save={savePricingAction} tour="settings-pricing" />
      <section className="mt-10 space-y-3">
        <h2 className="text-lg font-semibold">{S.mealPreview.title}</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">{S.mealPreview.intro(preview.days, formatBirr(preview.dropBirr))}</p>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[640px] text-sm tabular-nums">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">{S.mealPreview.size}</th>
                {SLOTS.map((slot) => <th key={slot} className="px-3 py-2 text-right font-medium">{S.mealPreview.slots[slot]}</th>)}
                <th className="px-3 py-2 text-right font-medium">{S.mealPreview.allDay}</th>
                <th className="px-3 py-2 text-right font-medium">{S.mealPreview.monthNow}</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.map((r) => (
                <tr key={r.profile} className="border-t">
                  <td className="px-3 py-2 font-medium">{profileLabel(r.profile)}</td>
                  {r.meal ? SLOTS.map((slot) => <td key={slot} className="px-3 py-2 text-right">{formatBirr(r.meal![slot])}</td>)
                    : <td colSpan={SLOTS.length} className="px-3 py-2 text-muted-foreground">{S.mealPreview.missing}</td>}
                  <td className="px-3 py-2 text-right">{r.meal ? formatBirr(SLOTS.reduce((n, slot) => n + r.meal![slot], 0)) : ""}</td>
                  <td className="px-3 py-2 text-right">{r.monthNowBirr === null ? "" : formatBirr(r.monthNowBirr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 className="pt-2 font-medium">{S.mealPreview.samplesTitle(preview.days)}</h3>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[640px] text-sm tabular-nums">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">{S.mealPreview.meals}</th>
                {preview.rows.map((r) => <th key={r.profile} className="px-3 py-2 text-right font-medium">{profileLabel(r.profile)}</th>)}
              </tr>
            </thead>
            <tbody>
              {(preview.rows.find((r) => r.samples.length)?.samples ?? []).map((sample, i) => (
                <tr key={i} className="border-t">
                  <td className="px-3 py-2">{sample.slots.map((slot) => S.mealPreview.slots[slot]).join(", ")}</td>
                  {preview.rows.map((r) => <td key={r.profile} className="px-3 py-2 text-right">{r.samples[i] ? formatBirr(r.samples[i].totalBirr) : ""}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
