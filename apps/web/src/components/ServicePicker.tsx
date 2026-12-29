import { formatDuration, formatPrice, type PublicService } from "@caro/shared";
import { Nail } from "./Nail";

interface Props {
  services: readonly PublicService[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

// Lista de servicios para marcar uno o varios: al elegir uno, su uña se pinta. Toda la fila es el
// área de toque; la casilla sigue estando para el teclado y los lectores de pantalla.
export function ServicePicker({ services, selected, onToggle }: Props) {
  return (
    <ul className="border-b border-line">
      {services.map((service) => {
        const checked = selected.has(service.id);
        return (
          <li key={service.id}>
            <label className="list-row tap-row relative min-h-25 cursor-pointer gap-4.5 py-2 pr-1.5 outline-accent has-focus-visible:outline-2">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(service.id)}
                className="sr-only"
              />
              <Nail service={service.name} painted={checked} />
              <span className="flex-1 leading-snug">
                <span className={`block text-lg ${checked ? "font-medium" : ""}`}>
                  {service.name}
                </span>
                <span className="text-muted">{formatDuration(service.durationMinutes)}</span>
              </span>
              <span className={`text-lg tabular-nums ${checked ? "font-medium" : ""}`}>
                {formatPrice(service.priceCop)}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
