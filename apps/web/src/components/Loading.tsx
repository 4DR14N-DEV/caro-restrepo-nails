// Las filas de una lista mientras llega: la forma de lo que va a aparecer, sin texto.
export function Loading({
  label,
  rows = 4,
  card = false,
}: {
  // Lo que oye quien usa lector de pantalla.
  label: string;
  rows?: number;
  // Con la tarjeta de color arriba (Mis citas, el día de Caro).
  card?: boolean;
}) {
  return (
    <div className="loading">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true">
        {card && (
          <div className="shine relative mb-8 grid h-72 content-start gap-4.5 overflow-hidden rounded-[0.625rem] bg-card px-6 py-8">
            {["h-4 w-1/2", "h-16 w-3/5", "h-4 w-7/12", "h-4 w-2/5"].map((size) => (
              <span key={size} className={`rounded-md bg-on-card/20 ${size}`} />
            ))}
          </div>
        )}
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="list-row py-4.5">
            <span className="size-11.5 rounded-md bg-surface-alt" />
            <span className="grid flex-1 gap-2.5">
              <span
                className="h-3.5 rounded-full bg-surface-alt"
                style={{ width: `${[62, 50, 66, 44][index % 4]}%` }}
              />
              <span
                className="h-3 rounded-full bg-surface-alt"
                style={{ width: `${[44, 58, 36, 52][index % 4]}%` }}
              />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
