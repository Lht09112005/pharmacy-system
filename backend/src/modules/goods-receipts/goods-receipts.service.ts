import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MedicinesService } from '../medicines/medicines.service.js';

export interface GoodsReceiptItemPayload {
  medicineId?: number | null;
  expectedBatchNumber?: string;
  batchNumber?: string;
  expectedExpiryDate?: string;
  expiryDate?: string;
  quantity: number;
  unitPrice?: string | number;
  unitCost?: string | number;
}

export interface CreateGoodsReceiptPayload {
  supplierId: number;
  items: GoodsReceiptItemPayload[];
}

export interface UpdateGoodsReceiptPayload {
  supplierId?: number;
  items?: GoodsReceiptItemPayload[];
}

@Injectable()
export class GoodsReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly medicinesService?: MedicinesService,
  ) {}

  private getTodayStart(): Date {
    const now = new Date();
    const vnDateStr = now.toLocaleDateString('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    return new Date(`${vnDateStr}T00:00:00.000Z`);
  }

  private get includeRelations() {
    return {
      supplier: { select: { id: true, name: true, phone: true, isActive: true } },
      staff: { select: { id: true, fullName: true } },
      items: {
        include: {
          medicine: {
            select: {
              id: true,
              name: true,
              unit: true,
              dosage: true,
              isActive: true,
            },
          },
          batch: true,
        },
        orderBy: { id: 'asc' as const },
      },
    };
  }

  private formatReceipt(receipt: {
    id: number;
    supplierId: number;
    staffId: number;
    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
    totalAmount: Prisma.Decimal;
    status: string;
    supplier: { id: number; name: string; phone: string | null };
    staff: { id: number; fullName: string };
    items: Array<{
      id: number;
      receiptId: number;
      medicineId: number;
      expectedBatchNumber: string;
      expectedExpiryDate: Date;
      batchId: number | null;
      quantity: number;
      unitPrice: Prisma.Decimal;
      medicine: { id: number; name: string; unit: string; dosage: string | null };
      batch: {
        id: number;
        batchNumber: string;
        expiryDate: Date;
        stockQuantity: number;
        version: bigint;
      } | null;
    }>;
  }) {
    return {
      id: receipt.id,
      supplierId: receipt.supplierId,
      staffId: receipt.staffId,
      createdAt: receipt.createdAt.toISOString(),
      updatedAt: receipt.updatedAt.toISOString(),
      completedAt: receipt.completedAt ? receipt.completedAt.toISOString() : null,
      totalAmount: receipt.totalAmount.toFixed(0),
      status: receipt.status as 'NHAP' | 'HOAN_TAT' | 'DA_HUY',
      supplier: {
        id: receipt.supplier.id,
        name: receipt.supplier.name,
        phone: receipt.supplier.phone,
      },
      staff: receipt.staff,
      items: receipt.items.map((item) => ({
        id: item.id,
        receiptId: item.receiptId,
        medicineId: item.medicineId,
        expectedBatchNumber: item.expectedBatchNumber,
        expectedExpiryDate: item.expectedExpiryDate.toISOString().slice(0, 10),
        batchId: item.batchId,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toFixed(0),
        lineTotal: item.unitPrice.mul(item.quantity).toFixed(0),
        medicine: {
          id: item.medicine.id,
          name: item.medicine.name,
          unit: item.medicine.unit,
          dosage: item.medicine.dosage,
        },
        batch: item.batch
          ? {
              id: item.batch.id,
              batchNumber: item.batch.batchNumber,
              expiryDate: item.batch.expiryDate.toISOString().slice(0, 10),
              stockQuantity: item.batch.stockQuantity,
              version: Number(item.batch.version),
            }
          : null,
      })),
    };
  }

  private async validateActiveSupplier(
    tx: Prisma.TransactionClient | PrismaService,
    supplierId: number,
  ) {
    const supplier = await tx.supplier.findUnique({
      where: { id: Number(supplierId) },
    });
    if (!supplier) {
      throw new NotFoundException(`Không tìm thấy nhà cung cấp #${supplierId}.`);
    }
    if (!supplier.isActive) {
      throw new BadRequestException(
        `Nhà cung cấp "${supplier.name}" hiện đã ngừng hợp tác, không thể lập hoặc xác nhận phiếu nhập.`,
      );
    }
    return supplier;
  }

  private async resolveAndNormalizeItems(
    tx: Prisma.TransactionClient | PrismaService,
    items: GoodsReceiptItemPayload[],
  ) {
    if (!items || items.length === 0) {
      throw new BadRequestException(
        'Phiếu nhập kho phải có ít nhất 1 dòng chi tiết thuốc nhập.',
      );
    }

    const today = this.getTodayStart();
    const mergedByLotKey = new Map<
      string,
      {
        medicineId: number;
        medicineName: string;
        expectedBatchNumber: string;
        expectedExpiryDate: Date;
        expiryStr: string;
        quantity: number;
        unitPrice: Prisma.Decimal;
      }
    >();

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const medicineId = item.medicineId ? Number(item.medicineId) : 0;
      const requestedBatchNo = (
        item.expectedBatchNumber ??
        item.batchNumber ??
        ''
      ).trim();
      const expStr = (item.expectedExpiryDate ?? item.expiryDate ?? '').trim();
      const qty = Number(item.quantity);
      const rawPrice = item.unitPrice ?? item.unitCost ?? 0;
      const priceNum = Number(rawPrice);

      if (!medicineId) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: phải chọn thuốc có sẵn trong danh mục trước khi lập phiếu nhập.`,
        );
      }
      if (!requestedBatchNo) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: số lô sản xuất (so_lo_du_kien) là bắt buộc.`,
        );
      }
      if (!expStr) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: thiếu hạn sử dụng dự kiến.`,
        );
      }
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: số lượng nhập phải là số nguyên > 0.`,
        );
      }
      if (Number.isNaN(priceNum) || priceNum < 0) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: đơn giá nhập phải >= 0.`,
        );
      }

      const expDate = new Date(`${expStr.slice(0, 10)}T00:00:00.000Z`);
      if (Number.isNaN(expDate.getTime())) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: hạn sử dụng dự kiến không hợp lệ (YYYY-MM-DD).`,
        );
      }
      if (expDate <= today) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: không được nhập lô thuốc đã hết hạn hoặc hết hạn trong ngày hôm nay (${expStr.slice(0, 10)}).`,
        );
      }

      const med = await tx.medicine.findUnique({
        where: { id: medicineId },
      });
      if (!med) {
        throw new NotFoundException(
          `Dòng nhập #${idx + 1}: không tìm thấy thuốc #${medicineId}.`,
        );
      }
      const pendingMedApproval =
        this.medicinesService?.getPendingApproval(medicineId);
      if (!med.isActive && !pendingMedApproval?.targetIsActive) {
        throw new BadRequestException(
          `Dòng nhập #${idx + 1}: thuốc "${med.name}" hiện đã ngừng kinh doanh.`,
        );
      }

      // Chỉ đối chiếu lô theo đúng cặp (medicineId, batchNumber), tuyệt đối không gộp bừa theo expiryDate
      const existingByBatchNo = await tx.medicineBatch.findFirst({
        where: {
          medicineId,
          batchNumber: { equals: requestedBatchNo, mode: 'insensitive' },
        },
      });

      if (
        existingByBatchNo &&
        existingByBatchNo.expiryDate.getTime() !== expDate.getTime()
      ) {
        const existingExpStr = existingByBatchNo.expiryDate
          .toISOString()
          .slice(0, 10);
        throw new ConflictException({
          code: 'BATCH_EXPIRY_MISMATCH',
          message: `Số lô "${existingByBatchNo.batchNumber}" của thuốc "${med.name}" đã tồn tại trong kho với hạn dùng ${existingExpStr} (khác hạn dùng nhập vào ${expStr.slice(0, 10)}).`,
        });
      }

      const normalizedBatchNo = existingByBatchNo
        ? existingByBatchNo.batchNumber
        : requestedBatchNo;
      const lotKey = `${medicineId}::${normalizedBatchNo.toUpperCase()}`;
      const unitPriceDec = new Prisma.Decimal(Math.round(priceNum));

      const prevInReceipt = mergedByLotKey.get(lotKey);
      if (prevInReceipt) {
        if (prevInReceipt.expectedExpiryDate.getTime() !== expDate.getTime()) {
          throw new ConflictException({
            code: 'BATCH_EXPIRY_MISMATCH',
            message: `Số lô "${normalizedBatchNo}" của thuốc "${med.name}" bị khai báo 2 hạn dùng khác nhau ngay trong cùng phiếu nhập.`,
          });
        }
        if (!prevInReceipt.unitPrice.equals(unitPriceDec)) {
          throw new BadRequestException(
            `Dòng nhập #${idx + 1}: trùng lô "${normalizedBatchNo}" của thuốc "${med.name}" nhưng khác đơn giá nhập trong cùng phiếu.`,
          );
        }
        prevInReceipt.quantity += qty;
      } else {
        mergedByLotKey.set(lotKey, {
          medicineId,
          medicineName: med.name,
          expectedBatchNumber: normalizedBatchNo,
          expectedExpiryDate: expDate,
          expiryStr: expStr.slice(0, 10),
          quantity: qty,
          unitPrice: unitPriceDec,
        });
      }
    }

    return Array.from(mergedByLotKey.values()).map((row) => ({
      medicineId: row.medicineId,
      expectedBatchNumber: row.expectedBatchNumber,
      expectedExpiryDate: row.expectedExpiryDate,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
    }));
  }

  async findAll(status?: string) {
    const list = await this.prisma.goodsReceipt.findMany({
      where: status ? { status } : undefined,
      include: this.includeRelations,
      orderBy: [{ id: 'desc' }],
    });

    return {
      data: list.map((r) => this.formatReceipt(r)),
      meta: { total: list.length },
    };
  }

  async findOne(id: number) {
    const receipt = await this.prisma.goodsReceipt.findUnique({
      where: { id },
      include: this.includeRelations,
    });
    if (!receipt) {
      throw new NotFoundException(`Không tìm thấy phiếu nhập #${id}.`);
    }
    return { data: this.formatReceipt(receipt) };
  }

  async create(staffId: number, payload: CreateGoodsReceiptPayload) {
    if (!payload.supplierId) {
      throw new BadRequestException('Phải chọn nhà cung cấp (ma_ncc).');
    }

    await this.validateActiveSupplier(this.prisma, Number(payload.supplierId));

    const normalizedItems = await this.resolveAndNormalizeItems(
      this.prisma,
      payload.items ?? [],
    );
    const totalAmount = normalizedItems.reduce(
      (sum, item) => sum.add(item.unitPrice.mul(item.quantity)),
      new Prisma.Decimal(0),
    );

    // Khi lưu nháp: chỉ ghi thông tin lô dự kiến (so_lo_du_kien, han_su_dung_du_kien),
    // ma_lo (batchId) để NULL và chưa tạo hay cộng tồn LO_THUOC.
    const created = await this.prisma.goodsReceipt.create({
      data: {
        supplierId: Number(payload.supplierId),
        staffId,
        totalAmount,
        status: 'NHAP',
        completedAt: null,
        items: {
          create: normalizedItems.map((item) => ({
            medicineId: item.medicineId,
            expectedBatchNumber: item.expectedBatchNumber,
            expectedExpiryDate: item.expectedExpiryDate,
            batchId: null,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
      include: this.includeRelations,
    });

    return { data: this.formatReceipt(created) };
  }

  async update(id: number, staffId: number, payload: UpdateGoodsReceiptPayload) {
    const updated = await this.prisma.runInSerializableTx(async (tx) => {
      const existing = await tx.goodsReceipt.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(`Không tìm thấy phiếu nhập #${id}.`);
      }
      if (existing.staffId !== staffId) {
        throw new ForbiddenException('Chỉ người lập phiếu mới được chỉnh sửa phiếu nhập.');
      }
      if (existing.status !== 'NHAP') {
        throw new ConflictException(
          'Chỉ được chỉnh sửa phiếu nhập đang ở trạng thái NHAP.',
        );
      }

      const targetSupplierId = payload.supplierId
        ? Number(payload.supplierId)
        : existing.supplierId;
      await this.validateActiveSupplier(tx, targetSupplierId);

      const normalizedItems = payload.items
        ? await this.resolveAndNormalizeItems(tx, payload.items)
        : undefined;
      const totalAmount = normalizedItems
        ? normalizedItems.reduce(
            (sum, item) => sum.add(item.unitPrice.mul(item.quantity)),
            new Prisma.Decimal(0),
          )
        : undefined;

      if (normalizedItems) {
        await tx.goodsReceiptItem.deleteMany({ where: { receiptId: id } });
      }
      return tx.goodsReceipt.update({
        where: { id },
        data: {
          supplierId: payload.supplierId ? Number(payload.supplierId) : undefined,
          totalAmount,
          items: normalizedItems
            ? {
                create: normalizedItems.map((item) => ({
                  medicineId: item.medicineId,
                  expectedBatchNumber: item.expectedBatchNumber,
                  expectedExpiryDate: item.expectedExpiryDate,
                  batchId: null,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                })),
              }
            : undefined,
        },
        include: this.includeRelations,
      });
    });

    return { data: this.formatReceipt(updated) };
  }

  async confirm(id: number) {
    const today = this.getTodayStart();

    // Chạy trong transaction Serializable, chống xác nhận lặp
    const confirmed = await this.prisma.runInSerializableTx(async (tx) => {
      const receipt = await tx.goodsReceipt.findUnique({
        where: { id },
        include: this.includeRelations,
      });

      if (!receipt) {
        throw new NotFoundException(`Không tìm thấy phiếu nhập #${id}.`);
      }

      // Idempotency - nếu đã HOAN_TAT thì trả lại ngay không cộng tồn lần 2
      if (receipt.status === 'HOAN_TAT') {
        return receipt;
      }

      if (receipt.status !== 'NHAP') {
        throw new ConflictException(
          `Không thể xác nhận phiếu nhập đang ở trạng thái ${receipt.status}.`,
        );
      }

      if (!receipt.supplier.isActive) {
        throw new BadRequestException(
          `Nhà cung cấp "${receipt.supplier.name}" đã ngừng hợp tác, không thể xác nhận phiếu nhập.`,
        );
      }

      if (receipt.items.length === 0) {
        throw new BadRequestException(
          'Phiếu nhập hoàn tất phải có ít nhất một dòng chi tiết.',
        );
      }

      let recalculatedTotal = new Prisma.Decimal(0);

      for (const item of receipt.items) {
        const pendingMedApproval = this.medicinesService?.getPendingApproval(
          item.medicineId,
        );
        if (!item.medicine.isActive && !pendingMedApproval?.targetIsActive) {
          throw new BadRequestException(
            `Thuốc "${item.medicine.name}" hiện đã ngừng kinh doanh, không thể xác nhận nhập kho.`,
          );
        }
        if (item.expectedExpiryDate <= today) {
          throw new BadRequestException(
            `Lô "${item.expectedBatchNumber}" của thuốc "${item.medicine.name}" đã hết hạn hoặc hết hạn hôm nay, không thể nhập kho.`,
          );
        }

        recalculatedTotal = recalculatedTotal.add(
          item.unitPrice.mul(item.quantity),
        );

        // Chỉ tìm lô theo đúng (medicineId, batchNumber), kiểm tra khớp expiryDate
        const existingByBatchNo = await tx.medicineBatch.findFirst({
          where: {
            medicineId: item.medicineId,
            batchNumber: {
              equals: item.expectedBatchNumber,
              mode: 'insensitive',
            },
          },
        });

        if (
          existingByBatchNo &&
          existingByBatchNo.expiryDate.getTime() !==
            item.expectedExpiryDate.getTime()
        ) {
          throw new ConflictException({
            code: 'BATCH_EXPIRY_MISMATCH',
            message: `Số lô "${existingByBatchNo.batchNumber}" của thuốc "${item.medicine.name}" đã tồn tại với hạn dùng ${existingByBatchNo.expiryDate.toISOString().slice(0, 10)} (khác ${item.expectedExpiryDate.toISOString().slice(0, 10)}).`,
          });
        }

        const batch = existingByBatchNo
          ? await tx.medicineBatch.update({
              where: { id: existingByBatchNo.id },
              data: {
                stockQuantity: { increment: item.quantity },
                version: { increment: 1n },
              },
            })
          : await tx.medicineBatch.create({
              data: {
                medicineId: item.medicineId,
                batchNumber: item.expectedBatchNumber,
                expiryDate: item.expectedExpiryDate,
                stockQuantity: item.quantity,
                version: 1n,
              },
            });

        await tx.goodsReceiptItem.update({
          where: { id: item.id },
          data: {
            batchId: batch.id,
            expectedBatchNumber: batch.batchNumber,
          },
        });

        // Cập nhật giá vốn tham chiếu gần nhất (và tự động kích hoạt mở bán nếu là thuốc mới chờ duyệt trong phiếu)
        await tx.medicine.update({
          where: { id: item.medicineId },
          data: {
            costPrice: item.unitPrice,
            ...(pendingMedApproval?.targetIsActive ? { isActive: true } : {}),
          },
        });

        if (pendingMedApproval?.targetIsActive) {
          this.medicinesService?.clearPendingApproval(item.medicineId);
        }
      }

      return tx.goodsReceipt.update({
        where: { id },
        data: {
          status: 'HOAN_TAT',
          completedAt: new Date(),
          totalAmount: recalculatedTotal,
        },
        include: this.includeRelations,
      });
    });

    return { data: this.formatReceipt(confirmed) };
  }

  async cancel(id: number) {
    const existing = await this.prisma.goodsReceipt.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy phiếu nhập #${id}.`);
    }
    if (existing.status === 'HOAN_TAT') {
      throw new ConflictException(
        'Không thể hủy phiếu nhập đã hoàn tất.',
      );
    }
    if (existing.status === 'DA_HUY') {
      return this.findOne(id);
    }

    const updated = await this.prisma.goodsReceipt.update({
      where: { id },
      data: { status: 'DA_HUY' },
      include: this.includeRelations,
    });

    return { data: this.formatReceipt(updated) };
  }
}
