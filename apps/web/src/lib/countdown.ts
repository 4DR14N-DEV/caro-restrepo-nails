import { bogotaDate } from "@caro/shared";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const midnight = (date: string) => Date.parse(`${date}T00:00:00Z`);

// Cuánto falta para una cita, en una o dos líneas: "3 días"; desde que falta un día, "1 día" y
// "2 h 20 min"; el último día, "18 h" y "20 min". Bogotá es siempre UTC−5.
export function countdown(date: string, time: string, now: Date): string[] {
  // Se redondea hacia arriba: a las 9:59:30 de una cita a las 10:00 falta 1 minuto, no 0.
  const left = Math.ceil((Date.parse(`${date}T${time}:00-05:00`) - now.getTime()) / MINUTE);
  if (left <= 0) return ["Ahora"];
  // Con dos días o más se cuentan noches, como en una conversación: del miércoles al sábado, 3.
  if (left * MINUTE >= 2 * DAY) {
    return [`${Math.round((midnight(date) - midnight(bogotaDate(now))) / DAY)} días`];
  }
  const hours = Math.floor(left / 60) % 24;
  const minutes = left % 60;
  if (left * MINUTE >= DAY) {
    const rest = [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(" ");
    return ["1 día", ...(rest ? [rest] : [])];
  }
  if (hours === 0) return [plural(minutes, "minuto", "minutos")];
  return [`${hours} h`, ...(minutes ? [`${minutes} min`] : [])];
}
