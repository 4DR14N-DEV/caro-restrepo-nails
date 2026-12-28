import express, { type ErrorRequestHandler, type Express } from "express";
import { requireAdmin } from "./auth/require-admin.js";
import { requireUser } from "./auth/require-user.js";
import { authRouter, type ClientIp } from "./auth/routes.js";
import { adminAgendaRouter, adminAppointmentsRouter } from "./booking/admin-agenda-routes.js";
import { adminBookingRouter } from "./booking/admin-booking-routes.js";
import { adminClientsRouter } from "./clients/admin-routes.js";
import { adminExceptionsRouter } from "./booking/admin-exceptions-routes.js";
import { adminScheduleRouter } from "./booking/admin-schedule-routes.js";
import { appointmentsRouter } from "./booking/appointments-routes.js";
import { bookingRouter } from "./booking/routes.js";
import type { Database } from "./db/client.js";
import { noticesRouter } from "./notices/routes.js";
import { pushRouter } from "./push/routes.js";
import { adminNotifier, clientNotifier } from "./push/notify.js";
import type { PushService } from "./push/sender.js";
import { adminServicesRouter } from "./services/admin-routes.js";
import { servicesRouter } from "./services/routes.js";

export interface AppDependencies {
  db: Database;
  // Cómo obtener la IP de la clienta. Depende de la plataforma (en Netlify viene en una
  // cabecera); por defecto, la dirección de la conexión.
  clientIp?: ClientIp;
  // Reloj de la app; los tests lo fijan para que la ventana de reserva sea predecible.
  now?: () => Date;
  // Avisos push para Caro (RF18) y para las clientas (RF24). Sin él (desarrollo, tests) no se envía ningún aviso.
  push?: PushService | null;
  // Dirección del spa para el evento de calendario. Es un dato privado (el repositorio es
  // público): llega por variable de entorno y solo sale en las citas de cada clienta.
  address?: string | null;
}

const socketAddress: ClientIp = (req) => req.socket.remoteAddress;

// Construye la aplicación Express sin atarla a ninguna plataforma.
// El servidor local y el adaptador de Netlify solo la envuelven.
export function createApp({
  db,
  clientIp = socketAddress,
  now = () => new Date(),
  push = null,
  address = null,
}: AppDependencies): Express {
  const app = express();
  const notifyAdmins = adminNotifier(db, push);
  const notifyClients = clientNotifier(db, push);

  app.disable("x-powered-by");
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/auth", authRouter(db, clientIp, now, notifyAdmins, notifyClients));
  app.use("/api/services", servicesRouter(db));
  app.use("/api/admin/services", adminServicesRouter(db));
  app.use("/api/admin/agenda", adminAgendaRouter(db, now));
  app.use("/api/admin/appointments", adminAppointmentsRouter(db, now, notifyClients));
  app.use("/api/admin/exceptions", adminExceptionsRouter(db, now));
  app.use("/api/admin/schedule", adminScheduleRouter(db, now));
  app.use("/api/admin/appointments", adminBookingRouter(db, now, notifyClients));
  app.use("/api/admin/clients", adminClientsRouter(db, now, notifyClients));
  // La dirección vieja, para las páginas de Caro que quedaron abiertas de antes.
  app.use("/api/admin/push", pushRouter(db, push, requireAdmin(db)));
  app.use("/api/push", pushRouter(db, push, requireUser(db)));
  app.use("/api/notices", noticesRouter(db, now));
  app.use("/api/booking", bookingRouter(db, now));
  app.use("/api/appointments", appointmentsRouter(db, now, notifyAdmins, address));

  app.use((_req, res) => {
    res.status(404).json({ error: "not_found" });
  });

  // Errores siempre en JSON y sin detalles internos.
  // Express reconoce el manejador de errores por sus 4 parámetros: `_next` es obligatorio.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      res.status(400).json({ error: "invalid_json" });
      return;
    }
    if (error?.type === "entity.too.large") {
      res.status(413).json({ error: "payload_too_large" });
      return;
    }
    console.error(error);
    res.status(500).json({ error: "internal_error" });
  };
  app.use(errorHandler);

  return app;
}
