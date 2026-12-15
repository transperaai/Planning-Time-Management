// Applies database migrations to DATABASE_URL (Neon). Runs before `next build` on Vercel.
// Without DATABASE_URL it does nothing: local dev uses an embedded database migrated on first use.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] DATABASE_URL not set, skipping (embedded database migrates on first use).");
  process.exit(0);
}
const pool = new pg.Pool({ connectionString: url, max: 1 });
await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
await pool.end();
console.log("[migrate] Database is up to date.");
