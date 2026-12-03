import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface CreateCustomerPayload {
  fullName: string;
  phone?: string | null;
}

export interface UpdateCustomerPayload {
  fullName?: string;
  phone?: string | null;
}

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(search?: string) {
    const customers = await this.prisma.customer.findMany({
      where: search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: {
        invoices: {
          select: {
            id: true,
            totalAmount: true,
            status: true,
            createdAt: true,
            completedAt: true,
          },
          orderBy: { id: 'desc' },
        },
      },
      orderBy: { id: 'asc' },
    });

    return {
      data: customers.map((c) => {
        const completedInvoices = c.invoices.filter(
          (i) => i.status === 'HOAN_TAT',
        );
        return {
          id: c.id,
          fullName: c.fullName,
          phone: c.phone,
          invoiceCount: completedInvoices.length,
          totalSpent: completedInvoices
            .reduce((sum, i) => sum + Number(i.totalAmount.toFixed(0)), 0)
            .toString(),
        };
      }),
      meta: { total: customers.length },
    };
  }

  async create(payload: CreateCustomerPayload) {
    if (!payload.fullName?.trim()) {
      throw new BadRequestException('Họ tên khách hàng là bắt buộc.');
    }
    const created = await this.prisma.customer.create({
      data: {
        fullName: payload.fullName.trim(),
        phone: payload.phone?.trim() || null,
      },
    });
    return {
      data: {
        ...created,
        invoiceCount: 0,
        totalSpent: '0',
      },
    };
  }

  async update(id: number, payload: UpdateCustomerPayload) {
    const existing = await this.prisma.customer.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy khách hàng #${id}.`);
    }
    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        fullName:
          payload.fullName !== undefined ? payload.fullName.trim() : undefined,
        phone:
          payload.phone !== undefined ? payload.phone?.trim() || null : undefined,
      },
      include: { invoices: true },
    });

    const completedInvoices = updated.invoices.filter(
      (i) => i.status === 'HOAN_TAT',
    );

    return {
      data: {
        id: updated.id,
        fullName: updated.fullName,
        phone: updated.phone,
        invoiceCount: completedInvoices.length,
        totalSpent: completedInvoices
          .reduce((sum, i) => sum + Number(i.totalAmount.toFixed(0)), 0)
          .toString(),
      },
    };
  }
}
