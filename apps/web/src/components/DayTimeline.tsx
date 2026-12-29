import {
  bogotaDate,
  formatDuration,
  formatPrice,
  joinNames,
  type AgendaAppointment,
} from "@caro/shared";
import { endOf, hourMark, toMinutes, toTime, type DayPlan } from "../lib/day-plan";
import { bogotaTime } from "../lib/home";
import { Icon } from "./Icon";

interface Props {
  plan: DayPlan;
  now: Date;
  onOpen: (appointment: AgendaAppointment) => void;
  // Agendar en un hueco, desde esa hora.
  onFill: (time: string) => void;
  // Tocar un bloqueo o un descanso abre el horario del día.
  onSchedule: () => void;
}

// Cuánto mide un minuto, en píxeles.
const SCALE = 1.2;

// Una cita ya pasó si terminó, la haya marcado Caro o no.
export const isOver = (appointment: AgendaAppointment, now: Date) =>
  appointment.status !== "scheduled" ||
  appointment.date < bogotaDate(now) ||
  (appointment.date === bogotaDate(now) && endOf(appointment) <= toMinutes(bogotaTime(now)));

// El día a escala: las citas, los descansos y los huecos, que se tocan para agendar.
export function DayTimeline({ plan, now, onOpen, onFill, onSchedule }: Props) {
  const start = Math.floor(plan.opens / 60) * 60;
  const end = Math.ceil(plan.closes / 60) * 60;
  const top = (minutes: number) => Math.round((minutes - start) * SCALE);
  const height = (minutes: number) => Math.max(34, Math.round(minutes * SCALE) - 4);
  const marks = Array.from({ length: (end - start) / 60 + 1 }, (_, index) => start + index * 60);
  const current = toMinutes(bogotaTime(now));
  const showNow = plan.date === bogotaDate(now) && current >= start && current <= end;
  const box =
    "absolute right-0 left-13.5 flex gap-3 overflow-hidden rounded-md px-3.5 text-left leading-snug";

  return (
    <section aria-label="Agenda del día" className="relative my-3" style={{ height: top(end) + 1 }}>
      {marks.map((minutes) => (
        <div
          key={minutes}
          aria-hidden="true"
          className="absolute inset-x-0 flex h-0 items-center gap-2"
          style={{ top: top(minutes) }}
        >
          <span className="w-11 text-right text-[0.8125rem] text-muted">
            {/* La hora de ahora tapa a la marca que tenga encima. */}
            {showNow && Math.abs(minutes - current) < 15 ? "" : hourMark(minutes)}
          </span>
          <span className="h-px flex-1 bg-line" />
        </div>
      ))}

      <ol>
        {[
          ...plan.appointments.map((appointment) => {
            const { status, durationMinutes } = appointment;
            const from = toMinutes(appointment.time);
            const over = isOver(appointment, now);
            const long = durationMinutes >= 45;
            return {
              from,
              item: (
                <button
                  type="button"
                  onClick={() => onOpen(appointment)}
                  className={`${box} border ${long ? "items-start py-2.5" : "items-center"} ${
                    over ? "border-line bg-canvas" : "border-transparent bg-soft"
                  } hover:border-accent`}
                  style={{ top: top(from) + 2, height: height(durationMinutes) }}
                >
                  <span className="min-w-0 flex-1">
                    <strong className="font-semibold">{appointment.client.name}</strong>
                    {long ? <br /> : " "}
                    <span className="text-[0.9375rem]">
                      {joinNames(appointment.services)}
                      {!over && `, ${formatPrice(appointment.totalPriceCop)}`}
                    </span>
                  </span>
                  {status === "completed" ? (
                    <span role="img" aria-label="Completada">
                      <Icon name="check" size={22} weight={2} />
                    </span>
                  ) : (
                    over && (
                      <span className="shrink-0 text-[0.8125rem] text-muted">
                        {status === "no_show" ? "No asistió" : "Por marcar"}
                      </span>
                    )
                  )}
                </button>
              ),
              key: appointment.id,
            };
          }),
          ...plan.blocks.map((block) => ({
            from: block.from,
            key: block.id,
            item: (
              <button
                type="button"
                onClick={onSchedule}
                className={`${box} stripes items-center text-[0.9375rem] text-muted hover:text-ink`}
                style={{ top: top(block.from) + 2, height: height(block.to - block.from) }}
              >
                {block.label}
              </button>
            ),
          })),
          ...plan.gaps.map((gap) => ({
            from: gap.from,
            key: `hueco-${gap.from}`,
            item: (
              <button
                type="button"
                onClick={() => onFill(toTime(gap.from))}
                className={`${box} items-center justify-between border border-dashed border-accent bg-canvas text-accent hover:bg-soft`}
                style={{ top: top(gap.from) + 2, height: height(gap.minutes) }}
              >
                <strong className="font-semibold whitespace-nowrap">
                  {formatDuration(gap.minutes)} libres
                </strong>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span>
                    Agendar<span className="max-[22rem]:sr-only"> aquí</span>
                  </span>
                  <Icon name="plus" weight={2} />
                </span>
              </button>
            ),
          })),
        ]
          .sort((a, b) => a.from - b.from)
          .map(({ key, item }) => (
            <li key={key}>{item}</li>
          ))}
      </ol>

      {showNow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 flex h-0 items-center"
          style={{ top: top(current) }}
        >
          <span className="rounded-full bg-primary px-1.25 py-0.5 text-[0.8125rem] font-semibold text-on-primary">
            {hourMark(current - (current % 60)).split(" ")[0]}:
            {String(current % 60).padStart(2, "0")}
          </span>
          <span className="h-0.5 flex-1 bg-primary" />
        </div>
      )}
    </section>
  );
}
