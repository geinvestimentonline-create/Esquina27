import { Router } from "express";
import { db, productsTable, productVariationsTable, stockMovementsTable, activityLogsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

function generateSku(code: string, color: string, size: string): string {
  return `${code.toUpperCase()}-${color.toUpperCase()}-${size.toUpperCase()}`;
}

function getStatus(quantity: number, threshold: number): "healthy" | "low" | "zero" {
  if (quantity === 0) return "zero";
  if (quantity <= threshold) return "low";
  return "healthy";
}

function parseCSV(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];

  // Detect separator: comma or semicolon
  const sep = lines[0].includes(";") ? ";" : ",";

  // Parse header — normalize to lowercase, remove BOM
  const rawHeader = lines[0].replace(/^\uFEFF/, "");
  const headers = rawHeader.split(sep).map(h =>
    h.trim().toLowerCase()
      .replace(/[áàã]/g, "a").replace(/[éê]/g, "e")
      .replace(/[íî]/g, "i").replace(/[óõô]/g, "o")
      .replace(/[úû]/g, "u").replace(/[ç]/g, "c")
      .replace(/\s+/g, "_").replace(/"/g, "")
  );

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Handle quoted fields
    const values: string[] = [];
    let current = "";
    let inQuote = false;
    for (const char of line) {
      if (char === '"') { inQuote = !inQuote; continue; }
      if (char === sep && !inQuote) { values.push(current.trim()); current = ""; continue; }
      current += char;
    }
    values.push(current.trim());

    const row: Record<string, string> = {};
    headers.forEach((h, idx) => { row[h] = values[idx] ?? ""; });
    rows.push(row);
  }
  return rows;
}

// Field aliases for flexible column names
const FIELD_ALIASES: Record<string, string[]> = {
  codigo: ["codigo", "code", "cod", "referencia", "ref", "produto"],
  nome: ["nome", "name", "descricao", "description", "produto_nome"],
  cor: ["cor", "color", "colour", "cores"],
  tamanho: ["tamanho", "size", "tam", "grade"],
  quantidade: ["quantidade", "quantity", "qty", "qtd", "estoque", "saldo"],
  limite_baixo: ["limite_baixo", "low_stock", "minimo", "min", "alerta"],
};

function resolveField(row: Record<string, string>, field: string): string {
  const aliases = FIELD_ALIASES[field] || [field];
  for (const alias of aliases) {
    if (row[alias] !== undefined && row[alias] !== "") return row[alias];
  }
  return "";
}

router.post("/products/import", requireAuth, async (req, res): Promise<void> => {
  const { csvText, mode = "add" } = req.body as { csvText: string; mode?: "add" | "replace" };
  const userId = req.session!.userId!;

  if (!csvText || typeof csvText !== "string") {
    res.status(400).json({ error: "csvText é obrigatório" });
    return;
  }

  const rows = parseCSV(csvText);
  if (rows.length === 0) {
    res.status(400).json({ error: "Nenhuma linha válida encontrada no CSV" });
    return;
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors: { row: number; message: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const lineNum = i + 2; // 1-indexed + header

    try {
      const codigo = resolveField(row, "codigo").toUpperCase();
      const nome = resolveField(row, "nome");
      const cor = resolveField(row, "cor").toUpperCase();
      const tamanho = resolveField(row, "tamanho").toUpperCase();
      const qtyRaw = resolveField(row, "quantidade");
      const limiteBaixoRaw = resolveField(row, "limite_baixo");

      if (!codigo || !nome || !cor || !tamanho) {
        errors.push({ row: lineNum, message: `Campos obrigatórios ausentes (codigo, nome, cor, tamanho)` });
        skipped++;
        continue;
      }

      const quantity = parseInt(qtyRaw) || 0;
      const lowStockThreshold = parseInt(limiteBaixoRaw) || 5;

      // Find or create product
      let [product] = await db
        .select()
        .from(productsTable)
        .where(and(eq(productsTable.code, codigo), eq(productsTable.color, cor)));

      if (!product) {
        [product] = await db
          .insert(productsTable)
          .values({ code: codigo, name: nome, color: cor, lowStockThreshold })
          .returning();
      }

      // Find or create variation
      const sku = generateSku(codigo, cor, tamanho);
      let [variation] = await db
        .select()
        .from(productVariationsTable)
        .where(eq(productVariationsTable.sku, sku));

      if (!variation) {
        const status = getStatus(quantity, product.lowStockThreshold);
        [variation] = await db
          .insert(productVariationsTable)
          .values({ productId: product.id, size: tamanho, sku, quantity, status })
          .returning();

        if (quantity > 0) {
          await db.insert(stockMovementsTable).values({
            variationId: variation.id, userId, type: "entry", quantity,
            note: "Importação CSV",
          });
          await db.insert(activityLogsTable).values({
            userId, action: "Entrada",
            variationId: variation.id, quantity,
            note: "Importação CSV",
          });
        }
        created++;
      } else {
        // Update existing variation
        const qtyBefore = variation.quantity;
        const newQty = mode === "replace" ? quantity : qtyBefore + quantity;
        const status = getStatus(newQty, product.lowStockThreshold);
        const delta = Math.abs(newQty - qtyBefore);

        await db
          .update(productVariationsTable)
          .set({ quantity: newQty, status })
          .where(eq(productVariationsTable.id, variation.id));

        if (delta > 0) {
          await db.insert(stockMovementsTable).values({
            variationId: variation.id, userId,
            type: "entry",
            quantity: delta,
            note: `Importação CSV (${mode === "replace" ? "substituição" : "adição"})`,
          });
          await db.insert(activityLogsTable).values({
            userId, action: "Entrada",
            variationId: variation.id,
            quantity: delta,
            note: "Importação CSV",
          });
        }
        updated++;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      errors.push({ row: lineNum, message: msg });
      skipped++;
    }
  }

  res.json({
    total: rows.length,
    created,
    updated,
    skipped,
    errors: errors.slice(0, 50), // cap at 50 errors
  });
});

// Download CSV template
router.get("/products/import/template", requireAuth, (req, res): void => {
  const csv = [
    "codigo,nome,cor,tamanho,quantidade,limite_baixo",
    "061385,Calca Cargo,PRETO,42,10,5",
    "061385,Calca Cargo,PRETO,44,8,5",
    "061385,Calca Cargo,PRETO,46,12,5",
    "062100,Camiseta Basica,BRANCO,PE,20,3",
    "062100,Camiseta Basica,BRANCO,ME,15,3",
    "062100,Camiseta Basica,AZUL,GR,10,3",
  ].join("\n");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=modelo_importacao.csv");
  res.send("\uFEFF" + csv); // BOM for Excel compatibility
});

export default router;
