import bcrypt from "bcryptjs";
import { db, usersTable, userPermissionsTable, productsTable, productVariationsTable, activityLogsTable } from "@workspace/db";

async function seed() {
  console.log("Seeding database...");

  // Create master user
  const masterHash = await bcrypt.hash("master123", 10);
  const [master] = await db
    .insert(usersTable)
    .values({ username: "master", passwordHash: masterHash, name: "Administrador", role: "master" })
    .onConflictDoNothing()
    .returning();

  // Create limited user
  const limitedHash = await bcrypt.hash("operador123", 10);
  const [limited] = await db
    .insert(usersTable)
    .values({ username: "operador", passwordHash: limitedHash, name: "Operador Estoque", role: "limited" })
    .onConflictDoNothing()
    .returning();

  if (limited) {
    await db
      .insert(userPermissionsTable)
      .values({
        userId: limited.id,
        quickScan: true,
        cameraScan: true,
        manualMovement: true,
        productRegistration: false,
        photoManagement: false,
        skuLinking: false,
        csvExport: true,
        qrPrinting: true,
        editProduct: false,
        deleteProduct: false,
        stockConsultation: true,
        backups: false,
      })
      .onConflictDoNothing();
  }

  const adminId = master?.id;
  if (!adminId) {
    console.log("Master user already exists, skipping product seed.");
    return;
  }

  // Define clothing products
  const products = [
    { code: "061385", name: "Calça Cargo", color: "PRETO" },
    { code: "078908", name: "Calça Cargo", color: "BEGE" },
    { code: "094223", name: "Jaqueta Bomber", color: "PRETO" },
    { code: "112456", name: "Jaqueta Bomber", color: "AZUL MARINHO" },
    { code: "133790", name: "Camiseta Básica", color: "BRANCO" },
    { code: "145823", name: "Camiseta Básica", color: "CINZA" },
    { code: "167234", name: "Moletom Canguru", color: "PRETO" },
    { code: "178901", name: "Bermuda Jeans", color: "AZUL" },
    { code: "189345", name: "Camisa Social", color: "BRANCO" },
    { code: "201678", name: "Polo Masculina", color: "VERDE" },
    { code: "212345", name: "Short Tactel", color: "PRETO" },
    { code: "223456", name: "Regata", color: "BRANCO" },
  ];

  const numericSizes = ["42", "44", "46", "48", "50", "52", "54"];
  const letterSizes = ["PE", "ME", "GR", "XG", "EG"];

  for (const p of products) {
    const [product] = await db
      .insert(productsTable)
      .values({ code: p.code, name: p.name, color: p.color, lowStockThreshold: 5 })
      .onConflictDoNothing()
      .returning();

    if (!product) continue;

    const sizes = p.name.includes("Camiseta") || p.name.includes("Moletom") || p.name.includes("Regata") || p.name.includes("Polo")
      ? letterSizes
      : numericSizes;

    for (const size of sizes) {
      const sku = `${p.code}-${p.color.replace(/ /g, "_")}-${size}`;
      const qty = Math.floor(Math.random() * 30);
      await db
        .insert(productVariationsTable)
        .values({ productId: product.id, size, sku, quantity: qty })
        .onConflictDoNothing();
    }
  }

  // Add some activity log entries
  const allVariations = await db.select().from(productVariationsTable).limit(5);
  for (const v of allVariations) {
    await db.insert(activityLogsTable).values({
      userId: adminId,
      action: "Entrada de estoque",
      variationId: v.id,
      quantity: Math.floor(Math.random() * 20) + 1,
      note: "Reposição fornecedor",
    });
  }

  console.log("Seed complete!");
  process.exit(0);
}

seed().catch(e => {
  console.error(e);
  process.exit(1);
});
