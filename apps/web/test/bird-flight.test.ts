// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { FLYING_CLASS, OPENING_CLASS, startBirdFlight } from "../src/lib/bird-flight";

// GSAP falso: guarda lo que se anima y cómo termina la línea de tiempo.
function fakeGsap() {
  const timeline = { to: vi.fn(), fromTo: vi.fn() };
  for (const method of Object.values(timeline)) method.mockReturnValue(timeline);
  let finish = () => {};
  return {
    set: vi.fn(),
    timeline: vi.fn((vars: { onComplete?: () => void }) => {
      finish = vars.onComplete ?? finish;
      return timeline;
    }),
    finish: () => finish(),
    moves: timeline,
  };
}

function bird() {
  document.body.innerHTML = `
    <span class="hero-bird"><span class="bird-flight"><svg viewBox="0 0 200 200">
      <g class="bird-far"></g><g class="bird-tail"></g><g class="bird-near"></g>
    </svg></span></span>`;
  return document.querySelector<HTMLElement>(".hero-bird");
}

afterEach(() => {
  document.documentElement.className = "";
  document.body.innerHTML = "";
});

describe("vuelo del colibrí", () => {
  it("sin colibrí en la página no anima nada", () => {
    const gsap = fakeGsap();
    expect(startBirdFlight(null, gsap)).toBe(false);
    expect(gsap.timeline).not.toHaveBeenCalled();
  });

  it("arranca fuera de la vista y termina en su lugar, derecho", () => {
    const gsap = fakeGsap();
    const element = bird();
    expect(startBirdFlight(element, gsap)).toBe(true);

    const flight = element?.querySelector(".bird-flight");
    expect(gsap.set).toHaveBeenCalledWith(flight, expect.objectContaining({ autoAlpha: 0 }));
    const last = (property: string) =>
      gsap.moves.to.mock.calls
        .filter(([target, vars]) => target === flight && property in vars)
        .at(-1)?.[1][property];
    expect({ x: last("xPercent"), y: last("yPercent"), turn: last("rotation") }).toEqual({
      x: 0,
      y: 0,
      turn: 0,
    });
  });

  it("al abrir la app instalada, arranca grande desde el centro, donde ya se lo veía", () => {
    const gsap = fakeGsap();
    const element = bird();
    const flight = element?.querySelector<HTMLElement>(".bird-flight");
    if (!flight) throw new Error("Falta el colibrí.");
    const root = document.documentElement;
    root.classList.add(OPENING_CLASS);
    // Con la marca de apertura, CSS lo muestra de 240 en el centro (195, 422); sin ella, de 60 en
    // el letrero (350, 100).
    flight.getBoundingClientRect = () =>
      root.classList.contains(OPENING_CLASS)
        ? new DOMRect(75, 302, 240, 240)
        : new DOMRect(320, 70, 60, 60);

    startBirdFlight(element, gsap);
    expect(gsap.set).toHaveBeenCalledWith(
      flight,
      expect.objectContaining({
        xPercent: ((195 - 350) / 60) * 100,
        yPercent: ((422 - 100) / 60) * 100,
        scale: 4,
        autoAlpha: 1,
      }),
    );
    expect(root.classList.contains(OPENING_CLASS)).toBe(false);
  });

  it("el último aleteo termina en la pose del dibujo: no se acomoda después de posarse", () => {
    const gsap = fakeGsap();
    const element = bird();
    startBirdFlight(element, gsap);
    for (const wing of [".bird-near", ".bird-far"]) {
      const moves = gsap.moves.to.mock.calls.filter(
        ([target]) => target === element?.querySelector(wing),
      );
      expect(moves.at(-1)?.[1].rotation, wing).toBe(0);
    }
  });

  // GSAP compensa un cambio de eje moviendo el ala: si el primer giro no lo trae, el ala vuela
  // corrida del hombro y salta a su lugar al terminar.
  it("cada ala gira siempre desde su hombro, desde el primer movimiento", () => {
    const gsap = fakeGsap();
    const element = bird();
    startBirdFlight(element, gsap);
    for (const [wing, shoulder] of [
      [".bird-near", "104 91"],
      [".bird-far", "97 78"],
    ] as const) {
      const target = element?.querySelector(wing);
      const starts = gsap.set.mock.calls.filter(([element]) => element === target);
      expect(starts[0]?.[1], wing).toMatchObject({ svgOrigin: shoulder });
      const moves = [...gsap.moves.to.mock.calls, ...gsap.moves.fromTo.mock.calls].filter(
        ([element]) => element === target,
      );
      expect(moves.length).toBeGreaterThan(0);
      for (const vars of moves.flatMap(([, ...rest]) =>
        rest.filter((v) => typeof v === "object"),
      )) {
        expect(vars, wing).toMatchObject({ svgOrigin: shoulder });
      }
    }
  });

  // GSAP deja escrito `transform-origin: 0px 0px` en lo que giró, aun al limpiar: le gana al eje
  // del CSS, y en reposo las alas girarían desde la esquina del dibujo.
  it("al posarse no queda nada de GSAP en las alas: el reposo usa su propio eje", () => {
    const gsap = fakeGsap();
    const element = bird();
    startBirdFlight(element, gsap);
    const parts = [".bird-flight", ".bird-near", ".bird-far", ".bird-tail"].map((part) =>
      element?.querySelector(part),
    );
    for (const part of parts) {
      part?.setAttribute("style", "transform-origin: 0px 0px");
      part?.setAttribute("transform", "matrix(1,0,0,1,0,0)");
      part?.setAttribute("data-svg-origin", "0 0");
    }

    gsap.finish();
    for (const part of parts) {
      const left = ["style", "transform", "data-svg-origin"].filter((name) =>
        part?.hasAttribute(name),
      );
      expect(left, part?.getAttribute("class") ?? "").toEqual([]);
    }
  });

  it("mientras vuela frena el aleteo de reposo y, al posarse, lo devuelve sin dejar rastros", () => {
    const gsap = fakeGsap();
    const element = bird();
    startBirdFlight(element, gsap);
    expect(element?.classList.contains(FLYING_CLASS)).toBe(true);
    expect(element?.querySelectorAll("use").length).toBeGreaterThan(0);

    gsap.finish();
    expect(element?.classList.contains(FLYING_CLASS)).toBe(false);
    expect(element?.querySelectorAll("use").length).toBe(0);
    expect(gsap.set).toHaveBeenLastCalledWith(expect.anything(), { clearProps: "all" });
  });
});
