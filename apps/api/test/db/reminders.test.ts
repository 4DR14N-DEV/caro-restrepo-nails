import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { appointments, notices, pushSubscriptions } from "../../src/db/schema.js";
import { seed } from "../../src/db/seed-data.js";
import { runReminders, sendReminders } from "../../src/notices/reminders.js";
import { clientNotifier } from "../../src/push/notify.js";
import { appointmentHelpers, cancelledValues } from "./appointment-helpers.js";
import { fakePush } from "./fake-push.js";
import { createTestDatabase, testDatabaseUrl } from "./helpers.js";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

// Lunes 23 de noviembre de 2026, 10:00 en Bogotá: mañana es martes 24.
const now = new Date("2026-11-23T15:00:00Z");

beforeAll(async () => {
  database = await createTestDatabase();
});

beforeEach(async () => {
  await database.pool.query("TRUNCATE users, sessions, services, appointments CASCADE");
  await seed(database.db);
});

afterAll(async () => {
  await database.pool.end();
});

const { signedIn, appointment } = appointmentHelpers(() => database);

function run(at = now) {
  const { push, sent } = fakePush();
  return sendReminders(database.db, at, clientNotifier(database.db, push)).then((count) => ({
    count,
    sent,
  }));
}
const reminders = async () =>
  (await database.db.select().from(notices).where(eq(notices.kind, "reminder"))).map(
    (row) => row.appointmentId,
  );

describe("recordatorio del día anterior", () => {
  it("a cada clienta con cita mañana, aunque no tenga los avisos activos", async () => {
    const ana = await signedIn("+573001234567");
    const luisa = await signedIn("+573009876543", "Luisa");
    await database.db.insert(pushSubscriptions).values({
      userId: ana.userId,
      endpoint: "https://fcm.googleapis.com/a",
      p256dh: "p",
      auth: "a",
    });
    // La primera y la última hora del martes en Bogotá.
    const first = await appointment(ana.userId, "2026-11-24T14:00:00Z", ["Retiro"]);
    const last = await appointment(luisa.userId, "2026-11-25T01:00:00Z", ["Retiro"]);
    // Estas no: hoy, pasado mañana y una cancelada de mañana.
    await appointment(ana.userId, "2026-11-23T20:00:00Z", ["Retiro"]);
    await appointment(ana.userId, "2026-11-25T14:00:00Z", ["Retiro"]);
    await appointment(ana.userId, "2026-11-24T18:00:00Z", ["Retiro"], cancelledValues);

    const { count, sent } = await run();

    expect(count).toBe(2);
    expect((await reminders()).sort()).toEqual([first, last].sort());
    expect(sent).toEqual([
      {
        endpoint: "https://fcm.googleapis.com/a",
        payload: {
          title: "Recordatorio de tu cita con Caro",
          body: "Es el martes 24 de noviembre a las 9:00 a. m.",
          url: "/mis-citas",
        },
      },
    ]);
  });

  it("si corre dos veces no repite; si la cita se movió a otro día, recuerda el nuevo", async () => {
    const ana = await signedIn("+573001234567");
    const id = await appointment(ana.userId, "2026-11-24T14:00:00Z", ["Retiro"]);

    expect((await run()).count).toBe(1);
    const again = await run();
    expect(again).toEqual({ count: 0, sent: [] });

    await database.db
      .update(appointments)
      .set({
        startAt: new Date("2026-11-26T14:00:00Z"),
        endAt: new Date("2026-11-26T14:30:00Z"),
        occupiedUntil: new Date("2026-11-26T14:40:00Z"),
      })
      .where(eq(appointments.id, id));
    expect((await run(new Date("2026-11-25T15:00:00Z"))).count).toBe(1);
  });

  it("de paso borra las novedades de más de 90 días", async () => {
    const ana = await signedIn("+573001234567");
    const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    await database.db.insert(notices).values([
      { userId: ana.userId, kind: "password_reset", createdAt: daysAgo(91) },
      { userId: ana.userId, kind: "password_changed", createdAt: daysAgo(89) },
    ]);

    await run();

    expect((await database.db.select().from(notices)).map((row) => row.kind)).toEqual([
      "password_changed",
    ]);
  });
});

describe("la tarea diaria", () => {
  it("con su propia conexión guarda, avisa y lo deja en el log", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const ana = await signedIn("+573001234567");
    await database.db
      .insert(pushSubscriptions)
      .values({
        userId: ana.userId,
        endpoint: "https://fcm.googleapis.com/a",
        p256dh: "p",
        auth: "a",
      });
    await appointment(ana.userId, "2026-11-24T14:00:00Z", ["Retiro"]);
    const { push, sent } = fakePush();

    await runReminders(testDatabaseUrl(), push, now);

    expect(sent).toHaveLength(1);
    expect(info).toHaveBeenCalledWith("Recordatorios: 1 para mañana.");
    info.mockRestore();
  });

  it("sin DATABASE_URL falla: Netlify la muestra con error", async () => {
    await expect(runReminders(undefined, null, now)).rejects.toThrow("DATABASE_URL");
  });
});
