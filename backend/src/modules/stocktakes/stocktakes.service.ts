import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface StocktakeItemPayload {
  batchId?: number;
  lotId?: number;
  actualQuantity: number;
  reason?: string | null;
}

export interface CreateStocktakePayload {
  items: StocktakeItemPayload[];
}

export interface UpdateStocktakePayload {
  items: StocktakeItemPayload[];
  refreshSnapshot?: boolean;
}

export interface ApproveStocktakePayload {
  items?: StocktakeItemPayload[];
  refreshSnapshot?: boolean;
}

@Injectable()
export class StocktakesService {
  constructor(private readonly prisma: PrismaService) {}

  private formatStocktake(st: {
    id: number;
    createdById: number;
    approvedById: number | null;
    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
    status: string;
    creator: { id: number; fullName: string };
    approver: { id: number; fullName: string } | null;
    items: Array<{
      id: number;
      stocktakeId: number;
      batchId: number;
      systemQuantity: number;
      recordedVersion: bigint;
      recordedAt: Date;
      actualQuantity: number;
      reason: string | null;
      batch: {
        id: number;
        medicineId: number;
        batchNumber: string;
        expiryDate: Date;
        stockQuantity: number;
        version: bigint;
        medicine: { id: number; name: string; unit: string; dosage: string | null };
      };
    }>;
  }) {
    return {
      id: st.id,
      createdById: st.createdById,
      approvedById: st.approvedById,
      createdAt: st.createdAt.toISOString(),
      updatedAt: st.updatedAt.toISOString(),
      completedAt: st.completedAt ? st.completedAt.toISOString() : null,
      status: st.status as 'NHAP' | 'CHO_DUYET' | 'DA_DUYET' | 'KIEM_TRA_LAI',
      creator: st.creator,
      approver: st.approver,
      items: st.items.map((item) => {
        const currentVersion = Number(item.batch.version);
        const recVersion = Number(item.recordedVersion);
        const isStale =
          st.status !== 'DA_DUYET' && currentVersion !== recVersion;
        return {
          id: item.id,
          stocktakeId: item.stocktakeId,
          batchId: item.batchId,
          systemQuantity: item.systemQuantity,
          recordedVersion: recVersion,
          recordedAt: item.recordedAt.toISOString(),
          actualQuantity: item.actualQuantity,
          discrepancy: item.actualQuantity - item.systemQuantity,
          reason: item.reason,
          isStale,
          batch: {
            id: item.batch.id,
            medicineId: item.batch.medicineId,
            batchNumber: item.batch.batchNumber,
            expiryDate: item.batch.expiryDate.toISOString().slice(0, 10),
            currentStockQuantity: item.batch.stockQuantity,
            currentVersion,
            medicine: item.batch.medicine,
          },
        };
      }),
    };
  }

  private get includeRelations() {
    return {
      creator: { select: { id: true, fullName: true } },
      approver: { select: { id: true, fullName: true } },
      items: {
        include: {
          batch: {
            include: {
              medicine: {
                select: { id: true, name: true, unit: true, dosage: true },
              },
            },
          },
        },
        orderBy: { id: 'asc' as const },
      },
    };
  }

  async findAll(status?: string) {
    const list = await this.prisma.stocktake.findMany({
      where: status ? { status } : undefined,
      include: this.includeRelations,
      orderBy: [{ id: 'desc' }],
    });

    return {
      data: list.map((s) => this.formatStocktake(s)),
      meta: { total: list.length },
    };
  }

  async findOne(id: number) {
    const st = await this.prisma.stocktake.findUnique({
      where: { id },
      include: this.includeRelations,
    });
    if (!st) {
      throw new NotFoundException(`Không tìm thấy phiếu kiểm kê #${id}.`);
    }
    return { data: this.formatStocktake(st) };
  }

  async create(createdById: number, payload: CreateStocktakePayload) {
    const rawItems = payload.items ?? [];
    if (rawItems.length === 0) {
      throw new BadRequestException('Phiếu kiểm kê phải chọn ít nhất 1 lô thuốc.');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const preparedItems: Array<{
        batchId: number;
        systemQuantity: number;
        recordedVersion: bigint;
        recordedAt: Date;
        actualQuantity: number;
        reason: string | null;
      }> = [];

      const seenBatches = new Set<number>();
      for (const raw of rawItems) {
        const batchId = Number(raw.batchId ?? raw.lotId);
        if (!batchId || seenBatches.has(batchId)) {
          throw new BadRequestException('Danh sách lô kiểm kê không hợp lệ hoặc bị trùng.');
        }
        seenBatches.add(batchId);

        const actualQty = Number(raw.actualQuantity);
        if (!Number.isInteger(actualQty) || actualQty < 0) {
          throw new BadRequestException('Số lượng thực tế phải là số nguyên từ 0 trở lên.');
        }

        const batch = await tx.medicineBatch.findUnique({
          where: { id: batchId },
        });
        if (!batch) {
          throw new NotFoundException(`Không tìm thấy lô thuốc #${batchId}.`);
        }

        const reason = raw.reason?.trim() || null;
        if (actualQty !== batch.stockQuantity && !reason) {
          throw new BadRequestException(
            `Lô ${batch.batchNumber} có chênh lệch (${actualQty} so với ${batch.stockQuantity}), bắt buộc nhập lý do.`,
          );
        }

        preparedItems.push({
          batchId,
          systemQuantity: batch.stockQuantity,
          recordedVersion: batch.version,
          recordedAt: new Date(),
          actualQuantity: actualQty,
          reason,
        });
      }

      return tx.stocktake.create({
        data: {
          createdById,
          status: 'NHAP',
          items: {
            create: preparedItems,
          },
        },
        include: this.includeRelations,
      });
    });

    return { data: this.formatStocktake(created) };
  }

  async update(id: number, payload: UpdateStocktakePayload) {
    const existing = await this.prisma.stocktake.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy phiếu kiểm kê #${id}.`);
    }
    if (
      existing.status !== 'NHAP' &&
      existing.status !== 'KIEM_TRA_LAI' &&
      existing.status !== 'CHO_DUYET'
    ) {
      throw new ConflictException(
        `Không thể sửa phiếu kiểm kê đã khóa sổ (hiện tại: ${existing.status}).`,
      );
    }

    const rawItems = payload.items ?? [];
    if (rawItems.length === 0) {
      throw new BadRequestException('Phiếu kiểm kê phải có ít nhất 1 lô thuốc.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.stocktakeItem.deleteMany({ where: { stocktakeId: id } });

      const preparedItems: Array<{
        batchId: number;
        systemQuantity: number;
        recordedVersion: bigint;
        recordedAt: Date;
        actualQuantity: number;
        reason: string | null;
      }> = [];

      for (const raw of rawItems) {
        const batchId = Number(raw.batchId ?? raw.lotId);
        const actualQty = Number(raw.actualQuantity);
        if (!Number.isInteger(actualQty) || actualQty < 0) {
          throw new BadRequestException('Số lượng thực tế phải từ 0 trở lên.');
        }
        const batch = await tx.medicineBatch.findUnique({
          where: { id: batchId },
        });
        if (!batch) {
          throw new NotFoundException(`Không tìm thấy lô thuốc #${batchId}.`);
        }

        const reason = raw.reason?.trim() || null;
        if (actualQty !== batch.stockQuantity && !reason) {
          throw new BadRequestException(
            `Lô ${batch.batchNumber} có chênh lệch nên bắt buộc nhập lý do.`,
          );
        }

        preparedItems.push({
          batchId,
          systemQuantity: batch.stockQuantity,
          recordedVersion: batch.version,
          recordedAt: new Date(),
          actualQuantity: actualQty,
          reason,
        });
      }

      return tx.stocktake.update({
        where: { id },
        data: {
          status: 'NHAP',
          items: { create: preparedItems },
        },
        include: this.includeRelations,
      });
    });

    return { data: this.formatStocktake(updated) };
  }

  async submit(id: number) {
    const existing = await this.prisma.stocktake.findUnique({
      where: { id },
      include: { items: { include: { batch: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy phiếu kiểm kê #${id}.`);
    }
    if (existing.status === 'CHO_DUYET') {
      return this.findOne(id);
    }
    if (existing.status !== 'NHAP' && existing.status !== 'KIEM_TRA_LAI') {
      throw new ConflictException(
        `Chỉ có thể gửi duyệt phiếu đang ở trạng thái NHAP hoặc KIEM_TRA_LAI (hiện tại: ${existing.status}).`,
      );
    }
    if (existing.items.length === 0) {
      throw new BadRequestException(
        'Phiếu kiểm kê phải có ít nhất 1 dòng trước khi gửi duyệt.',
      );
    }

    for (const item of existing.items) {
      if (item.actualQuantity !== item.systemQuantity && !item.reason?.trim()) {
        throw new BadRequestException(
          `Lô ${item.batch.batchNumber} có chênh lệch nhưng thiếu lý do.`,
        );
      }
    }

    const updated = await this.prisma.stocktake.update({
      where: { id },
      data: { status: 'CHO_DUYET' },
      include: this.includeRelations,
    });

    return { data: this.formatStocktake(updated) };
  }

  async approve(
    id: number,
    approvedById: number,
    payload?: ApproveStocktakePayload,
  ) {
    // BR14, BR16, BR18, D15: Kiểm tra version_ghi_nhan trong transaction Serializable.
    // Khi Quản lý phê duyệt trực tiếp kèm bảng số đếm đã rà soát (payload.items),
    // hệ thống cập nhật snapshot hiện tại và cân bằng kho ngay trong 1 bước.
    let becameStale = false;
    let staleBatchNumbers: string[] = [];

    const result = await this.prisma.runInSerializableTx(async (tx) => {
      const st = await tx.stocktake.findUnique({
        where: { id },
        include: this.includeRelations,
      });
      if (!st) {
        throw new NotFoundException(`Không tìm thấy phiếu kiểm kê #${id}.`);
      }

      // BR09: Idempotency
      if (st.status === 'DA_DUYET') {
        return st;
      }

      if (
        st.status !== 'CHO_DUYET' &&
        st.status !== 'NHAP' &&
        st.status !== 'KIEM_TRA_LAI'
      ) {
        throw new ConflictException(
          `Không thể duyệt phiếu ở trạng thái ${st.status}.`,
        );
      }

      // Trường hợp Quản lý phê duyệt trực tiếp từ màn hình chi tiết (truyền kèm items đã rà soát)
      if (payload?.items && payload.items.length > 0) {
        const preparedItems: Array<{
          batchId: number;
          systemQuantity: number;
          recordedVersion: bigint;
          recordedAt: Date;
          actualQuantity: number;
          reason: string | null;
        }> = [];

        const seenBatches = new Set<number>();
        for (const raw of payload.items) {
          const batchId = Number(raw.batchId ?? raw.lotId);
          if (!batchId || seenBatches.has(batchId)) {
            throw new BadRequestException(
              'Danh sách lô kiểm kê không hợp lệ hoặc bị trùng.',
            );
          }
          seenBatches.add(batchId);

          const actualQty = Number(raw.actualQuantity);
          if (!Number.isInteger(actualQty) || actualQty < 0) {
            throw new BadRequestException(
              'Số lượng thực tế phải là số nguyên từ 0 trở lên.',
            );
          }

          const currentBatch = await tx.medicineBatch.findUnique({
            where: { id: batchId },
          });
          if (!currentBatch) {
            throw new NotFoundException(`Không tìm thấy lô thuốc #${batchId}.`);
          }

          const reason = raw.reason?.trim() || null;
          if (actualQty !== currentBatch.stockQuantity && !reason) {
            throw new BadRequestException(
              `Lô ${currentBatch.batchNumber} có chênh lệch (${actualQty} so với tồn hiện tại ${currentBatch.stockQuantity}), bắt buộc nhập lý do.`,
            );
          }

          preparedItems.push({
            batchId,
            systemQuantity: currentBatch.stockQuantity,
            recordedVersion: currentBatch.version,
            recordedAt: new Date(),
            actualQuantity: actualQty,
            reason,
          });
        }

        await tx.stocktakeItem.deleteMany({ where: { stocktakeId: id } });

        for (const item of preparedItems) {
          await tx.medicineBatch.update({
            where: { id: item.batchId },
            data: {
              stockQuantity: item.actualQuantity,
              version: { increment: 1n },
            },
          });
        }

        return tx.stocktake.update({
          where: { id },
          data: {
            status: 'DA_DUYET',
            approvedById,
            completedAt: new Date(),
            items: { create: preparedItems },
          },
          include: this.includeRelations,
        });
      }

      staleBatchNumbers = [];
      for (const item of st.items) {
        const currentBatch = await tx.medicineBatch.findUniqueOrThrow({
          where: { id: item.batchId },
        });
        if (currentBatch.version !== item.recordedVersion) {
          staleBatchNumbers.push(currentBatch.batchNumber);
        }
      }

      if (staleBatchNumbers.length > 0 && !payload?.refreshSnapshot) {
        becameStale = true;
        return tx.stocktake.update({
          where: { id },
          data: { status: 'KIEM_TRA_LAI' },
          include: this.includeRelations,
        });
      }

      for (const item of st.items) {
        await tx.medicineBatch.update({
          where: { id: item.batchId },
          data: {
            stockQuantity: item.actualQuantity,
            version: { increment: 1n },
          },
        });
      }

      return tx.stocktake.update({
        where: { id },
        data: {
          status: 'DA_DUYET',
          approvedById,
          completedAt: new Date(),
        },
        include: this.includeRelations,
      });
    });

    if (becameStale) {
      throw new ConflictException({
        code: 'STOCKTAKE_STALE',
        message: `Tồn kho của lô [${staleBatchNumbers.join(', ')}] đã thay đổi sau thời điểm ghi nhận kiểm kê. Phiếu đã tự động chuyển sang trạng thái Kiểm tra lại để rà soát lại.`,
      });
    }

    return { data: this.formatStocktake(result) };
  }

  async requestRecheck(id: number) {
    const existing = await this.prisma.stocktake.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy phiếu kiểm kê #${id}.`);
    }
    if (existing.status !== 'CHO_DUYET') {
      throw new ConflictException(
        'Chỉ có thể yêu cầu kiểm tra lại đối với phiếu đang CHO_DUYET.',
      );
    }

    const updated = await this.prisma.stocktake.update({
      where: { id },
      data: { status: 'KIEM_TRA_LAI' },
      include: this.includeRelations,
    });

    return { data: this.formatStocktake(updated) };
  }
}
