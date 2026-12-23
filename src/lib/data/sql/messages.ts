import { readDb } from "@/lib/db";
import { countRows } from "@/lib/db/count";
import {
  PUBLIC_MESSAGE_COLUMNS,
  type PublicMessage,
  type PublicMessageListOptions,
} from "../shapes";

export function getPublicMessages({
  limit = 60,
  pinnedOnly = false,
}: PublicMessageListOptions = {}): Promise<PublicMessage[]> {
  let query = readDb().selectFrom("messages").select(PUBLIC_MESSAGE_COLUMNS);
  if (pinnedOnly) query = query.where("is_pinned", "=", true);
  return query
    .orderBy("is_pinned", "desc")
    .orderBy("created_at", "desc")
    .orderBy("id")
    .limit(limit)
    .execute();
}

export const getPublicMessageCount = () => countRows(readDb().selectFrom("messages"));
