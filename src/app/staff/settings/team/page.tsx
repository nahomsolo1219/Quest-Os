import { PageHeader } from "@/components/shell/page-header";
import { TeamEditor } from "@/components/owner/team-editor";
import { serviceCtx } from "@/server/session";
import { listStaff } from "@/server/services/team";
import { requireSettingsTab } from "../guard";
import { S } from "../strings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team" };

export default async function TeamPage() {
  const actor = await requireSettingsTab("staff.manage");
  const staff = await listStaff(await serviceCtx(actor));
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title={S.tabs.team} description={S.teamIntro} />
      <TeamEditor staff={staff.map((s) => ({ id: s.id, name: s.name, username: s.username, email: s.email, roles: s.roles, active: !s.banned, isMe: s.isMe }))} />
    </div>
  );
}
