// Tema claro u oscuro. Sin elección guardada, sigue al celular (CSS con prefers-color-scheme);
// con una elección, `data-theme` en <html> la impone. El script del <head> (BaseLayout) repone la
// elección guardada antes de pintar, para que no parpadee.

export type Theme = "light" | "dark";

export const THEME_KEY = "theme";

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

// El tema que se ve ahora: el elegido en el sitio o, si no hay, el del celular.
export function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  return chosen === "dark" || chosen === "light" ? chosen : systemTheme();
}

// Pinta el tema elegido, también fuera de la página: la barra del celular y los colores con los que
// abre la app instalada, que Android guarda y actualiza por su cuenta.
// Esta y `restoreTheme` van sin imports ni constantes de afuera: el <head> las copia tal cual.
export function paintTheme(theme: Theme, chosen: boolean): void {
  const dark = theme === "dark";
  document
    .querySelector('link[rel="manifest"]')
    ?.setAttribute("href", dark ? "/manifest-dark.webmanifest" : "/manifest.webmanifest");
  if (!chosen) return;
  document.documentElement.dataset.theme = theme;
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((bar) => bar.setAttribute("content", dark ? "#1e1419" : "#faf6f3"));
}

// Al cargar: repone el último tema de este dispositivo.
export function restoreTheme(paint = paintTheme): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem("theme");
  } catch {
    // Sin almacenamiento no hay elección que reponer.
  }
  if (saved === "dark" || saved === "light") return paint(saved, true);
  paint(window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light", false);
}

// Aplica el tema y lo recuerda en este dispositivo. Si el navegador no deja guardar (modo
// privado, almacenamiento bloqueado), el cambio vale igual para esta página.
export function applyTheme(theme: Theme): void {
  paintTheme(theme, true);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Sin almacenamiento: no se recuerda, pero se ve.
  }
}
