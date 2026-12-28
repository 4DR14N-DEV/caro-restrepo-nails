// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BirdNote } from "../src/components/BirdNote";
import { Celebration } from "../src/components/Celebration";

afterEach(cleanup);

describe("el colibrí fuera de la portada", () => {
  it("al confirmar entra con las alas sueltas, y es solo un adorno", async () => {
    const { container } = render(<Celebration />);
    const scene = container.firstElementChild;
    expect(scene?.getAttribute("aria-hidden")).toBe("true");
    // Las dos alas por separado, para que aletee en vez de moverse como una lámina.
    await vi.waitFor(() => expect(scene?.querySelector(".bird-near")).toBeTruthy());
    expect(scene?.querySelector(".bird-far")).toBeTruthy();
  });

  it("en una espera o una lista vacía acompaña al texto, sin nombre propio", () => {
    render(<BirdNote>No tienes citas próximas.</BirdNote>);
    expect(screen.getByText("No tienes citas próximas.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
