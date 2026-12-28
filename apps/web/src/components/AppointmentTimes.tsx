import { atTime, formatTime, needsExtensionMessage, type AdminTimes } from "@caro/shared";
import { useState } from "react";
import { ChoiceGrid } from "./ChoiceGrid";

// La hora elegida; `until`, si para eso hay que cerrar más tarde ese día.
export interface TimeChoice {
  time: string;
  until?: string;
}

interface Props {
  options: AdminTimes;
  // La hora que ya tiene la cita que se edita, si sigue siendo el mismo día.
  current?: string;
  selected: TimeChoice | undefined;
  onSelect: (choice: TimeChoice) => void;
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

// Las que se muestran de entrada: en punto, y media, y la primera de cada rato libre (la hora justo
// después de otra cita o de un descanso), que evita huecos en la agenda. Las demás, en «Más horas».
function mainTimes(times: string[]): Set<string> {
  const starts = new Set(times.map(minutesOf));
  return new Set(
    times.filter((time) => {
      const minutes = minutesOf(time);
      return minutes % 30 === 0 || minutes % 15 !== 0 || !starts.has(minutes - 15);
    }),
  );
}

const toOption = (time: string) => ({ value: time, label: formatTime(time) });

// Las horas libres de un día para la cita de Caro: mañana, tarde y, aparte, las que piden cerrar
// más tarde.
export function AppointmentTimes({ options, current, selected, onSelect }: Props) {
  const [showAll, setShowAll] = useState(false);
  const { times, late, closesAt } = options;

  const main = mainTimes([...times, ...late.map(({ time }) => time)]);
  const visible = (time: string) => showAll || main.has(time) || time === selected?.time;
  const lateVisible = late.filter(({ time }) => visible(time));
  const hidden = [...times, ...late.map(({ time }) => time)].some((time) => !visible(time));
  // Una cita de antes de un cambio de horario puede estar a una hora que hoy no se ofrece.
  const keepsOwn =
    current && !times.includes(current) && !late.some(({ time }) => time === current);

  const groups = [
    { label: "Hora actual", title: "Hora actual", times: keepsOwn ? [current] : [] },
    {
      label: "Horas de la mañana",
      title: "Mañana",
      times: times.filter((time) => time < "12:00" && visible(time)),
    },
    {
      label: "Horas de la tarde",
      title: "Tarde",
      times: times.filter((time) => time >= "12:00" && visible(time)),
    },
  ].filter((group) => group.times.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {closesAt === null ? (
        <p className="text-sm text-muted">Ese día no atiendes. Elige otro.</p>
      ) : (
        times.length + late.length === 0 && (
          <p className="text-sm text-muted">No quedan horas libres ese día. Prueba con otro.</p>
        )
      )}
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-2">
          <p className="text-sm text-muted">{group.title}</p>
          <ChoiceGrid
            label={group.label}
            options={group.times.map(toOption)}
            selected={selected?.time}
            onSelect={(time) => onSelect({ time })}
          />
        </div>
      ))}
      {closesAt !== null && lateVisible.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">
            Terminan después del cierre: ese día cierras {atTime(closesAt)}
          </p>
          <ChoiceGrid
            label="Horas que terminan después del cierre"
            options={lateVisible.map(({ time }) => toOption(time))}
            selected={selected?.time}
            onSelect={(time) => onSelect({ time, until: late.find((l) => l.time === time)?.until })}
          />
        </div>
      )}
      {hidden && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="h-11 self-start rounded-xl px-2 text-sm font-medium text-accent underline"
        >
          Más horas
        </button>
      )}
      {selected?.until && closesAt !== null && (
        <p className="rounded-xl bg-surface-alt p-3 text-sm">
          {needsExtensionMessage(selected.until, closesAt)}
        </p>
      )}
    </div>
  );
}
