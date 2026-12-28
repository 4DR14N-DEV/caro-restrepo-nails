import {
  atTime,
  closedDayLateMessage,
  closedDayMessage,
  exceptionConflictMessage,
  exceptionRequestSchema,
  formatTime,
  isUuid,
  pastDayMessage,
  type ExceptionResult,
} from "@caro/shared";
import { and, eq, gt, lt } from "drizzle-orm";
import { Router, type Response } from "express";
import { requireAdmin } from "../auth/require-admin.js";
import type { Database } from "../db/client.js";
import { hasPgCode, LOCK_NOT_AVAILABLE } from "../db/errors.js";
import { appointments, businessHours, scheduleExceptions } from "../db/schema.js";
import { invalidInput } from "../http.js";
import { closingOf } from "./availability.js";
import { addDays, bogotaDate, bogotaInstant, bogotaTime, isoWeekday } from "./dates.js";
import { extendClosing, toAgendaException } from "./exceptions.js";
import { isClosedDay } from "./holidays.js";
import { limitLockWait, lockDay } from "./locks.js";
import { loadDays } from "./schedule.js";

function conflict(res: Response, error: string, form: string): void {
  res.status(409).json({ error, fields: { form } });
}

// Panel de Caro: bloqueos y descansos (RF13), y abrir más temprano o cerrar más tarde (RF14), día
// por día.
// Solo admin.
export function adminExceptionsRouter(db: Database, now: () => Date): Router {
  const router = Router();
  router.use(requireAdmin(db));

  router.post("/", async (req, res) => {
    const parsed = exceptionRequestSchema.safeParse(req.body);
    if (!parsed.success) return invalidInput(res, parsed.error);
    const { date, kind, from, to } = parsed.data;
    const reason = parsed.data.reason || null;

    // El pasado no se toca.
    if (date < bogotaDate(now())) return conflict(res, "past_day", pastDayMessage);

    const [hours] = await db
      .select()
      .from(businessHours)
      .where(eq(businessHours.weekday, isoWeekday(date)));
    const respond = (row: Parameters<typeof toAgendaException>[0]) => {
      const result: ExceptionResult = { exception: toAgendaException(row, hours?.closesAt) };
      res.status(201).set("Cache-Control", "no-store").json(result);
    };

    if (kind === "late_close") {
      const outcome = await closeLater(bogotaInstant(date, to ?? "00:00"), date, reason);
      if (outcome === "busy") {
        res.status(503).json({ error: "busy" });
        return;
      }
      if ("refused" in outcome) return conflict(res, outcome.refused, outcome.message);
      return respond(outcome);
    }

    let startsAt: Date;
    let endsAt: Date;
    if (kind === "block_day") {
      startsAt = bogotaInstant(date, "00:00");
      endsAt = bogotaInstant(addDays(date, 1), "00:00");
    } else if (kind === "extra_open") {
      // Desde la hora elegida hasta la apertura habitual; solo los días que abren.
      if (!hours || isClosedDay(date)) return conflict(res, "closed_day", closedDayMessage);
      const opening = hours.opensAt.slice(0, 5);
      if ((from ?? "") >= opening) {
        return conflict(
          res,
          "not_earlier",
          `Elige una hora antes de la apertura de ese día (${formatTime(opening)}).`,
        );
      }
      startsAt = bogotaInstant(date, from ?? opening);
      endsAt = bogotaInstant(date, opening);
    } else {
      startsAt = bogotaInstant(date, from ?? "00:00");
      endsAt = bogotaInstant(date, to ?? "00:00");
    }
    const closes = kind !== "extra_open";

    let saved: Parameters<typeof toAgendaException>[0] | "conflict";
    try {
      saved = await db.transaction(async (tx) => {
        // El turno del día, el mismo de las reservas: ninguna clienta reserva en la franja
        // entre la revisión de abajo y el guardado.
        await limitLockWait(tx);
        await lockDay(tx, date);

        // Un bloqueo o descanso no puede pisar citas agendadas. Se mira la cita en sí, sin
        // su margen: el margen no se exige antes de un bloqueo o descanso.
        if (closes) {
          const [overlapping] = await tx
            .select({ id: appointments.id })
            .from(appointments)
            .where(
              and(
                eq(appointments.status, "scheduled"),
                lt(appointments.startAt, endsAt),
                gt(appointments.endAt, startsAt),
              ),
            )
            .limit(1);
          if (overlapping) return "conflict";
        }

        const [row] = await tx
          .insert(scheduleExceptions)
          .values({ kind: kind === "block_day" ? "block" : kind, startsAt, endsAt, reason })
          .returning();
        if (!row) throw new Error("No se guardó el horario.");
        return row;
      });
    } catch (error) {
      if (hasPgCode(error, LOCK_NOT_AVAILABLE)) {
        res.status(503).json({ error: "busy" });
        return;
      }
      throw error;
    }
    if (saved === "conflict") {
      return conflict(res, "exception_conflict", exceptionConflictMessage);
    }

    respond(saved);
  });

  // Cerrar más tarde: desde el cierre que tiene ese día, que se lee con el turno tomado porque
  // agendar una cita también lo puede extender.
  async function closeLater(until: Date, date: string, reason: string | null) {
    try {
      return await db.transaction(async (tx) => {
        await limitLockWait(tx);
        await lockDay(tx, date);
        const [day] = await loadDays(tx, date, date);
        const closing = day && closingOf(day);
        if (!closing) return { refused: "closed_day", message: closedDayLateMessage };
        if (until <= closing) {
          const now = atTime(bogotaTime(closing));
          return {
            refused: "not_later",
            message: `Ese día ya cierras ${now} Elige una hora después.`,
          };
        }
        return extendClosing(tx, closing, until, reason);
      });
    } catch (error) {
      if (hasPgCode(error, LOCK_NOT_AVAILABLE)) return "busy";
      throw error;
    }
  }

  // Quitar algo cargado: las horas vuelven a ofrecerse solas. Toma el turno del día porque
  // quitar una apertura más temprano también cambia qué horas están libres, y no se puede
  // si ya hay citas en esa franja: quedarían antes de la apertura.
  router.delete("/:id", async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    const [row] = await db.select().from(scheduleExceptions).where(eq(scheduleExceptions.id, id));
    if (!row) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    const date = bogotaDate(row.startsAt);
    if (date < bogotaDate(now())) return conflict(res, "past_day", pastDayMessage);

    let outcome: "removed" | "conflict";
    try {
      outcome = await db.transaction(async (tx) => {
        await limitLockWait(tx);
        await lockDay(tx, date);
        if (row.kind === "extra_open") {
          const [booked] = await tx
            .select({ id: appointments.id })
            .from(appointments)
            .where(
              and(
                eq(appointments.status, "scheduled"),
                lt(appointments.startAt, row.endsAt),
                gt(appointments.endAt, row.startsAt),
              ),
            )
            .limit(1);
          if (booked) return "conflict";
        }
        await tx.delete(scheduleExceptions).where(eq(scheduleExceptions.id, id));
        return "removed";
      });
    } catch (error) {
      if (hasPgCode(error, LOCK_NOT_AVAILABLE)) {
        res.status(503).json({ error: "busy" });
        return;
      }
      throw error;
    }
    if (outcome === "conflict") {
      return conflict(res, "exception_conflict", exceptionConflictMessage);
    }
    res.status(204).end();
  });

  return router;
}
