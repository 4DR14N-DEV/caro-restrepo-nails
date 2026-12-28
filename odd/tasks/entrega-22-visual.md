Objetivo: entrega 22 de Caro Restrepo Nails: pulido visual, sobre todo al reservar, y dos pedidos que salieron al probar la 23.
Rama: `feat/entrega-22-visual` (desde `main` 1a89b42) · Estrategia de entrega: ask-on-risk · Runner de tests: Vitest (pnpm).

## Specs

- S1 — Pedido (usuario): revisar mejoras generales "enfoque en lo visual (es una app que usan mujeres jovenes que les gusta que todo se vea bien)".
- S2 — Corregir (plan 22): "en la agenda de Caro, "Editar" se sale de la tarjeta y "No asistió" se parte en dos renglones."
- S3 — Reservar (plan 22): "hoy es una sola página muy larga. Pasos con avance, días agrupados por mes, horas por mañana y tarde, y resumen fijo abajo."
- S4 — Portada y servicios (plan 22): "casillas con estilo propio y "Salir" con menos peso."
- S5 — Detalles (plan 22): "celebración con el colibrí al confirmar, colibrí en esperas y listas vacías, celulares como "300 123 4567"."
- S6 — Aviso (usuario, 2026-12-28): "el logo de las notificaciones es el de brave (en mi celular) ¿no hya forma de que la notificación tenga el logo de Caro?"
- S7 — Inicio de Caro (usuario, 2026-12-28): "cuando estoy logueado como Caro no debería apaarecer 'mis citas' creo que ella no se autoagendaría una cita. quitemos eso."
- S8 — Verificación (plan): capturas en claro y oscuro y accesibilidad en 100. App en uso: nada se publica sin visto bueno. Sin migración.

Supuestos:

- "Cambiar contraseña" vive en "Mis citas" y Caro la necesita: pasa a una página propia, "Mi cuenta", que ella ve en su inicio.
- Reprogramar usa el mismo calendario y las mismas horas que reservar.
- Quien pide menos movimiento en su equipo ve el colibrí quieto y sin celebración.

## Tasks

- T1 · S6, S7, S2, S5 (celulares) · avisos con ícono propio, inicio de Caro, tarjeta de la agenda y celulares · inline · hecha (RED con el código anterior → GREEN)
- T2 · S3 · reservar en pasos, calendario por mes, horas por mañana y tarde, resumen fijo · inline · hecha (RED: 14 tests y 1 archivo sin módulo → GREEN; visto en claro y oscuro)
- T3 · S4, S5 · casillas, "Salir", colibrí al confirmar, en esperas y en listas vacías · inline · hecha (RED: 2 tests → GREEN; vuelo revisado cuadro por cuadro en claro y oscuro)
- T4 · S8 · capturas, accesibilidad y documentos · inline · hecha

Ruta: todo inline. Riesgo previsto: ninguno de la lista (solo pantalla; la API no cambia).

## Log

- L1 (2026-12-28, usuario): "hice el merge, funciona, lo único es que el logo de las notificaciones es el de brave (en mi celular) ¿no hya forma de que la notificación tenga el logo de Caro? Otra cosa que ví, cuando estoy logueado como Caro no debería apaarecer 'mis citas' creo que ella no se autoagendaría una cita. quitemos eso. si queres dejalo para la parte de mejoras visuales. El resto funcionó bien, notificaciones llegan, cambian los horarios y al cancelar se liberan."
- L2 (2026-12-28): el ícono chico del aviso lo pone la propiedad `badge` de `showNotification` (https://developer.mozilla.org/docs/Web/API/Notification/badge): Android usa solo su silueta. Nunca la mandamos, y por eso aparece el del navegador. El nombre que figura al lado sigue siendo el del navegador, salvo que la app se instale con Chrome.
- L3 (2026-12-28): axe (WCAG 2.2 A y AA y buenas prácticas) en 36 pantallas, claro y oscuro: todas las páginas y cada paso de la reserva. Una falla, corregida: los días sin atención tenían poco contraste. Resultado final: 0.
- L4 (2026-12-28): el vuelo de la celebración se revisó cuadro por cuadro, congelando la animación: las alas quedan unidas al cuerpo en todo el recorrido. También se comprobó en el sitio compilado, donde el CSS del colibrí va dentro del HTML.
- L5 (2026-12-28): sin desbordes a 390 y a 340 px. La API no cambia, así que la suite de base queda para la CI.
- L6: a decidir por el usuario: si a Caro también se le saca "Reservar cita" de la portada.
