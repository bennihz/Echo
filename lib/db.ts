import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql/web";

/**
 * Hosted demo only: with TURSO_DATABASE_URL set (Vercel), Prisma talks to a shared libSQL database
 * in Frankfurt over HTTPS; serverless instances cannot share a local SQLite file. Locally the
 * variable is unset and Prisma keeps using DATABASE_URL (file:./dev.db) exactly as before.
 */
export function createPrismaClient(): PrismaClient {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return new PrismaClient();
  return new PrismaClient({ adapter: new PrismaLibSQL({ url, authToken: process.env.TURSO_AUTH_TOKEN }) });
}

// Reuse one client across hot reloads in dev.
const g = globalThis as unknown as { prisma?: PrismaClient };
export const db = g.prisma ?? createPrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = db;
