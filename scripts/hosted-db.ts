/**
 * Hosted demo only: create the schema in the Turso database and seed it, from the laptop.
 * Prisma Migrate cannot talk to libSQL directly, so the committed migration SQL is applied in order
 * (idempotent: a table records which migrations ran). Then the normal seed runs through the adapter.
 *
 *   TURSO_DATABASE_URL=libsql://… TURSO_AUTH_TOKEN=… DEMO_MODE=true pnpm tsx scripts/hosted-db.ts
 */
import fs from "node:fs";
import path from "node:path";
import { createPrismaClient } from "@/lib/db";
import { resetDatabase } from "@/lib/seed-db";

if (!process.env.TURSO_DATABASE_URL) throw new Error("TURSO_DATABASE_URL is not set");
const db = createPrismaClient();

async function migrate() {
  await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "_echo_migrations" ("name" TEXT PRIMARY KEY, "appliedAt" DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const done = new Set((await db.$queryRawUnsafe<{ name: string }[]>(`SELECT "name" FROM "_echo_migrations"`)).map((r) => r.name));
  const dir = path.join(process.cwd(), "prisma", "migrations");
  for (const name of fs.readdirSync(dir).filter((n) => fs.statSync(path.join(dir, n)).isDirectory()).sort()) {
    if (done.has(name)) continue;
    const sql = fs.readFileSync(path.join(dir, name, "migration.sql"), "utf8");
    const statements = sql.split(/;\s*(?:\n|$)/).map((s) => s.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean);
    for (const s of statements) await db.$executeRawUnsafe(s);
    await db.$executeRawUnsafe(`INSERT INTO "_echo_migrations" ("name") VALUES (?)`, name);
    console.log(`applied ${name} (${statements.length} statements)`);
  }
}

migrate()
  .then(() => resetDatabase(db))
  .then((r) => console.log(`seeded ${r.children} children; all key routes match expectedRoute`))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
