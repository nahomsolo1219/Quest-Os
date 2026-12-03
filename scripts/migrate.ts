// Applies drizzle migrations to DATABASE_URL (or DATABASE_URL_TEST with --test).
import "./env";
import { runMigrations } from "../db/migrate";

async function main() {
  const url = process.argv.includes("--test") ? process.env.DATABASE_URL_TEST : process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  await runMigrations(url);
  console.log("Migrations applied");
  // First owner from Railway variables (D702); a no-op unless both are set.
  const username = process.env.BOOTSTRAP_OWNER_USERNAME, password = process.env.BOOTSTRAP_OWNER_PASSWORD;
  if (username && password && !process.argv.includes("--test")) {
    const { createDb } = await import("../db/client");
    const { bootstrapOwner } = await import("../src/server/services/team");
    const { db, sql } = createDb(url, { max: 1 });
    try {
      const r = await bootstrapOwner(db, { username, password, name: process.env.BOOTSTRAP_OWNER_NAME, email: process.env.BOOTSTRAP_OWNER_EMAIL });
      console.log(`Owner ${r.username} ${r.created ? "created" : "updated"}. Remove BOOTSTRAP_OWNER_PASSWORD from Railway now.`);
    } finally {
      await sql.end({ timeout: 5 });
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
