import {
  addDays,
  atTime,
  bogotaDate,
  type AgendaAppointment,
  type MyAppointment,
} from "@caro/shared";
import { countdown } from "./countdown";

// Lo que dice la portada según quién entra.

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

// La hora de Bogotá, "HH:MM", para comparar con la de las citas.
export const bogotaTime = (now: Date) =>
  new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(11, 16);

// El saludo de la portada, para Caro y para las clientas, según la hora de Bogotá.
export function greeting(now: Date, name: string): string {
  const time = bogotaTime(now);
  const who = firstName(name);
  if (time >= "22:00" || time < "04:00") return `¿Trasnochando hoy, ${who}?`;
  if (time < "06:00") return "Hola, madrugadora";
  if (time < "12:00") return `Buenos días, ${who}`;
  return time < "18:30" ? `Buenas tardes, ${who}` : `Buenas noches, ${who}`;
}

// Cuánto falta para la próxima cita, en una frase corta que lleva a "Mis citas": "Tu próxima cita es
// en 3 días", "Tu cita es hoy, en 2 h 10 min".
export function nextAppointmentLine({ date, time }: MyAppointment, now: Date): string {
  const left = countdown(date, time, now).join(" ");
  if (left === "Ahora") return "Tu cita es ahora";
  if (date === bogotaDate(now)) return `Tu cita es hoy, en ${left}`;
  if (date === addDays(bogotaDate(now), 1)) return "Tu cita es mañana";
  return `Tu próxima cita es en ${left}`;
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
