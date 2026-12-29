interface Props {
  label: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  describedBy?: string;
}

// Interruptor: prende o apaga algo en el momento, sin guardar aparte.
export function Switch({ label, checked, onChange, disabled, describedBy }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={onChange}
      className="flex h-12 w-14 shrink-0 items-center disabled:opacity-60"
    >
      <span
        className={`flex h-7.5 w-13 items-center rounded-full p-0.75 transition-colors motion-reduce:transition-none ${checked ? "bg-primary" : "bg-edge"}`}
      >
        <span
          className={`size-6 rounded-full transition-transform motion-reduce:transition-none ${checked ? "translate-x-5.5 bg-on-primary" : "bg-surface"}`}
        />
      </span>
    </button>
  );
}
