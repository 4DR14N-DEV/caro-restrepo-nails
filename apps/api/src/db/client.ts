import net from "node:net";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;

interface DatabaseOptions {
  // Conexiones del pool; en una función serverless conviene 1.
  max?: number;
  // Cuánto se espera una conexión libre o nueva.
  connectionTimeoutMillis?: number;
  // Cuánto puede pasar la base sin responder nada antes de dar la conexión por muerta. Tiene
  // que superar la espera del turno del día (5 s, ver booking/locks.ts).
  responseTimeoutMillis?: number;
}

// Crea la conexión a Postgres. En producción, DATABASE_URL apunta al pooler de Supabase.
export function createDatabase(
  connectionString: string,
  { max, connectionTimeoutMillis = 10_000, responseTimeoutMillis = 15_000 }: DatabaseOptions = {},
) {
  const pool = new pg.Pool({
    connectionString,
    max,
    connectionTimeoutMillis,
    // Un socket en silencio se cierra solo: sin esto, una consulta por una conexión muerta
    // queda colgada hasta que Netlify corta la función.
    stream: () => {
      const socket = new net.Socket();
      return socket.setTimeout(responseTimeoutMillis, () => socket.destroy());
    },
  });
  surviveDroppedConnections(pool);
  return { db: drizzle(pool, { schema }), pool };
}

// Netlify congela la función entre visitas y la red puede cortar la conexión mientras tanto.
// `pg` avisa con un evento `error`, y en Node un `error` que nadie escucha tira el proceso.
function surviveDroppedConnections(pool: pg.Pool): void {
  // Solo el mensaje: el error completo trae los datos de la conexión.
  const log = (error: Error) => console.error("Se cortó la conexión con la base:", error.message);
  const listeners = new WeakMap<pg.PoolClient, (error: Error) => void>();

  // Se cortó sin estar en uso: el pool ya la descartó y abre otra en la próxima consulta.
  pool.on("error", log);

  // Se cortó en uso: se descarta acá. Drizzle no la devuelve si falla el `begin` de una
  // transacción, y con una sola conexión la función quedaría trabada.
  pool.on("acquire", (client) => {
    const discard = (error: Error) => {
      log(error);
      client.release(error);
      // Quien la estaba usando también la va a devolver; hacerlo dos veces es un error.
      client.release = () => {};
    };
    listeners.set(client, discard);
    client.once("error", discard);
  });
  pool.on("release", (_error, client) => {
    const discard = listeners.get(client);
    if (discard) client.removeListener("error", discard);
  });
}
