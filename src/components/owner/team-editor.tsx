"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/shell/status-badge";
import { createStaffAction, resetStaffPasswordAction, setStaffActiveAction, updateStaffAction } from "@/app/staff/settings/actions";
import { useAction } from "./use-action";

const ROLES = [
  { id: "owner", label: "Owner" },
  { id: "operations", label: "Operations" },
  { id: "nutritionist", label: "Nutritionist" },
  { id: "kitchen", label: "Kitchen" },
  { id: "delivery", label: "Delivery" },
  { id: "coach", label: "Coach" },
] as const;
type RoleId = (typeof ROLES)[number]["id"];
const label = (r: string) => ROLES.find((x) => x.id === r)?.label ?? r;

export type StaffRow = { id: string; name: string; username: string | null; email: string | null; roles: string[]; active: boolean; isMe: boolean };

function RolePicker({ idp, value, onChange }: { idp: string; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Roles</legend>
      <div className="flex flex-wrap gap-2">
        {ROLES.map((r) => {
          const on = value.includes(r.id);
          return (
            <label key={r.id} htmlFor={`${idp}-${r.id}`}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium ${on ? "border-primary bg-accent" : "bg-card"}`}>
              <input id={`${idp}-${r.id}`} type="checkbox" className="size-4 accent-[var(--primary)]" checked={on}
                onChange={(e) => onChange(e.target.checked ? [...value, r.id] : value.filter((x) => x !== r.id))} />
              {r.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function AddStaff() {
  const { run, pending } = useAction();
  const blank = { name: "", username: "", email: "", password: "", roles: [] as string[] };
  const [v, setV] = useState(blank);
  return (
    <Card>
      <CardContent className="pt-6">
        <h2 className="mb-3 text-lg font-semibold">Add a staff member</h2>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => createStaffAction({ ...v, roles: v.roles as RoleId[] }), () => setV(blank)); }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="new-name">Name</Label><Input id="new-name" className="h-11" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="new-username">Username</Label>
              <Input id="new-username" className="h-11" required autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="e.g. kitchen or selam"
                value={v.username} onChange={(e) => setV({ ...v, username: e.target.value.toLowerCase().replace(/\s/g, "") })} /></div>
            <div className="space-y-1.5"><Label htmlFor="new-email">Email <span className="font-normal text-muted-foreground">(optional, for &quot;Forgot password&quot;)</span></Label>
              <Input id="new-email" type="email" className="h-11" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="new-password">Password</Label>
              <Input id="new-password" type="text" autoComplete="new-password" minLength={8} required className="h-11" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
              <p className="text-xs text-muted-foreground">At least 8 characters. Give it to the person yourself.</p></div>
          </div>
          <RolePicker idp="new-role" value={v.roles} onChange={(roles) => setV({ ...v, roles })} />
          <Button type="submit" className="h-11 w-full sm:w-auto" disabled={pending || v.roles.length === 0}>Add staff member</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function StaffCard({ s }: { s: StaffRow }) {
  const { run, pending } = useAction();
  const [edit, setEdit] = useState({ name: s.name, username: s.username ?? "", email: s.email ?? "", roles: s.roles.filter((r) => ROLES.some((x) => x.id === r)) });
  const [pw, setPw] = useState("");
  const [open, setOpen] = useState<null | "edit" | "password">(null);
  const idp = `staff-${s.id}`;
  return (
    <li className={`space-y-3 py-4 ${s.active ? "" : "opacity-70"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{s.name}{s.isMe ? <span className="text-sm font-normal text-muted-foreground"> (you)</span> : null}</p>
          <p className="text-sm text-muted-foreground">
            {s.username ? <>Username <b className="text-foreground">{s.username}</b></> : <span className="text-warning">No username yet</span>}
            {s.email ? <> · {s.email}</> : null}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{s.roles.filter((r) => r !== "client").map(label).join(", ")}</p>
        </div>
        <StatusBadge tone={s.active ? "good" : "paused"}>{s.active ? "Active" : "Switched off"}</StatusBadge>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" aria-expanded={open === "edit"} onClick={() => setOpen(open === "edit" ? null : "edit")}>Edit</Button>
        <Button type="button" variant="outline" className="h-11" aria-expanded={open === "password"} onClick={() => setOpen(open === "password" ? null : "password")}>Reset password</Button>
        {!s.isMe ? (
          <Button type="button" variant="outline" className="h-11" disabled={pending}
            onClick={() => { if (s.active ? confirm(`Switch off ${s.name}? They are signed out and can't sign in until you switch them back on.`) : true) run(() => setStaffActiveAction({ userId: s.id, active: !s.active })); }}>
            {s.active ? "Switch off" : "Switch on"}
          </Button>
        ) : null}
      </div>
      {open === "edit" ? (
        <form className="space-y-3 rounded-xl border p-3" onSubmit={(e) => { e.preventDefault(); run(() => updateStaffAction({ userId: s.id, ...edit }), () => setOpen(null)); }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor={`${idp}-name`}>Name</Label><Input id={`${idp}-name`} className="h-11" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor={`${idp}-username`}>Username</Label>
              <Input id={`${idp}-username`} className="h-11" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={edit.username}
                onChange={(e) => setEdit({ ...edit, username: e.target.value.toLowerCase().replace(/\s/g, "") })} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`${idp}-email`}>Email <span className="font-normal text-muted-foreground">(optional, for &quot;Forgot password&quot; emails)</span></Label>
              <Input id={`${idp}-email`} type="email" className="h-11" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></div>
          </div>
          <RolePicker idp={`${idp}-role`} value={edit.roles} onChange={(roles) => setEdit({ ...edit, roles })} />
          <Button type="submit" className="h-11" disabled={pending || edit.roles.length === 0}>Save</Button>
        </form>
      ) : null}
      {open === "password" ? (
        <form className="space-y-2 rounded-xl border p-3" onSubmit={(e) => { e.preventDefault(); run(() => resetStaffPasswordAction({ userId: s.id, password: pw }), () => { setPw(""); setOpen(null); }); }}>
          <Label htmlFor={`${idp}-pw`}>New password</Label>
          <Input id={`${idp}-pw`} type="text" autoComplete="new-password" minLength={8} required className="h-11" value={pw} onChange={(e) => setPw(e.target.value)} />
          <p className="text-xs text-muted-foreground">At least 8 characters. {s.isMe ? "" : "They are signed out on every device and sign in again with this password."}</p>
          <Button type="submit" className="h-11" disabled={pending}>Set new password</Button>
        </form>
      ) : null}
    </li>
  );
}

export function TeamEditor({ staff }: { staff: StaffRow[] }) {
  return (
    <div className="space-y-4">
      <AddStaff />
      <Card>
        <CardContent className="pt-2">
          <ul className="divide-y">{staff.map((s) => <StaffCard key={s.id} s={s} />)}</ul>
        </CardContent>
      </Card>
    </div>
  );
}
