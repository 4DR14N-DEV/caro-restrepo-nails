import { nailShape } from "../lib/nails";

// La uña de un servicio: sin pintar, y pintada cuando está elegido (o activo, en el panel). Es un
// adorno: el estado lo dice la casilla o el interruptor de la fila.
export function Nail({
  service,
  painted,
  className = "",
}: {
  service: string;
  painted: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`nail ${className}`}
      data-shape={nailShape(service)}
      data-painted={painted}
    />
  );
}
