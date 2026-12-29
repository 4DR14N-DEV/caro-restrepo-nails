import {
  addDays,
  bogotaDate,
  formatDay,
  joinNames,
  reminderMessage,
  whatsappLink,
  type AgendaAppointment,
} from "@caro/shared";
import { countdown } from "../lib/countdown";
import { timeSpan, visitState } from "../lib/day-plan";
import { firstName } from "../lib/home";
import { Icon } from "./Icon";

interface Props {
  // Las de hoy y los días que siguen.
  appointments: readonly AgendaAppointment[];
  now: Date;
  onOpen: (appointment: AgendaAppointment) => void;
}

// "Ahora", "En 1 h 50 min", "Mañana" o "Jueves 31 de diciembre".
function when(appointment: AgendaAppointment, now: Date): string {
  const today = bogotaDate(now);
  if (appointment.date === today) {
    const left = countdown(appointment.date, appointment.time, now).join(" ");
    return left === "Ahora" ? left : `En ${left}`;
  }
  if (appointment.date === addDays(today, 1)) return "Mañana";
  const day = formatDay(appointment.date);
  return day.charAt(0).toUpperCase() + day.slice(1);
}

// La clienta que sigue (o la que está ahora), con WhatsApp y la llamada a mano. Si por hoy no queda
// ninguna, la primera de los días que vienen.
export function NextClient({ appointments, now, onOpen }: Props) {
  const next = [...appointments]
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .find((appointment) => ["now", "next"].includes(visitState(appointment, now)));
  if (!next) return null;

  const { client } = next;
  return (
    <section
      aria-label="Próxima cita"
      className="@container relative overflow-hidden rounded-xl card-fill px-4.5 pt-4.5 pb-4"
    >
      <span
        aria-hidden="true"
        className="nail-large top-0.5 -right-12 w-26 @min-[16rem]:-right-7 @min-[16rem]:w-28 @min-[20rem]:-right-6 @min-[20rem]:w-31"
      />
      <div className="relative">
        <p className="font-medium">{when(next, now)}</p>
        <button
          type="button"
          onClick={() => onOpen(next)}
          className="my-0.5 max-w-[68%] text-left display text-[2.375rem] leading-[1.05]"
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
