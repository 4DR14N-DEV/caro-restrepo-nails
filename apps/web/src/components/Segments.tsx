interface Props<Value extends string> {
  label: string;
  options: readonly { value: Value; label: string }[];
  selected: Value;
  onSelect: (value: Value) => void;
  className?: string;
}

// Unas pocas opciones, una al lado de la otra, para cambiar lo que se ve.
export function Segments<Value extends string>({
  label,
  options,
  selected,
  onSelect,
  className = "",
}: Props<Value>) {
  return (
    <div role="group" aria-label={label} className={`flex rounded-lg bg-soft/70 p-1 ${className}`}>
      {options.map((option) => {
        const active = option.value === selected;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(option.value)}
            className={`min-h-11 flex-1 rounded-md px-3 lg:px-4 ${
              active
                ? "bg-primary font-semibold text-on-primary shadow-sm"
                : "font-medium text-accent hover:bg-surface"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
