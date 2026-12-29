import {
  formatDuration,
  formatTime,
  formatWhen,
  joinNames,
  outsideHoursMessage,
  scheduleSettingsRequestSchema,
  type AgendaAppointment,
  type BookingRules,
  type ScheduleSettings,
  type WeekdayHours,
} from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api, formErrorMessage, type ApiResult } from "../lib/api";
import { daysLabel, groupHours, type HoursGroup } from "../lib/week-hours";
import { HoursBar } from "./HoursBar";
import { HoursSheet } from "./HoursSheet";
import { Loading } from "./Loading";
import { LoadProblem } from "./LoadProblem";
import { NumberStepper } from "./NumberStepper";
import { PanelGate } from "./PanelGate";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "forbidden" }
  | { state: "error"; error: string }
  | { state: "ready" };

const plural = (one: string, many: string) => (value: number) =>
  `${value} ${value === 1 ? one : many}`;

interface Rule {
  key: keyof BookingRules;
  // La frase alrededor del valor: "Tus clientas reservan con [2 días] de anticipación."
  before: string;
  after: string;
  format: (value: number) => string;
  step: number;
  min: number;
  max: number;
}

// Los mismos límites que revisa `scheduleSettingsRequestSchema`.
const RULES: Rule[] = [
  {
    key: "bufferMinutes",
    before: "Entre cita y cita dejas",
    after: "para ordenar.",
    format: (value) =>
      value === 0 ? "0 minutos" : formatDuration(value).replace("min", "minutos"),
    step: 5,
    min: 0,
    max: 60,
  },
  {
    key: "bookingMinDays",
    before: "Tus clientas reservan con",
    after: "de anticipación.",
    format: plural("día", "días"),
    step: 1,
    min: 0,
    max: 14,
  },
  {
    key: "bookingMaxMonths",
    before: "Pueden reservar hasta",
    after: "adelante.",
    format: plural("mes", "meses"),
    step: 1,
    min: 1,
    max: 6,
  },
  {
    key: "cancelMinHours",
    before: "Pueden cancelar hasta",
    after: "antes.",
    format: plural("hora", "horas"),
    step: 1,
    min: 0,
    max: 48,
  },
  {
    key: "rescheduleMinDays",
    before: "Pueden mover su cita hasta",
    after: "antes.",
    format: plural("día", "días"),
    step: 1,
    min: 0,
    max: 14,
  },
];

// Panel de Caro: el horario de lunes a sábado, con los días iguales juntos, y las reglas de reserva
// como frases (RF15). Nada cambia hasta tocar Guardar.
export function AdminSchedule() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  // Lo guardado, para saber si hay cambios.
  const [stored, setStored] = useState<ScheduleSettings>();
  const [hours, setHours] = useState<WeekdayHours[]>([]);
  const [rules, setRules] = useState<BookingRules>();
  const [editing, setEditing] = useState<HoursGroup>();
  const [openRule, setOpenRule] = useState<keyof BookingRules>();
  // Mensajes por campo: "rules.bufferMinutes".
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [saved, setSaved] = useState<AgendaAppointment[]>();
  const [busy, setBusy] = useState(false);

  // Sin sesión (venció) o sin permiso: el panel cambia de estado en vez de pedir que reintente.
  const lostAccess = useCallback((result: ApiResult<unknown>): boolean => {
    if (result.ok || (result.status !== 401 && result.status !== 403)) return false;
    setLoad({ state: result.status === 401 ? "signed-out" : "forbidden" });
    return true;
  }, []);

  const show = useCallback((settings: ScheduleSettings) => {
    setStored(settings);
    setHours(settings.hours);
    setRules(settings.rules);
  }, []);

  const fetchSchedule = useCallback(async () => {
    setLoad({ state: "loading" });
    const result = await api.schedule();
    if (result.ok) {
      show(result.data);
      setLoad({ state: "ready" });
    } else if (!lostAccess(result)) {
      setLoad({ state: "error", error: result.error });
    }
  }, [lostAccess, show]);

  useEffect(() => {
    void fetchSchedule();
  }, [fetchSchedule]);

  const changed =
    stored !== undefined &&
    JSON.stringify([stored.hours, stored.rules]) !== JSON.stringify([hours, rules]);

  // Al salir con cambios sin guardar, el navegador pregunta.
  useEffect(() => {
    if (!changed) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [changed]);

  function applyHours({ weekdays, opensAt, closesAt }: HoursGroup) {
    setHours((now) =>
      now.map((day) => (weekdays.includes(day.weekday) ? { ...day, opensAt, closesAt } : day)),
    );
    setEditing(undefined);
    setSaved(undefined);
  }

  function discard() {
    if (stored) show(stored);
    setErrors({});
    setProblem(undefined);
    setOpenRule(undefined);
  }

  async function save() {
    if (!rules) return;
    setSaved(undefined);
    setProblem(undefined);
    const parsed = scheduleSettingsRequestSchema.safeParse({ hours, rules });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[issue.path.join(".")] ??= issue.message;
      setErrors(found);
      // La regla con el error queda abierta, para corregirla ahí.
      const rule = RULES.find(({ key }) => found[`rules.${key}`]);
      if (rule) setOpenRule(rule.key);
      else setProblem(parsed.error.issues[0]?.message);
      return;
    }
    setErrors({});
    setBusy(true);
    const result = await api.saveSchedule(parsed.data);
    setBusy(false);
    if (result.ok) {
      show(result.data);
      setSaved(result.data.outside);
      setOpenRule(undefined);
    } else if (!lostAccess(result)) {
      setProblem(
        result.status === 400
          ? (Object.values(result.fields ?? {})[0] ?? formErrorMessage(result))
          : formErrorMessage(result),
      );
    }
  }

  if (load.state === "loading") return <Loading label="Cargando el horario" rows={5} />;
  if (load.state === "signed-out") return <PanelGate next="/admin/horario" />;
  if (load.state === "forbidden") return <PanelGate />;
  if (load.state === "error") {
    return (
      <LoadProblem what="el horario" error={load.error} onRetry={() => void fetchSchedule()} />
    );
  }

  return (
    <>
      {saved && (
        <div role="status" className="mb-7 rounded-lg bg-success-soft px-5 py-4">
          <p className="text-lg text-success">Horario guardado.</p>
          {saved.length > 0 && (
            <>
              <p className="mt-1.5">{outsideHoursMessage(saved.length)}</p>
              <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">
                {saved.map((appointment) => (
                  <li key={appointment.id}>
                    {`${formatWhen(appointment.date, appointment.time)}, ${appointment.client.name}, ${joinNames(appointment.services)}`}
                  </li>
                ))}
              </ul>
              <a href="/admin/agenda" className="btn-text">
                Ver agenda
              </a>
            </>
          )}
        </div>
      )}

      <div
        className={`flex flex-col gap-9.5 lg:grid lg:grid-cols-2 lg:gap-18 ${changed ? "pb-22" : ""}`}
      >
        <section aria-labelledby="semana">
          <h2 id="semana" className="mb-3.5 text-[2rem]">
            Tu semana
          </h2>
          <ul className="border-b border-line">
            {groupHours(hours).map((group) => {
              const label = daysLabel(group.weekdays);
              const { opensAt, closesAt } = group;
              return (
                <li key={label} className="border-t border-line py-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="leading-snug">
                      <span className="text-lg">{label}</span>
                      <br />
                      <span className="text-muted">
                        {opensAt && closesAt
                          ? `${formatTime(opensAt)} a ${formatTime(closesAt)}`
                          : "Cerrado"}
                      </span>
                    </p>
                    <button
                      type="button"
                      aria-label={`Cambiar ${label.toLowerCase()}`}
                      onClick={() => setEditing(group)}
                      className="btn-text"
                    >
                      Cambiar
                    </button>
                  </div>
                  {opensAt && closesAt && (
                    <div className="mt-3">
                      <HoursBar opensAt={opensAt} closesAt={closesAt} />
                    </div>
                  )}
                </li>
              );
            })}
            <li className="border-t border-line py-4 leading-snug">
              <span className="text-lg">Domingos y festivos</span>
              <br />
              <span className="text-muted">Cerrado</span>
            </li>
          </ul>
          <p className="mt-4 text-[0.9375rem] text-muted">
            Vale para las reservas nuevas. Las citas agendadas no se mueven, y los bloqueos,
            descansos y aperturas de cada día se mantienen: revísalos en la agenda.
          </p>
        </section>

        <section aria-labelledby="reglas">
          <h2 id="reglas" className="mb-1.5 text-[2rem]">
            Tus reglas
          </h2>
          <p className="mb-3.5 text-muted">Toca lo que quieras cambiar.</p>
          <ul className="border-b border-line">
            {rules &&
              RULES.map(({ key, before, after, format, ...limits }) => {
                const open = openRule === key;
                const value = rules[key];
                return (
                  <li key={key} className="border-t border-line py-3">
                    <p className="text-lg leading-[1.9]">
                      {before}{" "}
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={(event) => {
                          setOpenRule(open ? undefined : key);
                          // Al medio, para que la barra de guardar no la tape.
                          const row = event.currentTarget.closest("li");
                          requestAnimationFrame(() => row?.scrollIntoView({ block: "center" }));
                        }}
                        className={`min-h-9 rounded-md px-2.5 leading-9 font-medium ${
                          open
                            ? "bg-primary text-on-primary"
                            : "bg-soft hover:outline-1 hover:outline-accent"
                        }`}
                      >
                        {Number.isFinite(value) ? format(value) : "…"}
                      </button>{" "}
                      {after}
                    </p>
                    {open && (
                      <div className="step-in max-w-80 pt-2.5 pb-2">
                        <NumberStepper
                          bare
                          label={before}
                          value={value}
                          onChange={(next) => {
                            setRules({ ...rules, [key]: next });
                            setSaved(undefined);
                          }}
                          format={format}
                          error={errors[`rules.${key}`]}
                          {...limits}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      </div>

      {problem && (
        <p role="alert" className="mt-6 rounded-md bg-danger-soft px-4 py-3 text-danger">
          {problem}
        </p>
      )}

      {changed && (
        <div className="step-in fixed inset-x-3 bottom-25 z-10 flex items-center justify-between gap-3.5 rounded-lg card-fill py-3 pr-3 pl-5 md:right-8 md:bottom-8 md:left-auto md:w-100">
          <p role="status" className="flex-1 leading-tight">
            Tienes cambios
            <br />
            sin guardar
          </p>
          <button
            type="button"
            onClick={discard}
            disabled={busy}
            className="btn-line on-card-line min-h-12.5 px-3.5"
          >
            Descartar
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy}
            className="btn on-card min-h-12.5 px-5 text-base"
          >
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </div>
      )}

      {editing && (
        <HoursSheet group={editing} onApply={applyHours} onClose={() => setEditing(undefined)} />
      )}
    </>
  );
}
