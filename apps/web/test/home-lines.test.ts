import type { AgendaAppointment, MyAppointment } from "@caro/shared";
import { describe, expect, it } from "vitest";
import { askCaro, caroWhatsappNumber } from "../src/lib/contact";
import { greeting, nextAppointmentLine, todayLine } from "../src/lib/home";

// 2026-12-30 en Bogotá (UTC−5).
const at = (time: string) => new Date(`2026-12-30T${time}:00-05:00`);

const appointment = (
  time: string,
  name: string,
  over: Partial<AgendaAppointment> = {},
): AgendaAppointment => ({
  id: time,
  date: "2026-12-30",
  time,
  services: ["Retiro"],
  serviceIds: ["s1"],
  durationMinutes: 30,
  totalPriceCop: 15000,
  status: "scheduled",
  client: { id: name, name, phone: "+573001234567" },
  canMark: false,
  canCancel: true,
  ...over,
});

describe("saludo según la hora", () => {
  it("cambia con la hora de Bogotá, no con la del equipo", () => {
    const at = (time: string) => greeting(new Date(`2026-12-30T${time}:00-05:00`), "Caro Restrepo");
    expect(at("04:00")).toBe("Hola, madrugadora");
    expect(at("05:59")).toBe("Hola, madrugadora");
    expect(at("06:00")).toBe("Buenos días, Caro");
    expect(at("12:00")).toBe("Buenas tardes, Caro");
    expect(at("18:30")).toBe("Buenas noches, Caro");
    expect(at("21:59")).toBe("Buenas noches, Caro");
    expect(at("22:00")).toBe("¿Trasnochando hoy, Caro?");
    expect(at("03:59")).toBe("¿Trasnochando hoy, Caro?");
  });
});

describe("resumen de hoy", () => {
  const day = [appointment("14:00", "Valentina Ríos"), appointment("09:00", "Daniela Cardona")];

  it("dice cuántas hay y cuál es la primera", () => {
    expect(todayLine(day, at("07:00"))).toBe(
      "Hoy tienes 2 citas. La primera es Daniela, a las 9:00 a. m.",
    );
  });

  it("con el día empezado, dice cuál sigue y, al final, que no queda ninguna", () => {
    expect(todayLine(day, at("10:00"))).toBe(
      "Hoy tienes 2 citas. Sigue Valentina, a las 2:00 p. m.",
    );
    expect(todayLine(day, at("15:00"))).toBe(
      "Hoy tienes 2 citas. Ya no queda ninguna por empezar.",
    );
  });

  it("con una sola, o sin citas, no habla de la primera", () => {
    expect(todayLine([appointment("13:00", "Sara")], at("07:00"))).toBe(
      "Hoy tienes 1 cita. Es Sara, a la 1:00 p. m.",
    );
    expect(todayLine([], at("07:00"))).toBe("Hoy no tienes citas.");
  });

  it("no cuenta las canceladas ni las de otro día", () => {
    const others = [
      appointment("09:00", "Ana", { status: "cancelled" }),
      appointment("10:00", "Eva", { date: "2026-12-31" }),
    ];
    expect(todayLine(others, at("07:00"))).toBe("Hoy no tienes citas.");
  });
});

describe("la próxima cita de una clienta", () => {
  it("dice cuánto falta, sin repetir lo que está en Mis citas", () => {
    const next = { date: "2027-01-02", time: "10:00" } as MyAppointment;
    const line = (instant: string) => nextAppointmentLine(next, new Date(`${instant}:00-05:00`));
    expect(line("2026-12-30T12:00")).toBe("Tu próxima cita es en 3 días");
    expect(line("2027-01-01T09:00")).toBe("Tu cita es mañana");
    expect(line("2027-01-02T07:50")).toBe("Tu cita es hoy, en 2 h 10 min");
    expect(line("2027-01-02T10:00")).toBe("Tu cita es ahora");
  });
});

describe("WhatsApp en las páginas públicas", () => {
  it("abre el chat con Caro, con el mensaje escrito", () => {
    expect(caroWhatsappNumber).toMatch(/^\+57 3\d{2} \d{3} \d{4}$/);
    expect(askCaro("Hola")).toMatch(/^https:\/\/wa\.me\/573\d{9}\?text=Hola$/);
  });
});
