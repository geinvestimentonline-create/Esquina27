import { Router } from "express";
import { db, pickingLogsTable, usersTable } from "@workspace/db";
import { eq, desc, sql, and, gte, lt } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";

const router = Router();

function requireMaster(req: any, res: any, next: any) {
  if (!req.session?.userId) { res.status(401).json({ error: "Não autenticado" }); return; }
  next();
}

router.get("/picking", requireAuth, async (req, res): Promise<void> => {
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, req.session!.userId!));
  if (me?.role !== "master") { res.status(403).json({ error: "Acesso restrito" }); return; }

  const { period = "day", date } = req.query as { period?: string; date?: string };

  const refDate = date ? new Date(date as string) : new Date();
  refDate.setHours(0, 0, 0, 0);

  let fromDate: Date;
  let toDate: Date;

  if (period === "month") {
    fromDate = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
    toDate = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 1);
  } else {
    fromDate = new Date(refDate);
    toDate = new Date(refDate);
    toDate.setDate(toDate.getDate() + 1);
  }

  const rows = await db
    .select({
      log: pickingLogsTable,
      user: usersTable,
    })
    .from(pickingLogsTable)
    .leftJoin(usersTable, eq(pickingLogsTable.userId, usersTable.id))
    .where(and(gte(pickingLogsTable.createdAt, fromDate), lt(pickingLogsTable.createdAt, toDate)))
    .orderBy(desc(pickingLogsTable.createdAt));

  const summary: Record<number, { userId: number; name: string; total: number; entries: number }> = {};
  for (const r of rows) {
    const uid = r.log.userId;
    if (!summary[uid]) summary[uid] = { userId: uid, name: r.user?.name ?? "", total: 0, entries: 0 };
    summary[uid].total += r.log.quantity;
    summary[uid].entries += 1;
  }

  res.json({
    period,
    from: fromDate.toISOString(),
    to: toDate.toISOString(),
    summary: Object.values(summary).sort((a, b) => b.total - a.total),
    logs: rows.map(r => ({
      id: r.log.id,
      userId: r.log.userId,
      userName: r.user?.name ?? "",
      quantity: r.log.quantity,
      note: r.log.note ?? null,
      createdAt: r.log.createdAt.toISOString(),
    })),
  });
});

router.post("/picking", requireAuth, async (req, res): Promise<void> => {
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, req.session!.userId!));
  if (me?.role !== "master") { res.status(403).json({ error: "Acesso restrito" }); return; }

  const { userId, quantity, note } = req.body;
  if (!userId || typeof quantity !== "number" || quantity < 1) {
    res.status(400).json({ error: "userId e quantity (≥1) são obrigatórios" });
    return;
  }

  const [log] = await db.insert(pickingLogsTable).values({
    userId,
    quantity,
    note: note || null,
    loggedByUserId: req.session!.userId!,
  }).returning();

  res.status(201).json(log);
});

router.delete("/picking/:id", requireAuth, async (req, res): Promise<void> => {
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, req.session!.userId!));
  if (me?.role !== "master") { res.status(403).json({ error: "Acesso restrito" }); return; }

  await db.delete(pickingLogsTable).where(eq(pickingLogsTable.id, parseInt(req.params.id)));
  res.json({ success: true });
});

export default router;
