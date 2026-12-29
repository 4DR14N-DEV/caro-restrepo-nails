import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  // Lo que queda fijo abajo: el botón para guardar.
  footer?: ReactNode;
}

// Una hoja que sube desde abajo (en pantallas grandes, un cuadro en el centro). Es un <dialog>
// modal: el navegador retiene el foco adentro, la cierra con Escape y devuelve el foco al salir.
export function Sheet({ title, onClose, children, footer }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="sheet"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Tocar afuera la cierra: el clic en el fondo llega al <dialog>, no a su contenido.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-center justify-between gap-3 pt-4 pr-3 pb-1 pl-5">
          <h2 id={titleId} className="text-[2.125rem]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-alt"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-5">
          {children}
        </div>
        {footer && (
          <div className="border-t border-line px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
