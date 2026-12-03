// Creates a staff user (first admin and later staff) with Better Auth's password hasher.
// Usage: NEW_USER_PASSWORD='…' npm run staff:create -- --username=dagi [--email=dagi@questmeals.et] --name="Dagi Bekele" --roles=owner,coach
// After the first owner exists, add staff from Settings → Team instead (D701).
// The password is read from NEW_USER_PASSWORD so it does not end up in shell history or Railway logs.
import "./env";
import { createDb } from "../db/client";
import { eq } from "drizzle-orm";
import { user } from "../db/schema";
import { createStaffUser } from "../src/server/auth";
import { placeholderStaffEmail, USERNAME_RE } from "../src/server/services/team";
import { ROLES, type Role } from "../src/domain/types";

async function main() {
  const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const username = arg("username")?.trim().toLowerCase();
  const email = arg("email") ?? (username ? placeholderStaffEmail(username) : undefined), name = arg("name"), roles = (arg("roles") ?? "").split(",").filter(Boolean) as Role[];
  const password = process.env.NEW_USER_PASSWORD;
  if (!email || !name || roles.length === 0) throw new Error("Give --username (or --email), --name and --roles (comma separated)");
  if (username && !USERNAME_RE.test(username)) throw new Error("--username: 3 to 30 lowercase letters or numbers (dot, dash, underscore allowed)");
  const bad = roles.filter((r) => !ROLES.includes(r) || r === "client");
  if (bad.length) throw new Error(`Unknown or non-staff roles: ${bad.join(", ")}. Staff roles: owner, operations, nutritionist, kitchen, delivery, coach`);
  if (!password || password.length < 10) throw new Error("Set NEW_USER_PASSWORD (at least 10 characters)");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const { db, sql } = createDb(process.env.DATABASE_URL, { max: 1 });
  try {
    const u = await createStaffUser(db, { name, email, password, roles });
    if (username) await db.update(user).set({ username }).where(eq(user.id, u.id));
    console.log(`Created ${username ?? u.email} with roles ${roles.join(", ")}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
