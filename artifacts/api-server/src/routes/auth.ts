import { Router } from "express";
import bcrypt from "bcryptjs";
import { db, usersTable, userPermissionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { LoginBody, GetCurrentUserResponse } from "@workspace/api-zod";

const router = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { username, password } = parsed.data;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.username, username));

  if (!user) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  req.session!.userId = user.id;
  req.session!.role = user.role;

  const userResponse = GetCurrentUserResponse.parse({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  });

  res.json({ user: userResponse });
});

// DEV ONLY — auto-login as master and redirect to any page
if (process.env.NODE_ENV === "development") {
  router.get("/auth/dev-login", async (req, res): Promise<void> => {
    const redirect = typeof req.query.to === "string" ? req.query.to : "/";
    const [user] = await db.select().from(usersTable).where(eq(usersTable.username, "master"));
    if (!user) { res.status(404).json({ error: "master user not found" }); return; }
    req.session!.userId = user.id;
    req.session!.role = user.role;
    req.session!.save(() => {
      res.redirect(redirect);
    });
  });
}

router.post("/auth/logout", (req, res): void => {
  req.session?.destroy(() => {});
  res.json({ ok: true });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  if (!req.session?.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId));
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  let permissions = null;
  if (user.role === "limited") {
    const [perms] = await db.select().from(userPermissionsTable).where(eq(userPermissionsTable.userId, user.id));
    permissions = perms || null;
  }

  const userResponse = GetCurrentUserResponse.parse({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  });

  res.json({ ...userResponse, permissions });
});

export default router;
