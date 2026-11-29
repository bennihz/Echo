#!/bin/sh
# Vercel build only (vercel.json buildCommand). The database lives in Turso (lib/db.ts) and is
# migrated/seeded from the laptop with scripts/hosted-db.ts. Local builds use `pnpm build`.
set -e
pnpm prisma generate
pnpm next build
