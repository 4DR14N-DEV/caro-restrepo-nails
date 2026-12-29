import {
  atTime,
  formatDayShort,
  formatDuration,
  formatPhone,
  formatPrice,
  formatTime,
  isoWeekday,
  isClosedDay,
  summarize,
  type AdminAppointmentRequest,
  type AdminTimes,
  type AgendaAppointment,
  type ClientRow,
  type PublicService,
  type ScheduleSettings,
} from "@caro/shared";
import { useEffect, useState, type ReactNode } from "react";
import { api, formErrorMessage } from "../lib/api";
import { findClients, lastSeen } from "../lib/client-search";
import { toMinutes } from "../lib/day-plan";
import { AppointmentTimes, type TimeChoice } from "./AppointmentTimes";
import { Initial } from "./Initial";
import { ServicePicker } from "./ServicePicker";
import { Sheet } from "./Sheet";
import { WeekStrip } from "./WeekStrip";

export type FormClient = { id: string; name: string; phone: string | null };

interface Props {
  // El día y, si se tocó un hueco, la hora: ahí va la cita nueva.
  date: string;
  time?: string | undefined;
  today: string;
  settings: ScheduleSettings;
  // La clienta, si se llega desde su ficha.
  client?: FormClient | undefined;
  // Sin cita es una cita nueva; con cita, se edita.
  appointment?: AgendaAppointment | undefined;
  onSaved: (saved: AgendaAppointment) => void;
  onClose: () => void;
}

type Step = "client" | "services" | "time";

const MISSING: Record<Step, string> = {
  client: "Elige una clienta.",
  services: "Elige al menos un servicio.",
  time: "Elige la hora.",
};

// Las horas libres del día elegido, con lo que se pidió para no mostrar las de otro pedido.
type Hours =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; options: AdminTimes };

// Crear o editar una cita a nombre de una clienta (RF11), en una sola hoja: clienta, servicios, y
// día y hora. Se abre una parte por vez, y las otras dicen lo que ya se eligió.
export function AppointmentForm({
  date,
  time,
  today,
  settings,
  client: known,
  appointment,
  onSaved,
  onClose,
}: Props) {
  const [client, setClient] = useState<FormClient | undefined>(appointment?.client ?? known);
  const [step, setStep] = useState<Step>(appointment ? "time" : known ? "services" : "client");
  const [query, setQuery] = useState("");
  const [clients, setClients] = useState<ClientRow[]>();
  const [services, setServices] = useState<PublicService[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    new Set(appointment?.serviceIds ?? []),
  );
  const [day, setDay] = useState(appointment?.date ?? date);
  const [choice, setChoice] = useState<TimeChoice | undefined>(
    appointment ? { time: appointment.time } : time ? { time } : undefined,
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

  useEffect(() => {
    void api.adminClients().then((result) => setClients(result.ok ? result.data.clients : []));
  }, []);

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
        if (free) return { time: chosen.time };
        // Se tocó un hueco que empieza ahora: la primera hora que se ofrece en él.
        const inGap = options.times.find(
          (option) =>
            chosen.time === time &&
            option > chosen.time &&
            toMinutes(option) - toMinutes(chosen.time) < 60,
        );
        return inGap ? { time: inGap } : undefined;
      });
    });
    return () => {
      latest = false;
    };
  }, [day, wanted, appointment?.id, current, attempt, time]);

  function toggle(id: string) {
    setSelected((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const missing: Step | undefined = !client
    ? "client"
    : serviceIds.length === 0
      ? "services"
      : !choice
        ? "time"
        : undefined;

  // Va a lo que falta; si ya está ahí, dice qué es.
  function next() {
    if (!missing) return void save();
    setProblem(missing === step ? MISSING[missing] : undefined);
    setStep(missing);
  }

  function open(part: Step) {
    setStep(part);
    setProblem(undefined);
  }

  async function save() {
    if (!client || !choice) return;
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

  const totals = summarize(services.filter((service) => selected.has(service.id)));
  const found = query.trim() ? findClients(clients ?? [], query).slice(0, 8) : [];
  const recent = lastSeen(clients ?? [], 5);
  const listed = query.trim() ? found : recent.length > 0 ? recent : (clients ?? []).slice(0, 5);
  const verb = appointment ? "Guardar" : "Agendar";

  return (
    <Sheet
      title={appointment ? "Editar cita" : "Nueva cita"}
      onClose={onClose}
      footer={
        <div
          className={`flex gap-3.5 ${choice?.until && !missing ? "flex-col" : "items-center justify-between"}`}
        >
          <p role="status" className="leading-tight">
            {totals.count === 0
              ? "Elige al menos un servicio"
              : `${formatDuration(totals.durationMinutes)}, ${formatPrice(totals.priceCop)}`}
          </p>
          <button type="button" onClick={next} disabled={busy} className="btn min-h-13 px-6">
            {busy
              ? "Guardando…"
              : missing
                ? "Seguir"
                : choice?.until
                  ? `Extender hasta ${atTime(choice.until).replace(/^a /, "")} y ${verb.toLowerCase()}`
                  : verb}
          </button>
        </div>
      }
    >
      <Part
        title="Clienta"
        value={client?.name ?? "Sin elegir"}
        open={step === "client"}
        onOpen={() => open("client")}
      >
        <label className="flex flex-col gap-1.5">
          Nombre o celular
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="field"
          />
        </label>
        <p className="mt-4 text-muted">
          {clients === undefined
            ? "Cargando tus clientas…"
            : query.trim()
              ? found.length === 0 && "Ninguna coincide. Primero tiene que crear su cuenta."
              : recent.length > 0 && "Las últimas que vinieron"}
        </p>
        <ul>
          {listed.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                aria-pressed={option.id === client?.id}
                onClick={() => {
                  setClient(option);
                  setQuery("");
                  open(serviceIds.length > 0 ? "time" : "services");
                }}
                className="flex min-h-15.5 w-full items-center gap-3.5 rounded-md text-left hover:bg-surface-alt"
              >
                <Initial name={option.name} />
                <span className="leading-snug">
                  {option.name}
                  <br />
                  <span className="text-[0.9375rem] text-muted">
                    {query.trim() || !option.lastVisit
                      ? formatPhone(option.phone)
                      : option.lastVisit === today
                        ? "Vino hoy"
                        : `Vino el ${formatDayShort(option.lastVisit)}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Part>

      <Part
        title="Servicios"
        value={
          serviceIds.length === 0
            ? "Sin elegir"
            : serviceIds.length === 1
              ? (services.find(({ id }) => id === serviceIds[0])?.name ?? "1 servicio")
              : `${serviceIds.length} servicios`
        }
        open={step === "services"}
        onOpen={() => open("services")}
      >
        <ServicePicker services={services} selected={selected} onToggle={toggle} />
      </Part>

      <Part
        title="Día y hora"
        value={
          choice
            ? `${day === today ? "Hoy" : formatDayShort(day)}, ${formatTime(choice.time)}`
            : "Sin elegir"
        }
        open={step === "time"}
        onOpen={() => open("time")}
      >
        <WeekStrip
          selected={day}
          min={today}
          onSelect={setDay}
          about={(option) => ({
            closed:
              isClosedDay(option) ||
              !settings.hours.find(({ weekday }) => weekday === isoWeekday(option))?.opensAt,
          })}
        />
        <label className="mt-3 flex items-center justify-between gap-4">
          Otra fecha
          <input
            type="date"
            value={day}
            min={today}
            // Mientras se escribe la fecha queda vacía: se espera a que esté completa.
            onChange={(event) => event.target.value && setDay(event.target.value)}
            className="field w-auto"
          />
        </label>
        <section aria-label="Hora" className="mt-5">
          {!hours && <p className="text-muted">Elige los servicios para ver las horas libres.</p>}
          {hours?.state === "loading" && <p className="text-muted">Buscando horas libres…</p>}
          {hours?.state === "error" && <p className="text-danger">{hours.message}</p>}
          {hours?.state === "ready" && (
            <AppointmentTimes
              options={hours.options}
              current={current}
              selected={choice}
              onSelect={(option) => {
                setChoice(option);
                setProblem(undefined);
              }}
            />
          )}
        </section>
      </Part>

      {problem && (
        <p role="alert" className="mt-4 text-danger">
          {problem}
        </p>
      )}
    </Sheet>
  );
}

// Una parte del formulario: su nombre y lo elegido, y el contenido cuando está abierta.
function Part({
  title,
  value,
  open,
  onOpen,
  children,
}: {
  title: string;
  value: string;
  open: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className="flex min-h-14 w-full items-center justify-between gap-4 border-b border-line text-left"
      >
        <strong className="font-semibold">{title}</strong>
        <span className="text-right text-muted">{value}</span>
      </button>
      {open && <div className="step-in py-4 [&_li:first-child>label]:border-t-0">{children}</div>}
    </>
  );
}
