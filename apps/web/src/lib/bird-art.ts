// El dibujo del colibrí con las alas sueltas. Pesa 53 KB sin comprimir, así que se descarga aparte y
// solo donde vuela: al reservar se pide un paso antes, para que esté listo al confirmar.
export const loadBirdArt = () =>
  import("../assets/hummingbird.svg?raw").then(({ default: art }) => art);
