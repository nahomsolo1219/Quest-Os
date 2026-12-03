import { StaffShell } from "@/components/shell/staff-shell";
import { requirePageActor, serviceCtx } from "@/server/session";
import { unreadCount } from "@/server/services/notifications";
import { tourBoot } from "@/server/tour-boot";
import { kitchenLang } from "@/server/kitchen-lang";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor("owner", "operations", "nutritionist", "kitchen", "delivery", "coach");
  const ctx = await serviceCtx(actor);
  const [unread, tour, lang] = await Promise.all([unreadCount(ctx), tourBoot({ ...ctx, actor }), kitchenLang(actor)]);
  return <StaffShell roles={actor.roles} name={actor.name} unread={unread} tour={tour ? { ...tour, lang } : tour} lang={lang}>{children}</StaffShell>;
}
