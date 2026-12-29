import { askCaro } from "../lib/contact";
import { BirdScreen } from "./BirdScreen";

interface Props {
  // Qué no cargó, en la frase "No pudimos cargar tus citas".
  what: string;
  // Lo que tranquiliza: "Siguen guardadas."
  comfort?: string;
  // El código de error de la API: "network" es que no hay internet.
  error: string;
  onRetry: () => void;
  // Ofrecer escribirle a Caro (a ella no).
  contact?: boolean;
}

// La página no cargó, por falta de internet o por otra cosa, y cómo seguir.
export function LoadProblem({ what, comfort, error, onRetry, contact = false }: Props) {
  const offline = error === "network";
  return (
    <BirdScreen
      alert
      title={offline ? "No hay internet" : `No pudimos cargar ${what}`}
      actions={
        <>
          <button type="button" onClick={onRetry} className="btn shine w-full">
            Intentar de nuevo
          </button>
          {contact && (
            <a href={askCaro()} target="_blank" rel="noopener noreferrer" className="btn-text mt-2">
              Escribirle a Caro
            </a>
          )}
        </>
      }
    >
      {offline
        ? "Revisa tu conexión e inténtalo de nuevo."
        : `${comfort ? `${comfort} ` : ""}Inténtalo de nuevo en un momento.`}
    </BirdScreen>
  );
}
