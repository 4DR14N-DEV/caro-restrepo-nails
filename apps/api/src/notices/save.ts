import type { AppointmentNoticeKind, AccountNoticeKind, ClientNoticeEvent } from "@caro/shared";
import { bogotaDate, bogotaTime } from "../booking/dates.js";
import type { Database } from "../db/client.js";
import { notices } from "../db/schema.js";

// Una novedad para una clienta (RF24): de una cita, con la hora que tiene en ese momento, o de su
// cuenta.
export type NewNotice = { userId: string } & (
  | { kind: AppointmentNoticeKind; appointmentId: string; startAt: Date }
  | { kind: AccountNoticeKind }
);

// Guarda las novedades. Va en la misma transacción que el cambio que cuentan: o quedan los dos, o
// ninguno. `readAt` las deja ya vistas.
export async function saveNotices(
  tx: Pick<Database, "insert">,
  list: readonly NewNotice[],
  current: Date,
  readAt: Date | null = null,
): Promise<void> {
  if (list.length === 0) return;
  await tx
    .insert(notices)
    .values(list.map((notice) => ({ ...notice, readAt, createdAt: current })));
}

// La novedad con el día y la hora de Bogotá, lista para escribirla.
export function toEvent(notice: NewNotice): ClientNoticeEvent {
  return "startAt" in notice
    ? {
        kind: notice.kind,
        date: bogotaDate(notice.startAt),
        time: bogotaTime(notice.startAt),
      }
    : { kind: notice.kind };
}
