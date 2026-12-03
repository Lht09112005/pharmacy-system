import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import {
  getExpiryWarningDays,
  getMedicineTreatmentCategory,
  getStopSaleThresholdDays,
  setMedicineExpiryPolicy,
} from '../../common/gpp-expiry.util.js';

export interface PendingMedicineStatusApproval {
  medicineId: number;
  targetIsActive: boolean;
  requestedById: number;
  requestedByName: string;
  requestedAt: string;
}

export interface CreateMedicinePayload {
  name: string;
  activeIngredient?: string | null;
  dosage?: string | null;
  dosageForm?: string | null;
  unit: string;
  price: string | number;
  requiresPrescription: boolean;
  warningThreshold?: number;
  expiryWarningDays?: number;
  stopSaleThresholdDays?: number;
  isActive?: boolean;
  supplierId?: number | null;
  manufacturer?: string | null;
  packagingSpec?: string | null;
  costPrice?: string | number | null;
  imageUrl?: string | null;
}

export interface UpdateMedicinePayload {
  name?: string;
  activeIngredient?: string | null;
  dosage?: string | null;
  dosageForm?: string | null;
  unit?: string;
  price?: string | number;
  requiresPrescription?: boolean;
  warningThreshold?: number;
  expiryWarningDays?: number;
  stopSaleThresholdDays?: number;
  isActive?: boolean;
  supplierId?: number | null;
  manufacturer?: string | null;
  packagingSpec?: string | null;
  costPrice?: string | number | null;
  imageUrl?: string | null;
}

@Injectable()
export class MedicinesService {
  private readonly pendingApprovalsFile = path.join(
    process.cwd(),
    '.pending-medicine-approvals.json',
  );
  private readonly pendingApprovals = new Map<
    number,
    PendingMedicineStatusApproval
  >();

  constructor(private readonly prisma: PrismaService) {
    this.loadPendingApprovals();
  }

  private loadPendingApprovals() {
    try {
      if (fs.existsSync(this.pendingApprovalsFile)) {
        const raw = fs.readFileSync(this.pendingApprovalsFile, 'utf8');
        const arr = JSON.parse(raw) as PendingMedicineStatusApproval[];
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (item && typeof item.medicineId === 'number') {
              this.pendingApprovals.set(item.medicineId, item);
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  private savePendingApprovals() {
    try {
      fs.writeFileSync(
        this.pendingApprovalsFile,
        JSON.stringify(Array.from(this.pendingApprovals.values()), null, 2),
        'utf8',
      );
    } catch {
      // ignore
    }
  }

  getPendingApproval(medicineId: number): PendingMedicineStatusApproval | null {
    return this.pendingApprovals.get(Number(medicineId)) ?? null;
  }

  clearPendingApproval(medicineId: number): void {
    const id = Number(medicineId);
    if (this.pendingApprovals.has(id)) {
      this.pendingApprovals.delete(id);
      this.savePendingApprovals();
    }
  }

  private get includeRelations() {
    return {
      defaultSupplier: {
        select: { id: true, name: true },
      },
      batches: {
        orderBy: [{ expiryDate: 'asc' as const }, { id: 'asc' as const }],
      },
    };
  }

  private getTodayStart(): Date {
    const now = new Date();
    const vnDateStr = now.toLocaleDateString('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    return new Date(`${vnDateStr}T00:00:00.000Z`);
  }

  private formatMedicine(
    med: {
      id: number;
      name: string;
      activeIngredient: string | null;
      dosage: string | null;
      dosageForm: string | null;
      unit: string;
      price: Prisma.Decimal;
      costPrice?: Prisma.Decimal | null;
      manufacturer?: string | null;
      packagingSpec?: string | null;
      imageUrl?: string | null;
      defaultSupplierId?: number | null;
      defaultSupplier?: { id: number; name: string } | null;
      requiresPrescription: boolean;
      warningThreshold: number;
      isActive: boolean;
      batches?: {
        id: number;
        medicineId: number;
        batchNumber: string;
        expiryDate: Date;
        stockQuantity: number;
        version: bigint;
      }[];
    },
    today: Date,
  ) {
    const stopSaleThresholdDays = getStopSaleThresholdDays(med);
    const expiryWarningDays = getExpiryWarningDays(med);
    const treatmentCategory = getMedicineTreatmentCategory(med);

    const batches = (med.batches ?? [])
      .map((b) => {
        const expStr = b.expiryDate.toISOString().slice(0, 10);
        const isExpired = b.expiryDate < today;
        const diffDays = Math.ceil(
          (b.expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
        );
        const isStopSaleLocked = !isExpired && diffDays <= stopSaleThresholdDays;
        return {
          id: b.id,
          medicineId: b.medicineId,
          batchNumber: b.batchNumber,
          expiryDate: expStr,
          stockQuantity: b.stockQuantity,
          version: Number(b.version),
          isExpired,
          isStopSaleLocked,
          daysUntilExpiry: diffDays,
        };
      })
      // Chỉ hiển thị các lô đang còn tồn kho (> 0); lô đã hết tồn hoặc đã đưa về 0 qua kiểm kê tự động ẩn khỏi danh sách lô đang tồn
      .filter((b) => b.stockQuantity > 0);

    const sellableStock = batches
      .filter((b) => !b.isExpired && !b.isStopSaleLocked && b.stockQuantity > 0)
      .reduce((sum, b) => sum + b.stockQuantity, 0);

    const totalStock = batches.reduce((sum, b) => sum + b.stockQuantity, 0);

    return {
      id: med.id,
      name: med.name,
      activeIngredient: med.activeIngredient,
      dosage: med.dosage,
      dosageForm: med.dosageForm,
      unit: med.unit,
      price: med.price.toFixed(0),
      requiresPrescription: med.requiresPrescription,
      warningThreshold: med.warningThreshold,
      expiryWarningDays,
      isActive: med.isActive,
      treatmentCategory,
      stopSaleThresholdDays,
      supplierId: med.defaultSupplierId ?? null,
      supplierName: med.defaultSupplier?.name ?? null,
      manufacturer: med.manufacturer ?? null,
      packagingSpec: med.packagingSpec ?? null,
      costPrice:
        med.costPrice !== null && med.costPrice !== undefined
          ? med.costPrice.toFixed(0)
          : null,
      imageUrl: med.imageUrl ?? null,
      sellableStock,
      totalStock,
      batches,
      pendingStatusApproval: this.pendingApprovals.get(med.id) ?? null,
    };
  }

  async findAll(search?: string, activeOnly?: string) {
    const today = this.getTodayStart();
    const list = await this.prisma.medicine.findMany({
      where: {
        ...(activeOnly === 'true' ? { isActive: true } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { activeIngredient: { contains: search, mode: 'insensitive' } },
                { dosage: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: this.includeRelations,
      orderBy: { id: 'asc' },
    });

    return {
      data: list.map((m) => this.formatMedicine(m, today)),
      meta: { total: list.length },
    };
  }

  async findOne(id: number) {
    const today = this.getTodayStart();
    const med = await this.prisma.medicine.findUnique({
      where: { id },
      include: this.includeRelations,
    });
    if (!med) {
      throw new NotFoundException(`Không tìm thấy thuốc #${id}.`);
    }
    return { data: this.formatMedicine(med, today) };
  }

  async getAvailability(id: number) {
    const today = this.getTodayStart();
    const [med, receiptItems, invoiceItems, stocktakeItems] =
      await Promise.all([
        this.prisma.medicine.findUnique({
          where: { id },
          include: this.includeRelations,
        }),
        this.prisma.goodsReceiptItem.findMany({
          where: { medicineId: id },
          include: {
            receipt: {
              include: {
                supplier: { select: { name: true } },
                staff: { select: { fullName: true } },
              },
            },
          },
          orderBy: { receiptId: 'desc' },
        }),
        this.prisma.invoiceItem.findMany({
          where: { medicineId: id },
          include: {
            invoice: {
              include: {
                customer: { select: { fullName: true } },
                staff: { select: { fullName: true } },
              },
            },
            allocations: {
              include: {
                batch: { select: { batchNumber: true, expiryDate: true } },
              },
            },
          },
          orderBy: { invoiceId: 'desc' },
        }),
        this.prisma.stocktakeItem.findMany({
          where: { batch: { medicineId: id } },
          include: {
            stocktake: true,
            batch: { select: { batchNumber: true } },
          },
          orderBy: { stocktakeId: 'desc' },
        }),
      ]);

    if (!med) {
      throw new NotFoundException(`Không tìm thấy thuốc #${id}.`);
    }

    const formatted = this.formatMedicine(med, today);
    const sellableBatches = formatted.batches
      .filter((b) => !b.isExpired && b.stockQuantity > 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    const expiredBatches = formatted.batches.filter((b) => b.isExpired);

    const receiptHistory = receiptItems.map((it) => ({
      receiptId: it.receiptId,
      status: it.receipt.status,
      createdAt: it.receipt.createdAt.toISOString(),
      completedAt: it.receipt.completedAt
        ? it.receipt.completedAt.toISOString()
        : null,
      supplierName: it.receipt.supplier.name,
      staffName: it.receipt.staff.fullName,
      expectedBatchNumber: it.expectedBatchNumber,
      expectedExpiryDate: it.expectedExpiryDate.toISOString().slice(0, 10),
      quantity: it.quantity,
      unitPrice: it.unitPrice.toFixed(0),
    }));

    const saleHistory = invoiceItems.map((it) => ({
      invoiceId: it.invoiceId,
      status: it.invoice.status,
      createdAt: it.invoice.createdAt.toISOString(),
      completedAt: it.invoice.completedAt
        ? it.invoice.completedAt.toISOString()
        : null,
      customerName: it.invoice.customer?.fullName ?? 'Khách lẻ tại quầy',
      staffName: it.invoice.staff.fullName,
      quantity: it.quantity,
      unitPrice: it.unitPrice.toFixed(0),
      allocations: it.allocations.map((al) => ({
        batchNumber: al.batch.batchNumber,
        expiryDate: al.batch.expiryDate.toISOString().slice(0, 10),
        quantity: al.quantity,
      })),
    }));

    const stocktakeHistory = stocktakeItems.map((it) => ({
      stocktakeId: it.stocktakeId,
      status: it.stocktake.status,
      createdAt: it.stocktake.createdAt.toISOString(),
      completedAt: it.stocktake.completedAt
        ? it.stocktake.completedAt.toISOString()
        : null,
      batchNumber: it.batch.batchNumber,
      systemQuantity: it.systemQuantity,
      actualQuantity: it.actualQuantity,
      discrepancy: it.actualQuantity - it.systemQuantity,
      reason: it.reason,
    }));

    return {
      data: {
        medicine: formatted,
        sellableBatches,
        expiredBatches,
        receiptHistory,
        saleHistory,
        stocktakeHistory,
        medicineId: formatted.id,
        name: formatted.name,
        unit: formatted.unit,
        price: formatted.price,
        requiresPrescription: formatted.requiresPrescription,
        sellableStock: formatted.sellableStock,
        availableBatches: sellableBatches,
      },
    };
  }

  async create(payload: CreateMedicinePayload, actor?: AuthenticatedUser) {
    const cleanName = payload.name?.trim().replace(/\s+/g, ' ');
    const cleanUnit = payload.unit?.trim().replace(/\s+/g, ' ');
    const cleanDosage = payload.dosage?.trim().replace(/\s+/g, ' ') || null;

    if (!cleanName || !cleanUnit) {
      throw new BadRequestException('Tên thuốc và đơn vị tính là bắt buộc.');
    }
    const priceNum = Number(payload.price);
    if (Number.isNaN(priceNum) || priceNum < 0) {
      throw new BadRequestException('Giá bán không hợp lệ (phải từ 0 trở lên).');
    }
    const threshold = Math.max(0, Math.round(Number(payload.warningThreshold ?? 10)));
    if (Number.isNaN(threshold)) {
      throw new BadRequestException('Ngưỡng cảnh báo tồn kho phải từ 0 trở lên.');
    }

    // Kiểm tra trùng thuốc (cùng tên + hàm lượng + đơn vị tính) để tránh sinh rác dữ liệu
    const duplicate = await this.prisma.medicine.findFirst({
      where: {
        name: { equals: cleanName, mode: 'insensitive' },
        unit: { equals: cleanUnit, mode: 'insensitive' },
        ...(cleanDosage
          ? { dosage: { equals: cleanDosage, mode: 'insensitive' } }
          : { OR: [{ dosage: null }, { dosage: '' }] }),
      },
      include: { batches: true },
    });

    if (duplicate) {
      if (duplicate.isActive) {
        throw new ConflictException(
          `Thuốc "${duplicate.name}" (${duplicate.unit}) đã tồn tại trong danh mục (Mã TH${String(duplicate.id).padStart(4, '0')}).`,
        );
      }
      // Nếu thuốc trùng đang ở trạng thái Ngừng kinh doanh -> Khôi phục và cập nhật thay vì tạo bản ghi rác mới
      return this.update(
        duplicate.id,
        {
          ...payload,
          name: cleanName,
          unit: cleanUnit,
          dosage: cleanDosage,
          isActive: payload.isActive ?? true,
        },
        actor,
      );
    }

    let costPriceDecimal: Prisma.Decimal | null = null;
    if (payload.costPrice !== undefined && payload.costPrice !== null && payload.costPrice !== '') {
      const costNum = Number(payload.costPrice);
      if (Number.isNaN(costNum) || costNum < 0) {
        throw new BadRequestException('Giá vốn tham chiếu không hợp lệ (phải từ 0 trở lên).');
      }
      costPriceDecimal = new Prisma.Decimal(Math.round(costNum));
    }

    const defaultSupplierId = payload.supplierId ? Number(payload.supplierId) : null;
    if (defaultSupplierId) {
      const sup = await this.prisma.supplier.findUnique({ where: { id: defaultSupplierId } });
      if (!sup) {
        throw new NotFoundException(`Không tìm thấy nhà cung cấp mặc định #${defaultSupplierId}.`);
      }
    }

    const isManager = !actor || actor.roles.includes('QUAN_LY');

    const createData = {
      name: cleanName,
      activeIngredient: payload.activeIngredient?.trim() || null,
      dosage: cleanDosage,
      dosageForm: payload.dosageForm?.trim() || null,
      unit: cleanUnit,
      price: new Prisma.Decimal(Math.round(priceNum)),
      costPrice: costPriceDecimal,
      manufacturer: payload.manufacturer?.trim() || null,
      packagingSpec: payload.packagingSpec?.trim() || null,
      imageUrl: payload.imageUrl?.trim() || null,
      defaultSupplierId,
      requiresPrescription: Boolean(payload.requiresPrescription),
      warningThreshold: threshold,
      isActive: isManager ? (payload.isActive ?? true) : false,
    };

    let created;
    try {
      created = await this.prisma.medicine.create({
        data: createData,
        include: this.includeRelations,
      });
    } catch {
      await this.prisma.syncPostgresSequences();
      created = await this.prisma.medicine.create({
        data: createData,
        include: this.includeRelations,
      });
    }

    if (
      payload.expiryWarningDays !== undefined ||
      payload.stopSaleThresholdDays !== undefined
    ) {
      setMedicineExpiryPolicy(created.id, {
        expiryWarningDays: payload.expiryWarningDays,
        stopSaleThresholdDays: payload.stopSaleThresholdDays,
      });
    }

    let approvalEvent: 'REQUESTED' | 'DIRECT' = 'DIRECT';
    if (!isManager && actor) {
      this.pendingApprovals.set(created.id, {
        medicineId: created.id,
        targetIsActive: true,
        requestedById: actor.id,
        requestedByName: actor.fullName,
        requestedAt: new Date().toISOString(),
      });
      this.savePendingApprovals();
      approvalEvent = 'REQUESTED';
    }

    return {
      data: {
        ...this.formatMedicine(created, this.getTodayStart()),
        approvalEvent,
      },
    };
  }

  async update(
    id: number,
    payload: UpdateMedicinePayload,
    actor?: AuthenticatedUser,
  ) {
    const existing = await this.prisma.medicine.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy thuốc #${id}.`);
    }

    const nextName =
      payload.name !== undefined
        ? payload.name.trim().replace(/\s+/g, ' ')
        : existing.name;
    const nextUnit =
      payload.unit !== undefined
        ? payload.unit.trim().replace(/\s+/g, ' ')
        : existing.unit;
    const nextDosage =
      payload.dosage !== undefined
        ? payload.dosage?.trim().replace(/\s+/g, ' ') || null
        : existing.dosage;

    if (!nextName || !nextUnit) {
      throw new BadRequestException('Tên thuốc và đơn vị tính không được để trống.');
    }

    if (
      payload.name !== undefined ||
      payload.unit !== undefined ||
      payload.dosage !== undefined
    ) {
      const conflict = await this.prisma.medicine.findFirst({
        where: {
          id: { not: id },
          name: { equals: nextName, mode: 'insensitive' },
          unit: { equals: nextUnit, mode: 'insensitive' },
          ...(nextDosage
            ? { dosage: { equals: nextDosage, mode: 'insensitive' } }
            : { OR: [{ dosage: null }, { dosage: '' }] }),
        },
      });
      if (conflict) {
        throw new ConflictException(
          `Thông tin cập nhật trùng với thuốc "${conflict.name}" (Mã TH${String(conflict.id).padStart(4, '0')}).`,
        );
      }
    }

    let priceDecimal: Prisma.Decimal | undefined;
    if (payload.price !== undefined) {
      const priceNum = Number(payload.price);
      if (Number.isNaN(priceNum) || priceNum < 0) {
        throw new BadRequestException('Giá bán phải từ 0 trở lên.');
      }
      priceDecimal = new Prisma.Decimal(Math.round(priceNum));
    }

    let costPriceDecimal: Prisma.Decimal | null | undefined;
    if (payload.costPrice !== undefined) {
      if (payload.costPrice === null || payload.costPrice === '') {
        costPriceDecimal = null;
      } else {
        const costNum = Number(payload.costPrice);
        if (Number.isNaN(costNum) || costNum < 0) {
          throw new BadRequestException('Giá vốn tham chiếu phải từ 0 trở lên.');
        }
        costPriceDecimal = new Prisma.Decimal(Math.round(costNum));
      }
    }

    let defaultSupplierId: number | null | undefined;
    if (payload.supplierId !== undefined) {
      defaultSupplierId = payload.supplierId ? Number(payload.supplierId) : null;
      if (defaultSupplierId) {
        const sup = await this.prisma.supplier.findUnique({
          where: { id: defaultSupplierId },
        });
        if (!sup) {
          throw new NotFoundException(`Không tìm thấy nhà cung cấp #${defaultSupplierId}.`);
        }
      }
    }

    if (payload.warningThreshold !== undefined && payload.warningThreshold < 0) {
      throw new BadRequestException('Ngưỡng cảnh báo tồn kho phải từ 0 trở lên.');
    }

    const isManager = !actor || actor.roles.includes('QUAN_LY');
    const wantsStatusChange =
      payload.isActive !== undefined && payload.isActive !== existing.isActive;
    let approvalEvent: 'REQUESTED' | 'DIRECT' | undefined;

    if (wantsStatusChange) {
      if (!isManager && actor) {
        this.pendingApprovals.set(id, {
          medicineId: id,
          targetIsActive: Boolean(payload.isActive),
          requestedById: actor.id,
          requestedByName: actor.fullName,
          requestedAt: new Date().toISOString(),
        });
        this.savePendingApprovals();
        approvalEvent = 'REQUESTED';
      } else {
        this.pendingApprovals.delete(id);
        this.savePendingApprovals();
        approvalEvent = 'DIRECT';
      }
    }

    if (
      payload.expiryWarningDays !== undefined ||
      payload.stopSaleThresholdDays !== undefined
    ) {
      setMedicineExpiryPolicy(id, {
        expiryWarningDays: payload.expiryWarningDays,
        stopSaleThresholdDays: payload.stopSaleThresholdDays,
      });
    }

    const updated = await this.prisma.medicine.update({
      where: { id },
      data: {
        name: payload.name !== undefined ? nextName : undefined,
        activeIngredient:
          payload.activeIngredient !== undefined
            ? payload.activeIngredient?.trim() || null
            : undefined,
        dosage: payload.dosage !== undefined ? nextDosage : undefined,
        dosageForm:
          payload.dosageForm !== undefined
            ? payload.dosageForm?.trim() || null
            : undefined,
        unit: payload.unit !== undefined ? nextUnit : undefined,
        price: priceDecimal,
        costPrice: costPriceDecimal,
        manufacturer:
          payload.manufacturer !== undefined
            ? payload.manufacturer?.trim() || null
            : undefined,
        packagingSpec:
          payload.packagingSpec !== undefined
            ? payload.packagingSpec?.trim() || null
            : undefined,
        imageUrl:
          payload.imageUrl !== undefined
            ? payload.imageUrl?.trim() || null
            : undefined,
        defaultSupplierId,
        requiresPrescription: payload.requiresPrescription,
        warningThreshold: payload.warningThreshold,
        isActive: isManager ? payload.isActive : undefined,
      },
      include: this.includeRelations,
    });

    return {
      data: {
        ...this.formatMedicine(updated, this.getTodayStart()),
        approvalEvent,
      },
    };
  }

  async approveStatusChange(id: number) {
    const existing = await this.prisma.medicine.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy thuốc #${id}.`);
    }
    const pending = this.pendingApprovals.get(id);
    const targetIsActive = pending ? pending.targetIsActive : !existing.isActive;
    const requestedByName = pending?.requestedByName ?? null;

    this.pendingApprovals.delete(id);
    this.savePendingApprovals();

    const updated = await this.prisma.medicine.update({
      where: { id },
      data: { isActive: targetIsActive },
      include: this.includeRelations,
    });

    return {
      data: {
        ...this.formatMedicine(updated, this.getTodayStart()),
        approvalEvent: 'APPROVED' as const,
        requestedByName,
      },
    };
  }

  async rejectStatusChange(id: number) {
    const existing = await this.prisma.medicine.findUnique({
      where: { id },
      include: this.includeRelations,
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy thuốc #${id}.`);
    }
    const pending = this.pendingApprovals.get(id);
    this.pendingApprovals.delete(id);
    this.savePendingApprovals();

    return {
      data: {
        ...this.formatMedicine(existing, this.getTodayStart()),
        approvalEvent: 'REJECTED' as const,
        rejectedTargetIsActive: pending?.targetIsActive ?? null,
        requestedByName: pending?.requestedByName ?? null,
      },
    };
  }

  async remove(id: number, actor?: AuthenticatedUser) {
    const existing = await this.prisma.medicine.findUnique({
      where: { id },
      include: {
        batches: {
          include: {
            _count: {
              select: {
                allocations: true,
                receiptItems: true,
                stocktakeItems: true,
              },
            },
            stocktakeItems: {
              include: {
                stocktake: { select: { id: true, status: true } },
              },
            },
          },
        },
        receiptItems: {
          include: {
            receipt: { select: { id: true, status: true } },
          },
        },
        _count: {
          select: {
            invoiceItems: true,
            prescriptionItems: true,
          },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy thuốc #${id}.`);
    }

    const hasCompletedReceipts = existing.receiptItems.some(
      (ri) => ri.receipt.status === 'HOAN_TAT',
    );
    const hasStockInBatches = existing.batches.some((b) => b.stockQuantity > 0);
    const hasBatchAllocations = existing.batches.some(
      (b) => b._count.allocations > 0,
    );
    const hasApprovedStocktakes = existing.batches.some((b) =>
      b.stocktakeItems.some((si) => si.stocktake.status === 'DA_DUYET'),
    );

    const hasProtectedHistory =
      existing._count.invoiceItems > 0 ||
      existing._count.prescriptionItems > 0 ||
      hasCompletedReceipts ||
      hasStockInBatches ||
      hasBatchAllocations ||
      hasApprovedStocktakes;

    const isManager = !actor || actor.roles.includes('QUAN_LY');
    if (!isManager && actor) {
      this.pendingApprovals.set(id, {
        medicineId: id,
        targetIsActive: false,
        requestedById: actor.id,
        requestedByName: actor.fullName,
        requestedAt: new Date().toISOString(),
      });
      this.savePendingApprovals();
      return {
        data: {
          id,
          name: existing.name,
          mode: 'PENDING_APPROVAL' as const,
          message: `Đã gửi đề xuất ngừng kinh doanh thuốc "${existing.name}" chờ Quản lý phê duyệt.`,
        },
      };
    }

    if (!hasProtectedHistory) {
      // Thuốc chưa có giao dịch hoàn tất hay tồn kho thực tế -> Dọn sạch toàn bộ bản ghi nháp/hủy liên quan và xóa hẳn
      await this.prisma.$transaction(async (tx) => {
        const batchIds = existing.batches.map((b) => b.id);
        if (batchIds.length > 0) {
          await tx.stocktakeItem.deleteMany({
            where: { batchId: { in: batchIds } },
          });
        }

        if (existing.receiptItems.length > 0) {
          const affectedReceiptIds = Array.from(
            new Set(existing.receiptItems.map((ri) => ri.receiptId)),
          );
          await tx.goodsReceiptItem.deleteMany({
            where: { medicineId: id },
          });
          // Nếu phiếu nhập nháp/hủy không còn dòng nào sau khi gỡ thuốc nháp thì xóa luôn vỏ phiếu rác
          for (const rId of affectedReceiptIds) {
            const remainingCount = await tx.goodsReceiptItem.count({
              where: { receiptId: rId },
            });
            if (remainingCount === 0) {
              await tx.goodsReceipt.deleteMany({
                where: { id: rId, status: { in: ['NHAP', 'DA_HUY'] } },
              });
            }
          }
        }

        if (batchIds.length > 0) {
          await tx.medicineBatch.deleteMany({
            where: { id: { in: batchIds } },
          });
        }

        await tx.medicine.delete({ where: { id } });
      });

      await this.prisma.syncPostgresSequences();
      return {
        data: {
          id,
          mode: 'DELETED' as const,
          message: `Đã xóa hoàn toàn thuốc "${existing.name}" và dọn sạch dữ liệu nháp liên quan.`,
        },
      };
    }

    // Nếu đã có lịch sử giao dịch thực tế -> Ngừng kinh doanh và dọn các dòng kiểm kê nháp + lô rỗng không có lịch sử
    await this.prisma.$transaction(async (tx) => {
      const batchIds = existing.batches.map((b) => b.id);
      if (batchIds.length > 0) {
        await tx.stocktakeItem.deleteMany({
          where: {
            batchId: { in: batchIds },
            stocktake: {
              status: { in: ['NHAP', 'CHO_DUYET', 'KIEM_TRA_LAI'] },
            },
          },
        });

        const emptyOrphanBatchIds = existing.batches
          .filter(
            (b) =>
              b.stockQuantity === 0 &&
              b._count.allocations === 0 &&
              b._count.receiptItems === 0 &&
              b.stocktakeItems.every((si) => si.stocktake.status !== 'DA_DUYET'),
          )
          .map((b) => b.id);

        if (emptyOrphanBatchIds.length > 0) {
          await tx.medicineBatch.deleteMany({
            where: { id: { in: emptyOrphanBatchIds } },
          });
        }
      }

      await tx.medicine.update({
        where: { id },
        data: { isActive: false },
      });
    });

    await this.prisma.syncPostgresSequences();
    return {
      data: {
        id,
        mode: 'DEACTIVATED' as const,
        message: `Thuốc "${existing.name}" đã có lịch sử giao dịch nên được chuyển sang Ngừng kinh doanh và dọn khỏi các phiếu kiểm kê đang mở.`,
      },
    };
  }
}
