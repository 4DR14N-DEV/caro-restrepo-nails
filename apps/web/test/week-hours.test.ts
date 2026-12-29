import { describe, expect, it } from "vitest";
import { daysLabel, groupHours } from "../src/lib/week-hours";

const day = (weekday: number, opensAt: string | null, closesAt: string | null) => ({
  weekday,
  opensAt,
  closesAt,
});

describe("días con el mismo horario", () => {
  it("van juntos aunque no sean seguidos, en el orden de la semana", () => {
    const groups = groupHours([
      day(6, null, null),
      day(1, "09:00", "19:00"),
      day(2, "09:00", "19:00"),
      day(3, "09:00", "17:00"),
      day(4, "09:00", "19:00"),
      day(5, "09:00", "19:00"),
    ]);
    expect(groups.map(({ weekdays, closesAt }) => [daysLabel(weekdays), closesAt])).toEqual([
      ["Lunes, martes, jueves y viernes", "19:00"],
      ["Miércoles", "17:00"],
      ["Sábado", null],
    ]);
  });

  it("tres o más seguidos se leen como un tramo", () => {
    expect(daysLabel([1, 2, 3, 4, 5])).toBe("Lunes a viernes");
    expect(daysLabel([1, 2, 3, 5])).toBe("Lunes a miércoles y viernes");
    expect(daysLabel([1, 2])).toBe("Lunes y martes");
  });
});
