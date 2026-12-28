import { asc, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { hashPassword } from "../../src/auth/password.js";
import { notices, pushSubscriptions, users } from "../../src/db/schema.js";
import { seed } from "../../src/db/seed-data.js";
import { appointmentHelpers } from "./appointment-helpers.js";
import { fakePush } from "./fake-push.js";
import { createTestDatabase } from "./helpers.js";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

// Hoy, para los tests: viernes 20 de noviembre de 2026, 10:00 en Bogotá.
const now = () => new Date("2026-11-20T15:00:00Z");

beforeAll(async () => {
  database = await createTestDatabase();
});

beforeEach(async () => {
  await database.pool.query(
    "TRUNCATE users, sessions, services, appointments, appointment_services, business_hours, schedule_exceptions, settings, rate_limits, push_subscriptions CASCADE",
  );
  await seed(database.db);
});

afterAll(async () => {
  await database.pool.end();
});

const { signedIn, service, appointment } = appointmentHelpers(() => database);

const CARO = "https://fcm.googleapis.com/fcm/send/caro";
const ANA = "https://fcm.googleapis.com/fcm/send/ana";
const TUESDAY_10 = "2026-11-24T15:00:00Z";

const activate = (userId: string, endpoint: string) =>
  database.db.insert(pushSubscriptions).values({ userId, endpoint, p256dh: "p", auth: "a" });

// Caro y Ana, cada una con su celular activado.
async function scene(push = fakePush()) {
  const app = createApp({ db: database.db, now, push: push.push });
  const caro = await signedIn("+573007445676", "Caro Restrepo", "admin");
  const ana = await signedIn("+573001234567");
  await activate(caro.userId, CARO);
  await activate(ana.userId, ANA);
  const retiro = await service("Retiro");
  const booking = (changes = {}) => ({
    clientId: ana.userId,
    serviceIds: [retiro.id],
    date: "2026-11-24",
    time: "10:00",
    ...changes,
  });
  const edit = (id: string, changes = {}) =>
    request(app)
      .patch(`/api/admin/appointments/${id}`)
      .set("Cookie", caro.cookie)
      .send(booking(changes));
  const mark = (id: string, status: string) =>
    request(app)
      .patch(`/api/admin/appointments/${id}/status`)
      .set("Cookie", caro.cookie)
      .send({ status });
  return { app, caro, ana, booking, edit, mark, sent: push.sent };
}

const saved = (userId: string) =>
  database.db
    .select({
      kind: notices.kind,
      appointmentId: notices.appointmentId,
      startAt: notices.startAt,
      readAt: notices.readAt,
    })
    .from(notices)
    .where(eq(notices.userId, userId))
    .orderBy(asc(notices.createdAt));

const devices = async () =>
  (await database.db.select().from(pushSubscriptions)).map((row) => row.endpoint).sort();

describe("avisos a la clienta por lo que hace Caro con sus citas", () => {
  it("al agendarle: le llega a ella, no a Caro, y queda en sus novedades", async () => {
    const { app, caro, ana, booking, sent } = await scene();

    const response = await request(app)
      .post("/api/admin/appointments")
      .set("Cookie", caro.cookie)
      .send(booking());

    expect(response.status).toBe(201);
    expect(sent).toEqual([
      {
        endpoint: ANA,
        payload: {
          title: "Caro te agendó una cita",
          body: "Es el martes 24 de noviembre a las 10:00 a. m.",
          url: "/mis-citas",
        },
      },
    ]);
    expect(await saved(ana.userId)).toEqual([
      {
        kind: "booked",
        appointmentId: response.body.appointment.id,
        startAt: new Date(TUESDAY_10),
        readAt: null,
      },
    ]);
  });

  it("al moverla, con la hora nueva; al cambiarle los servicios; y nada si no cambió nada", async () => {
    const { ana, edit, sent } = await scene();
    const id = await appointment(ana.userId, TUESDAY_10, ["Retiro"]);
    const manos = await service("Semipermanente manos");

    expect((await edit(id)).status).toBe(200);
    expect(sent).toEqual([]);

    expect((await edit(id, { time: "11:00" })).status).toBe(200);
    expect((await edit(id, { time: "11:00", serviceIds: [manos.id] })).status).toBe(200);

    expect(sent.map(({ payload }) => [payload.title, payload.body])).toEqual([
      ["Caro movió tu cita", "Ahora es el martes 24 de noviembre a las 11:00 a. m."],
      [
        "Caro cambió los servicios de tu cita",
        "Es el martes 24 de noviembre a las 11:00 a. m. Mira el detalle en «Mis citas».",
      ],
    ]);
    expect((await saved(ana.userId)).map((row) => row.kind)).toEqual(["moved", "changed"]);
  });

  it("al pasarla a otra clienta: a una le llega cancelada y a la otra, agendada", async () => {
    const { ana, edit, sent } = await scene();
    const luisa = await signedIn("+573009876543", "Luisa");
    await activate(luisa.userId, "https://fcm.googleapis.com/fcm/send/luisa");
    const id = await appointment(ana.userId, TUESDAY_10, ["Retiro"]);

    expect((await edit(id, { clientId: luisa.userId, time: "11:00" })).status).toBe(200);

    expect(
      sent.map(({ endpoint, payload }) => [endpoint.split("/").at(-1), payload.body]).sort(),
    ).toEqual([
      [
        "ana",
        "Era el martes 24 de noviembre a las 10:00 a. m. Escríbele para buscar otro horario.",
      ],
      ["luisa", "Es el martes 24 de noviembre a las 11:00 a. m."],
    ]);
    expect((await saved(ana.userId)).map((row) => row.kind)).toEqual(["cancelled"]);
    expect((await saved(luisa.userId)).map((row) => row.kind)).toEqual(["booked"]);
  });

  it("al pasar a otra clienta una cita que ya pasó, a la primera no le llega nada", async () => {
    const { ana, edit } = await scene();
    const luisa = await signedIn("+573009876543", "Luisa");
    const id = await appointment(ana.userId, "2026-11-19T15:00:00Z", ["Retiro"]);

    expect((await edit(id, { clientId: luisa.userId })).status).toBe(200);

    expect(await saved(ana.userId)).toEqual([]);
    expect((await saved(luisa.userId)).map((row) => row.kind)).toEqual(["booked"]);
  });

  it("al cancelarla; pero una que ya pasó, o marcarla como completada, no avisa", async () => {
    const { ana, mark, sent } = await scene();
    const next = await appointment(ana.userId, TUESDAY_10, ["Retiro"]);
    const past = await appointment(ana.userId, "2026-11-19T15:00:00Z", ["Retiro"]);
    const done = await appointment(ana.userId, "2026-11-18T15:00:00Z", ["Retiro"]);

    expect((await mark(past, "cancelled")).status).toBe(200);
    expect((await mark(done, "completed")).status).toBe(200);
    expect(sent).toEqual([]);
    expect((await mark(next, "cancelled")).status).toBe(200);

    expect(sent.map(({ payload }) => payload.title)).toEqual(["Caro canceló tu cita"]);
    expect((await saved(ana.userId)).map((row) => row.appointmentId)).toEqual([next]);
  });

  it("si el cambio no se guarda, no hay novedad", async () => {
    const { ana, edit, mark, sent } = await scene();
    const id = await appointment(ana.userId, TUESDAY_10, ["Retiro"]);
    await appointment(ana.userId, "2026-11-24T17:00:00Z", ["Retiro"]);

    expect((await edit(id, { time: "12:00" })).status).toBe(409);
    expect((await mark(id, "completed")).status).toBe(409);

    expect(sent).toEqual([]);
    expect(await saved(ana.userId)).toEqual([]);
  });

  it("cancelar mientras la clienta borra su cuenta no traba a ninguna de las dos", async () => {
    const { ana, mark } = await scene();
    const id = await appointment(ana.userId, TUESDAY_10, ["Retiro"]);
    const other = await database.pool.connect();
    try {
      // Los mismos pasos que el borrado: primero la cuenta y después sus citas.
      await other.query("BEGIN");
      await other.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [ana.userId]);
      const cancelling = mark(id, "cancelled").then((response) => response);
      await vi.waitFor(async () => {
        const waiting = await database.pool.query(
          "SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()",
        );
        expect(waiting.rowCount).toBeGreaterThan(0);
      });
      await other.query(
        "UPDATE appointments SET status = 'cancelled', cancelled_by = 'client', cancelled_at = now() WHERE client_id = $1",
        [ana.userId],
      );
      await other.query("COMMIT");

      expect((await cancelling).status).toBe(409);
      expect(await saved(ana.userId)).toEqual([]);
    } finally {
      other.release();
    }
  });

  it("si el push falla, el cambio y la novedad quedan guardados", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { app, caro, ana, booking } = await scene(
      fakePush(async () => {
        throw new Error("servicio de push caído");
      }),
    );

    const response = await request(app)
      .post("/api/admin/appointments")
      .set("Cookie", caro.cookie)
      .send(booking());

    expect(response.status).toBe(201);
    expect(await saved(ana.userId)).toHaveLength(1);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("avisos a la clienta sobre su cuenta", () => {
  it("si Caro le restablece la contraseña: avisa y saca sus dispositivos, como sus sesiones", async () => {
    const { app, caro, ana, sent } = await scene();

    const response = await request(app)
      .post(`/api/admin/clients/${ana.userId}/password`)
      .set("Cookie", caro.cookie);

    expect(response.status).toBe(200);
    expect(sent).toEqual([
      {
        endpoint: ANA,
        payload: {
          title: "Caro te dio una contraseña nueva",
          body: "Si no se la pediste, escríbele.",
          url: "/mis-citas",
        },
      },
    ]);
    expect(await saved(ana.userId)).toMatchObject([{ kind: "password_reset", readAt: null }]);
    expect(await devices()).toEqual([CARO]);
  });

  it("si cambia la contraseña: avisa y saca sus dispositivos; en la app ya queda como vista", async () => {
    const { app, ana, sent } = await scene();
    await database.db
      .update(users)
      .set({ passwordHash: await hashPassword("clave-actual-123") })
      .where(eq(users.id, ana.userId));

    const response = await request(app)
      .post("/api/auth/password")
      .set("Cookie", ana.cookie)
      .send({ currentPassword: "clave-actual-123", newPassword: "clave-nueva-123" });

    expect(response.status).toBe(204);
    expect(sent.map(({ endpoint, payload }) => [endpoint, payload.title, payload.body])).toEqual([
      [ANA, "Tu contraseña cambió", "Si no fuiste tú, escríbele a Caro."],
    ]);
    // Las demás sesiones se cerraron: quien ve la app es quien la cambió.
    expect(await saved(ana.userId)).toMatchObject([{ kind: "password_changed", readAt: now() }]);
    expect(await devices()).toEqual([CARO]);
  });

  it("si Caro cambia la suya, sus dispositivos siguen y no hay novedades", async () => {
    const { app, caro, sent } = await scene();
    await database.db
      .update(users)
      .set({ passwordHash: await hashPassword("clave-actual-123") })
      .where(eq(users.id, caro.userId));

    const response = await request(app)
      .post("/api/auth/password")
      .set("Cookie", caro.cookie)
      .send({ currentPassword: "clave-actual-123", newPassword: "clave-nueva-123" });

    expect(response.status).toBe(204);
    expect(sent).toEqual([]);
    expect(await saved(caro.userId)).toEqual([]);
    expect(await devices()).toEqual([ANA, CARO].sort());
  });

  it("al borrar la cuenta se borran sus novedades y sus dispositivos", async () => {
    const { app, ana, mark } = await scene();
    const id = await appointment(ana.userId, TUESDAY_10, ["Retiro"]);
    await mark(id, "cancelled");
    expect(await saved(ana.userId)).toHaveLength(1);
    await database.db
      .update(users)
      .set({ passwordHash: await hashPassword("clave-actual-123") })
      .where(eq(users.id, ana.userId));

    const response = await request(app)
      .post("/api/auth/account/delete")
      .set("Cookie", ana.cookie)
      .send({ currentPassword: "clave-actual-123" });

    expect(response.status).toBe(204);
    expect(await saved(ana.userId)).toEqual([]);
    expect(await devices()).toEqual([CARO]);
  });
});
