// La inicial de una clienta en un círculo, al lado de su nombre.
export function Initial({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-11.5 shrink-0 place-items-center rounded-full bg-soft in-aria-[current=true]:bg-primary in-aria-[current=true]:text-on-primary display text-2xl leading-none"
    >
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}
