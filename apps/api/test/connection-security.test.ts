import net from "node:net";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../src/db/client.js";

// Un servidor que no acepta cifrado, en una dirección que no es la de siempre para "esta misma
// máquina". Anota si la app pidió cifrar y si llegó a mandar algo sin cifrar.
const REMOTE = "127.0.0.2";
const SSL_REQUEST = 80877103;
let server: net.Server;
let port: number;
let askedForSsl: boolean;
let sentInTheClear: boolean;

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  askedForSsl = false;
  sentInTheClear = false;
  server = net.createServer((socket) => {
    socket.on("error", () => {});
    socket.on("data", (data) => {
      if (data.length === 8 && data.readInt32BE(4) === SSL_REQUEST) {
        askedForSsl = true;
        socket.write("N");
      } else {
        sentInTheClear = true;
        socket.destroy();
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "0.0.0.0", resolve));
  port = (server.address() as net.AddressInfo).port;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  vi.restoreAllMocks();
});

async function connect(host: string, query = "") {
  const url = `postgresql://caro:secreta@${host}:${port}/postgres${query}`;
  const { db, pool } = createDatabase(url, { max: 1 });
  await expect(db.execute(sql`SELECT 1`)).rejects.toThrow();
  await pool.end();
}

describe("cifrado de la conexión con la base", () => {
  it.each(["", "?sslmode=disable", "?ssl=false", "?ssl=0"])(
    "con un servidor remoto exige cifrado aunque la dirección diga «%s»",
    async (query) => {
      await connect(REMOTE, query);
      expect({ askedForSsl, sentInTheClear }).toEqual({ askedForSsl: true, sentInTheClear: false });
    },
  );

  // Supabase firma su certificado con una autoridad propia: comprobarlo dejaría la app sin base.
  it.each([
    ["", { rejectUnauthorized: false }],
    ["?sslmode=disable", { rejectUnauthorized: false }],
    ["?sslmode=verify-full", {}],
  ])("con «%s», el certificado se comprueba solo si la dirección lo pide", (query, expected) => {
    const { pool } = createDatabase(`postgresql://caro:secreta@db.example.com/postgres${query}`);
    // Lo que `pg` termina usando, sin conectarse.
    expect(new pg.Client(pool.options)).toHaveProperty("ssl", expected);
  });

  it("con la base local no lo pide: la de desarrollo y la de los tests no cifran", async () => {
    await connect("127.0.0.1");
    expect({ askedForSsl, sentInTheClear }).toEqual({ askedForSsl: false, sentInTheClear: true });
  });
});
