import { pushEndpointSchema, pushSubscriptionSchema, type PushKey } from "@caro/shared";
import { and, count, eq, isNull, ne, notInArray, or } from "drizzle-orm";
import { Router, type RequestHandler } from "express";
import type { SessionUser } from "../auth/require-user.js";
import type { Database } from "../db/client.js";
import { pushSubscriptions, users } from "../db/schema.js";
import { invalidInput } from "../http.js";
import type { PushService } from "./sender.js";

// Cada aviso sale a todos los dispositivos de la cuenta: con un tope, nadie puede anotar miles. Al
// llegar no se saca ninguno de los que ya estaban: si no, quien supiera la contraseña podría dejar a
// la clienta sin el aviso de que se la cambiaron. Los que ya no existen se borran solos al enviar.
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

  // Un dispositivo se identifica por su endpoint: si ya estaba, se actualizan sus claves y queda a
  // nombre de la cuenta actual (un celular compartido, o la misma clienta con otra cuenta). Salvo el
  // de Caro: si una clienta entra desde ahí, Caro dejaría de recibir los avisos sin saberlo.
  router.put("/subscription", async (req, res) => {
    const parsed = pushSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) return invalidInput(res, parsed.error);
    const user = res.locals.user as SessionUser;
    const { endpoint, keys } = parsed.data;

    const admins = db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
    const notCaros = or(
      eq(pushSubscriptions.userId, user.id),
      notInArray(pushSubscriptions.userId, admins),
    );
    const refused = await db.transaction(async (tx) => {
      // De a uno por cuenta: si no, muchos pedidos a la vez pasarían el tope. De paso, si la clienta
      // borró su cuenta mientras tanto, el dispositivo no queda a nombre de nadie.
      const [account] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, user.id), isNull(users.anonymizedAt)))
        .for("no key update");
      if (!account) return { status: 401, error: "unauthorized" };

      const [others] = await tx
        .select({ total: count() })
        .from(pushSubscriptions)
        .where(
          and(eq(pushSubscriptions.userId, user.id), ne(pushSubscriptions.endpoint, endpoint)),
        );
      if ((others?.total ?? 0) >= MAX_DEVICES) return { status: 409, error: "too_many_devices" };

      const [saved] = await tx
        .insert(pushSubscriptions)
        .values({ userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth },
          ...(user.role === "client" && notCaros ? { setWhere: notCaros } : {}),
        })
        .returning({ id: pushSubscriptions.id });
      return saved ? undefined : { status: 409, error: "device_taken" };
    });
    if (refused) {
      res.status(refused.status).json({ error: refused.error });
      return;
    }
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
