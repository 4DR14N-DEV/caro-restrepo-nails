import { describe, expect, it } from "vitest";
import { countdown } from "../src/lib/countdown";
import { nailShape } from "../src/lib/nails";

const at = (instant: string) => new Date(`${instant}:00-05:00`);

describe("cuánto falta para la cita", () => {
  const left = (now: string) => countdown("2027-01-02", "10:00", at(now));

  it("con dos días o más, solo los días, contados como en el calendario", () => {
    expect(left("2026-12-30T12:10")).toEqual(["3 días"]);
    expect(left("2026-12-30T08:00")).toEqual(["3 días"]);
    expect(left("2026-12-31T10:00")).toEqual(["2 días"]);
  });

  it("desde que falta un día, también horas y minutos", () => {
    expect(left("2026-12-31T10:01")).toEqual(["1 día", "23 h 59 min"]);
    expect(left("2027-01-01T07:40")).toEqual(["1 día", "2 h 20 min"]);
    expect(left("2027-01-01T10:00")).toEqual(["1 día"]);
  });

  it("el último día, solo horas y minutos", () => {
    expect(left("2027-01-01T15:40")).toEqual(["18 h", "20 min"]);
    expect(left("2027-01-02T08:00")).toEqual(["2 h"]);
    expect(left("2027-01-02T09:15")).toEqual(["45 minutos"]);
    expect(left("2027-01-02T09:59")).toEqual(["1 minuto"]);
    expect(left("2027-01-02T10:00")).toEqual(["Ahora"]);
  });
});

describe("la uña de cada servicio", () => {
  it("sale del nombre, con o sin tildes, y si no lo conoce es la cuadrada", () => {
    expect(nailShape("Press on")).toBe("ballerina");
    expect(nailShape("Acrílico con tips")).toBe("ballerina");
    expect(nailShape("Acrílicas esculpidas")).toBe("almond");
    expect(nailShape("Semipermanente con base rubber")).toBe("almond");
    expect(nailShape("Semipermanente manos")).toBe("square");
    expect(nailShape("Parafina")).toBe("square");
  });
});
