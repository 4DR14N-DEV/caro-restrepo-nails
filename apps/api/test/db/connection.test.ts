import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../src/db/client.js";
import { flakyProxy } from "./flaky-proxy.js";
import { createTestDatabase } from "./helpers.js";

// Como en Netlify: una sola conexión por instancia. Si una falla de red la deja tomada o tira
// el proceso, esa instancia no atiende a nadie más.
let proxy: Awaited<ReturnType<typeof flakyProxy>>;
let database: ReturnType<typeof createDatabase>;

beforeAll(async () => {
  await (await createTestDatabase()).pool.end();
});

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  proxy = await flakyProxy();
  database = createDatabase(proxy.url, {
    max: 1,
    connectionTimeoutMillis: 1_000,
    responseTimeoutMillis: 300,
  });
  await answers();
});

afterEach(async () => {
  await database.pool.end();
  await proxy.close();
  vi.restoreAllMocks();
});

// La base vuelve a responder consultas.
async function answers() {
  const { rows } = await database.db.execute(sql`SELECT 1 AS one`);
  expect(rows).toEqual([{ one: 1 }]);
}

describe("fallas de la conexión con la base", () => {
  it("si se corta una conexión sin usar, el proceso sigue y la próxima consulta funciona", async () => {
    proxy.cut();
    await vi.waitFor(() => expect(database.pool.totalCount).toBe(0));

    await answers();
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("conexión"),
      expect.any(String),
    );
  });

  it("si se corta al empezar una transacción, falla esa y la próxima consulta funciona", async () => {
    proxy.set("drop");
    await expect(database.db.transaction((tx) => tx.execute(sql`SELECT 1`))).rejects.toThrow();

    proxy.set("pass");
    await answers();
  });

  it("si se corta en medio de una transacción, falla esa y la próxima consulta funciona", async () => {
    await expect(
      database.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT 1`);
        proxy.cut();
        await tx.execute(sql`SELECT 1`);
      }),
    ).rejects.toThrow();

    await answers();
  });

  it("si la base no responde, la consulta falla a tiempo en vez de quedar colgada", async () => {
    proxy.set("mute");
    const start = Date.now();
    await expect(database.db.execute(sql`SELECT 1`)).rejects.toThrow();
    await expect(database.db.transaction((tx) => tx.execute(sql`SELECT 1`))).rejects.toThrow();
    expect(Date.now() - start).toBeLessThan(3_000);

    proxy.set("pass");
    await answers();
  });
});
