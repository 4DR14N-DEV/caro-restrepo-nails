import type { AgendaException } from "@caro/shared";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { scheduleExceptions } from "../db/schema.js";
import { addDays, bogotaDate, bogotaInstant, bogotaTime } from "./dates.js";

type ExceptionRow = {
  id: string;
  kind: (typeof scheduleExceptions.$inferSelect)["kind"];
  startsAt: Date;
  endsAt: Date;
  reason: string | null;
};

// Una excepción del horario tal como la ve Caro. El fin a la medianoche siguiente se
// muestra como "24:00", y si cubre el día entero es un bloqueo de todo el día. Abrir más temprano
// y cerrar más tarde se guardan igual, como una apertura extra: la que empieza en el cierre
// habitual de ese día (`closesAt`) o después es un cierre más tarde.
export function toAgendaException(row: ExceptionRow, closesAt = "12:00"): AgendaException {
  const date = bogotaDate(row.startsAt);
  const from = bogotaTime(row.startsAt);
  const endsAtMidnight =
    row.endsAt.getTime() === bogotaInstant(addDays(date, 1), "00:00").getTime();
  const to = endsAtMidnight ? "24:00" : bogotaTime(row.endsAt);
  return {
    id: row.id,
    date,
    kind: row.kind === "extra_open" && from >= closesAt.slice(0, 5) ? "late_close" : row.kind,
    from,
    to,
    allDay: from === "00:00" && to === "24:00",
    reason: row.reason,
  };
}

// Cierra más tarde un día puntual, desde `closing` (el cierre que tiene ahora) hasta `until`. Si
// ya estaba extendido, alarga esa misma extensión en vez de sumar otra. Va con el turno del día.
export async function extendClosing(
  tx: Pick<Database, "insert" | "update">,
  closing: Date,
  until: Date,
  reason: string | null = null,
) {
  const [longer] = await tx
    .update(scheduleExceptions)
    .set({ endsAt: until, ...(reason ? { reason } : {}) })
    .where(and(eq(scheduleExceptions.kind, "extra_open"), eq(scheduleExceptions.endsAt, closing)))
    .returning();
  if (longer) return longer;
  const [added] = await tx
    .insert(scheduleExceptions)
    .values({ kind: "extra_open", startsAt: closing, endsAt: until, reason })
    .returning();
  if (!added) throw new Error("No se guardó el horario.");
  return added;
}
