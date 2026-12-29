import {
  formatDay,
  formatDuration,
  formatPrice,
  formatTime,
  joinNames,
  type MyAppointment,
} from "@caro/shared";
import { useEffect, useState } from "react";
import { countdown } from "../lib/countdown";
import { AddToCalendar } from "./AddToCalendar";
import { AskCaro } from "./AskCaro";

interface Props {
  appointment: MyAppointment;
  onReschedule: () => void;
  onCancel: () => void;
}

// La próxima cita, en grande: cuánto falta (se actualiza solo), cuándo es y qué se puede hacer. La
// tarjeta y la uña cambian con el tema.
export function NextAppointment({ appointment, onReschedule, onCancel }: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const { date, time, services, canCancel, canReschedule } = appointment;
  const [first = "", second] = countdown(date, time, now);
  const days = /día/.test(first);
  const button = "btn-line on-card-line px-3";

  return (
    <section
      aria-label="Próxima cita"
      className="relative overflow-hidden rounded-xl card-fill px-6 pt-7 pb-5"
    >
      <span
        aria-hidden="true"
        className="nail-large -top-1 -right-8 w-38 max-[22rem]:-right-10 max-[22rem]:w-32"
      />
      <div className="relative">
        <h2 className="font-sans text-base leading-normal font-normal tracking-normal">
          {first === "Ahora" ? "Tu cita es" : "Tu próxima cita es en"}
        </h2>
        <p className="mb-4.5 display leading-[0.95] whitespace-nowrap">
          <span
            className={`block ${days ? (first.length > 6 ? "text-[3.75rem]" : "text-[4.5rem]") : "mt-1 text-6xl"}`}
          >
            {first}
          </span>
          {second && (
            <span className={`block ${days ? "mt-1 text-[2.5rem]" : "text-6xl"}`}>{second}</span>
          )}
        </p>
        <p className="max-w-[58%] text-[1.1875rem] leading-snug">
          <span className="inline-block text-balance first-letter:uppercase">
            {formatDay(date)}
          </span>
          <br />
          {formatTime(time)}
        </p>
        <p className="mt-2.5 mb-6 max-w-[58%] text-on-card-muted">
          {joinNames(services)}
          <br />
          {formatDuration(appointment.durationMinutes)}, {formatPrice(appointment.totalPriceCop)}
        </p>
        <AddToCalendar appointment={appointment} onCard />
        {(canReschedule || canCancel) && (
          <div className="mt-1 grid auto-cols-fr grid-flow-col gap-2.5">
            {canReschedule && (
              <button type="button" onClick={onReschedule} className={button}>
                Reprogramar
              </button>
            )}
            {canCancel && (
              <button type="button" onClick={onCancel} className={button}>
                Cancelar
              </button>
            )}
          </div>
        )}
        {!(canReschedule && canCancel) && (
          <p className="mt-2 text-center text-[0.9375rem] text-on-card-muted">
            Para cambios, <AskCaro />.
          </p>
        )}
      </div>
    </section>
  );
}
