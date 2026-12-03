import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Quy chuẩn Quản lý Hạn sử dụng 3 Mốc (6 tháng - 3 tháng - 1 tháng) & Thiết lập Hạn cảnh báo riêng cho từng loại thuốc (Chuẩn GPP)
 * - Cho phép Thủ kho (QUAN_LY_KHO) và Quản lý (QUAN_LY) thiết lập riêng cho từng loại thuốc:
 *   + expiryWarningDays: Số ngày cảnh báo sắp hết hạn trước hạn dùng của riêng thuốc đó (mặc định 90 ngày cho thuốc ngắn ngày, 180 ngày cho thuốc dài ngày).
 *   + stopSaleThresholdDays: Số ngày khóa bán trước hạn dùng của riêng thuốc đó (mặc định 30 ngày cho thuốc ngắn ngày, 90 ngày cho thuốc dài ngày).
 */

export const GPP_EXPIRY_MILESTONES = {
  /** Mốc 6 tháng (180 ngày): Bật cảnh báo vàng & ưu tiên xuất FEFO */
  WARNING_SIX_MONTHS_DAYS: 180,
  /** Mốc 3 tháng (90 ngày): Khóa bán thuốc dài ngày/mãn tính; phân loại đổi trả NCC */
  LONG_TERM_STOP_SALE_DAYS: 90,
  /** Mốc 1 tháng (30 ngày): Khóa bán tuyệt đối mọi loại thuốc & biệt trữ chờ hủy */
  SHORT_TERM_STOP_SALE_DAYS: 30,
  /** Khoảng đệm dự phòng bệnh nhân quên liều / uống trễ (7 ngày) */
  TREATMENT_SAFETY_BUFFER_DAYS: 7,
} as const;

export type MedicineTreatmentCategory = 'NGAN_NGAY' | 'DAI_NGAY';

export interface MedicineExpiryPolicy {
  medicineId: number;
  expiryWarningDays?: number;
  stopSaleThresholdDays?: number;
}

const POLICY_FILE = path.join(process.cwd(), '.medicine-expiry-policies.json');
const policyMap = new Map<number, MedicineExpiryPolicy>();
let loadedOnce = false;

function ensurePoliciesLoaded(): void {
  if (loadedOnce) return;
  loadedOnce = true;
  try {
    if (fs.existsSync(POLICY_FILE)) {
      const raw = fs.readFileSync(POLICY_FILE, 'utf8');
      const arr = JSON.parse(raw) as MedicineExpiryPolicy[];
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item && typeof item.medicineId === 'number') {
            policyMap.set(item.medicineId, item);
          }
        }
      }
    }
  } catch {
    // ignore
  }
}

function savePolicies(): void {
  try {
    fs.writeFileSync(
      POLICY_FILE,
      JSON.stringify(Array.from(policyMap.values()), null, 2),
      'utf8',
    );
  } catch {
    // ignore
  }
}

export function setMedicineExpiryPolicy(
  medicineId: number,
  update: { expiryWarningDays?: number; stopSaleThresholdDays?: number },
): MedicineExpiryPolicy {
  ensurePoliciesLoaded();
  const id = Number(medicineId);
  const existing = policyMap.get(id) ?? { medicineId: id };
  const next: MedicineExpiryPolicy = {
    medicineId: id,
    expiryWarningDays:
      update.expiryWarningDays !== undefined
        ? Math.min(3650, Math.max(1, Math.round(Number(update.expiryWarningDays))))
        : existing.expiryWarningDays,
    stopSaleThresholdDays:
      update.stopSaleThresholdDays !== undefined
        ? Math.min(3650, Math.max(0, Math.round(Number(update.stopSaleThresholdDays))))
        : existing.stopSaleThresholdDays,
  };
  policyMap.set(id, next);
  savePolicies();
  return next;
}

const LONG_TERM_KEYWORDS = [
  'huyết áp',
  'tiểu đường',
  'đái tháo đường',
  'tim mạch',
  'mỡ máu',
  'cholesterol',
  'mãn tính',
  'thực phẩm chức năng',
  'tpcn',
  'bổ não',
  'bổ gan',
  'bổ khớp',
  'glucosamin',
  'omega',
  'ginkgo',
  'amlodipin',
  'losartan',
  'valsartan',
  'telmisartan',
  'perindopril',
  'bisoprolol',
  'metformin',
  'gliclazid',
  'atorvastatin',
  'rosuvastatin',
  'fenofibrat',
];

export function getMedicineTreatmentCategory(med: {
  name?: string | null;
  activeIngredient?: string | null;
  dosageForm?: string | null;
  packagingSpec?: string | null;
}): MedicineTreatmentCategory {
  const combined = `${med.name ?? ''} ${med.activeIngredient ?? ''} ${med.dosageForm ?? ''}`.toLowerCase();
  if (LONG_TERM_KEYWORDS.some((kw) => combined.includes(kw))) {
    return 'DAI_NGAY';
  }
  return 'NGAN_NGAY';
}

export function getStopSaleThresholdDays(med: {
  id?: number;
  name?: string | null;
  activeIngredient?: string | null;
  dosageForm?: string | null;
  packagingSpec?: string | null;
}): number {
  ensurePoliciesLoaded();
  if (med.id !== undefined) {
    const custom = policyMap.get(Number(med.id))?.stopSaleThresholdDays;
    if (custom !== undefined && Number.isFinite(custom) && custom >= 0) {
      return custom;
    }
  }
  return getMedicineTreatmentCategory(med) === 'DAI_NGAY'
    ? GPP_EXPIRY_MILESTONES.LONG_TERM_STOP_SALE_DAYS
    : GPP_EXPIRY_MILESTONES.SHORT_TERM_STOP_SALE_DAYS;
}

export function getExpiryWarningDays(med: {
  id?: number;
  name?: string | null;
  activeIngredient?: string | null;
  dosageForm?: string | null;
  packagingSpec?: string | null;
}): number {
  ensurePoliciesLoaded();
  if (med.id !== undefined) {
    const custom = policyMap.get(Number(med.id))?.expiryWarningDays;
    if (custom !== undefined && Number.isFinite(custom) && custom > 0) {
      return custom;
    }
  }
  return getMedicineTreatmentCategory(med) === 'DAI_NGAY'
    ? GPP_EXPIRY_MILESTONES.WARNING_SIX_MONTHS_DAYS
    : 90;
}

export function computeDaysUntilExpiry(expiryDate: Date, today: Date): number {
  return Math.ceil(
    (expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
}

export function extractTreatmentDaysFromInstruction(
  instruction?: string | null,
): number {
  if (!instruction) return 0;
  const match =
    instruction.match(/(?:trong|dùng|uống)\s*(\d+)\s*ngày/i) ??
    instruction.match(/(\d+)\s*ngày/i);
  if (!match) return 0;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.min(365, Math.round(parsed))
    : 0;
}

export function getRequiredRemainingDaysForSale(
  med: {
    id?: number;
    name?: string | null;
    activeIngredient?: string | null;
    dosageForm?: string | null;
    packagingSpec?: string | null;
  },
  treatmentDays = 0,
): number {
  const stopSaleDays = getStopSaleThresholdDays(med);
  const safeTreatmentDays =
    treatmentDays > 0
      ? treatmentDays + GPP_EXPIRY_MILESTONES.TREATMENT_SAFETY_BUFFER_DAYS
      : 0;
  return Math.max(stopSaleDays + 1, safeTreatmentDays);
}

export function isBatchEligibleForSale(
  expiryDate: Date,
  today: Date,
  med: {
    id?: number;
    name?: string | null;
    activeIngredient?: string | null;
    dosageForm?: string | null;
    packagingSpec?: string | null;
  },
  treatmentDays = 0,
): boolean {
  if (expiryDate < today) return false;
  const daysLeft = computeDaysUntilExpiry(expiryDate, today);
  const requiredDays = getRequiredRemainingDaysForSale(med, treatmentDays);
  return daysLeft >= requiredDays;
}
