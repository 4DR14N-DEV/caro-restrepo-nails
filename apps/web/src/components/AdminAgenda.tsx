import {
  addDays,
  adminBookedMessage,
  adminCancelMessage,
  adminMovedMessage,
  bogotaDate,
  dateParts,
  formatDay,
  formatDuration,
  formatMonth,
  formatTime,
  isCalendarDate,
  monthGrid,
  mondayOf,
  shiftMonth,
  weekDays,
  whatsappLink,
  type AgendaAppointment,
  type AgendaException,
  type MarkedStatus,
  type ScheduleSettings,
} from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api, formErrorMessage } from "../lib/api";
import { planDay, toTime, type DayPlan } from "../lib/day-plan";
import { useMediaQuery } from "../lib/use-media-query";
import { AppointmentForm, type FormClient } from "./AppointmentForm";
import { AppointmentSheet } from "./AppointmentSheet";
import { BirdScreen } from "./BirdScreen";
import { DayProgress } from "./DayProgress";
import { DaySchedule } from "./DaySchedule";
import { DayTimeline } from "./DayTimeline";
import { Icon } from "./Icon";
import { Loading } from "./Loading";
import { LoadProblem } from "./LoadProblem";
import { MonthView } from "./MonthView";
import { NextClient } from "./NextClient";
import { PanelGate } from "./PanelGate";
import { Segments } from "./Segments";
import { VisitMark } from "./VisitMark";
import { WeekGlance, WeekGrid } from "./WeekView";
import { WeekStrip } from "./WeekStrip";

type View = "day" | "week" | "month";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "forbidden" }
  | { state: "error"; error: string }
  | {
      state: "ready";
      appointments: AgendaAppointment[];
      exceptions: AgendaException[];
      settings: ScheduleSettings;
    };

const VIEWS: { value: View; label: string }[] = [
  { value: "day", label: "Día" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
];

// Las fechas que pide cada vista: la semana entera, también para el día (así se cambia de día sin
// esperar), o el mes en semanas completas.
function rangeOf(view: View, anchor: string): { from: string; to: string } {
  if (view === "month") {
    const { first, last } = monthGrid(anchor);
    return { from: first, to: last };
  }
  const monday = mondayOf(anchor);
  return { from: monday, to: addDays(monday, 6) };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// "28 dic a 2 ene" y, con lugar, "28 de diciembre a 2 de enero". Si no cambia el mes, va una vez.
function weekTitle(anchor: string, wide: boolean): string {
  const days = weekDays(anchor);
  const [first, last] = [dateParts(days[0] ?? anchor), dateParts(days.at(-1) ?? anchor)];
  const name = ({ day, month }: typeof first) =>
    wide ? `${day} de ${month}` : `${day} ${month.slice(0, 3)}`;
  return `${first.month === last.month ? first.day : name(first)} a ${name(last)}`;
}

interface Props {
  // Se puede fijar para los tests.
  clock?: () => Date;
}

// Día que pide la dirección (?dia=2026-11-30): así abren la agenda los avisos push (RF18).
function requestedDay(): string | undefined {
  const day = new URLSearchParams(window.location.search).get("dia");
  return day && isCalendarDate(day) ? day : undefined;
}

// Lo que se está haciendo, en una hoja: agendar (quizás en un hueco o para una clienta), editar una
// cita, mirarla, o cambiar el horario de un día.
type Doing =
  | { what: "new"; date: string; time?: string; client?: FormClient }
  | { what: "edit" | "open"; appointment: AgendaAppointment }
  | { what: "schedule"; date: string };

const realClock = () => new Date();

// Agenda de Caro (RF10): el día como una línea de tiempo, la semana y el mes, con agendar (RF11),
// marcar estado (RF12), el horario de cada día (RF13, RF14) y recordatorios (RF19).
export function AdminAgenda({ clock = realClock }: Props) {
  const [now, setNow] = useState(clock);
  const today = bogotaDate(now);
  const [view, setView] = useState<View>("day");
  const [anchor, setAnchor] = useState(() => requestedDay() ?? today);
  const [withCancelled, setWithCancelled] = useState(false);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  // Cambiarlo recarga la agenda sin volver a "Cargando…".
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState<string>();
  const [cancelled, setCancelled] = useState<AgendaAppointment>();
  const [doing, setDoing] = useState<Doing>();
  // Lo último que Caro guardó desde el formulario, con el mensaje para avisarle a la clienta.
  const [saved, setSaved] = useState<{ appointment: AgendaAppointment; message: string }>();
  const wide = useMediaQuery("(min-width: 48rem)");
  const roomy = useMediaQuery("(min-width: 64rem)");

  // La hora de ahora corre sola: la raya del día, los huecos y cuánto falta para la próxima.
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), 30_000);
    return () => clearInterval(timer);
  }, [clock]);

  const { from, to } = rangeOf(view, anchor);

  useEffect(() => {
    let current = true;
    void Promise.all([api.agenda(from, to, withCancelled), api.schedule()]).then(
      ([agenda, schedule]) => {
        if (!current) return;
        const failed = !agenda.ok ? agenda : !schedule.ok ? schedule : undefined;
        if (failed?.status === 401) return setLoad({ state: "signed-out" });
        if (failed?.status === 403) return setLoad({ state: "forbidden" });
        if (failed) return setLoad({ state: "error", error: failed.error });
        if (agenda.ok && schedule.ok) {
          const { appointments, exceptions } = agenda.data;
          setLoad({ state: "ready", appointments, exceptions, settings: schedule.data });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [from, to, withCancelled, reload]);

  // "Nueva cita", el botón del menú: acá abre la hoja sin recargar. Desde otra página del panel se
  // llega con ?nueva=1 y, desde la ficha de una clienta, con ?clienta=id.
  useEffect(() => {
    const day = anchor < today ? today : anchor;
    const open = (event: MouseEvent) => {
      if (!(event.target as Element).closest?.("[data-new-appointment]")) return;
      event.preventDefault();
      setDoing({ what: "new", date: day });
    };
    document.addEventListener("click", open);
    return () => document.removeEventListener("click", open);
  }, [anchor, today]);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get("clienta");
    if (!id && !query.has("nueva")) return;
    // Se usa una sola vez: al recargar no se vuelve a abrir.
    window.history.replaceState(null, "", window.location.pathname);
    const date = bogotaDate(clock());
    if (!id) return setDoing({ what: "new", date });
    void api.adminClients().then((result) => {
      const client = result.ok ? result.data.clients.find((row) => row.id === id) : undefined;
      setDoing({ what: "new", date, ...(client ? { client } : {}) });
    });
  }, [clock]);

  // Ir a otra fecha o vista limpia los avisos. Solo muestra "Cargando…" si cambian las fechas que
  // se piden: si son las mismas, no se vuelve a pedir nada y la agenda quedaría cargando siempre.
  function go(nextView: View, nextAnchor: string) {
    const next = rangeOf(nextView, nextAnchor);
    if (next.from !== from || next.to !== to) setLoad({ state: "loading" });
    setNotice(undefined);
    setCancelled(undefined);
    setSaved(undefined);
    setDoing(undefined);
    setView(nextView);
    setAnchor(nextAnchor);
  }

  const mark = useCallback(
    async (appointment: AgendaAppointment, status: MarkedStatus) => {
      const result = await api.markAppointment(appointment.id, status);
      if (result.ok) {
        const updated = result.data.appointment;
        setNotice(undefined);
        setSaved(undefined);
        // Marcada, la hoja sigue abierta con el estado nuevo; cancelada, se cierra.
        setDoing(
          updated.status === "cancelled" ? undefined : { what: "open", appointment: updated },
        );
        setCancelled(updated.status === "cancelled" ? updated : undefined);
        setLoad((previous) =>
          previous.state === "ready"
            ? {
                ...previous,
                appointments: previous.appointments
                  .map((item) => (item.id === updated.id ? updated : item))
                  // Sin "Mostrar canceladas", la cancelada deja la lista.
                  .filter((item) => withCancelled || item.status !== "cancelled"),
              }
            : previous,
        );
        return;
      }
      if (result.status === 401) return setLoad({ state: "signed-out" });
      setCancelled(undefined);
      setDoing(undefined);
      setNotice(result.fields?.form ?? formErrorMessage(result));
      setReload((count) => count + 1);
    },
    [withCancelled],
  );

  if (load.state === "signed-out") return <PanelGate next="/admin/agenda" />;
  if (load.state === "forbidden") return <PanelGate />;

  const step = (direction: 1 | -1) =>
    go(view, view === "month" ? shiftMonth(anchor, direction) : addDays(anchor, 7 * direction));
  const title =
    view === "day"
      ? anchor === today
        ? `Hoy, ${dateParts(anchor).weekday} ${dateParts(anchor).day}`
        : capital(formatDay(anchor))
      : view === "week"
        ? weekTitle(anchor, roomy)
        : capital(formatMonth(anchor));
  // Las flechas dicen a dónde llevan: "21 a 26 dic", "Enero".
  const unit = view === "month" ? "Mes" : "Semana";
  const target = (direction: 1 | -1) =>
    view === "month"
      ? capital(dateParts(shiftMonth(anchor, direction)).month)
      : weekTitle(addDays(anchor, 7 * direction), false);

  // Las citas y el horario de cada día, listos para dibujar.
  const planOf = (date: string): DayPlan | undefined =>
    load.state === "ready" ? planDay(date, load, now) : undefined;
  const todayPlan = from <= today && today <= to ? planOf(today) : undefined;
  const openOne = (appointment: AgendaAppointment) => setDoing({ what: "open", appointment });
  const fill = (date: string, time?: string) =>
    setDoing({ what: "new", date, ...(time ? { time } : {}) });

  return (
    <div className="mx-auto max-w-md px-4 pt-2.5 md:max-w-none md:px-5.5 md:pt-6">
      <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3 lg:gap-x-5">
        <div className="flex min-h-11 items-center gap-3 max-md:flex-1">
          <h1 className="flex-1 text-[2rem] text-balance lg:text-4xl">{title}</h1>
          {anchor !== today && (
            <button type="button" onClick={() => go(view, today)} className="btn-text">
              Hoy
            </button>
          )}
        </div>
        {view !== "day" && (
          <div className="order-3 flex w-full justify-between gap-2.5 md:order-none md:w-auto md:justify-start">
            <button
              type="button"
              aria-label={`${unit} anterior: ${target(-1)}`}
              onClick={() => step(-1)}
              className="btn-text pl-2"
            >
              <Icon name="previous" size={18} weight={2.2} />
              {target(-1)}
            </button>
            <button
              type="button"
              aria-label={`${unit} siguiente: ${target(1)}`}
              onClick={() => step(1)}
              className="btn-text pr-2"
            >
              {target(1)}
              <Icon name="next" size={18} weight={2.2} />
            </button>
          </div>
        )}
        <Segments
          label="Vista"
          options={VIEWS}
          selected={view}
          onSelect={(value) => go(value, anchor)}
          className="w-full md:ml-auto md:w-auto"
        />
      </header>

      {saved && (
        <Done
          text="Cita guardada."
          appointment={saved.appointment}
          message={saved.message}
          onClose={() => setSaved(undefined)}
        />
      )}
      {cancelled && (
        <Done
          text="Cita cancelada."
          appointment={cancelled}
          message={adminCancelMessage({ clientName: cancelled.client.name, ...cancelled })}
          onClose={() => setCancelled(undefined)}
        />
      )}
      {notice && (
        <p role="alert" className="mb-4 text-danger">
          {notice}
        </p>
      )}

      {view === "day" && (
        <div className="mb-4 md:max-w-md">
          <WeekStrip
            selected={anchor}
            onSelect={(date) => go("day", date)}
            about={(date) => {
              const plan = planOf(date);
              return { closed: Boolean(plan?.closed), load: plan?.load ?? 0 };
            }}
          />
        </div>
      )}
      {load.state === "loading" && <Loading label="Cargando la agenda" />}
      {load.state === "error" && (
        <LoadProblem
          what="la agenda"
          comfort="Tus citas siguen guardadas."
          error={load.error}
          onRetry={() => {
            setLoad({ state: "loading" });
            setReload((count) => count + 1);
          }}
        />
      )}
      {load.state === "ready" && view === "day" && (
        <DayView
          plan={planDay(anchor, load, now)}
          ahead={load.appointments}
          cancelled={load.appointments.filter(
            ({ date, status }) => date === anchor && status === "cancelled",
          )}
          withCancelled={withCancelled}
          onToggleCancelled={() => setWithCancelled(!withCancelled)}
          now={now}
          onOpen={openOne}
          onFill={(time) => fill(anchor, time)}
          onSchedule={() => setDoing({ what: "schedule", date: anchor })}
        />
      )}
      {load.state === "ready" &&
        view === "week" &&
        (wide ? (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_15.5rem]">
            <WeekGrid
              plans={weekDays(anchor).map((date) => planDay(date, load, now))}
              now={now}
              onOpen={openOne}
              onOpenDay={(date) => go("day", date)}
            />
            {todayPlan && (
              <TodayAside
                plan={todayPlan}
                ahead={load.appointments}
                now={now}
                onOpen={openOne}
                onFill={fill}
              />
            )}
          </div>
        ) : (
          <WeekGlance
            plans={weekDays(anchor).map((date) => planDay(date, load, now))}
            now={now}
            selected={anchor}
            onSelect={setAnchor}
            onOpen={openOne}
            onFill={fill}
          />
        ))}
      {load.state === "ready" && view === "month" && (
        <MonthView
          anchor={anchor}
          planOf={(date) => planDay(date, load, now)}
          now={now}
          selected={anchor}
          onSelect={setAnchor}
          onOpenDay={(date) => go("day", date)}
          onNew={anchor >= today ? fill : undefined}
        />
      )}

      {doing?.what === "open" && (
        <AppointmentSheet
          appointment={doing.appointment}
          now={now}
          onMark={(status) => mark(doing.appointment, status)}
          onEdit={() => setDoing({ what: "edit", appointment: doing.appointment })}
          onClose={() => setDoing(undefined)}
        />
      )}
      {doing?.what === "schedule" && load.state === "ready" && (
        <DaySchedule
          date={doing.date}
          today={today}
          exceptions={load.exceptions.filter((exception) => exception.date === doing.date)}
          onChanged={() => setReload((count) => count + 1)}
          onClose={() => setDoing(undefined)}
        />
      )}
      {(doing?.what === "new" || doing?.what === "edit") && load.state === "ready" && (
        <AppointmentForm
          key={doing.what}
          today={today}
          settings={load.settings}
          date={doing.what === "new" ? doing.date : doing.appointment.date}
          time={doing.what === "new" ? doing.time : undefined}
          client={doing.what === "new" ? doing.client : undefined}
          appointment={doing.what === "edit" ? doing.appointment : undefined}
          onClose={() => setDoing(undefined)}
          onSaved={(appointment) => {
            const before = doing.what === "edit" ? doing.appointment : undefined;
            // Mover la misma cita de la misma clienta avisa el cambio; crear, reasignar o cambiar
            // solo los servicios avisa la cita agendada.
            const moved =
              before &&
              before.client.id === appointment.client.id &&
              (before.date !== appointment.date || before.time !== appointment.time);
            const input = { clientName: appointment.client.name, ...appointment };
            // Se muestra el día donde quedó.
            if (view === "day" && appointment.date !== anchor) go("day", appointment.date);
            setSaved({
              appointment,
              message: moved ? adminMovedMessage(input) : adminBookedMessage(input),
            });
            setCancelled(undefined);
            setNotice(undefined);
            setDoing(undefined);
            setReload((count) => count + 1);
          }}
        />
      )}
    </div>
  );
}

// Lo que se acaba de guardar o cancelar, con el mensaje listo para avisarle a la clienta.
function Done({
  text,
  appointment,
  message,
  onClose,
}: {
  text: string;
  appointment: AgendaAppointment;
  message: string;
  onClose: () => void;
}) {
  const { client } = appointment;
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-surface-alt py-3 pr-2 pl-5"
    >
      <p className="flex-1 text-lg">{text}</p>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={onClose}
        className="flex size-11 items-center justify-center rounded-full hover:bg-surface"
      >
        <Icon name="close" />
      </button>
      {client.phone && (
        <a
          href={whatsappLink(client.phone, message)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn mr-3 mb-2 min-h-12.5 basis-full text-base md:basis-auto"
        >
          Avisar a {client.name} por WhatsApp
        </a>
      )}
    </div>
  );
}

// Un día: la próxima clienta (si es hoy), cuántas van, la línea de tiempo y, al final, el horario de
// ese día y las canceladas.
function DayView({
  plan,
  ahead,
  cancelled,
  withCancelled,
  onToggleCancelled,
  now,
  onOpen,
  onFill,
  onSchedule,
}: {
  plan: DayPlan;
  // Las citas de la semana, para la próxima clienta aunque sea otro día.
  ahead: readonly AgendaAppointment[];
  cancelled: readonly AgendaAppointment[];
  withCancelled: boolean;
  onToggleCancelled: () => void;
  now: Date;
  onOpen: (appointment: AgendaAppointment) => void;
  onFill: (time: string) => void;
  onSchedule: () => void;
}) {
  const today = bogotaDate(now);
  const nothing = plan.appointments.length === 0;
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-10">
      <div className="flex flex-col gap-4.5 lg:order-2">
        {plan.date === today && <NextClient appointments={ahead} now={now} onOpen={onOpen} />}
        <DayProgress plan={plan} now={now} />
      </div>
      <div>
        {plan.closed && nothing ? (
          <BirdScreen compact title={plan.closed === "Bloqueado" ? "Día bloqueado" : plan.closed}>
            Ese día no atiendes.
          </BirdScreen>
        ) : plan.date < today && nothing ? (
          <BirdScreen compact title="Sin citas">
            Ese día no tuviste ninguna.
          </BirdScreen>
        ) : (
          <DayTimeline
            plan={plan}
            now={now}
            onOpen={onOpen}
            onFill={onFill}
            onSchedule={onSchedule}
          />
        )}
        <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4">
          <button type="button" onClick={onSchedule} className="btn-line">
            Cambiar el horario de este día
          </button>
          <button
            type="button"
            aria-pressed={withCancelled}
            onClick={onToggleCancelled}
            className="btn-text self-center"
          >
            {withCancelled ? "Ocultar canceladas" : "Ver canceladas"}
          </button>
          {withCancelled &&
            (cancelled.length === 0 ? (
              <p className="text-center text-muted">No hay canceladas ese día.</p>
            ) : (
              <ul aria-label="Canceladas" className="border-b border-line">
                {cancelled.map((appointment) => (
                  <li key={appointment.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(appointment)}
                      className="list-row tap-row min-h-14"
                    >
                      <span className="flex-1">
                        {appointment.client.name}, {formatTime(appointment.time)}
                      </span>
                      <VisitMark state="cancelled" />
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      </div>
    </div>
  );
}

// Junto a la semana, en pantallas grandes: la próxima clienta y los huecos de hoy.
function TodayAside({
  plan,
  ahead,
  now,
  onOpen,
  onFill,
}: {
  plan: DayPlan;
  // Las citas de la semana, para la próxima clienta aunque sea otro día.
  ahead: readonly AgendaAppointment[];
  now: Date;
  onOpen: (appointment: AgendaAppointment) => void;
  onFill: (date: string, time: string) => void;
}) {
  return (
    <aside
      aria-label="Hoy"
      className="grid content-start items-start gap-5.5 md:max-xl:grid-cols-2 md:max-xl:pl-2"
    >
      <div className="flex flex-col gap-4">
        <NextClient appointments={ahead} now={now} onOpen={onOpen} />
        <DayProgress plan={plan} now={now} />
      </div>
      {plan.gaps.length > 0 && (
        <section aria-labelledby="huecos">
          <h2 id="huecos" className="mb-3 text-[1.75rem]">
            Huecos de hoy
          </h2>
          <ul className="border-b border-line">
            {plan.gaps.map((gap) => (
              <li key={gap.from}>
                <button
                  type="button"
                  onClick={() => onFill(plan.date, toTime(gap.from))}
                  className="list-row tap-row min-h-13.5 text-accent"
                >
                  <span className="w-23 shrink-0 font-medium">{formatTime(toTime(gap.from))}</span>
                  <span className="flex-1">{formatDuration(gap.minutes)}</span>
                  <span className="go">
                    <Icon name="plus" size={17} weight={2} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
