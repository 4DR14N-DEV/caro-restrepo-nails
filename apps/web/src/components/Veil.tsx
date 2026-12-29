import { useEffect, useRef } from "react";
import { startVeil } from "../lib/veil";

// La franja del velo (lib/veil.ts) dentro de un componente: la reserva confirmada.
export function Veil() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (canvas.current ? startVeil(canvas.current) : undefined), []);
  return <canvas ref={canvas} className="veil veil-band" aria-hidden="true" />;
}
