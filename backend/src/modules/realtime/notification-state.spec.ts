import { describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';

// Use the existing Vitest runner for pure browser-state helpers without extending
// the backend compiler's rootDir to include the frontend application.
const {
  inventorySummaryKey,
  notificationReadKey,
  readNotificationIds,
  uniqueNotificationSnapshot,
} = await vi.importActual<{
  inventorySummaryKey: (group: string, ids: number[]) => string;
  notificationReadKey: (accountId: number) => string;
  readNotificationIds: (
    storage: { getItem: (key: string) => string | null },
    accountId: number,
  ) => Set<string>;
  uniqueNotificationSnapshot: <T extends { id: string }>(items: T[]) => T[];
}>(
  fileURLToPath(
    new URL(
      '../../../../frontend/src/lib/notification-state.ts',
      import.meta.url,
    ),
  ),
);

describe('Bell state', () => {
  it('keeps read state separate by account and ignores the legacy shared key', () => {
    const values = new Map([
      ['pharmacy_read_notifications_v1', '["shared"]'],
      [notificationReadKey(1), '["receipt:1:done"]'],
    ]);
    const storage = { getItem: (key: string) => values.get(key) ?? null };
    expect([...readNotificationIds(storage, 1)]).toEqual(['receipt:1:done']);
    expect([...readNotificationIds(storage, 2)]).toEqual([]);
  });

  it('deduplicates SSE/history by ID, never by title, and replaces obsolete snapshots', () => {
    const first = { id: 'pending:receipt:1', title: 'Có phiếu nhập cần duyệt' };
    const second = { ...first, id: 'pending:receipt:2' };
    expect(uniqueNotificationSnapshot([first, second, first])).toEqual([
      first,
      second,
    ]);
    const read = new Set([first.id]);
    expect(read.has(second.id)).toBe(false);
    expect(read.has('receipt:1:done')).toBe(false);
    expect(
      uniqueNotificationSnapshot([{ ...first, id: 'receipt:1:done' }]),
    ).toHaveLength(1);
  });

  it('keeps the same aggregate alert identity on refresh and changes it when membership changes', () => {
    expect(inventorySummaryKey('expired', [3, 1, 3])).toBe(
      inventorySummaryKey('expired', [1, 3]),
    );
    expect(inventorySummaryKey('expired', [1, 3])).not.toBe(
      inventorySummaryKey('expired', [1, 4]),
    );
    expect(inventorySummaryKey('expired', [1])).not.toBe(
      inventorySummaryKey('near-expiry', [1]),
    );
  });

  it('tolerates malformed or unavailable browser storage', () => {
    expect(readNotificationIds({ getItem: () => '{broken' }, 1).size).toBe(0);
    expect(
      readNotificationIds(
        {
          getItem: () => {
            throw new Error('disabled');
          },
        },
        1,
      ).size,
    ).toBe(0);
  });
});
