const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';

export type RoleName = 'QUAN_LY' | 'QUAN_LY_KHO' | 'BAN_THUOC';

export interface AuthUser {
  id: number;
  username: string;
  staffId: number;
  fullName: string;
  phone: string | null;
  roles: RoleName[];
}

export interface StaffRecord {
  id: number;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  account: {
    id: number;
    staffId: number;
    username: string;
    isActive: boolean;
    roles: RoleName[];
  } | null;
}

export interface MedicineBatchRecord {
  id: number;
  medicineId: number;
  batchNumber: string;
  expiryDate: string;
  stockQuantity: number;
  version: number;
  isExpired: boolean;
  isStopSaleLocked?: boolean;
  daysUntilExpiry: number;
}

export interface MedicineRecord {
  id: number;
  name: string;
  activeIngredient: string | null;
  dosage: string | null;
  dosageForm: string | null;
  unit: string;
  price: string;
  requiresPrescription: boolean;
  warningThreshold: number;
  expiryWarningDays?: number;
  isActive: boolean;
  treatmentCategory?: 'NGAN_NGAY' | 'DAI_NGAY';
  stopSaleThresholdDays?: number;
  supplierId?: number | null;
  supplierName?: string | null;
  manufacturer?: string | null;
  packagingSpec?: string | null;
  costPrice?: string | null;
  imageUrl?: string | null;
  sellableStock: number;
  totalStock: number;
  batches: MedicineBatchRecord[];
  pendingStatusApproval?: {
    medicineId: number;
    targetIsActive: boolean;
    requestedById: number;
    requestedByName: string;
    requestedAt: string;
  } | null;
  approvalEvent?: 'REQUESTED' | 'DIRECT' | 'APPROVED' | 'REJECTED';
}

export interface SupplierRecord {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  receiptCount: number;
}

export interface GoodsReceiptItemRecord {
  id: number;
  receiptId: number;
  medicineId: number;
  expectedBatchNumber: string;
  expectedExpiryDate: string;
  batchId: number | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  medicine: {
    id: number;
    name: string;
    unit: string;
    dosage: string | null;
  };
  batch: {
    id: number;
    batchNumber: string;
    expiryDate: string;
    stockQuantity: number;
    version: number;
  } | null;
}

export interface GoodsReceiptRecord {
  id: number;
  supplierId: number;
  staffId: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  totalAmount: string;
  status: 'NHAP' | 'HOAN_TAT' | 'DA_HUY';
  supplier: { id: number; name: string; phone: string | null };
  staff: { id: number; fullName: string };
  items: GoodsReceiptItemRecord[];
}

export interface InventoryLotRecord {
  id: number;
  medicineId: number;
  batchNumber: string;
  expiryDate: string;
  stockQuantity: number;
  version: number;
  daysUntilExpiry: number;
  isExpired: boolean;
  isStopSaleLocked?: boolean;
  stopSaleThresholdDays?: number;
  expiryWarningDays?: number;
  treatmentCategory?: 'NGAN_NGAY' | 'DAI_NGAY';
  isNearExpiry: boolean;
  lotStatus: 'CON_HAN' | 'SAP_HET_HAN' | 'HET_HAN';
  medicine: {
    id: number;
    name: string;
    activeIngredient: string | null;
    dosage: string | null;
    dosageForm: string | null;
    packagingSpec?: string | null;
    manufacturer?: string | null;
    unit: string;
    price: string;
    requiresPrescription: boolean;
    warningThreshold: number;
    isActive: boolean;
  };
}

export interface InventoryAlertsData {
  lowStockMedicines: Array<{
    id: number;
    name: string;
    activeIngredient?: string | null;
    dosage?: string | null;
    dosageForm?: string | null;
    packagingSpec?: string | null;
    requiresPrescription?: boolean;
    price?: string;
    unit: string;
    sellableStock: number;
    expiredStock?: number;
    totalStock?: number;
    warningThreshold: number;
    nearestExpiryDate?: string | null;
  }>;
  nearExpiryBatches: Array<{
    id: number;
    medicineId: number;
    medicineName: string;
    activeIngredient?: string | null;
    dosage?: string | null;
    dosageForm?: string | null;
    requiresPrescription?: boolean;
    unit: string;
    batchNumber: string;
    expiryDate: string;
    stockQuantity: number;
    daysUntilExpiry: number;
    expiryWarningDays?: number;
    stopSaleThresholdDays?: number;
  }>;
  expiredBatches: Array<{
    id: number;
    medicineId: number;
    medicineName: string;
    activeIngredient?: string | null;
    dosage?: string | null;
    dosageForm?: string | null;
    requiresPrescription?: boolean;
    unit: string;
    batchNumber: string;
    expiryDate: string;
    stockQuantity: number;
    daysUntilExpiry: number;
    expiryWarningDays?: number;
    stopSaleThresholdDays?: number;
  }>;
  totalAlerts: number;
}

export interface StocktakeItemRecord {
  id: number;
  stocktakeId: number;
  batchId: number;
  systemQuantity: number;
  recordedVersion: number;
  recordedAt: string;
  actualQuantity: number;
  discrepancy: number;
  reason: string | null;
  isStale: boolean;
  batch: {
    id: number;
    medicineId: number;
    batchNumber: string;
    expiryDate: string;
    currentStockQuantity: number;
    currentVersion: number;
    medicine: {
      id: number;
      name: string;
      unit: string;
      dosage: string | null;
    };
  };
}

export interface StocktakeRecord {
  id: number;
  createdById: number;
  approvedById: number | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  status: 'NHAP' | 'CHO_DUYET' | 'DA_DUYET' | 'KIEM_TRA_LAI';
  creator: { id: number; fullName: string };
  approver: { id: number; fullName: string } | null;
  items: StocktakeItemRecord[];
}

export interface CustomerRecord {
  id: number;
  fullName: string;
  phone: string | null;
  invoiceCount: number;
  totalSpent: string;
}

export interface PrescriptionItemRecord {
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
}

export interface PrescriptionRecord {
  id: number;
  prescriptionDate: string;
  prescriberName: string;
  patientName: string;
  buyerName: string | null;
  imageUrl: string | null;
  reviewedByStaffId: number | null;
  reviewedAt: string | null;
  reviewedByStaff: { id: number; fullName: string } | null;
  isReviewed: boolean;
  activeInvoiceId: number | null;
  activeInvoiceStatus: string | null;
  canUseForSale: boolean;
  items: PrescriptionItemRecord[];
}

export interface BatchAllocationRecord {
  id: number;
  invoiceItemId: number;
  batchId: number;
  quantity: number;
  batchNumber: string;
  expiryDate: string;
}

export interface InvoiceItemRecord {
  id: number;
  invoiceId: number;
  medicineId: number;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  medicine: {
    id: number;
    name: string;
    unit: string;
    dosage: string | null;
    requiresPrescription: boolean;
  };
  allocations: BatchAllocationRecord[];
}

export interface PharmacistOptionRecord {
  id: number;
  fullName: string;
  phone: string | null;
  roles: RoleName[];
}

export interface InvoiceRecord {
  id: number;
  staffId: number;
  customerId: number | null;
  prescriptionId: number | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  consultationNote: string | null;
  totalAmount: string;
  status: 'NHAP' | 'HOAN_TAT' | 'DA_HUY';
  staff: { id: number; fullName: string };
  prescribingPharmacist?: { id: number; fullName: string } | null;
  customer: { id: number; fullName: string; phone: string | null } | null;
  prescription: {
    id: number;
    patientName: string;
    prescriberName: string;
    prescriptionDate: string;
    reviewedByStaffId: number | null;
    reviewedAt: string | null;
    reviewedByStaff: { id: number; fullName: string } | null;
    items?: PrescriptionItemRecord[];
  } | null;
  items: InvoiceItemRecord[];
}

export interface RevenueReportData {
  timezone: string;
  totalRevenue: string;
  totalCogs: string;
  grossProfit: string;
  completedInvoiceCount: number;
  draftInvoiceCount: number;
  cancelledInvoiceCount: number;
  daily: Array<{
    date: string;
    invoiceCount: number;
    itemQuantity: number;
    revenue: string;
    cogs: string;
    grossProfit: string;
  }>;
}

export interface TopMedicineRow {
  medicineId: number;
  name: string;
  activeIngredient: string | null;
  unit: string;
  requiresPrescription: boolean;
  quantitySold: number;
  revenue: string;
  invoiceCount: number;
}

export interface InventoryReportData {
  totalImportValue: string;
  confirmedReceiptCount: number;
  approvedStocktakeCount: number;
  rows: Array<{
    medicineId: number;
    name: string;
    unit: string;
    requiresPrescription: boolean;
    warningThreshold: number;
    openingStock: number;
    importedQuantity: number;
    exportedQuantity: number;
    stocktakeAdjustment: number;
    closingStock: number;
    sellableStock: number;
    expiredStock: number;
    totalPhysicalStock: number;
    isLowStock: boolean;
  }>;
}

export interface MedicineAvailabilityData {
  medicine: MedicineRecord;
  sellableBatches: MedicineBatchRecord[];
  expiredBatches: MedicineBatchRecord[];
  receiptHistory: Array<{
    receiptId: number;
    status: string;
    createdAt: string;
    completedAt: string | null;
    supplierName: string;
    staffName: string;
    expectedBatchNumber: string;
    expectedExpiryDate: string;
    quantity: number;
    unitPrice: string;
  }>;
  saleHistory: Array<{
    invoiceId: number;
    status: string;
    createdAt: string;
    completedAt: string | null;
    customerName: string;
    staffName: string;
    quantity: number;
    unitPrice: string;
    allocations: Array<{
      batchNumber: string;
      expiryDate: string;
      quantity: number;
    }>;
  }>;
  stocktakeHistory: Array<{
    stocktakeId: number;
    status: string;
    createdAt: string;
    completedAt: string | null;
    batchNumber: string;
    systemQuantity: number;
    actualQuantity: number;
    discrepancy: number;
    reason: string | null;
  }>;
}

export interface ProfileActivityItem {
  id: string;
  category: 'BAN_HANG' | 'DON_THUOC' | 'NHAP_KHO' | 'KIEM_KE';
  title: string;
  subtitle: string;
  timestamp: string;
  status: string;
  href: string;
}

export interface MyProfileSummaryData {
  user: AuthUser;
  stats: {
    completedInvoicesCount: number;
    draftInvoicesCount: number;
    totalSalesRevenue: string;
    prescriptionsReviewedCount: number;
    confirmedReceiptsCount: number;
    stocktakesCreatedCount: number;
    stocktakesApprovedCount: number;
  };
  recentActivities: ProfileActivityItem[];
}

export type HealthResponse = { data: { status: string; service: string } };

export type RealtimeDomain =
  | 'SALES'
  | 'GOODS_RECEIPTS'
  | 'STOCKTAKES'
  | 'MEDICINES'
  | 'INVENTORY'
  | 'CUSTOMERS'
  | 'SUPPLIERS'
  | 'USERS'
  | 'PRESCRIPTIONS'
  | 'PROFILE'
  | 'SYSTEM';

export interface RealtimeEventPayload {
  id: string;
  timestamp: string;
  domain: RealtimeDomain;
  action: string;
  title: string;
  message: string;
  href: string;
  tone: 'success' | 'info' | 'warning' | 'danger';
  kind: 'pending' | 'result';
}

// ============================================================================
// AUTH SESSION, FAST CACHE & REALTIME SYNC ENGINE
// ============================================================================

const AUTH_STORAGE_KEY = 'pharmacy_auth_session_v1';
const JWT_STORAGE_KEY = 'pharmacy_jwt_token';
const LEGACY_MOCK_DB_KEY = 'pharmacy_relational_db_v1';
const NEAR_EXPIRY_DAYS_STORAGE_KEY = 'pharmacy_near_expiry_days_v1';
const SESSION_FAST_CACHE_KEY = 'pharmacy_fast_cache_v1';
const REALTIME_CHANNEL_NAME = 'pharmacy_realtime_bus_v1';

const UNAUTHENTICATED_USER_PLACEHOLDER: AuthUser = {
  id: 0,
  username: '',
  staffId: 0,
  fullName: '',
  phone: null,
  roles: [],
};

if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(LEGACY_MOCK_DB_KEY);
  } catch {
    // ignore storage access errors
  }
}

export function getStoredAuthUserOrNull(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (
      !parsed ||
      typeof parsed.id !== 'number' ||
      parsed.id <= 0 ||
      !parsed.username ||
      !Array.isArray(parsed.roles)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getStoredAuthUser(): AuthUser {
  return getStoredAuthUserOrNull() ?? UNAUTHENTICATED_USER_PLACEHOLDER;
}

const API_CACHE_TTL_MS = 15_000;
const apiGetCache = new Map<string, { data: unknown; timestamp: number }>();
const inFlightGetRequests = new Map<string, Promise<unknown>>();
let sessionCacheHydrated = false;
let saveCacheTimer: number | null = null;

function hydrateSessionCacheOnce(): void {
  if (sessionCacheHydrated || typeof window === 'undefined') return;
  sessionCacheHydrated = true;
  try {
    const raw = window.sessionStorage.getItem(SESSION_FAST_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Array<
      [string, { data: unknown; timestamp: number }]
    >;
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const [k, v] of parsed) {
      if (v && typeof v.timestamp === 'number' && now - v.timestamp < API_CACHE_TTL_MS) {
        apiGetCache.set(k, v);
      }
    }
  } catch {
    // ignore
  }
}

function schedulePersistSessionCache(): void {
  if (typeof window === 'undefined') return;
  if (saveCacheTimer !== null) return;
  saveCacheTimer = window.setTimeout(() => {
    saveCacheTimer = null;
    try {
      const entries = Array.from(apiGetCache.entries()).slice(-40);
      window.sessionStorage.setItem(
        SESSION_FAST_CACHE_KEY,
        JSON.stringify(entries),
      );
    } catch {
      // ignore quota errors
    }
  }, 80);
}

export function clearApiGetCache(): void {
  apiGetCache.clear();
  inFlightGetRequests.clear();
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(SESSION_FAST_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

let lastLocalMutationTs = 0;
let broadcastChannel: BroadcastChannel | null = null;

function getRealtimeChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
    } catch {
      broadcastChannel = null;
    }
  }
  return broadcastChannel;
}

export function getLastLocalMutationTs(): number {
  return lastLocalMutationTs;
}

export function notifyCrossTabMutation(reason = 'mutation'): void {
  if (typeof window === 'undefined') return;
  const ch = getRealtimeChannel();
  if (ch) {
    try {
      ch.postMessage({ type: 'DB_UPDATED', reason, ts: Date.now() });
    } catch {
      // ignore
    }
  }
}

export function setStoredAuthUser(
  user: AuthUser,
  token?: string,
  emitEvent = true,
): void {
  if (typeof window === 'undefined') return;
  const prevRaw = window.localStorage.getItem(AUTH_STORAGE_KEY);
  const nextRaw = JSON.stringify(user);
  const prevToken = window.localStorage.getItem(JWT_STORAGE_KEY);

  window.localStorage.setItem(AUTH_STORAGE_KEY, nextRaw);
  if (token) {
    window.localStorage.setItem(JWT_STORAGE_KEY, token);
  }

  const userChanged = prevRaw !== nextRaw;
  const tokenChanged = Boolean(token && token !== prevToken);

  if (userChanged || tokenChanged) {
    clearApiGetCache();
  }

  if (emitEvent && (userChanged || tokenChanged)) {
    window.dispatchEvent(new Event('pharmacy-auth-updated'));
  }
}

export function clearStoredAuthSession(emitExpired = false): void {
  if (typeof window === 'undefined') return;
  const hadSession =
    Boolean(window.localStorage.getItem(AUTH_STORAGE_KEY)) ||
    Boolean(window.localStorage.getItem(JWT_STORAGE_KEY));

  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  window.localStorage.removeItem(JWT_STORAGE_KEY);
  clearApiGetCache();

  // Chỉ phát sự kiện hết hạn phiên một lần duy nhất khi thực sự có phiên vừa bị xóa.
  // Tuyệt đối KHÔNG phát 'pharmacy-auth-updated' khi xóa phiên để tránh kích hoạt
  // các trang đang mở gọi lại API bảo vệ và gây vòng lặp 401 vô hạn.
  if (emitExpired && hadSession) {
    window.dispatchEvent(new Event('pharmacy-auth-expired'));
  }
}

function getStoredJwtToken(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(JWT_STORAGE_KEY);
  if (!raw || raw === 'local-jwt-session') return null;
  return raw;
}

function extractErrorMessage(errBody: unknown, status: number): string {
  if (errBody && typeof errBody === 'object') {
    const rec = errBody as Record<string, unknown>;
    const nestedErr = rec.error as Record<string, unknown> | undefined;
    const rawMsg = nestedErr?.message ?? rec.message;
    if (Array.isArray(rawMsg)) {
      return rawMsg.map((x) => String(x)).join('; ');
    }
    if (typeof rawMsg === 'string' && rawMsg.trim()) {
      return rawMsg;
    }
    if (rawMsg && typeof rawMsg === 'object') {
      const innerMsg = (rawMsg as Record<string, unknown>).message;
      if (typeof innerMsg === 'string' && innerMsg.trim()) {
        return innerMsg;
      }
    }
  }
  if (status === 401) {
    return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.';
  }
  if (status === 403) {
    return 'Tài khoản hiện tại không có quyền thực hiện chức năng này.';
  }
  return `Yêu cầu thất bại (HTTP ${status}).`;
}

async function performRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const jwt = getStoredJwtToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    ...((options?.headers as Record<string, string> | undefined) ?? {}),
  };

  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      credentials: 'include',
      headers,
      cache: 'no-store',
    });
  } catch {
    throw new Error(
      'Không thể kết nối tới máy chủ Backend API. Vui lòng kiểm tra dịch vụ đang chạy.',
    );
  }

  const contentType = res.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;

  if (res.status === 401 && path !== '/auth/login') {
    if (jwt === getStoredJwtToken()) clearStoredAuthSession(true);
    throw new Error(extractErrorMessage(body, 401));
  }

  if (!res.ok) {
    throw new Error(extractErrorMessage(body, res.status));
  }

  return body as T;
}

async function apiRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  hydrateSessionCacheOnce();
  const method = (options?.method ?? 'GET').toUpperCase();

  if (method !== 'GET') {
    lastLocalMutationTs = Date.now();
    clearApiGetCache();
    const res = await performRequest<T>(path, options);
    if (
      typeof window !== 'undefined' &&
      path !== '/auth/login' &&
      path !== '/auth/logout'
    ) {
      lastLocalMutationTs = Date.now();
      clearApiGetCache();
      window.dispatchEvent(new Event('pharmacy-db-updated'));
      notifyCrossTabMutation(path);
    }
    return res;
  }

  const user = getStoredAuthUserOrNull();
  const cacheKey = `${user?.id ?? 'anon'}:${path}`;
  const now = Date.now();
  const cached = apiGetCache.get(cacheKey);
  if (cached && now - cached.timestamp < API_CACHE_TTL_MS) {
    return cached.data as T;
  }

  const existingInFlight = inFlightGetRequests.get(cacheKey);
  if (existingInFlight) {
    return (await existingInFlight) as T;
  }

  const reqPromise = performRequest<T>(path, options)
    .then((result) => {
      apiGetCache.set(cacheKey, { data: result, timestamp: Date.now() });
      schedulePersistSessionCache();
      return result;
    })
    .finally(() => {
      inFlightGetRequests.delete(cacheKey);
    });

  inFlightGetRequests.set(cacheKey, reqPromise);
  return await reqPromise;
}

export function getRealtimeStreamUrl(): string {
  return `${apiBaseUrl}/realtime/stream`;
}

export async function getRecentRealtimeEventsApi(): Promise<{
  data: RealtimeEventPayload[];
  accountId: number;
  roles: RoleName[];
}> {
  return performRequest<{ data: RealtimeEventPayload[]; accountId: number; roles: RoleName[] }>('/realtime/recent');
}

// ============================================================================
// 1. HEALTH & AUTH API
// ============================================================================

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${apiBaseUrl}/health`, {
    cache: 'no-store',
    signal,
  });
  if (!response.ok) {
    throw new Error(`Backend phản hồi HTTP ${response.status}.`);
  }
  return (await response.json()) as HealthResponse;
}

export async function loginApi(
  username: string,
  password: string,
): Promise<{ data: { user: AuthUser; accessToken: string } }> {
  clearApiGetCache();
  const res = await performRequest<{
    data: { user: AuthUser; accessToken: string };
  }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setStoredAuthUser(res.data.user, res.data.accessToken, true);
  return res;
}

export async function logoutApi(): Promise<void> {
  try {
    await performRequest('/auth/logout', { method: 'POST' });
  } catch {
    // Luôn dọn phiên ở trình duyệt ngay cả khi mạng hoặc token đã hết hạn
  } finally {
    clearStoredAuthSession(false);
  }
}

export async function getMeApi(forceFresh = false, persistSession = true): Promise<{ data: AuthUser }> {
  if (forceFresh) {
    const user = getStoredAuthUserOrNull();
    apiGetCache.delete(`${user?.id ?? 'anon'}:/auth/me`);
  }
  const res = await apiRequest<{ data: AuthUser }>('/auth/me');
  if (persistSession) setStoredAuthUser(res.data, undefined, false);
  return res;
}

export async function getMyProfileSummaryApi(): Promise<{
  data: MyProfileSummaryData;
}> {
  return apiRequest<{ data: MyProfileSummaryData }>('/auth/profile-summary');
}

export async function updateMyProfileApi(payload: {
  fullName?: string;
  phone?: string | null;
}): Promise<{ data: AuthUser }> {
  const res = await apiRequest<{ data: AuthUser }>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  setStoredAuthUser(res.data);
  return res;
}

// ============================================================================
// 2. USERS & ROLES API
// ============================================================================

export async function getUsersApi(
  search?: string,
): Promise<{ data: StaffRecord[] }> {
  const q = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiRequest<{ data: StaffRecord[] }>(`/users${q}`);
}

export async function createUserApi(payload: {
  fullName: string;
  phone?: string | null;
  username: string;
  password?: string;
  roles: RoleName[];
}): Promise<{ data: StaffRecord }> {
  return apiRequest<{ data: StaffRecord }>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateUserApi(
  id: number,
  payload: {
    fullName?: string;
    phone?: string | null;
    isActive?: boolean;
    accountActive?: boolean;
    password?: string;
  },
): Promise<{ data: StaffRecord }> {
  return apiRequest<{ data: StaffRecord }>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateUserRolesApi(
  id: number,
  roles: RoleName[],
): Promise<{ data: StaffRecord }> {
  return apiRequest<{ data: StaffRecord }>(`/users/${id}/roles`, {
    method: 'PUT',
    body: JSON.stringify({ roles }),
  });
}

export async function getPharmacistsApi(): Promise<{
  data: PharmacistOptionRecord[];
}> {
  return apiRequest<{ data: PharmacistOptionRecord[] }>('/users/pharmacists');
}

// ============================================================================
// 3. MEDICINES & INVENTORY API
// ============================================================================

export function getConfiguredNearExpiryDays(): number {
  if (typeof window === 'undefined') return 180;
  const raw = window.localStorage.getItem(NEAR_EXPIRY_DAYS_STORAGE_KEY);
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 180;
  return Math.min(3650, Math.max(1, Math.round(parsed)));
}

export function setConfiguredNearExpiryDays(days: number): number {
  const current = getStoredAuthUser();
  if (
    !current.roles.includes('QUAN_LY') &&
    !current.roles.includes('QUAN_LY_KHO')
  ) {
    throw new Error('Chỉ Quản lý hoặc Thủ kho mới được thay đổi cấu hình cảnh báo cận hạn.');
  }
  const clamped = Math.min(3650, Math.max(1, Math.round(Number(days) || 180)));
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(NEAR_EXPIRY_DAYS_STORAGE_KEY, String(clamped));
    clearApiGetCache();
    window.dispatchEvent(new Event('pharmacy-db-updated'));
  }
  return clamped;
}

export async function getMedicinesApi(
  search?: string,
  activeOnly?: boolean,
): Promise<{ data: MedicineRecord[] }> {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (activeOnly) params.set('activeOnly', 'true');
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ data: MedicineRecord[] }>(`/medicines${q}`);
}

export async function getMedicineByIdApi(
  id: number,
): Promise<{ data: MedicineRecord }> {
  return apiRequest<{ data: MedicineRecord }>(`/medicines/${id}`);
}

export async function getMedicineAvailabilityApi(
  id: number,
): Promise<{ data: MedicineAvailabilityData }> {
  return apiRequest<{ data: MedicineAvailabilityData }>(
    `/medicines/${id}/availability`,
  );
}

export async function createMedicineApi(payload: {
  name: string;
  activeIngredient?: string | null;
  dosage?: string | null;
  dosageForm?: string | null;
  unit: string;
  price: string | number;
  requiresPrescription: boolean;
  warningThreshold: number;
  expiryWarningDays?: number;
  stopSaleThresholdDays?: number;
  isActive?: boolean;
  supplierId?: number | null;
  supplierName?: string | null;
  manufacturer?: string | null;
  packagingSpec?: string | null;
  costPrice?: string | number | null;
  imageUrl?: string | null;
}): Promise<{ data: MedicineRecord }> {
  return apiRequest<{ data: MedicineRecord }>('/medicines', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateMedicineApi(
  id: number,
  payload: Partial<{
    name: string;
    activeIngredient: string | null;
    dosage: string | null;
    dosageForm: string | null;
    unit: string;
    price: string | number;
    requiresPrescription: boolean;
    warningThreshold: number;
    expiryWarningDays: number;
    stopSaleThresholdDays: number;
    isActive: boolean;
    supplierId: number | null;
    supplierName: string | null;
    manufacturer: string | null;
    packagingSpec: string | null;
    costPrice: string | number | null;
    imageUrl: string | null;
  }>,
): Promise<{ data: MedicineRecord }> {
  return apiRequest<{ data: MedicineRecord }>(`/medicines/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function approveMedicineStatusApi(
  id: number,
): Promise<{ data: MedicineRecord }> {
  return apiRequest<{ data: MedicineRecord }>(
    `/medicines/${id}/approve-status`,
    { method: 'POST' },
  );
}

export async function rejectMedicineStatusApi(
  id: number,
): Promise<{ data: MedicineRecord }> {
  return apiRequest<{ data: MedicineRecord }>(
    `/medicines/${id}/reject-status`,
    { method: 'POST' },
  );
}

export async function deleteMedicineApi(id: number): Promise<{
  data: {
    id: number;
    mode: 'DELETED' | 'DEACTIVATED' | 'PENDING_APPROVAL';
    message: string;
  };
}> {
  return apiRequest(`/medicines/${id}`, { method: 'DELETE' });
}

export async function getInventoryLotsApi(
  search?: string,
  status?: string,
  nearExpiryDays?: number,
): Promise<{ data: InventoryLotRecord[] }> {
  const effectiveDays = nearExpiryDays ?? getConfiguredNearExpiryDays();
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  params.set('nearExpiryDays', String(effectiveDays));
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ data: InventoryLotRecord[] }>(`/inventory/lots${q}`);
}

export async function getInventoryAlertsApi(
  nearExpiryDays?: number,
): Promise<{ data: InventoryAlertsData }> {
  const effectiveDays = nearExpiryDays ?? getConfiguredNearExpiryDays();
  return apiRequest<{ data: InventoryAlertsData }>(
    `/inventory/alerts?nearExpiryDays=${encodeURIComponent(String(effectiveDays))}`,
  );
}

export async function zeroOutInventoryLotApi(
  batchId: number,
  reason?: string,
): Promise<{
  data: {
    mode: 'APPROVED' | 'PENDING_APPROVAL';
    stocktakeId: number;
    batchId: number;
    batchNumber: string;
    medicineId: number;
    medicineName: string;
    previousQuantity: number;
    actualQuantity: number;
    message: string;
  };
}> {
  return apiRequest(`/inventory/lots/${batchId}/zero-out`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function deleteInventoryLotApi(batchId: number): Promise<{
  data: {
    id: number;
    batchNumber: string;
    medicineId: number;
    medicineName: string;
    deleted: boolean;
    message: string;
  };
}> {
  return apiRequest(`/inventory/lots/${batchId}`, {
    method: 'DELETE',
  });
}

// ============================================================================
// 4. SUPPLIERS & GOODS RECEIPTS API
// ============================================================================

export async function getSuppliersApi(
  search?: string,
): Promise<{ data: SupplierRecord[] }> {
  const q = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiRequest<{ data: SupplierRecord[] }>(`/suppliers${q}`);
}

export async function createSupplierApi(payload: {
  name: string;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
}): Promise<{ data: SupplierRecord }> {
  return apiRequest<{ data: SupplierRecord }>('/suppliers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSupplierApi(
  id: number,
  payload: Partial<{
    name: string;
    phone: string | null;
    address: string | null;
    isActive: boolean;
  }>,
): Promise<{ data: SupplierRecord }> {
  return apiRequest<{ data: SupplierRecord }>(`/suppliers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function getGoodsReceiptsApi(
  status?: string,
): Promise<{ data: GoodsReceiptRecord[] }> {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ data: GoodsReceiptRecord[] }>(`/goods-receipts${q}`);
}

export async function getGoodsReceiptByIdApi(
  id: number,
): Promise<{ data: GoodsReceiptRecord }> {
  return apiRequest<{ data: GoodsReceiptRecord }>(`/goods-receipts/${id}`);
}

export async function createGoodsReceiptApi(payload: {
  supplierId: number;
  items: Array<{
    medicineId: number;
    expectedBatchNumber: string;
    expectedExpiryDate: string;
    quantity: number;
    unitPrice: string | number;
  }>;
}): Promise<{ data: GoodsReceiptRecord }> {
  return apiRequest<{ data: GoodsReceiptRecord }>('/goods-receipts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateGoodsReceiptApi(
  id: number,
  payload: {
    supplierId?: number;
    items: Array<{
      medicineId: number;
      expectedBatchNumber: string;
      expectedExpiryDate: string;
      quantity: number;
      unitPrice: string | number;
    }>;
  },
): Promise<{ data: GoodsReceiptRecord }> {
  return apiRequest<{ data: GoodsReceiptRecord }>(`/goods-receipts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function confirmGoodsReceiptApi(
  id: number,
): Promise<{ data: GoodsReceiptRecord }> {
  return apiRequest<{ data: GoodsReceiptRecord }>(
    `/goods-receipts/${id}/confirm`,
    { method: 'POST' },
  );
}

export async function cancelGoodsReceiptApi(
  id: number,
): Promise<{ data: GoodsReceiptRecord }> {
  return apiRequest<{ data: GoodsReceiptRecord }>(
    `/goods-receipts/${id}/cancel`,
    { method: 'POST' },
  );
}

// ============================================================================
// 5. STOCKTAKES API
// ============================================================================

export async function getStocktakesApi(
  status?: string,
): Promise<{ data: StocktakeRecord[] }> {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ data: StocktakeRecord[] }>(`/stocktakes${q}`);
}

export async function getStocktakeByIdApi(
  id: number,
): Promise<{ data: StocktakeRecord }> {
  return apiRequest<{ data: StocktakeRecord }>(`/stocktakes/${id}`);
}

export async function createStocktakeApi(payload: {
  items: Array<{
    batchId: number;
    actualQuantity: number;
    reason?: string | null;
  }>;
}): Promise<{ data: StocktakeRecord }> {
  return apiRequest<{ data: StocktakeRecord }>('/stocktakes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateStocktakeApi(
  id: number,
  payload: {
    refreshSnapshot?: boolean;
    items: Array<{
      batchId: number;
      actualQuantity: number;
      reason?: string | null;
    }>;
  },
): Promise<{ data: StocktakeRecord }> {
  return apiRequest<{ data: StocktakeRecord }>(`/stocktakes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function submitStocktakeApi(
  id: number,
): Promise<{ data: StocktakeRecord }> {
  return apiRequest<{ data: StocktakeRecord }>(`/stocktakes/${id}/submit`, {
    method: 'POST',
  });
}

export async function approveStocktakeApi(
  id: number,
  payload?: {
    items?: Array<{
      batchId: number;
      actualQuantity: number;
      reason?: string | null;
    }>;
    refreshSnapshot?: boolean;
  },
): Promise<{ data: StocktakeRecord }> {
  return apiRequest<{ data: StocktakeRecord }>(`/stocktakes/${id}/approve`, {
    method: 'POST',
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
}

export async function requestRecheckStocktakeApi(
  id: number,
): Promise<{ data: StocktakeRecord }> {
  return apiRequest<{ data: StocktakeRecord }>(
    `/stocktakes/${id}/request-recheck`,
    { method: 'POST' },
  );
}

// ============================================================================
// 6. CUSTOMERS & PRESCRIPTIONS API
// ============================================================================

export async function getCustomersApi(
  search?: string,
): Promise<{ data: CustomerRecord[] }> {
  const q = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiRequest<{ data: CustomerRecord[] }>(`/customers${q}`);
}

export async function createCustomerApi(payload: {
  fullName: string;
  phone?: string | null;
}): Promise<{ data: CustomerRecord }> {
  return apiRequest<{ data: CustomerRecord }>('/customers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCustomerApi(
  id: number,
  payload: { fullName?: string; phone?: string | null },
): Promise<{ data: CustomerRecord }> {
  return apiRequest<{ data: CustomerRecord }>(`/customers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function getPrescriptionsApi(
  search?: string,
): Promise<{ data: PrescriptionRecord[] }> {
  const q = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiRequest<{ data: PrescriptionRecord[] }>(`/prescriptions${q}`);
}

export async function getPrescriptionByIdApi(
  id: number,
): Promise<{ data: PrescriptionRecord }> {
  return apiRequest<{ data: PrescriptionRecord }>(`/prescriptions/${id}`);
}

export async function createPrescriptionApi(payload: {
  prescriptionDate: string;
  prescriberName: string;
  patientName: string;
  buyerName?: string | null;
  imageUrl?: string | null;
  autoReview?: boolean;
  items: Array<{
    medicineId?: number | null;
    medicineNameOnRx: string;
    dosageOnRx?: string | null;
    unitOnRx: string;
    prescribedQuantity: number;
    instruction?: string | null;
  }>;
}): Promise<{ data: PrescriptionRecord }> {
  return apiRequest<{ data: PrescriptionRecord }>('/prescriptions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updatePrescriptionApi(
  id: number,
  payload: {
    prescriptionDate?: string;
    prescriberName?: string;
    patientName?: string;
    buyerName?: string | null;
    imageUrl?: string | null;
    items?: Array<{
      medicineId?: number | null;
      medicineNameOnRx: string;
      dosageOnRx?: string | null;
      unitOnRx: string;
      prescribedQuantity: number;
      instruction?: string | null;
    }>;
  },
): Promise<{ data: PrescriptionRecord }> {
  return apiRequest<{ data: PrescriptionRecord }>(`/prescriptions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function reviewPrescriptionApi(
  id: number,
): Promise<{ data: PrescriptionRecord }> {
  return apiRequest<{ data: PrescriptionRecord }>(
    `/prescriptions/${id}/review`,
    { method: 'POST' },
  );
}

// ============================================================================
// 7. SALES / INVOICES API
// ============================================================================

export async function getSalesApi(
  status?: string,
  search?: string,
  from?: string,
  to?: string,
): Promise<{ data: InvoiceRecord[] }> {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (search) params.set('search', search);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ data: InvoiceRecord[] }>(`/sales${q}`);
}

export async function getSaleByIdApi(
  id: number,
): Promise<{ data: InvoiceRecord }> {
  return apiRequest<{ data: InvoiceRecord }>(`/sales/${id}`);
}

export async function createSaleApi(payload: {
  customerId?: number | null;
  prescriptionId?: number | null;
  prescribingPharmacistId?: number | null;
  consultationNote?: string | null;
  confirmImmediately?: boolean;
  respectHeldStock?: boolean;
  items: Array<{
    medicineId: number;
    quantity: number;
    instruction?: string | null;
    isPrescribed?: boolean;
  }>;
}): Promise<{ data: InvoiceRecord }> {
  return apiRequest<{ data: InvoiceRecord }>('/sales', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSaleApi(
  id: number,
  payload: {
    customerId?: number | null;
    prescriptionId?: number | null;
    prescribingPharmacistId?: number | null;
    consultationNote?: string | null;
    confirmImmediately?: boolean;
    respectHeldStock?: boolean;
    items?: Array<{
      medicineId: number;
      quantity: number;
      instruction?: string | null;
      isPrescribed?: boolean;
    }>;
  },
): Promise<{ data: InvoiceRecord }> {
  return apiRequest<{ data: InvoiceRecord }>(`/sales/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function confirmSaleApi(
  id: number,
): Promise<{ data: InvoiceRecord }> {
  return apiRequest<{ data: InvoiceRecord }>(`/sales/${id}/confirm`, {
    method: 'POST',
  });
}

export async function cancelSaleApi(
  id: number,
): Promise<{ data: InvoiceRecord }> {
  return apiRequest<{ data: InvoiceRecord }>(`/sales/${id}/cancel`, {
    method: 'POST',
  });
}

// ============================================================================
// 8. REPORTS API
// ============================================================================

export async function getRevenueReportApi(
  from?: string,
  to?: string,
): Promise<{ data: RevenueReportData }> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ data: RevenueReportData }>(`/reports/revenue${q}`);
}

export async function getTopMedicinesReportApi(
  from?: string,
  to?: string,
): Promise<{ data: TopMedicineRow[] }> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ data: TopMedicineRow[] }>(`/reports/top-medicines${q}`);
}

export async function getInventoryReportApi(
  from?: string,
  to?: string,
): Promise<{ data: InventoryReportData }> {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const q = params.toString() ? `?${params.toString()}` : '';
  return apiRequest<{ data: InventoryReportData }>(`/reports/inventory${q}`);
}
