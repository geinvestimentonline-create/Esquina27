import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Keep TCP connections alive — prevents SSL reconnect lag after idle periods
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
  // Never drop idle connections (avoids cold reconnect timeout in production)
  idleTimeoutMillis: 0,
  connectionTimeoutMillis: 10000,
  max: 10,
});

export const db = drizzle(pool, { schema });

export * from "./schema";
