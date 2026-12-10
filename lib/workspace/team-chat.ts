/** Team chat: message shape and transcript layout (no app imports, so node tests can load it). */

export type TeamMessage = { id: string; userId: string; body: string; createdAt: string };

export const TEAM_MESSAGE_MAX = 2000;
export const TEAM_CHAT_PAGE = 60;

const RUN_GAP_MS = 5 * 60_000;
const TIME_GAP_MS = 60 * 60_000;

export type ChatRow = {
  message: TeamMessage;
  /** First bubble of a run from one sender (shows the name). */
  startsRun: boolean;
  /** Last bubble of a run (gets the tail and the avatar). */
  endsRun: boolean;
  /** Show a centred timestamp above this message. */
  showTime: boolean;
};

/** iMessage-style grouping: same sender within 5 min forms a run; a timestamp appears after an hour's silence. */
export function layoutMessages(list: readonly TeamMessage[]): ChatRow[] {
  return list.map((message, i) => {
    const prev = list[i - 1];
    const next = list[i + 1];
    const at = Date.parse(message.createdAt);
    const showTime = !prev || at - Date.parse(prev.createdAt) >= TIME_GAP_MS;
    const joinsPrev = !!prev && !showTime && prev.userId === message.userId && at - Date.parse(prev.createdAt) < RUN_GAP_MS;
    const nextAt = next ? Date.parse(next.createdAt) : 0;
    const joinsNext = !!next && next.userId === message.userId && nextAt - at < RUN_GAP_MS && nextAt - at < TIME_GAP_MS;
    return { message, startsRun: !joinsPrev, endsRun: !joinsNext, showTime };
  });
}

/** Add or replace messages by id, keeping the list in time order. */
export function mergeMessages(list: readonly TeamMessage[], incoming: readonly TeamMessage[]): TeamMessage[] {
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export function toTeamMessage(row: { id: string; user_id: string; body: string; created_at: string }): TeamMessage {
  return { id: row.id, userId: row.user_id, body: row.body, createdAt: row.created_at };
}
