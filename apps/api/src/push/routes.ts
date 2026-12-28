import { pushEndpointSchema, pushSubscriptionSchema, type PushKey } from "@caro/shared";
import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { Router, type RequestHandler } from "express";
import type { SessionUser } from "../auth/require-user.js";
import type { Database } from "../db/client.js";
import { pushSubscriptions } from "../db/schema.js";
import { invalidInput } from "../http.js";
import type { PushService } from "./sender.js";

// Cada aviso sale a todos los dispositivos de la cuenta: con un tope, nadie puede anotar miles.
const MAX_DEVICES = 10;

// Activar y desactivar los avisos push en cada dispositivo: Caro (RF18) y las clientas (RF24).
// `guard` deja pasar a quien corresponde y guarda la cuenta en `res.locals.user`.
export function pushRouter(db: Database, push: PushService | null, guard: RequestHandler): Router {
  const router = Router();
  router.use(guard);

  router.get("/key", (_req, res) => {
    const body: PushKey = { publicKey: push?.publicKey ?? null };
    res.set("Cache-Control", "no-store").json(body);
  });

  // Un dispositivo se identifica por su endpoint: si ya estaba, se actualizan sus claves y su
  // fecha, y queda a nombre de la cuenta actual.
  router.put("/subscription", async (req, res) => {
    const parsed = pushSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) return invalidInput(res, parsed.error);
    const user = res.locals.user as SessionUser;
    const { endpoint, keys } = parsed.data;
    const mine = eq(pushSubscriptions.userId, user.id);
    await db
      .insert(pushSubscriptions)
      .values({ userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth, createdAt: sql`now()` },
      });
    const latest = db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(mine)
      .orderBy(desc(pushSubscriptions.createdAt))
      .limit(MAX_DEVICES);
    await db.delete(pushSubscriptions).where(and(mine, notInArray(pushSubscriptions.id, latest)));
    res.status(204).end();
  });

  router.post("/subscription/delete", async (req, res) => {
    const parsed = pushEndpointSchema.safeParse(req.body);
    if (!parsed.success) return invalidInput(res, parsed.error);
    const user = res.locals.user as SessionUser;
    await db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.endpoint, parsed.data.endpoint),
          eq(pushSubscriptions.userId, user.id),
        ),
      );
    res.status(204).end();
  });

  return router;
}
