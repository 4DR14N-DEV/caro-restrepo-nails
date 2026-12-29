// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountPage } from "../src/components/AccountPage";
import { fakeBrowser } from "./fake-push-browser";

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
    render(<AccountPage panel />);
    expect(await screen.findByRole("button", { name: "Cambiar contraseña" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Borrar mi cuenta" })).toBeNull();
  });

  it("una clienta también puede borrarla", async () => {
    mockMe(json(200, { user: { ...caro, role: "client" }, unreadNotices: 0 }));
    render(<AccountPage />);
    expect(await screen.findByRole("button", { name: "Borrar mi cuenta" })).toBeTruthy();
  });

  it("dice de quién es, y los avisos de este dispositivo se prenden acá", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) =>
        path === "/api/auth/me"
          ? json(200, { user: { ...caro, role: "client" }, unreadNotices: 0 })
          : json(200, { publicKey: "clave" }),
      ),
    );
    render(<AccountPage browser={fakeBrowser()} />);
    expect(await screen.findByText("300 744 5676")).toBeTruthy();
    expect(
      (await screen.findByRole("switch", { name: "Avisos de tus citas" })).getAttribute(
        "aria-checked",
      ),
    ).toBe("false");
    expect(screen.getByRole("link", { name: "Política de datos" }).getAttribute("href")).toBe(
      "/politica-de-datos",
    );
  });

  it("al salir vuelve a la portada; si no se pudo, lo dice", async () => {
    let logout = new Response(null, { status: 500 });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) =>
        path === "/api/auth/logout" ? logout : json(200, { user: caro, unreadNotices: 0 }),
      ),
    );
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => {});
    render(<AccountPage panel browser={fakeBrowser()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos cerrar tu sesión. Inténtalo de nuevo.",
    );
    expect(assign).not.toHaveBeenCalled();

    logout = new Response(null, { status: 204 });
    await userEvent.click(screen.getByRole("button", { name: "Salir" }));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  });

  it("la de Caro vive en su panel y la de una clienta no: cada una va a la suya", async () => {
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    mockMe(json(200, { user: caro, unreadNotices: 0 }));
    render(<AccountPage />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/cuenta"));
    cleanup();
    mockMe(json(200, { user: { ...caro, role: "client" }, unreadNotices: 0 }));
    render(<AccountPage panel />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/mi-cuenta"));
  });

  it("sin sesión lleva a ingresar y vuelve", async () => {
    mockMe(json(401, { error: "unauthorized" }));
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    render(<AccountPage />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/ingreso?next=%2Fmi-cuenta"));
  });

  it("si no carga, avisa y permite reintentar", async () => {
    mockMe(json(500, { error: "internal_error" }), json(200, { user: caro, unreadNotices: 0 }));
    render(<AccountPage panel />);
    expect((await screen.findByRole("alert")).textContent).toContain("No pudimos cargar tu cuenta");
    await userEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(await screen.findByRole("button", { name: "Cambiar contraseña" })).toBeTruthy();
  });
});
