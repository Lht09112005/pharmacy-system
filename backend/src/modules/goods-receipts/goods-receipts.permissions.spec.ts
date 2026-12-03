import 'reflect-metadata';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { GoodsReceiptsController } from './goods-receipts.controller.js';
import { GoodsReceiptsService } from './goods-receipts.service.js';

describe('Receipt editing ownership', () => {
  const receipt = {
    id: 9, staffId: 3, supplierId: 1, status: 'NHAP',
    createdAt: new Date(), updatedAt: new Date(), completedAt: null,
    totalAmount: new Prisma.Decimal(0), items: [],
    supplier: { id: 1, name: 'Supplier', phone: null },
    staff: { id: 3, fullName: 'Creator' },
  };
  const tx = {
    goodsReceipt: { findUnique: vi.fn(), update: vi.fn() },
    goodsReceiptItem: { deleteMany: vi.fn() },
    supplier: { findUnique: vi.fn() },
  };
  const prisma = { runInSerializableTx: vi.fn() };
  const service = new GoodsReceiptsService(prisma as unknown as PrismaService);
  const controller = new GoodsReceiptsController(service);
  const guard = new RolesGuard(new Reflector());
  const user = (roles: string[], staffId = 3) => ({
    id: 99, username: 'test', fullName: 'Test', staffId, roles,
  });
  function authorize(method: 'update' | 'confirm' | 'cancel', roles?: string[]) {
    return guard.canActivate(new ExecutionContextHost(
      [{ user: roles ? user(roles) : undefined }],
      GoodsReceiptsController, GoodsReceiptsController.prototype[method],
    ));
  }
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.runInSerializableTx.mockImplementation((work) => work(tx));
    tx.goodsReceipt.findUnique.mockResolvedValue({ ...receipt });
    tx.goodsReceipt.update.mockResolvedValue({ ...receipt });
    tx.supplier.findUnique.mockResolvedValue({ id: 1, isActive: true });
  });
  it.each([['QUAN_LY'], ['QUAN_LY_KHO'], ['QUAN_LY', 'QUAN_LY_KHO']])(
    'allows the creator with roles %j, using staffId rather than account id', async (...roles) => {
      expect(authorize('update', roles)).toBe(true);
      const result = await controller.update(9, user(roles), { supplierId: 1 });
      expect(result.data.staffId).toBe(3);
      expect(tx.goodsReceipt.update).toHaveBeenCalledOnce();
    },
  );
  it.each([['QUAN_LY'], ['QUAN_LY_KHO'], ['QUAN_LY', 'QUAN_LY_KHO']])(
    'rejects another staff member with roles %j before any write', async (...roles) => {
      expect(authorize('update', roles)).toBe(true);
      await expect(controller.update(9, user(roles, 4), {
        supplierId: 2, items: [],
      })).rejects.toThrow(ForbiddenException);
      expect(tx.goodsReceipt.update).not.toHaveBeenCalled();
      expect(tx.goodsReceiptItem.deleteMany).not.toHaveBeenCalled();
      expect(tx.supplier.findUnique).not.toHaveBeenCalled();
    },
  );
  it.each(['HOAN_TAT', 'DA_HUY'])('keeps %s locked even for the creator', async (status) => {
    tx.goodsReceipt.findUnique.mockResolvedValue({ ...receipt, status });
    await expect(controller.update(9, user(['QUAN_LY']), {})).rejects.toThrow(ConflictException);
    expect(tx.goodsReceipt.update).not.toHaveBeenCalled();
    expect(tx.goodsReceiptItem.deleteMany).not.toHaveBeenCalled();
  });
  it('preserves supplier validation for the creator', async () => {
    tx.supplier.findUnique.mockResolvedValue({ id: 1, isActive: false });
    await expect(controller.update(9, user(['QUAN_LY_KHO']), {})).rejects.toThrow(BadRequestException);
    expect(tx.goodsReceipt.update).not.toHaveBeenCalled();
  });
  it('preserves authentication, role gates, confirmation and cancellation permissions', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, GoodsReceiptsController)).toEqual([JwtAuthGuard, RolesGuard]);
    expect(() => authorize('update')).toThrow(ForbiddenException);
    expect(() => authorize('update', ['BAN_THUOC'])).toThrow(ForbiddenException);
    expect(authorize('confirm', ['QUAN_LY'])).toBe(true);
    expect(() => authorize('confirm', ['QUAN_LY_KHO'])).toThrow(ForbiddenException);
    expect(authorize('cancel', ['QUAN_LY'])).toBe(true);
    expect(authorize('cancel', ['QUAN_LY_KHO'])).toBe(true);
  });
});
