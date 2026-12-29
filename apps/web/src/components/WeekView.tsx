import {
  bogotaDate,
  dateParts,
  formatDay,
  formatDuration,
  joinNames,
  type AgendaAppointment,
} from "@caro/shared";
import {
  daySummary,
  hourMark,
  shortService,
  toMinutes,
  toTime,
  visitProgress,
  visitState,
  type DayPlan,
} from "../lib/day-plan";
import { bogotaTime, firstName } from "../lib/home";
import { Icon } from "./Icon";
import { VISIT_TONES, VisitMark } from "./VisitMark";

interface Props {
  // De lunes a sábado.
  plans: readonly DayPlan[];
  now: Date;
  selected: string;
  onSelect: (date: string) => void;
  onOpen: (appointment: AgendaAppointment) => void;
  onFill: (date: string, time: string) => void;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const shortDay = (date: string) => capital(dateParts(date).weekday.slice(0, 3));

// El horario que abarca toda la semana, en horas enteras.
function frame(plans: readonly DayPlan[]) {
  const open = plans.filter((plan) => !plan.closed || plan.appointments.length > 0);
  const from = open.length ? Math.min(...open.map(({ opens }) => opens)) : 9 * 60;
  const to = open.length ? Math.max(...open.map(({ closes }) => closes)) : 19 * 60;
  return { from: Math.floor(from / 60) * 60, to: Math.ceil(to / 60) * 60 };
}

// La semana en el celular: seis columnas a escala con las iniciales, y debajo el día que se toca.
export function WeekGlance({ plans, now, selected, onSelect, onOpen, onFill }: Props) {
  const { from, to } = frame(plans);
  const scale = 370 / (to - from);
  const today = bogotaDate(now);
  const plan = plans.find(({ date }) => date === selected) ?? plans[0];
  const marks = [];
  for (let minutes = from; minutes <= to; minutes += 180) marks.push(minutes);

  return (
    <>
      <section aria-label="La semana de un vistazo" className="relative h-108">
        {marks.map((minutes) => (
          <div
            key={minutes}
            aria-hidden="true"
            className="absolute inset-x-0 flex h-0 items-center gap-1.5"
            style={{ top: 59 + (minutes - from) * scale }}
          >
            <span className="w-5 text-right text-[0.8125rem] text-muted">
              {hourMark(minutes).split(" ")[0]}
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        <div className="absolute inset-y-0 right-0 left-7 grid grid-cols-6 gap-1.25">
          {plans.map((day) => {
            const active = day.date === plan?.date;
            const [first, second] = daySummary(day, now);
            return (
              <button
                key={day.date}
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(day.date)}
                className="relative flex flex-col text-center"
              >
                <span className="sr-only">{`${formatDay(day.date)}: ${first}. ${second}`}</span>
                <span
                  aria-hidden="true"
                  className={`block h-14 rounded-t-md pt-1.25 leading-[1.15] ${
                    active ? "bg-primary text-on-primary" : day.closed ? "text-muted" : ""
                  }`}
                >
                  <span className="block text-[0.8125rem]">{shortDay(day.date)}</span>
                  <strong className="text-xl font-semibold">{dateParts(day.date).day}</strong>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative block flex-1 overflow-hidden rounded-b-md ${
                    active ? "bg-soft" : day.closed ? "" : "bg-surface"
                  }`}
                >
                  {day.blocks.map((block) => (
                    <span
                      key={block.id}
                      className="stripes absolute inset-x-0"
                      style={{
                        top: (block.from - from) * scale,
                        height: (block.to - block.from) * scale,
                      }}
                    />
                  ))}
                  {day.appointments.map((appointment) => (
                    <span
                      key={appointment.id}
                      className={`absolute inset-x-0.75 grid place-items-center overflow-hidden rounded-sm border text-[0.9375rem] leading-none font-medium ${
                        visitState(appointment, now) === "next" && active
                          ? "border-transparent bg-primary text-on-primary"
                          : VISIT_TONES[visitState(appointment, now)]
                      }`}
                      style={{
                        top: 3 + (toMinutes(appointment.time) - from) * scale,
                        height: Math.max(12, appointment.durationMinutes * scale - 3),
                      }}
                    >
                      {appointment.client.name[0]}
                    </span>
                  ))}
                  {day.closed && (
                    <span className="absolute inset-0 grid place-items-center text-[0.75rem] text-muted">
                      {day.closed}
                    </span>
                  )}
                  {day.date === today && (
                    <span
                      className="absolute inset-x-0 h-0.5 bg-ink"
                      style={{ top: (toMinutes(bogotaTime(now)) - from) * scale }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      {plan && (
        <DayList
          key={plan.date}
          plan={plan}
          now={now}
          onOpen={onOpen}
          onFill={(time) => onFill(plan.date, time)}
        />
      )}
    </>
  );
}

// Un día en filas: sus citas y sus huecos, en orden.
function DayList({
  plan,
  now,
  onOpen,
  onFill,
}: {
  plan: DayPlan;
  now: Date;
  onOpen: (appointment: AgendaAppointment) => void;
  onFill: (time: string) => void;
}) {
  const [first, second] = daySummary(plan, now);
  const clock = (time: string) => hourClock(time);
  return (
    <section aria-label={formatDay(plan.date)} className="step-in pt-6">
      <h2 className="text-[2rem] first-letter:uppercase">{formatDay(plan.date)}</h2>
      <p className="mt-1.5 mb-3.5">
        {first}
        <br />
        <span className="text-muted">{second}</span>
      </p>
      <ul className="border-b border-line empty:border-0">
        {[
          ...plan.appointments.map((appointment) => ({
            at: toMinutes(appointment.time),
            row: (
              <button
                type="button"
                onClick={() => onOpen(appointment)}
                className="list-row tap-row min-h-17 py-2"
              >
                <span className="w-12 shrink-0 tabular-nums">{clock(appointment.time)}</span>
                <span className="flex-1 leading-snug">
                  <span className="text-lg">{appointment.client.name}</span>
                  <br />
                  <span className="text-muted">
                    {joinNames(appointment.services)}, {formatDuration(appointment.durationMinutes)}
                  </span>
                </span>
                <VisitMark state={visitState(appointment, now)} />
              </button>
            ),
          })),
          ...plan.blocks.map((block) => ({
            at: block.from,
            row: (
              <p className="list-row min-h-13 text-muted">
                <span className="w-12 shrink-0 tabular-nums">{clock(toTime(block.from))}</span>
                <span className="flex-1">{block.label}</span>
              </p>
            ),
          })),
          ...plan.gaps.map((gap) => ({
            at: gap.from,
            row: (
              <button
                type="button"
                onClick={() => onFill(toTime(gap.from))}
                className="list-row tap-row min-h-13 font-medium text-accent"
              >
                <span className="w-12 shrink-0 tabular-nums">{clock(toTime(gap.from))}</span>
                <span className="flex-1">{formatDuration(gap.minutes)} libres</span>
                Agendar
                <span className="go">
                  <Icon name="plus" size={17} weight={2} />
                </span>
              </button>
            ),
          })),
        ]
          .sort((a, b) => a.at - b.at)
          .map(({ at, row }) => (
            <li key={at}>{row}</li>
          ))}
      </ul>
    </section>
  );
}

// "14:30" → "2:30": en una lista en orden se entiende sin "p. m.".
function hourClock(time: string): string {
  const minutes = toMinutes(time);
  return `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, "0")}`;
}

// La semana en tablet y computador: una columna por día, con los nombres. Tocar el encabezado abre
// el día.
export function WeekGrid({
  plans,
  now,
  onOpenDay,
  onOpen,
}: Pick<Props, "plans" | "now" | "onOpen"> & { onOpenDay: (date: string) => void }) {
  const { from, to } = frame(plans);
  const scale = 1.09;
  const today = bogotaDate(now);
  const columns = "grid grid-cols-[2.5rem_repeat(6,minmax(0,1fr))] gap-1.5";
  const marks = Array.from({ length: (to - from) / 60 + 1 }, (_, index) => from + index * 60);

  return (
    <section aria-label="La semana">
      <div className={`${columns} mb-2`}>
        <span />
        {plans.map((plan) => {
          const [first, second] = daySummary(plan, now);
          return (
            <button
              key={plan.date}
              type="button"
              onClick={() => onOpenDay(plan.date)}
              className={`relative flex min-h-11 items-baseline justify-center gap-1.5 rounded-md pt-2 ${
                plan.date === today
                  ? "bg-primary text-on-primary hover:bg-primary-hover"
                  : `hover:bg-soft ${plan.closed ? "text-muted" : ""}`
              }`}
            >
              <span className="sr-only">
                {`Abrir ${formatDay(plan.date)}: ${first}. ${second}`}
              </span>
              <span aria-hidden="true" className="text-sm">
                {shortDay(plan.date)}
              </span>
              <strong aria-hidden="true" className="text-lg font-semibold">
                {dateParts(plan.date).day}
              </strong>
            </button>
          );
        })}
      </div>
      <div className="relative" style={{ height: (to - from) * scale + 12 }}>
        {marks.map((minutes) => (
          <div
            key={minutes}
            aria-hidden="true"
            className="absolute inset-x-0 flex h-0 items-center gap-1.5"
            style={{ top: (minutes - from) * scale }}
          >
            <span className="w-9.5 text-right text-[0.8125rem] text-muted">
              {hourMark(minutes)}
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        <div className={`${columns} absolute inset-0`}>
          <span />
          {plans.map((plan) => (
            <div key={plan.date} className="relative">
              {plan.closed && (
                <p className="absolute inset-x-0 top-[45%] bg-canvas text-center text-[0.9375rem] text-muted">
                  {plan.closed}
                </p>
              )}
              {plan.blocks.map((block) => (
                <p
                  key={block.id}
                  className="stripes absolute inset-x-0 overflow-hidden rounded-md px-2 py-1 text-[0.8125rem] leading-tight text-muted"
                  style={{
                    top: (block.from - from) * scale + 1,
                    height: (block.to - block.from) * scale - 3,
                  }}
                >
                  {block.label}
                </p>
              ))}
              {plan.appointments.map((appointment) => {
                const long = appointment.durationMinutes >= 60;
                const state = visitState(appointment, now);
                return (
                  <button
                    key={appointment.id}
                    type="button"
                    onClick={() => onOpen(appointment)}
                    className={`pick absolute inset-x-0 flex flex-col overflow-hidden rounded-md border px-2 py-1.25 text-left text-[0.9375rem] leading-tight ${
                      long ? "" : "justify-center"
                    } ${VISIT_TONES[state]}`}
                    style={{
                      top: (toMinutes(appointment.time) - from) * scale + 1,
                      height: appointment.durationMinutes * scale - 3,
                      isolation: "isolate",
                    }}
                  >
                    {state === "now" && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 -z-1 bg-primary/25"
                        style={{ height: `${visitProgress(appointment, now) * 100}%` }}
                      />
                    )}
                    <strong className="w-full truncate font-semibold">
                      {firstName(appointment.client.name)}
                    </strong>
                    {long && (
                      <span className="text-sm">
                        {joinNames(appointment.services.map(shortService))}
                      </span>
                    )}
                  </button>
                );
              })}
              {plan.date === today && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 h-0.5 bg-primary"
                  style={{ top: (toMinutes(bogotaTime(now)) - from) * scale }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
