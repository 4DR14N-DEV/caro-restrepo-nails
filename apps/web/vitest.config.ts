import { defineConfig } from "vitest/config";

// Varios tests recorren una pantalla completa, con clics y escritura: tardan hasta 2 s, y más en una
// máquina cargada como la de la CI. Con los 5 s de siempre fallaban de a ratos.
export default defineConfig({
  test: { testTimeout: 15_000 },
});
