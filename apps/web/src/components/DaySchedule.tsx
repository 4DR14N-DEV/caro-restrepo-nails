import {
  describeException,
  EARLIEST_OPENING,
  formatDay,
  formatTime,
  LATEST_CLOSING,
  pastDayMessage,
  type AgendaException,
  type ExceptionRequest,
} from "@caro/shared";
import { useState, type SubmitEvent } from "react";
import { api, formErrorMessage, type ApiResult } from "../lib/api";
import { Sheet } from "./Sheet";

type Kind = ExceptionRequest["kind"];

const KINDS: { value: Kind; label: string }[] = [
  { value: "block_day", label: "Bloquear todo el día" },
  { value: "block", label: "Bloquear una franja" },
  { value: "break", label: "Descanso" },
  { value: "extra_open", label: "Abrir más temprano" },
  { value: "late_close", label: "Cerrar más tarde" },
];

// Horas en múltiplos de 15 minutos desde `first` hasta las 23:45.
function quarterHours(first: string): string[] {
  const hours: string[] = [];
  const [startHour = 0] = first.split(":").map(Number);
  for (let minutes = startHour * 60; minutes < 24 * 60; minutes += 15) {
    hours.push(
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`,
    );
  }
  return hours;
}
const ALL_DAY = quarterHours("00:00");
const FROM_OPENING = quarterHours(EARLIEST_OPENING);
const UNTIL_CLOSING = ALL_DAY.filter((hour) => hour > "12:00" && hour <= LATEST_CLOSING);

// El primer mensaje del error: el del formulario o el de algún campo.
function problemOf(result: Extract<ApiResult<unknown>, { ok: false }>): string {
  return result.fields?.form ?? Object.values(result.fields ?? {})[0] ?? formErrorMessage(result);
}

interface Props {
  date: string;
  today: string;
  exceptions: AgendaException[];
  // Después de agregar o quitar algo: la agenda se vuelve a cargar.
  onChanged: () => void;
  onClose: () => void;
}

// El horario de un día (RF13, RF14): lo cargado y el formulario para agregar más.
export function DaySchedule({ date, today, exceptions, onChanged, onClose }: Props) {
  const [kind, setKind] = useState<Kind>("break");
  const [from, setFrom] = useState("13:00");
  const [to, setTo] = useState("14:00");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Lo que se está quitando: su botón queda deshabilitado para no mandar dos pedidos.
  const [removing, setRemoving] = useState<string>();
  const past = date < today;
  const asksFrom = kind !== "block_day" && kind !== "late_close";
  const asksUntil = kind === "block" || kind === "break" || kind === "late_close";

  function chooseKind(next: Kind) {
    setKind(next);
    // Abrir más temprano empieza a las 8:00; una franja o descanso, a la 1:00 p. m. Cerrar más
    // tarde propone las 8:00 p. m.
    setFrom(next === "extra_open" ? EARLIEST_OPENING : "13:00");
    setTo(next === "late_close" ? "20:00" : "14:00");
  }

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const body: ExceptionRequest = {
      date,
      kind,
      ...(asksFrom ? { from } : {}),
      ...(asksUntil ? { to } : {}),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    };
    setBusy(true);
    const result = await api.addException(body);
    setBusy(false);
    if (!result.ok) return setProblem(problemOf(result));
    setProblem(undefined);
    setReason("");
    onChanged();
  }

  async function remove(id: string) {
    setRemoving(id);
    const result = await api.removeException(id);
    setRemoving(undefined);
    if (!result.ok) return setProblem(problemOf(result));
    setProblem(undefined);
    onChanged();
  }

  const label = "flex flex-col gap-1.5";
  return (
    <Sheet
      title="Horario del día"
      onClose={onClose}
      footer={
        !past && (
          <button type="submit" form="horario-del-dia" disabled={busy} className="btn w-full">
            {busy ? "Guardando…" : "Guardar"}
          </button>
        )
      }
    >
      <p className="mb-4 text-muted first-letter:uppercase">{formatDay(date)}</p>
      {exceptions.length === 0 ? (
        <p>Sin bloqueos ni cambios de horario.</p>
      ) : (
        <ul className="border-b border-line">
          {exceptions.map((exception) => (
            <li key={exception.id} className="list-row min-h-14 justify-between">
              <span>
                {describeException(exception)}
                {exception.reason && `, ${exception.reason}`}
              </span>
              {!past && (
                <button
                  type="button"
                  disabled={removing === exception.id}
                  onClick={() => void remove(exception.id)}
                  className="btn-text"
                >
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p role="alert" className="mt-4 text-danger">
          {problem}
        </p>
      )}

      {past ? (
        <p className="mt-4 text-muted">{pastDayMessage}</p>
      ) : (
        <form
          id="horario-del-dia"
          onSubmit={(event) => void save(event)}
          className="mt-6 flex flex-col gap-4"
        >
          <h3 className="text-2xl">Agregar</h3>
          <label className={label}>
            Qué
            <select
              value={kind}
              onChange={(event) => chooseKind(event.target.value as Kind)}
              className="field"
            >
              {KINDS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid auto-cols-fr grid-flow-col gap-3 empty:hidden">
            {asksFrom && (
              <label className={label}>
                Desde
                <select
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  className="field"
                >
                  {(kind === "extra_open" ? FROM_OPENING : ALL_DAY).map((hour) => (
                    <option key={hour} value={hour}>
                      {formatTime(hour)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {asksUntil && (
              <label className={label}>
                Hasta
                <select
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  className="field"
                >
                  {(kind === "late_close" ? UNTIL_CLOSING : ALL_DAY).map((hour) => (
                    <option key={hour} value={hour}>
                      {formatTime(hour)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label className={label}>
            Motivo (opcional)
            <input
              value={reason}
              maxLength={100}
              onChange={(event) => setReason(event.target.value)}
              className="field"
            />
          </label>
        </form>
      )}
    </Sheet>
  );
}
