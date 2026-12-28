import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { SPLASH_SCREENS } from "../src/lib/splash-screens";

const file = (path: string) => readFile(new URL(`../${path}`, import.meta.url));
const text = async (path: string) => (await file(path)).toString("utf8");

// Tamaño y color de la esquina de un PNG de 8 bits: alcanza para saber si trae un fondo pintado.
async function png(path: string) {
  const data = await file(path);
  const chunks = new Map<string, Buffer[]>();
  for (let at = 8; at < data.length;) {
    const length = data.readUInt32BE(at);
    const type = data.toString("latin1", at + 4, at + 8);
    chunks.set(type, [...(chunks.get(type) ?? []), data.subarray(at + 8, at + 8 + length)]);
    at += length + 12;
  }
  const [header] = chunks.get("IHDR") ?? [];
  if (!header) throw new Error(`${path} no es un PNG.`);
  const colorType = header[9];
  // El primer píxel sigue al byte de filtro; sin vecinos, ningún filtro lo cambia.
  const pixels = inflateSync(Buffer.concat(chunks.get("IDAT") ?? [])).subarray(1, 5);
  let corner: number[];
  if (colorType === 3) {
    const index = (pixels[0] ?? 0) >> (8 - (header[8] ?? 8));
    const palette = chunks.get("PLTE")?.[0] ?? Buffer.alloc(0);
    const alpha = chunks.get("tRNS")?.[0]?.[index] ?? 255;
    corner = [...palette.subarray(index * 3, index * 3 + 3), alpha];
  } else {
    corner = [...pixels.subarray(0, 3), colorType === 6 ? (pixels[3] ?? 0) : 255];
  }
  const hex = `#${corner
    .slice(0, 3)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
  return {
    size: `${header.readUInt32BE(0)}x${header.readUInt32BE(4)}`,
    corner: corner[3] === 0 ? "transparente" : hex,
  };
}

interface Manifest {
  id: string;
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; purpose?: string }[];
}
const manifest = async (theme: "light" | "dark") => {
  const name = theme === "dark" ? "manifest-dark" : "manifest";
  return JSON.parse(await text(`public/${name}.webmanifest`)) as Manifest;
};
// El fondo del sitio en cada tema: el primero de global.css es el claro.
const canvas = async () => {
  const css = await text("src/styles/global.css");
  const [light, dark] = [...css.matchAll(/--canvas: (#[0-9a-f]{6});/g)].map((match) => match[1]);
  return { light, dark };
};

describe("ícono y apertura de la app instalada", () => {
  it.each(["light", "dark"] as const)("en %s abre sobre el fondo de ese tema", async (theme) => {
    const { background_color, theme_color } = await manifest(theme);
    const color = (await canvas())[theme];
    expect({ background_color, theme_color }).toEqual({
      background_color: color,
      theme_color: color,
    });
  });

  // Si cambiara algo más, al cambiar de tema Android creería que es otra app o avisaría que
  // cambió el nombre o el ícono.
  it("los dos temas son la misma app: solo cambian los colores", async () => {
    const [light, dark] = await Promise.all([manifest("light"), manifest("dark")]);
    const { background_color, theme_color } = light;
    expect({ ...dark, background_color, theme_color }).toEqual(light);
    expect(light.id).toBe("/");
  });

  it("los íconos son transparentes: sobre ningún fondo se ve un cuadro", async () => {
    const { icons } = await manifest("light");
    expect(icons.map((icon) => `${icon.purpose} ${icon.sizes}`)).toEqual([
      "any 192x192",
      "any 512x512",
    ]);
    for (const icon of icons) {
      expect(await png(`public${icon.src}`), icon.src).toEqual({
        size: icon.sizes,
        corner: "transparente",
      });
    }
  });

  // Android usa solo la silueta del ícono de los avisos: con fondo se vería un cuadrado blanco.
  it("el ícono de los avisos es una silueta sin fondo", async () => {
    expect(await png("public/badge-96.png")).toEqual({ size: "96x96", corner: "transparente" });
  });

  // En iPhone, lo transparente se pinta de negro: el ícono tiene que venir con su fondo.
  it("el ícono de iPhone lleva el fondo crema", async () => {
    expect(await png("public/apple-touch-icon.png")).toEqual({
      size: "180x180",
      corner: (await canvas()).light,
    });
  });

  it("cada iPhone tiene su imagen de apertura en los dos temas, del tamaño justo", async () => {
    const colors = await canvas();
    expect(SPLASH_SCREENS.length).toBeGreaterThan(16);
    for (const { width, height, density, theme, href, media } of SPLASH_SCREENS) {
      const size = `${width * density}x${height * density}`;
      expect(await png(`public${href}`), href).toEqual({ size, corner: colors[theme] });
      expect(media).toContain(`(prefers-color-scheme: ${theme})`);
    }
  });
});
