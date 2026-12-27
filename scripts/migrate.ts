// Applies drizzle migrations to DATABASE_URL (or DATABASE_URL_TEST with --test).
import "./env";
import { runMigrations } from "../db/migrate";

async function main() {
  const url = process.argv.includes("--test") ? process.env.DATABASE_URL_TEST : process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  await runMigrations(url);
  console.log("Migrations applied");
  if (!process.argv.includes("--test")) {
    // The fasting menu's first draft (D710): added once when missing, never overwritten.
    const { createDb } = await import("../db/client");
    const { ensureFastingMenu } = await import("../src/server/services/fasting-menu");
    const { db, sql } = createDb(url, { max: 1 });
    try {
      const added = await ensureFastingMenu(db);
      if (added.length) console.log(`Fasting menu: added ${added.join(", ")}`);
      // The owner's first price list (D723): fills prices that are still empty, never overwrites.
      const { ensureStarterPrices, ensureFetaIsAyib } = await import("../src/server/services/starter-prices");
      const swapped = await ensureFetaIsAyib(db);
      if (swapped.length) console.log(`Feta replaced with ayib in ${swapped.join(", ")}`);
      const priced = await ensureStarterPrices(db);
      if (priced.length) console.log(`Starter prices: set ${priced.join(", ")}`);
      // Owner's request, 24 Dec 2026 (D746): two bonus days for Yosef Tesfaye. A no-op once done or once the days pass.
      try {
        const { addBonusDays } = await import("../src/server/services/bonus-days");
        const r = await addBonusDays(db, new Date(), { clientId: "f37847fb-591c-4f79-abbe-d6bc0527118c", dates: ["2026-12-25", "2026-12-26"],
          reason: "Two bonus days given by the owner (25 and 26 Dec 2026)" });
        console.log(`Bonus days for Yosef: ${r}`);
      } catch (e) {
        console.error("Bonus days for Yosef failed (deploy continues)", e);
      }
      // Owner's request, 27 Dec 2026 (D749): Khalid Nasir paid for a week of breakfast and dinner. A no-op once done.
      try {
        const { startPaidMealsWeek } = await import("../src/server/services/manual-plan");
        const r = await startPaidMealsWeek(db, new Date(), {
          clientId: "2ac11cdd-2b6e-48ee-a55e-e5fbb3ed0ebc", start: "2026-12-28", days: 7, slots: ["breakfast", "dinner"], paidBirr: 11625,
          paymentNote: "Paid 11,625 by CBE transfer on 27 Dec 2026 (ref FT26361J0219) for one week of breakfast and dinner",
          kitchenNote: "2 meals a day only: breakfast and dinner. Send both together in ONE morning delivery to Kore.",
        });
        console.log(`Paid week for Khalid: ${r}`);
      } catch (e) {
        console.error("Paid week for Khalid failed (deploy continues)", e);
      }
      // Owner's request, 27 Dec 2026 (D751): Milen's last paid day, and Rania back on the sheet for a week. No-ops once done.
      try {
        const { addBonusDays } = await import("../src/server/services/bonus-days");
        const { clients } = await import("../db/schema");
        const { eq } = await import("drizzle-orm");
        const milen = await db.select({ id: clients.id }).from(clients).where(eq(clients.firstName, "Milen"));
        if (milen.length === 1) {
          console.log(`Days for Milen: ${await addBonusDays(db, new Date(), { clientId: milen[0]!.id, dates: ["2026-12-28"],
            reason: "Owner: Mon 28 Dec is the last day of her paid week" })}`);
        } else console.log(`Days for Milen: skipped, found ${milen.length} clients with that name`);
        console.log(`Days for Rania: ${await addBonusDays(db, new Date(), { clientId: "88709203-683a-4035-aa22-b61c28efbd95",
          dates: ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"],
          reason: "Owner: Rania has paid; back on the production sheet from Mon 28 Dec",
          kitchenNote: "Always pack her sauces. Less carrot (smaller portion instead). Bake the banana muffins well." })}`);
      } catch (e) {
        console.error("Days for Milen and Rania failed (deploy continues)", e);
      }
      // Owner's request, 27 Dec 2026 (D750): a read-only status report in the deploy log. Changes nothing.
      try {
        const { clientStatusReport } = await import("../src/server/services/status-report");
        for (const line of await clientStatusReport(db, ["Milen", "Rania", "Yosef", "Yoseph", "Khalid"], "2026-12-12")) console.log(`Status report: ${line}`);
      } catch (e) {
        console.error("Status report failed (deploy continues)", e);
      }
    } finally {
      await sql.end({ timeout: 5 });
    }
  }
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
