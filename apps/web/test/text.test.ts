import { describe, expect, it } from "vitest";
import { keepTimes } from "../src/lib/text";

describe("las horas en un texto", () => {
  it("no se parten en dos renglones; el resto del texto queda igual", () => {
    expect(keepTimes("Es a las 10:00 a. m. o a la 1:30 p. m.")).toBe(
      "Es a las 10:00\u00a0a.\u00a0m. o a la 1:30\u00a0p.\u00a0m.",
    );
    expect(keepTimes("Sin hora.")).toBe("Sin hora.");
  });
});
