import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { notices } from "../../src/db/schema.js";
import { seed } from "../../src/db/seed-data.js";
import { appointmentHelpers } from "./appointment-helpers.js";
import { createTestDatabase } from "./helpers.js";

let database: Awaited<ReturnType<typeof createTestDatabase>>;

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
const startAt = new Date("2026-11-24T15:00:00Z");
const constraint = async (work: Promise<unknown>) =>
  work.then(
    () => undefined,
    (error: { cause?: { constraint?: string } }) => error.cause?.constraint,
  );

describe("tabla de novedades", () => {
  it("un solo recordatorio por cita y hora; las demás novedades se pueden repetir", async () => {
    const { userId } = await signedIn("+573001234567");
    const appointmentId = await appointment(userId, startAt.toISOString(), ["Retiro"]);
    const row = { userId, appointmentId, startAt };
    const add = (kind: "reminder" | "moved", at = startAt) =>
      constraint(database.db.insert(notices).values({ ...row, kind, startAt: at }));

    expect(await add("reminder")).toBeUndefined();
    expect(await add("reminder")).toBe("notices_reminder_once");
    // Si la cita se movió, el recordatorio de la hora nueva sí va.
    expect(await add("reminder", new Date("2026-11-25T15:00:00Z"))).toBeUndefined();
    expect(await add("moved")).toBeUndefined();
    expect(await add("moved")).toBeUndefined();
  });

  it("las de una cita dicen cuál y cuándo; las de la cuenta, no", async () => {
    const { userId } = await signedIn("+573001234567");
    const appointmentId = await appointment(userId, startAt.toISOString(), ["Retiro"]);
    const add = (values: Omit<typeof notices.$inferInsert, "userId">) =>
      constraint(database.db.insert(notices).values({ userId, ...values }));

    expect(await add({ kind: "password_changed" })).toBeUndefined();
    expect(await add({ kind: "booked", appointmentId, startAt })).toBeUndefined();
    for (const values of [
      { kind: "booked" },
      { kind: "booked", appointmentId },
      { kind: "password_reset", appointmentId, startAt },
      { kind: "password_reset", startAt },
    ] as const) {
      expect(await add(values)).toBe("notices_appointment_consistent");
    }
  });
});
