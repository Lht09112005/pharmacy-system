import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface PrescriptionItemPayload {
  medicineId?: number | null;
  medicineNameOnRx: string;
  dosageOnRx?: string | null;
  unitOnRx: string;
  prescribedQuantity: number;
  instruction?: string | null;
}

export interface CreatePrescriptionPayload {
  prescriptionDate: string;
  prescriberName: string;
  patientName: string;
  buyerName?: string | null;
  imageUrl?: string | null;
  autoReview?: boolean;
  items: PrescriptionItemPayload[];
}

export interface UpdatePrescriptionPayload {
  prescriptionDate?: string;
  prescriberName?: string;
  patientName?: string;
  buyerName?: string | null;
  imageUrl?: string | null;
  items?: PrescriptionItemPayload[];
}

@Injectable()
export class PrescriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  private get includeRelations() {
    return {
      reviewedByStaff: { select: { id: true, fullName: true } },
      items: {
        include: {
          medicine: {
            select: {
              id: true,
              name: true,
              unit: true,
              dosage: true,
              price: true,
              requiresPrescription: true,
            },
          },
        },
        orderBy: { id: 'asc' as const },
      },
      invoices: {
        select: {
          id: true,
          status: true,
          totalAmount: true,
          createdAt: true,
          completedAt: true,
        },
        orderBy: { id: 'desc' as const },
      },
    };
  }

  private formatPrescription(rx: {
    id: number;
    prescriptionDate: Date;
    prescriberName: string;
    patientName: string;
    buyerName: string | null;
    imageUrl: string | null;
    reviewedByStaffId: number | null;
    reviewedAt: Date | null;
    reviewedByStaff: { id: number; fullName: string } | null;
    items: Array<{
      id: number;
      prescriptionId: number;
      medicineId: number | null;
      medicineNameOnRx: string;
      dosageOnRx: string | null;
      unitOnRx: string;
      prescribedQuantity: number;
      instruction: string | null;
      medicine: {
        id: number;
        name: string;
        unit: string;
        dosage: string | null;
      } | null;
    }>;
    invoices: Array<{
      id: number;
      status: string;
    }>;
  }) {
    const activeInvoice = rx.invoices.find((inv) => inv.status !== 'DA_HUY');
    return {
      id: rx.id,
      prescriptionDate: rx.prescriptionDate.toISOString().slice(0, 10),
      prescriberName: rx.prescriberName,
      patientName: rx.patientName,
      buyerName: rx.buyerName,
      imageUrl: rx.imageUrl,
      reviewedByStaffId: rx.reviewedByStaffId,
      reviewedAt: rx.reviewedAt ? rx.reviewedAt.toISOString() : null,
      reviewedByStaff: rx.reviewedByStaff,
      isReviewed: Boolean(rx.reviewedByStaffId && rx.reviewedAt),
      activeInvoiceId: activeInvoice ? activeInvoice.id : null,
      activeInvoiceStatus: activeInvoice ? activeInvoice.status : null,
      canUseForSale:
        Boolean(rx.reviewedByStaffId && rx.reviewedAt) && !activeInvoice,
      items: rx.items.map((item) => ({
        id: item.id,
        prescriptionId: item.prescriptionId,
        medicineId: item.medicineId,
        medicineNameOnRx: item.medicineNameOnRx,
        dosageOnRx: item.dosageOnRx,
        unitOnRx: item.unitOnRx,
        prescribedQuantity: item.prescribedQuantity,
        instruction: item.instruction,
        medicine: item.medicine,
      })),
    };
  }

  private normalizeItems(items: PrescriptionItemPayload[]) {
    if (!items || items.length === 0) {
      throw new BadRequestException(
        'Đơn thuốc phải có ít nhất 1 dòng thuốc kê đơn (ct_don_thuoc).',
      );
    }
    return items.map((item, idx) => {
      if (!item.medicineNameOnRx?.trim() || !item.unitOnRx?.trim()) {
        throw new BadRequestException(
          `Dòng đơn #${idx + 1}: tên thuốc trên đơn và đơn vị trên đơn là bắt buộc.`,
        );
      }
      const qty = Number(item.prescribedQuantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new BadRequestException(
          `Dòng đơn #${idx + 1}: số lượng kê (so_luong_ke) phải > 0 (BR15).`,
        );
      }
      return {
        medicineId: item.medicineId ? Number(item.medicineId) : null,
        medicineNameOnRx: item.medicineNameOnRx.trim(),
        dosageOnRx: item.dosageOnRx?.trim() || null,
        unitOnRx: item.unitOnRx.trim(),
        prescribedQuantity: qty,
        instruction: item.instruction?.trim() || null,
      };
    });
  }

  async findAll(search?: string) {
    const list = await this.prisma.prescription.findMany({
      where: search
        ? {
            OR: [
              { patientName: { contains: search, mode: 'insensitive' } },
              { prescriberName: { contains: search, mode: 'insensitive' } },
              { buyerName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: this.includeRelations,
      orderBy: { id: 'desc' },
    });

    const validList = list.filter((rx) => {
      // Nếu là đơn kê tự động tại quầy (không có ảnh đơn bác sĩ ngoài) mà mọi hóa đơn gắn kèm đều đã bị hủy thì không hiển thị trong lịch sử
      if (
        !rx.imageUrl &&
        rx.invoices.length > 0 &&
        rx.invoices.every((inv) => inv.status === 'DA_HUY')
      ) {
        return false;
      }
      return true;
    });

    return {
      data: validList.map((rx) => this.formatPrescription(rx)),
      meta: { total: validList.length },
    };
  }

  async findOne(id: number) {
    const rx = await this.prisma.prescription.findUnique({
      where: { id },
      include: this.includeRelations,
    });
    if (!rx) {
      throw new NotFoundException(`Không tìm thấy đơn thuốc #${id}.`);
    }
    return { data: this.formatPrescription(rx) };
  }

  async create(payload: CreatePrescriptionPayload, staffId?: number) {
    if (
      !payload.prescriptionDate?.trim() ||
      !payload.prescriberName?.trim() ||
      !payload.patientName?.trim()
    ) {
      throw new BadRequestException(
        'Ngày kê, người kê đơn và người bệnh là bắt buộc.',
      );
    }

    const rxDate = new Date(`${payload.prescriptionDate.slice(0, 10)}T00:00:00.000Z`);
    if (Number.isNaN(rxDate.getTime())) {
      throw new BadRequestException('Ngày kê đơn không hợp lệ (YYYY-MM-DD).');
    }

    const normalizedItems = this.normalizeItems(payload.items);
    const shouldReviewNow = Boolean(payload.autoReview && staffId);

    const created = await this.prisma.prescription.create({
      data: {
        prescriptionDate: rxDate,
        prescriberName: payload.prescriberName.trim(),
        patientName: payload.patientName.trim(),
        buyerName: payload.buyerName?.trim() || null,
        imageUrl: payload.imageUrl?.trim() || null,
        reviewedByStaffId: shouldReviewNow ? (staffId ?? null) : null,
        reviewedAt: shouldReviewNow ? new Date() : null,
        items: {
          create: normalizedItems,
        },
      },
      include: this.includeRelations,
    });

    return { data: this.formatPrescription(created) };
  }

  async update(id: number, payload: UpdatePrescriptionPayload, _staffId?: number) {
    const existing = await this.prisma.prescription.findUnique({
      where: { id },
      include: { invoices: true },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy đơn thuốc #${id}.`);
    }

    const hasCompletedInvoice = existing.invoices.some(
      (inv) => inv.status === 'HOAN_TAT',
    );
    if (hasCompletedInvoice) {
      throw new ConflictException(
        'Không thể sửa đơn thuốc đã gắn với hóa đơn hoàn tất.',
      );
    }

    const rxDate = payload.prescriptionDate
      ? new Date(`${payload.prescriptionDate.slice(0, 10)}T00:00:00.000Z`)
      : undefined;
    if (rxDate && Number.isNaN(rxDate.getTime())) {
      throw new BadRequestException('Ngày kê đơn không hợp lệ (YYYY-MM-DD).');
    }
    const normalizedItems = payload.items
      ? this.normalizeItems(payload.items)
      : undefined;

    // GPP: Khi sửa nội dung chuyên môn của đơn thuốc (danh mục thuốc/liều kê, bác sĩ kê, ngày kê),
    // bắt buộc reset trạng thái thẩm định về NULL để Dược sĩ kiểm tra và duyệt lại.
    const modifiesClinicalContent =
      normalizedItems !== undefined ||
      (payload.prescriberName !== undefined &&
        payload.prescriberName.trim() !== existing.prescriberName) ||
      (rxDate !== undefined &&
        rxDate.getTime() !== existing.prescriptionDate.getTime());

    const updated = await this.prisma.$transaction(async (tx) => {
      if (normalizedItems) {
        await tx.prescriptionItem.deleteMany({ where: { prescriptionId: id } });
      }
      return tx.prescription.update({
        where: { id },
        data: {
          prescriptionDate: rxDate,
          prescriberName:
            payload.prescriberName !== undefined
              ? payload.prescriberName.trim()
              : undefined,
          patientName:
            payload.patientName !== undefined
              ? payload.patientName.trim()
              : undefined,
          buyerName:
            payload.buyerName !== undefined
              ? payload.buyerName?.trim() || null
              : undefined,
          imageUrl:
            payload.imageUrl !== undefined
              ? payload.imageUrl?.trim() || null
              : undefined,
          ...(modifiesClinicalContent
            ? {
                reviewedByStaffId: null,
                reviewedAt: null,
              }
            : {}),
          items: normalizedItems ? { create: normalizedItems } : undefined,
        },
        include: this.includeRelations,
      });
    });

    return { data: this.formatPrescription(updated) };
  }

  async review(id: number, staffId: number) {
    const existing = await this.prisma.prescription.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy đơn thuốc #${id}.`);
    }
    if (existing.items.length === 0) {
      throw new BadRequestException(
        'Đơn thuốc phải có ít nhất 1 dòng thuốc trước khi duyệt kiểm tra chuyên môn.',
      );
    }

    const updated = await this.prisma.prescription.update({
      where: { id },
      data: {
        reviewedByStaffId: staffId,
        reviewedAt: new Date(),
      },
      include: this.includeRelations,
    });

    return { data: this.formatPrescription(updated) };
  }
}
