import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const DEFAULT_POOL_MAX = 5;
const HARD_POOL_MAX = 5;

export function resolvePoolMax(raw?: string): number {
  if (!raw || !/^\d+$/.test(raw.trim())) {
    return DEFAULT_POOL_MAX;
  }
  const parsed = Number(raw.trim());
  if (!Number.isInteger(parsed) || parsed < 1) {
    return DEFAULT_POOL_MAX;
  }
  return Math.min(parsed, HARD_POOL_MAX);
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: resolvePoolMax(process.env.DB_POOL_MAX),
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 5_000,
  query_timeout: 8_000,
});

pool.on("error", (err) => {
  console.error("[db] unexpected idle client error:", err?.message || err);
});

export const db = drizzle(pool, { schema });

export * from "./schema";

// Re-export query helpers so consumers use the same Drizzle package instance as the schema.
export { and, asc, desc, eq, gte, ilike, inArray, isNull, sql } from "drizzle-orm";
