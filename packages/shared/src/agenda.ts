import { z } from "zod";
import {
  atTime,
  bookingDateSchema,
  bookingTimeSchema,
  bookingTimesQuerySchema,
  formatTime,
  isUuid,
  serviceIdsSchema,
} from "./booking.js";
import { onlyKnownFields } from "./strict.js";

// Agenda de Caro (RF10, RF12), compartida por la API y el panel.

export type AppointmentStatus = "scheduled" | "completed" | "no_show" | "cancelled";

export interface AgendaAppointment {
  id: string;
  date: string;
  time: string;
  services: string[];
  // Los ids de esos servicios, en el mismo orden (para editar la cita).
  serviceIds: string[];
  durationMinutes: number;
  totalPriceCop: number;
  status: AppointmentStatus;
  // Sin celular si la clienta borró su cuenta (queda anonimizada).
  client: { id: string; name: string; phone: string | null };
  // Completada o "no asistió": solo cuando la cita ya empezó y no está cancelada.
  canMark: boolean;
  // Cancelar: solo si está agendada.
  canCancel: boolean;
}

// Lo que Caro carga para un día (RF13, RF14). Un bloqueo de todo el día va de 00:00 a 24:00.
// `extra_open` abre más temprano; `late_close`, cierra más tarde.
export type ExceptionKind = "block" | "break" | "extra_open" | "late_close";

export interface AgendaException {
  id: string;
  date: string;
  kind: ExceptionKind;
  from: string;
  to: string;
  allDay: boolean;
  // Solo para Caro; las clientas nunca lo ven.
  reason: string | null;
}

export interface Agenda {
  appointments: AgendaAppointment[];
  exceptions: AgendaException[];
}

// Un mes en el calendario ocupa hasta 6 semanas.
export const AGENDA_MAX_DAYS = 42;

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;

// ?from=2026-11-23&to=2026-11-28&cancelled=1 (las canceladas solo con 1; 0 o sin el
// parámetro, no).
export const agendaQuerySchema = z
  .object({
    from: bookingDateSchema,
    to: bookingDateSchema,
    cancelled: z.enum(["0", "1"], "Usa 0 o 1 para mostrar las canceladas.").optional(),
  })
  .refine(({ from, to }) => to >= from, {
    message: "La fecha final no puede ser anterior a la inicial.",
    path: ["to"],
  })
  .refine(({ from, to }) => daysBetween(from, to) < AGENDA_MAX_DAYS, {
    message: `Elige un rango de hasta ${AGENDA_MAX_DAYS} días.`,
    path: ["to"],
  });

// Marcar una cita (RF12). "Agendada" no se elige: es el estado de partida.
export const appointmentStatusRequestSchema = z.strictObject(
  {
    status: z.enum(
      ["completed", "no_show", "cancelled"],
      "Elige completada, no asistió o cancelada.",
    ),
  },
  onlyKnownFields,
);

export type MarkedStatus = z.output<typeof appointmentStatusRequestSchema>["status"];

export interface AgendaChange {
  appointment: AgendaAppointment;
}

export const notStartedMessage = "Solo puedes marcarla cuando la cita ya empezó.";
export const cancelledIsFinalMessage = "Esta cita está cancelada y no se puede cambiar.";
export const onlyScheduledCancelMessage = "Solo se puede cancelar una cita agendada.";

const quarterMessage = "Elige una hora en múltiplos de 15 minutos.";
export const quarterTime = (missing: string) =>
  z.string(missing).regex(/^([01]\d|2[0-3]):(00|15|30|45)$/, quarterMessage);
const startMessage = "Elige la hora de inicio.";
const endMessage = "Elige la hora de fin.";

// Hasta dónde se puede estirar el horario, el habitual o el de un día puntual.
export const EARLIEST_OPENING = "08:00";
export const LATEST_CLOSING = "21:00";
export const REASON_MAX_LENGTH = 100;

// Cargar algo en el horario de un día. "block_day" bloquea el día entero; "block" y
// "break" piden desde y hasta; "extra_open" pide solo desde (hasta la apertura habitual) y
// "late_close", solo hasta (desde el cierre de ese día).
export const exceptionRequestSchema = z
  .strictObject(
    {
      date: bookingDateSchema,
      kind: z.enum(
        ["block_day", "block", "break", "extra_open", "late_close"],
        "Elige qué quieres cargar.",
      ),
      from: quarterTime(startMessage).optional(),
      to: quarterTime(endMessage).optional(),
      reason: z
        .string()
        .trim()
        .max(REASON_MAX_LENGTH, `El motivo puede tener hasta ${REASON_MAX_LENGTH} caracteres.`)
        .optional(),
    },
    onlyKnownFields,
  )
  .superRefine((input, context) => {
    const issue = (path: string, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });
    // Lo que un tipo no usa se rechaza en vez de ignorarlo en silencio.
    if (input.kind === "block_day") {
      const noHours = "Bloquear todo el día no lleva horas.";
      if (input.from) issue("from", noHours);
      if (input.to) issue("to", noHours);
    }
    if (input.kind === "block" || input.kind === "break") {
      if (!input.from) issue("from", startMessage);
      if (!input.to) issue("to", endMessage);
      if (input.from && input.to && input.to <= input.from) {
        issue("to", "La hora de fin tiene que ser después de la de inicio.");
      }
    }
    if (input.kind === "extra_open") {
      if (!input.from) issue("from", startMessage);
      else if (input.from < EARLIEST_OPENING) issue("from", "Se puede abrir desde las 8:00.");
      if (input.to) {
        issue("to", "Abrir más temprano va hasta la apertura habitual: no lleva hora de fin.");
      }
    }
    if (input.kind === "late_close") {
      if (!input.to) issue("to", "Elige hasta qué hora atiendes.");
      else if (input.to > LATEST_CLOSING) {
        issue("to", `Se puede cerrar hasta las ${formatTime(LATEST_CLOSING)}`);
      }
      if (input.from) {
        issue("from", "Cerrar más tarde va desde el cierre de ese día: no lleva hora de inicio.");
      }
    }
  });

export type ExceptionRequest = z.output<typeof exceptionRequestSchema>;

export interface ExceptionResult {
  exception: AgendaException;
}

export const exceptionConflictMessage =
  "Ya hay citas en esa franja. Muévelas o cancélalas primero.";
export const pastDayMessage = "No se puede cambiar el horario de un día que ya pasó.";
export const closedDayMessage = "Ese día no abre: no se puede abrir más temprano.";
export const closedDayLateMessage = "Ese día no abre: no se puede cerrar más tarde.";

// "13:00", "14:00" → "1:00–2:00 p. m."; si cambian de a. m. a p. m., van las dos completas.
// "24:00" es la medianoche al final del día.
export function formatRange(from: string, to: string): string {
  const start = formatTime(from);
  const end = formatTime(to === "24:00" ? "00:00" : to);
  const startSuffix = start.slice(start.indexOf(" "));
  const endSuffix = end.slice(end.indexOf(" "));
  return startSuffix === endSuffix && to !== "24:00"
    ? `${start.slice(0, start.indexOf(" "))}–${end}`
    : `${start}–${end}`;
}

const EXCEPTION_NAMES: Record<ExceptionKind, string> = {
  block: "Bloqueado",
  break: "Descanso",
  extra_open: "Abre más temprano",
  late_close: "Cierra más tarde",
};

// "Descanso 1:00–2:00 p. m.", "Día bloqueado".
export function describeException(exception: AgendaException): string {
  if (exception.allDay) return "Día bloqueado";
  return `${EXCEPTION_NAMES[exception.kind]} ${formatRange(exception.from, exception.to)}`;
}

// Citas que agenda Caro a nombre de una clienta (RF11): sin la ventana de reserva de las
// clientas, pero dentro de su horario. Editar manda los mismos campos.
const clientMessage = "Elige una clienta.";
export const adminAppointmentRequestSchema = z.strictObject(
  {
    clientId: z
      .string(clientMessage)
      .refine(isUuid, clientMessage)
      .transform((id) => id.toLowerCase()),
    serviceIds: serviceIdsSchema,
    date: bookingDateSchema,
    time: bookingTimeSchema,
    // Permiso para cerrar más tarde ese día si la cita termina después del cierre. Es la hora en
    // la que termina, para que Caro sepa a qué dice que sí.
    extendUntil: bookingTimeSchema.optional(),
  },
  onlyKnownFields,
);

export type AdminAppointmentRequest = z.output<typeof adminAppointmentRequestSchema>;

// Horas para agendar o mover una cita: ?date=2026-11-23&services=id1,id2 y, al editar,
// &appointment=id (su propia hora está libre).
export const adminTimesQuerySchema = bookingTimesQuerySchema.extend({
  appointment: z.string().refine(isUuid, "Esa cita no existe.").optional(),
});

export interface AdminTimes {
  // Libres dentro del horario.
  times: string[];
  // Libres, pero la cita termina después del cierre: piden extender el día hasta `until`.
  late: { time: string; until: string }[];
  // Cierre de ese día; `null` si no abre.
  closesAt: string | null;
}

// Una clienta en la búsqueda del panel.
export interface ClientSummary {
  id: string;
  name: string;
  phone: string;
}

export const slotClashMessage = "Esa hora choca con otra cita.";
export const pastTimeMessage = "Esa hora ya pasó.";
export const notWorkingDayMessage = "Ese día no atiendes.";
export const outOfHoursMessage = "Esa hora está fuera de tu horario de ese día.";
// La hora termina en "a. m." o "p. m.": ese punto cierra la oración.
export const needsExtensionMessage = (until: string, closesAt: string) =>
  `Este servicio termina ${atTime(until)} y ese día cierras ${atTime(closesAt)}`;
export const clientUnavailableMessage = "Esa clienta ya no está disponible.";
export const notEditableMessage = "Solo se puede editar una cita agendada.";
