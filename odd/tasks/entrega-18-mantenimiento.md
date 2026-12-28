Objetivo: entrega 18 de Caro Restrepo Nails: mantenimiento sin cambios visibles (dependencias, conexión a la base, RLS e índices, documentación del respaldo).
Rama: `feat/entrega-18-mantenimiento` (desde `main` 01a74af) · Estrategia de entrega: ask-on-risk · Runner de tests: Vitest (pnpm).

## Specs

- S1 — Dependencias (plan 18.1): "Subir Astro a 7.5 y los parches menores. Hay 14 avisos de seguridad, todos en herramientas de desarrollo o compilación." Y "forzar las versiones corregidas que falten".
- S2 — Fuera de alcance (plan 18.2): "Dejar para después TypeScript 7, `web-push` 4 y Fontsource 6, por ser cambios mayores." `@types/node` sigue en la 24, la versión de Node de Netlify.
- S3 — API (plan 18.3): "manejar la conexión caída, poner un tiempo máximo de espera y corregir las consultas en paralelo."
- S4 — Base (plan 18.4): "activar RLS y agregar los dos índices que faltan, con respaldo previo." Índices: `appointment_services.service_id` y `push_subscriptions.user_id`. Sin romper el rol `respaldo`.
- S5 — Supabase y README (plan 18.5): "Callar los errores falsos de Supabase y documentar el respaldo nuevo."
- S6 — App en uso (plan 23): "La migración es compatible con la versión publicada y, si la base está ocupada, se cancela sin cambiar nada." "Nada se publica ni se aplica en Supabase sin tu visto bueno, y siempre en un horario tranquilo." "En los previews solo miramos, sin reservas de prueba". Usuario: "Tener en cuenta que la app quizá esté en uso ahora mismo".

## Tasks

- T1 · S3 · inline · hecha · `fix(api): survive dropped database connections`
- T2 · S4, S6 · inline · pendiente · Riesgo: ítem 1 (migración) e ítem 2 (permisos): verificador independiente
- T3 · S1, S2 · inline · pendiente · Riesgo: ítem 5 (dependencias)
- T4 · S5 · inline · pendiente

Ruta: todo inline, siguiendo este registro (sin motivo de escritor delegado).

## Log

- L1 (2026-12-28, usuario): "Vamos a realizar mantenimiento a este sitio ya revisar el estado de la infra. Vamos paso a paso, pero antes de armar el plan de actualización y mantenimiento. Revisemos supabase que veo cosas algo extrañas." Después: "dale, revisa las dependencias y armá el plan." El plan tiene cinco entregas (18 a 22); esta es la primera.
- L2 (2026-12-28, usuario): "La revisión la hacemos desde acá por el momento. (Tener en cuenta que la app quizá esté en uso ahora mismo)" → la revisión y el verificador corren en Claude Code mientras no diga otra cosa.
- L3 (2026-12-28, usuario): "18. OK" y "Ok, todo bien así. […] podemos empezar" → arranca la entrega 18, en una rama nueva, solo en local y sin tocar producción.
- L4 (2026-12-28): Punto de partida en `main` (01a74af): formato, lint, tipos, 273 tests y build en verde; 284 tests de base. Con toda la batería a la vez, cuatro de `auth` se pasan de los 5 s por falta de CPU (solos pasan, 41/41). `keepalive` "si la base no responde" falla siempre en esta máquina: en este WSL un puerto cerrado se queda colgado en vez de rechazar, y el tope de conexión (10 s) supera el del test (5 s); se le dio un tope de 15 s.
- L5: T1. (S3) RED: conexión cortada sin usar → error no capturado que tira el proceso; cortada en el `begin` → "timeout exceeded when trying to connect" en la consulta siguiente (Drizzle 0.45 no devuelve la conexión si falla el `begin`, y con `max: 1` la instancia queda trabada); cortada en medio de una transacción → error no capturado; base muda → consulta colgada; reservar y reprogramar → aviso de `pg` "already executing a query". GREEN: `createDatabase` escucha el corte de una conexión, la descarta esté o no en uso, espera hasta 10 s una conexión y cierra la que pasa 15 s en silencio (más que los 5 s de espera del turno). `loadDays` consulta de a una (con una sola conexión ya iban en fila: no es más lento). `test/db/one-query-at-a-time.ts` hace fallar cualquier test de base que lance dos consultas juntas por la misma conexión. Chequeos: 288 tests de base, tipos, y sonda aparte con SSL (corta a los 0,7 s configurados y la consulta siguiente funciona). Riesgo: ninguno de la lista.
