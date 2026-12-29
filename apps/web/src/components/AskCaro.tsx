import { askCaro } from "../lib/contact";

// "Para cambios, escríbele a Caro.": cuando la clienta ya no puede hacerlo sola.
export function AskCaro() {
  return (
    <a
      href={askCaro("Hola Caro, quiero cambiar mi cita.")}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-3"
    >
      escríbele a Caro
    </a>
  );
}
