import {
  bookingMessage,
  dateParts,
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
import { Veil } from "./Veil";

interface Props {
  result: BookingResult;
  clientName: string;
}

// Cita confirmada: llega el colibrí y deja una invitación con el día en grande. Se le puede avisar a
// Caro por WhatsApp con el mensaje ya escrito.
export function BookingConfirmation({ result, clientName }: Props) {
  const { appointment, caroWhatsapp } = result;
  const message = bookingMessage({ name: clientName, ...appointment });
  const { weekday, day, month } = dateParts(appointment.date);

  return (
    <section className="flex flex-col pb-6 text-center">
      <Veil />
      <Celebration />
      <h1 className="text-[2.625rem]">Nos vemos pronto</h1>
      <p className="mt-2 text-lg text-muted">Tu cita quedó confirmada.</p>

      <div className="invitation card-fill">
        <span aria-hidden="true" className="nail-large -top-1 -right-3 w-31" />
        <div className="invitation-body">
          <p className="display text-xl first-letter:uppercase">{weekday}</p>
          <p className="display flex items-end gap-3 leading-none">
            <span className="text-[6.5rem] leading-[0.86]">{day}</span>
            <span className="pb-1.5 text-3xl">{month}</span>
          </p>
          <p className="display mt-4 text-[1.75rem] leading-tight">
            {formatTime(appointment.time)}
          </p>
        </div>
        <div className="invitation-stub">
          <p>
            {joinNames(appointment.services)}
            <br />
            <span className="text-on-card-muted">
              {formatDuration(appointment.durationMinutes)},{" "}
              {formatPrice(appointment.totalPriceCop)}
            </span>
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {caroWhatsapp && (
          <a
            href={whatsappLink(caroWhatsapp, message)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
          >
            Avisarle a Caro por WhatsApp
          </a>
        )}
        <AddToCalendar appointment={appointment} />
        <a href="/mis-citas" className="btn-line">
          Ver mis citas
        </a>
        <PushToggle audience="client" offer />
      </div>
    </section>
  );
}
