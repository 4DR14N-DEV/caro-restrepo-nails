import { useEffect, useState } from "react";
import { applyTheme, currentTheme, type Theme } from "../lib/theme";
import { Icon } from "./Icon";

// Botón para pasar de tema claro a oscuro y al revés. Muestra el ícono del tema al que lleva.
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>();

  // El tema se lee en el navegador: al compilar la página no se sabe.
  useEffect(() => {
    setTheme(currentTheme());
  }, []);

  if (!theme) return <span className="size-11" aria-hidden="true" />;

  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => {
        applyTheme(next);
        setTheme(next);
      }}
      aria-label={next === "dark" ? "Cambiar a tema oscuro" : "Cambiar a tema claro"}
      className="-mr-2.5 flex size-11 items-center justify-center rounded-full hover:bg-surface-alt"
    >
      <Icon name={next === "dark" ? "moon" : "sun"} />
    </button>
  );
}
