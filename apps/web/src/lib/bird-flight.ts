import type { GsapLike } from "./logo-intro";

// Vuelo de entrada del colibrí en la portada (GSAP): llega en curva, frena, toma dos veces de la
// flor que ocupa la última letra y se posa. Después sigue el reposo, que es solo CSS
// (Hummingbird.astro). Quien llama decide si corresponde animar (`shouldPlayIntro`).

// Mientras está puesta, el aleteo de reposo no corre: los dos moverían las mismas alas.
export const FLYING_CLASS = "is-flying";

// Marca de <html> al abrir la app instalada: CSS muestra solo el colibrí, grande y en el centro,
// como en la pantalla de apertura del celular. De ahí sale volando.
export const OPENING_CLASS = "app-opening";

// Cuándo termina de tomar de la flor, contado desde que arranca el vuelo.
export const SIPPED_AT = 2.5;

// Dónde se une cada ala al cuerpo, en las unidades del dibujo (200 × 200).
const NEAR_SHOULDER = "104 91";
const FAR_SHOULDER = "97 78";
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

  const start = opening(flight) ?? {
    xPercent: 185,
    yPercent: -125,
    rotation: -26,
    scale: 0.86,
    autoAlpha: 0,
  };
  bird.classList.add(FLYING_CLASS);
  const ghosts = [
    ...trail(near, "bird-near", NEAR_SHOULDER, [9, 18]),
    ...trail(far, "bird-far", FAR_SHOULDER, [-8, -16]),
  ];
  gsap.set(flight, start);
  // El eje de cada ala va desde el primer giro: si cambia después, GSAP lo compensa corriendo el
  // ala, que vuela despegada del cuerpo y salta a su lugar al terminar.
  const nearAxis = { svgOrigin: NEAR_SHOULDER };
  const farAxis = { svgOrigin: FAR_SHOULDER };
  gsap.set(near, { rotation: -26, ...nearAxis });
  gsap.set(far, { rotation: 20, ...farAxis });

  const timeline = gsap.timeline({
    delay,
    onComplete() {
      for (const ghost of ghosts) ghost.remove();
      gsap.set([flight, near, far, tail], { clearProps: "all" });
      // `clearProps` deja el eje de GSAP escrito en cada parte, y le ganaría al del CSS: en reposo
      // las alas girarían desde la esquina del dibujo.
      for (const part of [flight, near, far, tail]) {
        for (const name of ["style", "transform", "data-svg-origin"]) part.removeAttribute(name);
      }
      bird.classList.remove(FLYING_CLASS);
    },
  });

  // Alas: baten rápido y parejo alrededor de su pose final; al posarse, cada batido es más corto
  // y más lento, hasta quedar en esa pose.
  const beat = { duration: 0.05, ease: "sine.inOut", yoyo: true, repeat: 57 };
  timeline
    .to(near, { rotation: 20, ...nearAxis, ...beat }, 0)
    .to(far, { rotation: -16, ...farAxis, ...beat }, 0)
    .to(ghosts, { opacity: 0, duration: 0.4 }, 2.5);
  let at = 2.9;
  for (const [nearTurn, farTurn, duration] of [
    [13, -10, 0.08],
    [-11, 9, 0.11],
    [6, -5, 0.14],
    [0, 0, 0.26],
  ] as const) {
    const ease = "sine.inOut";
    timeline
      .to(near, { rotation: nearTurn, ...nearAxis, duration, ease }, at)
      .to(far, { rotation: farTurn, ...farAxis, duration, ease }, at);
    at += duration;
  }

  // Llegada hasta quedar flotando sobre la flor. Horizontal y vertical llevan ritmos distintos,
  // que es lo que dibuja la curva.
  if (start.autoAlpha === 1) {
    // Desde la apertura: crece mientras empieza a aletear, como quien se acerca, y sale.
    timeline
      .to(flight, { scale: start.scale * 1.5, duration: 0.55, ease: "sine.inOut" }, 0)
      .to(flight, { rotation: 10, duration: 0.55, ease: "sine.inOut" }, 0)
      .to(flight, { scale: 1, duration: 1, ease: "sine.inOut" }, 0.55)
      .to(flight, { xPercent: 6, duration: 1.05, ease: "sine.inOut" }, 0.5)
      .to(flight, { yPercent: -10, duration: 1.05, ease: "power2.out" }, 0.55)
      .to(flight, { rotation: -36, duration: 0.8, ease: "sine.inOut" }, 0.8);
  } else {
    timeline
      .to(flight, { autoAlpha: 1, duration: 0.2 }, 0)
      .to(flight, { scale: 1, duration: 1, ease: "sine.out" }, 0)
      .to(flight, { xPercent: -95, duration: 0.95, ease: "power2.out" }, 0)
      .to(flight, { yPercent: 14, duration: 0.5, ease: "sine.out" }, 0)
      .to(flight, { yPercent: -46, duration: 0.45, ease: "sine.inOut" }, 0.5)
      // Frena: se levanta, abre la cola y vuelve hacia la flor volando para atrás.
      .to(flight, { rotation: 20, duration: 0.45, ease: "sine.inOut" }, 0.5)
      .to(tail, { rotation: -16, svgOrigin: TAIL_BASE, duration: 0.35, ease: "sine.out" }, 0.6)
      .to(tail, { rotation: 0, svgOrigin: TAIL_BASE, duration: 0.5, ease: "sine.inOut" }, 1.2)
      .to(flight, { xPercent: 6, duration: 0.65, ease: "sine.inOut" }, 0.95)
      .to(flight, { yPercent: -10, duration: 0.65, ease: "sine.inOut" }, 0.95)
      .to(flight, { rotation: -36, duration: 0.65, ease: "sine.inOut" }, 0.95);
  }

  const sip = { xPercent: 17, yPercent: 21, rotation: -62, duration: 0.22, ease: "sine.inOut" };
  timeline
    .to(flight, { ...sip, yoyo: true, repeat: 3 }, 1.6)
    // Sube a su lugar y se posa, sin pasarse.
    .to(flight, { xPercent: 0, duration: 0.85, ease: "sine.inOut" }, SIPPED_AT)
    .to(flight, { yPercent: 0, duration: 0.95, ease: "sine.inOut" }, SIPPED_AT)
    .to(flight, { rotation: 0, duration: 0.95, ease: "sine.inOut" }, SIPPED_AT);
  return true;
}

// Al abrir la app instalada: desde dónde sale, para que no se note el paso de la pantalla de
// apertura (grande, en el centro) a su lugar en el letrero.
function opening(flight: Element) {
  const { classList } = flight.ownerDocument.documentElement;
  if (!classList.contains(OPENING_CLASS)) return undefined;
  const from = flight.getBoundingClientRect();
  classList.remove(OPENING_CLASS);
  const to = flight.getBoundingClientRect();
  const middle = (start: number, size: number) => start + size / 2;
  return {
    xPercent: ((middle(from.x, from.width) - middle(to.x, to.width)) / to.width) * 100,
    yPercent: ((middle(from.y, from.height) - middle(to.y, to.height)) / to.height) * 100,
    rotation: 0,
    scale: from.width / to.width,
    autoAlpha: 1,
  };
}
