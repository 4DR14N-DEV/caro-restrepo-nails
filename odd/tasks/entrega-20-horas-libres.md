Objetivo: entrega 20 de Caro Restrepo Nails: que Caro vea las horas libres al agendar, solo dentro de su horario, y pueda extender un día puntual.
Rama: `feat/entrega-20-horas-libres` (desde `main` 26714db) · Estrategia de entrega: ask-on-risk · Runner de tests: Vitest (pnpm).

## Specs

- S1 — Horas libres (plan 20.1): "Al elegir servicios y día, ve botones con las horas libres, por mañana y tarde, en formato «9:00 a. m.»." "Al editar una cita, su propia hora no cuenta como ocupada."
- S2 — Solo dentro del horario. Usuario: "Lo de permitir agendar fuera del horario debemos corregirlo, no deben aparecer horarios por fuera, a no ser de que el horario haya sido extendido por Caro". En la pantalla y en la API. "Caro puede seguir agendando para hoy o a más de un mes." Cambia RF11.
- S3 — Domingos y festivos. Usuario: "Ella no trabaja domingos ni festivos; por nada del mundo, y si lo hace lo hace con una cita por fuera de la app."
- S4 — Extender un día. Usuario: "Podemos darle la opción de extender su horario en los días que si trabaja." "Cerrar más tarde" junto a "Abrir más temprano". Sin migración.
- S5 — El servicio no termina antes del cierre (propuesto y aceptado: "Ok, todo bien así"): "El formulario le avisa: «Este servicio termina a las 8:00 p. m. y ese día cierras a las 7:00 p. m.». Le ofrece un botón: «Extender este día hasta las 8:00 p. m.». Al tocarlo, la extensión y la cita se guardan juntas." "Las clientas no ven horas de más: se extiende justo lo que ocupa esa cita."
- S6 — "Las citas que ya estén agendadas por fuera se conservan."
- S7 — Requisito RF11, README y guía de Caro al día (la guía también cambia de colibrí, ver entrega 19 L4).
- S8 — App en uso: nada se publica sin visto bueno; en los previews solo se mira. Compatible con la versión publicada: sin migración.

Supuestos: el tope para extender es el cierre máximo que ya tiene el horario base (`LATEST_CLOSING`, 9:00 p. m.). Un descanso o un bloqueo tampoco se ofrecen: Caro los quita desde "Horario del día". Las horas van cada media hora, más la hora justo después de cada cita, como las ven las clientas; "Más horas" muestra también los cuartos, que hoy Caro ya puede usar.

## Tasks

- T1 · S1, S2, S3, S5, S6 (API) · inline · hecha · 2d82538
- T2 · S4 (API y panel) · inline · hecha · 2d82538 (API), d3856d8 (panel)
- T3 · S1, S5 (formulario) · inline · hecha · d3856d8
- T4 · S7 · inline · hecha · `docs: explain Caro's free times and extended days`

Ruta: todo inline (las tareas comparten el motor de horarios y los tipos). Riesgo previsto: ninguno de la lista (sin migración ni contratos de terceros; los turnos del día se reutilizan).

## Log

- L1 (2026-12-28, usuario): "me gustó la propuesta que hiciste recién, que ella vea horarios disponibles dentro de ese panel." Origen: el 27 de diciembre a las 7:32 p. m. la API le rechazó a Caro cuatro intentos seguidos por hora ocupada.
- L2 (2026-12-28, usuario): "Lo de permitir agendar fuera del horario debemos corregirlo […]" y "Ella no trabaja domingos ni festivos; por nada del mundo […]. Podemos darle la opción de extender su horario en los días que si trabaja. ¿que recomiendas en el segundo efecto?" → S5. "Ok, todo bien así."
- L3 (2026-12-28, usuario): "listo, ya hice merge, arranca con la entrega 20".
- L4: T1 y T2 (API). `availability.ts` suma `closingOf`, `lateTimes` y `placement`: "extender" se calcula con el mismo motor, sobre el mismo día como si cerrara a las 9:00 p. m. `GET /api/admin/appointments/times` devuelve las horas libres, las que piden extender y el cierre del día. Crear y editar rechazan lo que no entra (`closed_day`, `outside_hours`, `needs_extension`) y, con `extendUntil` igual a la hora en la que termina, extienden el día en la misma transacción, con el turno tomado. "Cerrar más tarde" se guarda como `extra_open`, sin migración, y se muestra distinto porque empieza en el cierre. RED: la regla nueva contra los tests que defendían la vieja; GREEN: 61 tests de citas, agenda y horario. Un test guarda de verdad cada hora que ofrece el sistema. De paso se corrige un error previo: editar una cita que la clienta reservó a una hora como las 10:40 respondía "Elige una hora en múltiplos de 15 minutos".
- L5: T3 y T2 (panel). `AppointmentTimes.tsx`: mañana, tarde, las que terminan después del cierre y "Hora actual" para una cita vieja fuera de horario. Revisado con la API real y datos inventados, en celular, claro y oscuro: una cita de 3 h a las 5:00 p. m. extendió ese día justo hasta las 8:00 p. m. Al mirarlo se corrigió que la primera hora libre después de otra cita quedaba en "Más horas" si caía en un cuarto (10:45).
- L6: T4. RF11, RF14 y RF20, README, decisiones D27 y D28, y la guía de Caro (HTML y PDF de 5 páginas) con las horas libres, "Cerrar más tarde" y el colibrí nuevo.
