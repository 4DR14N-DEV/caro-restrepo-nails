import { useId, useState, type InputHTMLAttributes } from "react";

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}

// Campo de texto con etiqueta, ayuda y error asociados para lectores de pantalla. Los de contraseña
// traen un botón para verla.
export function TextField({ label, hint, error, type, className, ...input }: TextFieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-1.5 text-left">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          type={secret && shown ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`field ${secret ? "pr-24" : ""} ${className ?? ""}`}
          {...input}
        />
        {secret && (
          <button
            type="button"
            aria-label={`${shown ? "Ocultar" : "Ver"}: ${label}`}
            onClick={() => setShown(!shown)}
            className="btn-text absolute top-1 right-1.5 justify-center px-2.5"
          >
            {shown ? "Ocultar" : "Ver"}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-[0.9375rem] text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-[0.9375rem] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
