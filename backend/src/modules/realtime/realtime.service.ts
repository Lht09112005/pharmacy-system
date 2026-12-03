import {
  Injectable,
  Logger,
  UnauthorizedException,
  type MessageEvent,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  Observable,
  Subject,
  concatMap,
  interval,
  map,
  merge,
  of,
  takeWhile,
} from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MedicinesService } from '../medicines/medicines.service.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';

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
  kind: 'pending' | 'result';
}

interface StoredNotification extends RealtimeEventPayload {
  entityId: number;
  actorId: number;
  recipientStaffId?: number;
  recipientAccountId?: number;
  expectedStatus?: string;
}

export interface NotificationMutation {
  domain: RealtimeDomain;
  action: string;
  entityId?: number;
  actor: AuthenticatedUser;
  medicineRequesterId?: number;
}

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const WAREHOUSE_ROLES = ['QUAN_LY', 'QUAN_LY_KHO'];

export function canSyncDomain(
  domain: RealtimeDomain,
  roles: string[],
): boolean {
  const has = (allowed: string[]) =>
    allowed.some((role) => roles.includes(role));
  switch (domain) {
    case 'GOODS_RECEIPTS':
    case 'STOCKTAKES':
    case 'SUPPLIERS':
      return has(WAREHOUSE_ROLES);
    case 'SALES':
    case 'CUSTOMERS':
    case 'PRESCRIPTIONS':
      return has(['QUAN_LY', 'BAN_THUOC']);
    case 'USERS':
      return roles.includes('QUAN_LY');
    case 'MEDICINES':
    case 'INVENTORY':
      return has([...WAREHOUSE_ROLES, 'BAN_THUOC']);
    default:
      return false;
  }
}

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly changes = new Subject<NotificationMutation>();
  private recentEvents: StoredNotification[] = [];
  private readonly stocktakeSubmitters = new Map<string, number>();
  private readonly cacheFilePath = path.join(
    process.cwd(),
    '.realtime-events-cache.json',
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly medicines: MedicinesService,
  ) {
    try {
      if (fs.existsSync(this.cacheFilePath)) {
        const cached = JSON.parse(fs.readFileSync(this.cacheFilePath, 'utf8'));
        // Legacy broadcasts lack trustworthy recipient metadata and must not be replayed.
        if (cached?.version === 2 && Array.isArray(cached.events)) {
          this.recentEvents = cached.events.filter(
            (event: StoredNotification) =>
              event?.kind === 'result' &&
              typeof event.actorId === 'number' &&
              (typeof event.recipientStaffId === 'number' ||
                typeof event.recipientAccountId === 'number'),
          );
          this.prune();
          for (const [key, value] of Object.entries(
            cached.stocktakeSubmitters ?? {},
          )) {
            if (typeof value === 'number')
              this.stocktakeSubmitters.set(key, value);
          }
        }
      }
    } catch {
      this.logger.warn('Không thể đọc bộ nhớ thông báo.');
    }
  }

  async authenticate(token: string): Promise<AuthenticatedUser> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: number }>(token);
      const account = await this.prisma.account.findUnique({
        where: { id: payload.sub },
        include: { staff: true, accountRoles: { include: { role: true } } },
      });
      if (
        !account?.isActive ||
        !account.staff.isActive ||
        !account.accountRoles.length
      ) {
        throw new UnauthorizedException();
      }
      return {
        id: account.id,
        staffId: account.staffId,
        username: account.username,
        fullName: account.staff.fullName,
        roles: account.accountRoles.map((r) => r.role.name),
      };
    } catch {
      throw new UnauthorizedException('Phiên thông báo không còn hợp lệ.');
    }
  }

  getMedicineRequester(id: number): number | undefined {
    return this.medicines.getPendingApproval(id)?.requestedById;
  }

  async getSnapshot(token: string) {
    const user = await this.authenticate(token);
    const data = await this.getRecentEvents(user);
    const latest = await this.authenticate(token);
    if (
      latest.staffId !== user.staffId ||
      latest.roles.slice().sort().join() !== user.roles.slice().sort().join()
    ) {
      throw new UnauthorizedException('Quyền truy cập thông báo đã thay đổi.');
    }
    return { data, accountId: user.id, roles: user.roles };
  }

  private prune() {
    const counts = new Map<string, number>();
    this.recentEvents = this.recentEvents
      .filter((e) => Date.parse(e.timestamp) >= Date.now() - MAX_AGE_MS)
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
      .filter((e) => {
        const key =
          e.recipientAccountId !== undefined
            ? 'account:' + e.recipientAccountId
            : 'staff:' + e.recipientStaffId;
        const count = counts.get(key) ?? 0;
        counts.set(key, count + 1);
        return count < 30;
      });
  }

  private save() {
    this.prune();
    try {
      fs.writeFileSync(
        this.cacheFilePath,
        JSON.stringify({
          version: 2,
          events: this.recentEvents,
          stocktakeSubmitters: Object.fromEntries(this.stocktakeSubmitters),
        }),
        'utf8',
      );
    } catch {
      this.logger.warn('Không thể lưu lịch sử thông báo.');
    }
  }

  async publish(change: NotificationMutation): Promise<void> {
    try {
      if (change.domain === 'STOCKTAKES' && change.entityId) {
        const stocktake = await this.prisma.stocktake.findUnique({
          where: { id: change.entityId },
        });
        const prefix = `${change.entityId}:`;
        if (stocktake?.status === 'CHO_DUYET' && change.action === 'submit') {
          const key = prefix + stocktake.updatedAt.toISOString();
          if (!this.stocktakeSubmitters.has(key))
            this.stocktakeSubmitters.set(key, change.actor.id);
        } else if (stocktake?.status !== 'CHO_DUYET') {
          for (const key of this.stocktakeSubmitters.keys()) {
            if (key.startsWith(prefix)) this.stocktakeSubmitters.delete(key);
          }
        }
        this.save();
      }
      const event = await this.buildResult(change);
      if (event) {
        this.recentEvents = this.recentEvents.filter(
          (e) => !(e.domain === event.domain && e.entityId === event.entityId),
        );
        this.recentEvents.unshift(event);
        this.save();
      }
    } catch {
      this.logger.warn('Không thể tạo kết quả thông báo.');
    } finally {
      this.changes.next(change);
    }
  }

  private async buildResult(
    change: NotificationMutation,
  ): Promise<StoredNotification | null> {
    const { domain, action, entityId, actor } = change;
    if (!entityId) return null;
    const base = {
      id: 'notification:' + randomUUID(),
      timestamp: new Date().toISOString(),
      domain,
      action,
      entityId,
      actorId: actor.id,
      kind: 'result' as const,
      message: '',
      tone: 'success' as const,
    };
    if (domain === 'GOODS_RECEIPTS' && ['confirm', 'cancel'].includes(action)) {
      const receipt = await this.prisma.goodsReceipt.findUnique({
        where: { id: entityId },
      });
      if (!receipt || receipt.staffId === actor.staffId) return null;
      const expectedStatus = action === 'confirm' ? 'HOAN_TAT' : 'DA_HUY';
      if (receipt.status !== expectedStatus) return null;
      const timestamp = (
        receipt.completedAt ?? receipt.updatedAt
      ).toISOString();
      return {
        ...base,
        id: `receipt:${entityId}:${expectedStatus}:${timestamp}`,
        timestamp,
        recipientStaffId: receipt.staffId,
        expectedStatus,
        title:
          action === 'confirm'
            ? 'Phiếu nhập của bạn đã được duyệt'
            : 'Phiếu nhập của bạn đã bị hủy',
        tone: action === 'confirm' ? 'success' : 'warning',
        href: '/goods-receipts/' + entityId,
      };
    }
    if (
      domain === 'STOCKTAKES' &&
      ['approve', 'request-recheck'].includes(action)
    ) {
      const stocktake = await this.prisma.stocktake.findUnique({
        where: { id: entityId },
      });
      if (!stocktake || stocktake.createdById === actor.staffId) return null;
      const expectedStatus = action === 'approve' ? 'DA_DUYET' : 'KIEM_TRA_LAI';
      if (stocktake.status !== expectedStatus) return null;
      const timestamp = (
        stocktake.completedAt ?? stocktake.updatedAt
      ).toISOString();
      return {
        ...base,
        id: `stocktake:${entityId}:${expectedStatus}:${timestamp}`,
        timestamp,
        recipientStaffId: stocktake.createdById,
        expectedStatus,
        title:
          action === 'approve'
            ? 'Phiếu kiểm kê của bạn đã được duyệt'
            : 'Phiếu kiểm kê cần kiểm tra lại',
        tone: action === 'approve' ? 'success' : 'warning',
        href: '/stocktakes/' + entityId,
      };
    }
    if (
      domain === 'MEDICINES' &&
      ['approve-status', 'reject-status'].includes(action) &&
      change.medicineRequesterId !== undefined &&
      change.medicineRequesterId !== actor.id
    ) {
      return {
        ...base,
        recipientAccountId: change.medicineRequesterId,
        title:
          action === 'approve-status'
            ? 'Đề xuất thuốc của bạn đã được duyệt'
            : 'Đề xuất thuốc của bạn đã bị từ chối',
        tone: action === 'approve-status' ? 'success' : 'warning',
        href: '/medicines/' + entityId,
      };
    }
    return null;
  }

  private publicEvent(event: StoredNotification): RealtimeEventPayload {
    const { id, timestamp, domain, action, title, message, href, tone, kind } =
      event;
    return { id, timestamp, domain, action, title, message, href, tone, kind };
  }

  async getRecentEvents(
    user: AuthenticatedUser,
  ): Promise<RealtimeEventPayload[]> {
    const pending: RealtimeEventPayload[] = [];
    if (user.roles.includes('QUAN_LY')) {
      const [receipts, stocktakes, medicines] = await Promise.all([
        this.prisma.goodsReceipt.findMany({
          where: { status: 'NHAP', staffId: { not: user.staffId } },
          include: { staff: true },
        }),
        this.prisma.stocktake.findMany({
          where: { status: 'CHO_DUYET', createdById: { not: user.staffId } },
          include: { creator: true },
        }),
        this.prisma.medicine.findMany({ select: { id: true } }),
      ]);
      for (const receipt of receipts) {
        pending.push({
          id: 'pending:receipt:' + receipt.id,
          timestamp: receipt.createdAt.toISOString(),
          kind: 'pending',
          domain: 'GOODS_RECEIPTS',
          action: 'review',
          tone: 'warning',
          title: 'Có phiếu nhập cần duyệt',
          message: receipt.staff.fullName + ' vừa gửi yêu cầu.',
          href: '/goods-receipts/' + receipt.id,
        });
      }
      for (const stocktake of stocktakes) {
        const stage = `${stocktake.id}:${stocktake.updatedAt.toISOString()}`;
        if (this.stocktakeSubmitters.get(stage) === user.id) continue;
        pending.push({
          id: 'pending:stocktake:' + stage,
          timestamp: stocktake.updatedAt.toISOString(),
          kind: 'pending',
          domain: 'STOCKTAKES',
          action: 'review',
          tone: 'warning',
          title: 'Có phiếu kiểm kê cần duyệt',
          message: stocktake.creator.fullName + ' vừa gửi yêu cầu.',
          href: '/stocktakes/' + stocktake.id,
        });
      }
      for (const medicine of medicines) {
        const request = this.medicines.getPendingApproval(medicine.id);
        if (!request || request.requestedById === user.id) continue;
        pending.push({
          id: 'pending:medicine:' + medicine.id + ':' + request.requestedAt,
          timestamp: request.requestedAt,
          kind: 'pending',
          domain: 'MEDICINES',
          action: 'review',
          tone: 'warning',
          title: 'Có đề xuất thuốc cần duyệt',
          message: request.requestedByName + ' vừa gửi yêu cầu.',
          href: '/medicines/' + medicine.id,
        });
      }
    }
    this.prune();
    const results: RealtimeEventPayload[] = [];
    for (const event of this.recentEvents) {
      if (
        event.actorId === user.id ||
        !WAREHOUSE_ROLES.some((role) => user.roles.includes(role))
      )
        continue;
      if (
        event.recipientAccountId !== user.id &&
        event.recipientStaffId !== user.staffId
      )
        continue;
      if (event.domain === 'GOODS_RECEIPTS') {
        const receipt = await this.prisma.goodsReceipt.findUnique({
          where: { id: event.entityId },
        });
        if (
          !receipt ||
          receipt.staffId !== user.staffId ||
          receipt.status !== event.expectedStatus
        )
          continue;
      } else if (event.domain === 'STOCKTAKES') {
        const stocktake = await this.prisma.stocktake.findUnique({
          where: { id: event.entityId },
        });
        if (
          !stocktake ||
          stocktake.createdById !== user.staffId ||
          stocktake.status !== event.expectedStatus
        )
          continue;
      } else if (event.domain === 'MEDICINES') {
        const medicine = await this.prisma.medicine.findUnique({
          where: { id: event.entityId },
        });
        if (!medicine || this.medicines.getPendingApproval(event.entityId))
          continue;
      } else continue;
      results.push(this.publicEvent(event));
      if (results.length === 30) break;
    }
    pending.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    return [...pending, ...results];
  }

  getStream(token: string): Observable<MessageEvent> {
    // Check current DB permissions and JWT expiry on each event and heartbeat.
    return merge(
      of(null),
      interval(20_000).pipe(map(() => null)),
      this.changes,
    ).pipe(
      concatMap(async (change): Promise<MessageEvent> => {
        try {
          const user = await this.authenticate(token);
          const items = await this.getRecentEvents(user);
          const latest = await this.authenticate(token);
          if (
            latest.roles.slice().sort().join() !==
              user.roles.slice().sort().join() ||
            latest.staffId !== user.staffId
          ) {
            return { type: 'session-expired', data: {} };
          }
          let domain =
            change &&
            (canSyncDomain(change.domain, user.roles) ||
              (change.domain === 'PROFILE' && change.actor.id === user.id))
              ? change.domain
              : null;
          if (
            !domain &&
            change &&
            ['GOODS_RECEIPTS', 'STOCKTAKES', 'SALES'].includes(change.domain) &&
            canSyncDomain('INVENTORY', user.roles)
          )
            domain = 'INVENTORY';
          const routes: Partial<Record<RealtimeDomain, string>> = {
            GOODS_RECEIPTS: '/goods-receipts/',
            STOCKTAKES: '/stocktakes/',
            MEDICINES: '/medicines/',
          };
          const route = change ? routes[change.domain] : undefined;
          const changedHref =
            change?.entityId && route ? route + change.entityId : null;
          return {
            type: 'notifications',
            data: {
              items,
              syncDomain: domain,
              accountId: user.id,
              roles: user.roles,
              changedHref:
                change &&
                change.actor.id !== user.id &&
                items.some((item) => item.href === changedHref)
                  ? changedHref
                  : null,
            },
          };
        } catch {
          return { type: 'session-expired', data: {} };
        }
      }),
      takeWhile((message) => message.type !== 'session-expired', true),
    );
  }
}
