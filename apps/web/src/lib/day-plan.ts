import {
  bogotaDate,
  describeException,
  formatDuration,
  formatPrice,
  formatTime,
  isoWeekday,
  colombianHolidays,
  type AgendaAppointment,
  type AgendaException,
  type ScheduleSettings,
} from "@caro/shared";
import { bogotaTime } from "./home";

// El día de Caro para dibujarlo: de qué hora a qué hora, qué está ocupado y qué huecos quedan. Las
// horas van en minutos desde la medianoche.

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const endOf = (appointment: AgendaAppointment) =>
  toMinutes(appointment.time) + appointment.durationMinutes;

// Cómo va una cita ahora: por venir, en curso, y después completada, a la que faltó, cancelada o
// todavía sin marcar.
export type VisitState = "next" | "now" | "done" | "missed" | "cancelled" | "unmarked";

export function visitState(appointment: AgendaAppointment, now: Date): VisitState {
  const { status, date } = appointment;
  if (status === "completed") return "done";
  if (status === "no_show") return "missed";
  if (status === "cancelled") return "cancelled";
  const today = bogotaDate(now);
  const time = toMinutes(bogotaTime(now));
  if (date < today || (date === today && endOf(appointment) <= time)) return "unmarked";
  return date === today && toMinutes(appointment.time) <= time ? "now" : "next";
}

// Cuánto va de una cita en curso, de 0 a 1, con segundos: se pinta mientras se atiende.
export function visitProgress(appointment: AgendaAppointment, now: Date): number {
  const start = Date.parse(`${appointment.date}T${appointment.time}:00-05:00`);
  const passed = (now.getTime() - start) / (appointment.durationMinutes * 60_000);
  return Math.min(1, Math.max(0, passed));
}

// Un hueco más corto no se ofrece: no entra ningún servicio.
const SHORTEST_GAP = 30;
// Lo menos que ocupa una cita en el dibujo, para que se lea.
const SHORTEST_VISIT = 45;

export interface Block {
  id: string;
  from: number;
  to: number;
  label: string;
}

export interface Gap {
  from: number;
  minutes: number;
}

export interface DayPlan {
  date: string;
  // Por qué no se atiende ese día; sin esto, abre.
  closed: "Domingo" | "Festivo" | "Cerrado" | "Bloqueado" | undefined;
  // El horario de ese día, estirado si alguna cita quedó afuera.
  opens: number;
  closes: number;
  // Las que no se cancelaron, en orden.
  appointments: AgendaAppointment[];
  blocks: Block[];
  // Desde ahora, si es hoy; un día que ya pasó no tiene huecos.
  gaps: Gap[];
  // Cuánto del horario está ocupado, de 0 a 100.
  load: number;
}

export interface DayData {
  appointments: readonly AgendaAppointment[];
  exceptions: readonly AgendaException[];
  settings: ScheduleSettings;
}

export function planDay(date: string, data: DayData, now: Date): DayPlan {
  const { settings } = data;
  const today = bogotaDate(now);
  const weekday = isoWeekday(date);
  const hours = settings.hours.find((day) => day.weekday === weekday);
  const exceptions = data.exceptions.filter((exception) => exception.date === date);
  const appointments = data.appointments
    .filter((item) => item.date === date && item.status !== "cancelled")
    .sort((a, b) => a.time.localeCompare(b.time));

  const closed =
    weekday === 7
      ? "Domingo"
      : colombianHolidays(Number(date.slice(0, 4))).includes(date)
        ? "Festivo"
        : !hours?.opensAt || !hours.closesAt
          ? "Cerrado"
          : exceptions.some((exception) => exception.allDay)
            ? "Bloqueado"
            : undefined;

  // Sin horario ese día, el que haya entre sus citas; si no tiene, uno cualquiera para dibujar.
  let opens = hours?.opensAt ? toMinutes(hours.opensAt) : 9 * 60;
  let closes = hours?.closesAt ? toMinutes(hours.closesAt) : 19 * 60;
  for (const exception of exceptions) {
    if (exception.kind === "extra_open") opens = Math.min(opens, toMinutes(exception.from));
    if (exception.kind === "late_close") closes = Math.max(closes, toMinutes(exception.to));
  }

  const blocks = exceptions
    .filter(({ kind, allDay }) => (kind === "block" || kind === "break") && !allDay)
    .map((exception) => ({
      id: exception.id,
      from: Math.max(opens, toMinutes(exception.from)),
      to: Math.min(closes, toMinutes(exception.to)),
      label: [describeException(exception), exception.reason].filter(Boolean).join(", "),
    }))
    .filter(({ from, to }) => to > from);

  const gaps: Gap[] = [];
  if (!closed && date >= today) {
    // Hoy, desde ahora, en múltiplos de 5 minutos.
    let free =
      date === today ? Math.max(opens, Math.ceil(toMinutes(bogotaTime(now)) / 5) * 5) : opens;
    const busy = [
      // Como en la API: ocupan las agendadas, con el margen de después.
      ...appointments
        .filter((item) => item.status === "scheduled")
        .map((item) => ({
          from: toMinutes(item.time),
          to: endOf(item) + settings.rules.bufferMinutes,
        })),
      // Las que ya se marcaron liberan lo que les quede, pero no se tapan.
      ...appointments
        .filter((item) => item.status !== "scheduled")
        .map((item) => ({
          from: toMinutes(item.time),
          to: Math.min(endOf(item), toMinutes(item.time) + SHORTEST_VISIT),
        })),
      ...blocks,
    ].sort((a, b) => a.from - b.from);
    for (const { from, to } of [...busy, { from: closes, to: closes }]) {
      if (from - free >= SHORTEST_GAP) gaps.push({ from: free, minutes: from - free });
      free = Math.max(free, to);
    }
  }

  const taken =
    appointments.reduce((total, item) => total + item.durationMinutes, 0) +
    blocks.reduce((total, { from, to }) => total + to - from, 0);
  const load = closed ? 0 : Math.min(100, Math.round((taken / (closes - opens)) * 100));

  for (const item of appointments) {
    opens = Math.min(opens, toMinutes(item.time));
    closes = Math.max(closes, endOf(item));
  }
  return { date, closed, opens, closes, appointments, blocks, gaps, load };
}

// Cuánto se dibuja de una cita: entera, o hasta el hueco que dejó si se marcó antes de terminar.
export function drawnMinutes({ gaps }: DayPlan, appointment: AgendaAppointment): number {
  const from = toMinutes(appointment.time);
  const end = endOf(appointment);
  const gap = gaps.find((item) => item.from > from && item.from < end);
  return (gap?.from ?? end) - from;
}

const count = (total: number) => `${total} ${total === 1 ? "cita" : "citas"}`;

// Lo que suma el día: las citas a las que no faltaron.
export const dayTotal = ({ appointments }: DayPlan) =>
  appointments
    .filter(({ status }) => status !== "no_show")
    .reduce((total, { totalPriceCop }) => total + totalPriceCop, 0);

export const freeMinutes = ({ gaps }: DayPlan) =>
  gaps.reduce((total, { minutes }) => total + minutes, 0);

// "4 citas, $215.000" y "Quedan 3 h 10 min libres".
export function daySummary(plan: DayPlan, now: Date): [string, string] {
  const total = plan.appointments.length;
  const first = total ? `${count(total)}, ${formatPrice(dayTotal(plan))}` : "Sin citas";
  if (plan.closed) return [total ? first : plan.closed, "No atiendes ese día"];
  if (plan.date < bogotaDate(now)) return [first, "Ya pasó"];
  const free = freeMinutes(plan);
  return [first, free ? `Quedan ${formatDuration(free)} libres` : "Día lleno"];
}

// "9 am", "12 m", "1 pm": las marcas de la línea de tiempo.
export function hourMark(minutes: number): string {
  const hour = minutes / 60;
  if (hour === 12) return "12 m";
  return `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
}

// "2:00 a 4:30 p. m.", con "a. m." una sola vez si las dos horas son de la mañana.
export function timeSpan(from: string, durationMinutes: number): string {
  const start = formatTime(from);
  const end = formatTime(toTime(toMinutes(from) + durationMinutes));
  const [clock = "", ...half] = start.split(" ");
  return `${end.endsWith(half.join(" ")) ? clock : start} a ${end}`;
}

// "Semipermanente manos" → "Semi en manos": en las columnas de la semana no entra la palabra entera.
export const shortService = (name: string) =>
  name.replace(/^semipermanente (manos|pies)/i, "Semi en $1").replace(/^semipermanente\b/i, "Semi");
