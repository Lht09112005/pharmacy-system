import 'reflect-metadata';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ConflictException,
  type INestApplication,
  type MessageEvent,
} from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import type { AddressInfo } from 'node:net';
import { firstValueFrom, of, throwError } from 'rxjs';
import { RealtimeService } from './realtime.service.js';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeMutationInterceptor } from './realtime.interceptor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  MedicinesService,
  type PendingMedicineStatusApproval,
} from '../medicines/medicines.service.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  JwtStrategy,
  invalidateJwtUserCache,
} from '../auth/strategies/jwt.strategy.js';

const disk = vi.hoisted(() => ({ contents: '' }));
vi.mock('node:fs', () => ({
  existsSync: () => Boolean(disk.contents),
  readFileSync: () => disk.contents,
  writeFileSync: (_path: string, contents: string) => {
    disk.contents = contents;
  },
}));

const manager: AuthenticatedUser = {
  id: 11,
  staffId: 101,
  username: 'manager',
  fullName: 'Manager',
  roles: ['QUAN_LY'],
};
const warehouse: AuthenticatedUser = {
  id: 22,
  staffId: 202,
  username: 'warehouse',
  fullName: 'Warehouse',
  roles: ['QUAN_LY_KHO'],
};
const otherWarehouse: AuthenticatedUser = {
  ...warehouse,
  id: 33,
  staffId: 303,
};
const seller: AuthenticatedUser = {
  ...warehouse,
  id: 44,
  staffId: 404,
  roles: ['BAN_THUOC'],
};
const secret = 'notification-tests-only-not-a-production-secret';

function harness() {
  const accounts = new Map(
    [manager, warehouse, otherWarehouse, seller].map((user) => [
      user.id,
      {
        id: user.id,
        staffId: user.staffId,
        username: user.username,
        isActive: true,
        staff: { id: user.staffId, fullName: user.fullName, isActive: true },
        accountRoles: user.roles.map((name) => ({ role: { name } })),
      },
    ]),
  );
  const receipt = {
    id: 1,
    staffId: warehouse.staffId,
    status: 'NHAP',
    createdAt: new Date(),
    updatedAt: new Date(),
    completedAt: null as Date | null,
    staff: { fullName: warehouse.fullName },
  };
  const stocktake = {
    id: 2,
    createdById: warehouse.staffId,
    status: 'NHAP',
    updatedAt: new Date(),
    completedAt: null as Date | null,
    creator: { fullName: warehouse.fullName },
  };
  const receipts = [receipt];
  const pendingMedicines = new Map<number, PendingMedicineStatusApproval>();
  const prisma = {
    account: {
      findUnique: vi.fn(
        async ({ where }: { where: { id: number } }) =>
          accounts.get(where.id) ?? null,
      ),
    },
    goodsReceipt: {
      findUnique: vi.fn(
        async ({ where }: { where: { id: number } }) =>
          receipts.find((r) => r.id === where.id) ?? null,
      ),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { status: string; staffId: { not: number } };
        }) =>
          receipts.filter(
            (r) => r.status === where.status && r.staffId !== where.staffId.not,
          ),
      ),
    },
    stocktake: {
      findUnique: vi.fn(async () => stocktake),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { status: string; createdById: { not: number } };
        }) =>
          stocktake.status === where.status &&
          stocktake.createdById !== where.createdById.not
            ? [stocktake]
            : [],
      ),
    },
    medicine: {
      findMany: vi.fn(async () => [{ id: 3 }]),
      findUnique: vi.fn(async () => ({ id: 3 })),
    },
  };
  const medicines = {
    getPendingApproval: (id: number) => pendingMedicines.get(id) ?? null,
  };
  const jwt = new JwtService({ secret });
  const makeService = () =>
    new RealtimeService(
      prisma as unknown as PrismaService,
      jwt,
      medicines as unknown as MedicinesService,
    );
  return {
    accounts,
    receipt,
    receipts,
    stocktake,
    pendingMedicines,
    prisma,
    medicines,
    jwt,
    makeService,
    service: makeService(),
    token: (user: AuthenticatedUser, expiresIn = 3600) =>
      jwt.sign({ sub: user.id }, { expiresIn }),
  };
}

beforeEach(() => {
  disk.contents = '';
  invalidateJwtUserCache();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Notification recipients and lifecycle', () => {
  it('only managers receive pending receipts, excluding their own, even after 30 days', async () => {
    const h = harness();
    h.receipt.createdAt = new Date('2020-01-01');
    h.receipts.push({ ...h.receipt, id: 4, staffId: manager.staffId });
    expect(
      (await h.service.getRecentEvents(manager)).map((e) => e.href),
    ).toEqual(['/goods-receipts/1']);
    for (const user of [warehouse, otherWarehouse, seller])
      expect(await h.service.getRecentEvents(user)).toEqual([]);
    expect(
      await h.service.getRecentEvents({
        ...manager,
        roles: ['QUAN_LY', 'QUAN_LY_KHO'],
      }),
    ).toHaveLength(1);
  });

  it.each(['confirm', 'cancel'])(
    'sends %s only to the creator and removes the pending task',
    async (action) => {
      const h = harness();
      const pending = (await h.service.getRecentEvents(manager))[0];
      h.receipt.status = action === 'confirm' ? 'HOAN_TAT' : 'DA_HUY';
      await h.service.publish({
        domain: 'GOODS_RECEIPTS',
        action,
        entityId: 1,
        actor: manager,
      });
      const results = await h.service.getRecentEvents(warehouse);
      expect(results).toHaveLength(1);
      expect(results[0].id).not.toBe(pending.id);
      expect(results[0].href).toBe('/goods-receipts/1');
      expect(results[0].title).not.toMatch(/PN|500|supplier/i);
      expect(results[0]).not.toHaveProperty('recipientStaffId');
      for (const user of [manager, otherWarehouse, seller])
        expect(await h.service.getRecentEvents(user)).toEqual([]);
    },
  );

  it('does not notify the actor, and repeating confirmation does not create a new unread event', async () => {
    const h = harness();
    h.receipt.status = 'HOAN_TAT';
    await h.service.publish({
      domain: 'GOODS_RECEIPTS',
      action: 'confirm',
      entityId: 1,
      actor: manager,
    });
    const first = await h.service.getRecentEvents(warehouse);
    await h.service.publish({
      domain: 'GOODS_RECEIPTS',
      action: 'confirm',
      entityId: 1,
      actor: manager,
    });
    expect(await h.service.getRecentEvents(warehouse)).toEqual(first);
    h.receipt.staffId = manager.staffId;
    await h.service.publish({
      domain: 'GOODS_RECEIPTS',
      action: 'confirm',
      entityId: 1,
      actor: manager,
    });
    expect(await h.service.getRecentEvents(manager)).toEqual([]);
  });

  it('keeps all pending tasks while capping recent results at 30 and excluding old results', async () => {
    const h = harness();
    for (let id = 5; id < 40; id++) {
      h.receipts.push({ ...h.receipt, id, status: 'HOAN_TAT' });
      await h.service.publish({
        domain: 'GOODS_RECEIPTS',
        action: 'confirm',
        entityId: id,
        actor: manager,
      });
    }
    expect(await h.service.getRecentEvents(warehouse)).toHaveLength(30);
    for (let id = 50; id < 90; id++) h.receipts.push({ ...h.receipt, id });
    expect(await h.service.getRecentEvents(manager)).toHaveLength(41);
    h.receipt.status = 'HOAN_TAT';
    h.receipt.updatedAt = new Date('2020-01-01');
    await h.service.publish({
      domain: 'GOODS_RECEIPTS',
      action: 'confirm',
      entityId: 1,
      actor: manager,
    });
    expect(
      (await h.service.getRecentEvents(warehouse)).some(
        (e) => e.href === '/goods-receipts/1',
      ),
    ).toBe(false);
  });

  it('routes stocktake review and recheck; resubmission is a distinct unread stage', async () => {
    const h = harness();
    h.receipt.status = 'HOAN_TAT';
    expect(await h.service.getRecentEvents(manager)).toEqual([]);
    h.stocktake.status = 'CHO_DUYET';
    await h.service.publish({
      domain: 'STOCKTAKES',
      action: 'submit',
      entityId: 2,
      actor: warehouse,
    });
    const first = (await h.service.getRecentEvents(manager))[0];
    expect(await h.service.getRecentEvents(warehouse)).toEqual([]);
    h.stocktake.status = 'KIEM_TRA_LAI';
    await h.service.publish({
      domain: 'STOCKTAKES',
      action: 'request-recheck',
      entityId: 2,
      actor: manager,
    });
    expect((await h.service.getRecentEvents(warehouse))[0].title).toBe(
      'Phiếu kiểm kê cần kiểm tra lại',
    );
    expect(await h.service.getRecentEvents(manager)).toEqual([]);
    h.stocktake.status = 'CHO_DUYET';
    h.stocktake.updatedAt = new Date(Date.now() + 1000);
    await h.service.publish({
      domain: 'STOCKTAKES',
      action: 'submit',
      entityId: 2,
      actor: warehouse,
    });
    expect((await h.service.getRecentEvents(manager))[0].id).not.toBe(first.id);
    expect(await h.service.getRecentEvents(warehouse)).toEqual([]);
    h.stocktake.status = 'DA_DUYET';
    await h.service.publish({
      domain: 'STOCKTAKES',
      action: 'approve',
      entityId: 2,
      actor: manager,
    });
    expect((await h.service.getRecentEvents(warehouse))[0].title).toBe(
      'Phiếu kiểm kê của bạn đã được duyệt',
    );
  });

  it('does not send a review task to a manager who submitted another staff member’s stocktake', async () => {
    const h = harness();
    h.receipt.status = 'HOAN_TAT';
    h.stocktake.status = 'CHO_DUYET';
    await h.service.publish({
      domain: 'STOCKTAKES',
      action: 'submit',
      entityId: 2,
      actor: manager,
    });
    expect(await h.service.getRecentEvents(manager)).toEqual([]);
    expect(await h.makeService().getRecentEvents(manager)).toEqual([]);
  });

  it('captures medicine requester before approval deletes the request', async () => {
    const h = harness();
    h.pendingMedicines.set(3, {
      medicineId: 3,
      targetIsActive: true,
      requestedById: warehouse.id,
      requestedByName: warehouse.fullName,
      requestedAt: new Date().toISOString(),
    });
    const interceptor = new RealtimeMutationInterceptor(h.service);
    const context = new ExecutionContextHost([
      {
        method: 'POST',
        originalUrl: '/api/v1/medicines/3/approve-status',
        user: manager,
      },
    ]);
    await firstValueFrom(
      interceptor.intercept(context, {
        handle: () => {
          h.pendingMedicines.delete(3);
          return of({ data: { id: 3 } });
        },
      }),
    );
    expect((await h.service.getRecentEvents(warehouse))[0].title).toBe(
      'Đề xuất thuốc của bạn đã được duyệt',
    );
    expect(await h.service.getRecentEvents(otherWarehouse)).toEqual([]);
    expect(
      (await h.service.getRecentEvents(manager)).some(
        (e) => e.domain === 'MEDICINES',
      ),
    ).toBe(false);
  });

  it('does not create bell items for routine mutations, and preserves pending tasks across edits/restart', async () => {
    const h = harness();
    const before = await h.service.getRecentEvents(manager);
    for (const domain of [
      'SUPPLIERS',
      'CUSTOMERS',
      'SALES',
      'PROFILE',
      'MEDICINES',
    ] as const) {
      await h.service.publish({
        domain,
        action: 'post',
        entityId: 8,
        actor: warehouse,
      });
    }
    h.receipt.updatedAt = new Date(Date.now() + 1000);
    await h.service.publish({
      domain: 'GOODS_RECEIPTS',
      action: 'patch',
      entityId: 1,
      actor: warehouse,
    });
    expect(await h.service.getRecentEvents(manager)).toEqual(before);
    expect(await h.makeService().getRecentEvents(manager)).toEqual(before);
  });

  it('does not replay legacy broadcasts lacking recipient identity', async () => {
    disk.contents = JSON.stringify([
      { id: 'legacy', domain: 'SUPPLIERS', title: 'Private supplier' },
    ]);
    const h = harness();
    expect(await h.service.getRecentEvents(warehouse)).toEqual([]);
  });
});

describe('Authenticated realtime delivery', () => {
  it('delivers quick inventory disposal requests as stocktake review tasks', async () => {
    const h = harness();
    const messages: MessageEvent[] = [];
    const subscription = h.service
      .getStream(h.token(manager))
      .subscribe((message) => messages.push(message));
    try {
      await vi.waitFor(() => expect(messages).toHaveLength(1));
      h.stocktake.status = 'CHO_DUYET';
      const interceptor = new RealtimeMutationInterceptor(h.service);
      const context = new ExecutionContextHost([
        {
          method: 'POST',
          originalUrl: '/api/v1/inventory/lots/7/zero-out',
          user: warehouse,
        },
      ]);
      await firstValueFrom(
        interceptor.intercept(context, {
          handle: () =>
            of({ data: { stocktakeId: 2, mode: 'PENDING_APPROVAL' } }),
        }),
      );
      await vi.waitFor(() => expect(messages).toHaveLength(2));
      expect(messages[1].data).toMatchObject({
        changedHref: '/stocktakes/2',
        syncDomain: 'STOCKTAKES',
      });
      expect(
        (await h.service.getRecentEvents(manager)).some(
          (item) => item.href === '/stocktakes/2',
        ),
      ).toBe(true);
      expect(await h.service.getRecentEvents(warehouse)).toEqual([]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('retains inventory synchronization for warehouse staff after a sale without exposing the invoice', async () => {
    const h = harness();
    const messages: MessageEvent[] = [];
    const subscription = h.service
      .getStream(h.token(warehouse))
      .subscribe((message) => messages.push(message));
    try {
      await vi.waitFor(() => expect(messages).toHaveLength(1));
      await h.service.publish({
        domain: 'SALES',
        action: 'confirm',
        entityId: 99,
        actor: seller,
      });
      await vi.waitFor(() => expect(messages).toHaveLength(2));
      expect(messages[1].data).toEqual({
        items: [],
        syncDomain: 'INVENTORY',
        changedHref: null,
        accountId: warehouse.id,
        roles: warehouse.roles,
      });
    } finally {
      subscription.unsubscribe();
    }
  });

  it('rejects a snapshot if permissions change while it is being queried', async () => {
    const h = harness();
    h.prisma.goodsReceipt.findMany.mockImplementationOnce(async () => {
      h.accounts.get(manager.id)!.accountRoles = [
        { role: { name: 'BAN_THUOC' } },
      ];
      return [h.receipt];
    });
    await expect(h.service.getSnapshot(h.token(manager))).rejects.toThrow(
      'Quyền truy cập thông báo đã thay đổi.',
    );
  });

  it('notifies the stocktake creator after committed stale-stock recheck while preserving the original error', async () => {
    const h = harness();
    h.stocktake.status = 'KIEM_TRA_LAI';
    const error = new ConflictException({ code: 'STOCKTAKE_STALE' });
    const interceptor = new RealtimeMutationInterceptor(h.service);
    const context = new ExecutionContextHost([
      {
        method: 'POST',
        originalUrl: '/api/v1/stocktakes/2/approve',
        user: manager,
      },
    ]);
    await expect(
      firstValueFrom(
        interceptor.intercept(context, {
          handle: () => throwError(() => error),
        }),
      ),
    ).rejects.toBe(error);
    expect((await h.service.getRecentEvents(warehouse))[0].title).toBe(
      'Phiếu kiểm kê cần kiểm tra lại',
    );
  });

  it('filters every SSE snapshot, sends minimal sync hints, and excludes private entity IDs', async () => {
    const h = harness();
    const messages: MessageEvent[] = [];
    const subscription = h.service
      .getStream(h.token(seller))
      .subscribe((m) => messages.push(m));
    try {
      await vi.waitFor(() => expect(messages).toHaveLength(1));
      await h.service.publish({
        domain: 'GOODS_RECEIPTS',
        action: 'post',
        entityId: 1,
        actor: warehouse,
      });
      await vi.waitFor(() => expect(messages).toHaveLength(2));
      expect(messages[1].data).toEqual({
        items: [],
        syncDomain: 'INVENTORY',
        changedHref: null,
        accountId: seller.id,
        roles: seller.roles,
      });
      await h.service.publish({
        domain: 'SUPPLIERS',
        action: 'post',
        entityId: 9,
        actor: warehouse,
      });
      await vi.waitFor(() => expect(messages).toHaveLength(3));
      expect(messages[2].data).toEqual({
        items: [],
        syncDomain: null,
        changedHref: null,
        accountId: seller.id,
        roles: seller.roles,
      });
    } finally {
      subscription.unsubscribe();
    }
  });

  it.each(['locked', 'staff-inactive', 'expired', 'roles-removed'])(
    'closes an open stream when %s',
    async (mode) => {
      const h = harness();
      vi.useFakeTimers();
      const messages: MessageEvent[] = [];
      let completed = false;
      const subscription = h.service
        .getStream(h.token(manager, mode === 'expired' ? 1 : 3600))
        .subscribe({
          next: (m) => messages.push(m),
          complete: () => {
            completed = true;
          },
        });
      try {
        await vi.advanceTimersByTimeAsync(0);
        const account = h.accounts.get(manager.id)!;
        if (mode === 'locked') account.isActive = false;
        if (mode === 'staff-inactive') account.staff.isActive = false;
        if (mode === 'roles-removed') account.accountRoles = [];
        await vi.advanceTimersByTimeAsync(20_000);
        expect(messages.at(-1)).toEqual({ type: 'session-expired', data: {} });
        expect(completed).toBe(true);
      } finally {
        subscription.unsubscribe();
      }
    },
  );

  it('uses new permissions on an already open stream', async () => {
    const h = harness();
    const messages: MessageEvent[] = [];
    const subscription = h.service
      .getStream(h.token(manager))
      .subscribe((m) => messages.push(m));
    try {
      await vi.waitFor(() => expect(messages).toHaveLength(1));
      h.accounts.get(manager.id)!.accountRoles = [
        { role: { name: 'BAN_THUOC' } },
      ];
      await h.service.publish({
        domain: 'GOODS_RECEIPTS',
        action: 'post',
        entityId: 1,
        actor: warehouse,
      });
      await vi.waitFor(() => expect(messages).toHaveLength(2));
      expect(messages[1].data).toEqual({
        items: [],
        syncDomain: 'INVENTORY',
        changedHref: null,
        accountId: manager.id,
        roles: ['BAN_THUOC'],
      });
    } finally {
      subscription.unsubscribe();
    }
  });

  it('secures recent and SSE endpoints with real JWT validation and current account roles', async () => {
    const h = harness();
    new JwtStrategy(
      new ConfigService({ JWT_SECRET: secret }),
      h.prisma as unknown as PrismaService,
    );
    // Vitest's TS transformer does not emit constructor metadata.
    Reflect.defineMetadata(
      'design:paramtypes',
      [RealtimeService],
      RealtimeController,
    );
    const module = await Test.createTestingModule({
      controllers: [RealtimeController],
      providers: [
        { provide: RealtimeService, useValue: h.service },
        JwtAuthGuard,
      ],
    }).compile();
    const app: INestApplication = module.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');
    try {
      await request(app.getHttpServer())
        .get('/api/v1/realtime/recent')
        .expect(401);
      await request(app.getHttpServer())
        .get('/api/v1/realtime/stream')
        .expect(401);
      const managerResponse = await request(app.getHttpServer())
        .get('/api/v1/realtime/recent')
        .set('Authorization', 'Bearer ' + h.token(manager))
        .expect(200);
      expect(managerResponse.body.data).toHaveLength(1);
      for (const user of [warehouse, otherWarehouse, seller]) {
        const response = await request(app.getHttpServer())
          .get('/api/v1/realtime/recent')
          .set('Authorization', 'Bearer ' + h.token(user))
          .expect(200);
        expect(response.body.data).toEqual([]);
      }
      const port = (app.getHttpServer().address() as AddressInfo).port;
      const abort = new AbortController();
      try {
        const response = await fetch(
          `http://127.0.0.1:${port}/api/v1/realtime/stream`,
          {
            headers: { Cookie: `access_token=${h.token(manager)}` },
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5000)]),
          },
        );
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain(
          'text/event-stream',
        );
        const reader = response.body!.getReader();
        let frame = '';
        while (!frame.includes('event: notifications')) {
          const chunk = await reader.read();
          if (chunk.done)
            throw new Error('SSE ended before the notification snapshot');
          frame += new TextDecoder().decode(chunk.value);
        }
        expect(frame).toContain('pending:receipt:1');
        await reader.cancel();
      } finally {
        abort.abort();
      }
      h.accounts.get(manager.id)!.isActive = false;
      await request(app.getHttpServer())
        .get('/api/v1/realtime/recent')
        .set('Authorization', 'Bearer ' + h.token(manager))
        .expect(401);
    } finally {
      // Close fetch's pooled idle sockets before disposing the HTTP test server.
      app.getHttpServer().closeAllConnections();
      await app.close();
    }
  }, 15000);
});
