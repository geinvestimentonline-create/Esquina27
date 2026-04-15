import app from "./app";
import { logger } from "./lib/logger";
import { db, usersTable, userPermissionsTable } from "@workspace/db";
import bcrypt from "bcryptjs";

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

async function ensureDefaultUsers() {
  const existing = await db.select().from(usersTable).limit(1);
  if (existing.length > 0) return;

  logger.info("No users found — seeding default users...");

  const masterHash = await bcrypt.hash("master123", 10);
  const [master] = await db
    .insert(usersTable)
    .values({ username: "master", passwordHash: masterHash, name: "Administrador", role: "master" })
    .returning();

  const operadorHash = await bcrypt.hash("operador123", 10);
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

  logger.info("Default users created: master/master123 and operador/operador123");
}

async function start() {
  await ensureDefaultUsers();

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
