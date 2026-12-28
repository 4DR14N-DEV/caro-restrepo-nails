import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seed } from "../../src/db/seed-data.js";
import { createTestDatabase } from "./helpers.js";

// Supabase da a sus roles públicos (`anon`, `authenticated`) permiso sobre toda tabla nueva. Con
// RLS activo y sin políticas, ese permiso no alcanza para ver ni tocar nada. La app no lo nota:
// entra como dueña de las tablas.
let database: Awaited<ReturnType<typeof createTestDatabase>>;

// Roles de prueba: uno como los públicos de Supabase y otro como el dueño de las tablas, que
// allá no es superusuario (en los tests sí, y un superusuario se salta RLS siempre).
const OUTSIDER = "rls_outsider";
const OWNER = "rls_owner";

beforeAll(async () => {
  database = await createTestDatabase();
  await seed(database.db);
  await dropRoles();
  await database.pool.query(`
    CREATE ROLE ${OUTSIDER};
    GRANT USAGE ON SCHEMA public TO ${OUTSIDER};
    GRANT ALL ON ALL TABLES IN SCHEMA public TO ${OUTSIDER};
    CREATE ROLE ${OWNER};
    GRANT ALL ON SCHEMA public TO ${OWNER};
  `);
});

afterAll(async () => {
  await dropRoles();
  await database.pool.end();
});

async function dropRoles() {
  for (const role of [OUTSIDER, OWNER]) {
    const { rowCount } = await database.pool.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [
      role,
    ]);
    if (rowCount) {
      await database.pool.query(`REASSIGN OWNED BY ${role} TO CURRENT_USER; DROP OWNED BY ${role}`);
      await database.pool.query(`DROP ROLE ${role}`);
    }
  }
}

// Ejecuta como otro rol y deshace todo al final.
async function as<T>(role: string, run: (query: (text: string) => Promise<T[]>) => Promise<void>) {
  const client = await database.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL ROLE ${role}`);
    await run(async (text) => (await client.query(text)).rows as T[]);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}

describe("tablas cerradas para los roles públicos de Supabase", () => {
  it("todas las tablas tienen RLS activo", async () => {
    const { rows } = await database.pool.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity ORDER BY 1",
    );
    expect(rows.map((row) => row.tablename)).toEqual([]);
  });

  it("con todos los permisos, un rol ajeno no ve ni cambia nada", async () => {
    await as<{ total: number }>(OUTSIDER, async (query) => {
      expect(await query("SELECT count(*)::int AS total FROM services")).toEqual([{ total: 0 }]);
      expect(await query("UPDATE services SET price_cop = 0 RETURNING id")).toEqual([]);
      expect(await query("DELETE FROM business_hours RETURNING weekday")).toEqual([]);
      await expect(
        query("INSERT INTO services (name, price_cop, duration_minutes) VALUES ('x', 1, 30)"),
      ).rejects.toThrow("row-level security");
    });
  });

  it("la dueña de las tablas, sin ser superusuaria, sigue leyendo y escribiendo", async () => {
    await database.pool.query(`ALTER TABLE services OWNER TO ${OWNER}`);
    await as<{ total: number }>(OWNER, async (query) => {
      expect(await query("SELECT count(*)::int AS total FROM services")).toEqual([{ total: 10 }]);
      expect(await query("UPDATE services SET price_cop = 1 RETURNING id")).toHaveLength(10);
    });
  });
});

describe("índices", () => {
  it("toda clave foránea tiene un índice que empieza por sus columnas", async () => {
    const { rows } = await database.pool.query<{ name: string }>(`
      SELECT c.conrelid::regclass || '.' || a.attname AS name
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
        AND NOT EXISTS (
          SELECT 1 FROM pg_index i
          WHERE i.indrelid = c.conrelid
            AND (i.indkey::int2[])[0:cardinality(c.conkey) - 1] = c.conkey
        )
      ORDER BY 1
    `);
    expect(rows.map((row) => row.name)).toEqual([]);
  });
});
