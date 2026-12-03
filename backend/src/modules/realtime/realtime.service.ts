import { Injectable, type MessageEvent } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Observable, Subject, interval, map, merge } from 'rxjs';

export type RealtimeDomain =
  | 'SALES'
  | 'GOODS_RECEIPTS'
  | 'STOCKTAKES'
  | 'MEDICINES'
  | 'INVENTORY'
  | 'CUSTOMERS'
  | 'SUPPLIERS'
  | 'USERS'
  | 'PRESCRIPTIONS'
  | 'PROFILE'
  | 'SYSTEM';

export interface RealtimeEventPayload {
  id: string;
  timestamp: string;
  domain: RealtimeDomain;
  action: string;
  title: string;
  message: string;
  href: string;
  tone: 'success' | 'info' | 'warning' | 'danger';
  actorId: number | null;
  actorName: string | null;
}

@Injectable()
export class RealtimeService {
  private readonly eventSubject = new Subject<RealtimeEventPayload>();
  private readonly recentEvents: RealtimeEventPayload[] = [];
  private readonly cacheFilePath = path.join(
    process.cwd(),
    '.realtime-events-cache.json',
  );
  private seq = 0;

  constructor() {
    this.loadCachedEvents();
  }

  private loadCachedEvents() {
    try {
      if (fs.existsSync(this.cacheFilePath)) {
        const raw = fs.readFileSync(this.cacheFilePath, 'utf8');
        const arr = JSON.parse(raw) as RealtimeEventPayload[];
        if (Array.isArray(arr)) {
          this.recentEvents.push(...arr.slice(0, 40));
        }
      }
    } catch {
      // ignore
    }
  }

  private saveCachedEvents() {
    try {
      fs.writeFileSync(
        this.cacheFilePath,
        JSON.stringify(this.recentEvents.slice(0, 40), null, 2),
        'utf8',
      );
    } catch {
      // ignore
    }
  }

  broadcast(
    payload: Omit<RealtimeEventPayload, 'id' | 'timestamp'>,
  ): RealtimeEventPayload {
    this.seq += 1;
    const fullEvent: RealtimeEventPayload = {
      ...payload,
      id: `rt-${Date.now()}-${this.seq}`,
      timestamp: new Date().toISOString(),
    };

    // Nếu có sự kiện mới cùng chứng từ (ví dụ: HĐ-0017 chuyển từ Đơn chờ sang Hoàn tất),
    // tự động gỡ bỏ sự kiện "Lưu đơn chờ" cũ của chính chứng từ đó để tránh rác thông báo
    if (fullEvent.href && /\/\d+$/.test(fullEvent.href)) {
      const existingIdx = this.recentEvents.findIndex(
        (e) => e.href === fullEvent.href,
      );
      if (existingIdx !== -1) {
        this.recentEvents.splice(existingIdx, 1);
      }
    }

    this.recentEvents.unshift(fullEvent);
    if (this.recentEvents.length > 40) {
      this.recentEvents.length = 40;
    }
    this.saveCachedEvents();

    this.eventSubject.next(fullEvent);
    return fullEvent;
  }

  getRecentEvents(limit = 25): RealtimeEventPayload[] {
    return this.recentEvents.slice(0, Math.max(1, Math.min(40, limit)));
  }

  getStream(): Observable<MessageEvent> {
    const events$ = this.eventSubject.asObservable().pipe(
      map(
        (evt): MessageEvent => ({
          id: evt.id,
          type: 'pharmacy-event',
          data: evt,
        }),
      ),
    );

    const heartbeat$ = interval(20_000).pipe(
      map(
        (): MessageEvent => ({
          type: 'heartbeat',
          data: { ts: Date.now() },
        }),
      ),
    );

    return merge(events$, heartbeat$);
  }
}
