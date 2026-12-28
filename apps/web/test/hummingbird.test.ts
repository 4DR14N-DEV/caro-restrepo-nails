import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");

// Los colores que cambian con el tema son variables CSS. Si falta una, esa parte sale negra.
describe("dibujo del colibrí", () => {
  it("cada color del dibujo está definido en claro y en los dos modos oscuros", async () => {
    const svg = await read("assets/hummingbird.svg");
    const used = new Set([...svg.matchAll(/var\((--bird-\d+)\)/g)].map((match) => match[1]));
    const component = await read("components/Hummingbird.astro");
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) {
      expect(component.split(`${name}:`).length - 1, name).toBe(3);
    }
  });
});
