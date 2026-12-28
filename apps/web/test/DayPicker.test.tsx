// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DayPicker } from "../src/components/DayPicker";
import { TimePicker } from "../src/components/TimePicker";

afterEach(cleanup);

describe("DayPicker", () => {
  // Días sueltos a los dos lados del cambio de mes.
  const days = ["2026-11-27", "2026-11-28", "2026-12-01", "2026-12-09"];

  it("agrupa por mes y solo se tocan los días con horas", async () => {
    const onSelect = vi.fn();
    render(<DayPicker days={days} selected="2026-12-01" onSelect={onSelect} />);

    const names = (month: string) =>
      within(screen.getByRole("group", { name: month }))
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"));
    expect(names("noviembre de 2026")).toEqual([
      "viernes 27 de noviembre",
      "sábado 28 de noviembre",
    ]);
    expect(names("diciembre de 2026")).toEqual([
      "martes 1 de diciembre",
      "miércoles 9 de diciembre",
    ]);
    expect(
      screen.getByRole("button", { name: "martes 1 de diciembre" }).getAttribute("aria-pressed"),
    ).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: "miércoles 9 de diciembre" }));
    expect(onSelect).toHaveBeenCalledWith("2026-12-09");
  });

  it("muestra solo las semanas que tienen algún día libre en el medio, no el mes entero", () => {
    render(<DayPicker days={days} selected={undefined} onSelect={() => {}} />);
    const text = (month: string) => screen.getByRole("group", { name: month }).textContent;
    // La semana del 23 al 29 de noviembre; en diciembre, del 1 al 13.
    expect(text("noviembre de 2026")).toBe("noviembre de 2026LMMJVSD23242526272829");
    expect(text("diciembre de 2026")).toBe("diciembre de 2026LMMJVSD12345678910111213");
  });
});

describe("TimePicker", () => {
  it("separa la mañana de la tarde", async () => {
    const onSelect = vi.fn();
    render(
      <TimePicker
        times={["09:00", "11:30", "12:00", "15:00"]}
        selected="12:00"
        onSelect={onSelect}
      />,
    );
    const names = (group: string) =>
      within(screen.getByRole("group", { name: group }))
        .getAllByRole("button")
        .map((button) => button.textContent);
    expect(names("Horas de la mañana")).toEqual(["9:00 a. m.", "11:30 a. m."]);
    expect(names("Horas de la tarde")).toEqual(["12:00 p. m.", "3:00 p. m."]);
    await userEvent.click(screen.getByRole("button", { name: "3:00 p. m." }));
    expect(onSelect).toHaveBeenCalledWith("15:00");
  });

  it("si solo hay de un lado, no muestra el otro", () => {
    render(<TimePicker times={["15:00"]} selected={undefined} onSelect={() => {}} />);
    expect(screen.queryByRole("group", { name: "Horas de la mañana" })).toBeNull();
    expect(screen.getByRole("group", { name: "Horas de la tarde" })).toBeTruthy();
  });
});
