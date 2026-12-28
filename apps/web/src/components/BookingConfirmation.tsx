import {
  bookingMessage,
  formatDuration,
  formatPrice,
  formatWhen,
  whatsappLink,
  type BookingResult,
} from "@caro/shared";
import { AddToCalendar } from "./AddToCalendar";
import { Celebration } from "./Celebration";
import { PushToggle } from "./PushToggle";

interface Props {
  result: BookingResult;
  clientName: string;
  // Ofrecer los avisos push (a una clienta; Caro los activa desde el inicio).
  offerPush: boolean;
}

// Cita confirmada, con el botón para avisarle a Caro por WhatsApp con el mensaje ya escrito.
export function BookingConfirmation({ result, clientName, offerPush }: Props) {
  const { appointment, caroWhatsapp } = result;
  const message = bookingMessage({ name: clientName, ...appointment });

  return (
    <section className="flex flex-col gap-4">
      <Celebration />
      <h2 className="text-center text-2xl">¡Listo! Tu cita quedó confirmada.</h2>
      <dl className="flex flex-col gap-2 rounded-xl border border-line p-4">
        <div>
          <dt className="text-sm text-muted">Día y hora</dt>
          <dd className="font-medium">{formatWhen(appointment.date, appointment.time)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Servicios</dt>
          <dd className="font-medium">{appointment.services.join(", ")}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Duración y total</dt>
          <dd className="font-medium">
            {formatDuration(appointment.durationMinutes)} · {formatPrice(appointment.totalPriceCop)}
          </dd>
        </div>
      </dl>
      {caroWhatsapp && (
        <a
          href={whatsappLink(caroWhatsapp, message)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-12 items-center justify-center rounded-xl bg-primary hover:bg-primary-hover px-6 text-base font-medium text-on-primary"
        >
          Avisar a Caro por WhatsApp
        </a>
      )}
      <AddToCalendar appointment={appointment} />
      {offerPush && <PushToggle audience="client" offer />}
      <a
        href="/mis-citas"
        className="flex h-12 items-center justify-center rounded-xl border border-line px-6 text-base font-medium text-ink"
      >
        Ver mis citas
      </a>
      <a
        href="/"
        className="flex min-h-11 items-center justify-center text-sm text-muted underline"
      >
        Volver al inicio
      </a>
    </section>
  );
}
