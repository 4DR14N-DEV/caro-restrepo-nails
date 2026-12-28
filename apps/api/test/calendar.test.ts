import { describe, expect, it } from "vitest";
import { calendarFile, googleCalendarUrl, type CalendarEvent } from "../src/booking/calendar.js";

const event = (values: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: "11111111-1111-4111-8111-111111111111",
  services: ["Retiro", "Semipermanente manos"],
  totalPriceCop: 55000,
  startAt: new Date("2026-12-30T15:00:00Z"), // 10:00 a. m. en Bogotá
  endAt: new Date("2026-12-30T16:30:00Z"),
  createdAt: new Date("2026-12-20T12:00:00Z"),
  updatedAt: new Date("2026-12-20T12:00:00Z"),
  address: "Calle 1 #2-3, Barrio, Ciudad",
  ...values,
});
const now = new Date("2026-12-28T12:00:00Z");

// Las líneas del archivo, ya unidas las que venían partidas.
const lines = (values: Partial<CalendarEvent> = {}) =>
  calendarFile(event(values), now).replace(/\r\n /g, "").split("\r\n");

describe("enlace a Google Calendar", () => {
  it("abre el evento ya completo: título, horas, detalle y lugar", () => {
    const url = new URL(googleCalendarUrl(event()));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: "TEMPLATE",
      text: "Cita en Caro Restrepo Nails",
      dates: "20261230T150000Z/20261230T163000Z",
      ctz: "America/Bogota",
      details:
        "Retiro y Semipermanente manos · 1 h 30 min · $55.000\nPara moverla o cancelarla, entra a «Mis citas».",
      location: "Calle 1 #2-3, Barrio, Ciudad",
    });
  });

  it("sin dirección configurada, va sin lugar", () => {
    expect(new URL(googleCalendarUrl(event({ address: null }))).searchParams.has("location")).toBe(
      false,
    );
  });
});

describe("archivo .ics", () => {
  it("tiene la cita, el lugar y dos recordatorios", () => {
    const file = lines();
    expect(file.slice(0, 2)).toEqual(["BEGIN:VCALENDAR", "VERSION:2.0"]);
    for (const line of [
      "UID:11111111-1111-4111-8111-111111111111@caro-restrepo-nails",
      "DTSTAMP:20261228T120000Z",
      "DTSTART:20261230T150000Z",
      "DTEND:20261230T163000Z",
      "SUMMARY:Cita en Caro Restrepo Nails",
      "LOCATION:Calle 1 #2-3\\, Barrio\\, Ciudad",
      "TRIGGER:-P1D",
      "TRIGGER:-PT2H",
    ]) {
      expect(file, line).toContain(line);
    }
    expect(file.at(-2)).toBe("END:VCALENDAR");
    expect(lines({ address: null }).some((line) => line.startsWith("LOCATION"))).toBe(false);
  });

  // Los calendarios reemplazan el evento con el mismo UID solo si la secuencia es mayor.
  it("si la cita cambió, su versión es más nueva que la anterior", () => {
    const sequence = (updatedAt: string) =>
      Number(
        lines({ updatedAt: new Date(updatedAt) })
          .find((line) => line.startsWith("SEQUENCE:"))
          ?.slice("SEQUENCE:".length),
      );
    expect(sequence("2026-12-20T12:00:00Z")).toBe(0);
    expect(sequence("2026-12-22T09:00:00Z")).toBeGreaterThan(sequence("2026-12-21T09:00:00Z"));
  });

  it("escapa lo que rompería el archivo y no pasa de 75 bytes por línea", () => {
    const services = ["Uñas; diseño, francés \\ ñandú con brillo y piedras de colores muy largas"];
    const raw = calendarFile(event({ services }), now);
    expect(raw.replace(/\r\n /g, "")).toContain(
      "DESCRIPTION:Uñas\\; diseño\\, francés \\\\ ñandú con brillo",
    );
    for (const line of raw.split("\r\n")) {
      expect(Buffer.byteLength(line), line).toBeLessThanOrEqual(75);
    }
    // Ninguna letra queda partida al medio.
    expect(raw).not.toContain("\uFFFD");
  });
});
