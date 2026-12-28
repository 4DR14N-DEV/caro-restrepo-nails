// Imágenes de apertura de la app instalada en iPhone: el colibrí solo, sobre el fondo del tema
// que tenga el celular. iPhone no usa las del manifest y, si ninguna coincide exactamente con la pantalla, abre en blanco. Medidas en
// puntos; `density` es cuántos píxeles tiene cada punto.
const PHONES = [
  { width: 375, height: 667, density: 2 }, // SE, 8
  { width: 414, height: 896, density: 2 }, // XR, 11
  { width: 375, height: 812, density: 3 }, // X, XS, 11 Pro, 12 y 13 mini
  { width: 414, height: 896, density: 3 }, // XS Max, 11 Pro Max
  { width: 390, height: 844, density: 3 }, // 12, 13, 14
  { width: 428, height: 926, density: 3 }, // 12 y 13 Pro Max, 14 Plus
  { width: 393, height: 852, density: 3 }, // 14 Pro, 15, 16
  { width: 430, height: 932, density: 3 }, // 14 Pro Max, 15 y 16 Plus
  { width: 402, height: 874, density: 3 }, // 16 Pro, 17
  { width: 420, height: 912, density: 3 }, // Air
  { width: 440, height: 956, density: 3 }, // 16 y 17 Pro Max
];

const THEMES = ["light", "dark"] as const;

export const SPLASH_SCREENS = THEMES.flatMap((theme) =>
  PHONES.map(({ width, height, density }) => ({
    theme,
    width,
    height,
    density,
    href: `/splash/${theme}/${width * density}x${height * density}.png`,
    media: `(prefers-color-scheme: ${theme}) and (device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${density}) and (orientation: portrait)`,
  })),
);
