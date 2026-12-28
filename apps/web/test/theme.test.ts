// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyTheme, restoreTheme, THEME_KEY } from "../src/lib/theme";

const manifest = () => document.querySelector('link[rel="manifest"]')?.getAttribute("href");
const bars = () =>
  [...document.querySelectorAll('meta[name="theme-color"]')].map((meta) =>
    meta.getAttribute("content"),
  );

beforeEach(() => {
  document.head.innerHTML = `
    <link rel="manifest" href="/manifest.webmanifest">
    <meta name="theme-color" content="#faf6f3" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#1e1419" media="(prefers-color-scheme: dark)">`;
});

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("tema y apertura de la app", () => {
  it("al elegir oscuro, la app instalada abre en oscuro y la barra del celular acompaña", () => {
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(manifest()).toBe("/manifest-dark.webmanifest");
    expect(bars()).toEqual(["#1e1419", "#1e1419"]);
  });

  it("al volver a claro, todo vuelve", () => {
    applyTheme("dark");
    applyTheme("light");
    expect(manifest()).toBe("/manifest.webmanifest");
    expect(bars()).toEqual(["#faf6f3", "#faf6f3"]);
  });

  it("al cargar, repone el último tema de este dispositivo", () => {
    localStorage.setItem(THEME_KEY, "dark");
    restoreTheme();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(manifest()).toBe("/manifest-dark.webmanifest");
  });

  it("sin elección guardada no impone tema ni toca las barras, que siguen al celular", () => {
    restoreTheme();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(bars()).toEqual(["#faf6f3", "#1e1419"]);
  });
});
