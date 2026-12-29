// "10:00 a. m." no se parte en dos renglones: los espacios de la hora son de los que no cortan.
export const keepTimes = (text: string) =>
  text.replace(/(\d) ([ap])\. m\./g, "$1\u00a0$2.\u00a0m.");
