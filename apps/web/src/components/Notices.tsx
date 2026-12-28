import { formatDayShort, type ClientNotice } from "@caro/shared";
import { useEffect } from "react";
import { api } from "../lib/api";

function NoticeItem({ notice }: { notice: ClientNotice }) {
  return (
    <li
      className={`flex flex-col gap-1 rounded-xl border p-4 ${notice.unread ? "border-accent" : "border-line-soft"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{notice.title}</p>
        <span className="shrink-0 text-sm text-muted">{formatDayShort(notice.date)}</span>
      </div>
      <p className="text-sm text-muted">{notice.body}</p>
    </li>
  );
}

// Las novedades que la clienta todavía no vio (RF24), arriba de sus citas. Al mostrarlas quedan como
// vistas en el servidor; acá siguen hasta que vuelva a entrar.
export function NewNotices({ notices }: { notices: readonly ClientNotice[] }) {
  const unread = notices.filter((notice) => notice.unread);
  // La lista llega de la más nueva a la más vieja.
  const newest = unread[0]?.id;

  useEffect(() => {
    if (newest) void api.readNotices(newest);
  }, [newest]);

  if (unread.length === 0) return null;
  return (
    <section aria-labelledby="novedades" className="flex flex-col gap-3">
      <h2 id="novedades" className="text-2xl">
        Novedades
      </h2>
      <ul className="flex flex-col gap-3">
        {unread.map((notice) => (
          <NoticeItem key={notice.id} notice={notice} />
        ))}
      </ul>
    </section>
  );
}

// Las que ya vio, plegadas al final.
export function OlderNotices({ notices }: { notices: readonly ClientNotice[] }) {
  const seen = notices.filter((notice) => !notice.unread);
  if (seen.length === 0) return null;
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center text-muted underline">
        Novedades anteriores
      </summary>
      <ul className="flex flex-col gap-3 pt-3">
        {seen.map((notice) => (
          <NoticeItem key={notice.id} notice={notice} />
        ))}
      </ul>
    </details>
  );
}
