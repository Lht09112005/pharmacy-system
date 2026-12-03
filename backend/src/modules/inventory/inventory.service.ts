import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import {
  GPP_EXPIRY_MILESTONES,
  getExpiryWarningDays,
  getMedicineTreatmentCategory,
  getStopSaleThresholdDays,
} from '../../common/gpp-expiry.util.js';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  private getTodayStart(): Date {
    const now = new Date();
    const vnDateStr = now.toLocaleDateString('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    return new Date(`${vnDateStr}T00:00:00.000Z`);
  }

  private parseNearExpiryDays(raw?: string | number): number {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return GPP_EXPIRY_MILESTONES.WARNING_SIX_MONTHS_DAYS;
    }
    return Math.min(3650, Math.max(1, Math.round(parsed)));
  }

  async findLots(
    search?: string,
    statusFilter?: string,
    nearExpiryDaysRaw?: string | number,
  ) {
    const today = this.getTodayStart();
    const nearExpiryDays = this.parseNearExpiryDays(nearExpiryDaysRaw);
    const lots = await this.prisma.medicineBatch.findMany({
      where: {
        medicine: { isActive: true },
        ...(search
          ? {
              OR: [
                { batchNumber: { contains: search, mode: 'insensitive' } },
                {
                  medicine: {
                    name: { contains: search, mode: 'insensitive' },
                  },
                },
                {
                  medicine: {
                    activeIngredient: { contains: search, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        medicine: true,
      },
      orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
    });

    const mapped = lots.map((lot) => {
      const expStr = lot.expiryDate.toISOString().slice(0, 10);
      const diffDays = Math.ceil(
        (lot.expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );
      const stopSaleThresholdDays = getStopSaleThresholdDays(lot.medicine);
      const expiryWarningDays = getExpiryWarningDays(lot.medicine);
      const treatmentCategory = getMedicineTreatmentCategory(lot.medicine);
      const isExpired = lot.expiryDate < today;
      const isStopSaleLocked = !isExpired && diffDays <= stopSaleThresholdDays;
      const effectiveWarnDays = nearExpiryDaysRaw ? nearExpiryDays : expiryWarningDays;
      const isNearExpiry = !isExpired && diffDays <= effectiveWarnDays;

      let lotStatus: 'HET_HAN' | 'SAP_HET_HAN' | 'CON_HAN' = 'CON_HAN';
      if (isExpired) lotStatus = 'HET_HAN';
      else if (isNearExpiry) lotStatus = 'SAP_HET_HAN';

      return {
        id: lot.id,
        medicineId: lot.medicineId,
        batchNumber: lot.batchNumber,
        expiryDate: expStr,
        stockQuantity: lot.stockQuantity,
        version: Number(lot.version),
        daysUntilExpiry: diffDays,
        isExpired,
        isStopSaleLocked,
        stopSaleThresholdDays,
        expiryWarningDays,
        treatmentCategory,
        isNearExpiry,
        lotStatus,
        medicine: {
          id: lot.medicine.id,
          name: lot.medicine.name,
          activeIngredient: lot.medicine.activeIngredient,
          dosage: lot.medicine.dosage,
          dosageForm: lot.medicine.dosageForm,
          packagingSpec: lot.medicine.packagingSpec,
          manufacturer: lot.medicine.manufacturer,
          unit: lot.medicine.unit,
          price: lot.medicine.price.toFixed(0),
          requiresPrescription: lot.medicine.requiresPrescription,
          warningThreshold: lot.medicine.warningThreshold,
          isActive: lot.medicine.isActive,
        },
      };
    });

    // Chỉ hiển thị các lô đang còn tồn thực tế (> 0); các lô đã xuất hết hoặc đã đưa về 0 qua kiểm kê không làm rác danh sách
    const activeMapped = mapped.filter((item) => item.stockQuantity > 0);

    const filtered = statusFilter
      ? activeMapped.filter((item) => item.lotStatus === statusFilter)
      : activeMapped;

    return {
      data: filtered,
      meta: { total: filtered.length },
    };
  }

  async getAlerts(nearExpiryDaysRaw?: string | number) {
    const today = this.getTodayStart();
    const nearExpiryDays = this.parseNearExpiryDays(nearExpiryDaysRaw);
    const medicines = await this.prisma.medicine.findMany({
      where: { isActive: true },
      include: {
        batches: {
          orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
        },
      },
      orderBy: { id: 'asc' },
    });

    const lowStockMedicines: Array<{
      id: number;
      name: string;
      activeIngredient: string | null;
      dosage: string | null;
      dosageForm: string | null;
      packagingSpec: string | null;
      requiresPrescription: boolean;
      price: string;
      unit: string;
      sellableStock: number;
      expiredStock: number;
      totalStock: number;
      warningThreshold: number;
      nearestExpiryDate: string | null;
    }> = [];

    const nearExpiryBatches: Array<{
      id: number;
      medicineId: number;
      medicineName: string;
      activeIngredient: string | null;
      dosage: string | null;
      dosageForm: string | null;
      requiresPrescription: boolean;
      unit: string;
      batchNumber: string;
      expiryDate: string;
      stockQuantity: number;
      daysUntilExpiry: number;
      expiryWarningDays?: number;
      stopSaleThresholdDays?: number;
    }> = [];

    const expiredBatches: Array<{
      id: number;
      medicineId: number;
      medicineName: string;
      activeIngredient: string | null;
      dosage: string | null;
      dosageForm: string | null;
      requiresPrescription: boolean;
      unit: string;
      batchNumber: string;
      expiryDate: string;
      stockQuantity: number;
      daysUntilExpiry: number;
    }> = [];

    for (const med of medicines) {
      let sellableStock = 0;
      let expiredStock = 0;
      let nearestExpiryDate: string | null = null;
      const stopSaleThresholdDays = getStopSaleThresholdDays(med);
      const expiryWarningDays = getExpiryWarningDays(med);
      const effectiveWarnDays = nearExpiryDaysRaw
        ? Math.max(nearExpiryDays, expiryWarningDays)
        : expiryWarningDays;
      for (const b of med.batches) {
        const expStr = b.expiryDate.toISOString().slice(0, 10);
        const diffDays = Math.ceil(
          (b.expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
        );
        const isExpired = b.expiryDate < today;
        const isStopSaleLocked = !isExpired && diffDays <= stopSaleThresholdDays;

        if (!isExpired && b.stockQuantity > 0) {
          if (!isStopSaleLocked) {
            sellableStock += b.stockQuantity;
            if (!nearestExpiryDate) {
              nearestExpiryDate = expStr;
            }
          } else {
            expiredStock += b.stockQuantity;
          }
          if (diffDays <= effectiveWarnDays) {
            nearExpiryBatches.push({
              id: b.id,
              medicineId: med.id,
              medicineName: med.name,
              activeIngredient: med.activeIngredient ?? null,
              dosage: med.dosage ?? null,
              dosageForm: med.dosageForm ?? null,
              requiresPrescription: Boolean(med.requiresPrescription),
              unit: med.unit,
              batchNumber: b.batchNumber,
              expiryDate: expStr,
              stockQuantity: b.stockQuantity,
              daysUntilExpiry: diffDays,
              expiryWarningDays,
              stopSaleThresholdDays,
            });
          }
        } else if (isExpired && b.stockQuantity > 0) {
          expiredStock += b.stockQuantity;
          expiredBatches.push({
            id: b.id,
            medicineId: med.id,
            medicineName: med.name,
            activeIngredient: med.activeIngredient ?? null,
            dosage: med.dosage ?? null,
            dosageForm: med.dosageForm ?? null,
            requiresPrescription: Boolean(med.requiresPrescription),
            unit: med.unit,
            batchNumber: b.batchNumber,
            expiryDate: expStr,
            stockQuantity: b.stockQuantity,
            daysUntilExpiry: diffDays,
          });
        }
      }

      if (sellableStock <= med.warningThreshold) {
        lowStockMedicines.push({
          id: med.id,
          name: med.name,
          activeIngredient: med.activeIngredient ?? null,
          dosage: med.dosage ?? null,
          dosageForm: med.dosageForm ?? null,
          packagingSpec: med.packagingSpec ?? null,
          requiresPrescription: Boolean(med.requiresPrescription),
          price: med.price ? med.price.toFixed(0) : '0',
          unit: med.unit,
          sellableStock,
          expiredStock,
          totalStock: sellableStock + expiredStock,
          warningThreshold: med.warningThreshold,
          nearestExpiryDate,
        });
      }
    }

    lowStockMedicines.sort((a, b) => a.sellableStock - b.sellableStock);
    nearExpiryBatches.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
    expiredBatches.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

    return {
      data: {
        lowStockMedicines,
        nearExpiryBatches,
        expiredBatches,
        totalAlerts:
          lowStockMedicines.length +
          nearExpiryBatches.length +
          expiredBatches.length,
      },
    };
  }

  async zeroOutLot(
    batchId: number,
    actor: AuthenticatedUser,
    customReason?: string,
  ) {
    const isManager = actor.roles.includes('QUAN_LY');
    const reasonText =
      customReason?.trim() || 'Xuất hủy lô thuốc hết hạn — đưa tồn về 0';

    if (isManager) {
      const result = await this.prisma.runInSerializableTx(async (tx) => {
        const batch = await tx.medicineBatch.findUnique({
          where: { id: batchId },
          include: { medicine: { select: { id: true, name: true, unit: true } } },
        });
        if (!batch) {
          throw new NotFoundException(`Không tìm thấy lô thuốc #${batchId}.`);
        }

        const st = await tx.stocktake.create({
          data: {
            createdById: actor.staffId,
            approvedById: actor.staffId,
            status: 'DA_DUYET',
            completedAt: new Date(),
            items: {
              create: [
                {
                  batchId: batch.id,
                  systemQuantity: batch.stockQuantity,
                  recordedVersion: batch.version,
                  recordedAt: new Date(),
                  actualQuantity: 0,
                  reason: reasonText,
                },
              ],
            },
          },
        });

        await tx.medicineBatch.update({
          where: { id: batch.id },
          data: {
            stockQuantity: 0,
            version: { increment: 1n },
          },
        });

        return {
          mode: 'APPROVED' as const,
          stocktakeId: st.id,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          medicineId: batch.medicineId,
          medicineName: batch.medicine.name,
          previousQuantity: batch.stockQuantity,
          actualQuantity: 0,
          message: `Đã đưa tồn lô ${batch.batchNumber} (${batch.medicine.name}) về 0 theo phiếu kiểm kê KK${String(st.id).padStart(4, '0')}.`,
        };
      });

      return { data: result };
    }

    const batch = await this.prisma.medicineBatch.findUnique({
      where: { id: batchId },
      include: { medicine: { select: { id: true, name: true, unit: true } } },
    });
    if (!batch) {
      throw new NotFoundException(`Không tìm thấy lô thuốc #${batchId}.`);
    }

    const st = await this.prisma.stocktake.create({
      data: {
        createdById: actor.staffId,
        status: 'CHO_DUYET',
        items: {
          create: [
            {
              batchId: batch.id,
              systemQuantity: batch.stockQuantity,
              recordedVersion: batch.version,
              recordedAt: new Date(),
              actualQuantity: 0,
              reason: reasonText,
            },
          ],
        },
      },
    });

    return {
      data: {
        mode: 'PENDING_APPROVAL' as const,
        stocktakeId: st.id,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        medicineId: batch.medicineId,
        medicineName: batch.medicine.name,
        previousQuantity: batch.stockQuantity,
        actualQuantity: 0,
        message: `Đã tạo phiếu kiểm kê KK${String(st.id).padStart(4, '0')} đưa lô ${batch.batchNumber} về 0 và gửi Quản lý phê duyệt.`,
      },
    };
  }

  async removeLot(batchId: number, actor: AuthenticatedUser) {
    const result = await this.prisma.runInSerializableTx(async (tx) => {
      const batch = await tx.medicineBatch.findUnique({
        where: { id: batchId },
        include: {
          medicine: { select: { id: true, name: true, unit: true } },
          stocktakeItems: {
            include: {
              stocktake: { select: { id: true, status: true } },
            },
          },
        },
      });
      if (!batch) {
        throw new NotFoundException(`Không tìm thấy lô thuốc #${batchId}.`);
      }

      // Dọn các dòng kiểm kê chưa duyệt (NHAP / CHO_DUYET / KIEM_TRA_LAI) của lô này
      const draftStocktakeIds = Array.from(
        new Set(
          batch.stocktakeItems
            .filter((si) => si.stocktake.status !== 'DA_DUYET')
            .map((si) => si.stocktake.id),
        ),
      );
      if (draftStocktakeIds.length > 0) {
        await tx.stocktakeItem.deleteMany({
          where: {
            batchId,
            stocktakeId: { in: draftStocktakeIds },
          },
        });
        for (const stId of draftStocktakeIds) {
          const remaining = await tx.stocktakeItem.count({
            where: { stocktakeId: stId },
          });
          if (remaining === 0) {
            await tx.stocktake.deleteMany({
              where: { id: stId, status: { not: 'DA_DUYET' } },
            });
          }
        }
      }

      // Lưu lại vết trong lịch sử biên bản kiểm kê (DA_DUYET) và đưa tồn lô về 0 để tự động loại khỏi danh sách lô đang tồn
      const st = await tx.stocktake.create({
        data: {
          createdById: actor.staffId,
          approvedById: actor.staffId,
          status: 'DA_DUYET',
          completedAt: new Date(),
          items: {
            create: [
              {
                batchId: batch.id,
                systemQuantity: batch.stockQuantity,
                recordedVersion: batch.version,
                recordedAt: new Date(),
                actualQuantity: 0,
                reason:
                  'Quản lý xóa / loại bỏ lô thuốc khỏi danh sách lô đang tồn (đưa tồn về 0)',
              },
            ],
          },
        },
      });

      await tx.medicineBatch.update({
        where: { id: batch.id },
        data: {
          stockQuantity: 0,
          version: { increment: 1n },
        },
      });

      return {
        id: batchId,
        stocktakeId: st.id,
        batchNumber: batch.batchNumber,
        medicineId: batch.medicineId,
        medicineName: batch.medicine.name,
        deleted: true,
        message: `Đã đưa tồn lô ${batch.batchNumber} (${batch.medicine.name}) về 0, loại khỏi danh sách lô đang tồn và lưu vết tại biên bản kiểm kê KK${String(st.id).padStart(4, '0')}.`,
      };
    });

    return {
      data: result,
    };
  }
}
