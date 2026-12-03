import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { seedDatabaseSnapshot } from './seed-snapshot.js';

const SEQUENCE_TABLES: ReadonlyArray<{ table: string; column: string }> = [
  { table: 'nhan_vien', column: 'ma_nv' },
  { table: 'tai_khoan', column: 'ma_tk' },
  { table: 'vai_tro', column: 'ma_vai_tro' },
  { table: 'thuoc', column: 'ma_thuoc' },
  { table: 'lo_thuoc', column: 'ma_lo' },
  { table: 'nha_cung_cap', column: 'ma_ncc' },
  { table: 'phieu_nhap', column: 'ma_pn' },
  { table: 'ct_phieu_nhap', column: 'ma_ct_nhap' },
  { table: 'khach_hang', column: 'ma_kh' },
  { table: 'don_thuoc', column: 'ma_don' },
  { table: 'ct_don_thuoc', column: 'ma_ct_don' },
  { table: 'hoa_don', column: 'ma_hd' },
  { table: 'ct_hoa_don', column: 'ma_ct_ban' },
  { table: 'ct_xuat_lo', column: 'ma_ct_xuat' },
  { table: 'phieu_kiem_ke', column: 'ma_kk' },
  { table: 'ct_kiem_ke', column: 'ma_ct_kk' },
];

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.syncPostgresSequences();
    if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
      await this.ensureSeedSnapshotIfNeeded();
    }
  }

  private async ensureSeedSnapshotIfNeeded() {
    try {
      const [medCount, batchCount, completedInvoiceCount] = await Promise.all([
        this.medicine.count(),
        this.medicineBatch.count(),
        this.invoice.count({ where: { status: 'HOAN_TAT' } }),
      ]);
      if (medCount < 28 || batchCount < 35 || completedInvoiceCount < 20) {
        this.logger.log(
          `Phát hiện CSDL chưa đủ dữ liệu hiện có (thuốc: ${medCount}/28, lô: ${batchCount}/35, HĐ hoàn tất: ${completedInvoiceCount}/20). Đang tự động đồng bộ...`,
        );
        await seedDatabaseSnapshot(this);
        this.logger.log('Đã tự động đồng bộ đầy đủ 28 thuốc, 35 lô và 20 lịch sử hóa đơn.');
      }
    } catch (error) {
      this.logger.warn(
        `Không thể tự động kiểm tra/đồng bộ seed snapshot: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async syncPostgresSequences(targetTable?: string) {
    try {
      const targets = targetTable
        ? SEQUENCE_TABLES.filter((t) => t.table === targetTable)
        : SEQUENCE_TABLES;
      if (targets.length === 0) return;

      const exprs = targets.map(
        ({ table, column }) =>
          `setval(pg_get_serial_sequence('${table}', '${column}'), COALESCE((SELECT MAX(${column}) FROM ${table}), 1), (SELECT COUNT(*) > 0 FROM ${table}))`,
      );
      await this.$executeRawUnsafe(`SELECT ${exprs.join(', ')};`);
    } catch {
      // Ignore if DB is not reachable during build/test
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Chạy transaction ở mức cô lập Serializable với cơ chế retry có giới hạn (BR16, D14)
   * Phục vụ cho: Xác nhận nhập kho, Xác nhận bán hàng và Duyệt kiểm kê.
   */
  async runInSerializableTx<T>(
    action: (tx: Prisma.TransactionClient) => Promise<T>,
    maxRetries = 3,
    delayMs = 50,
  ): Promise<T> {
    let attempts = 0;

    while (attempts < maxRetries) {
      try {
        attempts++;
        return await this.$transaction(
          async (tx) => {
            return await action(tx);
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            timeout: 10000,
          },
        );
      } catch (error: any) {
        // Mã P2034 của Prisma: "Transaction failed due to a write conflict or a deadlock."
        // Hoặc lỗi PostgreSQL 40001: "could not serialize access due to read/write dependencies among transactions"
        const isSerializationConflict =
          error?.code === 'P2034' ||
          (error?.message && error.message.includes('40001')) ||
          (error?.message && error.message.includes('could not serialize access'));

        if (isSerializationConflict && attempts < maxRetries) {
          this.logger.warn(
            `Xung đột serialization tại lần thử thứ ${attempts}/${maxRetries}. Đang retry sau ${delayMs}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs * attempts));
          continue;
        }

        throw error;
      }
    }

    throw new Error(`Đã vượt quá số lần thử lại (${maxRetries}) do xung đột giao dịch.`);
  }
}

