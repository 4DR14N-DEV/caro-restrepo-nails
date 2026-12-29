import { useSyncExternalStore } from "react";

// ¿Se cumple esta condición de pantalla? Para lo que cambia de forma y no solo de tamaño: la semana
// de Caro no es la misma en el celular que en una tablet.
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
