Objetivo: entrega 23 de Caro Restrepo Nails: avisarle a cada clienta las novedades de sus citas y de su cuenta.
Rama: `feat/entrega-23-avisos` (desde `main` b5dcaac) · Estrategia de entrega: ask-on-risk · Runner de tests: Vitest (pnpm).

## Specs

- S1 — Pedido (usuario): "la app debería avisar también al usuario las novedades que tenga con sus citas o sus cuentas".
- S2 — Citas (plan 23): "Caro le agendó, movió, cambió o canceló una cita, y un recordatorio el día anterior."
- S3 — Cuenta (plan 23): "Caro le restableció la contraseña, o la contraseña cambió. Sirve también de alerta si no fue ella."
- S4 — Cómo (plan 23): "los mismos avisos push que ya recibe Caro. Se activan con un botón en "Mis citas", ofrecido justo después de reservar; nunca se piden al entrar."
- S5 — Sin push (plan 23): "un punto en "Mis citas" y una lista de novedades dentro de la app, así nadie depende del permiso del celular."
- S6 — Límites (plan 23): "en iPhone solo llegan con la app instalada. Un aviso no muestra datos sensibles, porque se ve con el celular bloqueado."
- S7 — Base (plan 23): "Las novedades y el recordatorio necesitan una migración chica, con respaldo previo." La migración es compatible con la versión publicada y, si la base está ocupada, se cancela sin cambiar nada.
- S8 — App en uso: nada se publica ni se aplica en Supabase sin visto bueno; en los previews solo se mira.

Supuestos (se le cuentan al usuario al cerrar):

- El recordatorio sale a las 10:00 a. m. del día anterior: da tiempo de reprogramar por WhatsApp o cancelar, y Caro recupera la hora.
- Un aviso lleva día y hora, sin servicios ni precios.
- Las novedades se guardan 90 días y se muestran las últimas 20.
- Cancelar una cita que ya pasó no avisa. Si Caro pasa la cita a otra clienta, a la primera le llega como cancelada y a la segunda como agendada.
- Al salir de la cuenta, ese dispositivo deja de recibir los avisos de la clienta. Al cambiar o restablecer la contraseña se borran las suscripciones, igual que las sesiones; el dispositivo de la clienta se vuelve a anotar solo cuando abre la app con su cuenta.

## Tasks

- T1 · S7 · migración 0007 (tabla `notices`), esquema y modelo de datos · inline · hecha (RED: 2 tests sin la tabla → GREEN; revisión nativa aprobada sin hallazgos)
- T2 · S2, S3, S6 · API: guardar y enviar los avisos de lo que hace Caro y de la cuenta · inline · hecha (RED: 8 tests → GREEN)
- T3 · S4, S5 · API: activar avisos como clienta, lista de novedades y contador · inline · hecha (RED: 6 tests → GREEN)
- T4 · S2 · recordatorio diario (función programada de Netlify) · inline · hecha (RED: 5 tests → GREEN; ejecutada ya empaquetada con `@netlify/zip-it-and-ship-it`)
- T5 · S4, S5, S6 · web: novedades, punto, botón de avisos y salida · inline · hecha (RED: 24 tests → GREEN; recorrido local como Android y como iPhone, en claro y oscuro)
- T6 · documentación, política de datos y guía de Caro · inline · hecha (PDF de la guía rehecho con las fuentes del sitio, 5 páginas)
- T7 · S7, S8 · ensayo de la migración sobre una copia y aplicación en Supabase (con permiso) · inline y usuario · hecha (2026-12-28)

Ruta: todo inline, sin motivo para delegar la escritura. Riesgo previsto: ítem 1 (migración, T1) e ítem 2 (una clienta registrada le dice a la API a qué dirección enviar, T3); verificación independiente al final.

## Log

- L1 (2026-12-28, usuario): "la app debería avisar también al usuario las novedades que tenga con sus citas o sus cuentas".
- L2 (2026-12-28, usuario): "abrí el preview en un iphone, reservé una cita para febrero; aparece la opción del calendario de iphone y google calendar, ambas funcionan bien. Luego eliminé la cita. ya hice el merge." → cierra T5 de la entrega 21 y arranca la 23.
- L3 (2026-12-28): Netlify permite funciones programadas en todos los planes, con 30 segundos por corrida, horarios en UTC y solo en producción; no se pueden llamar por URL (https://docs.netlify.com/build/functions/scheduled-functions/).
- L4 (2026-12-28): la función programada va en formato `handler` (esbuild). En el formato moderno (`export default`), Netlify empaqueta con otra herramienta y no encuentra `@caro/shared`: habría fallado todos los días sin que un test lo notara. Se comprobó ejecutando los dos paquetes.
- L5 (2026-12-28): cancelar desde el panel toma primero la cuenta de la clienta y después la cita: en el orden contrario, si ella borra su cuenta a la vez, las dos operaciones se traban (hay un test que lo reproduce).
- L6 (2026-12-28): como ahora cualquier cuenta puede anotar dispositivos, la API solo acepta direcciones de servicios de push conocidos (mira el host interpretado) y guarda hasta 10 por cuenta.
- L7 (2026-12-28): migración ensayada en una copia aislada del último respaldo real: se niega si falta la 0006, se rinde si alguien está escribiendo, aplica en menos de un segundo, no se aplica dos veces, los datos quedan iguales y el rol `respaldo` lee la tabla nueva.
- L8 (2026-12-28), verificación independiente: S1 a S3 y S5 a S8 cumplidos; un bloqueante en S4 y cinco avisos.
  - Bloqueante, corregido: la API validaba la dirección con `URL`, pero `web-push` la lee con `url.parse`, y "https://127.0.0.1;.push.apple.com/" iba a 127.0.0.1. Ahora el host solo admite letras, números, puntos y guiones, y la dirección empieza exactamente con él. RED: 1 test → GREEN; 5,7 millones de combinaciones sin diferencias entre los dos lectores.
  - Corregidos: el tope de 10 dispositivos sacaba al más viejo (quien supiera la contraseña podía dejar a la clienta sin aviso); el celular de Caro pasaba a la clienta que entrara desde ahí; en un iPhone sin instalar no se explicaba nada después de reservar. RED: 5 tests → GREEN.
  - Aceptados: el código nuevo sin la migración falla (por eso la migración va antes del push); un recordatorio que coincide con el borrado de la cuenta deja una novedad sin datos personales hasta 90 días; si se vuelve al despliegue anterior, borrar una cuenta no borra sus novedades ni sus dispositivos.
  - Sin reproducir: posible bloqueo cruzado entre cancelar, pasar la cita a otra clienta y que esa clienta borre su cuenta, las tres a la vez. Postgres corta una y Caro la repite.
  - La versión publicada pasa sus 313 tests sobre la base ya migrada.
- L9 (2026-12-28): recontrol del bloqueante: cerrado. Revisión nativa de T2 a T6 con consentimiento del usuario (seguridad, fallas y confiabilidad): aprobada sin bloqueantes, con 8 observaciones menores.
  - Corregidas: la sesión fallaba si fallaba el conteo de novedades (era un adorno que podía dejar a la clienta afuera); sin respuesta del servidor, salir de la cuenta podía apagar los avisos de Caro; el tope de dispositivos se pasaba con muchos pedidos a la vez; al pasar a otra clienta una cita ya pasada, a la primera le llegaba como cancelada. RED: 4 tests → GREEN.
  - Aceptada: si el push de un recordatorio falla, no se reintenta; queda la novedad en la app.
  - Descartada: que una clienta no pueda activar los avisos en el celular de Caro. Al tocar el botón, el navegador crea una suscripción nueva (`browserPush.subscribe`), así que el servidor no la rechaza.
- L10 (2026-12-28): respaldo de producción autorizado por el usuario ("dale, hacé el respaldo"), restaurado sin errores en una base descartable. Migración 0007 aplicada por el usuario en el SQL Editor: 11 tablas con RLS, 0 sin RLS, 0 novedades, 4 índices, `respaldo_lee` true. Falta el push, el PR y el merge.
- L11 (2026-12-28, usuario): mergeada (PR #22, main 1a89b42) y probada en producción: "notificaciones llegan, cambian los horarios y al cancelar se liberan." Pendiente: mirar el log de `recordatorios` el 2026-12-29.
