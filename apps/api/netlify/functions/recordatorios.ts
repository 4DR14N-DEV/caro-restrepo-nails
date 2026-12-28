import { runReminders } from "../../src/notices/reminders.js";
import { pushServiceFromEnv } from "../../src/push/sender.js";

// Función programada de Netlify: todos los días les recuerda su cita a las clientas de mañana
// (RF24). Solo corre en el deploy publicado (no en los previews) y no tiene URL pública.
//
// Usa el formato `handler`, como `api.ts`, y no el de `keepalive.ts`: con aquel, Netlify empaqueta
// sin esbuild y no encuentra `@caro/shared`, que es TypeScript sin compilar. Por eso el horario va
// en netlify.toml.
export const handler = async () => {
  await runReminders(process.env.DATABASE_URL, pushServiceFromEnv(process.env));
  return { statusCode: 200 };
};
