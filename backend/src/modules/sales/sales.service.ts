import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  extractTreatmentDaysFromInstruction,
  getRequiredRemainingDaysForSale,
  isBatchEligibleForSale,
} from '../../common/gpp-expiry.util.js';

export interface SaleItemPayload {
  medicineId: number;
  quantity: number;
  instruction?: string | null;
  isPrescribed?: boolean;
}

export interface CreateSalePayload {
  customerId?: number | null;
  prescriptionId?: number | null;
  prescribingPharmacistId?: number | null;
  consultationNote?: string | null;
  confirmImmediately?: boolean;
  respectHeldStock?: boolean;
  items: SaleItemPayload[];
}

export interface UpdateSalePayload {
  customerId?: number | null;
  prescriptionId?: number | null;
  prescribingPharmacistId?: number | null;
  consultationNote?: string | null;
  confirmImmediately?: boolean;
  respectHeldStock?: boolean;
  items?: SaleItemPayload[];
}

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  private getTodayStart(): Date {
    const now = new Date();
    const vnDateStr = now.toLocaleDateString('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    return new Date(`${vnDateStr}T00:00:00.000Z`);
  }

  private get includeRelations() {
    return {
      staff: { select: { id: true, fullName: true } },
      customer: { select: { id: true, fullName: true, phone: true } },
      prescription: {
        include: {
          reviewedByStaff: { select: { id: true, fullName: true } },
          items: {
            include: {
              medicine: {
                select: {
                  id: true,
                  name: true,
                  unit: true,
                  dosage: true,
                },
              },
            },
            orderBy: { id: 'asc' as const },
          },
        },
      },
      items: {
        include: {
          medicine: {
            select: {
              id: true,
              name: true,
              unit: true,
              dosage: true,
              requiresPrescription: true,
            },
          },
          allocations: {
            include: {
              batch: {
                select: {
                  id: true,
                  batchNumber: true,
                  expiryDate: true,
                },
              },
            },
            orderBy: { id: 'asc' as const },
          },
        },
        orderBy: { id: 'asc' as const },
      },
    };
  }

  private resolvePrescribingPharmacist(inv: {
    staff: { id: number; fullName: string };
    prescription: {
      prescriberName: string;
      reviewedByStaff: { id: number; fullName: string } | null;
    } | null;
  }): { id: number; fullName: string } | null {
    if (!inv.prescription) {
      return null;
    }
    if (inv.prescription.reviewedByStaff) {
      return inv.prescription.reviewedByStaff;
    }
    const rawName = (inv.prescription.prescriberName || '').trim();
    if (!rawName || /^BS\.?/i.test(rawName)) {
      return inv.staff;
    }
    return {
      id: inv.staff.id,
      fullName: rawName,
    };
  }

  private formatInvoice(inv: {
    id: number;
    staffId: number;
    customerId: number | null;
    prescriptionId: number | null;
    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
    consultationNote: string | null;
    totalAmount: Prisma.Decimal;
    status: string;
    staff: { id: number; fullName: string };
    customer: { id: number; fullName: string; phone: string | null } | null;
    prescription: {
      id: number;
      patientName: string;
      prescriberName: string;
      prescriptionDate: Date;
      reviewedByStaffId: number | null;
      reviewedAt: Date | null;
      reviewedByStaff: { id: number; fullName: string } | null;
      items?: Array<{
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
    } | null;
    items: Array<{
      id: number;
      invoiceId: number;
      medicineId: number;
      quantity: number;
      unitPrice: Prisma.Decimal;
      medicine: {
        id: number;
        name: string;
        unit: string;
        dosage: string | null;
        requiresPrescription: boolean;
      };
      allocations: Array<{
        id: number;
        invoiceItemId: number;
        batchId: number;
        quantity: number;
        batch: {
          id: number;
          batchNumber: string;
          expiryDate: Date;
        };
      }>;
    }>;
  }) {
    const prescribingPharmacist = this.resolvePrescribingPharmacist(inv);

    return {
      id: inv.id,
      staffId: inv.staffId,
      customerId: inv.customerId,
      prescriptionId: inv.prescriptionId,
      createdAt: inv.createdAt.toISOString(),
      updatedAt: inv.updatedAt.toISOString(),
      completedAt: inv.completedAt ? inv.completedAt.toISOString() : null,
      consultationNote: inv.consultationNote,
      totalAmount: inv.totalAmount.toFixed(0),
      status: inv.status as 'NHAP' | 'HOAN_TAT' | 'DA_HUY',
      staff: inv.staff,
      prescribingPharmacist,
      customer: inv.customer,
      prescription: inv.prescription
        ? {
            id: inv.prescription.id,
            patientName: inv.prescription.patientName,
            prescriberName:
              prescribingPharmacist?.fullName ??
              inv.prescription.prescriberName,
            prescriptionDate: inv.prescription.prescriptionDate
              .toISOString()
              .slice(0, 10),
            reviewedByStaffId: inv.prescription.reviewedByStaffId,
            reviewedAt: inv.prescription.reviewedAt
              ? inv.prescription.reviewedAt.toISOString()
              : null,
            reviewedByStaff: prescribingPharmacist,
            items: inv.prescription.items ?? [],
          }
        : null,
      items: inv.items.map((item) => ({
        id: item.id,
        invoiceId: item.invoiceId,
        medicineId: item.medicineId,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toFixed(0),
        lineTotal: item.unitPrice.mul(item.quantity).toFixed(0),
        medicine: item.medicine,
        allocations: item.allocations.map((alloc) => ({
          id: alloc.id,
          invoiceItemId: alloc.invoiceItemId,
          batchId: alloc.batchId,
          quantity: alloc.quantity,
          batchNumber: alloc.batch.batchNumber,
          expiryDate: alloc.batch.expiryDate.toISOString().slice(0, 10),
        })),
      })),
    };
  }

  async findAll(status?: string, search?: string, from?: string, to?: string) {
    const trimmedSearch = search?.trim() ?? '';
    const parsedId = Number(trimmedSearch.replace(/[^0-9]/g, ''));
    const idFilter =
      trimmedSearch && Number.isInteger(parsedId) && parsedId > 0
        ? [{ id: parsedId }]
        : [];

    // Mặc định lịch sử đơn hàng chỉ trả về các đơn thực sự đã mua & hoàn tất (HOAN_TAT).
    // Khi quầy POS truy vấn thanh Đơn chờ thì truyền status = 'NHAP'. Đơn hủy không lưu vào lịch sử.
    const effectiveStatus = status === 'NHAP' ? 'NHAP' : 'HOAN_TAT';

    const list = await this.prisma.invoice.findMany({
      where: {
        status: effectiveStatus,
        ...(trimmedSearch
          ? {
              OR: [
                ...idFilter,
                {
                  customer: {
                    fullName: { contains: trimmedSearch, mode: 'insensitive' },
                  },
                },
                {
                  customer: {
                    phone: { contains: trimmedSearch, mode: 'insensitive' },
                  },
                },
                {
                  staff: {
                    fullName: { contains: trimmedSearch, mode: 'insensitive' },
                  },
                },
                {
                  prescription: {
                    prescriberName: {
                      contains: trimmedSearch,
                      mode: 'insensitive',
                    },
                  },
                },
                {
                  consultationNote: {
                    contains: trimmedSearch,
                    mode: 'insensitive',
                  },
                },
                {
                  items: {
                    some: {
                      medicine: {
                        name: { contains: trimmedSearch, mode: 'insensitive' },
                      },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: this.includeRelations,
      orderBy: [{ id: 'desc' }],
    });

    const filtered = list.filter((inv) => {
      if (!from && !to) return true;
      const refDate = inv.completedAt ?? inv.createdAt;
      const vnDate = refDate.toLocaleDateString('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
      });
      if (from && vnDate < from) return false;
      if (to && vnDate > to) return false;
      return true;
    });

    return {
      data: filtered.map((inv) => this.formatInvoice(inv)),
      meta: { total: filtered.length },
    };
  }

  async findOne(id: number) {
    const inv = await this.prisma.invoice.findUnique({
      where: { id },
      include: this.includeRelations,
    });
    if (!inv) {
      throw new NotFoundException(`Không tìm thấy hóa đơn #${id}.`);
    }
    return { data: this.formatInvoice(inv) };
  }

  private async prepareInvoiceItems(rawItems: SaleItemPayload[]) {
    if (!rawItems || rawItems.length === 0) {
      throw new BadRequestException(
        'Hóa đơn bán hàng phải có ít nhất 1 dòng thuốc.',
      );
    }

    const mergedMap = new Map<
      number,
      {
        quantity: number;
        isPrescribed: boolean;
        instructions: string[];
      }
    >();

    for (const item of rawItems) {
      const medId = Number(item.medicineId);
      const qty = Number(item.quantity);
      if (!medId || !Number.isInteger(qty) || qty <= 0) {
        throw new BadRequestException(
          'Số lượng bán trên mỗi dòng phải là số nguyên lớn hơn 0.',
        );
      }
      const prev = mergedMap.get(medId);
      const nextInstructions = prev ? [...prev.instructions] : [];
      if (item.instruction?.trim()) {
        nextInstructions.push(item.instruction.trim());
      }
      mergedMap.set(medId, {
        quantity: (prev?.quantity ?? 0) + qty,
        isPrescribed: Boolean(prev?.isPrescribed || item.isPrescribed),
        instructions: nextInstructions,
      });
    }

    const medicineIds = Array.from(mergedMap.keys());
    const medicines = await this.prisma.medicine.findMany({
      where: { id: { in: medicineIds } },
    });

    if (medicines.length !== medicineIds.length) {
      throw new NotFoundException(
        'Có thuốc trong giỏ không tồn tại trong CSDL.',
      );
    }

    let totalAmount = new Prisma.Decimal(0);
    const itemsToCreate: Array<{
      medicineId: number;
      quantity: number;
      unitPrice: Prisma.Decimal;
    }> = [];

    const rxItemsToCreate: Array<{
      medicineId: number;
      medicineNameOnRx: string;
      dosageOnRx: string | null;
      unitOnRx: string;
      prescribedQuantity: number;
      instruction: string | null;
    }> = [];

    for (const medId of medicineIds) {
      const med = medicines.find((m) => m.id === medId)!;
      if (!med.isActive) {
        throw new BadRequestException(
          `Thuốc "${med.name}" hiện đã ngừng kinh doanh.`,
        );
      }
      const entry = mergedMap.get(medId)!;
      const unitPrice = med.price;
      totalAmount = totalAmount.add(unitPrice.mul(entry.quantity));
      itemsToCreate.push({
        medicineId: medId,
        quantity: entry.quantity,
        unitPrice,
      });

      if (entry.isPrescribed || med.requiresPrescription) {
        rxItemsToCreate.push({
          medicineId: med.id,
          medicineNameOnRx: med.name,
          dosageOnRx: med.dosage ?? null,
          unitOnRx: med.unit,
          prescribedQuantity: entry.quantity,
          instruction:
            entry.instructions.length > 0
              ? entry.instructions.join(' · ')
              : null,
        });
      }
    }

    return {
      itemsToCreate,
      rxItemsToCreate,
      totalAmount,
      hasPrescribedOrRx: rxItemsToCreate.length > 0,
    };
  }

  private async validatePharmacistStaff(staffId: number) {
    const staff = await this.prisma.staff.findUnique({
      where: { id: staffId },
    });
    if (!staff || !staff.isActive) {
      throw new BadRequestException(
        'Dược sĩ kê đơn được chọn không tồn tại hoặc đã ngừng làm việc.',
      );
    }
    return staff;
  }

  private async resolvePatientName(customerId?: number | null): Promise<string> {
    if (!customerId) {
      return 'Khách mua tại quầy';
    }
    const cust = await this.prisma.customer.findUnique({
      where: { id: Number(customerId) },
    });
    return cust?.fullName ?? 'Khách mua tại quầy';
  }

  private async getHeldQuantityByMedicine(
    tx: Prisma.TransactionClient,
    excludeInvoiceId?: number,
  ): Promise<Map<number, number>> {
    const heldInvoices = await tx.invoice.findMany({
      where: {
        status: 'NHAP',
        ...(excludeInvoiceId !== undefined
          ? { id: { not: excludeInvoiceId } }
          : {}),
      },
      include: {
        items: {
          select: {
            medicineId: true,
            quantity: true,
          },
        },
      },
    });

    const heldMap = new Map<number, number>();
    for (const inv of heldInvoices) {
      for (const it of inv.items ?? []) {
        heldMap.set(
          it.medicineId,
          (heldMap.get(it.medicineId) ?? 0) + Number(it.quantity || 0),
        );
      }
    }
    return heldMap;
  }

  private async assertItemsAgainstHeldDrafts(
    tx: Prisma.TransactionClient,
    items: Array<{ medicineId: number; quantity: number }>,
    excludeInvoiceId?: number,
  ) {
    const today = this.getTodayStart();
    const heldByOtherDrafts = await this.getHeldQuantityByMedicine(
      tx,
      excludeInvoiceId,
    );

    for (const it of items) {
      const med = await tx.medicine.findUnique({
        where: { id: it.medicineId },
      });
      const rawBatches = await tx.medicineBatch.findMany({
        where: {
          medicineId: it.medicineId,
          stockQuantity: { gt: 0 },
          expiryDate: { gte: today },
        },
      });
      const availableBatches = rawBatches.filter((b) =>
        isBatchEligibleForSale(b.expiryDate, today, med ?? {}),
      );
      const totalAvailable = availableBatches.reduce(
        (sum, b) => sum + b.stockQuantity,
        0,
      );
      const heldQty = heldByOtherDrafts.get(it.medicineId) ?? 0;
      const effectiveAvailable = Math.max(0, totalAvailable - heldQty);

      if (effectiveAvailable < it.quantity) {
        const medName = med?.name ?? `Thuốc #${it.medicineId}`;
        const medUnit = med?.unit ?? 'đơn vị';
        const reqDays = getRequiredRemainingDaysForSale(med ?? {});
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message:
            heldQty > 0
              ? `Thuốc "${medName}" hiện chỉ còn ${effectiveAvailable} ${medUnit} có thể bán (Tổng tồn đủ hạn: ${totalAvailable} ${medUnit}, đang tạm giữ ${heldQty} ${medUnit} ở đơn chờ thanh toán).`
              : `Thuốc "${medName}" không đủ tồn khả dụng đạt ngưỡng hạn dùng an toàn >= ${reqDays} ngày (Cần: ${it.quantity} ${medUnit}, Khả dụng: ${totalAvailable} ${medUnit}).`,
        });
      }
    }
  }

  async create(staffId: number, payload: CreateSalePayload) {
    const { itemsToCreate, rxItemsToCreate, totalAmount, hasPrescribedOrRx } =
      await this.prepareInvoiceItems(payload.items ?? []);

    const explicitPrescriptionId = payload.prescriptionId
      ? Number(payload.prescriptionId)
      : null;

    if (explicitPrescriptionId) {
      const rx = await this.prisma.prescription.findUnique({
        where: { id: explicitPrescriptionId },
      });
      if (!rx) {
        throw new NotFoundException(
          `Không tìm thấy đơn thuốc #${explicitPrescriptionId}.`,
        );
      }
      const activeUsingRx = await this.prisma.invoice.findFirst({
        where: {
          prescriptionId: explicitPrescriptionId,
          status: { not: 'DA_HUY' },
        },
      });
      if (activeUsingRx) {
        throw new ConflictException(
          `Đơn kê #${explicitPrescriptionId} đã được gắn với hóa đơn #${activeUsingRx.id}.`,
        );
      }
    }

    const shouldCreateCounterPrescription =
      !explicitPrescriptionId &&
      (hasPrescribedOrRx || Boolean(payload.prescribingPharmacistId));

    const pharmacist = shouldCreateCounterPrescription
      ? await this.validatePharmacistStaff(
          payload.prescribingPharmacistId
            ? Number(payload.prescribingPharmacistId)
            : staffId,
        )
      : null;

    const patientName = shouldCreateCounterPrescription
      ? await this.resolvePatientName(payload.customerId)
      : '';

    if (payload.confirmImmediately) {
      const today = this.getTodayStart();
      const completedDirectly = await this.prisma.runInSerializableTx(
        async (tx) => {
          let linkedPrescriptionId = explicitPrescriptionId;

          if (shouldCreateCounterPrescription && pharmacist) {
            const counterRx = await tx.prescription.create({
              data: {
                prescriptionDate: today,
                prescriberName: pharmacist.fullName,
                patientName,
                buyerName: patientName,
                reviewedByStaffId: pharmacist.id,
                reviewedAt: new Date(),
                items: {
                  create:
                    rxItemsToCreate.length > 0
                      ? rxItemsToCreate
                      : itemsToCreate.map((it) => ({
                          medicineId: it.medicineId,
                          medicineNameOnRx: `Thuốc #${it.medicineId}`,
                          dosageOnRx: null,
                          unitOnRx: 'Đơn vị',
                          prescribedQuantity: it.quantity,
                          instruction: null,
                        })),
                },
              },
            });
            linkedPrescriptionId = counterRx.id;
          }

          const createdInv = await tx.invoice.create({
            data: {
              staffId,
              customerId: payload.customerId
                ? Number(payload.customerId)
                : null,
              prescriptionId: linkedPrescriptionId,
              consultationNote: payload.consultationNote?.trim() || null,
              totalAmount,
              status: 'HOAN_TAT',
              completedAt: new Date(),
              items: {
                create: itemsToCreate,
              },
            },
            include: {
              items: {
                include: {
                  medicine: {
                    select: { id: true, name: true, unit: true },
                  },
                },
                orderBy: { id: 'asc' },
              },
            },
          });

          const heldByOtherDrafts = await this.getHeldQuantityByMedicine(
            tx,
            createdInv.id,
          );

          for (const item of createdInv.items) {
            const rxLine = rxItemsToCreate.find(
              (r) => r.medicineId === item.medicineId,
            );
            const treatmentDays = extractTreatmentDaysFromInstruction(
              rxLine?.instruction ?? payload.consultationNote,
            );
            const rawBatches = await tx.medicineBatch.findMany({
              where: {
                medicineId: item.medicineId,
                stockQuantity: { gt: 0 },
                expiryDate: { gte: today },
              },
              orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
            });
            const availableBatches = rawBatches.filter((b) =>
              isBatchEligibleForSale(
                b.expiryDate,
                today,
                item.medicine,
                treatmentDays,
              ),
            );

            const totalAvailable = availableBatches.reduce(
              (sum, b) => sum + b.stockQuantity,
              0,
            );
            const heldQty = heldByOtherDrafts.get(item.medicineId) ?? 0;
            const effectiveAvailable = Math.max(0, totalAvailable - heldQty);

            if (effectiveAvailable < item.quantity) {
              const reqDays = getRequiredRemainingDaysForSale(
                item.medicine,
                treatmentDays,
              );
              throw new ConflictException({
                code: 'INSUFFICIENT_STOCK',
                message:
                  heldQty > 0
                    ? `Thuốc "${item.medicine.name}" hiện chỉ còn ${effectiveAvailable} ${item.medicine.unit} có thể bán (Tổng tồn đủ hạn: ${totalAvailable} ${item.medicine.unit}, đang tạm giữ ${heldQty} ${item.medicine.unit} ở đơn chờ thanh toán).`
                    : `Thuốc "${item.medicine.name}" không đủ tồn khả dụng đạt ngưỡng hạn dùng an toàn >= ${reqDays} ngày (Cần: ${item.quantity} ${item.medicine.unit}, Khả dụng: ${totalAvailable} ${item.medicine.unit}).`,
              });
            }

            let remainingToAllocate = item.quantity;
            for (const batch of availableBatches) {
              if (remainingToAllocate <= 0) break;
              const allocateQty = Math.min(
                batch.stockQuantity,
                remainingToAllocate,
              );

              const updatedBatch = await tx.medicineBatch.updateMany({
                where: {
                  id: batch.id,
                  medicineId: item.medicineId,
                  stockQuantity: { gte: allocateQty },
                },
                data: {
                  stockQuantity: { decrement: allocateQty },
                  version: { increment: 1n },
                },
              });

              if (updatedBatch.count !== 1) {
                throw new ConflictException({
                  code: 'INSUFFICIENT_STOCK',
                  message: `Lô ${batch.batchNumber} của thuốc "${item.medicine.name}" vừa thay đổi tồn kho. Vui lòng thử lại.`,
                });
              }

              await tx.batchAllocation.create({
                data: {
                  invoiceItemId: item.id,
                  batchId: batch.id,
                  quantity: allocateQty,
                },
              });

              remainingToAllocate -= allocateQty;
            }
          }

          const finalInv = await tx.invoice.findUnique({
            where: { id: createdInv.id },
            include: this.includeRelations,
          });
          if (!finalInv) {
            throw new NotFoundException(
              `Không tìm thấy hóa đơn #${createdInv.id}.`,
            );
          }
          return finalInv;
        },
      );

      return { data: this.formatInvoice(completedDirectly) };
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (payload.respectHeldStock) {
        await this.assertItemsAgainstHeldDrafts(tx, itemsToCreate);
      }

      let linkedPrescriptionId = explicitPrescriptionId;

      if (shouldCreateCounterPrescription && pharmacist) {
        const counterRx = await tx.prescription.create({
          data: {
            prescriptionDate: this.getTodayStart(),
            prescriberName: pharmacist.fullName,
            patientName,
            buyerName: patientName,
            reviewedByStaffId: pharmacist.id,
            reviewedAt: new Date(),
            items: {
              create:
                rxItemsToCreate.length > 0
                  ? rxItemsToCreate
                  : itemsToCreate.map((it) => ({
                      medicineId: it.medicineId,
                      medicineNameOnRx: `Thuốc #${it.medicineId}`,
                      dosageOnRx: null,
                      unitOnRx: 'Đơn vị',
                      prescribedQuantity: it.quantity,
                      instruction: null,
                    })),
            },
          },
        });
        linkedPrescriptionId = counterRx.id;
      }

      return tx.invoice.create({
        data: {
          staffId,
          customerId: payload.customerId ? Number(payload.customerId) : null,
          prescriptionId: linkedPrescriptionId,
          consultationNote: payload.consultationNote?.trim() || null,
          totalAmount,
          status: 'NHAP',
          completedAt: null,
          items: {
            create: itemsToCreate,
          },
        },
        include: this.includeRelations,
      });
    });

    return { data: this.formatInvoice(created) };
  }

  async update(id: number, payload: UpdateSalePayload) {
    const existing = await this.prisma.invoice.findUnique({
      where: { id },
      include: { prescription: true },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy hóa đơn #${id}.`);
    }
    if (existing.status !== 'NHAP') {
      throw new ConflictException(
        'Chỉ được sửa hóa đơn đang ở trạng thái NHAP.',
      );
    }

    const prepared = payload.items
      ? await this.prepareInvoiceItems(payload.items)
      : undefined;

    const nextCustomerId =
      payload.customerId !== undefined
        ? payload.customerId
          ? Number(payload.customerId)
          : null
        : existing.customerId;

    const wantsCounterRx = prepared
      ? prepared.hasPrescribedOrRx || Boolean(payload.prescribingPharmacistId)
      : Boolean(
          payload.prescribingPharmacistId || existing.prescriptionId !== null,
        );

    const pharmacistIdToUse = payload.prescribingPharmacistId
      ? Number(payload.prescribingPharmacistId)
      : existing.prescription?.reviewedByStaffId ?? existing.staffId;

    const pharmacist = wantsCounterRx
      ? await this.validatePharmacistStaff(pharmacistIdToUse)
      : null;

    const patientName = wantsCounterRx
      ? await this.resolvePatientName(nextCustomerId)
      : '';

    const updated = await this.prisma.$transaction(async (tx) => {
      if (prepared && (payload.confirmImmediately || payload.respectHeldStock)) {
        await this.assertItemsAgainstHeldDrafts(tx, prepared.itemsToCreate, id);
      }

      if (prepared) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      }

      let nextPrescriptionId: number | null | undefined = undefined;

      if (wantsCounterRx && pharmacist) {
        if (existing.prescriptionId) {
          if (prepared) {
            await tx.prescriptionItem.deleteMany({
              where: { prescriptionId: existing.prescriptionId },
            });
          }
          await tx.prescription.update({
            where: { id: existing.prescriptionId },
            data: {
              prescriberName: pharmacist.fullName,
              patientName,
              buyerName: patientName,
              reviewedByStaffId: pharmacist.id,
              reviewedAt: new Date(),
              ...(prepared && prepared.rxItemsToCreate.length > 0
                ? {
                    items: {
                      create: prepared.rxItemsToCreate,
                    },
                  }
                : {}),
            },
          });
          nextPrescriptionId = existing.prescriptionId;
        } else if (prepared) {
          const createdRx = await tx.prescription.create({
            data: {
              prescriptionDate: this.getTodayStart(),
              prescriberName: pharmacist.fullName,
              patientName,
              buyerName: patientName,
              reviewedByStaffId: pharmacist.id,
              reviewedAt: new Date(),
              items: {
                create:
                  prepared.rxItemsToCreate.length > 0
                    ? prepared.rxItemsToCreate
                    : prepared.itemsToCreate.map((it) => ({
                        medicineId: it.medicineId,
                        medicineNameOnRx: `Thuốc #${it.medicineId}`,
                        dosageOnRx: null,
                        unitOnRx: 'Đơn vị',
                        prescribedQuantity: it.quantity,
                        instruction: null,
                      })),
              },
            },
          });
          nextPrescriptionId = createdRx.id;
        }
      } else if (prepared && !wantsCounterRx && existing.prescriptionId) {
        nextPrescriptionId = null;
      }

      const updatedInv = await tx.invoice.update({
        where: { id },
        data: {
          customerId:
            payload.customerId !== undefined ? nextCustomerId : undefined,
          prescriptionId: nextPrescriptionId,
          consultationNote:
            payload.consultationNote !== undefined
              ? payload.consultationNote?.trim() || null
              : undefined,
          totalAmount: prepared ? prepared.totalAmount : undefined,
          items: prepared ? { create: prepared.itemsToCreate } : undefined,
        },
        include: this.includeRelations,
      });

      if (nextPrescriptionId === null && existing.prescriptionId) {
        const otherRefs = await tx.invoice.count({
          where: { prescriptionId: existing.prescriptionId },
        });
        if (otherRefs === 0) {
          await tx.prescription.delete({
            where: { id: existing.prescriptionId },
          });
        }
      }

      return updatedInv;
    });

    if (payload.confirmImmediately) {
      return this.confirm(id);
    }

    return { data: this.formatInvoice(updated) };
  }

  async confirm(id: number) {
    const today = this.getTodayStart();

    // Giao dịch Serializable: ghi nhận Dược sĩ kê đơn tại quầy (nếu có thuốc Rx chưa gắn), phân bổ lô FEFO và tăng version lô
    const confirmed = await this.prisma.runInSerializableTx(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id },
        include: this.includeRelations,
      });

      if (!invoice) {
        throw new NotFoundException(`Không tìm thấy hóa đơn #${id}.`);
      }

      // Idempotency
      if (invoice.status === 'HOAN_TAT') {
        return invoice;
      }

      if (invoice.status !== 'NHAP') {
        throw new ConflictException(
          `Không thể xác nhận hóa đơn đang ở trạng thái ${invoice.status}.`,
        );
      }

      if (invoice.items.length === 0) {
        throw new BadRequestException(
          'Hóa đơn hoàn tất phải có ít nhất một dòng thuốc.',
        );
      }

      let ensuredPrescriptionId = invoice.prescriptionId;
      const rxItemsInCart = invoice.items.filter(
        (it) => it.medicine.requiresPrescription,
      );

      // Nếu có thuốc kê đơn mà đơn nháp chưa ghi nhận Dược sĩ kê đơn -> tự động gán Dược sĩ bán tại quầy là người kê
      if (rxItemsInCart.length > 0 && !ensuredPrescriptionId) {
        const autoRx = await tx.prescription.create({
          data: {
            prescriptionDate: today,
            prescriberName: invoice.staff.fullName,
            patientName: invoice.customer?.fullName ?? 'Khách mua tại quầy',
            buyerName: invoice.customer?.fullName ?? 'Khách mua tại quầy',
            reviewedByStaffId: invoice.staffId,
            reviewedAt: new Date(),
            items: {
              create: rxItemsInCart.map((it) => ({
                medicineId: it.medicineId,
                medicineNameOnRx: it.medicine.name,
                dosageOnRx: it.medicine.dosage ?? null,
                unitOnRx: it.medicine.unit,
                prescribedQuantity: it.quantity,
                instruction: null,
              })),
            },
          },
        });
        ensuredPrescriptionId = autoRx.id;
      }

      let recalculatedTotal = new Prisma.Decimal(0);

      // Xử lý phân bổ lô FEFO cho từng dòng hóa đơn (kết hợp kiểm tra ngưỡng ngừng bán 30/90 ngày & số ngày điều trị + 7 ngày dự phòng)
      for (const item of invoice.items) {
        recalculatedTotal = recalculatedTotal.add(
          item.unitPrice.mul(item.quantity),
        );

        const rxLine = invoice.prescription?.items?.find(
          (r) => r.medicineId === item.medicineId,
        );
        const treatmentDays = extractTreatmentDaysFromInstruction(
          rxLine?.instruction ?? invoice.consultationNote,
        );

        const rawBatches = await tx.medicineBatch.findMany({
          where: {
            medicineId: item.medicineId,
            stockQuantity: { gt: 0 },
            expiryDate: { gte: today },
          },
          orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
        });
        const availableBatches = rawBatches.filter((b) =>
          isBatchEligibleForSale(
            b.expiryDate,
            today,
            item.medicine,
            treatmentDays,
          ),
        );

        const totalAvailable = availableBatches.reduce(
          (sum, b) => sum + b.stockQuantity,
          0,
        );

        if (totalAvailable < item.quantity) {
          const reqDays = getRequiredRemainingDaysForSale(
            item.medicine,
            treatmentDays,
          );
          throw new ConflictException({
            code: 'INSUFFICIENT_STOCK',
            message: `Thuốc "${item.medicine.name}" không đủ tồn khả dụng đạt ngưỡng hạn dùng an toàn >= ${reqDays} ngày (Cần: ${item.quantity} ${item.medicine.unit}, Khả dụng: ${totalAvailable} ${item.medicine.unit}).`,
          });
        }

        let remainingToAllocate = item.quantity;
        for (const batch of availableBatches) {
          if (remainingToAllocate <= 0) break;
          const allocateQty = Math.min(batch.stockQuantity, remainingToAllocate);

          const updatedBatch = await tx.medicineBatch.updateMany({
            where: {
              id: batch.id,
              medicineId: item.medicineId,
              stockQuantity: { gte: allocateQty },
            },
            data: {
              stockQuantity: { decrement: allocateQty },
              version: { increment: 1n },
            },
          });

          if (updatedBatch.count !== 1) {
            throw new ConflictException({
              code: 'INSUFFICIENT_STOCK',
              message: `Lô ${batch.batchNumber} của thuốc "${item.medicine.name}" vừa thay đổi tồn kho. Vui lòng thử lại.`,
            });
          }

          await tx.batchAllocation.create({
            data: {
              invoiceItemId: item.id,
              batchId: batch.id,
              quantity: allocateQty,
            },
          });

          remainingToAllocate -= allocateQty;
        }
      }

      return tx.invoice.update({
        where: { id },
        data: {
          prescriptionId: ensuredPrescriptionId,
          status: 'HOAN_TAT',
          completedAt: new Date(),
          totalAmount: recalculatedTotal,
        },
        include: this.includeRelations,
      });
    });

    return { data: this.formatInvoice(confirmed) };
  }

  async cancel(id: number) {
    const existing = await this.prisma.invoice.findUnique({
      where: { id },
      include: this.includeRelations,
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy hóa đơn #${id}.`);
    }
    if (existing.status === 'HOAN_TAT') {
      throw new ConflictException(
        'Không thể hủy hóa đơn đã hoàn tất.',
      );
    }

    const snapshot = this.formatInvoice({
      ...existing,
      status: 'DA_HUY',
    });

    // Đơn chờ không thanh toán / khách không mua nữa thì xóa bỏ hoàn toàn, không lưu vào lịch sử đơn hàng
    await this.prisma.$transaction(async (tx) => {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.delete({ where: { id } });

      if (existing.prescriptionId && !existing.prescription?.imageUrl) {
        const otherRefs = await tx.invoice.count({
          where: { prescriptionId: existing.prescriptionId },
        });
        if (otherRefs === 0) {
          await tx.prescriptionItem.deleteMany({
            where: { prescriptionId: existing.prescriptionId },
          });
          await tx.prescription.delete({
            where: { id: existing.prescriptionId },
          });
        }
      }
    });

    return { data: snapshot };
  }
}
