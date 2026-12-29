import { formatDayShort, type ClientNotice } from "@caro/shared";
import { useEffect } from "react";
import { api } from "../lib/api";
import { keepTimes } from "../lib/text";
import { Icon } from "./Icon";

function NoticeList({ notices }: { notices: readonly ClientNotice[] }) {
  return (
    <ul className="border-b border-line">
      {notices.map((notice) => (
        <li key={notice.id} className="list-row items-start py-4">
          <div className="flex-1">
            <p>{notice.title}</p>
            <p className="mt-0.5 text-muted">{keepTimes(notice.body)}</p>
          </div>
          <span className="shrink-0 text-[0.9375rem] text-muted">
            {formatDayShort(notice.date)}
          </span>
        </li>
      ))}
    </ul>
  );
}

// Las novedades de la clienta (RF24): las que todavía no vio y, plegadas, las anteriores. Al
// mostrarlas quedan como vistas en el servidor; acá siguen hasta que vuelva a entrar.
export function Notices({ notices }: { notices: readonly ClientNotice[] }) {
  const unread = notices.filter((notice) => notice.unread);
  const seen = notices.filter((notice) => !notice.unread);
  // La lista llega de la más nueva a la más vieja.
  const newest = unread[0]?.id;

  useEffect(() => {
    if (newest) void api.readNotices(newest);
  }, [newest]);

  return (
    <>
      {unread.length > 0 && (
        <section aria-labelledby="novedades">
          <h2 id="novedades" className="mb-3.5 text-[2rem]">
            Novedades
          </h2>
          <NoticeList notices={unread} />
        </section>
      )}
      {seen.length > 0 && (
        <details>
          <summary className="btn-text cursor-pointer pl-2.5">
            <Icon name="next" size={17} weight={2.2} />
            Novedades anteriores
          </summary>
          <div className="pt-2">
            <NoticeList notices={seen} />
          </div>
        </details>
      )}
    </>
  );
}
