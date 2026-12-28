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
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; purpose?: string }[];
}
const manifest = async () => JSON.parse(await text("public/manifest.webmanifest")) as Manifest;

describe("ícono y apertura de la app instalada", () => {
  it("abre sobre el crema del sitio, sin franjas oscuras", async () => {
    const css = await text("src/styles/global.css");
    const canvas = css.match(/--canvas: (#[0-9a-f]{6});/)?.[1];
    const { background_color, theme_color } = await manifest();
    expect({ background_color, theme_color }).toEqual({
      background_color: canvas,
      theme_color: canvas,
    });
  });

  it("ningún ícono trae un cuadro de otro color: transparente o igual al fondo", async () => {
    const { icons, background_color } = await manifest();
    expect(icons.map((icon) => `${icon.purpose} ${icon.sizes}`).sort()).toEqual([
      "any 192x192",
      "any 512x512",
      "maskable 192x192",
      "maskable 512x512",
    ]);
    for (const icon of icons) {
      expect(await png(`public${icon.src}`), icon.src).toEqual({
        size: icon.sizes,
        corner: icon.purpose === "maskable" ? background_color : "transparente",
      });
    }
  });

  // En iPhone, lo transparente se pinta de negro: el ícono tiene que venir con su fondo.
  it("el ícono de iPhone lleva el fondo crema", async () => {
    const { background_color } = await manifest();
    expect(await png("public/apple-touch-icon.png")).toEqual({
      size: "180x180",
      corner: background_color,
    });
  });

  it("cada iPhone tiene su imagen de apertura, del tamaño justo y sobre crema", async () => {
    const { background_color } = await manifest();
    expect(SPLASH_SCREENS.length).toBeGreaterThan(8);
    for (const screen of SPLASH_SCREENS) {
      const size = `${screen.width * screen.density}x${screen.height * screen.density}`;
      expect(screen.href).toBe(`/splash/${size}.png`);
      expect(await png(`public${screen.href}`), size).toEqual({ size, corner: background_color });
    }
  });
});
