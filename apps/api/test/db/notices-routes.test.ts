import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { notices, pushSubscriptions } from "../../src/db/schema.js";
import { seed } from "../../src/db/seed-data.js";
import { appointmentHelpers } from "./appointment-helpers.js";
import { fakePush } from "./fake-push.js";
import { createTestDatabase } from "./helpers.js";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let app: ReturnType<typeof createApp>;

const now = () => new Date("2026-11-20T15:00:00Z");

beforeAll(async () => {
  database = await createTestDatabase();
  app = createApp({ db: database.db, now, push: fakePush().push });
});

beforeEach(async () => {
  await database.pool.query("TRUNCATE users, sessions, services, appointments CASCADE");
  await seed(database.db);
});

afterAll(async () => {
  await database.pool.end();
});

const { signedIn, appointment } = appointmentHelpers(() => database);
const get = (path: string, cookie = "") => request(app).get(path).set("Cookie", cookie);

// Una novedad de la cuenta, `minutes` después de las 9:00 en Bogotá.
async function notice(userId: string, minutes = 0, readAt: Date | null = null) {
  const createdAt = new Date(Date.UTC(2026, 10, 20, 14, minutes));
  const [row] = await database.db
    .insert(notices)
    .values({ userId, kind: "password_reset", createdAt, readAt })
    .returning({ id: notices.id });
  if (!row) throw new Error("No se guardó la novedad de prueba.");
  return row.id;
}

describe("novedades de una clienta", () => {
  it("las suyas, de la más nueva a la más vieja, con su texto y si ya las vio", async () => {
    const ana = await signedIn("+573001234567");
    const luisa = await signedIn("+573009876543", "Luisa");
    await notice(luisa.userId);
    const appointmentId = await appointment(ana.userId, "2026-11-24T15:00:00Z", ["Retiro"]);
    const old = await notice(ana.userId, 0, now());
    const [booked] = await database.db
      .insert(notices)
      .values({
        userId: ana.userId,
        kind: "booked",
        appointmentId,
        startAt: new Date("2026-11-24T15:00:00Z"),
        createdAt: new Date("2026-11-20T14:30:00Z"),
      })
      .returning({ id: notices.id });

    const response = await get("/api/notices", ana.cookie);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toEqual({
      notices: [
        {
          id: booked?.id,
          title: "Caro te agendó una cita",
          body: "Es el martes 24 de noviembre a las 10:00 a. m.",
          date: "2026-11-20",
          unread: true,
        },
        {
          id: old,
          title: "Caro te dio una contraseña nueva",
          body: "Si no se la pediste, escríbele.",
          date: "2026-11-20",
          unread: false,
        },
      ],
    });
  });

  it("muestra hasta 20; sin sesión, 401", async () => {
    const ana = await signedIn("+573001234567");
    for (let minute = 0; minute < 22; minute++) await notice(ana.userId, minute);
    expect((await get("/api/notices", ana.cookie)).body.notices).toHaveLength(20);
    expect((await get("/api/notices")).status).toBe(401);
  });

  it("marcar como vistas: esa y las anteriores, solo las suyas", async () => {
    const ana = await signedIn("+573001234567");
    const luisa = await signedIn("+573009876543", "Luisa");
    await notice(ana.userId, 0);
    const seen = await notice(ana.userId, 10);
    await notice(ana.userId, 20); // llegó después de abrir la lista
    const hers = await notice(luisa.userId, 0);
    const unread = async (cookie: string) =>
      (await get("/api/auth/me", cookie)).body.unreadNotices as number;
    const read = (upTo: unknown, cookie: string) =>
      request(app).post("/api/notices/read").set("Cookie", cookie).send({ upTo });
    expect(await unread(ana.cookie)).toBe(3);

    expect((await read(seen, ana.cookie)).status).toBe(204);
    expect(await unread(ana.cookie)).toBe(1);

    // La de otra clienta no sirve para nada.
    expect((await read(hers, ana.cookie)).status).toBe(204);
    expect(await unread(ana.cookie)).toBe(1);
    expect(await unread(luisa.cookie)).toBe(1);
    expect((await read("no-es-un-id", ana.cookie)).status).toBe(400);
    expect((await read(seen, "")).status).toBe(401);
  });
});

describe("la sesión no depende de las novedades", () => {
  it("si no se pueden contar, la clienta sigue adentro, sin el contador", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const ana = await signedIn("+573001234567");
    await database.pool.query("ALTER TABLE notices RENAME TO notices_away");
    try {
      const response = await get("/api/auth/me", ana.cookie);
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ user: { id: ana.userId }, unreadNotices: 0 });
      expect(error).toHaveBeenCalled();
    } finally {
      await database.pool.query("ALTER TABLE notices_away RENAME TO notices");
      error.mockRestore();
    }
  });
});

describe("activar los avisos como clienta", () => {
  const subscription = (endpoint: string) => ({
    endpoint,
    expirationTime: null,
    keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA", auth: "tBHItJI5svbpez7KI4CCXg" },
  });
  const save = (endpoint: string, cookie: string) =>
    request(app).put("/api/push/subscription").set("Cookie", cookie).send(subscription(endpoint));
  const devices = async () =>
    (await database.db.select().from(pushSubscriptions)).map((row) => row.endpoint).sort();

  it("lee la clave, se activa y se desactiva; sin sesión, 401", async () => {
    const ana = await signedIn("+573001234567");
    const endpoint = "https://web.push.apple.com/ana";

    expect((await get("/api/push/key", ana.cookie)).body).toEqual({ publicKey: "clave-publica" });
    expect((await save(endpoint, ana.cookie)).status).toBe(204);
    expect(await database.db.select().from(pushSubscriptions)).toMatchObject([
      { userId: ana.userId, endpoint },
    ]);

    const remove = (cookie: string) =>
      request(app).post("/api/push/subscription/delete").set("Cookie", cookie).send({ endpoint });
    const luisa = await signedIn("+573009876543", "Luisa");
    expect((await remove(luisa.cookie)).status).toBe(204);
    expect(await devices()).toEqual([endpoint]); // no es de Luisa
    expect((await remove(ana.cookie)).status).toBe(204);
    expect(await devices()).toEqual([]);

    expect((await get("/api/push/key")).status).toBe(401);
    expect((await save(endpoint, "")).status).toBe(401);
  });

  it("solo acepta los servicios de push de los navegadores", async () => {
    const ana = await signedIn("+573001234567");
    const real = [
      "https://fcm.googleapis.com/fcm/send/a",
      "https://updates.push.services.mozilla.com/wpush/v2/a",
      "https://web.push.apple.com/a",
      "https://wns2-bl2p.notify.windows.com/w/?token=a",
    ];
    for (const endpoint of real) expect((await save(endpoint, ana.cookie)).status).toBe(204);

    for (const endpoint of [
      "https://atacante.example/a",
      "https://127.0.0.1/a",
      "https://atacante.example#.push.apple.com/a",
      "https://atacante.example?.push.apple.com/a",
      "https://falsopush.apple.com.example/a",
      "https://fcm.googleapis.com:8443/a",
      "https://fcm.googleapis.com@atacante.example/a",
      // Estas las lee distinto `web-push` (url.parse), que es quien hace el pedido: iban a
      // 127.0.0.1, a "atacante" y a ningún lado.
      "https://127.0.0.1;.push.apple.com/a",
      'https://atacante".google.com/a',
      "https://atacante.example%27.googleapis.com/a",
      "https:a.push.apple.com/a",
      "https://a.push.apple.com\\@atacante.example/a",
      " https://a.push.apple.com/a",
    ]) {
      expect((await save(endpoint, ana.cookie)).status, endpoint).toBe(400);
    }
    expect(await devices()).toEqual([...real].sort());
  });

  it("guarda hasta 10 dispositivos por cuenta, sin sacar ninguno de los que ya estaban", async () => {
    const ana = await signedIn("+573001234567");
    const luisa = await signedIn("+573009876543", "Luisa");
    const device = (n: number) => `https://web.push.apple.com/${String(n).padStart(2, "0")}`;
    await save("https://web.push.apple.com/luisa", luisa.cookie);
    for (let n = 1; n <= 10; n++) await save(device(n), ana.cookie);

    // Si el más nuevo sacara al más viejo, quien supiera la contraseña podría dejar a la clienta
    // sin el aviso de que se la cambiaron.
    const eleventh = await save(device(11), ana.cookie);
    expect(eleventh.status).toBe(409);
    expect(eleventh.body.error).toBe("too_many_devices");
    // Los que ya estaban se pueden volver a guardar.
    expect((await save(device(1), ana.cookie)).status).toBe(204);

    const kept = await devices();
    expect(kept).toHaveLength(11);
    expect(kept).toContain(device(1));
    expect(kept).not.toContain(device(11));
  });

  it("el tope vale también con muchos pedidos a la vez", async () => {
    const ana = await signedIn("+573001234567");
    const statuses = await Promise.all(
      Array.from({ length: 16 }, (_, n) =>
        save(`https://web.push.apple.com/${n}`, ana.cookie).then(({ status }) => status),
      ),
    );
    expect(statuses.filter((status) => status === 204)).toHaveLength(10);
    expect(await devices()).toHaveLength(10);
  });

  it("el dispositivo de Caro no pasa a una clienta que entra desde ahí; al revés sí", async () => {
    const caro = await signedIn("+573007445676", "Caro Restrepo", "admin");
    const ana = await signedIn("+573001234567");
    const luisa = await signedIn("+573009876543", "Luisa");
    const owner = async (endpoint: string) =>
      (await database.db.select().from(pushSubscriptions)).find((row) => row.endpoint === endpoint)
        ?.userId;
    const hers = "https://fcm.googleapis.com/fcm/send/caro";
    await save(hers, caro.cookie);

    const taken = await save(hers, ana.cookie);
    expect(taken.status).toBe(409);
    expect(taken.body.error).toBe("device_taken");
    expect(await owner(hers)).toBe(caro.userId);

    // Un celular compartido entre clientas queda a nombre de la última que entró.
    const shared = "https://fcm.googleapis.com/fcm/send/compartido";
    await save(shared, ana.cookie);
    expect((await save(shared, luisa.cookie)).status).toBe(204);
    expect(await owner(shared)).toBe(luisa.userId);
    expect((await save(shared, caro.cookie)).status).toBe(204);
    expect(await owner(shared)).toBe(caro.userId);
  });
});
