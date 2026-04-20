import webpush from "web-push";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY!;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY!;
const vapidEmail = process.env.VAPID_EMAIL ?? "mailto:admin@galpao27.com";

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidEmail, vapidPublicKey, vapidPrivateKey);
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
  const whereClause = userIds
    ? `WHERE user_id = ANY(ARRAY[${userIds.join(",")}])`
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
}

export async function sendPushToUsers(userIds: number[] | null, payload: PushPayload) {
  if (!vapidPublicKey || !vapidPrivateKey) return;
  const subs = await getSubscriptions(userIds ?? undefined);
  const body = JSON.stringify(payload);

  await Promise.allSettled(
    subs.map(async sub => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          { TTL: 60 }
        );
      } catch (err: unknown) {
        const e = err as { statusCode?: number };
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
