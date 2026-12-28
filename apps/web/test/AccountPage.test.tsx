// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountPage } from "../src/components/AccountPage";

const caro = { id: "u1", name: "Caro Restrepo", phone: "+573007445676", role: "admin" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function mockMe(...responses: Response[]) {
  const fetchMock = vi.fn(async () => (responses.length > 1 ? responses.shift() : responses[0]));
  vi.stubGlobal("fetch", fetchMock);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AccountPage", () => {
  it("Caro puede cambiar su contraseña, pero no borrar su cuenta", async () => {
    mockMe(json(200, { user: caro, unreadNotices: 0 }));
    render(<AccountPage />);
    expect(await screen.findByRole("button", { name: "Cambiar contraseña" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Borrar mi cuenta" })).toBeNull();
  });

  it("una clienta también puede borrarla", async () => {
    mockMe(json(200, { user: { ...caro, role: "client" }, unreadNotices: 0 }));
    render(<AccountPage />);
    expect(await screen.findByRole("button", { name: "Borrar mi cuenta" })).toBeTruthy();
  });

  it("sin sesión lleva a ingresar y vuelve", async () => {
    mockMe(json(401, { error: "unauthorized" }));
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    render(<AccountPage />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/ingreso?next=%2Fmi-cuenta"));
  });

  it("si no carga, avisa y permite reintentar", async () => {
    mockMe(json(500, { error: "internal_error" }), json(200, { user: caro, unreadNotices: 0 }));
    render(<AccountPage />);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos cargar tu cuenta. Inténtalo de nuevo en un momento.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("button", { name: "Cambiar contraseña" })).toBeTruthy();
  });
});
