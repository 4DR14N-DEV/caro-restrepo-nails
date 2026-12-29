import {
  bookingMessage,
  formatDay,
  formatDuration,
  formatPrice,
  formatTime,
  joinNames,
  whatsappLink,
  type BookingResult,
} from "@caro/shared";
import { AddToCalendar } from "./AddToCalendar";
import { Celebration } from "./Celebration";
import { PushToggle } from "./PushToggle";

interface Props {
  result: BookingResult;
  clientName: string;
}

// Cita confirmada: llega el colibrí, y se le puede avisar a Caro por WhatsApp con el mensaje ya
// escrito.
export function BookingConfirmation({ result, clientName }: Props) {
  const { appointment, caroWhatsapp } = result;
  const message = bookingMessage({ name: clientName, ...appointment });

  return (
    <section className="flex flex-col pb-6 text-center">
      <div className="silk silk-band h-130" aria-hidden="true" />
      <Celebration />
      <h1 className="text-5xl">Nos vemos pronto</h1>
      <p className="mt-2.5 text-muted">Tu cita quedó confirmada.</p>
      <div className="my-7 border-y border-edge py-5">
        <p className="font-display text-3xl leading-tight font-medium lining-nums first-letter:uppercase">
          {formatDay(appointment.date)}
        </p>
        <p className="mt-1.5 text-lg">{formatTime(appointment.time)}</p>
        <p className="mt-2 text-balance text-muted">
          {joinNames(appointment.services)}
          <br />
          {formatDuration(appointment.durationMinutes)}, {formatPrice(appointment.totalPriceCop)}
        </p>
      </div>
      <div className="flex flex-col gap-2.5">
        {caroWhatsapp && (
          <a
            href={whatsappLink(caroWhatsapp, message)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn shine"
          >
            Avisarle a Caro por WhatsApp
          </a>
        )}
        <AddToCalendar appointment={appointment} />
        <PushToggle audience="client" offer />
        <a href="/mis-citas" className="btn-text self-center">
          Ver mis citas
        </a>
      </div>
    </section>
  );
}
