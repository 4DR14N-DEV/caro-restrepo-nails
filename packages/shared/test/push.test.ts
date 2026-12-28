import { describe, expect, it } from "vitest";
import { appointmentNoticePayload, clientNoticePayload, clientNoticeText } from "../src/push.js";

describe("appointmentNoticePayload", () => {
  it("nueva cita: nombre, servicios, día y hora; abre la agenda en ese día", () => {
    expect(
      appointmentNoticePayload({
        kind: "booked",
        clientName: "Ana María",
        services: ["Semipermanente", "Press on"],
        date: "2026-11-30",
        time: "10:00",
      }),
    ).toEqual({
      title: "Nueva cita",
      body: "Ana María, Semipermanente y Press on, lunes 30 de noviembre a las 10:00 a. m.",
      url: "/admin/agenda?dia=2026-11-30",
    });
  });

  it("cita cancelada", () => {
    expect(
      appointmentNoticePayload({
        kind: "cancelled",
        clientName: "Ana María",
        services: ["Acrílico"],
        date: "2026-12-01",
        time: "13:30",
      }),
    ).toEqual({
      title: "Cita cancelada",
      body: "Ana María, Acrílico, martes 1 de diciembre a la 1:30 p. m.",
      url: "/admin/agenda?dia=2026-12-01",
    });
  });

  it("cita reprogramada: del día anterior al nuevo; abre el día nuevo", () => {
    expect(
      appointmentNoticePayload({
        kind: "rescheduled",
        clientName: "Ana María",
        services: ["Semipermanente"],
        from: { date: "2026-11-30", time: "10:00" },
        date: "2026-12-02",
        time: "15:00",
      }),
    ).toEqual({
      title: "Cita reprogramada",
      body: "Ana María, Semipermanente, del lunes 30 de noviembre a las 10:00 a. m. al miércoles 2 de diciembre a las 3:00 p. m.",
      url: "/admin/agenda?dia=2026-12-02",
    });
  });
});

describe("novedades de una clienta", () => {
  const when = { date: "2026-11-24", time: "13:30" };

  it("las de una cita dicen el día y la hora completos", () => {
    const day = "martes 24 de noviembre a la 1:30 p. m.";
    expect(
      (["booked", "moved", "changed", "cancelled", "reminder"] as const).map((kind) =>
        clientNoticeText({ kind, ...when }),
      ),
    ).toEqual([
      { title: "Caro te agendó una cita", body: `Es el ${day}` },
      { title: "Caro movió tu cita", body: `Ahora es el ${day}` },
      {
        title: "Caro cambió los servicios de tu cita",
        body: `Es el ${day} Mira el detalle en «Mis citas».`,
      },
      {
        title: "Caro canceló tu cita",
        body: `Era el ${day} Escríbele para buscar otro horario.`,
      },
      { title: "Recordatorio de tu cita con Caro", body: `Es el ${day}` },
    ]);
  });

  it("las de la cuenta avisan por si no fue ella; todas abren «Mis citas»", () => {
    expect(clientNoticePayload({ kind: "password_reset" })).toEqual({
      title: "Caro te dio una contraseña nueva",
      body: "Si no se la pediste, escríbele.",
      url: "/mis-citas",
    });
    expect(clientNoticePayload({ kind: "password_changed" })).toEqual({
      title: "Tu contraseña cambió",
      body: "Si no fuiste tú, escríbele a Caro.",
      url: "/mis-citas",
    });
  });
});
