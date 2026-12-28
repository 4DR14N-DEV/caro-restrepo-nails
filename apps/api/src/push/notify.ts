import {
  appointmentNoticePayload,
  clientNoticePayload,
  type AppointmentNotice,
} from "@caro/shared";
import { eq, inArray } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { pushSubscriptions, users } from "../db/schema.js";
import { toEvent, type NewNotice } from "../notices/save.js";
import type { PushService } from "./sender.js";

// Los avisos, ya armados o como una función que los arma (por ejemplo, si hace falta leer la
// base): así esa lectura también queda protegida y no se hace si no hay avisos push.
type Notices = AppointmentNotice[] | (() => Promise<AppointmentNotice[]>);

// Avisa a Caro lo que hizo una clienta con sus citas (RF18).
export type NotifyAdmins = (notices: Notices) => Promise<void>;

// Un dispositivo con los avisos activos y de quién es.
export type Device = Pick<
  typeof pushSubscriptions.$inferSelect,
  "userId" | "endpoint" | "p256dh" | "auth"
>;

export const deviceColumns = {
  userId: pushSubscriptions.userId,
  endpoint: pushSubscriptions.endpoint,
  p256dh: pushSubscriptions.p256dh,
  auth: pushSubscriptions.auth,
};

// Avisa a cada clienta sus novedades, ya guardadas (RF24). `devices` son los dispositivos a los
// que enviar cuando ya no están en la base (al cambiar la contraseña se borran).
export type NotifyClients = (notices: NewNotice[], devices?: Device[]) => Promise<void>;

interface Options {
  // Tope total para avisar: el tiempo límite de `sender.ts` es por conexión, y una respuesta
  // lenta pero constante podría demorar más la respuesta a quien hizo el cambio.
  deadlineMs?: number;
}

const DEFAULT_DEADLINE_MS = 4000;

class DeadlineExceeded extends Error {}

type Delivery = { device: Device; payload: string };

// Se llama después de guardar y antes de responder: en Netlify Functions la función puede
// congelarse apenas responde. Nunca lanza y termina a lo sumo en `deadlineMs`: si un aviso no
// sale, el cambio ya está guardado y la respuesta no cambia.
function deliverer(
  db: Database,
  push: PushService | null,
  { deadlineMs = DEFAULT_DEADLINE_MS }: Options,
): (build: () => Promise<Delivery[]>) => Promise<void> {
  async function send(service: PushService, build: () => Promise<Delivery[]>): Promise<void> {
    const results = await Promise.allSettled(
      (await build()).map(async ({ device: { endpoint, p256dh, auth }, payload }) => ({
        endpoint,
        result: await service.send({ endpoint, keys: { p256dh, auth } }, payload),
      })),
    );

    const gone = new Set<string>();
    for (const outcome of results) {
      if (outcome.status === "rejected") {
        console.error("No se pudo enviar un aviso push.", outcome.reason);
      } else if (outcome.value.result === "gone") {
        gone.add(outcome.value.endpoint);
      }
    }
    // El servicio de push dice que ya no existen: se borran para no volver a intentarlo.
    if (gone.size > 0) {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, [...gone]));
    }
  }

  return async (build) => {
    if (!push) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new DeadlineExceeded()), deadlineMs);
    });
    try {
      await Promise.race([send(push, build), deadline]);
    } catch (error) {
      if (error instanceof DeadlineExceeded) {
        console.error(`Los avisos push superaron el tiempo máximo (${deadlineMs} ms).`);
      } else {
        console.error("No se pudieron enviar los avisos push.", error);
      }
    } finally {
      clearTimeout(timer);
    }
  };
}

export function adminNotifier(
  db: Database,
  push: PushService | null,
  options: Options = {},
): NotifyAdmins {
  const deliver = deliverer(db, push, options);
  return (notices) =>
    deliver(async () => {
      const list = typeof notices === "function" ? await notices() : notices;
      if (list.length === 0) return [];
      // Solo los dispositivos de cuentas admin.
      const devices = await db
        .select(deviceColumns)
        .from(pushSubscriptions)
        .innerJoin(users, eq(users.id, pushSubscriptions.userId))
        .where(eq(users.role, "admin"));
      const payloads = list.map((notice) => JSON.stringify(appointmentNoticePayload(notice)));
      return devices.flatMap((device) => payloads.map((payload) => ({ device, payload })));
    });
}

export function clientNotifier(
  db: Database,
  push: PushService | null,
  options: Options = {},
): NotifyClients {
  const deliver = deliverer(db, push, options);
  return async (notices, known) => {
    if (notices.length === 0) return;
    await deliver(async () => {
      const userIds = [...new Set(notices.map((notice) => notice.userId))];
      const devices =
        known ??
        (await db
          .select(deviceColumns)
          .from(pushSubscriptions)
          .where(inArray(pushSubscriptions.userId, userIds)));
      return notices.flatMap((notice) => {
        const payload = JSON.stringify(clientNoticePayload(toEvent(notice)));
        return devices
          .filter((device) => device.userId === notice.userId)
          .map((device) => ({ device, payload }));
      });
    });
  };
}
