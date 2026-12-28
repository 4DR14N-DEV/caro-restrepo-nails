import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
  // Una espera: aparece recién si tarda, para que no parpadee en las cargas rápidas.
  waiting?: boolean;
}

// El colibrí de Caro con un texto: en las esperas y en las listas vacías. Acá va como imagen (el
// ícono de la app, que ya está descargado): el dibujo con las alas sueltas pesa cinco veces más.
export function BirdNote({ children, waiting = false }: Props) {
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center text-muted">
      <img
        src="/icon-192.png"
        alt=""
        width={72}
        height={72}
        className={`bird-note ${waiting ? "bird-waits" : ""}`}
      />
      <p>{children}</p>
    </div>
  );
}
