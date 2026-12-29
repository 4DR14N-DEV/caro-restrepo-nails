import type { ReactNode } from "react";

interface Props {
  // Cuánto va, de 0 a 1.
  progress: number;
  // Lo mismo que dice la cita, para verlo en claro sobre la parte ya pintada.
  children: ReactNode;
}

// Una cita en curso se va pintando de arriba hacia abajo, como una uña: el esmalte baja con el
// tiempo, con su borde líquido, y el pincel lo va llevando. Es un adorno sobre la cita.
export function PolishCoat({ progress, children }: Props) {
  return (
    <span
      aria-hidden="true"
      className="polish-coat"
      style={{ height: `${Math.max(4, progress * 100)}%` }}
    >
      <span className="polish-words">{children}</span>
      <svg className="polish-edge" viewBox="0 0 240 14" preserveAspectRatio="none">
        <path d="M0 0H240V5C228 13 216 13 204 6S180 1 168 7 144 14 132 6 108 0 96 6 72 13 60 6 36 0 24 6 6 12 0 5Z" />
      </svg>
      <svg className="polish-brush" viewBox="0 0 30 92">
        <rect x="8" y="0" width="14" height="50" rx="5" fill="var(--gold)" />
        <rect x="10.5" y="2" width="3" height="46" rx="1.5" fill="#fff" opacity="0.45" />
        <rect x="11" y="50" width="8" height="12" fill="#d9d2d0" />
        <path d="M10 61h10l1.5 17C21.5 86 18 91 15 91s-6.5-5-6.5-13Z" fill="var(--polish)" />
        <path
          d="M12 64l-.8 14c0 4 1 7 2 9"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.5"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
