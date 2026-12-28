import { formatTime } from "@caro/shared";
import { ChoiceGrid } from "./ChoiceGrid";

interface Props {
  times: readonly string[];
  selected: string | undefined;
  onSelect: (time: string) => void;
}

// Las horas libres de un día, separadas en mañana y tarde.
export function TimePicker({ times, selected, onSelect }: Props) {
  const groups = [
    { title: "Mañana", label: "Horas de la mañana", times: times.filter((time) => time < "12:00") },
    { title: "Tarde", label: "Horas de la tarde", times: times.filter((time) => time >= "12:00") },
  ].filter((group) => group.times.length > 0);

  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-2">
          <p className="font-display text-xl">{group.title}</p>
          <ChoiceGrid
            label={group.label}
            options={group.times.map((time) => ({ value: time, label: formatTime(time) }))}
            selected={selected}
            onSelect={onSelect}
          />
        </div>
      ))}
    </div>
  );
}
