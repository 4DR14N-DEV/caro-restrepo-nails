import {
  adminAppointmentRequestSchema,
  adminTimesQuerySchema,
  clientUnavailableMessage,
  isUuid,
  LATEST_CLOSING,
  needsExtensionMessage,
  notEditableMessage,
  notWorkingDayMessage,
  outOfHoursMessage,
  pastTimeMessage,
  slotClashMessage,
  summarize,
  type AdminTimes,
  type AgendaChange,
} from "@caro/shared";
import { and, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { Router, type Response } from "express";
import { holdActiveAccount } from "../auth/delete-account.js";
import { requireAdmin } from "../auth/require-admin.js";
import type { Database } from "../db/client.js";
import { writeConflict } from "../db/errors.js";
import { appointments, appointmentServices, users } from "../db/schema.js";
import { invalidInput } from "../http.js";
import { saveNotices, type NewNotice } from "../notices/save.js";
import type { NotifyClients } from "../push/notify.js";
import { loadAgenda } from "./admin-agenda-routes.js";
import { availableTimes, closingOf, lateTimes, placement } from "./availability.js";
import { bogotaDate, bogotaInstant, bogotaTime, MINUTE } from "./dates.js";
import { extendClosing } from "./exceptions.js";
import { limitLockWait, lockDay } from "./locks.js";
import { serviceUnavailable } from "./responses.js";
import { loadActiveServices, loadDays, loadSettings } from "./schedule.js";

// Cada cuánto se le ofrecen horas a Caro. A las clientas, cada `slotStepMinutes`.
const ADMIN_STEP_MINUTES = 15;

// Un motivo por el que la cita no se guarda, con su respuesta.
type Refusal = { error: string; field: string; message: string };

const SLOT_CLASH: Refusal = { error: "slot_taken", field: "time", message: slotClashMessage };
// La clienta borró su cuenta mientras tanto.
const CLIENT_GONE: Refusal = {
  error: "client_unavailable",
  field: "clientId",
  message: clientUnavailableMessage,
};
const NOT_EDITABLE: Refusal = { error: "not_editable", field: "form", message: notEditableMessage };

function conflict(res: Response, error: string, field: string, message: string): void {
  res.status(409).json({ error, fields: { [field]: message } });
}
const refuse = (res: Response, { error, field, message }: Refusal) =>
  conflict(res, error, field, message);

// Errores al guardar con el turno tomado. Devuelve true si ya respondió. La restricción de
// exclusión es la red de seguridad contra superponer citas (RF21).
function answeredWriteError(error: unknown, res: Response): boolean {
  const kind = writeConflict(error);
  if (kind === "busy") res.status(503).json({ error: "busy" });
  if (kind === "clash") refuse(res, SLOT_CLASH);
  return kind !== undefined;
}

// Una clienta con cuenta activa (no admin, no borrada).
async function activeClient(db: Pick<Database, "select">, id: string) {
  const [client] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, id), eq(users.role, "client"), isNull(users.anonymizedAt)));
  return client;
}

// ¿Hay una cita agendada (con su margen) que se pisa con [start, occupiedUntil)?
async function clashes(
  tx: Pick<Database, "select">,
  start: Date,
  occupiedUntil: Date,
  exceptId?: string,
): Promise<boolean> {
  const [other] = await tx
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.status, "scheduled"),
        lt(appointments.startAt, occupiedUntil),
        gt(appointments.occupiedUntil, start),
        exceptId ? ne(appointments.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(other);
}

// La cita tiene que entrar en el horario de ese día. Si solo termina después del cierre y Caro
// dio permiso para esa hora (`extendUntil`), extiende el día. Va con el turno del día.
async function fitInHours(
  tx: Pick<Database, "select" | "insert" | "update">,
  { date, startAt, endAt }: { date: string; startAt: Date; endAt: Date },
  extendUntil: string | undefined,
): Promise<Refusal | undefined> {
  const [day] = await loadDays(tx, date, date);
  const closing = day && closingOf(day);
  const place = day ? placement(day, startAt, endAt, LATEST_CLOSING) : "closed_day";
  if (place === "fits") return undefined;
  if (place === "closed_day" || !closing) {
    return { error: "closed_day", field: "date", message: notWorkingDayMessage };
  }
  if (place === "outside_hours") {
    return { error: "outside_hours", field: "time", message: outOfHoursMessage };
  }
  if (place.extendUntil !== extendUntil) {
    const message = needsExtensionMessage(place.extendUntil, bogotaTime(closing));
    return { error: "needs_extension", field: "time", message };
  }
  await extendClosing(tx, closing, endAt);
  return undefined;
}

// Lo que cada clienta tiene que saber de una cita editada. Si pasó a otra clienta, para la primera
// está cancelada (salvo que ya hubiera pasado) y para la segunda es nueva. Si se movió y además cambiaron los servicios, alcanza
// con una novedad. Si se guardó igual, ninguna.
function editNews(
  appointmentId: string,
  before: { clientId: string; startAt: Date },
  after: { clientId: string; startAt: Date },
  servicesChanged: boolean,
  current: Date,
): NewNotice[] {
  const { clientId: userId, startAt } = after;
  if (before.clientId !== userId) {
    const booked: NewNotice = { kind: "booked", userId, appointmentId, startAt };
    if (before.startAt <= current) return [booked];
    return [
      { kind: "cancelled", userId: before.clientId, appointmentId, startAt: before.startAt },
      booked,
    ];
  }
  if (before.startAt.getTime() !== startAt.getTime()) {
    return [{ kind: "moved", userId, appointmentId, startAt }];
  }
  return servicesChanged ? [{ kind: "changed", userId, appointmentId, startAt }] : [];
}

// Citas que Caro agenda a nombre de una clienta (RF11): sin la ventana de reserva de las
// clientas (hoy mismo o a varios meses), pero dentro de su horario. Solo admin.
// Cada cambio le llega a la clienta como novedad (RF24).
export function adminBookingRouter(
  db: Database,
  now: () => Date,
  notifyClients: NotifyClients = async () => {},
): Router {
  const router = Router();
  router.use(requireAdmin(db));

  async function respond(res: Response, id: string, status: number) {
    const [appointment] = await loadAgenda(db, eq(appointments.id, id), now());
    if (!appointment) throw new Error("No se leyó la cita guardada.");
    const result: AgendaChange = { appointment };
    res.status(status).set("Cache-Control", "no-store").json(result);
  }

  // Los servicios de una cita que se edita: si son los mismos, valen sus copias (con los precios
  // y la duración de cuando se agendó, aunque Caro ya no los ofrezca).
  async function copiesIfSame(id: string, serviceIds: readonly string[]) {
    const copies = await db
      .select()
      .from(appointmentServices)
      .where(eq(appointmentServices.appointmentId, id));
    const same =
      copies.length === serviceIds.length &&
      copies.every((copy) => serviceIds.includes(copy.serviceId));
    return same ? copies : undefined;
  }

  // Horas para agendar o mover una cita ese día.
  router.get("/times", async (req, res) => {
    const parsed = adminTimesQuerySchema.safeParse(req.query);
    if (!parsed.success) return invalidInput(res, parsed.error);
    const { date, services: serviceIds, appointment } = parsed.data;

    const copies = appointment ? await copiesIfSame(appointment, serviceIds) : undefined;
    const chosen = copies ?? (await loadActiveServices(db, serviceIds));
    if (!chosen) return serviceUnavailable(res);
    const { durationMinutes } = summarize(chosen);

    const { bufferMinutes } = await loadSettings(db);
    const rules = { bufferMinutes, slotStepMinutes: ADMIN_STEP_MINUTES };
    const [day] = await loadDays(db, date, date, appointment);
    const closing = day && closingOf(day);
    const later = (time: string) => bogotaInstant(date, time) > now();
    const result: AdminTimes =
      day && closing
        ? {
            times: availableTimes(day, durationMinutes, rules).filter(later),
            late: lateTimes(day, durationMinutes, rules, LATEST_CLOSING).filter(({ time }) =>
              later(time),
            ),
            closesAt: bogotaTime(closing),
          }
        : { times: [], late: [], closesAt: null };
    res.set("Cache-Control", "no-store").json(result);
  });

  router.post("/", async (req, res) => {
    const parsed = adminAppointmentRequestSchema.safeParse(req.body);
    if (!parsed.success) return invalidInput(res, parsed.error);
    const { clientId, serviceIds, date, time, extendUntil } = parsed.data;

    if (!(await activeClient(db, clientId))) {
      return refuse(res, CLIENT_GONE);
    }
    const chosen = await loadActiveServices(db, serviceIds);
    if (!chosen) return serviceUnavailable(res);
    const startAt = bogotaInstant(date, time);
    if (startAt <= now()) return conflict(res, "past_time", "time", pastTimeMessage);

    const { durationMinutes, priceCop } = summarize(chosen);
    const rules = await loadSettings(db);
    const endAt = new Date(startAt.getTime() + durationMinutes * MINUTE);
    const occupiedUntil = new Date(endAt.getTime() + rules.bufferMinutes * MINUTE);

    let outcome: { id: string; news: NewNotice[] } | Refusal;
    try {
      outcome = await db.transaction(async (tx) => {
        // El turno del día, el mismo de las reservas.
        await limitLockWait(tx);
        await lockDay(tx, date);
        // La clienta sigue con cuenta: si la borra a la vez, la cita no queda a nombre de nadie.
        if (!(await holdActiveAccount(tx, clientId, true))) return CLIENT_GONE;
        if (await clashes(tx, startAt, occupiedUntil)) return SLOT_CLASH;
        const refused = await fitInHours(tx, { date, startAt, endAt }, extendUntil);
        if (refused) return refused;
        const [row] = await tx
          .insert(appointments)
          .values({
            clientId,
            startAt,
            endAt,
            occupiedUntil,
            totalPriceCop: priceCop,
            createdBy: "admin",
          })
          .returning({ id: appointments.id });
        if (!row) throw new Error("No se guardó la cita.");
        await tx.insert(appointmentServices).values(
          chosen.map((service) => ({
            appointmentId: row.id,
            serviceId: service.id,
            serviceName: service.name,
            priceCop: service.priceCop,
            durationMinutes: service.durationMinutes,
          })),
        );
        const news: NewNotice[] = [
          { kind: "booked", userId: clientId, appointmentId: row.id, startAt },
        ];
        await saveNotices(tx, news, now());
        return { id: row.id, news };
      });
    } catch (error) {
      if (answeredWriteError(error, res)) return;
      throw error;
    }
    if ("error" in outcome) return refuse(res, outcome);
    await notifyClients(outcome.news);
    await respond(res, outcome.id, 201);
  });

  // Editar: día, hora, servicios y clienta. Si los servicios son los mismos, se conservan
  // sus copias y precios; si cambian, se vuelven a copiar con los precios de hoy.
  router.patch("/:id", async (req, res) => {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    const parsed = adminAppointmentRequestSchema.safeParse(req.body);
    if (!parsed.success) return invalidInput(res, parsed.error);
    const { clientId, serviceIds, date, time, extendUntil } = parsed.data;

    const [existing] = await db
      .select({
        clientId: appointments.clientId,
        startAt: appointments.startAt,
        endAt: appointments.endAt,
      })
      .from(appointments)
      .where(eq(appointments.id, id));
    if (!existing) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    if (!(await activeClient(db, clientId))) {
      return refuse(res, CLIENT_GONE);
    }

    const copies = await copiesIfSame(id, serviceIds);
    const chosen = copies ? undefined : await loadActiveServices(db, serviceIds);
    const list = copies ?? chosen;
    if (!list) return serviceUnavailable(res);
    const { durationMinutes, priceCop } = summarize(list);

    const startAt = bogotaInstant(date, time);
    if (startAt <= now()) return conflict(res, "past_time", "time", pastTimeMessage);
    const rules = await loadSettings(db);
    const endAt = new Date(startAt.getTime() + durationMinutes * MINUTE);
    const occupiedUntil = new Date(endAt.getTime() + rules.bufferMinutes * MINUTE);

    // Sin moverla ni alargarla se guarda igual, aunque esté fuera del horario de hoy: puede ser de
    // antes de un cambio de horario.
    const inPlace =
      startAt.getTime() === existing.startAt.getTime() &&
      endAt.getTime() <= existing.endAt.getTime();

    let outcome: { news: NewNotice[] } | Refusal;
    try {
      outcome = await db.transaction(async (tx) => {
        // Turnos del día viejo y del nuevo, siempre en orden de fecha (como reprogramar).
        await limitLockWait(tx);
        for (const day of [...new Set([bogotaDate(existing.startAt), date])].sort()) {
          await lockDay(tx, day);
        }
        // Primero la cuenta y después la cita, en el mismo orden que el borrado de la cuenta:
        // así las dos no se esperan mutuamente. También la de quien la tenía, que recibe una
        // novedad si la cita pasa a otra clienta.
        if (existing.clientId !== clientId) await holdActiveAccount(tx, existing.clientId);
        if (!(await holdActiveAccount(tx, clientId, true))) return CLIENT_GONE;
        const [fresh] = await tx
          .select({
            status: appointments.status,
            clientId: appointments.clientId,
            startAt: appointments.startAt,
          })
          .from(appointments)
          .where(eq(appointments.id, id))
          .for("update");
        if (fresh?.status !== "scheduled") return NOT_EDITABLE;
        if (await clashes(tx, startAt, occupiedUntil, id)) return SLOT_CLASH;
        const outside = !inPlace && (await fitInHours(tx, { date, startAt, endAt }, extendUntil));
        if (outside) return outside;

        await tx
          .update(appointments)
          .set({
            clientId,
            startAt,
            endAt,
            occupiedUntil,
            totalPriceCop: priceCop,
            updatedAt: now(),
          })
          .where(eq(appointments.id, id));
        if (chosen) {
          await tx.delete(appointmentServices).where(eq(appointmentServices.appointmentId, id));
          await tx.insert(appointmentServices).values(
            chosen.map((service) => ({
              appointmentId: id,
              serviceId: service.id,
              serviceName: service.name,
              priceCop: service.priceCop,
              durationMinutes: service.durationMinutes,
            })),
          );
        }
        const news = editNews(id, fresh, { clientId, startAt }, Boolean(chosen), now());
        await saveNotices(tx, news, now());
        return { news };
      });
    } catch (error) {
      if (answeredWriteError(error, res)) return;
      throw error;
    }
    if ("error" in outcome) return refuse(res, outcome);
    await notifyClients(outcome.news);
    await respond(res, id, 200);
  });

  return router;
}
