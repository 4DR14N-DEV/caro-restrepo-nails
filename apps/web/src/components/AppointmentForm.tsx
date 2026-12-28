import {
  atTime,
  formatPhone,
  type AdminAppointmentRequest,
  type AdminTimes,
  type AgendaAppointment,
  type ClientSummary,
  type PublicService,
} from "@caro/shared";
import { useEffect, useState, type SubmitEvent } from "react";
import { api, formErrorMessage } from "../lib/api";
import { AppointmentTimes, type TimeChoice } from "./AppointmentTimes";
import { ServicePicker } from "./ServicePicker";

type Client = { id: string; name: string; phone: string | null };

interface Props {
  // El día que se está viendo: por defecto, la cita nueva va ese día.
  date: string;
  today: string;
  // Sin cita es una cita nueva; con cita, se edita.
  appointment?: AgendaAppointment;
  onSaved: (saved: AgendaAppointment) => void;
  onCancel: () => void;
}

const input = "h-11 rounded-xl border border-line px-3 text-base text-ink bg-surface";

// Las horas libres del día elegido, con lo que se pidió para no mostrar las de otro pedido.
type Hours =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; options: AdminTimes };

// Crear o editar una cita a nombre de una clienta (RF11): clienta, servicios, día y hora libre.
export function AppointmentForm({ date, today, appointment, onSaved, onCancel }: Props) {
  const [client, setClient] = useState<Client | undefined>(appointment?.client);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ClientSummary[]>([]);
  const [services, setServices] = useState<PublicService[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    new Set(appointment?.serviceIds ?? []),
  );
  const [day, setDay] = useState(appointment?.date ?? date);
  const [choice, setChoice] = useState<TimeChoice | undefined>(
    appointment && { time: appointment.time },
  );
  const [hours, setHours] = useState<Hours>();
  // Sube cada vez que hay que volver a pedir las horas libres.
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.services().then((result) => {
      if (result.ok) setServices(result.data.services);
    });
  }, []);

  // La búsqueda pide resultados desde 2 letras; una respuesta vieja no pisa a una nueva.
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    let current = true;
    void api.searchClients(query.trim()).then((result) => {
      if (current && result.ok) setResults(result.data.clients);
    });
    return () => {
      current = false;
    };
  }, [query]);

  // En el orden del catálogo; los de la cita que ya no están activos se conservan al final.
  const serviceIds = [
    ...services.filter((service) => selected.has(service.id)).map((service) => service.id),
    ...[...selected].filter((id) => !services.some((service) => service.id === id)),
  ];
  const wanted = [...selected].sort().join(",");
  const current = appointment && day === appointment.date ? appointment.time : undefined;

  // Las horas dependen del día y de cuánto duran los servicios. Una respuesta vieja no pisa a una
  // nueva, y la hora elegida se conserva solo si sigue libre.
  useEffect(() => {
    if (!wanted || !day) {
      setHours(undefined);
      return;
    }
    let latest = true;
    setHours({ state: "loading" });
    void api.adminTimes(day, wanted.split(","), appointment?.id).then((result) => {
      if (!latest) return;
      if (!result.ok) {
        const message = Object.values(result.fields ?? {})[0] ?? formErrorMessage(result);
        return setHours({ state: "error", message });
      }
      const options = result.data;
      setHours({ state: "ready", options });
      setChoice((chosen) => {
        if (!chosen) return undefined;
        const late = options.late.find(({ time }) => time === chosen.time);
        if (late) return late;
        const free = options.times.includes(chosen.time) || chosen.time === current;
        return free ? { time: chosen.time } : undefined;
      });
    });
    return () => {
      latest = false;
    };
  }, [day, wanted, appointment?.id, current, attempt]);

  function toggle(id: string) {
    setSelected((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return setProblem("Elige una clienta.");
    if (serviceIds.length === 0) return setProblem("Elige al menos un servicio.");
    if (!choice) return setProblem("Elige la hora.");
    const body: AdminAppointmentRequest = {
      clientId: client.id,
      serviceIds,
      date: day,
      time: choice.time,
      ...(choice.until ? { extendUntil: choice.until } : {}),
    };
    setBusy(true);
    const result = appointment
      ? await api.updateAppointment(appointment.id, body)
      : await api.createAppointment(body);
    setBusy(false);
    if (result.ok) return onSaved(result.data.appointment);
    // La agenda cambió mientras tanto: se vuelven a pedir las horas libres.
    if (result.status === 409) setAttempt((count) => count + 1);
    setProblem(
      result.fields?.form ?? Object.values(result.fields ?? {})[0] ?? formErrorMessage(result),
    );
  }

  return (
    <form
      aria-label="Cita"
      onSubmit={(event) => void save(event)}
      className="flex flex-col gap-4 rounded-xl border border-accent p-4"
    >
      <h3 className="font-medium">{appointment ? "Editar cita" : "Nueva cita"}</h3>

      {client ? (
        <div className="flex items-center justify-between gap-3">
          <p>
            Clienta: {client.name}
            {client.phone && ` · ${formatPhone(client.phone)}`}
          </p>
          <button
            type="button"
            onClick={() => setClient(undefined)}
            className="h-11 rounded-xl border border-line px-4 text-sm text-ink"
          >
            Cambiar
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Buscar clienta
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nombre o celular"
              className={input}
            />
          </label>
          {results.length > 0 && (
            <ul className="flex flex-col gap-1">
              {results.map((found) => (
                <li key={found.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setClient(found);
                      setQuery("");
                    }}
                    className="h-11 w-full rounded-xl border border-line px-3 text-left text-sm text-ink"
                  >
                    {found.name} · {formatPhone(found.phone)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ServicePicker services={services} selected={selected} onToggle={toggle} />

      <label className="flex flex-col gap-1 text-sm">
        Día
        <input
          type="date"
          value={day}
          min={today}
          onChange={(event) => setDay(event.target.value)}
          className={input}
        />
      </label>

      <section aria-label="Hora" className="flex flex-col gap-2">
        <p className="text-sm">Hora</p>
        {!hours && (
          <p className="text-sm text-muted">Elige los servicios para ver las horas libres.</p>
        )}
        {hours?.state === "loading" && <p className="text-sm text-muted">Buscando horas libres…</p>}
        {hours?.state === "error" && <p className="text-sm text-danger">{hours.message}</p>}
        {hours?.state === "ready" && (
          <AppointmentTimes
            options={hours.options}
            current={current}
            selected={choice}
            onSelect={setChoice}
          />
        )}
      </section>

      {problem && (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      )}
      <div className={`flex gap-3 ${choice?.until ? "flex-col" : ""}`}>
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 flex-1 rounded-xl bg-primary hover:bg-primary-hover px-4 py-2 text-sm font-medium text-on-primary disabled:opacity-60"
        >
          {busy
            ? "Guardando…"
            : choice?.until
              ? `Extender este día hasta ${atTime(choice.until).replace(/^a /, "")} y guardar`
              : "Guardar"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 flex-1 rounded-xl border border-line px-4 text-sm font-medium text-ink"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
