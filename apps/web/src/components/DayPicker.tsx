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
    <div className="flex flex-col gap-6">
      {months.map((month) => {
        const ofMonth = days.filter((day) => day.startsWith(month));
        const title = formatMonth(ofMonth[0] ?? "");
        return (
          <div key={month} role="group" aria-label={title} className="flex flex-col gap-2">
            <p className="font-display text-xl first-letter:uppercase">{title}</p>
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_INITIALS.map((initial, index) => (
                <span key={index} aria-hidden="true" className="text-sm text-muted">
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
                        className="flex h-12 items-center justify-center text-muted opacity-50"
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
                      className={`h-12 rounded-xl border font-medium ${
                        active
                          ? "border-primary bg-primary text-on-primary"
                          : "border-line bg-surface hover:border-accent"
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
    </div>
  );
}
