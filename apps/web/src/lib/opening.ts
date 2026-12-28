import type { Theme } from "./theme";

// Paso de la pantalla de apertura, que dibuja el celular, a la nuestra (el colibrí de la portada,
// Hummingbird.astro). Para que no se note el corte, la nuestra empieza con el mismo color, y el
// colibrí en el mismo lugar y del mismo tamaño.

export const OPENING_THEME_KEY = "opening-theme";

interface OpeningWindow {
  matchMedia(query: string): { matches: boolean };
  navigator: { standalone?: boolean };
  screen: { height: number };
  innerHeight: number;
  localStorage: Pick<Storage, "getItem" | "setItem">;
}

// Marca en <html> con qué color abrió el celular. Android guarda el que había al instalar la app;
// iPhone usa el modo del celular. Va sin imports ni constantes de afuera: la portada la copia tal
// cual en un script en línea.
export function matchOpening(win: OpeningWindow, html: HTMLElement, current: string): void {
  let opened = current;
  if (win.navigator.standalone !== undefined) {
    opened = win.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    // La apertura de iPhone ocupa toda la pantalla y la página empieza bajo la barra de estado.
    const shift = (win.innerHeight - win.screen.height) / 2;
    html.style.setProperty("--opening-shift", `${shift}px`);
  } else {
    try {
      // La primera vez que se abre, el tema es todavía el que tenía al instalarla.
      const saved = win.localStorage.getItem("opening-theme");
      if (saved) opened = saved;
      else win.localStorage.setItem("opening-theme", current);
    } catch {
      // Sin almacenamiento: el tema actual, que es lo más probable.
    }
  }
  html.dataset.openingTheme = opened;
}

// Al reinstalar la app cambia el color guardado por el celular. El navegador solo ofrece
// instalarla cuando no está instalada: ahí se olvida el anterior.
export function trackInstall(
  win: EventTarget & { localStorage: Pick<Storage, "setItem" | "removeItem"> },
  theme: () => Theme,
): void {
  const quietly = (change: () => void) => () => {
    try {
      change();
    } catch {
      // Sin almacenamiento no hay nada que recordar.
    }
  };
  win.addEventListener(
    "beforeinstallprompt",
    quietly(() => win.localStorage.removeItem(OPENING_THEME_KEY)),
  );
  win.addEventListener(
    "appinstalled",
    quietly(() => win.localStorage.setItem(OPENING_THEME_KEY, theme())),
  );
}
