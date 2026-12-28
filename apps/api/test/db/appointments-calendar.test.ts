import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { seed } from "../../src/db/seed-data.js";
import { appointmentHelpers, cancelledValues } from "./appointment-helpers.js";
import { createTestDatabase } from "./helpers.js";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createApp>;

// Hoy, para los tests: viernes 20 de noviembre de 2026, 10:00 en Bogotá.
const now = () => new Date("2026-11-20T15:00:00Z");
const ADDRESS = "Calle 1 #2-3, Barrio, Ciudad";

beforeAll(async () => {
  database = await createTestDatabase();
  app = createApp({ db: database.db, now, address: ADDRESS });
});

beforeEach(async () => {
  await database.pool.query(
    "TRUNCATE users, sessions, services, appointments, appointment_services, business_hours, settings CASCADE",
  );
  await seed(database.db);
});

afterAll(async () => {
  await database.pool.end();
});

const { signedIn, appointment, service } = appointmentHelpers(() => database);
const file = (id: string, cookie = "") =>
  request(app).get(`/api/appointments/${id}/calendar.ics`).set("Cookie", cookie);

describe("agregar la cita al calendario", () => {
  it("el archivo de una cita propia que todavía no pasó", async () => {
    const ana = await signedIn("+573001234567");
    const id = await appointment(ana.userId, "2026-11-24T15:00:00Z", ["Retiro"]);

    const response = await file(id, ana.cookie);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("text/calendar; charset=utf-8");
    expect(response.headers["content-disposition"]).toBe(
      'inline; filename="cita-caro-restrepo.ics"',
    );
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.text).toContain("DTSTART:20261124T150000Z");
    expect(response.text).toContain("LOCATION:Calle 1 #2-3\\, Barrio\\, Ciudad");
  });

  it("sin sesión 401; ajena, cancelada, pasada o inexistente 404, sin la dirección", async () => {
    const ana = await signedIn("+573001234567");
    const luisa = await signedIn("+573009876543", "Luisa");
    const future = "2026-11-24T15:00:00Z";
    const own = await appointment(ana.userId, future, ["Retiro"]);
    const past = await appointment(ana.userId, "2026-11-19T15:00:00Z", ["Retiro"]);
    const gone = await appointment(ana.userId, "2026-11-25T15:00:00Z", ["Retiro"], cancelledValues);

    const anonymous = await file(own);
    expect(anonymous.status).toBe(401);
    expect(anonymous.text).not.toContain("Calle");
    for (const [id, cookie] of [
      [own, luisa.cookie],
      [past, ana.cookie],
      [gone, ana.cookie],
      ["00000000-0000-4000-8000-000000000000", ana.cookie],
      ["no-es-un-id", ana.cookie],
    ] as const) {
      const response = await file(id, cookie);
      expect(response.status, id).toBe(404);
      expect(response.text).not.toContain("Calle");
    }
  });

  it("el enlace a Google va en la reserva, en las próximas y al reprogramar; no en el historial", async () => {
    const ana = await signedIn("+573001234567");
    const retiro = await service("Retiro");
    const start = (url: string) => new URL(url).searchParams.get("dates")?.split("/")[0];

    const booked = await request(app)
      .post("/api/appointments")
      .set("Cookie", ana.cookie)
      .send({ serviceIds: [retiro.id], date: "2026-11-24", time: "10:00" });
    expect(start(booked.body.appointment.googleCalendarUrl)).toBe("20261124T150000Z");

    const id = booked.body.appointment.id;
    const moved = await request(app)
      .patch(`/api/appointments/${id}`)
      .set("Cookie", ana.cookie)
      .send({ date: "2026-11-25", time: "11:00" });
    expect(start(moved.body.appointment.googleCalendarUrl)).toBe("20261125T160000Z");

    await appointment(ana.userId, "2026-11-19T15:00:00Z", ["Retiro"]);
    const mine = await request(app).get("/api/appointments").set("Cookie", ana.cookie);
    expect(new URL(mine.body.upcoming[0].googleCalendarUrl).searchParams.get("location")).toBe(
      ADDRESS,
    );
    expect(mine.body.history[0].googleCalendarUrl).toBeNull();

    const cancelled = await request(app)
      .post(`/api/appointments/${id}/cancel`)
      .set("Cookie", ana.cookie);
    expect(cancelled.body.appointment.googleCalendarUrl).toBeNull();
  });
});
