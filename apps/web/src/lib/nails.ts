// La forma de la uña que acompaña a cada servicio, según su nombre: Caro los crea con el nombre que
// quiere, así que no hay una lista fija. Si no se reconoce, la cuadrada, que es la más natural.
export type NailShape = "square" | "almond" | "ballerina";

export function nailShape(service: string): NailShape {
  const name = service
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/press|tip/.test(name)) return "ballerina";
  if (/rubber|esculpid|acrilic|polygel|gel /.test(name)) return "almond";
  return "square";
}
