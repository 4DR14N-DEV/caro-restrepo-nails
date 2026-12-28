// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { matchOpening, OPENING_THEME_KEY, trackInstall } from "../src/lib/opening";

const html = document.documentElement;
const phone = ({ systemDark = false, ios = false } = {}) => ({
  matchMedia: (query: string) => ({
    matches: systemDark && query === "(prefers-color-scheme: dark)",
  }),
  navigator: ios ? { standalone: true } : {},
  screen: { height: 852 },
  innerHeight: 793,
  localStorage,
});

afterEach(() => {
  localStorage.clear();
  delete html.dataset.openingTheme;
  html.removeAttribute("style");
});

describe("paso de la apertura del celular a la nuestra", () => {
  it("en Android arranca con el color que quedó al instalar, aunque el tema haya cambiado", () => {
    // La primera vez que se abre, el tema es el que tenía al instalarla.
    matchOpening(phone(), html, "dark");
    expect(html.dataset.openingTheme).toBe("dark");
    matchOpening(phone(), html, "light");
    expect(html.dataset.openingTheme).toBe("dark");
  });

  it("en iPhone sigue el modo del celular y se corre lo que ocupa la barra de estado", () => {
    matchOpening(phone({ ios: true, systemDark: true }), html, "light");
    expect(html.dataset.openingTheme).toBe("dark");
    expect(html.style.getPropertyValue("--opening-shift")).toBe("-29.5px");
    expect(localStorage.getItem(OPENING_THEME_KEY)).toBeNull();
  });

  it("si no se puede guardar, usa el tema actual", () => {
    const blocked = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: vi.fn(),
    };
    matchOpening({ ...phone(), localStorage: blocked }, html, "dark");
    expect(html.dataset.openingTheme).toBe("dark");
  });

  it("al reinstalar olvida el color anterior y guarda el nuevo", () => {
    const win = Object.assign(new EventTarget(), { localStorage });
    trackInstall(win, () => "light");
    localStorage.setItem(OPENING_THEME_KEY, "dark");
    // El navegador solo ofrece instalar cuando no está instalada.
    win.dispatchEvent(new Event("beforeinstallprompt"));
    expect(localStorage.getItem(OPENING_THEME_KEY)).toBeNull();
    win.dispatchEvent(new Event("appinstalled"));
    expect(localStorage.getItem(OPENING_THEME_KEY)).toBe("light");
  });
});
