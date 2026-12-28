Objetivo: entrega 21 de Caro Restrepo Nails: que la clienta agregue su cita a Google Calendar o al calendario de su celular.
Rama: `feat/entrega-21-calendario` (desde `feat/entrega-20-horas-libres` e0367e4) · Estrategia de entrega: ask-on-risk · Runner de tests: Vitest (pnpm).

## Specs

- S1 — Pedido (usuario): "Lo que pidió una clienta de Caro fue que se tenga la opción de agregar la cita al google calendar o alguna otra herramienta similar si aplica según el usuario."
- S2 — Cómo (plan 21.1): "Enlace a Google Calendar ya completo, y archivo `.ics` para iPhone, Outlook y otros." "Primero aparece la opción del celular de cada clienta."
- S3 — Dónde (plan 21.2): "Aparece al confirmar, al reprogramar y en «Mis citas», con servicios, duración y lugar."
- S4 — Límite (plan 21.3): "Si la cita cambia o se cancela, el evento no se actualiza solo: la página le avisa y le ofrece agregarlo de nuevo."
- S5 — La dirección se le muestra "solo a la clienta que tenga una cita, sin escribirla en el código ni en páginas públicas". El usuario la dio en la conversación; va en la variable `SPA_ADDRESS` de Netlify (el repositorio es público).
- S6 — Riesgo (plan 21.4): "Probar primero en un iPhone real, porque la descarga puede fallar en la app instalada."
- S7 — App en uso: nada se publica sin visto bueno; en los previews solo se mira. Sin migración.

Supuesto: el archivo `.ics` trae dos recordatorios, un día antes y dos horas antes (Google usa los que tenga configurados la clienta).

## Tasks

- T1 · S2, S5 (API) · inline · hecha · 3c18f03 (RED: 3 tests de base y 5 unitarios sin módulo → GREEN)
- T2 · S1, S2, S3, S4 (web) · inline · hecha · 762ce30 (RED: 4 tests y 1 archivo sin módulo → GREEN)
- T3 · README, RF23, D29 y D30 · inline · hecha · 3c18f03
- T4 · Arreglo encontrado al probar: el formulario de reprogramar quedaba abierto y la hora salía con doble punto · inline · hecha · b846257 (RED: 2 tests → GREEN)
- T5 · S6: probar el archivo en un iPhone real · usuario · hecha (2026-12-28: "ambas funcionan bien")

Ruta: todo inline. Riesgo: ninguno de la lista. Se había previsto el ítem 2 por la dirección, pero no cambia sesiones ni permisos: la ruta nueva usa la misma guarda y solo responde citas propias, con tests de 401 y 404. Evaluación nativa: medium, sin revisión pendiente.

## Log

- L1 (2026-12-28, usuario): pedido de S1; "21. OK"; "24.1. Es calle […]" (la dirección se omite acá porque el repositorio es público) y "Ok, todo bien así."
- L2 (2026-12-28, usuario): "coincide todo" (preview de la entrega 20) → arranca la 21 sobre su rama, todavía sin mergear.
- L3 (2026-12-28): probado de punta a punta con API y web locales, datos falsos y una dirección inventada: reserva, enlace a Google con lugar, archivo `.ics`, reprogramar y cancelar, en claro y oscuro, como Android y como iPhone. El archivo también sale bien por la función de Netlify (`serverless-http`), con tildes.
- L4 (2026-12-28): el error de T4 ya estaba en producción desde que se puede reprogramar; se corrige acá porque tapaba el aviso y el enlace nuevo.
- L5: límite conocido: si la cita se cancela en otro lado con «Mis citas» abierta, el enlace al archivo responde un error 404 en JSON. Se acepta por poco frecuente.
- L6: antes de mergear hay que cargar `SPA_ADDRESS` en Netlify; sin ella el evento sale sin lugar.
- L7 (2026-12-28): mergeada (PR #21, main b5dcaac) con `SPA_ADDRESS` cargada en Netlify.
