export const PRESENCE_TTL_MS = 45_000;
export const MAX_PRESENCE_SESSIONS = 2_000;
const SESSION_ID = /^[a-zA-Z0-9-]{8,64}$/;

export function touchPresence(sessions: Map<string, number>, id: string, now: number): number {
  for (const [key, seen] of sessions) {
    if (now - seen > PRESENCE_TTL_MS) sessions.delete(key);
  }
  if (SESSION_ID.test(id)) {
    if (sessions.has(id)) {
      sessions.delete(id);
    } else if (sessions.size >= MAX_PRESENCE_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (oldestKey !== undefined) sessions.delete(oldestKey);
    }
    sessions.set(id, now);
  }
  return sessions.size;
}
