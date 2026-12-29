import type { AgendaAppointment, AgendaException, ScheduleSettings } from "@caro/shared";
import { describe, expect, it } from "vitest";
import {
  daySummary,
  drawnMinutes,
  hourMark,
  planDay,
  shortService,
  timeSpan,
  toTime,
  visitProgress,
  visitState,
} from "../src/lib/day-plan";

const settings: ScheduleSettings = {
  // De lunes a viernes de 9 a 7; el sábado no abre.
  hours: [1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    opensAt: weekday === 6 ? null : "09:00",
    closesAt: weekday === 6 ? null : "19:00",
  })),
  rules: {
    bufferMinutes: 10,
    bookingMinDays: 2,
    bookingMaxMonths: 1,
    cancelMinHours: 2,
    rescheduleMinDays: 2,
  },
};

const WEDNESDAY = "2026-12-30";
const now = new Date(`${WEDNESDAY}T12:08:00-05:00`);

const visit = (time: string, durationMinutes: number, over: Partial<AgendaAppointment> = {}) =>
  ({
    id: time,
    date: WEDNESDAY,
    time,
    durationMinutes,
    totalPriceCop: 50000,
    status: "scheduled",
    ...over,
  }) as AgendaAppointment;

const exception = (over: Partial<AgendaException>): AgendaException => ({
  id: "e1",
  date: WEDNESDAY,
  kind: "break",
  from: "13:00",
  to: "14:00",
  allDay: false,
  reason: null,
  ...over,
});

const plan = (
  date: string,
  appointments: AgendaAppointment[] = [],
  exceptions: AgendaException[] = [],
) => planDay(date, { appointments, exceptions, settings }, now);

const gaps = (day: ReturnType<typeof plan>) =>
  day.gaps.map(({ from, minutes }) => [toTime(from), minutes]);

describe("huecos del día", () => {
  it("hoy empiezan desde ahora y dejan el margen después de cada cita", () => {
    const day = plan(WEDNESDAY, [
      visit("09:00", 60, { status: "completed" }),
      visit("14:00", 150),
      visit("17:30", 30),
    ]);
    expect(gaps(day)).toEqual([
      ["12:10", 110],
      ["16:40", 50],
      ["18:10", 50],
    ]);
  });

  it("un descanso también ocupa, y un rato de menos de media hora no es un hueco", () => {
    const day = plan(
      "2026-12-31",
      [visit("09:00", 200, { date: "2026-12-31" })],
      [exception({ date: "2026-12-31" })],
    );
    // Entre las 12:30 y el descanso de la 1:00 hay justo media hora.
    expect(gaps(day)).toEqual([
      ["12:30", 30],
      ["14:00", 300],
    ]);
  });

  it("un día sin citas es un solo hueco; uno que ya pasó, ninguno", () => {
    expect(gaps(plan("2026-12-31"))).toEqual([["09:00", 600]]);
    expect(gaps(plan("2026-12-29"))).toEqual([]);
  });

  it("una cita cancelada libera la hora", () => {
    const cancelled = visit("10:00", 60, { date: "2026-12-31", status: "cancelled" });
    expect(gaps(plan("2026-12-31", [cancelled]))).toEqual([["09:00", 600]]);
  });

  it("si no vino, el resto de su hora queda libre: la cita se acorta y el hueco sigue después", () => {
    const missed = visit("11:00", 90, { status: "no_show" });
    const day = plan(WEDNESDAY, [missed]);
    expect(gaps(day)).toEqual([["12:10", 410]]);
    expect(drawnMinutes(day, missed)).toBe(70);
  });

  it("recién empezada y marcada, conserva lugar para leerse", () => {
    const missed = visit("12:00", 90, { status: "no_show" });
    const day = plan(WEDNESDAY, [missed]);
    expect(gaps(day)).toEqual([["12:45", 375]]);
    expect(drawnMinutes(day, missed)).toBe(45);
  });

  it("una agendada se dibuja entera", () => {
    const next = visit("15:00", 90);
    expect(drawnMinutes(plan(WEDNESDAY, [next]), next)).toBe(90);
  });
});

describe("días que no se atienden", () => {
  it("dice por qué, y no ofrece huecos", () => {
    const blocked = exception({ kind: "block", from: "00:00", to: "24:00", allDay: true });
    expect(plan("2027-01-01").closed).toBe("Festivo");
    expect(plan("2027-01-03").closed).toBe("Domingo");
    expect(plan("2027-01-02").closed).toBe("Cerrado");
    expect(plan(WEDNESDAY, [], [blocked]).closed).toBe("Bloqueado");
    expect(gaps(plan("2027-01-01"))).toEqual([]);
  });
});

describe("horario del día", () => {
  it("abrir más temprano y cerrar más tarde lo estiran", () => {
    const day = plan(
      "2026-12-31",
      [],
      [
        exception({ date: "2026-12-31", kind: "extra_open", from: "08:00", to: "09:00" }),
        exception({ date: "2026-12-31", kind: "late_close", from: "19:00", to: "20:30" }),
      ],
    );
    expect([toTime(day.opens), toTime(day.closes)]).toEqual(["08:00", "20:30"]);
  });

  it("una cita que quedó afuera igual se ve", () => {
    const day = plan(WEDNESDAY, [visit("19:00", 60)]);
    expect(toTime(day.closes)).toBe("20:00");
  });

  it("qué tan lleno está sale de las citas y los bloqueos", () => {
    expect(plan(WEDNESDAY, [visit("09:00", 180)], [exception({})]).load).toBe(40);
    expect(plan(WEDNESDAY, [visit("09:00", 700)]).load).toBe(100);
  });
});

describe("resumen y horas", () => {
  it("cuenta las citas, lo que suman sin las que faltaron, y lo que queda libre", () => {
    const day = plan(WEDNESDAY, [visit("09:00", 60, { status: "no_show" }), visit("12:10", 370)]);
    expect(daySummary(day, now)).toEqual(["2 citas, $50.000", "Quedan 30 min libres"]);
    expect(daySummary(plan("2027-01-01"), now)).toEqual(["Festivo", "No atiendes ese día"]);
    expect(daySummary(plan("2026-12-31"), now)).toEqual(["Sin citas", "Quedan 10 h libres"]);
    expect(daySummary(plan("2026-12-29"), now)).toEqual(["Sin citas", "Ya pasó"]);
  });

  it("las franjas no repiten a. m. o p. m.", () => {
    expect(timeSpan("14:00", 150)).toBe("2:00 a 4:30 p. m.");
    expect(timeSpan("11:00", 90)).toBe("11:00 a. m. a 12:30 p. m.");
    expect([540, 720, 780].map(hourMark)).toEqual(["9 am", "12 m", "1 pm"]);
  });

  it("los servicios de nombre largo se acortan en las columnas de la semana", () => {
    expect(shortService("Semipermanente manos")).toBe("Semi en manos");
    expect(shortService("Semipermanente con base rubber")).toBe("Semi con base rubber");
    expect(shortService("Press on")).toBe("Press on");
  });
});

describe("cómo va una cita", () => {
  // Son las 12:08.
  it("por venir, en curso, sin marcar, completada, a la que faltó y cancelada", () => {
    const state = (time: string, minutes: number, over: Partial<AgendaAppointment> = {}) =>
      visitState(visit(time, minutes, over), now);
    expect(state("14:00", 60)).toBe("next");
    expect(state("12:00", 60)).toBe("now");
    expect(state("11:00", 60)).toBe("unmarked");
    expect(state("09:00", 60, { date: "2026-12-29" })).toBe("unmarked");
    expect(state("09:00", 60, { date: "2026-12-31" })).toBe("next");
    expect(state("12:00", 60, { status: "completed" })).toBe("done");
    expect(state("09:00", 60, { status: "no_show" })).toBe("missed");
    expect(state("14:00", 60, { status: "cancelled" })).toBe("cancelled");
  });

  it("una en curso avanza con el reloj, entre 0 y 1", () => {
    expect(visitProgress(visit("12:00", 80), now)).toBeCloseTo(0.1);
    expect(visitProgress(visit("09:00", 60), now)).toBe(1);
    expect(visitProgress(visit("14:00", 60), now)).toBe(0);
  });
});
