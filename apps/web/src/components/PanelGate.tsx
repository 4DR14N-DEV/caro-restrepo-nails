import { loginUrl } from "../lib/next";
import { BirdScreen } from "./BirdScreen";

// Quien llega al panel sin ser Caro: sin sesión, a ingresar (y vuelve a `next`); con la de una
// clienta, al inicio.
export function PanelGate({ next }: { next?: string }) {
  if (!next) {
    return (
      <BirdScreen
        title="Solo para Caro"
        actions={
          <a href="/" className="btn w-full">
            Ir al inicio
          </a>
        }
      >
        Esta página es solo para Caro.
      </BirdScreen>
    );
  }
  return (
    <BirdScreen
      title="Tu panel"
      actions={
        <a href={loginUrl(next)} className="btn w-full">
          Ingresar
        </a>
      }
    >
      Ingresa con la cuenta de Caro para verlo.
    </BirdScreen>
  );
}
