import { formatDuration, formatPrice, joinNames } from "@caro/shared";
import { MINUTE } from "./dates.js";

// Una cita como evento de calendario: enlace a Google Calendar y archivo .ics (iPhone, Outlook y
// los demás).

export interface CalendarDetails {
  services: string[];
  totalPriceCop: number;
  startAt: Date;
  endAt: Date;
  // Dirección del spa. Es un dato privado: solo llega a la clienta de esa cita.
  address: string | null;
}

// Lo que además necesita el archivo para reconocer la misma cita si después se mueve.
export interface CalendarEvent extends CalendarDetails {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

const TITLE = "Cita en Caro Restrepo Nails";

// "20261230T150000Z": en UTC, así cada calendario lo muestra en la hora de quien lo mira.
const stamp = (instant: Date) => instant.toISOString().replace(/[-:]|\.\d{3}/g, "");

function details({ services, startAt, endAt, totalPriceCop }: CalendarDetails): string {
  const minutes = (endAt.getTime() - startAt.getTime()) / MINUTE;
  const summary = [joinNames(services), formatDuration(minutes), formatPrice(totalPriceCop)];
  return `${summary.join(" · ")}\nPara moverla o cancelarla, entra a «Mis citas».`;
}

// Abre Google Calendar con el evento completo, listo para guardar.
export function googleCalendarUrl(event: CalendarDetails): string {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: TITLE,
    dates: `${stamp(event.startAt)}/${stamp(event.endAt)}`,
    ctz: "America/Bogota",
    details: details(event),
    ...(event.address ? { location: event.address } : {}),
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

const escapeText = (text: string) =>
  text.replace(/[\\;,]/g, (character) => `\\${character}`).replace(/\n/g, "\\n");

// Una línea del archivo tiene hasta 75 bytes; lo que sigue va en otra que empieza con un espacio.
// Se corta entre letras: una "ñ" ocupa dos bytes.
function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  for (const character of line) {
    if (Buffer.byteLength(part + character) > 75) {
      parts.push(part);
      part = " ";
    }
    part += character;
  }
  return [...parts, part].join("\r\n");
}

const reminder = (before: string) => [
  "BEGIN:VALARM",
  "ACTION:DISPLAY",
  `DESCRIPTION:${TITLE}`,
  `TRIGGER:-${before}`,
  "END:VALARM",
];

// El archivo .ics (RFC 5545). El UID es siempre el de la cita: si la clienta la mueve y vuelve a
// agregarla, los calendarios que lo permiten reemplazan el evento en vez de duplicarlo.
export function calendarFile(event: CalendarEvent, now: Date): string {
  const sequence = Math.floor((event.updatedAt.getTime() - event.createdAt.getTime()) / 1000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Caro Restrepo Nails//Citas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@caro-restrepo-nails`,
    `DTSTAMP:${stamp(now)}`,
    `SEQUENCE:${Math.max(0, sequence)}`,
    `DTSTART:${stamp(event.startAt)}`,
    `DTEND:${stamp(event.endAt)}`,
    `SUMMARY:${escapeText(TITLE)}`,
    `DESCRIPTION:${escapeText(details(event))}`,
    ...(event.address ? [`LOCATION:${escapeText(event.address)}`] : []),
    "STATUS:CONFIRMED",
    ...reminder("P1D"),
    ...reminder("PT2H"),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
