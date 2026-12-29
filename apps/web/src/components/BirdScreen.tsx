import type { ReactNode } from "react";

interface Props {
  title: string;
  children: ReactNode;
  // Lo que se puede hacer: la acción principal y, debajo, otra de menos peso.
  actions?: ReactNode;
  // Dentro de una página con más cosas: más chico y sin tanto aire.
  compact?: boolean;
  // Algo salió mal: se anuncia apenas aparece.
  alert?: boolean;
}

// El colibrí de Caro cuando no hay nada para mostrar: listas vacías, errores y sin internet.
export function BirdScreen({ title, children, actions, compact = false, alert = false }: Props) {
  return (
    <div className={`flex flex-col items-center text-center ${compact ? "py-6" : "py-14"}`}>
      <span aria-hidden="true" className={`bird-image ${compact ? "size-28" : "size-43"}`} />
      <div role={alert ? "alert" : undefined}>
        <h2 className={`text-balance ${compact ? "mt-2 text-3xl" : "mt-3 text-[2.5rem]"}`}>
          {title}
        </h2>
        <p className="mx-auto mt-3 max-w-80 text-lg text-balance text-muted">{children}</p>
      </div>
      {actions && <div className="mt-7 flex w-full max-w-90 flex-col items-center">{actions}</div>}
    </div>
  );
}
