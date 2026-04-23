import app from "./app";
import { logger } from "./lib/logger";
import { db, pool, usersTable, userPermissionsTable } from "@workspace/db";
import { populateVariationsCache } from "./routes/variations";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function ensurePontoTables() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS company_sessions (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        opened_by INTEGER REFERENCES users(id),
        opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at TIMESTAMPTZ,
        totp_secret TEXT NOT NULL,
        lat DOUBLE PRECISION,
        lng DOUBLE PRECISION,
        radius_meters INTEGER NOT NULL DEFAULT 200
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS time_records (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id),
        session_id INTEGER REFERENCES company_sessions(id),
        type TEXT NOT NULL,
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        lat DOUBLE PRECISION,
        lng DOUBLE PRECISION,
        status TEXT NOT NULL DEFAULT 'ok',
        notes TEXT
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS company_config (
        id SERIAL PRIMARY KEY,
        totp_secret TEXT NOT NULL,
        lat DOUBLE PRECISION,
        lng DOUBLE PRECISION,
        radius_meters INTEGER NOT NULL DEFAULT 200,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const { rows } = await client.query("SELECT id FROM company_config LIMIT 1");
    if (rows.length === 0) {
      const secret = crypto.randomBytes(32).toString("hex");
      await client.query("INSERT INTO company_config (totp_secret) VALUES ($1)", [secret]);
      logger.info("company_config seeded with new TOTP secret");
    }

    logger.info("Ponto tables ensured");
  } finally {
    client.release();
  }
}

async function ensureDefaultUsers() {
  const existing = await db.select().from(usersTable).limit(1);
  if (existing.length > 0) return;

  logger.info("No users found — seeding default users...");

  const masterHash = await bcrypt.hash("G@lp4o27#Admin!", 10);
  const [master] = await db
    .insert(usersTable)
    .values({ username: "master", passwordHash: masterHash, name: "Administrador", role: "master" })
    .returning();

  const operadorHash = await bcrypt.hash("0p3r@dor#G27!", 10);
  const [operador] = await db
    .insert(usersTable)
    .values({ username: "operador", passwordHash: operadorHash, name: "Operador", role: "limited" })
    .returning();

  await db.insert(userPermissionsTable).values({
    userId: operador.id,
    quickScan: true,
    cameraScan: true,
    manualMovement: false,
    productRegistration: false,
    photoManagement: false,
    skuLinking: false,
    csvExport: false,
    qrPrinting: true,
    editProduct: false,
    deleteProduct: false,
    stockConsultation: true,
    backups: false,
  });

  logger.info("Default users created with strong passwords");
}

async function warmupDb() {
  try {
    const client = await pool.connect();
    await client.query("SELECT 1");
    client.release();
    logger.info("Database pool warmed up");
  } catch (err) {
    logger.warn({ err }, "Database warmup failed — will retry on first request");
  }
}

function startDbKeepalive() {
  // Ping the database every 30s to prevent idle connection drops in production
  setInterval(async () => {
    try {
      const client = await pool.connect();
      await client.query("SELECT 1");
      client.release();
    } catch {
      // silent — pool will reconnect on next real request
    }
  }, 30_000);
}

async function start() {
  await ensurePontoTables();
  await ensureDefaultUsers();
  await warmupDb();
  await populateVariationsCache();
  startDbKeepalive();

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");
  });
}

start().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
