import {
  dateParts,
  formatPhone,
  formatTime,
  joinNames,
  newPasswordMessage,
  whatsappLink,
  type AgendaAppointment,
  type ClientRow,
  type PasswordReset,
} from "@caro/shared";
import { useEffect, useState } from "react";
import { api, formErrorMessage } from "../lib/api";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

interface Props {
  client: ClientRow;
  // Si es lo único en la página, su nombre es el título principal.
  alone: boolean;
  // La sesión venció (401) o no es la de Caro (403).
  onLostAccess: (status: number) => void;
  // La clienta borró su cuenta mientras tanto.
  onGone: () => void;
}

// "2026-03-14" → "14 de marzo de 2026"
function fullDate(date: string): string {
  const { day, month } = dateParts(date);
  return `${day} de ${month} de ${date.slice(0, 4)}`;
}

// La ficha de una clienta: escribirle, llamarla o agendarle, sus próximas citas y una contraseña
// nueva si olvidó la suya (RF17).
export function ClientFile({ client, alone, onLostAccess, onGone }: Props) {
  const [upcoming, setUpcoming] = useState<AgendaAppointment[] | "error">();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState<PasswordReset>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    let current = true;
    void api.clientAppointments(client.id).then((result) => {
      if (!current) return;
      if (result.ok) return setUpcoming(result.data.appointments);
      if (result.status === 401 || result.status === 403) return onLostAccess(result.status);
      if (result.status === 404) return onGone();
      setUpcoming("error");
    });
    return () => {
      current = false;
    };
  }, [client.id, onLostAccess, onGone]);

  async function generate() {
    setBusy(true);
    setProblem(undefined);
    const result = await api.resetClientPassword(client.id);
    setBusy(false);
    setConfirming(false);
    if (result.ok) return setReset(result.data);
    if (result.status === 401 || result.status === 403) return onLostAccess(result.status);
    if (result.status === 404) return onGone();
    setProblem(formErrorMessage(result));
  }

  const { name, phone } = client;
  const Title = alone ? "h1" : "h2";
  const Part = alone ? "h2" : "h3";
  return (
    <article aria-label={name}>
      <Title className="text-[2.875rem] text-balance lg:text-[3.25rem]">{name}</Title>
      <p className="mt-1.5 mb-5.5 text-muted">{formatPhone(phone)}</p>
      <div className="grid grid-cols-3 gap-2.5">
        <a
          href={whatsappLink(phone, `Hola ${name}, soy Caro.`)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn min-h-12.5 px-2 text-base"
        >
          WhatsApp
        </a>
        <a href={`tel:${phone}`} className="btn-line px-2">
          Llamar
        </a>
        <a href={`/admin/agenda?clienta=${client.id}`} className="btn-line px-2">
          Agendar
        </a>
      </div>

      <Part className="mt-9 mb-3 text-3xl">Sus próximas citas</Part>
      {upcoming === undefined && <p className="text-muted">Cargando…</p>}
      {upcoming === "error" && (
        <p role="alert" className="text-danger">
          No pudimos cargar sus citas.
        </p>
      )}
      {Array.isArray(upcoming) &&
        (upcoming.length === 0 ? (
          <p className="border-t border-line pt-4 text-muted">No tiene ninguna.</p>
        ) : (
          <ul className="border-b border-line">
            {upcoming.map((appointment) => {
              const { weekday, day, month } = dateParts(appointment.date);
              return (
                <li key={appointment.id}>
                  <a
                    href={`/admin/agenda?dia=${appointment.date}`}
                    className="list-row gap-3.5 py-3.5 hover:bg-surface-alt"
                  >
                    <span className="w-14.5 shrink-0 text-center leading-tight">
                      <span className="block font-display text-[2.125rem] leading-none font-medium lining-nums">
                        {day}
                      </span>{" "}
                      <span className="text-[0.9375rem] text-muted">{month.slice(0, 3)}</span>
                    </span>
                    <span className="flex-1 leading-snug">
                      <span className="text-lg">{joinNames(appointment.services)}</span>
                      <br />
                      <span className="text-muted">
                        <span className="inline-block first-letter:uppercase">{weekday}</span>,{" "}
                        {formatTime(appointment.time)}
                      </span>
                    </span>
                    <Icon name="next" size={18} />
                  </a>
                </li>
              );
            })}
          </ul>
        ))}

      <p className="mt-5.5 text-muted">
        Clienta desde el {fullDate(client.registeredOn)}.
        {client.lastVisit && ` Vino por última vez el ${fullDate(client.lastVisit)}.`}
      </p>

      <Part className="mt-8 mb-2 text-3xl">Si olvidó su contraseña</Part>
      <p className="mb-4 text-muted">
        Le generas una nueva y se la mandas por WhatsApp. La actual deja de servir.
      </p>
      {problem && (
        <p role="alert" className="mb-4 text-danger">
          {problem}
        </p>
      )}
      {reset ? (
        <div role="status" className="flex flex-col gap-2 rounded-lg bg-surface-alt p-5">
          <p>Contraseña nueva de {reset.client.name}:</p>
          <strong className="font-mono text-2xl tracking-wider">{reset.password}</strong>
          <p className="text-muted">Solo se muestra esta vez.</p>
          <a
            href={whatsappLink(
              reset.client.phone,
              newPasswordMessage({ name: reset.client.name, password: reset.password }),
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="btn mt-2 min-h-12.5 text-base"
          >
            Enviar por WhatsApp
          </a>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="btn-line">
          Generar contraseña nueva
        </button>
      )}

      {confirming && (
        <Sheet
          title="¿Generar una contraseña nueva?"
          onClose={() => setConfirming(false)}
          footer={
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void generate()}
                className="btn w-full"
              >
                {busy ? "Generando…" : "Sí, generar"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(false)}
                className="btn-line w-full"
              >
                No
              </button>
            </div>
          }
        >
          <p className="text-lg">
            La contraseña actual de {name} deja de servir y se cierran sus sesiones abiertas.
          </p>
        </Sheet>
      )}
    </article>
  );
}
