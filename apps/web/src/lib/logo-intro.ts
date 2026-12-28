// Animación de entrada del letrero en la portada (GSAP). Se ve una vez por visita y nunca con
// "reducir movimiento". Un script en línea de la portada decide con `shouldPlayIntro` antes de
// pintar y marca <html> con INTRO_CLASS, que oculta las partes del letrero; después
// `startLogoIntro` las anima. Sin JavaScript, o si GSAP no llega a tiempo, el letrero se ve
// armado.

export const INTRO_CLASS = "logo-intro";

interface IntroWindow {
  matchMedia(query: string): { matches: boolean };
  sessionStorage: Pick<Storage, "getItem" | "setItem">;
}

// Va sin imports ni constantes de afuera: la portada la copia tal cual en un script en línea.
export function shouldPlayIntro(win: IntroWindow): boolean {
  if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return win.sessionStorage.getItem("logo-intro-seen") !== "1";
  } catch {
    // Sin acceso a la sesión no se puede saber si ya se vio: se anima.
    return true;
  }
}

// ¿Se abrió como app instalada? En iPhone lo dice `navigator.standalone`. También va copiada.
export function isInstalledApp(win: {
  matchMedia(query: string): { matches: boolean };
  navigator: { standalone?: boolean };
}): boolean {
  return win.matchMedia("(display-mode: standalone)").matches || win.navigator.standalone === true;
}

interface TimelineLike {
  to(targets: unknown, vars: object, position?: number): TimelineLike;
  fromTo(targets: unknown, from: object, to: object, position?: number): TimelineLike;
}

export interface GsapLike {
  set(targets: unknown, vars: object): unknown;
  timeline(vars?: object): TimelineLike;
}

// Anima el letrero si la portada lo marcó. Devuelve si arrancó la animación. La última letra
// empieza como una cayena, para el colibrí: en `flowerClosesAt` se cierra y se escribe la letra.
export function startLogoIntro(
  svg: SVGSVGElement | null,
  doc: Document,
  win: IntroWindow,
  gsap: GsapLike,
  flowerClosesAt = 2.5,
): boolean {
  const html = doc.documentElement;
  if (!html.classList.contains(INTRO_CLASS)) return false;
  if (!svg) {
    html.classList.remove(INTRO_CLASS);
    return false;
  }
  try {
    win.sessionStorage.setItem("logo-intro-seen", "1");
  } catch {
    // Sin sesión se repetirá en la próxima visita a la portada; no pasa nada más.
  }

  const glyphs = [...svg.querySelectorAll(".logo-glyph")];
  const flower = svg.querySelector(".logo-flower");
  const letters = flower ? glyphs.slice(0, -1) : glyphs;
  const lines = svg.querySelectorAll(".logo-line");
  const word = svg.querySelector(".logo-word");

  // Estado inicial puesto por GSAP; recién ahí se quita la marca que ocultaba todo con CSS.
  gsap.set(glyphs, { fillOpacity: 0, strokeWidth: 1.2, drawSVG: "0%" });
  gsap.set(lines, { drawSVG: "0%" });
  gsap.set(word, { opacity: 0, y: 6 });
  if (flower) prepareFlower(flower, gsap);
  html.classList.remove(INTRO_CLASS);

  // Unos 2,1 s: el nombre se escribe con un trazo dorado y se rellena, y se abren las líneas con
  // "NAILS". El colibrí tiene su propio vuelo (bird-flight.ts).
  const timeline = gsap.timeline({ defaults: { ease: "power2.out" } });
  timeline
    .to(letters, { drawSVG: "100%", duration: 0.5, stagger: 0.09, ease: "power1.inOut" }, 0)
    .to(letters, { fillOpacity: 1, strokeWidth: 0, duration: 0.5, stagger: 0.05 }, 0.6)
    .to(lines, { drawSVG: "100%", duration: 0.6, ease: "power2.inOut" }, 1.3)
    .to(word, { opacity: 1, y: 0, duration: 0.5 }, 1.6);
  if (flower) flowerIntoLetter(timeline, flower, glyphs.at(-1), flowerClosesAt);
  return true;
}

// Centro de la flor, en las unidades de su dibujo.
const CENTER = { svgOrigin: "0 0" };

const flowerParts = (flower: Element) => ({
  petals: flower.querySelectorAll(".petal"),
  veins: flower.querySelector(".flower-veins"),
  heart: flower.querySelectorAll(".flower-throat, .flower-pistil"),
});

function prepareFlower(flower: Element, gsap: GsapLike): void {
  const { petals, veins, heart } = flowerParts(flower);
  gsap.set(flower, { display: "inline" });
  gsap.set(petals, { scale: 0, rotation: -80, ...CENTER });
  gsap.set(heart, { scale: 0, ...CENTER });
  gsap.set(veins, { opacity: 0 });
}

// La flor se abre donde va la última letra, se mece cuando el colibrí se acerca y al final sus
// pétalos se recogen girando mientras la letra se escribe en el mismo lugar.
function flowerIntoLetter(
  timeline: TimelineLike,
  flower: Element,
  letter: Element | undefined,
  closesAt: number,
): void {
  const { petals, veins, heart } = flowerParts(flower);
  const bloom = { scale: 1, rotation: 0, duration: 0.75, stagger: 0.06, ease: "back.out(1.4)" };
  const sway = { rotation: 5, duration: 0.22, ease: "sine.inOut", yoyo: true, repeat: 3 };
  const fold = { scale: 0.3, rotation: 110, opacity: 0, duration: 0.75, stagger: 0.04 };
  timeline
    .to(petals, { ...bloom, ...CENTER }, 0.7)
    .to(heart, { scale: 1, duration: 0.5, stagger: 0.12, ease: "back.out(1.8)", ...CENTER }, 1.05)
    .to(veins, { opacity: 1, duration: 0.4 }, 1.25)
    .to(petals, { ...sway, ...CENTER }, closesAt - 0.88)
    .to(heart, { scale: 0, duration: 0.3, ease: "power2.in", ...CENTER }, closesAt)
    .to(veins, { opacity: 0, duration: 0.25 }, closesAt)
    .to(petals, { ...fold, ease: "power2.in", ...CENTER }, closesAt + 0.1)
    .to(letter, { drawSVG: "100%", duration: 0.7, ease: "power1.inOut" }, closesAt + 0.3)
    .to(letter, { fillOpacity: 1, strokeWidth: 0, duration: 0.5 }, closesAt + 0.65)
    .to(flower, { display: "none", duration: 0 }, closesAt + 1.1);
}
