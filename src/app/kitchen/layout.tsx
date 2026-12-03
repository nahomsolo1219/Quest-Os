import { StaffShell } from "@/components/shell/staff-shell";
import { LangToggle } from "@/components/kitchen/lang-toggle";
import { requirePageActor, serviceCtx } from "@/server/session";
import { unreadCount } from "@/server/services/notifications";
import { tourBoot } from "@/server/tour-boot";
import { kitchenLang } from "@/server/kitchen-lang";

export default async function KitchenLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor("owner", "operations", "kitchen");
  const ctx = await serviceCtx(actor);
  const [unread, tour, lang] = await Promise.all([unreadCount(ctx), tourBoot({ ...ctx, actor }), kitchenLang(actor)]);
  return (
    <StaffShell roles={actor.roles} name={actor.name} unread={unread} tour={tour ? { ...tour, lang } : tour} lang={lang}>
      <LangToggle lang={lang} />
      {children}
    </StaffShell>
  );
}
