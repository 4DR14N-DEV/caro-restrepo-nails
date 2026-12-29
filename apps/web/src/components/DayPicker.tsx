import { formatDay, formatMonth, monthGrid } from "@caro/shared";

interface Props {
  // Días en los que se puede agendar, en orden ("2026-11-23").
  days: readonly string[];
  selected: string | undefined;
  onSelect: (day: string) => void;
}

const WEEKDAY_INITIALS = ["L", "M", "M", "J", "V", "S", "D"];

// Las semanas de un mes que tienen algún día libre, desde la primera hasta la última.
function openWeeks(days: readonly string[]): string[][] {
  const [first = ""] = days;
  const last = days.at(-1) ?? first;
  return monthGrid(first).weeks.filter(
    (week) => (week[6] ?? "") >= first && (week[0] ?? "") <= last,
  );
}

// Un calendario por mes para elegir el día. Los días sin atención se ven, pero no se tocan.
export function DayPicker({ days, selected, onSelect }: Props) {
  const months = [...new Set(days.map((day) => day.slice(0, 7)))];
  const open = new Set(days);

  return (
    <div className="flex flex-col gap-7">
      {months.map((month) => {
        const ofMonth = days.filter((day) => day.startsWith(month));
        const title = formatMonth(ofMonth[0] ?? "");
        return (
          <div key={month} role="group" aria-label={title} className="flex flex-col gap-2">
            <p className="font-display text-2xl leading-tight font-medium first-letter:uppercase lining-nums">
              {title}
            </p>
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_INITIALS.map((initial, index) => (
                <span key={index} aria-hidden="true" className="pb-1 text-sm text-muted">
                  {initial}
                </span>
              ))}
              {openWeeks(ofMonth)
                .flat()
                .map((day) => {
                  const number = Number(day.slice(8));
                  if (!day.startsWith(month)) return <span key={day} />;
                  if (!open.has(day)) {
                    return (
                      <span
                        key={day}
                        aria-hidden="true"
                        className="flex h-12 items-center justify-center text-[0.9375rem] text-muted"
                      >
                        {number}
                      </span>
                    );
                  }
                  const active = day === selected;
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-label={formatDay(day)}
                      aria-pressed={active}
                      onClick={() => onSelect(day)}
                      className={`mx-auto h-12 w-full max-w-12 rounded-full text-[1.0625rem] font-medium ${
                        active
                          ? "bg-primary text-on-primary"
                          : "bg-soft hover:outline-2 hover:-outline-offset-2 hover:outline-accent"
                      }`}
                    >
                      {number}
                    </button>
                  );
                })}
            </div>
          </div>
        );
      })}
      <p className="-mt-2 text-muted">Los días en círculo tienen horas libres.</p>
    </div>
  );
}
