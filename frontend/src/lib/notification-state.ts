// Bell state is scoped to an account, never to a displayed title or a shared key.
export function notificationReadKey(accountId: number): string {
  return `pharmacy_read_notifications_v2_u${accountId}`;
}

export function readNotificationIds(storage: Pick<Storage, 'getItem'>, accountId: number): Set<string> {
  try {
    const value: unknown = JSON.parse(storage.getItem(notificationReadKey(accountId)) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function uniqueNotificationSnapshot<T extends { id: string }>(items: T[]): T[] {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}

export function inventorySummaryKey(group: string, ids: number[]): string {
  return `alert:${group}:${[...new Set(ids)].sort((a, b) => a - b).join(',')}`;
}
