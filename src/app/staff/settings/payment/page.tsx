import { PageHeader } from "@/components/shell/page-header";
import { SettingsForm } from "@/components/owner/settings-form";
import { serviceCtx } from "@/server/session";
import { readSettings } from "@/server/services/catalog";
import { savePaymentAction } from "../actions";
import { PAYMENT_FIELDS } from "../fields";
import { requireSettingsTab } from "../guard";
import { S } from "../strings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment details" };

export default async function PaymentSettingsPage() {
  const actor = await requireSettingsTab("settings.write");
  const s = await readSettings(await serviceCtx(actor));
  return (
    <div>
      <PageHeader title={S.tabs.payment} description={S.paymentIntro} />
      <SettingsForm settingsKey="payment" value={s.payment} groups={PAYMENT_FIELDS} save={savePaymentAction} />
    </div>
  );
}
