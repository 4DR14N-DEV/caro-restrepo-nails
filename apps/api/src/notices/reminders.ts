import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { addDays, bogotaDate, bogotaInstant } from "../booking/dates.js";
import { createDatabase, type Database } from "../db/client.js";
import { appointments, notices, users } from "../db/schema.js";
import { clientNotifier, type NotifyClients } from "../push/notify.js";
import type { PushService } from "../push/sender.js";
import type { NewNotice } from "./save.js";

// Cuánto se guardan las novedades.
const KEEP_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

// Tope para enviar los avisos: Netlify corta la tarea a los 30 segundos.
const PUSH_DEADLINE_MS = 15_000;

// Le recuerda a cada clienta su cita de mañana (RF24). Corre una vez por día; si se repite, no
// recuerda dos veces: la base acepta un solo recordatorio por cita y hora, y solo se avisa lo que
// se guardó ahora. De paso borra las novedades viejas. Devuelve cuántos recordatorios salieron.
export async function sendReminders(
  db: Database,
  current: Date,
  notifyClients: NotifyClients,
): Promise<number> {
  const tomorrow = addDays(bogotaDate(current), 1);
  const rows = await db
    .insert(notices)
    .select(
      db
        .select({
          id: sql<string>`gen_random_uuid()`.as("id"),
          userId: appointments.clientId,
          kind: sql<"reminder">`'reminder'::notice_kind`.as("kind"),
          appointmentId: appointments.id,
          startAt: appointments.startAt,
          readAt: sql<Date | null>`null::timestamptz`.as("read_at"),
          createdAt: sql<Date>`${current.toISOString()}::timestamptz`.as("created_at"),
        })
        .from(appointments)
        .innerJoin(users, eq(users.id, appointments.clientId))
        .where(
          and(
            eq(appointments.status, "scheduled"),
            gte(appointments.startAt, bogotaInstant(tomorrow, "00:00")),
            lt(appointments.startAt, bogotaInstant(addDays(tomorrow, 1), "00:00")),
            eq(users.role, "client"),
            isNull(users.anonymizedAt),
          ),
        ),
    )
    .onConflictDoNothing()
    .returning({
      userId: notices.userId,
      appointmentId: notices.appointmentId,
      startAt: notices.startAt,
    });
  const reminders = rows.flatMap(({ userId, appointmentId, startAt }): NewNotice[] =>
    appointmentId && startAt ? [{ kind: "reminder", userId, appointmentId, startAt }] : [],
  );
  await notifyClients(reminders);

  await db
    .delete(notices)
    .where(lt(notices.createdAt, new Date(current.getTime() - KEEP_DAYS * DAY_MS)));
  return reminders.length;
}

// La tarea diaria, con su propia conexión. Si algo falla, lanza: así Netlify la muestra con error.
export async function runReminders(
  url: string | undefined,
  push: PushService | null,
  current = new Date(),
): Promise<void> {
  if (!url) throw new Error("Falta DATABASE_URL: no se enviaron los recordatorios.");
  const { db, pool } = createDatabase(url, { max: 1 });
  try {
    const notifyClients = clientNotifier(db, push, { deadlineMs: PUSH_DEADLINE_MS });
    console.info(`Recordatorios: ${await sendReminders(db, current, notifyClients)} para mañana.`);
  } finally {
    await pool.end().catch(() => undefined);
  }
}
