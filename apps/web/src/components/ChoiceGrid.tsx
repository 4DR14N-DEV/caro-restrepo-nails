interface Props {
  // Nombre del grupo para lectores de pantalla ("Días", "Horas").
  label: string;
  options: { value: string; label: string }[];
  selected: string | undefined;
  onSelect: (value: string) => void;
}

// Botones grandes para elegir una sola opción (un día, una hora).
export function ChoiceGrid({ label, options, selected, onSelect }: Props) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
      {options.map((option) => {
        const active = option.value === selected;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(option.value)}
            className={`min-h-12.5 rounded-md border px-1 font-medium tabular-nums ${
              active
                ? "border-primary bg-primary text-on-primary"
                : "border-line bg-surface hover:border-accent"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
