import 'reflect-metadata';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { SuppliersController } from './suppliers.controller.js';
import { SuppliersService } from './suppliers.service.js';

describe('Supplier permissions', () => {
  const savedSupplier = {
    id: 1,
    name: 'Test supplier',
    phone: null,
    address: null,
    isActive: true,
  };
  const prisma = {
    supplier: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
  };
  const service = new SuppliersService(prisma as unknown as PrismaService);
  const controller = new SuppliersController(service);
  const guard = new RolesGuard(new Reflector());

  function authorize(method: 'create' | 'update' | 'findAll', roles?: string[]) {
    const context = new ExecutionContextHost(
      [{ user: roles ? { roles } : undefined }],
      SuppliersController,
      SuppliersController.prototype[method],
    );
    return guard.canActivate(context);
  }

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.supplier.create.mockResolvedValue(savedSupplier);
    prisma.supplier.findMany.mockResolvedValue([
      { ...savedSupplier, _count: { goodsReceipts: 0 } },
    ]);
  });

  it('keeps authentication and role guards on supplier endpoints', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, SuppliersController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
  });

  it.each([{ roles: ['QUAN_LY'] }, { roles: ['QUAN_LY', 'QUAN_LY_KHO'] }])(
    'allows manager roles %j to create a supplier through the existing service',
    async ({ roles }) => {
      expect(authorize('create', roles)).toBe(true);
      const created = await controller.create({ name: '  Test supplier  ' });
      expect(prisma.supplier.create).toHaveBeenCalledWith({
        data: { name: 'Test supplier', phone: null, address: null, isActive: true },
      });
      expect(created.data).toEqual({ ...savedSupplier, receiptCount: 0 });
      const listed = await controller.findAll();
      expect(listed.data).toContainEqual(created.data);
    },
  );

  it.each([{ roles: ['QUAN_LY_KHO'] }, { roles: ['BAN_THUOC'] }, { roles: [] }, { roles: undefined }])(
    'rejects creation without an authorized role: %j',
    ({ roles }) => {
      expect(() => authorize('create', roles)).toThrow(ForbiddenException);
      expect(prisma.supplier.create).not.toHaveBeenCalled();
    },
  );

  it('keeps updates and status changes restricted to managers', () => {
    expect(() => authorize('update', ['QUAN_LY_KHO'])).toThrow(ForbiddenException);
    expect(() => authorize('update', ['BAN_THUOC'])).toThrow(ForbiddenException);
    expect(authorize('update', ['QUAN_LY'])).toBe(true);
  });

  it('keeps supplier lookup available to warehouse staff', async () => {
    expect(authorize('findAll', ['QUAN_LY_KHO'])).toBe(true);
    const listed = await controller.findAll();
    expect(listed.data).toContainEqual({ ...savedSupplier, receiptCount: 0 });
    expect(prisma.supplier.create).not.toHaveBeenCalled();
  });

  it('preserves required-name validation for managers', async () => {
    expect(authorize('create', ['QUAN_LY'])).toBe(true);
    await expect(controller.create({ name: '   ' })).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.supplier.create).not.toHaveBeenCalled();
  });
});
