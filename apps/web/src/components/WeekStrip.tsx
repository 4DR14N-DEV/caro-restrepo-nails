import { addDays, dateParts, formatDay, weekDays } from "@caro/shared";
import { Icon } from "./Icon";

export interface StripDay {
  // No se atiende: se ve más tenue.
  closed: boolean;
  // Cuánto está ocupado, de 0 a 100.
  load?: number;
}

interface Props {
  // La fecha elegida: se muestra su semana, de lunes a sábado.
  selected: string;
  onSelect: (date: string) => void;
  about: (date: string) => StripDay;
  // Los días anteriores no se pueden elegir (al agendar).
  min?: string;
}

const arrow =
  "flex h-15.5 items-center justify-center rounded-md text-muted hover:bg-surface-alt hover:text-ink disabled:opacity-30";

// Los días de la semana para elegir uno, con flechas a la semana anterior y a la siguiente. La
// rayita dice qué tan lleno está.
export function WeekStrip({ selected, onSelect, about, min }: Props) {
  const days = weekDays(selected);
  const earlier = addDays(selected, -7);
  return (
    <div
      role="group"
      aria-label="Días de la semana"
      className="grid grid-cols-[1.75rem_repeat(6,minmax(0,1fr))_1.75rem] gap-1.25"
    >
      <button
        type="button"
        aria-label="Semana anterior"
        disabled={min !== undefined && (days[0] ?? "") <= min}
        onClick={() => onSelect(min && earlier < min ? min : earlier)}
        className={arrow}
      >
        <Icon name="previous" size={18} />
      </button>
      {days.map((date) => {
        const { weekday, day } = dateParts(date);
        const { closed, load } = about(date);
        const active = date === selected;
        return (
          <button
            key={date}
            type="button"
            aria-pressed={active}
            disabled={min !== undefined && date < min}
            onClick={() => onSelect(date)}
            className={`relative flex h-15.5 flex-col items-center justify-center gap-px rounded-lg disabled:opacity-40 ${
              active
                ? "bg-primary text-on-primary"
                : closed
                  ? "text-muted hover:bg-surface-alt"
                  : "bg-surface hover:bg-surface-alt"
            }`}
          >
            <span className="sr-only">
              {formatDay(date)}
              {closed && ", no atiendes"}
            </span>
            <span aria-hidden="true" className="text-[0.8125rem] uppercase">
              {weekday[0]}
            </span>
            <span aria-hidden="true" className="text-xl leading-tight font-semibold">
              {day}
            </span>
            {load !== undefined && (
              <span
                aria-hidden="true"
                className={`h-1.25 rounded-full ${active ? "bg-on-primary" : "bg-primary"}`}
                style={{ width: load === 0 ? 0 : `${12 + load * 0.18}px` }}
              />
            )}
          </button>
        );
      })}
      <button
        type="button"
        aria-label="Semana siguiente"
        onClick={() => onSelect(addDays(selected, 7))}
        className={arrow}
      >
        <Icon name="next" size={18} />
      </button>
    </div>
  );
}
