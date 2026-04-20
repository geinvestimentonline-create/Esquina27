import webpush from "web-push";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY ?? "";
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY ?? "";
const vapidEmail = process.env.VAPID_EMAIL ?? "mailto:admin@galpao27.com";

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidEmail, vapidPublicKey, vapidPrivateKey);
  logger.info("Web Push configured with VAPID keys");
} else {
  logger.warn("VAPID keys not set — push notifications disabled");
}

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  urgent?: boolean;
}

interface PushSub {
  id: number;
  userId: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function getSubscriptions(userIds?: number[]): Promise<PushSub[]> {
  if (userIds && userIds.length === 0) return [];
  const whereClause = userIds?.length
    ? `WHERE user_id = ANY(ARRAY[${userIds.join(",")}]::int[])`
    : "";
  const rows = await db.execute(
    sql.raw(`SELECT id, user_id, endpoint, p256dh, auth FROM push_subscriptions ${whereClause}`)
  );
  return (rows.rows as Array<{ id: number; user_id: number; endpoint: string; p256dh: string; auth: string }>).map(r => ({
    id: r.id,
    userId: r.user_id,
    endpoint: r.endpoint,
    p256dh: r.p256dh,
    auth: r.auth,
  }));
}

async function removeStaleSubscription(id: number) {
  await db.execute(sql.raw(`DELETE FROM push_subscriptions WHERE id = ${id}`));
  logger.info({ subId: id }, "Removed stale push subscription");
}

export async function sendPushToUsers(userIds: number[] | null, payload: PushPayload) {
  if (!vapidPublicKey || !vapidPrivateKey) {
    logger.warn("Push skipped: VAPID keys not configured");
    return;
  }

  const subs = await getSubscriptions(userIds ?? undefined);
  logger.info({ count: subs.length, userIds }, "Sending push notifications");

  if (subs.length === 0) {
    logger.info("No push subscriptions found — nothing sent");
    return;
  }

  const body = JSON.stringify(payload);

  await Promise.allSettled(
    subs.map(async sub => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          { TTL: 86400 }
        );
        logger.info({ subId: sub.id, userId: sub.userId }, "Push sent ok");
      } catch (err: unknown) {
        const e = err as { statusCode?: number; body?: string; message?: string };
        logger.error({
          subId: sub.id,
          userId: sub.userId,
          statusCode: e?.statusCode,
          errBody: e?.body,
          message: e?.message,
        }, "Push send failed");
        if (e?.statusCode === 410 || e?.statusCode === 404) {
          await removeStaleSubscription(sub.id);
        }
      }
    })
  );
}

export async function sendPushToAll(payload: PushPayload) {
  return sendPushToUsers(null, payload);
}

export { vapidPublicKey };
