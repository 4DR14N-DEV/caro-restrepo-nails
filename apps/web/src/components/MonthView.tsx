import { formatDay, formatMonth, monthGrid } from "@caro/shared";
import { daySummary, type DayPlan } from "../lib/day-plan";

interface Props {
  // Cualquier fecha del mes.
  anchor: string;
  planOf: (date: string) => DayPlan;
  now: Date;
  selected: string;
  onSelect: (date: string) => void;
  onOpenDay: (date: string) => void;
  // Agendar ese día; sin función, ya pasó o no se atiende.
  onNew: ((date: string) => void) | undefined;
}

const WEEKDAY_INITIALS = ["L", "M", "M", "J", "V", "S", "D"];

// El mes: el color llena cada día según lo ocupado que está. Al tocar uno, su resumen y cómo seguir.
export function MonthView({ anchor, planOf, now, selected, onSelect, onOpenDay, onNew }: Props) {
  const month = anchor.slice(0, 7);
  const plan = planOf(selected);
  const [first, second] = daySummary(plan, now);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-10">
      <div>
        <div
          role="group"
          aria-label={formatMonth(anchor)}
          className="grid grid-cols-7 gap-1.5 text-center"
        >
          {WEEKDAY_INITIALS.map((initial, index) => (
            <span key={index} aria-hidden="true" className="pb-0.5 text-sm text-muted">
              {initial}
            </span>
          ))}
          {monthGrid(anchor)
            .weeks.flat()
            .map((date) => {
              const day = planOf(date);
              if (!date.startsWith(month)) return <span key={date} />;
              const active = date === selected;
              const empty = day.closed && day.appointments.length === 0;
              const state = day.closed ?? `ocupado al ${day.load} por ciento`;
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${formatDay(date)}, ${state.toLowerCase()}`}
                  onClick={() => onSelect(date)}
                  className={`relative h-14.5 overflow-hidden rounded-md text-[1.0625rem] font-medium md:h-20 ${
                    empty ? "text-muted" : "bg-surface"
                  } ${
                    active
                      ? "ring-2 ring-accent ring-inset"
                      : empty
                        ? "hover:bg-surface-alt"
                        : "ring-1 ring-line ring-inset hover:ring-accent"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 ${active ? "bg-primary" : "bg-soft"}`}
                    style={{ height: `${day.load}%` }}
                  />
                  <span className={`relative ${active && day.load > 55 ? "text-on-primary" : ""}`}>
                    {Number(date.slice(8))}
                  </span>
                  {day.closed === "Bloqueado" && (
                    <span
                      aria-hidden="true"
                      className="stripes absolute inset-x-0 bottom-0 h-1.5"
                    />
                  )}
                </button>
              );
            })}
        </div>
        <p className="mt-3.5 text-muted">Cuanto más color, más lleno está el día.</p>
      </div>

      <section aria-label="Día elegido" aria-live="polite" className="pt-6 lg:pt-7">
        <h2 className="text-[2rem] text-balance first-letter:uppercase">{formatDay(selected)}</h2>
        <p className="mt-1.5 mb-4.5">
          {first}
          <br />
          <span className="text-muted">{second}</span>
        </p>
        <div className="grid auto-cols-fr grid-flow-col gap-2.5">
          <button
            type="button"
            onClick={() => onOpenDay(selected)}
            className="btn min-h-12.5 px-3 text-base"
          >
            Abrir el día
          </button>
          {onNew && !plan.closed && (
            <button type="button" onClick={() => onNew(selected)} className="btn-line px-3">
              Agendar
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
