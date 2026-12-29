import { EARLIEST_OPENING, formatTime, LATEST_CLOSING } from "@caro/shared";
import { useState } from "react";
import { toMinutes, toTime } from "../lib/day-plan";
import { daysLabel, weekdayName, type HoursGroup } from "../lib/week-hours";
import { HoursBar } from "./HoursBar";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

interface Props {
  group: HoursGroup;
  // El horario nuevo, para los días que quedaron elegidos.
  onApply: (group: HoursGroup) => void;
  onClose: () => void;
}

const STEP = 15;
const FIRST = toMinutes(EARLIEST_OPENING);
const LAST = toMinutes(LATEST_CLOSING);

// Cambiar el horario de un grupo de días. Los que se quitan conservan el que tenían.
export function HoursSheet({ group, onApply, onClose }: Props) {
  const [weekdays, setWeekdays] = useState(group.weekdays);
  const [open, setOpen] = useState(group.opensAt !== null);
  // Al abrir un día cerrado se propone el horario de siempre.
  const [opens, setOpens] = useState(toMinutes(group.opensAt ?? "09:00"));
  const [closes, setCloses] = useState(toMinutes(group.closesAt ?? "19:00"));

  function toggle(weekday: number) {
    setWeekdays((now) =>
      now.includes(weekday)
        ? now.filter((day) => day !== weekday)
        : [...now, weekday].sort((a, b) => a - b),
    );
  }

  return (
    <Sheet
      title={weekdays.length > 0 ? daysLabel(weekdays) : "Ningún día"}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={weekdays.length === 0}
          onClick={() =>
            onApply({
              weekdays,
              opensAt: open ? toTime(opens) : null,
              closesAt: open ? toTime(closes) : null,
            })
          }
          className="btn w-full"
        >
          Listo
        </button>
      }
    >
      <div role="group" aria-label="Días con este horario" className="grid grid-cols-6 gap-2">
        {[1, 2, 3, 4, 5, 6].map((weekday) => {
          const name = weekdayName(weekday);
          return (
            <button
              key={weekday}
              type="button"
              aria-pressed={weekdays.includes(weekday)}
              aria-label={name.charAt(0).toUpperCase() + name.slice(1)}
              onClick={() => toggle(weekday)}
              className="h-12.5 rounded-md border border-edge bg-surface text-[1.0625rem] font-medium uppercase hover:border-accent aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary"
            >
              {name[0]}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-muted">Quita o suma los días que tienen este horario.</p>

      {open ? (
        <>
          <div className="mt-5.5 flex flex-col gap-4.5">
            <TimeStepper
              label="Abres"
              value={opens}
              min={FIRST}
              max={closes - STEP}
              onChange={setOpens}
            />
            <TimeStepper
              label="Cierras"
              value={closes}
              min={opens + STEP}
              max={LAST}
              onChange={setCloses}
            />
          </div>
          <div className="mt-6">
            <HoursBar opensAt={toTime(opens)} closesAt={toTime(closes)} />
            <div aria-hidden="true" className="mt-1.5 flex justify-between text-sm text-muted">
              <span>{formatTime(EARLIEST_OPENING)}</span>
              <span>{formatTime(LATEST_CLOSING)}</span>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="btn-text mt-3.5">
            No atiendo estos días
          </button>
        </>
      ) : (
        <div className="mt-5.5">
          <p className="mb-4 text-lg">No atiendes estos días.</p>
          <button type="button" onClick={() => setOpen(true)} className="btn-line w-full">
            Abrir estos días
          </button>
        </div>
      )}
    </Sheet>
  );
}

// Una hora que se corre de a un cuarto.
function TimeStepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const button =
    "flex h-13.5 w-14 items-center justify-center rounded-md hover:bg-surface-alt disabled:opacity-30";
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5">{label}</p>
      <div className="flex items-center justify-between rounded-md border border-edge bg-surface">
        <button
          type="button"
          aria-label="Más temprano"
          disabled={value - STEP < min}
          onClick={() => onChange(value - STEP)}
          className={button}
        >
          <Icon name="minus" />
        </button>
        <span aria-live="polite" className="text-xl font-medium tabular-nums">
          {formatTime(toTime(value))}
        </span>
        <button
          type="button"
          aria-label="Más tarde"
          disabled={value + STEP > max}
          onClick={() => onChange(value + STEP)}
          className={button}
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}
