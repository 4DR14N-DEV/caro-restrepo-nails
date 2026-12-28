import {
  clientNoticeText,
  NOTICES_LIMIT,
  noticesReadSchema,
  type ClientNotice,
  type ClientNotices,
} from "@caro/shared";
import { and, count, desc, eq, isNull, lte } from "drizzle-orm";
import { Router } from "express";
import { currentUser } from "../auth/require-user.js";
import { bogotaDate, bogotaTime } from "../booking/dates.js";
import type { Database } from "../db/client.js";
import { notices } from "../db/schema.js";
import { invalidInput } from "../http.js";

// Cuántas novedades todavía no vio esta clienta: es el contador de "Mis citas". Va junto con la
// sesión y es un adorno: si falla, la sesión responde igual.
export async function countUnread(db: Database, userId: string): Promise<number> {
  try {
    const [row] = await db
      .select({ unread: count() })
      .from(notices)
      .where(and(eq(notices.userId, userId), isNull(notices.readAt)));
    return row?.unread ?? 0;
  } catch (error) {
    console.error("No se pudieron contar las novedades.", error);
    return 0;
  }
}

function toClientNotice(row: typeof notices.$inferSelect): ClientNotice {
  const text = row.startAt
    ? { date: bogotaDate(row.startAt), time: bogotaTime(row.startAt) }
    : { date: "", time: "" };
  return {
    id: row.id,
    ...clientNoticeText({ kind: row.kind, ...text }),
    date: bogotaDate(row.createdAt),
    unread: row.readAt === null,
  };
}

// La lista de novedades de la cuenta con sesión (RF24): llega a todas, tengan o no los avisos push.
export function noticesRouter(db: Database, now: () => Date): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const user = await currentUser(db, req, res);
    if (!user) return;
    const rows = await db
      .select()
      .from(notices)
      .where(eq(notices.userId, user.id))
      .orderBy(desc(notices.createdAt), desc(notices.id))
      .limit(NOTICES_LIMIT);
    const result: ClientNotices = { notices: rows.map(toClientNotice) };
    res.set("Cache-Control", "no-store").json(result);
  });

  // Marca como vistas la novedad `upTo` y las anteriores. Una que llegó mientras tanto, y que la
  // página todavía no mostró, sigue sin ver.
  router.post("/read", async (req, res) => {
    const user = await currentUser(db, req, res);
    if (!user) return;
    const parsed = noticesReadSchema.safeParse(req.body);
    if (!parsed.success) return invalidInput(res, parsed.error);

    const mine = eq(notices.userId, user.id);
    const [last] = await db
      .select({ createdAt: notices.createdAt })
      .from(notices)
      .where(and(mine, eq(notices.id, parsed.data.upTo)));
    if (last) {
      await db
        .update(notices)
        .set({ readAt: now() })
        .where(and(mine, isNull(notices.readAt), lte(notices.createdAt, last.createdAt)));
    }
    res.status(204).end();
  });

  return router;
}
