# Rediseño visual (entregas 24 a 27)

Objetivo: programar el rediseño completo aprobado en el lienzo de bocetos (62 tableros, https://claude.ai/artifact/Ht6fqKre1kEkhmav2JVNug, versión 1798503447-a52a) y revisarlo en localhost.
Rama: `feat/rediseno` (desde `feat/entrega-22-visual` bfd0d74, ya mergeada; esta, sin subir) · Estrategia de entrega: exception-ok (un solo PR) · Runner de tests: Vitest (pnpm).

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

- S11 — Velo (usuario, 2026-12-29): "una especie de animación tipo overlay con una especie de velo que se moviera soltando destellos dorados sutiles", "en ambos temas".
- S12 — Botones: "se ven estáticos y no parece que se pudieran cliquear"; al pasar el mouse "debería tener alguna especie de reacción" y en reposo "brillar sutilmente", "armonioso con el resto de elementos". "'Reservar cita' queda perfecto pero el resto de botones no hacen armonía con el". "el underline no me gusta".
- S13 — Portada: "'Un rato para ti' deberiá ser 'Un espacio para ti'", en una línea o en dos sin que "ti" quede suelto; debajo, "una invitación, un hook". "mucho espacio entre elementos hacia abajo" en tablet y celular: más compacto. El aviso de la próxima cita de la clienta: "evaluemos este caso según nos convenga".
- S14 — Pie: "demasiado grande y debería ir centrado"; "el derechos reservado debe ir de último".
- S15 — Tipografía: "se ve muy hecho por IA", "le falta elegancia y encajar mas con el público objetivo".
- S16 — Uñas: "no parece tanto una uña, parece un labial"; "debería tener el dedo, no completo, pero si al menos media falanje haciá arriba"; en todos los lugares donde aparece.
- S17 — Cuenta: "'Solo te pedimos tu nombre y tu celular' no es correcta"; "no pongamos 'Ver' pon el típico ojito"; "'Borrar mi cuenta' debería estar en rojo" y confirmarse "tipeando el numero de celular".
- S18 — Política: "recuerda actualizarla con lo que tenemos"; "aspecto tipo pergamino viejo con la letra elegante", "toque femenino" y "un tipo de sello en rojo carmesí con el logo de Caro".
- S19 — Saludo según la hora, para Caro y las clientas: "buenos dias", "hola madrugadora", "buenas tardes", "buenas noches", "¿trasnochando hoy caro?" "(esto puede ser después de las 10 PM)".
- S20 — Agenda: completada en "verde pastel"; cancelada "como rojo" "claro que como es cancelada no tendría sentido que lo vea en su línea de tiempo"; pendiente, "ese rosado claro"; sin marcar, "un gris claro"; en curso, "que se vaya pintando poco a poco según lo que se tarde la cita". Flechas "mas dicientes".
- S21 — Tema oscuro: "sería mejor replantearlo porque se ve feo", "la info no se ve clara", "el nude sobre la uña negra no se ve lindo/fino"; "no aparece la card de próxima cita".
- S22 — Reserva: "Confirmar reserva" con la animación de la portada; la cita confirmada, "un toque mas llamativo".
- S23 — Panel en el celular: "el logo de Caro restrepo nails" y "al extremo opuesto el icono para cambiar de tema"; en el menú de abajo, "mi cuenta con su respectivo logo".
- S24 — Tercera revisión (usuario, 2026-12-29): "En la portada dejemos unicamente 'Un espacio para ti' sin la frase de abajo." Uñas: "la uña no me gustó, dejemos la anterior, en todos los sitios donde corresponda. o te voy a dejar fotos de algunas manos con las uñas hechas [...] para ver si se puede perfeccionar ese dedo (se ve muy chueco, muy muñeco)", "lo que veas mas viable y lo que permitan tus capacidades".
- S25 — Antes de subir (usuario, 2026-12-29): "dale con un solo PR. Pero me gustaría que revisaras código basura primero y código que ya no se use; limpieza como tal antes de subir".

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
- T12 · S15, S16, S18 · letra nueva, uñas con dedo y sello (imágenes) · inline · hecha (f683682)
- T13 · S12, S21 · botones y tema oscuro · inline · hecha (f683682)
- T14 · S11, S13, S14, S19 · velo, portada, saludos y pie · inline · hecha (f683682, 5e6d6f0)
- T15 · S17, S18 · cuenta, ojito, borrar con el celular y política en pergamino · inline · hecha (380932e)
- T16 · S22, S16 · reserva, confirmación y Mis citas · inline · hecha (08f589b, f683682)
- T17 · S23, S20 · encabezado y menú del panel, estados de la cita, cita en curso y flechas · inline · hecha (8b9a764, 380932e)
- T18 · S10 · accesibilidad, clics y tamaños en claro y oscuro; guía y documentos · inline · hecha (317d9cd)
- T19 · S24 · portada sin la frase; dedo nuevo en todos lados; nombre legible en la cita en curso y huecos que no tapan · inline · hecha (caf12ca, f769d83; RED: 3 tests → GREEN)
- T20 · S25 · limpieza de código sin uso y repetido · inline · hecha (28f3eb5, 3855854)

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
- L13 (2026-12-29, usuario, segunda revisión en localhost): lo citado en S11 a S23. Lo que aprueba: "El saludo está excelente", 'Ver mi agenda', la agenda del día ("se ve perfecto"), semana y mes ("perfecto"), Clientas, Servicios y Horario ("perfecto"), 'Reservar cita', "el step by step", la animación de la cita confirmada, "Mis citas es la sección que mas me gusta, la card esta muy bien lograda", "Como se reserva". Revisó sobre todo en modo claro.
- L14 (2026-12-29): decisiones de la segunda ronda, a confirmar por el usuario. Las canceladas no van en la línea de tiempo del día: liberan su hora, y dibujarlas taparía un hueco que se puede ofrecer; se ven en rojo con "Ver canceladas". En la línea de tiempo, el rojo es "No asistió". El aviso de la portada de la clienta queda en una frase corta que lleva a "Mis citas" ("Tu cita es mañana"): invita a entrar en vez de reemplazarla. El oscuro pasa de nude a frambuesa.
- L15 (2026-12-29): el texto de la política describe lo que hace la app (qué se guarda, 90 días de novedades, sesión de 30 días, Netlify, Supabase, copias de respaldo). Lo tiene que revisar Caro.
- L16 (2026-12-29): verificación: web 298, shared 77, api 50 y base 345 tests en verde (uno de la base superó los 5 s con todas las suites corriendo a la vez; solo, pasa); tipos, lint y formato limpios; compilan el sitio y cada commit por separado. axe, clics reales y ancho: 0 fallas en 45 pantallas a 390 en claro y 44 a 1280 en oscuro; antes del último retoque, también a 820 en claro y 340 en oscuro. Riesgo nativo: medio, sin revisión pendiente (`under_budget`).
- L17: pendiente del usuario: revisar la segunda ronda en localhost, el texto de la política con Caro, las fotos de Caro y cómo dividir los PR. Nada está subido.
- L18 (2026-12-29, usuario, tercera revisión): lo citado en S24. "Clienta: todo super, unicamente lo de las uñas." "Caro: Todo perfecto, mismas observaciones que clienta. (las uñas)".
- L19 (2026-12-29): se eligió perfeccionar el dedo en vez de volver a la uña suelta. Medido en las fotos del usuario: el dedo real mide 1,6 uñas de ancho en la cutícula; el anterior, 1,16, y por eso parecía un muñeco. Las fotos son de internet: sirvieron de referencia y no están en el sitio. En las tarjetas, la uña lleva un diseño crema con filo dorado, igual en los dos temas, y el dedo entra por el borde, así no termina en el aire ni pisa el texto. El mes de la invitación va debajo del día: "septiembre" pisaba la uña.
- L20 (2026-12-29): dos defectos encontrados al revisar, ya corregidos. El nombre de la cita en curso no se leía mientras la ola del esmalte pasaba por él. Y al marcar "No asistió" antes de la hora de salida, el hueco liberado tapaba esa cita: ahora la cita se acorta y el hueco sigue después.
- L21 (2026-12-29): verificación: web 301 tests en verde; tipos, lint, formato y build limpios (API y shared sin cambios). axe, clics reales y ancho: 0 fallas en 179 pantallas (390 y 820 en claro, 340 y 1280 en oscuro).
- L22 (2026-12-29, usuario): "asi esta perfecto". Aprobado el rediseño completo, con las uñas nuevas. Sigue: revisar el texto de la política con Caro, decidir cómo dividir los PR y subir. La entrega 22 ya está mergeada en GitHub (PR #23): falta solo `feat/rediseno`, 18 commits y unas 9.300 líneas nuevas sobre `origin/main`.
- L23 (2026-12-29, usuario): Caro ya aprobó el texto de la política. Sus fotos quedan para la próxima actualización del sitio. Cómo dividir los PR se decide al retomar: es lo único pendiente.
- L24 (2026-12-29, usuario): un solo PR para todo el rediseño (`exception-ok`): partido, cada merge publicaría el sitio a medias, y las rondas se pisan entre sí. Antes, la limpieza de S25.
- L25 (2026-12-29): limpieza. Se buscaron archivos, dependencias, exports, props, íconos, clases, variables, imágenes, campos de la API y bloques repetidos (0,6 % del código). Salieron la ayuda de `NumberStepper`, cuatro tipos de `auth.ts`, dos colores y siete `export`; se unificaron el enlace a ingresar (`loginUrl`), las iniciales de los días, `capital` y el paso de hora a minutos. Nada cambia a la vista y la API no se tocó. Verificación: web 302, shared 77, api 50 y base 345 tests en verde; formato, lint, tipos y build limpios.
- L26 (2026-12-29): revisión nativa de la limpieza (28f3eb5 y 43827eb), con el consentimiento del usuario: aprobada, sin fallas; una sugerencia, dos comentarios sueltos, ya quitados (3855854). La rama entera supera lo que el revisor puede leer de una vez (`lens_context_budget_exceeded`): el resto del rediseño, de riesgo medio, no pasó por él.
