import { readFile, stat } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { SHARE_IMAGE } from "../src/lib/share-image";

describe("imagen al compartir el enlace", () => {
  it("mide lo que anuncia y es liviana: WhatsApp descarta las pesadas", async () => {
    const path = new URL(`../public${SHARE_IMAGE.path}`, import.meta.url);
    const data = await readFile(path);
    expect({ width: data.readUInt32BE(16), height: data.readUInt32BE(20) }).toEqual({
      width: SHARE_IMAGE.width,
      height: SHARE_IMAGE.height,
    });
    expect((await stat(path)).size).toBeLessThan(300_000);
  });
});
