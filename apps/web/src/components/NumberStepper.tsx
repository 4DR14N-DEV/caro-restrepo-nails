import { useId, useState } from "react";
import { Icon } from "./Icon";

interface Props {
  label: string;
  // Lo que se lee al lado del campo, si no alcanza con la etiqueta.
  hint?: string | undefined;
  error?: string | undefined;
  // Un campo vacío o mal escrito es NaN: lo rechaza la validación, nunca se toma como 0.
  value: number;
  onChange: (value: number) => void;
  // Cómo se lee ("$60.000", "1 h 30 min"). Al escribir se ve el número solo.
  format: (value: number) => string;
  step: number;
  min: number;
  max: number;
  // Sin etiqueta a la vista, cuando la frase de al lado ya la dice.
  bare?: boolean;
}

// Caro puede escribir "25.000" o "$25000". Los puntos solo se quitan si son de miles
// ("1.500.000"); "25.5" queda como decimal y el esquema lo rechaza, en vez de guardar
// 255 sin avisar. Vacío no es 0.
function toNumber(value: string): number {
  const text = value.replace(/[$\s]/g, "");
  const digits = /^\d{1,3}(\.\d{3})+$/.test(text) ? text.replaceAll(".", "") : text;
  return digits === "" ? Number.NaN : Number(digits);
}

const button =
  "flex h-13.5 w-14 shrink-0 items-center justify-center rounded-md text-accent hover:bg-soft disabled:opacity-30";

// Un número que se cambia con − y +, o tocándolo para escribirlo.
export function NumberStepper({
  label,
  hint,
  error,
  value,
  onChange,
  format,
  step,
  min,
  max,
  bare = false,
}: Props) {
  const id = useId();
  // Lo que se está escribiendo; sin nada, se ve el valor con su formato.
  const [typing, setTyping] = useState<string>();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");

  // De un número fuera de paso se va al múltiplo que sigue: de 50 minutos, con +, a 60.
  function move(direction: 1 | -1) {
    const from = Number.isFinite(value) ? value : min;
    const next =
      direction === 1 ? (Math.floor(from / step) + 1) * step : (Math.ceil(from / step) - 1) * step;
    setTyping(undefined);
    onChange(Math.min(max, Math.max(min, next)));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={bare ? "sr-only" : undefined}>
        {label}
      </label>
      <div
        className={`flex items-center justify-between rounded-md border bg-surface outline-accent has-[input:focus]:outline-2 ${error ? "border-danger" : "border-edge"}`}
      >
        <button
          type="button"
          aria-label={`Menos: ${label}`}
          disabled={value <= min}
          onClick={() => move(-1)}
          className={button}
        >
          <Icon name="minus" />
        </button>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={typing ?? (Number.isFinite(value) ? format(value) : "")}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onFocus={(event) => {
            setTyping(Number.isFinite(value) ? String(value) : "");
            const input = event.currentTarget;
            requestAnimationFrame(() => input.select());
          }}
          onBlur={() => setTyping(undefined)}
          onChange={(event) => {
            setTyping(event.target.value);
            onChange(toNumber(event.target.value));
          }}
          className="h-13.5 min-w-0 flex-1 bg-transparent text-center text-xl font-medium tabular-nums outline-none"
        />
        <button
          type="button"
          aria-label={`Más: ${label}`}
          disabled={value >= max}
          onClick={() => move(1)}
          className={button}
        >
          <Icon name="plus" />
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-[0.9375rem] text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[0.9375rem] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
