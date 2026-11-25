export type StoredSeatHold = {
  holdId: string;
  userId: string;
  expiresAt: string;
};

function storageKey(eventId: string): string {
  return `eventsync.hold.${eventId}`;
}

export function readStoredSeatHold(eventId: string, userId?: string): StoredSeatHold | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(eventId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredSeatHold>;
    if (
      typeof parsed.holdId !== 'string' ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.expiresAt !== 'string'
    ) {
      window.sessionStorage.removeItem(storageKey(eventId));
      return null;
    }

    if (userId && parsed.userId !== userId) {
      window.sessionStorage.removeItem(storageKey(eventId));
      return null;
    }

    return parsed as StoredSeatHold;
  } catch {
    return null;
  }
}

export function writeStoredSeatHold(eventId: string, hold: StoredSeatHold): void {
  try {
    window.sessionStorage.setItem(storageKey(eventId), JSON.stringify(hold));
  } catch {
    // Session storage may be unavailable in hardened browsers. The hold still works in this tab.
  }
}

export function clearStoredSeatHold(eventId: string): void {
  try {
    window.sessionStorage.removeItem(storageKey(eventId));
  } catch {
    // Nothing to do if storage is unavailable.
  }
}
