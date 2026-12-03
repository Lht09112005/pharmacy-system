import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private toVnDateString(date: Date): string {
    return date.toLocaleDateString('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
  }

  private getTodayStart(): Date {
    const vnDateStr = this.toVnDateString(new Date());
    return new Date(`${vnDateStr}T00:00:00.000Z`);
  }

  async getRevenueReport(from?: string, to?: string) {
    // Chỉ tính hóa đơn HOAN_TAT, lọc và nhóm theo completedAt (hoan_tat_luc) theo múi giờ Asia/Ho_Chi_Minh
    const [completedInvoices, confirmedReceiptItems] = await Promise.all([
      this.prisma.invoice.findMany({
        where: {
          status: 'HOAN_TAT',
          completedAt: { not: null },
        },
        include: {
          items: {
            include: {
              medicine: true,
              allocations: true,
            },
          },
        },
        orderBy: { completedAt: 'desc' },
      }),
      this.prisma.goodsReceiptItem.findMany({
        where: {
          batchId: { not: null },
          receipt: { status: 'HOAN_TAT' },
        },
        orderBy: { id: 'desc' },
      }),
    ]);

    // Map batchId -> đơn giá nhập thực tế gần nhất của lô đó
    const batchUnitCostMap = new Map<number, Prisma.Decimal>();
    for (const gri of confirmedReceiptItems) {
      if (gri.batchId && !batchUnitCostMap.has(gri.batchId)) {
        batchUnitCostMap.set(gri.batchId, gri.unitPrice);
      }
    }

    const dailyMap = new Map<
      string,
      {
        date: string;
        invoiceCount: number;
        itemQuantity: number;
        revenue: Prisma.Decimal;
        cogs: Prisma.Decimal;
      }
    >();

    let totalRevenue = new Prisma.Decimal(0);
    let totalCogs = new Prisma.Decimal(0);
    let totalCompletedInvoices = 0;

    for (const inv of completedInvoices) {
      if (!inv.completedAt) continue;
      const vnDate = this.toVnDateString(inv.completedAt);
      if (from && vnDate < from) continue;
      if (to && vnDate > to) continue;

      totalCompletedInvoices += 1;
      totalRevenue = totalRevenue.add(inv.totalAmount);

      let invoiceCogs = new Prisma.Decimal(0);
      let qtySum = 0;

      for (const it of inv.items) {
        qtySum += it.quantity;
        const sellPrice = new Prisma.Decimal(it.unitPrice ?? 0);
        const fallbackCost = it.medicine?.costPrice ?? new Prisma.Decimal(0);

        const resolveEffectiveUnitCost = (
          rawCost: Prisma.Decimal | undefined,
        ): Prisma.Decimal => {
          const candidate = rawCost ?? fallbackCost;
          // 1. Nếu đơn giá nhập lô cũ đang lưu theo Hộp/Lốc (lớn hơn cả giá bán lẻ 1 đơn vị cơ sở)
          // trong khi giá vốn chuẩn theo đơn vị cơ sở <= giá bán lẻ: dùng giá vốn đơn vị cơ sở
          if (
            candidate.gt(sellPrice) &&
            fallbackCost.gt(0) &&
            fallbackCost.lte(sellPrice)
          ) {
            return fallbackCost;
          }
          // 2. Nếu vẫn lớn hơn giá bán (dữ liệu lịch sử lệch đơn vị quy đổi), ước tính giá vốn = 75% giá bán
          if (candidate.gt(sellPrice) && sellPrice.gt(0)) {
            return sellPrice.mul('0.75').toDecimalPlaces(0);
          }
          // 3. Nếu dòng hóa đơn lịch sử bán theo Hộp (sellPrice >= 8 lần giá vốn 1 viên lẻ)
          if (fallbackCost.gt(0) && sellPrice.gte(fallbackCost.mul(8))) {
            if (
              rawCost &&
              rawCost.gt(fallbackCost.mul(4)) &&
              rawCost.lte(sellPrice)
            ) {
              return rawCost;
            }
            return sellPrice.mul('0.70').toDecimalPlaces(0);
          }
          return candidate;
        };

        if (it.allocations && it.allocations.length > 0) {
          for (const alloc of it.allocations) {
            const unitCost = resolveEffectiveUnitCost(
              batchUnitCostMap.get(alloc.batchId),
            );
            invoiceCogs = invoiceCogs.add(unitCost.mul(alloc.quantity));
          }
        } else {
          const unitCost = resolveEffectiveUnitCost(undefined);
          invoiceCogs = invoiceCogs.add(unitCost.mul(it.quantity));
        }
      }

      totalCogs = totalCogs.add(invoiceCogs);

      const entry = dailyMap.get(vnDate) ?? {
        date: vnDate,
        invoiceCount: 0,
        itemQuantity: 0,
        revenue: new Prisma.Decimal(0),
        cogs: new Prisma.Decimal(0),
      };
      entry.invoiceCount += 1;
      entry.itemQuantity += qtySum;
      entry.revenue = entry.revenue.add(inv.totalAmount);
      entry.cogs = entry.cogs.add(invoiceCogs);
      dailyMap.set(vnDate, entry);
    }

    const allCounts = await this.prisma.invoice.groupBy({
      by: ['status'],
      _count: { id: true },
    });

    const draftCount =
      allCounts.find((c) => c.status === 'NHAP')?._count.id ?? 0;
    const cancelledCount =
      allCounts.find((c) => c.status === 'DA_HUY')?._count.id ?? 0;

    const grossProfit = totalRevenue.sub(totalCogs);

    const daily = Array.from(dailyMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((d) => ({
        date: d.date,
        invoiceCount: d.invoiceCount,
        itemQuantity: d.itemQuantity,
        revenue: d.revenue.toFixed(0),
        cogs: d.cogs.toFixed(0),
        grossProfit: d.revenue.sub(d.cogs).toFixed(0),
      }));

    return {
      data: {
        timezone: 'Asia/Ho_Chi_Minh',
        totalRevenue: totalRevenue.toFixed(0),
        totalCogs: totalCogs.toFixed(0),
        grossProfit: grossProfit.toFixed(0),
        completedInvoiceCount: totalCompletedInvoices,
        draftInvoiceCount: draftCount,
        cancelledInvoiceCount: cancelledCount,
        daily,
      },
    };
  }

  async getTopMedicines(from?: string, to?: string) {
    const completedInvoices = await this.prisma.invoice.findMany({
      where: {
        status: 'HOAN_TAT',
        completedAt: { not: null },
      },
      include: {
        items: {
          include: {
            medicine: true,
          },
        },
      },
    });

    const medMap = new Map<
      number,
      {
        medicineId: number;
        name: string;
        activeIngredient: string | null;
        unit: string;
        requiresPrescription: boolean;
        quantitySold: number;
        revenue: Prisma.Decimal;
        invoiceCount: number;
      }
    >();

    for (const inv of completedInvoices) {
      if (!inv.completedAt) continue;
      const vnDate = this.toVnDateString(inv.completedAt);
      if (from && vnDate < from) continue;
      if (to && vnDate > to) continue;

      for (const item of inv.items) {
        const current = medMap.get(item.medicineId) ?? {
          medicineId: item.medicineId,
          name: item.medicine.name,
          activeIngredient: item.medicine.activeIngredient,
          unit: item.medicine.unit,
          requiresPrescription: item.medicine.requiresPrescription,
          quantitySold: 0,
          revenue: new Prisma.Decimal(0),
          invoiceCount: 0,
        };
        current.quantitySold += item.quantity;
        current.revenue = current.revenue.add(item.unitPrice.mul(item.quantity));
        current.invoiceCount += 1;
        medMap.set(item.medicineId, current);
      }
    }

    const list = Array.from(medMap.values())
      .sort((a, b) => b.quantitySold - a.quantitySold)
      .map((m) => ({
        ...m,
        revenue: m.revenue.toFixed(0),
      }));

    return { data: list };
  }

  async getInventoryReport(from?: string, to?: string) {
    const today = this.getTodayStart();

    const [medicines, allConfirmedReceipts, allConfirmedInvoices, allApprovedStocktakes] =
      await Promise.all([
        this.prisma.medicine.findMany({
          include: { batches: true },
          orderBy: { id: 'asc' },
        }),
        this.prisma.goodsReceipt.findMany({
          where: { status: 'HOAN_TAT' },
          include: { items: true },
        }),
        this.prisma.invoice.findMany({
          where: { status: 'HOAN_TAT' },
          include: { items: true },
        }),
        this.prisma.stocktake.findMany({
          where: { status: 'DA_DUYET' },
          include: {
            items: {
              include: { batch: true },
            },
          },
        }),
      ]);

    const confirmedReceipts = allConfirmedReceipts.filter((gr) => {
      const vnDate = this.toVnDateString(gr.completedAt ?? gr.createdAt);
      if (from && vnDate < from) return false;
      if (to && vnDate > to) return false;
      return true;
    });

    const confirmedInvoices = allConfirmedInvoices.filter((inv) => {
      const vnDate = this.toVnDateString(inv.completedAt ?? inv.createdAt);
      if (from && vnDate < from) return false;
      if (to && vnDate > to) return false;
      return true;
    });

    const approvedStocktakes = allApprovedStocktakes.filter((st) => {
      const vnDate = this.toVnDateString(st.completedAt ?? st.createdAt);
      if (from && vnDate < from) return false;
      if (to && vnDate > to) return false;
      return true;
    });

    const importedByMed = new Map<number, number>();
    let totalImportCost = new Prisma.Decimal(0);
    for (const gr of confirmedReceipts) {
      totalImportCost = totalImportCost.add(gr.totalAmount);
      for (const it of gr.items) {
        importedByMed.set(
          it.medicineId,
          (importedByMed.get(it.medicineId) ?? 0) + it.quantity,
        );
      }
    }

    const exportedByMed = new Map<number, number>();
    for (const inv of confirmedInvoices) {
      for (const it of inv.items) {
        exportedByMed.set(
          it.medicineId,
          (exportedByMed.get(it.medicineId) ?? 0) + it.quantity,
        );
      }
    }

    const adjustedByMed = new Map<number, number>();
    for (const st of approvedStocktakes) {
      for (const it of st.items) {
        const diff = it.actualQuantity - it.systemQuantity;
        const medId = it.batch.medicineId;
        adjustedByMed.set(medId, (adjustedByMed.get(medId) ?? 0) + diff);
      }
    }

    // Tính biến động phát sinh SAU ngày `to` (nếu có lọc `to`) để suy ngược chính xác Tồn cuối kỳ và Tồn đầu kỳ
    const postPeriodNetByMed = new Map<number, number>();
    if (to) {
      for (const gr of allConfirmedReceipts) {
        const vnDate = this.toVnDateString(gr.completedAt ?? gr.createdAt);
        if (vnDate > to) {
          for (const it of gr.items) {
            postPeriodNetByMed.set(
              it.medicineId,
              (postPeriodNetByMed.get(it.medicineId) ?? 0) + it.quantity,
            );
          }
        }
      }
      for (const inv of allConfirmedInvoices) {
        const vnDate = this.toVnDateString(inv.completedAt ?? inv.createdAt);
        if (vnDate > to) {
          for (const it of inv.items) {
            postPeriodNetByMed.set(
              it.medicineId,
              (postPeriodNetByMed.get(it.medicineId) ?? 0) - it.quantity,
            );
          }
        }
      }
      for (const st of allApprovedStocktakes) {
        const vnDate = this.toVnDateString(st.completedAt ?? st.createdAt);
        if (vnDate > to) {
          for (const it of st.items) {
            const diff = it.actualQuantity - it.systemQuantity;
            const medId = it.batch.medicineId;
            postPeriodNetByMed.set(
              medId,
              (postPeriodNetByMed.get(medId) ?? 0) + diff,
            );
          }
        }
      }
    }

    const rows = medicines.map((med) => {
      const sellableStock = med.batches
        .filter((b) => b.expiryDate >= today && b.stockQuantity > 0)
        .reduce((s, b) => s + b.stockQuantity, 0);
      const expiredStock = med.batches
        .filter((b) => b.expiryDate < today && b.stockQuantity > 0)
        .reduce((s, b) => s + b.stockQuantity, 0);
      const totalPhysicalStock = sellableStock + expiredStock;

      const importedQuantity = importedByMed.get(med.id) ?? 0;
      const exportedQuantity = exportedByMed.get(med.id) ?? 0;
      const stocktakeAdjustment = adjustedByMed.get(med.id) ?? 0;

      const postNet = postPeriodNetByMed.get(med.id) ?? 0;
      const closingStock = totalPhysicalStock - postNet;
      const periodNet = importedQuantity - exportedQuantity + stocktakeAdjustment;
      const openingStock = closingStock - periodNet;

      return {
        medicineId: med.id,
        name: med.name,
        unit: med.unit,
        requiresPrescription: med.requiresPrescription,
        warningThreshold: med.warningThreshold,
        openingStock,
        importedQuantity,
        exportedQuantity,
        stocktakeAdjustment,
        closingStock,
        sellableStock,
        expiredStock,
        totalPhysicalStock,
        isLowStock: sellableStock <= med.warningThreshold,
      };
    });

    return {
      data: {
        totalImportValue: totalImportCost.toFixed(0),
        confirmedReceiptCount: confirmedReceipts.length,
        approvedStocktakeCount: approvedStocktakes.length,
        rows,
      },
    };
  }
}
