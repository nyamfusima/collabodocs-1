export type PresenceEntry = {
  presence_ref: string;
  userId: string;
  label: string;
  seenAt: number;
};

export type ActivePresenceEntry = Omit<PresenceEntry, "presence_ref"> & { self: boolean };

export function getActivePresence(
  state: Record<string, PresenceEntry[]>,
  currentUserId: string,
  now: number,
  expiryMs: number,
): ActivePresenceEntry[] {
  const unique = new Map<string, ActivePresenceEntry>();
  for (const presences of Object.values(state)) {
    for (const presence of presences) {
      if (
        !presence.userId ||
        typeof presence.label !== "string" ||
        !Number.isFinite(presence.seenAt) ||
        presence.seenAt > now ||
        now - presence.seenAt > expiryMs
      ) {
        continue;
      }

      const entry = {
        userId: presence.userId,
        label: presence.label || "Collaborator",
        seenAt: presence.seenAt,
        self: presence.userId === currentUserId,
      };
      const previous = unique.get(entry.userId);
      if (!previous || previous.seenAt < entry.seenAt) unique.set(entry.userId, entry);
    }
  }
  return [...unique.values()].sort((a, b) => Number(b.self) - Number(a.self));
}
