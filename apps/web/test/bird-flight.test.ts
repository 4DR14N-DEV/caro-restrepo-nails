// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { FLYING_CLASS, startBirdFlight } from "../src/lib/bird-flight";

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
