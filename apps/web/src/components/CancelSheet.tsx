import { cancelTooLateMessage, formatWhen, joinNames, type MyAppointment } from "@caro/shared";
import { useState } from "react";
import { api, formErrorMessage } from "../lib/api";
import type { Change } from "./ChangeDone";
import { Sheet } from "./Sheet";

const LOGIN_URL = `/ingreso?next=${encodeURIComponent("/mis-citas")}`;

interface Props {
  appointment: MyAppointment;
  onDone: (change: Change) => void;
  onProblem: (message: string) => void;
  onBack: () => void;
}

// Cancelar una cita (RF08), con la confirmación en una hoja.
export function CancelSheet({ appointment, onDone, onProblem, onBack }: Props) {
  const [submitting, setSubmitting] = useState(false);

  async function cancel() {
    setSubmitting(true);
    const result = await api.cancelAppointment(appointment.id);
    if (result.ok) {
      return onDone({
        kind: "cancelled",
        before: appointment,
        caroWhatsapp: result.data.caroWhatsapp,
      });
    }
    if (result.status === 401) return window.location.replace(LOGIN_URL);
    onProblem(
      result.error === "cancel_too_late"
        ? (result.fields?.form ?? cancelTooLateMessage)
        : formErrorMessage(result),
    );
  }

  return (
    <Sheet
      title="¿Cancelar tu cita?"
      onClose={onBack}
      footer={
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => void cancel()}
            disabled={submitting}
            className="btn w-full"
          >
            {submitting ? "Cancelando…" : "Sí, cancelar"}
          </button>
          <button type="button" onClick={onBack} className="btn-line w-full">
            No, la conservo
          </button>
        </div>
      }
    >
      <p className="text-lg first-letter:uppercase">
        {formatWhen(appointment.date, appointment.time)}
      </p>
      <p className="mt-1 text-muted">{joinNames(appointment.services)}. La hora queda libre.</p>
    </Sheet>
  );
}
