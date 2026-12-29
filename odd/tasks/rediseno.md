# Rediseño visual (entregas 24 a 27)

Objetivo: programar el rediseño completo aprobado en el lienzo de bocetos (62 tableros, https://claude.ai/artifact/Ht6fqKre1kEkhmav2JVNug, versión 1798503447-a52a) y revisarlo en localhost.
Rama: `feat/rediseno` (desde `feat/entrega-22-visual` bfd0d74, sin subir) · Estrategia de entrega: ask-on-risk · Runner de tests: Vitest (pnpm).

## Specs

- S1 — Pedido (usuario, 2026-12-29): "dale, implementa todo lo del último artifact; podemos ir trabajando sobre eso."
- S2 — Caro (usuario, 2026-12-29): "Lo que si podes eliminar de una vez es 'Reservar cita' para Caro". Del 28: "sin "Reservar cita" y sin "Ver servicios y precios" (tiene Administrar servicios)"; en Administrar servicios queda "Ver como clienta".
- S3 — Portada (usuario, 2026-12-28): "esas uñas ahí no tienen sentido". Textos limpios y elegantes, luz de seda en movimiento lento, un brillo que recorre el botón, sin elementos para jugar. Una para cada quien: sin cuenta (Reservar cita, Ver servicios y precios, Ingresar, Crear cuenta, "Cómo se reserva"), clienta (próxima cita, Reservar cita, Mis citas, Servicios y precios, Mi cuenta) y Caro (saludo, resumen de hoy, Ver mi agenda, Clientas, Servicios, Horario).
- S4 — Dos temas que se espejan: claro con acento vino; oscuro con acento nude. Botones, tarjetas y uñas cambian juntos. `--canvas` no cambia (está en el manifest, los íconos y la apertura).
- S5 — Cuenta: Ingresar y Crear cuenta con el diseño nuevo y ver la contraseña. "Mi cuenta" se muda de Mis citas a su página (avisos, contraseña, política, salir, borrar); se corrigen la política de datos, `newPasswordMessage` y la guía, que mandan a Mis citas.
- S6 — Agenda: menú fijo, resumen de hoy y el día como línea de tiempo con huecos que se tocan; semana en celular con seis columnas a escala y el detalle del día debajo; en tablet y computador, la semana con nombres, próxima cita y huecos de hoy; mes con lo ocupado de cada día. "Nueva cita" en una sola hoja, con las uñas que se pintan.
- S7 — Clientas: lista con iniciales y próxima cita, filtro "Con cita"; ficha con WhatsApp, llamar, agendar, próximas citas y contraseña. Pide un dato más a la API, sin migración.
- S8 — Administrar servicios: igual que el catálogo, con interruptor para activar y edición en una hoja. Horario: barras por grupo de días iguales; reglas como frases con el valor tocable y barra "Tienes cambios sin guardar".
- S9 — Mis citas: contador en días y, desde que falta un día, en horas y minutos; tarjeta y uña cambian con el tema; después, novedades y citas anteriores debajo. Reservar conserva sus tres pasos y la celebración, con el diseño nuevo.
- S10 — En todas: cargando, vacío, error y sin internet rediseñados; computador y tablet; quieto para quien pide menos movimiento; accesibilidad sin fallas; sin migraciones. Las fotos de Caro no entran todavía (usuario: "Dejemoslo pendiente").

Supuestos:

- Lo que hoy hace la app y el boceto no muestra (marcar completada o no asistió, bloqueos y descansos del día, canceladas, editar, recordar por WhatsApp) se conserva, con el diseño nuevo.
- El crédito del pie y el enlace a la política se conservan.

## Tasks

- T1 · S1, S2, S3, S4 · base (colores, tipografía, botones, imágenes, íconos) y portada por persona · inline · hecha (RED: 19 tests → GREEN; visto a 340, 390, 820 y 1280 en claro y oscuro)
- T2 · S5, S10 · Ingresar, Crear cuenta, Mi cuenta y pantallas de espera, vacío y error · inline · hecha
- T3 · S6 · menú del panel y el día como línea de tiempo · inline · hecha
- T4 · S6 · semana y mes · inline · hecha
- T5 · S6 · Nueva cita y editar en una hoja · inline · hecha
- T6 · S7 · clientas y ficha, con la próxima cita desde la API · inline · hecha
- T7 · S8 · administrar servicios · inline · hecha
- T8 · S8 · horario y reglas · inline · hecha
- T9 · S9 · catálogo, reservar y confirmación · inline · hecha
- T10 · S9 · Mis citas con contador · inline · hecha
- T11 · S10 · accesibilidad, tamaños, guía y documentos · inline · hecha

Ruta: todo inline (una sola conducta visual que comparte estilos; sin unidades independientes que valga la pena repartir). Riesgo previsto: ninguno de la lista, salvo que T6 cambie un contrato (solo agrega un campo).

## Log

- L1 (2026-12-29, usuario): "dale, implementa todo lo del último artifact; podemos ir trabajando sobre eso. Lo que si podes eliminar de una vez es 'Reservar cita' para Caro"
- L2 (2026-12-29, usuario, antes de eso): "Revisé el artifact y todo se ve muy bien; con ajueste que haría eso sí. pero bien en general". Los ajustes los dirá sobre la app andando.
- L3 (2026-12-29): "Escribirle por WhatsApp" para quien no tiene cuenta usa el número que ya está publicado en la política de datos (`lib/contact.ts`, un solo lugar).
- L4 (2026-12-29): la portada es HTML estático y no sabe quién entra. Una pista en `localStorage` (`session`) esconde lo de visitante antes de pintar; quién es lo sigue diciendo la API.
- L5 (2026-12-29): la seda de los bocetos tenía bloques de compresión; se exportó de nuevo desde el generador (8 a 17 KB).
- L6 (2026-12-29): T9 y T10 se hicieron junto con T2: comparten estilos, la hoja (`Sheet`) y las pantallas de estado. El catálogo pasa lo elegido a la reserva (`/reservar?servicios=…`), también si hay que ingresar antes. En `/reservar`, a Caro se la lleva a su agenda (S2).
- L7 (2026-12-29): los festivos se calculan en `packages/shared` (antes en la API): el panel los dibuja y la API los sigue aplicando. `GET /api/admin/clients/list` suma `next` y `lastVisit`, y hay una ruta nueva, `GET /api/admin/clients/:id/appointments`. Sin migración.
- L8 (2026-12-29): la agenda pide siempre la semana entera: cambiar de día dentro de ella es inmediato. Un hueco se ofrece desde 30 minutos y deja el margen entre citas, igual que la API.
- L9 (2026-12-29): commits: eaa590c (T1), 0e7f372 (T2, T9, T10), c562bb8 (API de T6), 0a3492c (T3 a T5), 88b1813 (T6 a T8, T11), 1a5a034 (documentos).
- L10 (2026-12-29): verificación: web 292, shared 77, api 50 y base 345 tests en verde; tipos, lint y formato limpios; el sitio compila. axe (WCAG 2.2 A y AA y buenas prácticas): 0 fallas en 47 pantallas y hojas a 390, 340 (oscuro) y 1280, y en la reserva completa en los dos temas. Nada se sale del ancho. Animaciones revisadas cuadro por cuadro: portada, apertura de la app instalada y celebración.
- L11 (2026-12-29): evaluación de riesgo nativa: media, sin revisión pendiente (`under_budget`). Unas 11 mil líneas contando tests: al publicar hay que decidir cómo dividirlo en PR.
- L12: pendiente del usuario: sus ajustes sobre la app andando, y las fotos de Caro.
