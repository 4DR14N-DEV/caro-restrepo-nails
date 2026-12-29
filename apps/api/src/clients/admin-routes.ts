import {
  isUuid,
  type ClientRow,
  type ClientSummary,
  type ClientUpcoming,
  type PasswordReset,
} from "@caro/shared";
import {
  and,
  asc,
  count,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  like,
  lt,
  max,
  min,
  or,
} from "drizzle-orm";
import { Router, type Response } from "express";
import { generatePassword, hashPassword } from "../auth/password.js";
import { clearAttempts, limitKey, loginPhoneLimit } from "../auth/rate-limit.js";
import { requireAdmin } from "../auth/require-admin.js";
import { loadAgenda } from "../booking/admin-agenda-routes.js";
import { bogotaDate, bogotaTime } from "../booking/dates.js";
import type { Database } from "../db/client.js";
import { appointments, sessions, users } from "../db/schema.js";
import { saveNotices, type NewNotice } from "../notices/save.js";
import { dropDevices } from "../push/devices.js";
import type { NotifyClients } from "../push/notify.js";

const SEARCH_LIMIT = 10;

function notFound(res: Response): void {
  res.status(404).json({ error: "not_found" });
}

// Clientas en el panel de Caro (RF17) y la búsqueda para agendar a su nombre (RF11). Solo admin.
export function adminClientsRouter(
  db: Database,
  now: () => Date,
  notifyClients: NotifyClients = async () => {},
): Router {
  const router = Router();
  router.use(requireAdmin(db));

  // Búsqueda para agendar a su nombre: por nombre o por celular.
  router.get("/", async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    if (q.length < 2) {
      res.json({ clients: [] });
      return;
    }
    // Los comodines de LIKE que escriba Caro se buscan como texto.
    const text = `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const digits = q.replace(/\D/g, "");
    const rows = await db
      .select({ id: users.id, name: users.name, phone: users.phone })
      .from(users)
      .where(
        and(
          eq(users.role, "client"),
          isNull(users.anonymizedAt),
          or(
            ilike(users.name, text),
            digits.length >= 3 ? like(users.phone, `%${digits}%`) : undefined,
          ),
        ),
      )
      .orderBy(asc(users.name), asc(users.id))
      .limit(SEARCH_LIMIT);
    const clients: ClientSummary[] = rows.flatMap((row) =>
      row.phone ? [{ id: row.id, name: row.name, phone: row.phone }] : [],
    );
    res.set("Cache-Control", "no-store").json({ clients });
  });

  // Todas las clientas con cuenta, por nombre: cuándo se registraron, cuántas citas agendadas
  // tienen desde ahora, cuándo es la primera y cuándo vinieron por última vez. Las admins y las
  // cuentas borradas no aparecen.
  router.get("/list", async (_req, res) => {
    const current = now();
    const [rows, scheduled, visits] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          phone: users.phone,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(and(eq(users.role, "client"), isNull(users.anonymizedAt)))
        .orderBy(asc(users.name), asc(users.id)),
      db
        .select({
          clientId: appointments.clientId,
          upcoming: count(),
          next: min(appointments.startAt),
        })
        .from(appointments)
        .where(and(eq(appointments.status, "scheduled"), gte(appointments.startAt, current)))
        .groupBy(appointments.clientId),
      // Una agendada que ya pasó también es una visita: Caro no siempre las marca.
      db
        .select({ clientId: appointments.clientId, last: max(appointments.startAt) })
        .from(appointments)
        .where(
          and(
            inArray(appointments.status, ["scheduled", "completed"]),
            lt(appointments.startAt, current),
          ),
        )
        .groupBy(appointments.clientId),
    ]);
    const byClient = new Map(scheduled.map((row) => [row.clientId, row]));
    const lastVisits = new Map(visits.map((row) => [row.clientId, row.last]));
    const clients: ClientRow[] = rows.flatMap((row) => {
      if (!row.phone) return [];
      const next = byClient.get(row.id)?.next;
      const last = lastVisits.get(row.id);
      return [
        {
          id: row.id,
          name: row.name,
          phone: row.phone,
          registeredOn: bogotaDate(row.createdAt),
          upcoming: byClient.get(row.id)?.upcoming ?? 0,
          next: next ? { date: bogotaDate(next), time: bogotaTime(next) } : null,
          lastVisit: last ? bogotaDate(last) : null,
        },
      ];
    });
    res.set("Cache-Control", "no-store").json({ clients });
  });

  // Las citas agendadas de una clienta desde ahora, para su ficha.
  router.get("/:id/appointments", async (req, res) => {
    const id = req.params.id;
    if (!isUuid(id)) return notFound(res);
    const [client] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, id), eq(users.role, "client"), isNull(users.anonymizedAt)));
    if (!client) return notFound(res);
    const current = now();
    const result: ClientUpcoming = {
      appointments: await loadAgenda(
        db,
        and(
          eq(appointments.clientId, id),
          eq(appointments.status, "scheduled"),
          gte(appointments.startAt, current),
        ),
        current,
      ),
    };
    res.set("Cache-Control", "no-store").json(result);
  });

  // Clave nueva para una clienta que olvidó la suya (RF17). Se muestra una sola vez; cierra
  // sus sesiones, saca sus dispositivos de los avisos (después del último: que la contraseña
  // cambió) y le quita el bloqueo por intentos fallidos. Nunca para una admin: la
  // contraseña de Caro se cambia con el comando de la API.
  router.post("/:id/password", async (req, res) => {
    const id = req.params.id;
    if (!isUuid(id)) return notFound(res);
    const password = generatePassword();
    const passwordHash = await hashPassword(password);

    const news: NewNotice[] = [{ kind: "password_reset", userId: id }];
    const reset = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(users)
        .set({ passwordHash, updatedAt: now() })
        .where(and(eq(users.id, id), eq(users.role, "client"), isNull(users.anonymizedAt)))
        .returning({ id: users.id, name: users.name, phone: users.phone });
      if (!row?.phone) return undefined;
      await tx.delete(sessions).where(eq(sessions.userId, row.id));
      await clearAttempts(tx, limitKey(loginPhoneLimit, row.phone));
      await saveNotices(tx, news, now());
      return {
        client: { id: row.id, name: row.name, phone: row.phone },
        devices: await dropDevices(tx, row.id),
      };
    });
    if (!reset) return notFound(res);

    await notifyClients(news, reset.devices);
    const result: PasswordReset = { client: reset.client, password };
    res.set("Cache-Control", "no-store").json(result);
  });

  return router;
}
