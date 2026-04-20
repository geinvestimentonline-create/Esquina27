import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { vapidPublicKey } from "../lib/push";

const router = Router();

// Return VAPID public key so the client can subscribe
router.get("/push/vapid-key", (_req, res) => {
  res.json({ publicKey: vapidPublicKey ?? "" });
});

// Save a push subscription for the logged-in user
router.post("/push/subscribe", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const { endpoint, keys } = req.body;

  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    res.status(400).json({ error: "Dados de subscription inválidos" });
    return;
  }

  await db.execute(sql.raw(`
    INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (${userId}, '${endpoint.replace(/'/g, "''")}', '${keys.p256dh}', '${keys.auth}')
    ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth
  `));

  res.json({ ok: true });
});

// Remove a subscription (e.g. when user disables notifications)
router.delete("/push/subscribe", requireAuth, async (req, res): Promise<void> => {
  const userId = req.session!.userId!;
  const { endpoint } = req.body;
  if (!endpoint) {
    res.status(400).json({ error: "endpoint obrigatório" });
    return;
  }
  await db.execute(sql.raw(`
    DELETE FROM push_subscriptions WHERE user_id = ${userId} AND endpoint = '${endpoint.replace(/'/g, "''")}'
  `));
  res.json({ ok: true });
});

export default router;
