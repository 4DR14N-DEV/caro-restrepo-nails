import {
  formatDay,
  formatDuration,
  formatPhone,
  formatPrice,
  joinNames,
  reminderMessage,
  whatsappLink,
  type AgendaAppointment,
  type MarkedStatus,
} from "@caro/shared";
import { useState } from "react";
import { timeSpan, visitState } from "../lib/day-plan";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { VisitMark } from "./VisitMark";

interface Props {
  appointment: AgendaAppointment;
  now: Date;
  // Devuelve cuando la API respondió (bien o mal); mientras tanto los botones esperan.
  onMark: (status: MarkedStatus) => Promise<void>;
  // Editar la cita (día, hora, servicios, clienta); solo las agendadas.
  onEdit: () => void;
  onClose: () => void;
}

const toggle = "btn-line px-3";

// Una cita de la agenda de Caro, con lo que puede hacer con ella: recordársela a la clienta por
// WhatsApp o llamarla, marcarla (si ya empezó), editarla o cancelarla (si está agendada).
export function AppointmentSheet({ appointment, now, onMark, onEdit, onClose }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const { client, status, canMark, canCancel } = appointment;

  async function mark(next: MarkedStatus) {
    setBusy(true);
    await onMark(next);
    setBusy(false);
    setConfirming(false);
  }

  if (confirming) {
    return (
      <Sheet
        title="¿Cancelar esta cita?"
        onClose={onClose}
        footer={
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void mark("cancelled")}
              className="btn w-full"
            >
              {busy ? "Cancelando…" : "Sí, cancelar"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="btn-line w-full">
              No
            </button>
          </div>
        }
      >
        <p className="text-lg">
          {client.name}, {formatDay(appointment.date)},{" "}
          {timeSpan(appointment.time, appointment.durationMinutes)}
        </p>
        <p className="mt-1 text-muted">La hora queda libre y a ella le llega como novedad.</p>
      </Sheet>
    );
  }

  return (
    <Sheet title={client.name} onClose={onClose}>
      <p className="text-lg first-letter:uppercase">
        {formatDay(appointment.date)}, {timeSpan(appointment.time, appointment.durationMinutes)}
      </p>
      <p className="mt-1 text-muted">
        {joinNames(appointment.services)}
        <br />
        {formatDuration(appointment.durationMinutes)}, {formatPrice(appointment.totalPriceCop)}
        <br />
        {client.phone && (
          <>
            {formatPhone(client.phone)}
            <br />
          </>
        )}
      </p>
      {visitState(appointment, now) !== "next" && (
        <p className="mt-3">
          <VisitMark state={visitState(appointment, now)} />
        </p>
      )}

      {client.phone && (
        <div className="mt-5 flex gap-2.5">
          {status === "scheduled" && (
            <a
              href={whatsappLink(
                client.phone,
                reminderMessage({ clientName: client.name, ...appointment }),
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="btn min-h-12.5 flex-1 px-3 text-base"
            >
              Recordar por WhatsApp
            </a>
          )}
          <a href={`tel:${client.phone}`} className="btn-line px-5 only:flex-1">
            Llamar
          </a>
        </div>
      )}

      {canMark && (
        <div className="mt-6">
          <h3 className="mb-2.5 text-2xl">¿Cómo salió?</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              aria-pressed={status === "completed"}
              disabled={busy}
              onClick={() => void mark("completed")}
              className={`${toggle} aria-pressed:border-done-line aria-pressed:bg-done aria-pressed:bg-none aria-pressed:text-on-done`}
            >
              <Icon name="check" size={18} weight={2.2} />
              Completada
            </button>
            <button
              type="button"
              aria-pressed={status === "no_show"}
              disabled={busy}
              onClick={() => void mark("no_show")}
              className={`${toggle} aria-pressed:border-missed-line aria-pressed:bg-missed aria-pressed:bg-none aria-pressed:text-on-missed`}
            >
              <Icon name="close" size={18} weight={2.2} />
              No asistió
            </button>
          </div>
        </div>
      )}

      {status === "scheduled" && (
        <div className="mt-6 grid auto-cols-fr grid-flow-col gap-2.5 border-t border-line pt-5">
          <button type="button" onClick={onEdit} className="btn-line px-3">
            Editar
          </button>
          {canCancel && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="btn-line btn-danger px-3"
            >
              Cancelar
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
