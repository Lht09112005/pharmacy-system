import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface CreateSupplierPayload {
  name: string;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
}

export interface UpdateSupplierPayload {
  name?: string;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
}

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(search?: string) {
    const suppliers = await this.prisma.supplier.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { address: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: {
        _count: {
          select: { goodsReceipts: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    return {
      data: suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        phone: s.phone,
        address: s.address,
        isActive: s.isActive,
        receiptCount: s._count.goodsReceipts,
      })),
      meta: { total: suppliers.length },
    };
  }

  async create(payload: CreateSupplierPayload) {
    if (!payload.name?.trim()) {
      throw new BadRequestException('Tên nhà cung cấp là bắt buộc.');
    }

    const created = await this.prisma.supplier.create({
      data: {
        name: payload.name.trim(),
        phone: payload.phone?.trim() || null,
        address: payload.address?.trim() || null,
        isActive: payload.isActive ?? true,
      },
    });

    return { data: { ...created, receiptCount: 0 } };
  }

  async update(id: number, payload: UpdateSupplierPayload) {
    const existing = await this.prisma.supplier.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy nhà cung cấp #${id}.`);
    }

    const updated = await this.prisma.supplier.update({
      where: { id },
      data: {
        name: payload.name !== undefined ? payload.name.trim() : undefined,
        phone:
          payload.phone !== undefined ? payload.phone?.trim() || null : undefined,
        address:
          payload.address !== undefined
            ? payload.address?.trim() || null
            : undefined,
        isActive: payload.isActive,
      },
      include: {
        _count: { select: { goodsReceipts: true } },
      },
    });

    return {
      data: {
        id: updated.id,
        name: updated.name,
        phone: updated.phone,
        address: updated.address,
        isActive: updated.isActive,
        receiptCount: updated._count.goodsReceipts,
      },
    };
  }
}
