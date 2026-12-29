// La inicial de una clienta en un círculo, al lado de su nombre.
export function Initial({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-11.5 shrink-0 place-items-center rounded-full bg-soft font-display text-2xl leading-none font-medium"
    >
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}
