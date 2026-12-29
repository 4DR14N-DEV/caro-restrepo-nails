<p align="center">
  <img src="docs/assets/banner.png" alt="Caro Restrepo Nails: reservas en línea para el spa de uñas de Caro Restrepo" width="100%">
</p>

<p align="center">
  <a href="https://github.com/4DR14N-DEV/caro-restrepo-nails/actions/workflows/ci.yml"><img src="https://github.com/4DR14N-DEV/caro-restrepo-nails/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/accesibilidad-100-2f6b45?style=flat-square" alt="Accesibilidad 100 en Lighthouse">
  <img src="https://img.shields.io/badge/costo%20de%20infraestructura-%240-9a4a62?style=flat-square" alt="Costo de infraestructura $0">
  <img src="https://img.shields.io/badge/mobile-first-c9ae7e?style=flat-square" alt="Mobile first">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Astro-7-BC52EE?style=flat-square&logo=astro&logoColor=white" alt="Astro 7">
  <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 6.0">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/GSAP-3-0AE448?style=flat-square&logo=greensock&logoColor=black" alt="GSAP 3">
  <br>
  <img src="https://img.shields.io/badge/Node.js-24-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white" alt="Express 5">
  <img src="https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?style=flat-square&logo=drizzle&logoColor=black" alt="Drizzle ORM 0.45">
  <img src="https://img.shields.io/badge/Zod-4-3E67B1?style=flat-square&logo=zod&logoColor=white" alt="Zod 4">
  <img src="https://img.shields.io/badge/PostgreSQL-Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="PostgreSQL en Supabase">
  <img src="https://img.shields.io/badge/Netlify-Functions-00C7B7?style=flat-square&logo=netlify&logoColor=white" alt="Netlify Functions">
  <br>
  <img src="https://img.shields.io/badge/Vitest-5-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest 5">
  <img src="https://img.shields.io/badge/ESLint-10-4B32C3?style=flat-square&logo=eslint&logoColor=white" alt="ESLint 10">
  <img src="https://img.shields.io/badge/Prettier-3-F7B93E?style=flat-square&logo=prettier&logoColor=black" alt="Prettier 3">
  <img src="https://img.shields.io/badge/pnpm-12-F69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm 12">
</p>

# Caro Restrepo Nails

Aplicación web de reservas para el spa de uñas de Caro Restrepo. Reemplaza la agenda en papel:
las clientas ven el catálogo, reservan, cancelan y reprograman desde el celular, y Caro maneja
su agenda, su horario, sus servicios y sus clientas desde un panel propio. Cada reserva le llega
a Caro como aviso en el celular.

| Documento                             | Para qué sirve                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| [Requisitos](docs/requirements.md)    | Roles, requisitos funcionales y reglas de negocio                                   |
| [Modelo de datos](docs/data-model.md) | Tablas y garantías en la base de datos                                              |
| [Decisiones](docs/decisions.md)       | Qué se eligió en la arquitectura y el diseño, y por qué                             |
| [Entregas](odd/tasks)                 | Bitácora de cada entrega: specs, tareas y pruebas                                   |
| [Guía para Caro](docs/guia-caro.pdf)  | Paso a paso del panel, sin términos técnicos (PDF; fuente en `docs/guia-caro.html`) |

## Qué hace

**Para las clientas**

- Catálogo público de servicios con precio y duración; al elegir varios, muestra el total.
- Reserva en pocos pasos: servicios → día → hora → confirmar, con confirmación inmediata si la
  hora está libre y un botón para avisarle a Caro por WhatsApp.
- "Mis citas": cuánto falta para la próxima, las que siguen y el historial; cancelar (hasta 2 horas antes) y reprogramar (con 2 días o
  más de anticipación).
- Cuenta con celular y contraseña: cambiar la contraseña o borrar la cuenta, que se confirma
  escribiendo el celular (los datos se anonimizan, Ley 1581 de 2012).

**Para Caro**

- Agenda por día (una línea de tiempo con los huecos libres), semana y mes; marcar cada cita como
  completada, no asistió o cancelada, cada estado con su color. La que está en curso se va pintando
  como una uña hasta la hora en que termina.
- Crear, editar y mover citas a nombre de una clienta, eligiendo entre las horas libres del día.
- Bloquear días o franjas, programar descansos, abrir más temprano y cerrar más tarde.
- Horario base, margen entre citas y reglas de reserva, cancelación y reprogramación.
- Servicios (crear, editar, mostrar u ocultar) y clientas (buscar, ver su próxima cita, agendarle y
  generar una contraseña nueva para enviársela por WhatsApp).
- Avisos push en el celular cuando una clienta reserva, cancela o reprograma, y recordatorios
  por WhatsApp con el mensaje ya escrito.

**El sistema**

- Domingos y festivos de Colombia bloqueados automáticamente.
- La base de datos impide que dos citas se superpongan, incluido el margen entre ellas.
- Tema claro (acento vino) y oscuro (acento frambuesa); sigue al celular y se puede elegir.
- Portada con un velo que ondula y suelta destellos dorados (WebGL, sin librerías) y el letrero animado con GSAP. Con "reducir movimiento", todo queda quieto.

## Tecnologías

| Capa       | Tecnología                                                                | Por qué                                                                                     |
| ---------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Sitio      | Astro 7 + React 19 en islas, Tailwind CSS 4                               | Páginas estáticas que cargan rápido; React solo donde hay interacción                       |
| Animación  | GSAP 3 (con DrawSVG)                                                      | El letrero se "escribe" a mano y el colibrí entra volando; se descarga solo cuando se anima |
| API        | Express 5 sobre Netlify Functions (`serverless-http`)                     | Una app de Express independiente de la plataforma (`createApp()`)                           |
| Datos      | PostgreSQL en Supabase, Drizzle ORM, migraciones versionadas              | Restricciones en la base (superposición, unicidad) y SQL tipado                             |
| Validación | Zod 4, compartido entre la API y la web (`@caro/shared`)                  | Las mismas reglas y mensajes en el formulario y en el servidor                              |
| Seguridad  | Argon2id, sesiones en Postgres con cookie `httpOnly`, límites de intentos | Contraseñas y sesiones según OWASP                                                          |
| Avisos     | Web Push (VAPID) con `web-push`, enlaces `wa.me`                          | Notificaciones gratis, sin la API paga de WhatsApp                                          |
| Calidad    | Vitest, ESLint, Prettier, TypeScript estricto, GitHub Actions             | Cada PR pasa formato, lint, tipos, tests y build                                            |

## Arquitectura

```
caro-restrepo-nails/
├── apps/
│   ├── web/          Astro + React + Tailwind → sitio estático en Netlify
│   └── api/          Express + Drizzle → una función de Netlify (/api/*)
│       └── netlify/functions/
│           ├── api.ts             toda la API
│           ├── keepalive.ts       consulta programada para que Supabase no se pause
│           └── recordatorios.ts   recordatorio diario de las citas de mañana
├── packages/
│   └── shared/       esquemas de Zod, textos y reglas que usan la API y la web
└── docs/             requisitos, modelo de datos y decisiones
```

En producción, Netlify sirve el sitio y redirige `/api/*` a la función de Express, que se
conecta a Postgres en Supabase por el pooler. Todo corre en los planes gratis (RNF05).

## Desarrollo local

**Necesitás:** Node 24 (`.nvmrc`), pnpm (el único gestor de paquetes del proyecto) y Docker para
el Postgres local.

```sh
pnpm install
cp .env.example .env
docker compose up -d --wait

# Base de datos local
cd apps/api
DATABASE_URL=postgres://caro:caro@localhost:5433/caro pnpm db:migrate
DATABASE_URL=postgres://caro:caro@localhost:5433/caro pnpm db:seed

# Cuenta admin de Caro (pide nombre, celular y contraseña; la contraseña no se muestra)
DATABASE_URL=postgres://caro:caro@localhost:5433/caro pnpm db:create-admin
```

Después, la API y la web en dos terminales. La web reenvía `/api` a la API local, igual que
Netlify en producción:

```sh
DATABASE_URL=postgres://caro:caro@localhost:5433/caro pnpm --filter @caro/api dev
pnpm --filter @caro/web dev   # http://127.0.0.1:4321
```

### Comandos

| Comando                                   | Qué hace                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| `pnpm --filter @caro/api dev`             | API local en `http://localhost:3000` (requiere `DATABASE_URL`)                   |
| `pnpm --filter @caro/web dev`             | Sitio local con Astro; reenvía `/api` a la API local                             |
| `pnpm lint` / `pnpm format:check`         | ESLint y Prettier                                                                |
| `pnpm typecheck`                          | Chequeo de tipos de todo el monorepo                                             |
| `pnpm test`                               | Tests unitarios y de HTTP                                                        |
| `pnpm test:db`                            | Tests de integración contra Postgres (requiere `TEST_DATABASE_URL`)              |
| `pnpm --filter @caro/api db:generate`     | Genera una migración a partir de `src/db/schema.ts`                              |
| `pnpm --filter @caro/api db:create-admin` | Crea la cuenta admin de Caro o le cambia la contraseña (requiere `DATABASE_URL`) |
| `pnpm --filter @caro/api push:keys`       | Genera las claves VAPID de los avisos push                                       |

## Páginas

| Página               | Quién     | Qué hace                                                                                                                                                                 |
| -------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                  | Pública   | Portada con el letrero animado. Según quién entra: reservar e ingresar; la próxima cita de la clienta; o el día de Caro y su panel, sin reservar                         |
| `/servicios`         | Pública   | Catálogo con precio y duración; al elegir varios muestra el total y sigue a reservar con ellos                                                                           |
| `/reservar`          | Clientas  | En tres pasos: servicios, día (calendario) y hora; confirma, y después ofrece avisar a Caro, el calendario y los avisos. `?servicios=id1,id2` llega con esos ya elegidos |
| `/mis-citas`         | Clientas  | Cuánto falta para la próxima cita, las que siguen, las novedades y el historial; cancelar y reprogramar                                                                  |
| `/mi-cuenta`         | Clientas  | Avisos de este dispositivo, contraseña, política de datos, salir y borrar la cuenta                                                                                      |
| `/registro`          | Pública   | Crear cuenta con celular y contraseña; vuelve a `next` si es una ruta interna                                                                                            |
| `/ingreso`           | Pública   | Ingresar; vuelve a `next` si es una ruta interna                                                                                                                         |
| `/politica-de-datos` | Pública   | Política de tratamiento de datos (Ley 1581 de 2012)                                                                                                                      |
| `/admin/agenda`      | Solo Caro | Agenda por día, semana y mes, estados, bloqueos, descansos y recordatorios. `?dia=AAAA-MM-DD` abre ese día; `?nueva=1` y `?clienta=id`, una cita nueva                   |
| `/admin/servicios`   | Solo Caro | Crear, editar, mostrar y ocultar servicios                                                                                                                               |
| `/admin/horario`     | Solo Caro | Horario de lunes a sábado, margen y reglas; avisa las citas que quedan fuera del nuevo horario                                                                           |
| `/admin/clientas`    | Solo Caro | Clientas con su próxima cita y, en la ficha, escribirle, llamarla, agendarle o generar una contraseña nueva                                                              |
| `/admin/cuenta`      | Solo Caro | Avisos de este dispositivo, contraseña, política de datos y salir, dentro del panel                                                                                      |

Sin sesión, las páginas privadas llevan a `/ingreso?next=…`; la API responde 401 sin sesión y 403
si la cuenta no es de Caro.

## Producción

### Variables de entorno en Netlify

| Variable            | Valor                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | Pooler de Supabase en **modo transacción** (puerto `6543`): cada función abre su conexión |
| `VAPID_PUBLIC_KEY`  | De `pnpm --filter @caro/api push:keys`                                                    |
| `VAPID_PRIVATE_KEY` | De `pnpm --filter @caro/api push:keys` (marcala como secreta)                             |
| `VAPID_SUBJECT`     | `mailto:` seguido de un correo de contacto, sin espacios                                  |
| `SPA_ADDRESS`       | Dirección del spa, para el evento de calendario de cada cita                              |

`SPA_ADDRESS` va solo en Netlify: el repositorio es público y la dirección la ve únicamente quien
tiene una cita. Sin ella, el evento se crea igual, sin lugar.

Sin las tres VAPID no se envían avisos push; las clientas igual ven sus novedades en la app. Si se
cambian las claves, Caro y las clientas vuelven a activar los avisos en cada dispositivo. Las migraciones y los comandos (`db:migrate`, `db:seed`,
`db:create-admin`) se corren desde tu máquina con el pooler en **modo sesión** (puerto `5432`).

La API y los scripts cifran siempre la conexión con una base que no esté en la misma máquina, lo
pida o no `DATABASE_URL`. `db:migrate` usa la conexión de Drizzle: su dirección tiene que terminar
en `?sslmode=no-verify` (cifra sin comprobar el certificado, que Supabase firma por su cuenta).

### Supabase no se pausa

El plan gratis de Supabase pausa los proyectos con poca actividad durante una semana. La función
programada `keepalive` consulta la base **cada 6 horas** (horario UTC) y solo corre en el deploy
publicado. Para comprobarla: Netlify → Logs → Functions → `keepalive` debe mostrar
`Base activa: N servicios.` Si Supabase igual manda el correo de aviso, entrá al panel de
Supabase y el proyecto se reactiva.

### Recordatorios de citas

La función programada `recordatorios` corre todos los días a las **10:00 a. m. en Bogotá** (15:00 UTC,
en `netlify.toml`), solo en el deploy publicado. A cada clienta con cita al día siguiente le guarda
una novedad y, si activó los avisos, le envía el push. Correrla dos veces no repite nada. Para
comprobarla: Netlify → Logs → Functions → `recordatorios` debe mostrar
`Recordatorios: N para mañana.` También borra las novedades de más de 90 días.

Una función programada que importe `@caro/shared` va en formato `handler`, con el horario en
`netlify.toml`: en el formato `export default`, Netlify no encuentra ese paquete.

### Errores falsos en los registros de Supabase

Con la Data API apagada (así tiene que quedar: la app no la usa), Supabase registra cada 32 segundos
`schema "pg_pgrst_no_exposed_schemas" does not exist`. No afecta a la app, pero tapa los errores
reales. Se evita una sola vez, en el SQL Editor, con la
[solución oficial](https://supabase.com/docs/guides/troubleshooting/schema-pg_pgrst_no_exposed_schemas-does-not-exist):

```sql
create schema pgrst_no_exposed_schemas;
alter role authenticator set pgrst.db_schemas = 'pgrst_no_exposed_schemas';
notify pgrst;
```

### Respaldo y restauración

El plan gratis no ofrece respaldos descargables, así que se hacen a mano: **una vez al mes y antes
de cada migración**. Los hace el rol `respaldo`, que solo puede leer y tiene clave propia: no hace
falta la contraseña de `postgres`. Se crea una vez, en el SQL Editor:

```sql
create role respaldo with login bypassrls connection limit 3 password '…';
grant usage on schema public, drizzle to respaldo;
grant select on all tables in schema public, drizzle to respaldo;
grant select on all sequences in schema public, drizzle to respaldo;
alter default privileges in schema public, drizzle grant select on tables to respaldo;
alter default privileges in schema public, drizzle grant select on sequences to respaldo;
```

Una restauración vuelve a crear las tablas sin estos permisos: después de restaurar hay que correr
de nuevo las cinco últimas líneas.

La clave se guarda en un archivo `.clave` con permisos `600`, en la carpeta de los respaldos y en
el formato de [pgpass](https://www.postgresql.org/docs/current/libpq-pgpass.html). `HOST` es el del
modo sesión (Supabase → Connect → Session pooler) y `REF`, el identificador del proyecto. La imagen
de Postgres lleva la misma versión mayor que muestra Supabase (Project Settings → Infrastructure):

```sh
# Respaldo (queda en la carpeta actual)
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/backup" \
  -e PGPASSFILE=/backup/.clave -e PGSSLMODE=require postgres:17 \
  pg_dump --no-password -h HOST -p 5432 -U respaldo.REF -d postgres \
  --schema=public --schema=drizzle --no-owner --no-privileges \
  -Fc -f "/backup/caro-$(date +%F).dump"

# Comprobación: lee el archivo entero. Tiene que decir 12 (11 tablas y el registro de
# migraciones) y no mostrar ningún error; si muestra uno, el archivo está cortado
docker run --rm -v "$PWD:/backup" postgres:17 \
  pg_restore -f - "/backup/caro-AAAA-MM-DD.dump" | grep -c "^COPY "

# Restauración (reemplaza las tablas de la base de destino)
docker run --rm -it -v "$PWD:/backup" postgres:17 \
  pg_restore -d "postgresql://postgres.REF@HOST:5432/postgres?sslmode=require" --clean --if-exists \
  --no-owner "/backup/caro-AAAA-MM-DD.dump"
```

Si el respaldo termina con un error, el archivo puede quedar a medias: se borra y se repite. Restaurar
sí pide la contraseña de `postgres`, la dueña de las tablas: `respaldo` solo puede leer.

`PGSSLMODE=require` no es opcional: sin él, una clave equivocada se intenta dos veces, y con dos
fallos seguidos Supabase bloquea la IP durante 30 minutos.

> [!IMPORTANT]
> El respaldo tiene nombres y celulares de clientas (Ley 1581): va fuera del repositorio, en un
> lugar privado y con una copia en otro equipo. Los viejos que ya no hagan falta se borran.

### Dominio propio (opcional)

1. Comprar el dominio (por ejemplo, en un registrador `.co`).
2. Netlify → Domain management → **Add a domain** y seguir los pasos para apuntar el DNS.
3. Netlify emite el certificado HTTPS solo. Los avisos push siguen funcionando, pero Caro tiene
   que activarlos de nuevo en la dirección nueva.
4. Cambiar `site` en `apps/web/astro.config.mjs`: arma la dirección de la imagen que se ve al
   compartir un enlace.

## Lista de lanzamiento

- [ ] Variables de entorno cargadas en Netlify (`DATABASE_URL` y las tres VAPID).
- [ ] Servicios, precios, duraciones, horario y reglas revisados y confirmados por Caro.
- [ ] Datos de prueba borrados de Supabase (cuentas y citas de prueba).
- [ ] Cuenta de Caro con su contraseña propia (`db:create-admin` también la cambia).
- [ ] Página instalada en la pantalla de inicio del celular de Caro y avisos activados.
- [ ] Política de datos revisada y aprobada por Caro (hoy es un borrador).
- [ ] Primer respaldo hecho y guardado en un lugar privado.
- [ ] Al otro día del lanzamiento: `keepalive` corrió en Netlify.

## Calidad

- **CI** en cada PR y en cada push a `main`: formato, lint, tipos, tests (unitarios, de HTTP y de
  integración contra Postgres) y build.
- **Accesibilidad:** Lighthouse 100 en las 11 páginas de entonces, en tema claro y oscuro (entrega 14),
  y axe sin fallas en las 12 actuales y en cada paso de la reserva (entrega 22):
  contraste, etiquetas, botones de al menos 44 px y errores que se anuncian a los lectores de
  pantalla.
- **Rendimiento:** páginas estáticas, fuentes alojadas en el sitio, JavaScript solo en las islas
  y datos de la API pedidos apenas llega el HTML.

## Convenciones

- Código e identificadores en inglés; comentarios, documentación e interfaz en español.
- Conventional Commits (`feat:`, `fix:`, `docs:`…), una rama por funcionalidad y PR hacia `main`.
- Dinero en pesos colombianos como enteros; fechas `timestamptz`, mostradas en America/Bogota.
- Test primero en el motor de disponibilidad y en las reglas de negocio.

## Licencia

Software propietario. © 2026 Adrian Restrepo ([4DR14N-DEV](https://github.com/4DR14N-DEV)).
Todos los derechos reservados: no se permite usarlo, copiarlo, modificarlo ni distribuirlo sin
autorización por escrito. Ver [LICENSE](LICENSE).
