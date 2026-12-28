# Modelo de datos

Postgres (Supabase), definido con Drizzle en `apps/api/src/db/schema.ts`. Dinero en pesos colombianos como enteros. Fechas como `timestamptz`, mostradas en America/Bogota.

| Tabla                  | Para qué                          | Campos clave                                                                                                                                                                                               |
| ---------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                | Clientas y Caro                   | `name`, `phone` (único), `password_hash`, `role` (`admin`/`client`), `consent_accepted_at`, `anonymized_at`                                                                                                |
| `sessions`             | Sesiones activas                  | `id` (hash del token), `user_id`, `expires_at`                                                                                                                                                             |
| `rate_limits`          | Límites de intentos               | `key` (`login-phone:`, `login-ip:` o `register-ip:` + valor; las IPv6 por bloque /64), `attempt_count` (fallos más intentos en curso), `window_started_at`, `locked_until`                                 |
| `services`             | Catálogo                          | `name` (único sin distinguir mayúsculas), `price_cop`, `duration_minutes`, `active` (los inactivos no salen en el catálogo; no se borran), `sort_order`                                                    |
| `appointments`         | Citas                             | `client_id`, `start_at`, `end_at`, `occupied_until`, `status`, `total_price_cop`, `created_by`, `cancelled_by`, `cancelled_at`, `notes`                                                                    |
| `appointment_services` | Servicios de cada cita            | `appointment_id`, `service_id`, copia de `service_name`, `price_cop`, `duration_minutes`                                                                                                                   |
| `business_hours`       | Horario base                      | `weekday` (1 = lunes … 6 = sábado), `opens_at`, `closes_at`                                                                                                                                                |
| `schedule_exceptions`  | Cambios puntuales                 | `kind` (`block`/`break`/`extra_open`), `starts_at`, `ends_at`, `reason`                                                                                                                                    |
| `settings`             | Reglas configurables (fila única) | `buffer_minutes`, `slot_step_minutes`, `booking_min_days`, `booking_max_months`, `cancel_min_hours`, `reschedule_min_days`                                                                                 |
| `push_subscriptions`   | Notificaciones push               | `user_id`, `endpoint` (único), `p256dh`, `auth`                                                                                                                                                            |
| `notices`              | Novedades para las clientas       | `user_id`, `kind` (`booked`/`moved`/`changed`/`cancelled`/`reminder`/`password_reset`/`password_changed`), `appointment_id` y `start_at` (la hora que tenía la cita; nulos en las de la cuenta), `read_at` |

## Garantías en la base de datos

- **Sin superposición de citas**: `EXCLUDE USING gist (tstzrange(start_at, occupied_until) WITH &&) WHERE (status = 'scheduled')`. `occupied_until` = `end_at` + margen. Como hay una sola profesional, no hace falta `btree_gist`.
- **Reservas de a una por día**: al reservar, la API toma un turno de la fecha (`pg_advisory_xact_lock`) y vuelve a calcular las horas dentro de la misma transacción. Reprogramar toma el turno del día viejo y el del nuevo, siempre en orden de fecha. Dos reservas del mismo día no compiten: la segunda ve la primera (si el turno no se libera en 5 s, responde 503 `busy`). La restricción de exclusión queda como red de seguridad. Ojo: el turno es solo entre reservas; cuando Caro pueda cargar bloqueos desde el panel (RF13), esa escritura tiene que tomar el mismo turno.
- **Coherencia de horas**: `start_at < end_at <= occupied_until`.
- **Valores válidos**: precios ≥ 0, duraciones > 0, días de la semana entre 1 y 6.
- **Copia de precios**: `appointment_services` guarda nombre, precio y duración del momento de la reserva; si un precio cambia, el historial no se altera.
- **Un recordatorio por cita y hora**: índice único parcial en `notices`; si la tarea diaria corre dos veces, la segunda no repite nada.
- **Settings de fila única**: `id = 1` forzado por un `CHECK`.
- **Tablas cerradas**: todas tienen RLS activo y sin políticas, así que los roles públicos de Supabase (`anon`, `authenticated`) no ven ni cambian nada aunque alguien encienda la Data API. La app entra como dueña de las tablas y el rol `respaldo` tiene `BYPASSRLS`. Una tabla nueva sin `.enableRLS()` hace fallar un test.

Los festivos de Colombia no se guardan: se calculan en código (`apps/api/src/booking/holidays.ts`).

## Estados de una cita

`scheduled` → `completed` | `cancelled` | `no_show`. Solo las citas `scheduled` ocupan la agenda. La clienta cancela hasta `cancel_min_hours` antes y reprograma (se mueve la misma cita) si faltan `reschedule_min_days` o más, por fechas de Bogotá.
