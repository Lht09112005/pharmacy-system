import { describe, it, expect, beforeEach } from 'vitest';
import { Prisma } from '@prisma/client';
import { GoodsReceiptsService } from './modules/goods-receipts/goods-receipts.service.js';
import { SalesService } from './modules/sales/sales.service.js';
import { StocktakesService } from './modules/stocktakes/stocktakes.service.js';
import { ReportsService } from './modules/reports/reports.service.js';
import { PrescriptionsService } from './modules/prescriptions/prescriptions.service.js';
import { UsersService } from './modules/users/users.service.js';

/**
 * In-memory transactional Prisma mock that mirrors physical tables in schema.prisma
 * and supports atomic rollback + Serializable retry testing for all Acceptance Criteria.
 */
class InMemoryPrismaMock {
  roles = [
    { id: 1, name: 'QUAN_LY' },
    { id: 2, name: 'QUAN_LY_KHO' },
    { id: 3, name: 'BAN_THUOC' },
  ];
  staffRecords = [
    { id: 1, fullName: 'DS. Nguyễn Văn An', phone: '0901111222', isActive: true },
    { id: 2, fullName: 'DS. Trần Thị Bích', phone: '0902222333', isActive: true },
    { id: 3, fullName: 'Lê Hoàng Cường', phone: '0903333444', isActive: true },
  ];
  accounts = [
    { id: 1, staffId: 1, username: 'quanly', passwordHash: 'hash', isActive: true },
    { id: 2, staffId: 2, username: 'banthuoc', passwordHash: 'hash', isActive: true },
    { id: 3, staffId: 3, username: 'thukho', passwordHash: 'hash', isActive: true },
  ];
  accountRoles = [
    { accountId: 1, roleId: 1 },
    { accountId: 2, roleId: 3 },
    { accountId: 3, roleId: 2 },
  ];
  suppliers = [
    { id: 1, name: 'Dược Hậu Giang', phone: '02923891433', address: 'Cần Thơ', isActive: true },
  ];
  customers = [
    { id: 1, fullName: 'Trần Thị Thu Hà', phone: '0909123456' },
  ];
  medicines: Array<{
    id: number;
    name: string;
    activeIngredient: string | null;
    dosage: string | null;
    dosageForm: string | null;
    unit: string;
    price: Prisma.Decimal;
    costPrice: Prisma.Decimal | null;
    requiresPrescription: boolean;
    warningThreshold: number;
    isActive: boolean;
  }> = [
    {
      id: 1,
      name: 'Hapacol 650 DHG',
      activeIngredient: 'Paracetamol',
      dosage: '650mg',
      dosageForm: 'Viên nén',
      unit: 'Viên',
      price: new Prisma.Decimal(2000),
      costPrice: new Prisma.Decimal(1400),
      requiresPrescription: false,
      warningThreshold: 50,
      isActive: true,
    },
    {
      id: 2,
      name: 'Augmentin 1g GSK',
      activeIngredient: 'Amoxicillin + Clavulanic',
      dosage: '1g',
      dosageForm: 'Viên nén',
      unit: 'Viên',
      price: new Prisma.Decimal(22000),
      costPrice: new Prisma.Decimal(17000),
      requiresPrescription: true,
      warningThreshold: 30,
      isActive: true,
    },
  ];
  batches: Array<{
    id: number;
    medicineId: number;
    batchNumber: string;
    expiryDate: Date;
    stockQuantity: number;
    version: bigint;
  }> = [];
  goodsReceipts: Array<{
    id: number;
    supplierId: number;
    staffId: number;
    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
    totalAmount: Prisma.Decimal;
    status: string;
    items: Array<{
      id: number;
      receiptId: number;
      medicineId: number;
      expectedBatchNumber: string;
      expectedExpiryDate: Date;
      batchId: number | null;
      quantity: number;
      unitPrice: Prisma.Decimal;
    }>;
  }> = [];
  prescriptions: Array<{
    id: number;
    patientName: string;
    buyerName: string | null;
    imageUrl: string | null;
    prescriberName: string;
    prescriptionDate: Date;
    reviewedByStaffId: number | null;
    reviewedAt: Date | null;
    items: Array<{
      id: number;
      prescriptionId: number;
      medicineId: number | null;
      medicineNameOnRx: string;
      dosageOnRx: string | null;
      unitOnRx: string;
      prescribedQuantity: number;
      instruction: string | null;
    }>;
  }> = [];
  invoices: Array<{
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
    items: Array<{
      id: number;
      invoiceId: number;
      medicineId: number;
      quantity: number;
      unitPrice: Prisma.Decimal;
      allocations: Array<{
        id: number;
        invoiceItemId: number;
        batchId: number;
        quantity: number;
      }>;
    }>;
  }> = [];
  stocktakes: Array<{
    id: number;
    createdById: number;
    approvedById: number | null;
    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
    status: string;
    items: Array<{
      id: number;
      stocktakeId: number;
      batchId: number;
      systemQuantity: number;
      recordedVersion: bigint;
      recordedAt: Date;
      actualQuantity: number;
      reason: string | null;
    }>;
  }> = [];

  failOnInvoiceUpdate = false;
  serializationFailuresRemaining = 0;
  serializationRetryCount = 0;

  private cloneState() {
    return {
      medicines: this.medicines.map((m) => ({ ...m })),
      batches: this.batches.map((b) => ({ ...b, expiryDate: new Date(b.expiryDate) })),
      goodsReceipts: this.goodsReceipts.map((gr) => ({
        ...gr,
        createdAt: new Date(gr.createdAt),
        updatedAt: new Date(gr.updatedAt),
        completedAt: gr.completedAt ? new Date(gr.completedAt) : null,
        items: gr.items.map((it) => ({ ...it, expectedExpiryDate: new Date(it.expectedExpiryDate) })),
      })),
      prescriptions: this.prescriptions.map((p) => ({
        ...p,
        prescriptionDate: new Date(p.prescriptionDate),
        reviewedAt: p.reviewedAt ? new Date(p.reviewedAt) : null,
        items: p.items.map((it) => ({ ...it })),
      })),
      invoices: this.invoices.map((inv) => ({
        ...inv,
        createdAt: new Date(inv.createdAt),
        updatedAt: new Date(inv.updatedAt),
        completedAt: inv.completedAt ? new Date(inv.completedAt) : null,
        items: inv.items.map((it) => ({
          ...it,
          allocations: it.allocations.map((al) => ({ ...al })),
        })),
      })),
      stocktakes: this.stocktakes.map((st) => ({
        ...st,
        createdAt: new Date(st.createdAt),
        updatedAt: new Date(st.updatedAt),
        completedAt: st.completedAt ? new Date(st.completedAt) : null,
        items: st.items.map((it) => ({ ...it, recordedAt: new Date(it.recordedAt) })),
      })),
    };
  }

  private restoreState(snapshot: ReturnType<InMemoryPrismaMock['cloneState']>) {
    this.medicines = snapshot.medicines;
    this.batches = snapshot.batches;
    this.goodsReceipts = snapshot.goodsReceipts;
    this.prescriptions = snapshot.prescriptions;
    this.invoices = snapshot.invoices;
    this.stocktakes = snapshot.stocktakes;
  }

  private hydrateStaffRecord(st: { id: number; fullName: string; phone: string | null; isActive: boolean }) {
    const acc = this.accounts.find((a) => a.staffId === st.id) ?? null;
    return {
      ...st,
      account: acc
        ? {
            ...acc,
            accountRoles: this.accountRoles
              .filter((ar) => ar.accountId === acc.id)
              .map((ar) => ({
                ...ar,
                role: this.roles.find((r) => r.id === ar.roleId)!,
              })),
          }
        : null,
    };
  }

  private hydratePrescription(rx: InMemoryPrismaMock['prescriptions'][number]) {
    const reviewer = rx.reviewedByStaffId
      ? this.staffRecords.find((s) => s.id === rx.reviewedByStaffId) ?? null
      : null;
    const relatedInvoices = this.invoices
      .filter((inv) => inv.prescriptionId === rx.id)
      .map((inv) => ({ id: inv.id, status: inv.status, createdAt: inv.createdAt }));
    return {
      ...rx,
      reviewedByStaff: reviewer ? { id: reviewer.id, fullName: reviewer.fullName } : null,
      items: rx.items.map((it) => {
        const med = it.medicineId
          ? this.medicines.find((m) => m.id === it.medicineId) ?? null
          : null;
        return {
          ...it,
          medicine: med
            ? {
                id: med.id,
                name: med.name,
                unit: med.unit,
                dosage: med.dosage,
                requiresPrescription: med.requiresPrescription,
              }
            : null,
        };
      }),
      invoices: relatedInvoices,
    };
  }

  private hydrateReceipt(gr: InMemoryPrismaMock['goodsReceipts'][number]) {
    const supplier = this.suppliers.find((s) => s.id === gr.supplierId)!;
    const staff = this.staffRecords.find((s) => s.id === gr.staffId)!;
    return {
      ...gr,
      supplier: {
        id: supplier.id,
        name: supplier.name,
        phone: supplier.phone,
        isActive: supplier.isActive,
      },
      staff: { id: staff.id, fullName: staff.fullName },
      items: gr.items.map((it) => {
        const med = this.medicines.find((m) => m.id === it.medicineId)!;
        const batch = it.batchId ? this.batches.find((b) => b.id === it.batchId) ?? null : null;
        return {
          ...it,
          medicine: {
            id: med.id,
            name: med.name,
            unit: med.unit,
            dosage: med.dosage,
            isActive: med.isActive,
          },
          batch,
        };
      }),
    };
  }

  private hydrateInvoice(inv: InMemoryPrismaMock['invoices'][number]) {
    const staff = this.staffRecords.find((s) => s.id === inv.staffId)!;
    const customer = inv.customerId
      ? this.customers.find((c) => c.id === inv.customerId) ?? null
      : null;
    const rx = inv.prescriptionId
      ? this.prescriptions.find((p) => p.id === inv.prescriptionId) ?? null
      : null;
    const reviewer = rx?.reviewedByStaffId
      ? this.staffRecords.find((s) => s.id === rx.reviewedByStaffId) ?? null
      : null;
    return {
      ...inv,
      staff: { id: staff.id, fullName: staff.fullName },
      customer,
      prescription: rx
        ? {
            ...rx,
            items: rx.items.map((it) => ({ ...it })),
            reviewedByStaff: reviewer ? { id: reviewer.id, fullName: reviewer.fullName } : null,
          }
        : null,
      items: inv.items.map((it) => {
        const med = this.medicines.find((m) => m.id === it.medicineId)!;
        return {
          ...it,
          medicine: {
            id: med.id,
            name: med.name,
            unit: med.unit,
            dosage: med.dosage,
            requiresPrescription: med.requiresPrescription,
          },
          allocations: it.allocations.map((al) => {
            const b = this.batches.find((x) => x.id === al.batchId)!;
            return {
              ...al,
              batch: { id: b.id, batchNumber: b.batchNumber, expiryDate: b.expiryDate },
            };
          }),
        };
      }),
    };
  }

  private hydrateStocktake(st: InMemoryPrismaMock['stocktakes'][number]) {
    const creator = this.staffRecords.find((s) => s.id === st.createdById)!;
    const approver = st.approvedById
      ? this.staffRecords.find((s) => s.id === st.approvedById) ?? null
      : null;
    return {
      ...st,
      creator: { id: creator.id, fullName: creator.fullName },
      approver: approver ? { id: approver.id, fullName: approver.fullName } : null,
      items: st.items.map((it) => {
        const batch = this.batches.find((b) => b.id === it.batchId)!;
        const med = this.medicines.find((m) => m.id === batch.medicineId)!;
        return {
          ...it,
          batch: {
            ...batch,
            medicine: { id: med.id, name: med.name, unit: med.unit, dosage: med.dosage },
          },
        };
      }),
    };
  }

  staff = {
    findUnique: async ({ where }: any) => {
      const s = this.staffRecords.find((x) => x.id === where.id);
      return s ? this.hydrateStaffRecord(s) : null;
    },
    findUniqueOrThrow: async ({ where }: any) => {
      const s = this.staffRecords.find((x) => x.id === where.id);
      if (!s) throw new Error('Staff not found');
      return this.hydrateStaffRecord(s);
    },
    count: async ({ where }: any = {}) => {
      return this.staffRecords.filter((s) => {
        if (where?.id?.not !== undefined && s.id === where.id.not) return false;
        if (where?.isActive !== undefined && s.isActive !== where.isActive) return false;
        if (where?.account) {
          const acc = this.accounts.find((a) => a.staffId === s.id);
          if (!acc) return false;
          if (where.account.isActive !== undefined && acc.isActive !== where.account.isActive)
            return false;
          const reqRole = where.account.accountRoles?.some?.role?.name;
          if (reqRole) {
            const hasRole = this.accountRoles
              .filter((ar) => ar.accountId === acc.id)
              .some((ar) => this.roles.find((r) => r.id === ar.roleId)?.name === reqRole);
            if (!hasRole) return false;
          }
        }
        return true;
      }).length;
    },
    update: async ({ where, data }: any) => {
      const s = this.staffRecords.find((x) => x.id === where.id)!;
      if (data.fullName !== undefined) s.fullName = data.fullName;
      if (data.phone !== undefined) s.phone = data.phone;
      if (data.isActive !== undefined) s.isActive = data.isActive;
      return this.hydrateStaffRecord(s);
    },
  };

  supplier = {
    findUnique: async ({ where }: any) => {
      return this.suppliers.find((s) => s.id === where.id) ?? null;
    },
  };

  customer = {
    findUnique: async ({ where }: any) => {
      return this.customers.find((c) => c.id === where.id) ?? null;
    },
  };

  role = {
    findMany: async ({ where }: any = {}) => {
      if (where?.name?.in) {
        return this.roles.filter((r) => where.name.in.includes(r.name));
      }
      return this.roles;
    },
  };

  account = {
    findUnique: async ({ where }: any) => {
      if (where.username !== undefined) {
        return this.accounts.find((a) => a.username === where.username) ?? null;
      }
      return this.accounts.find((a) => a.id === where.id) ?? null;
    },
    update: async ({ where, data }: any) => {
      const a = this.accounts.find((x) => x.id === where.id)!;
      if (data.isActive !== undefined) a.isActive = data.isActive;
      if (data.passwordHash !== undefined) a.passwordHash = data.passwordHash;
      return a;
    },
  };

  accountRole = {
    deleteMany: async ({ where }: any) => {
      this.accountRoles = this.accountRoles.filter((ar) => ar.accountId !== where.accountId);
      return { count: 1 };
    },
    create: async ({ data }: any) => {
      const rec = { accountId: data.accountId, roleId: data.roleId };
      this.accountRoles.push(rec);
      return rec;
    },
  };

  medicine = {
    findUnique: async ({ where }: any) => {
      return this.medicines.find((m) => m.id === where.id) ?? null;
    },
    findMany: async ({ where }: any = {}) => {
      return this.medicines
        .filter((m) => {
          if (where?.id?.in) return where.id.in.includes(m.id);
          return true;
        })
        .map((m) => ({
          ...m,
          batches: this.batches.filter((b) => b.medicineId === m.id),
        }));
    },
    update: async ({ where, data }: any) => {
      const med = this.medicines.find((m) => m.id === where.id)!;
      if (data.costPrice !== undefined) med.costPrice = data.costPrice;
      if (data.price !== undefined) med.price = data.price;
      if (data.isActive !== undefined) med.isActive = data.isActive;
      return med;
    },
  };

  medicineBatch = {
    findUnique: async ({ where }: any) => {
      return this.batches.find((b) => b.id === where.id) ?? null;
    },
    findUniqueOrThrow: async ({ where }: any) => {
      const b = this.batches.find((x) => x.id === where.id);
      if (!b) throw new Error('Batch not found');
      return b;
    },
    findFirst: async ({ where }: any) => {
      return (
        this.batches.find((b) => {
          if (where?.medicineId !== undefined && b.medicineId !== where.medicineId) return false;
          if (where?.batchNumber !== undefined) {
            if (typeof where.batchNumber === 'string') {
              if (b.batchNumber !== where.batchNumber) return false;
            } else if (where.batchNumber?.equals !== undefined) {
              const target = String(where.batchNumber.equals);
              if (where.batchNumber.mode === 'insensitive') {
                if (b.batchNumber.toLowerCase() !== target.toLowerCase()) return false;
              } else if (b.batchNumber !== target) {
                return false;
              }
            }
          }
          return true;
        }) ?? null
      );
    },
    findMany: async ({ where }: any = {}) => {
      return this.batches
        .filter((b) => {
          if (where?.medicineId !== undefined && b.medicineId !== where.medicineId) return false;
          if (where?.stockQuantity?.gt !== undefined && !(b.stockQuantity > where.stockQuantity.gt))
            return false;
          if (where?.expiryDate?.gte !== undefined && !(b.expiryDate >= where.expiryDate.gte))
            return false;
          return true;
        })
        .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime() || a.id - b.id);
    },
    create: async ({ data }: any) => {
      const created = {
        id: this.batches.length + 1,
        medicineId: data.medicineId,
        batchNumber: data.batchNumber,
        expiryDate: data.expiryDate,
        stockQuantity: data.stockQuantity,
        version: data.version,
      };
      this.batches.push(created);
      return created;
    },
    upsert: async ({ where, update, create }: any) => {
      const key = where.medicineId_batchNumber_expiryDate;
      const existing = this.batches.find(
        (b) =>
          b.medicineId === key.medicineId &&
          b.batchNumber === key.batchNumber &&
          b.expiryDate.toISOString().slice(0, 10) === key.expiryDate.toISOString().slice(0, 10),
      );
      if (existing) {
        existing.stockQuantity += update.stockQuantity.increment;
        existing.version += update.version.increment;
        return existing;
      }
      const created = {
        id: this.batches.length + 1,
        medicineId: create.medicineId,
        batchNumber: create.batchNumber,
        expiryDate: create.expiryDate,
        stockQuantity: create.stockQuantity,
        version: create.version,
      };
      this.batches.push(created);
      return created;
    },
    updateMany: async ({ where, data }: any) => {
      const batch = this.batches.find(
        (b) =>
          b.id === where.id &&
          b.medicineId === where.medicineId &&
          b.stockQuantity >= where.stockQuantity.gte,
      );
      if (!batch) return { count: 0 };
      batch.stockQuantity -= data.stockQuantity.decrement;
      batch.version += data.version.increment;
      return { count: 1 };
    },
    update: async ({ where, data }: any) => {
      const batch = this.batches.find((b) => b.id === where.id)!;
      if (data.stockQuantity !== undefined) {
        if (typeof data.stockQuantity === 'object' && data.stockQuantity.increment !== undefined) {
          batch.stockQuantity += data.stockQuantity.increment;
        } else {
          batch.stockQuantity = data.stockQuantity;
        }
      }
      if (data.version?.increment) batch.version += data.version.increment;
      return batch;
    },
  };

  goodsReceipt = {
    create: async ({ data }: any) => {
      const id = this.goodsReceipts.length + 1;
      const now = new Date();
      const gr = {
        id,
        supplierId: data.supplierId,
        staffId: data.staffId,
        createdAt: now,
        updatedAt: now,
        completedAt: data.completedAt ?? null,
        totalAmount: data.totalAmount,
        status: data.status,
        items: (data.items?.create ?? []).map((it: any, idx: number) => ({
          id: id * 100 + idx + 1,
          receiptId: id,
          medicineId: it.medicineId,
          expectedBatchNumber: it.expectedBatchNumber,
          expectedExpiryDate: it.expectedExpiryDate,
          batchId: it.batchId ?? null,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
      };
      this.goodsReceipts.push(gr);
      return this.hydrateReceipt(gr);
    },
    findUnique: async ({ where }: any) => {
      const gr = this.goodsReceipts.find((g) => g.id === where.id);
      return gr ? this.hydrateReceipt(gr) : null;
    },
    findMany: async ({ where }: any = {}) => {
      return this.goodsReceipts
        .filter((gr) => !where?.status || gr.status === where.status)
        .map((gr) => this.hydrateReceipt(gr));
    },
    update: async ({ where, data }: any) => {
      const gr = this.goodsReceipts.find((g) => g.id === where.id)!;
      if (data.status !== undefined) gr.status = data.status;
      if (data.completedAt !== undefined) gr.completedAt = data.completedAt;
      if (data.totalAmount !== undefined) gr.totalAmount = data.totalAmount;
      gr.updatedAt = new Date();
      return this.hydrateReceipt(gr);
    },
  };

  goodsReceiptItem = {
    findMany: async ({ where }: any = {}) => {
      const out: Array<{ batchId: number | null; unitPrice: Prisma.Decimal; receiptId: number }> = [];
      for (const gr of this.goodsReceipts) {
        if (where?.receipt?.status && gr.status !== where.receipt.status) continue;
        for (const it of gr.items) {
          if (where?.batchId?.in && (it.batchId === null || !where.batchId.in.includes(it.batchId))) {
            continue;
          }
          out.push({ batchId: it.batchId, unitPrice: it.unitPrice, receiptId: gr.id });
        }
      }
      return out.reverse();
    },
    update: async ({ where, data }: any) => {
      for (const gr of this.goodsReceipts) {
        const it = gr.items.find((x) => x.id === where.id);
        if (it) {
          it.batchId = data.batchId;
          return it;
        }
      }
      return null;
    },
  };

  prescription = {
    create: async ({ data }: any) => {
      const id = this.prescriptions.length + 1;
      const rx = {
        id,
        patientName: data.patientName,
        buyerName: data.buyerName ?? null,
        imageUrl: data.imageUrl ?? null,
        prescriberName: data.prescriberName,
        prescriptionDate: data.prescriptionDate,
        reviewedByStaffId: data.reviewedByStaffId ?? null,
        reviewedAt: data.reviewedAt ?? null,
        items: (data.items?.create ?? []).map((it: any, idx: number) => ({
          id: id * 100 + idx + 1,
          prescriptionId: id,
          medicineId: it.medicineId ?? null,
          medicineNameOnRx: it.medicineNameOnRx,
          dosageOnRx: it.dosageOnRx ?? null,
          unitOnRx: it.unitOnRx,
          prescribedQuantity: it.prescribedQuantity,
          instruction: it.instruction ?? null,
        })),
      };
      this.prescriptions.push(rx);
      return this.hydratePrescription(rx);
    },
    findUnique: async ({ where }: any) => {
      const rx = this.prescriptions.find((p) => p.id === where.id);
      return rx ? this.hydratePrescription(rx) : null;
    },
    update: async ({ where, data }: any) => {
      const rx = this.prescriptions.find((p) => p.id === where.id)!;
      if (data.patientName !== undefined) rx.patientName = data.patientName;
      if (data.buyerName !== undefined) rx.buyerName = data.buyerName;
      if (data.imageUrl !== undefined) rx.imageUrl = data.imageUrl;
      if (data.prescriberName !== undefined) rx.prescriberName = data.prescriberName;
      if (data.prescriptionDate !== undefined) rx.prescriptionDate = data.prescriptionDate;
      if (data.reviewedByStaffId !== undefined) rx.reviewedByStaffId = data.reviewedByStaffId;
      if (data.reviewedAt !== undefined) rx.reviewedAt = data.reviewedAt;
      if (data.items?.create) {
        rx.items = data.items.create.map((it: any, idx: number) => ({
          id: rx.id * 100 + idx + 1,
          prescriptionId: rx.id,
          medicineId: it.medicineId ?? null,
          medicineNameOnRx: it.medicineNameOnRx,
          dosageOnRx: it.dosageOnRx ?? null,
          unitOnRx: it.unitOnRx,
          prescribedQuantity: it.prescribedQuantity,
          instruction: it.instruction ?? null,
        }));
      }
      return this.hydratePrescription(rx);
    },
    delete: async ({ where }: any) => {
      const idx = this.prescriptions.findIndex((p) => p.id === where.id);
      if (idx >= 0) this.prescriptions.splice(idx, 1);
      return null;
    },
  };

  prescriptionItem = {
    deleteMany: async ({ where }: any) => {
      const rx = this.prescriptions.find((p) => p.id === where.prescriptionId);
      if (rx) rx.items = [];
      return { count: 1 };
    },
  };

  invoiceItem = {
    deleteMany: async ({ where }: any) => {
      const inv = this.invoices.find((i) => i.id === where.invoiceId);
      if (inv) inv.items = [];
      return { count: 1 };
    },
  };

  invoice = {
    create: async ({ data }: any) => {
      const id = this.invoices.length + 1;
      const now = new Date();
      const inv = {
        id,
        staffId: data.staffId,
        customerId: data.customerId ?? null,
        prescriptionId: data.prescriptionId ?? null,
        createdAt: now,
        updatedAt: now,
        completedAt: data.completedAt ?? null,
        consultationNote: data.consultationNote ?? null,
        totalAmount: data.totalAmount,
        status: data.status,
        items: (data.items?.create ?? []).map((it: any, idx: number) => ({
          id: id * 100 + idx + 1,
          invoiceId: id,
          medicineId: it.medicineId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          allocations: [],
        })),
      };
      this.invoices.push(inv);
      return this.hydrateInvoice(inv);
    },
    findUnique: async ({ where }: any) => {
      const inv = this.invoices.find((i) => i.id === where.id);
      return inv ? this.hydrateInvoice(inv) : null;
    },
    findFirst: async ({ where }: any) => {
      const inv = this.invoices.find((i) => {
        if (where.prescriptionId && i.prescriptionId !== where.prescriptionId) return false;
        if (where.id?.not && i.id === where.id.not) return false;
        if (where.status?.not && i.status === where.status.not) return false;
        return true;
      });
      return inv ?? null;
    },
    findMany: async ({ where }: any = {}) => {
      return this.invoices
        .filter((i) => {
          if (where?.status && i.status !== where.status) return false;
          if (where?.id?.not !== undefined && i.id === where.id.not) return false;
          if (where?.completedAt?.not === null && i.completedAt === null) return false;
          return true;
        })
        .map((i) => this.hydrateInvoice(i));
    },
    groupBy: async () => {
      const counts = new Map<string, number>();
      for (const inv of this.invoices) {
        counts.set(inv.status, (counts.get(inv.status) ?? 0) + 1);
      }
      return Array.from(counts.entries()).map(([status, id]) => ({
        status,
        _count: { id },
      }));
    },
    count: async ({ where }: any = {}) => {
      return this.invoices.filter((i) => {
        if (where?.prescriptionId !== undefined && i.prescriptionId !== where.prescriptionId)
          return false;
        return true;
      }).length;
    },
    update: async ({ where, data }: any) => {
      if (this.failOnInvoiceUpdate) {
        throw new Error('SIMULATED_FINAL_STEP_DB_FAILURE');
      }
      const inv = this.invoices.find((i) => i.id === where.id)!;
      if (data.status !== undefined) inv.status = data.status;
      if (data.customerId !== undefined) inv.customerId = data.customerId;
      if (data.prescriptionId !== undefined) inv.prescriptionId = data.prescriptionId;
      if (data.consultationNote !== undefined) inv.consultationNote = data.consultationNote;
      if (data.completedAt !== undefined) inv.completedAt = data.completedAt;
      if (data.totalAmount !== undefined) inv.totalAmount = data.totalAmount;
      if (data.items?.create) {
        inv.items = data.items.create.map((it: any, idx: number) => ({
          id: inv.id * 100 + idx + 1,
          invoiceId: inv.id,
          medicineId: it.medicineId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          allocations: [],
        }));
      }
      inv.updatedAt = new Date();
      return this.hydrateInvoice(inv);
    },
    delete: async ({ where }: any) => {
      const idx = this.invoices.findIndex((i) => i.id === where.id);
      if (idx >= 0) this.invoices.splice(idx, 1);
      return null;
    },
  };

  batchAllocation = {
    create: async ({ data }: any) => {
      for (const inv of this.invoices) {
        const item = inv.items.find((it) => it.id === data.invoiceItemId);
        if (item) {
          const alloc = {
            id: item.allocations.length + 1,
            invoiceItemId: data.invoiceItemId,
            batchId: data.batchId,
            quantity: data.quantity,
          };
          item.allocations.push(alloc);
          return alloc;
        }
      }
      return null;
    },
  };

  stocktake = {
    create: async ({ data }: any) => {
      const id = this.stocktakes.length + 1;
      const now = new Date();
      const st = {
        id,
        createdById: data.createdById,
        approvedById: null,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        status: data.status,
        items: (data.items?.create ?? []).map((it: any, idx: number) => ({
          id: id * 100 + idx + 1,
          stocktakeId: id,
          batchId: it.batchId,
          systemQuantity: it.systemQuantity,
          recordedVersion: it.recordedVersion,
          recordedAt: it.recordedAt,
          actualQuantity: it.actualQuantity,
          reason: it.reason,
        })),
      };
      this.stocktakes.push(st);
      return this.hydrateStocktake(st);
    },
    findUnique: async ({ where }: any) => {
      const st = this.stocktakes.find((s) => s.id === where.id);
      return st ? this.hydrateStocktake(st) : null;
    },
    findMany: async ({ where }: any = {}) => {
      return this.stocktakes
        .filter((s) => !where?.status || s.status === where.status)
        .map((s) => this.hydrateStocktake(s));
    },
    update: async ({ where, data }: any) => {
      const st = this.stocktakes.find((s) => s.id === where.id)!;
      if (data.status !== undefined) st.status = data.status;
      if (data.approvedById !== undefined) st.approvedById = data.approvedById;
      if (data.completedAt !== undefined) st.completedAt = data.completedAt;
      st.updatedAt = new Date();
      return this.hydrateStocktake(st);
    },
  };

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    const snap = this.cloneState();
    try {
      return await fn(this);
    } catch (err) {
      this.restoreState(snap);
      throw err;
    }
  }

  private txChain: Promise<unknown> = Promise.resolve();

  async runInSerializableTx<T>(action: (tx: this) => Promise<T>, maxRetries = 3): Promise<T> {
    const runTask = async (): Promise<T> => {
      let attempts = 0;
      while (attempts < maxRetries) {
        attempts++;
        const snap = this.cloneState();
        try {
          const res = await action(this);
          if (this.serializationFailuresRemaining > 0) {
            this.serializationFailuresRemaining--;
            this.serializationRetryCount++;
            const conflictErr: any = new Error(
              'could not serialize access due to read/write dependencies (40001)',
            );
            conflictErr.code = 'P2034';
            throw conflictErr;
          }
          return res;
        } catch (err: any) {
          this.restoreState(snap);
          const isConflict = err?.code === 'P2034' || String(err?.message).includes('40001');
          if (isConflict && attempts < maxRetries) {
            continue;
          }
          throw err;
        }
      }
      throw new Error('Max retries exceeded');
    };

    const next = this.txChain.then(runTask, runTask);
    this.txChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }
}

describe('Nghiệm thu Tiêu chí Chấp nhận Nghiệp vụ GPP & An toàn Hệ thống', () => {
  let db: InMemoryPrismaMock;
  let goodsReceiptsService: GoodsReceiptsService;
  let salesService: SalesService;
  let stocktakesService: StocktakesService;
  let reportsService: ReportsService;
  let prescriptionsService: PrescriptionsService;
  let usersService: UsersService;

  beforeEach(() => {
    db = new InMemoryPrismaMock();
    goodsReceiptsService = new GoodsReceiptsService(db as any);
    salesService = new SalesService(db as any);
    stocktakesService = new StocktakesService(db as any);
    reportsService = new ReportsService(db as any);
    prescriptionsService = new PrescriptionsService(db as any);
    usersService = new UsersService(db as any);
  });

  it('TC01 & TC09: Lưu phiếu nhập nháp chưa tạo/tăng tồn; xác nhận nhập 100 rồi bán 10 thì tồn còn đúng 90', async () => {
    // TC09: Tạo phiếu nhập nháp 100 viên Hapacol
    const draftReceipt = await goodsReceiptsService.create(3, {
      supplierId: 1,
      items: [
        {
          medicineId: 1,
          expectedBatchNumber: 'HP-TC01',
          expectedExpiryDate: '2028-12-31',
          quantity: 100,
          unitPrice: 1400,
        },
      ],
    });
    expect(draftReceipt.data.status).toBe('NHAP');
    expect(draftReceipt.data.items[0].batchId).toBeNull();
    expect(db.batches.length).toBe(0);

    // Xác nhận phiếu nhập -> tạo lô và cộng tồn = 100
    const confirmedReceipt = await goodsReceiptsService.confirm(draftReceipt.data.id);
    expect(confirmedReceipt.data.status).toBe('HOAN_TAT');
    expect(db.batches[0].stockQuantity).toBe(100);

    // TC01: Bán 10 viên -> tồn còn 90
    const draftSale = await salesService.create(2, {
      customerId: 1,
      items: [{ medicineId: 1, quantity: 10 }],
    });
    const confirmedSale = await salesService.confirm(draftSale.data.id);
    expect(confirmedSale.data.status).toBe('HOAN_TAT');
    expect(db.batches[0].stockQuantity).toBe(90);
  });

  it('TC02: Thiếu tồn, chỉ còn lô hết hạn hoặc chọn dược sĩ kê đơn đã ngừng làm việc thì từ chối giao dịch', async () => {
    // Tạo 1 lô đã hết hạn (2020-01-01) với 50 viên
    db.batches.push({
      id: 1,
      medicineId: 1,
      batchNumber: 'EXP-2020',
      expiryDate: new Date('2020-01-01T00:00:00.000Z'),
      stockQuantity: 50,
      version: 1n,
    });

    // Bán 5 viên từ thuốc chỉ có lô hết hạn -> bị chặn
    const saleExpired = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 5 }],
    });
    await expect(salesService.confirm(saleExpired.data.id)).rejects.toThrow();

    // Chọn dược sĩ kê đơn không tồn tại / đã nghỉ việc -> bị chặn ngay khi tạo đơn
    await expect(
      salesService.create(2, {
        prescribingPharmacistId: 999,
        items: [{ medicineId: 2, quantity: 5, isPrescribed: true }],
      }),
    ).rejects.toThrow(/Dược sĩ kê đơn/i);
  });

  it('TC03: Hai lượt bán đồng thời cạnh tranh cùng 1 lô chỉ còn 10 viên -> không bao giờ âm tồn', async () => {
    db.batches.push({
      id: 1,
      medicineId: 1,
      batchNumber: 'CONC-01',
      expiryDate: new Date('2028-05-01T00:00:00.000Z'),
      stockQuantity: 10,
      version: 1n,
    });

    const sale1 = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 8 }],
    });
    const sale2 = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 8 }],
    });

    const results = await Promise.allSettled([
      salesService.confirm(sale1.data.id),
      salesService.confirm(sale2.data.id),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect(db.batches[0].stockQuantity).toBe(2);
    expect(db.batches[0].stockQuantity).toBeGreaterThanOrEqual(0);
  });

  it('TC04: Xác nhận lặp (Idempotency BR09) trên phiếu nhập và hóa đơn chỉ cập nhật tồn đúng 1 lần', async () => {
    const gr = await goodsReceiptsService.create(3, {
      supplierId: 1,
      items: [
        {
          medicineId: 1,
          expectedBatchNumber: 'IDEM-01',
          expectedExpiryDate: '2028-10-10',
          quantity: 50,
          unitPrice: 1400,
        },
      ],
    });
    await goodsReceiptsService.confirm(gr.data.id);
    await goodsReceiptsService.confirm(gr.data.id); // Gọi xác nhận lần 2
    expect(db.batches[0].stockQuantity).toBe(50);

    const sale = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 15 }],
    });
    await salesService.confirm(sale.data.id);
    await salesService.confirm(sale.data.id); // Gọi xác nhận lần 2
    expect(db.batches[0].stockQuantity).toBe(35);
  });

  it('TC05: Bán 10 viên từ hai lô theo FEFO (lô hạn gần còn 6 + lô hạn xa còn 4) -> tổng xuất đúng 10', async () => {
    db.batches.push(
      {
        id: 1,
        medicineId: 1,
        batchNumber: 'FEFO-NEAR',
        expiryDate: new Date('2027-03-01T00:00:00.000Z'),
        stockQuantity: 6,
        version: 1n,
      },
      {
        id: 2,
        medicineId: 1,
        batchNumber: 'FEFO-FAR',
        expiryDate: new Date('2028-09-01T00:00:00.000Z'),
        stockQuantity: 20,
        version: 1n,
      },
    );

    const sale = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 10 }],
    });
    const confirmed = await salesService.confirm(sale.data.id);
    const allocations = confirmed.data.items[0].allocations;

    expect(allocations).toHaveLength(2);
    expect(allocations[0]).toMatchObject({ batchNumber: 'FEFO-NEAR', quantity: 6 });
    expect(allocations[1]).toMatchObject({ batchNumber: 'FEFO-FAR', quantity: 4 });
    expect(allocations.reduce((s, a) => s + a.quantity, 0)).toBe(10);
    expect(db.batches[0].stockQuantity).toBe(0);
    expect(db.batches[1].stockQuantity).toBe(16);
  });

  it('TC06: Lỗi ở bước lưu cuối của transaction -> hoàn tác toàn bộ, không trừ tồn dở dang (BR10)', async () => {
    db.batches.push({
      id: 1,
      medicineId: 1,
      batchNumber: 'ROLLBACK-01',
      expiryDate: new Date('2028-12-31T00:00:00.000Z'),
      stockQuantity: 40,
      version: 1n,
    });

    const sale = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 12 }],
    });

    db.failOnInvoiceUpdate = true;
    await expect(salesService.confirm(sale.data.id)).rejects.toThrow(
      'SIMULATED_FINAL_STEP_DB_FAILURE',
    );

    // Tồn kho và version phải được rollback nguyên vẹn về 40 và 1n
    expect(db.batches[0].stockQuantity).toBe(40);
    expect(db.batches[0].version).toBe(1n);
    expect(db.invoices[0].status).toBe('NHAP');
  });

  it('TC07: Kiểm kê đang chờ duyệt mà lô có biến động tồn (version thay đổi) -> tự động chuyển KIEM_TRA_LAI (BR14, BR18)', async () => {
    db.batches.push({
      id: 1,
      medicineId: 1,
      batchNumber: 'ST-LOT-01',
      expiryDate: new Date('2028-12-31T00:00:00.000Z'),
      stockQuantity: 100,
      version: 1n,
    });

    const st = await stocktakesService.create(3, {
      items: [{ batchId: 1, actualQuantity: 98, reason: 'Hư hỏng nhẹ bao bì' }],
    });
    await stocktakesService.submit(st.data.id);

    // Giữa lúc chờ duyệt, phát sinh 1 giao dịch bán 5 viên làm tăng version của lô từ 1n -> 2n
    const sale = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 5 }],
    });
    await salesService.confirm(sale.data.id);
    expect(db.batches[0].version).toBe(2n);

    // Quản lý bấm duyệt -> bị từ chối với lỗi STOCKTAKE_STALE và phiếu chuyển sang KIEM_TRA_LAI
    await expect(stocktakesService.approve(st.data.id, 1)).rejects.toThrow();
    const afterReject = await stocktakesService.findOne(st.data.id);
    expect(afterReject.data.status).toBe('KIEM_TRA_LAI');
    expect(db.batches[0].stockQuantity).toBe(95); // Chưa bị ghi đè thành 98
  });

  it('TC08 & TC11: Báo cáo chỉ tính chứng từ HOAN_TAT (bỏ NHAP/DA_HUY) và nhóm ngày theo completedAt ở múi giờ Asia/Ho_Chi_Minh', async () => {
    db.batches.push({
      id: 1,
      medicineId: 1,
      batchNumber: 'REP-LOT-01',
      expiryDate: new Date('2028-12-31T00:00:00.000Z'),
      stockQuantity: 200,
      version: 1n,
    });

    // Hóa đơn 1: Tạo nháp lúc 2026-10-14 23:30 giờ VN, nhưng hoàn tất lúc 2026-10-15 01:30 giờ VN (tức 2026-10-14T18:30:00.000Z UTC)
    const saleCompleted = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 10 }],
    });
    await salesService.confirm(saleCompleted.data.id);
    db.invoices[0].createdAt = new Date('2026-10-14T16:30:00.000Z'); // 23:30 ngày 14/10 giờ VN
    db.invoices[0].completedAt = new Date('2026-10-14T18:30:00.000Z'); // 01:30 ngày 15/10 giờ VN

    // Hóa đơn 2: Lưu nháp (NHAP)
    await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 20 }],
    });

    // Hóa đơn 3: Khách hủy đơn chờ (không thanh toán / không mua nữa) -> xóa bỏ hoàn toàn, không lưu vào lịch sử đơn hàng
    const saleCancelled = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 30 }],
    });
    await salesService.cancel(saleCancelled.data.id);
    expect(db.invoices.find((i) => i.id === saleCancelled.data.id)).toBeUndefined();

    // Lịch sử đơn hàng (findAll mặc định) chỉ trả về đúng 1 đơn đã mua (HOAN_TAT)
    const orderHistory = await salesService.findAll();
    expect(orderHistory.data).toHaveLength(1);
    expect(orderHistory.data[0].status).toBe('HOAN_TAT');

    const revReport = await reportsService.getRevenueReport();
    expect(revReport.data.completedInvoiceCount).toBe(1);
    expect(revReport.data.draftInvoiceCount).toBe(1);
    expect(revReport.data.cancelledInvoiceCount).toBe(0);
    expect(revReport.data.totalRevenue).toBe('20000');
    // TC11: Phải ghi nhận vào ngày 2026-10-15 theo Asia/Ho_Chi_Minh chứ không phải 2026-10-14 (UTC hay ngày tạo nháp)
    expect(revReport.data.daily).toHaveLength(1);
    expect(revReport.data.daily[0].date).toBe('2026-10-15');
  });

  it('TC10: Khi gặp xung đột Serialization (P2034 / 40001), hệ thống tự động retry toàn bộ transaction và không trừ tồn trùng', async () => {
    db.batches.push({
      id: 1,
      medicineId: 1,
      batchNumber: 'SER-RETRY-01',
      expiryDate: new Date('2028-12-31T00:00:00.000Z'),
      stockQuantity: 100,
      version: 1n,
    });

    const sale = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 15 }],
    });

    // Giả lập 2 lần xung đột serialization liên tiếp trước khi thành công ở lần thử thứ 3
    db.serializationFailuresRemaining = 2;

    const confirmed = await salesService.confirm(sale.data.id);
    expect(confirmed.data.status).toBe('HOAN_TAT');
    expect(db.serializationRetryCount).toBe(2);
    // Dù chạy lại 3 lần nhưng nhờ rollback mỗi lần retry, tồn chỉ giảm đúng 1 lần từ 100 -> 85
    expect(db.batches[0].stockQuantity).toBe(85);
    expect(db.batches[0].version).toBe(2n);
  });

  it('TC12: Mua lẻ OTC không sinh đơn kê; mua thuốc theo liều kê / Rx tại quầy ghi nhận rõ cả Nhân viên bán và Dược sĩ kê đơn của nhà thuốc', async () => {
    db.batches.push(
      {
        id: 1,
        medicineId: 1,
        batchNumber: 'OTC-01',
        expiryDate: new Date('2028-12-31T00:00:00.000Z'),
        stockQuantity: 100,
        version: 1n,
      },
      {
        id: 2,
        medicineId: 2,
        batchNumber: 'RX-AUG-01',
        expiryDate: new Date('2028-12-31T00:00:00.000Z'),
        stockQuantity: 100,
        version: 1n,
      },
    );

    // 1. Mua lẻ thuần túy (Hapacol OTC, không tính liều) -> không tạo đơn kê, prescribingPharmacist = null
    const retailSale = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 10, isPrescribed: false }],
    });
    expect(retailSale.data.prescriptionId).toBeNull();
    expect(retailSale.data.prescribingPharmacist).toBeNull();
    expect(retailSale.data.staff.id).toBe(2);

    // 2. Nhân viên bán (#2) thu ngân cho đơn có thuốc kê liều do Dược sĩ #1 kê tại quầy
    const counterRxSale = await salesService.create(2, {
      customerId: 1,
      prescribingPharmacistId: 1,
      items: [
        {
          medicineId: 2,
          quantity: 14,
          isPrescribed: true,
          instruction: 'Ngày uống 2 lần, mỗi lần 1 viên (Sau ăn) — Dùng trong 7 ngày',
        },
        {
          medicineId: 1,
          quantity: 6,
          isPrescribed: false,
        },
      ],
    });
    expect(counterRxSale.data.staff.id).toBe(2);
    expect(counterRxSale.data.prescribingPharmacist?.id).toBe(1);
    expect(counterRxSale.data.prescription?.items).toHaveLength(1);
    expect(counterRxSale.data.prescription?.items?.[0].prescribedQuantity).toBe(14);

    // 3. Hoàn tất thu tiền -> trừ tồn FEFO và giữ nguyên thông tin người bán (#2) + dược sĩ kê đơn (#1)
    const confirmed = await salesService.confirm(counterRxSale.data.id);
    expect(confirmed.data.status).toBe('HOAN_TAT');
    expect(confirmed.data.staff.id).toBe(2);
    expect(confirmed.data.prescribingPharmacist?.id).toBe(1);
    expect(db.batches[1].stockQuantity).toBe(86);
    expect(db.batches[0].stockQuantity).toBe(94);
  });

  it('TC13: Quản lý định danh lô nghiêm ngặt theo (medicineId, batchNumber): chặn lô hết hạn, chặn lệch hạn dùng cùng số lô, và giữ tách biệt 2 số lô khác nhau cùng hạn dùng', async () => {
    // 1. Chặn nhập lô đã hết hạn
    await expect(
      goodsReceiptsService.create(3, {
        supplierId: 1,
        items: [
          {
            medicineId: 1,
            expectedBatchNumber: 'EXP-BATCH',
            expectedExpiryDate: '2020-05-01',
            quantity: 50,
            unitPrice: 1400,
          },
        ],
      }),
    ).rejects.toThrow(/hết hạn/i);

    // 2. Nhập lô LOT-A hạn 2028-06-30 và lô LOT-B cùng hạn 2028-06-30 -> phải tạo 2 lô độc lập (không gộp nhầm theo HSD)
    const grTwoLotsSameExpiry = await goodsReceiptsService.create(3, {
      supplierId: 1,
      items: [
        {
          medicineId: 1,
          expectedBatchNumber: 'LOT-A',
          expectedExpiryDate: '2028-06-30',
          quantity: 40,
          unitPrice: 1450,
        },
        {
          medicineId: 1,
          expectedBatchNumber: 'LOT-B',
          expectedExpiryDate: '2028-06-30',
          quantity: 60,
          unitPrice: 1500,
        },
      ],
    });
    await goodsReceiptsService.confirm(grTwoLotsSameExpiry.data.id);
    expect(db.batches).toHaveLength(2);
    expect(db.medicines[0].costPrice?.toString()).toBe('1500');

    // 3. Nhập lại số lô LOT-A nhưng khai sai hạn dùng (2029-01-01 != 2028-06-30) -> bị chặn ngay từ bước tạo phiếu nháp (409 BATCH_EXPIRY_MISMATCH)
    await expect(
      goodsReceiptsService.create(3, {
        supplierId: 1,
        items: [
          {
            medicineId: 1,
            expectedBatchNumber: 'LOT-A',
            expectedExpiryDate: '2029-01-01',
            quantity: 20,
            unitPrice: 1500,
          },
        ],
      }),
    ).rejects.toThrow(/đã tồn tại trong kho với hạn dùng/i);
  });

  it('TC14: Báo cáo tài chính tính chính xác Giá vốn (COGS) & Lợi nhuận gộp theo lô xuất, và Báo cáo xuất nhập tồn bảo toàn đẳng thức Tồn đầu + Nhập - Xuất + Kiểm kê = Tồn cuối', async () => {
    // Nhập 100 viên Hapacol giá vốn 1,500đ/viên (giá bán lẻ 2,000đ/viên) vào ngày 2026-10-01
    const gr = await goodsReceiptsService.create(3, {
      supplierId: 1,
      items: [
        {
          medicineId: 1,
          expectedBatchNumber: 'COGS-01',
          expectedExpiryDate: '2028-12-31',
          quantity: 100,
          unitPrice: 1500,
        },
      ],
    });
    await goodsReceiptsService.confirm(gr.data.id);
    db.goodsReceipts[0].completedAt = new Date('2026-10-01T03:00:00.000Z');

    // Bán 20 viên vào ngày 2026-10-10 -> Doanh thu = 40,000; Giá vốn = 30,000; Lãi gộp = 10,000; Tồn cuối = 80
    const sale = await salesService.create(2, {
      items: [{ medicineId: 1, quantity: 20 }],
    });
    await salesService.confirm(sale.data.id);
    db.invoices[0].completedAt = new Date('2026-10-10T04:00:00.000Z');

    const rev = await reportsService.getRevenueReport('2026-10-05', '2026-10-15');
    expect(rev.data.totalRevenue).toBe('40000');
    expect(rev.data.totalCogs).toBe('30000');
    expect(rev.data.grossProfit).toBe('10000');

    // Kiểm tra xuất nhập tồn kỳ 2026-10-05 -> 2026-10-15:
    // Trước ngày 05/10 đã nhập 100 -> openingStock = 100, importedQuantity trong kỳ = 0, exportedQuantity = 20, closingStock = 80
    const invReport = await reportsService.getInventoryReport('2026-10-05', '2026-10-15');
    const row = invReport.data.rows.find((r) => r.medicineId === 1)!;
    expect(row.openingStock).toBe(100);
    expect(row.importedQuantity).toBe(0);
    expect(row.exportedQuantity).toBe(20);
    expect(row.closingStock).toBe(80);
    expect(row.openingStock + row.importedQuantity - row.exportedQuantity + row.stocktakeAdjustment).toBe(
      row.closingStock,
    );
  });

  it('TC15: An toàn quản trị nhân sự: chặn tự khóa tài khoản đang đăng nhập và chặn gỡ/khóa Quản lý (QUAN_LY) cuối cùng', async () => {
    // Quản lý #1 tự khóa chính mình -> bị chặn
    await expect(usersService.update(1, { accountActive: false }, 1)).rejects.toThrow(
      /tự khóa tài khoản/i,
    );
    // Kể cả người khác gọi (hoặc không truyền actor) khóa QUAN_LY duy nhất #1 -> bị chặn
    await expect(usersService.update(1, { isActive: false }, 99)).rejects.toThrow(
      /cuối cùng của hệ thống/i,
    );
    // Gỡ vai trò QUAN_LY khỏi quản lý duy nhất #1 -> bị chặn
    await expect(usersService.updateRoles(1, ['BAN_THUOC'], 1)).rejects.toThrow(/tự gỡ vai trò/i);
    await expect(usersService.updateRoles(1, ['BAN_THUOC'], 99)).rejects.toThrow(
      /ít nhất 1 tài khoản Quản lý/i,
    );
    // Nhưng cho phép Quản lý #1 kiêm nhiệm thêm quyền BAN_THUOC (giữ nguyên QUAN_LY) -> thành công!
    const multiRole = await usersService.updateRoles(1, ['QUAN_LY', 'BAN_THUOC'], 1);
    expect(multiRole.data.account?.roles).toEqual(['QUAN_LY', 'BAN_THUOC']);
  });

  it('TC16: Tạm giữ tồn kho cho Đơn chờ (Held Draft Reservation): thuốc còn 8 viên, khách 1 giữ đơn chờ 6 viên -> khách 2 chỉ mua được tối đa 2 viên còn lại', async () => {
    db.batches.push({
      id: 1,
      medicineId: 1,
      batchNumber: 'HELD-01',
      expiryDate: new Date('2028-09-01T00:00:00.000Z'),
      stockQuantity: 8,
      version: 1n,
    });

    // 1. Khách 1 mua 6 viên và bấm Tạm giữ / Khách chờ (NHAP) để ra lấy tiền
    const heldDraft = await salesService.create(2, {
      respectHeldStock: true,
      items: [{ medicineId: 1, quantity: 6 }],
    });
    expect(heldDraft.data.status).toBe('NHAP');
    expect(db.batches[0].stockQuantity).toBe(8);

    // 2. Khách 2 vào mua 5 viên (Thanh toán ngay hoặc Tạm giữ mới) -> bị chặn vì chỉ còn 8 - 6 = 2 viên có thể bán
    await expect(
      salesService.create(2, {
        confirmImmediately: true,
        items: [{ medicineId: 1, quantity: 5 }],
      }),
    ).rejects.toThrow(/chỉ còn 2 Viên có thể bán.*đang tạm giữ 6 Viên ở đơn chờ/i);

    await expect(
      salesService.create(2, {
        respectHeldStock: true,
        items: [{ medicineId: 1, quantity: 5 }],
      }),
    ).rejects.toThrow(/chỉ còn 2 Viên có thể bán.*đang tạm giữ 6 Viên ở đơn chờ/i);

    // 3. Khách 2 mua đúng 2 viên còn lại -> thành công, kho thực tế còn 6 viên dành cho Khách 1
    const customer2Sale = await salesService.create(2, {
      confirmImmediately: true,
      items: [{ medicineId: 1, quantity: 2 }],
    });
    expect(customer2Sale.data.status).toBe('HOAN_TAT');
    expect(db.batches[0].stockQuantity).toBe(6);

    // 4. Khách 1 quay lại thanh toán đơn chờ 6 viên của chính mình -> thành công, kho về 0
    const customer1Completed = await salesService.update(heldDraft.data.id, {
      confirmImmediately: true,
      items: [{ medicineId: 1, quantity: 6 }],
    });
    expect(customer1Completed.data.status).toBe('HOAN_TAT');
    expect(db.batches[0].stockQuantity).toBe(0);
  });
});
