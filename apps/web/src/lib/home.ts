import {
  atTime,
  bogotaDate,
  formatWhen,
  type AgendaAppointment,
  type MyAppointment,
} from "@caro/shared";

// Lo que dice la portada según quién entra.

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

// La hora de Bogotá, "HH:MM", para comparar con la de las citas.
export const bogotaTime = (now: Date) =>
  new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(11, 16);

export function greeting(now: Date): string {
  const time = bogotaTime(now);
  if (time < "12:00") return "Buenos días";
  return time < "18:30" ? "Buenas tardes" : "Buenas noches";
}

// La hora termina en "a. m." o "p. m.": ese punto cierra la oración.
export function nextAppointmentLine(next: MyAppointment | undefined): string {
  return next
    ? `Tu próxima cita es el ${formatWhen(next.date, next.time)}`
    : "Elige qué te quieres hacer y mira los días que hay.";
}

// El día de Caro: cuántas citas tiene y cuál sigue. Las canceladas no cuentan.
export function todayLine(appointments: readonly AgendaAppointment[], now: Date): string {
  const today = appointments
    .filter(({ date, status }) => date === bogotaDate(now) && status !== "cancelled")
    .sort((a, b) => a.time.localeCompare(b.time));
  if (today.length === 0) return "Hoy no tienes citas.";
  const count = today.length === 1 ? "Hoy tienes 1 cita." : `Hoy tienes ${today.length} citas.`;
  const next = today.findIndex(({ time }) => time > bogotaTime(now));
  const upcoming = today[next];
  if (!upcoming) return `${count} Ya no queda ninguna por empezar.`;
  const who = `${firstName(upcoming.client.name)}, ${atTime(upcoming.time)}`;
  if (today.length === 1) return `${count} Es ${who}`;
  return `${count} ${next === 0 ? "La primera es" : "Sigue"} ${who}`;
}
