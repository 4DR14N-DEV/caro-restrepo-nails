import { joinNames, reminderMessage, whatsappLink, type AgendaAppointment } from "@caro/shared";
import { countdown } from "../lib/countdown";
import { timeSpan } from "../lib/day-plan";
import { firstName } from "../lib/home";
import { isOver } from "./DayTimeline";
import { Icon } from "./Icon";

interface Props {
  // Las citas de hoy, en orden.
  appointments: readonly AgendaAppointment[];
  now: Date;
  onOpen: (appointment: AgendaAppointment) => void;
}

// La clienta que sigue hoy (o la que está ahora), con WhatsApp y la llamada a mano.
export function NextClient({ appointments, now, onOpen }: Props) {
  const next = appointments.find((appointment) => !isOver(appointment, now));
  if (!next) return null;

  const { client } = next;
  const left = countdown(next.date, next.time, now).join(" ");
  return (
    <section
      aria-label="Próxima cita"
      className="@container relative overflow-hidden rounded-[0.625rem] bg-card px-4.5 pt-4.5 pb-4 text-on-card"
    >
      <span
        aria-hidden="true"
        className="nail-large -top-1 -right-17 w-30 @min-[16rem]:-right-11 @min-[20rem]:-right-6.5 @min-[20rem]:w-32"
      />
      <div className="relative">
        <p className="font-medium">{left === "Ahora" ? left : `En ${left}`}</p>
        <button
          type="button"
          onClick={() => onOpen(next)}
          className="my-0.5 max-w-[68%] text-left font-display text-[2.375rem] leading-[1.05] font-medium hover:underline hover:decoration-1 hover:underline-offset-4"
        >
          {firstName(client.name)}
        </button>
        <p className="mb-4 max-w-[62%] leading-snug">
          {joinNames(next.services)}
          <br />
          {timeSpan(next.time, next.durationMinutes)}
        </p>
        {client.phone && (
          <div className="flex gap-2.5">
            <a
              href={whatsappLink(
                client.phone,
                reminderMessage({ clientName: client.name, ...next }),
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="btn on-card min-h-11.5 px-4.5 text-base"
            >
              WhatsApp
            </a>
            <a
              href={`tel:${client.phone}`}
              aria-label={`Llamar a ${client.name}`}
              className="btn-line on-card-line size-11.5 min-h-0 p-0"
            >
              <Icon name="phone" weight={1.8} />
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
