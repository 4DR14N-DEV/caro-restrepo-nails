import {
  dateParts,
  formatDuration,
  formatPrice,
  formatTime,
  joinNames,
  type MyAppointment,
} from "@caro/shared";
import type { ReactNode } from "react";

interface Props {
  appointment: MyAppointment;
  // El estado de una cita pasada o, en las que vienen, lo que se puede hacer.
  aside: ReactNode;
  // En las que vienen, también cuánto dura y cuánto cuesta.
  detailed?: boolean;
}

// Una cita en una fila: el día en grande, qué servicios y a qué hora.
export function AppointmentRow({ appointment, aside, detailed = false }: Props) {
  const { weekday, day, month } = dateParts(appointment.date);
  return (
    <li className="list-row gap-3.5 py-4">
      <p className="w-15.5 shrink-0 text-center leading-tight">
        <span className="block font-display text-4xl leading-none font-medium lining-nums">
          {day}
        </span>{" "}
        <span className="text-[0.9375rem] text-muted">{month}</span>
      </p>
      <div className="flex-1 leading-snug">
        <p className="text-lg">{joinNames(appointment.services)}</p>
        <p className="text-muted">
          <span className="inline-block first-letter:uppercase">{weekday}</span>,{" "}
          {formatTime(appointment.time)}
        </p>
        {detailed && (
          <p className="text-muted">
            {formatDuration(appointment.durationMinutes)}, {formatPrice(appointment.totalPriceCop)}
          </p>
        )}
      </div>
      {aside}
    </li>
  );
}
