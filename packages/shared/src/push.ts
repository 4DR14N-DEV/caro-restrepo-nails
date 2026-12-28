import { z } from "zod";
import { formatWhen, joinNames } from "./booking.js";

// Avisos push para Caro (RF18), compartido por la API y la web.

// Claves de la suscripción en base64url, como las entrega el navegador.
const keySchema = z
  .string()
  .min(1)
  .max(256)
  .regex(/^[A-Za-z0-9_-]+=*$/);

// Lo que devuelve `PushSubscription.toJSON()` en el navegador. Solo https: la API le
// envía los avisos a esa dirección.
export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: keySchema, auth: keySchema }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const pushEndpointSchema = z.object({
  endpoint: z.string().min(1).max(2048),
});

// Clave pública VAPID para suscribirse; null si el servidor no tiene claves configuradas.
export interface PushKey {
  publicKey: string | null;
}

// Lo que el service worker recibe en cada aviso: título, texto y la página que abre.
export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

// Lo que hizo una clienta con una cita, para avisarle a Caro (RF18). `date` y `time` son la
// fecha y hora en Bogotá de la cita (la nueva, si se reprogramó).
export type AppointmentNotice = {
  clientName: string;
  services: readonly string[];
  date: string;
  time: string;
} & (
  { kind: "booked" | "cancelled" } | { kind: "rescheduled"; from: { date: string; time: string } }
);

const NOTICE_TITLES = {
  booked: "Nueva cita",
  cancelled: "Cita cancelada",
  rescheduled: "Cita reprogramada",
} as const;

// "Nueva cita" · "{nombre}, {servicios}, {día} a las {hora}"; al tocarlo abre la agenda en
// el día de la cita.
export function appointmentNoticePayload(notice: AppointmentNotice): PushPayload {
  const when =
    notice.kind === "rescheduled"
      ? `del ${formatWhen(notice.from.date, notice.from.time)} al ${formatWhen(notice.date, notice.time)}`
      : formatWhen(notice.date, notice.time);
  return {
    title: NOTICE_TITLES[notice.kind],
    body: `${notice.clientName}, ${joinNames(notice.services)}, ${when}`,
    url: `/admin/agenda?dia=${notice.date}`,
  };
}

// Novedades de una clienta (RF24): lo que hizo Caro con su cita, el recordatorio y lo que pasó con
// su cuenta. `date` y `time` son los de la cita al momento de la novedad, en Bogotá.
export type AppointmentNoticeKind = "booked" | "moved" | "changed" | "cancelled" | "reminder";
export type AccountNoticeKind = "password_reset" | "password_changed";
export type ClientNoticeEvent =
  { kind: AppointmentNoticeKind; date: string; time: string } | { kind: AccountNoticeKind };

// El texto de una novedad, igual en el aviso push y en la lista. Lleva día y hora, pero no los
// servicios ni el precio, porque un aviso se ve con el celular bloqueado. Dice la fecha completa,
// nunca "mañana": se puede leer otro día. La hora ya termina en punto ("p. m.").
export function clientNoticeText(notice: ClientNoticeEvent): { title: string; body: string } {
  switch (notice.kind) {
    case "password_reset":
      return {
        title: "Caro te dio una contraseña nueva",
        body: "Si no se la pediste, escríbele.",
      };
    case "password_changed":
      return { title: "Tu contraseña cambió", body: "Si no fuiste tú, escríbele a Caro." };
  }
  const when = formatWhen(notice.date, notice.time);
  switch (notice.kind) {
    case "booked":
      return { title: "Caro te agendó una cita", body: `Es el ${when}` };
    case "moved":
      return { title: "Caro movió tu cita", body: `Ahora es el ${when}` };
    case "changed":
      return {
        title: "Caro cambió los servicios de tu cita",
        body: `Es el ${when} Mira el detalle en «Mis citas».`,
      };
    case "cancelled":
      return {
        title: "Caro canceló tu cita",
        body: `Era el ${when} Escríbele para buscar otro horario.`,
      };
    case "reminder":
      return { title: "Recordatorio de tu cita con Caro", body: `Es el ${when}` };
  }
}

export function clientNoticePayload(notice: ClientNoticeEvent): PushPayload {
  return { ...clientNoticeText(notice), url: "/mis-citas" };
}
