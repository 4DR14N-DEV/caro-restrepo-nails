import { DELETED_CLIENT_NAME } from "@caro/shared";
import { and, eq, gte, isNull } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { appointments, notices, sessions, users } from "../db/schema.js";
import { dropDevices } from "../push/devices.js";
import { clearAttempts, limitKey, loginPhoneLimit } from "./rate-limit.js";

// Borra la cuenta de una clienta (RF22, Ley 1581): se anonimizan sus datos y se conservan
// las citas pasadas. Las próximas se cancelan (si no, quedarían a nombre de nadie) y liberan
// la hora, sin el plazo de cancelación de las clientas. Todo en una transacción. Devuelve las
// citas que canceló, para avisarle a Caro (RF18).
export async function deleteClientAccount(
  db: Database,
  user: { id: string; phone: string },
  current: Date,
): Promise<{ id: string; startAt: Date }[]> {
  return db.transaction(async (tx) => {
    // Se bloquea la fila primero: una reserva de esta misma clienta que se esté guardando a
    // la vez espera a que termine el borrado.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("update");

    const cancelled = await tx
      .update(appointments)
      .set({ status: "cancelled", cancelledBy: "client", cancelledAt: current })
      .where(
        and(
          eq(appointments.clientId, user.id),
          eq(appointments.status, "scheduled"),
          gte(appointments.startAt, current),
        ),
      )
      .returning({ id: appointments.id, startAt: appointments.startAt });
    await tx
      .update(users)
      .set({
        name: DELETED_CLIENT_NAME,
        phone: null,
        passwordHash: null,
        anonymizedAt: current,
        updatedAt: current,
      })
      .where(eq(users.id, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    // Tampoco quedan sus novedades ni los dispositivos en los que recibía avisos.
    await tx.delete(notices).where(eq(notices.userId, user.id));
    await dropDevices(tx, user.id);
    // Los intentos de ingreso se guardan con el celular: también se borran.
    await clearAttempts(tx, limitKey(loginPhoneLimit, user.phone));
    return cancelled;
  });
}

// Dentro de una transacción que guarda algo a nombre de una cuenta: confirma que sigue activa
// y la retiene hasta el final (FOR SHARE). Si la clienta la está borrando a la vez, espera a
// que el borrado termine y entonces ve la cuenta borrada; si esta transacción va primero, el
// borrado espera y después cancela lo que se guardó. `clientOnly` exige además que no sea admin.
export async function holdActiveAccount(
  tx: Pick<Database, "select">,
  id: string,
  clientOnly = false,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, id),
        isNull(users.anonymizedAt),
        clientOnly ? eq(users.role, "client") : undefined,
      ),
    )
    .for("share");
  return row !== undefined;
}
