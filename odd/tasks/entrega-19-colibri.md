Objetivo: entrega 19 de Caro Restrepo Nails: colibrí nuevo (dibujo y vuelo), ícono y apertura de la app sin el cuadro negro, e imagen al compartir el enlace.
Rama: `feat/entrega-19-colibri` (desde `main` c108e01) · Estrategia de entrega: ask-on-risk · Runner de tests: Vitest (pnpm). Bocetos: lienzo privado https://claude.ai/artifact/EnaCJbKgTW5gso7cJDHyfs.

## Specs

- S1 — Dibujo (plan 19.1, 19.2): "Redibujar el colibrí: cuerpo con degradé champaña a rosa, destello fucsia en la garganta, dos alas con plumas y cola." Elegido: "C · Esmalte realista" (cada pluma del ala es una uña esmaltada). Usuario: "El C está bien, pero demosle un toque realistico a ver que tal" y "vamos con la realista".
- S2 — El letrero no cambia. Usuario: "quiero mejorar la animación del colibrí; la del letrero no, así esta perfecto, pero el colibrí si puede mejorar mucho, en cuanto a animación y renderizado final."
- S3 — Vuelo (plan 19.3): "Animación: entra en curva, frena, flota junto a la última letra como ante una flor y se posa. Después, un aleteo suave cada tanto." Usa GSAP, que ya está, y respeta "reducir movimiento".
- S4 — Ícono y apertura (plan 19.4). Usuario: "Cuando un usuario instala la app en su celular o PC, el logo del colibrí se abre dentro de un cuadro negro […] eliminemos ese cuadro, que aparezca el colibrí bien." y "al abrir la app, solo debe salir el colibrí". Mismo crema que el fondo de apertura, también en modo oscuro.
- S5 — Al compartir (plan 19.5): "Imagen de vista previa al compartir el enlace por WhatsApp."
- S6 — Apps ya instaladas (plan 19.6): "Android puede tardar en cambiar el ícono y en iPhone hay que reinstalar." Se le explica a Caro.
- S7 — App en uso (plan 23): nada se publica sin visto bueno; en los previews solo se mira.

## Tasks

- T1 · S1, S2 · inline · hecha · `feat(web): redraw the hummingbird and its flight`
- T2 · S2, S3 · inline · hecha · mismo commit que T1 (el vuelo mueve las alas del dibujo)
- T3 · S4, S6 · inline · pendiente
- T4 · S5 · inline · pendiente

Ruta: todo inline (las tareas comparten el dibujo). Riesgo previsto: ítem 6 (ningún test atrapa un error visual): se revisa con capturas y con la prueba del usuario en el preview.

## Log

- L1 (2026-12-28, usuario): "Cuando un usuario instala la app en su celular o PC, el logo del colibrí se abre dentro de un cuadro negro, si se abriera en modo oscuro esto pasaría desapercibido, pero como se abre en modo claro ahí mismo se nota. eliminemos ese cuadro, que aparezca el colibrí bien. […] Igual también quiero mejorar la animación del colibrí; la del letrero no, así esta perfecto, pero el colibrí si puede mejorar mucho, en cuanto a animación y renderizado final."
- L2 (2026-12-28): Tres bocetos (A Joya, B Trazo, C Esmalte) con el letrero real, el ícono y la apertura. Usuario: "El C está bien, pero demosle un toque realistico a ver que tal. Y cal abrir la app, solo debe salir el colibrí" → versión realista. Usuario: "vamos con la realista".
- L3: T1 y T2. (S1) `src/assets/hummingbird.svg`: 289 trazos, 11 KB comprimido; 29 colores cambian con el tema por variables CSS (un test comprueba que ninguna falte). (S2) El letrero queda igual: el colibrí sale del SVG del letrero y pasa a `Hummingbird.astro`, encima. (S3) `src/lib/bird-flight.ts`: 3,6 s desde que el nombre está escrito; alas a 0,05 s por batido con estela, frena abriendo la cola, acerca el pico dos veces a la "o" y se posa. El reposo (flotar y un aleteo cada 8 s) es solo CSS: en las visitas siguientes no se baja GSAP. Con "reducir movimiento" queda quieto. RED: módulo y componente inexistentes; GREEN: 11 tests. Revisión visual cuadro por cuadro en claro y oscuro, celular y computador: se corrigió un ensanche de la página durante la entrada (512 px en una pantalla de 390) y la posición ante la letra. La portada pasa de 10,6 a 22 KB comprimida.
