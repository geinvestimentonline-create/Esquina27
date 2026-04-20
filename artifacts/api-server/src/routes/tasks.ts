import { Router } from "express";
import { db, teamTasksTable, usersTable } from "@workspace/db";
import { eq, or, isNull, desc, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { broadcast } from "../lib/sse";
import { sendPushToUsers } from "../lib/push";
import { logger } from "../lib/logger";

const router = Router();

router.get("/tasks", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  const isMaster = me?.role === "master";

  const rows = await db
    .select({
      task: teamTasksTable,
      from: usersTable,
    })
    .from(teamTasksTable)
    .leftJoin(usersTable, eq(teamTasksTable.fromUserId, usersTable.id))
    .orderBy(desc(teamTasksTable.createdAt));

  const tasks = isMaster
    ? rows
    : rows.filter(r => r.task.toUserId === userId || r.task.toUserId === null);

  const allUsers = await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable);
  const userMap = Object.fromEntries(allUsers.map(u => [u.id, u.name]));

  res.json(tasks.map(r => ({
    id: r.task.id,
    message: r.task.message,
    priority: r.task.priority,
    completed: r.task.completed,
    completedAt: r.task.completedAt?.toISOString() ?? null,
    completedByName: r.task.completedByUserId ? (userMap[r.task.completedByUserId] ?? "") : null,
    toUserId: r.task.toUserId,
    toUserName: r.task.toUserId ? (userMap[r.task.toUserId] ?? "Todos") : "Todos",
    fromUserId: r.task.fromUserId,
    fromUserName: r.from?.name ?? "",
    createdAt: r.task.createdAt.toISOString(),
  })));
});

router.post("/tasks", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") {
    res.status(403).json({ error: "Apenas administradores podem criar tarefas" });
    return;
  }

  const { message, priority, toUserId } = req.body;
  if (!message || typeof message !== "string" || message.trim().length === 0) {
    res.status(400).json({ error: "Mensagem obrigatória" });
    return;
  }

  const [task] = await db.insert(teamTasksTable).values({
    fromUserId: userId,
    toUserId: toUserId ?? null,
    message: message.trim(),
    priority: priority ?? "normal",
  }).returning();

  const allUsers = await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable);
  const userMap = Object.fromEntries(allUsers.map(u => [u.id, u.name]));

  broadcast("tasks");

  // Send Web Push to target user(s) — works even with phone locked
  const pushTitle = task.priority === "urgent" ? "⚠️ Tarefa URGENTE" : "📋 Nova tarefa";
  const senderName = userMap[task.fromUserId] ?? "Equipe";
  sendPushToUsers(
    task.toUserId ? [task.toUserId] : null,
    {
      title: pushTitle,
      body: `${senderName}: ${task.message.slice(0, 100)}`,
      tag: "galpao27-task",
      url: "/tasks",
      urgent: task.priority === "urgent",
    }
  ).catch(err => {
    logger.error({ err }, "Failed to send push notifications for new task");
  });

  res.status(201).json({
    id: task.id,
    message: task.message,
    priority: task.priority,
    completed: task.completed,
    completedAt: null,
    completedByName: null,
    toUserId: task.toUserId,
    toUserName: task.toUserId ? (userMap[task.toUserId] ?? "Todos") : "Todos",
    fromUserId: task.fromUserId,
    fromUserName: userMap[task.fromUserId] ?? "",
    createdAt: task.createdAt.toISOString(),
  });
});

router.patch("/tasks/:id/complete", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const taskId = parseInt(req.params.id);

  const [task] = await db.select().from(teamTasksTable).where(eq(teamTasksTable.id, taskId));
  if (!task) {
    res.status(404).json({ error: "Tarefa não encontrada" });
    return;
  }

  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  const isMaster = me?.role === "master";
  if (!isMaster && task.toUserId !== userId && task.toUserId !== null) {
    res.status(403).json({ error: "Sem permissão" });
    return;
  }

  const completed = !task.completed;
  await db.update(teamTasksTable).set({
    completed,
    completedAt: completed ? new Date() : null,
    completedByUserId: completed ? userId : null,
  }).where(eq(teamTasksTable.id, taskId));

  broadcast("tasks");
  res.json({ success: true, completed });
});

router.delete("/tasks/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const [me] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (me?.role !== "master") {
    res.status(403).json({ error: "Apenas administradores podem excluir tarefas" });
    return;
  }

  const taskId = parseInt(req.params.id);
  await db.delete(teamTasksTable).where(eq(teamTasksTable.id, taskId));
  broadcast("tasks");
  res.json({ success: true });
});

export default router;
