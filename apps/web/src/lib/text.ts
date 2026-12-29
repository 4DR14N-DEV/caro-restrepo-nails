// "10:00 a. m." no se parte en dos renglones: los espacios de la hora son de los que no cortan.
export const keepTimes = (text: string) =>
  text.replace(/(\d) ([ap])\. m\./g, "$1\u00a0$2.\u00a0m.");

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Los encabezados de un calendario, de lunes a domingo.
export const WEEKDAY_INITIALS = ["L", "M", "M", "J", "V", "S", "D"];
