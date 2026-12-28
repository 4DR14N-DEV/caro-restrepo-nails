import type { GsapLike } from "./logo-intro";

// Vuelo de entrada del colibrí en la portada (GSAP): entra en curva, frena, flota junto a la
// última letra como ante una flor y se posa. Después sigue el aleteo de reposo, que es solo CSS
// (Hummingbird.astro). Quien llama decide si corresponde animar (`shouldPlayIntro`).

// Mientras está puesta, el aleteo de reposo no corre: los dos moverían las mismas alas.
export const FLYING_CLASS = "is-flying";

// Dónde se une cada ala al cuerpo, en las unidades del dibujo (200 × 200).
const NEAR_SHOULDER = "106 92";
const FAR_SHOULDER = "95 74";
const TAIL_BASE = "140 133";

const SVG = "http://www.w3.org/2000/svg";

// Estela de un ala: copias tenues, giradas un poco más, que siguen su movimiento. A la velocidad
// de un colibrí el ojo no ve un ala sino varias.
function trail(wing: Element, id: string, shoulder: string, turns: number[]): Element[] {
  wing.id ||= id;
  return turns.map((turn, index) => {
    const ghost = wing.ownerDocument.createElementNS(SVG, "use");
    ghost.setAttribute("href", `#${wing.id}`);
    ghost.setAttribute("transform", `rotate(${turn} ${shoulder})`);
    ghost.setAttribute("opacity", String(0.3 - index * 0.12));
    wing.before(ghost);
    return ghost;
  });
}

// Arma el vuelo y devuelve si arrancó. `delay` lo acomoda a la escritura del letrero.
export function startBirdFlight(bird: HTMLElement | null, gsap: GsapLike, delay = 0): boolean {
  const flight = bird?.querySelector(".bird-flight");
  const near = bird?.querySelector(".bird-near");
  const far = bird?.querySelector(".bird-far");
  const tail = bird?.querySelector(".bird-tail");
  if (!bird || !flight || !near || !far || !tail) return false;

  bird.classList.add(FLYING_CLASS);
  const ghosts = [
    ...trail(near, "bird-near", NEAR_SHOULDER, [15, 30]),
    ...trail(far, "bird-far", FAR_SHOULDER, [-14, -28]),
  ];
  gsap.set(flight, { xPercent: 185, yPercent: -125, rotation: -26, scale: 0.86, autoAlpha: 0 });

  const timeline = gsap.timeline({
    delay,
    onComplete() {
      for (const ghost of ghosts) ghost.remove();
      gsap.set([flight, near, far, tail], { clearProps: "all" });
      bird.classList.remove(FLYING_CLASS);
    },
  });

  // Alas: 0,05 s por batido durante el vuelo; al posarse, más lentas hasta quedar quietas.
  const beat = { duration: 0.05, ease: "sine.inOut", yoyo: true, repeat: 53 };
  const slow = { duration: 0.09, ease: "sine.inOut", yoyo: true, repeat: 3 };
  timeline
    .fromTo(near, { rotation: -14 }, { rotation: 58, svgOrigin: NEAR_SHOULDER, ...beat }, 0)
    .fromTo(far, { rotation: 12 }, { rotation: -46, svgOrigin: FAR_SHOULDER, ...beat }, 0)
    .to(near, { rotation: 30, svgOrigin: NEAR_SHOULDER, ...slow }, 2.7)
    .to(far, { rotation: -22, svgOrigin: FAR_SHOULDER, ...slow }, 2.7)
    .to(ghosts, { opacity: 0, duration: 0.35 }, 2.55)
    .to(near, { rotation: 0, svgOrigin: NEAR_SHOULDER, duration: 0.5, ease: "back.out(2)" }, 3.06)
    .to(far, { rotation: 0, svgOrigin: FAR_SHOULDER, duration: 0.5, ease: "back.out(2)" }, 3.06);

  // Recorrido: horizontal y vertical con ritmos distintos, que es lo que dibuja la curva.
  timeline
    .to(flight, { autoAlpha: 1, duration: 0.2 }, 0)
    .to(flight, { scale: 1, duration: 1, ease: "sine.out" }, 0)
    .to(flight, { xPercent: -95, duration: 0.95, ease: "power2.out" }, 0)
    .to(flight, { yPercent: 14, duration: 0.5, ease: "sine.out" }, 0)
    .to(flight, { yPercent: -36, duration: 0.45, ease: "sine.inOut" }, 0.5)
    // Frena: se levanta, abre la cola y vuelve hacia la letra volando para atrás.
    .to(flight, { rotation: 20, duration: 0.45, ease: "sine.inOut" }, 0.5)
    .to(tail, { rotation: -16, svgOrigin: TAIL_BASE, duration: 0.35, ease: "sine.out" }, 0.6)
    .to(tail, { rotation: 0, svgOrigin: TAIL_BASE, duration: 0.5, ease: "sine.inOut" }, 1.2)
    .to(flight, { xPercent: 6, duration: 0.65, ease: "sine.inOut" }, 0.95)
    .to(flight, { yPercent: -12, duration: 0.65, ease: "sine.inOut" }, 0.95)
    .to(flight, { rotation: -14, duration: 0.65, ease: "sine.inOut" }, 0.95)
    // Flota sobre la última letra y le acerca el pico dos veces, como a una flor.
    .to(
      flight,
      {
        xPercent: 27,
        yPercent: 37,
        rotation: -40,
        duration: 0.22,
        ease: "sine.inOut",
        yoyo: true,
        repeat: 3,
      },
      1.6,
    )
    // Sube a su lugar y se posa.
    .to(flight, { xPercent: 0, duration: 0.7, ease: "sine.inOut" }, 2.5)
    .to(flight, { yPercent: 0, duration: 0.8, ease: "back.out(1.6)" }, 2.5)
    .to(flight, { rotation: 0, duration: 0.8, ease: "sine.inOut" }, 2.5);
  return true;
}
