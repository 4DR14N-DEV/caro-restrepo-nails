// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ServiceForm } from "../src/components/ServiceForm";

const saved = {
  ok: true as const,
  data: { service: { id: "s1", name: "Manicure", priceCop: 1, durationMinutes: 5, active: true } },
};

async function submit(price: string, duration: string) {
  const save = vi.fn().mockResolvedValue(saved);
  render(<ServiceForm save={save} onSaved={() => {}} onCancel={() => {}} />);
  await userEvent.type(screen.getByLabelText("Nombre"), "Manicure");
  if (price) await userEvent.type(screen.getByLabelText("Precio (pesos)"), price);
  await userEvent.clear(screen.getByLabelText("Duración (minutos)"));
  if (duration) await userEvent.type(screen.getByLabelText("Duración (minutos)"), duration);
  await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
  return save;
}

afterEach(() => {
  cleanup();
});

describe("ServiceForm: números", () => {
  it.each([
    ["25000", 25000],
    ["25.000", 25000],
    ["$25.000", 25000],
    ["$ 25000", 25000],
    ["1.500.000", 1500000],
  ])("acepta el precio %s como %d pesos", async (price, priceCop) => {
    const save = await submit(price, "45");
    expect(save).toHaveBeenCalledWith({ name: "Manicure", priceCop, durationMinutes: 45 });
  });

  // Regresión: se quitaban todos los puntos y "25.5" se guardaba como 255.
  it.each(["25.5", "2.50", "25,5"])("rechaza el precio %s en vez de cambiarlo", async (price) => {
    const save = await submit(price, "45");
    expect(save).not.toHaveBeenCalled();
    expect(
      screen.getByText("El precio debe ser un número entero entre 0 y 2.000.000."),
    ).toBeTruthy();
  });

  it("rechaza una duración con decimales en vez de cambiarla", async () => {
    const save = await submit("25000", "1.5");
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText("La duración debe estar entre 5 y 480 minutos.")).toBeTruthy();
  });

  it("un precio vacío no se toma como 0", async () => {
    const save = await submit("", "45");
    expect(save).not.toHaveBeenCalled();
    expect(
      screen.getByText("El precio debe ser un número entero entre 0 y 2.000.000."),
    ).toBeTruthy();
  });
});

describe("ServiceForm: − y +", () => {
  const retiro = { id: "s1", name: "Retiro", priceCop: 18000, durationMinutes: 50, active: true };
  const value = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value;

  it("corren el precio y la duración al múltiplo que sigue, y muestran cómo lo ve la clienta", async () => {
    const save = vi.fn().mockResolvedValue(saved);
    render(<ServiceForm service={retiro} save={save} onSaved={() => {}} onCancel={() => {}} />);
    expect(value("Precio (pesos)")).toBe("$18.000");
    expect(value("Duración (minutos)")).toBe("50 min");

    await userEvent.click(screen.getByRole("button", { name: "Más: Precio (pesos)" }));
    await userEvent.click(screen.getByRole("button", { name: "Más: Duración (minutos)" }));
    await userEvent.click(screen.getByRole("button", { name: "Más: Duración (minutos)" }));
    expect(value("Precio (pesos)")).toBe("$20.000");
    expect(screen.getByText(/Así lo ve tu clienta/).textContent).toContain("1 h 15 min, $20.000");
    await userEvent.click(screen.getByRole("button", { name: "Menos: Precio (pesos)" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(save).toHaveBeenCalledWith({ name: "Retiro", priceCop: 15000, durationMinutes: 75 });
  });

  it("no pasan de los límites", async () => {
    render(
      <ServiceForm
        service={{ ...retiro, priceCop: 0, durationMinutes: 480 }}
        save={vi.fn()}
        onSaved={() => {}}
        onCancel={() => {}}
      />,
    );
    const disabled = (name: string) =>
      screen.getByRole<HTMLButtonElement>("button", { name }).disabled;
    expect(disabled("Menos: Precio (pesos)")).toBe(true);
    expect(disabled("Más: Duración (minutos)")).toBe(true);
  });
});
