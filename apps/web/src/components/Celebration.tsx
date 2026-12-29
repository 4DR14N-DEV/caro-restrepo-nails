import { useEffect, useState, type CSSProperties } from "react";
import { loadBirdArt } from "../lib/bird-art";
import "../styles/bird.css";
import "../styles/celebration.css";

// Uñas esmaltadas que caen cuando llega el colibrí: dónde empiezan (%), cuánto se corren (rem),
// cuándo salen (s), cuánto giran y de qué color son.
const NAILS = [
  [14, -1.5, 0.1, 210, "var(--primary)"],
  [24, 1, 0.45, -160, "var(--champagne)"],
  [33, -0.5, 0, 140, "var(--logo-2)"],
  [42, 1.5, 0.6, -230, "var(--primary)"],
  [50, -1, 0.25, 190, "var(--champagne)"],
  [58, 0.5, 0.7, -150, "var(--logo-2)"],
  [66, -1.5, 0.15, 240, "var(--primary)"],
  [75, 1, 0.5, -200, "var(--champagne)"],
  [85, -0.5, 0.3, 170, "var(--primary)"],
] as const;

// El colibrí llega volando y se queda sobre la buena noticia. Es solo un adorno: quien pide menos
// movimiento lo ve quieto y sin uñas cayendo (styles/celebration.css).
export function Celebration() {
  const [art, setArt] = useState<string>();

  useEffect(() => {
    let active = true;
    // Si no baja, la confirmación se ve igual, sin él.
    loadBirdArt().then(
      (svg) => active && setArt(svg),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <div aria-hidden="true" className="celebration">
      {art && (
        <>
          <span className="hero-bird">
            <span className="bird-flight" dangerouslySetInnerHTML={{ __html: art }} />
          </span>
          {NAILS.map(([left, drift, delay, turn, color]) => (
            <span
              key={left}
              className="falling-nail"
              style={
                {
                  left: `${left}%`,
                  "--drift": `${drift}rem`,
                  "--delay": `${delay}s`,
                  "--turn": `${turn}deg`,
                  "--polish": color,
                } as CSSProperties
              }
            />
          ))}
        </>
      )}
    </div>
  );
}
