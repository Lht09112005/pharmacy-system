"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getMeApi,
  getMedicinesApi,
  getMedicineAvailabilityApi,
  createMedicineApi,
  updateMedicineApi,
  approveMedicineStatusApi,
  rejectMedicineStatusApi,
  deleteMedicineApi,
  getSuppliersApi,
  createSupplierApi,
  zeroOutInventoryLotApi,
  deleteInventoryLotApi,
  getConfiguredNearExpiryDays,
  setConfiguredNearExpiryDays,
  type MedicineRecord,
  type MedicineAvailabilityData,
  type SupplierRecord,
  type RoleName,
} from "@/lib/api-client";
import {
  DEFAULT_MEDICINE_VISUALS,
  getFallbackMedicineSvg,
} from "@/lib/medicine-visuals";
import { notify } from "@/lib/notify";

interface MedicineExtraMeta {
  supplierId?: number | null;
  supplierName?: string;
  manufacturer?: string;
  packagingSpec?: string;
  costPrice?: string;
  imageUrl?: string;
}

const CUSTOM_CATEGORIES_KEY = "pharmacy_medicine_categories_v1";

const DEFAULT_PHARMACY_CATEGORIES = [
  "Viên nén",
  "Viên nén bao phim",
  "Viên nén kháng dịch vị",
  "Viên bao đường",
  "Viên nang",
  "Viên sủi",
  "Thuốc bột pha uống",
  "Bột pha hỗn dịch",
  "Siro - Hỗn dịch uống",
  "Thuốc nhỏ mắt - mũi",
  "Kem - Gel bôi ngoài da",
  "Giảm đau - Hạ sốt",
  "Kháng sinh - Kháng viêm",
  "Tiêu hóa - Dạ dày",
  "Vitamin & Khoáng chất",
];

const DEFAULT_UNITS = [
  "Viên",
  "Vỉ",
  "Hộp",
  "Lọ",
  "Chai",
  "Gói",
  "Ống",
  "Tuýp",
];

const DEFAULT_EXTRA_META: Record<number, MedicineExtraMeta> = Object.fromEntries(
  Object.entries(DEFAULT_MEDICINE_VISUALS).map(([id, v]) => [
    Number(id),
    {
      supplierId: v.supplierId,
      supplierName: v.supplierName,
      manufacturer: v.manufacturer,
      packagingSpec: v.packagingSpec,
      costPrice: String(v.costPrice),
      imageUrl: v.imageUrl,
    },
  ])
);

function loadCustomCategories(): string[] {
  if (typeof window === "undefined") return DEFAULT_PHARMACY_CATEGORIES;
  try {
    const raw = window.localStorage.getItem(CUSTOM_CATEGORIES_KEY);
    if (!raw) return DEFAULT_PHARMACY_CATEGORIES;
    const parsed = JSON.parse(raw) as string[];
    return Array.from(new Set([...DEFAULT_PHARMACY_CATEGORIES, ...parsed]));
  } catch {
    return DEFAULT_PHARMACY_CATEGORIES;
  }
}

function saveCustomCategories(cats: string[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(cats));
}

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

function formatDateVn(isoDate: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeVn(isoString: string | null): string {
  if (!isoString) return "—";
  try {
    return new Date(isoString).toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

type DetailTab = "INFO" | "BATCH_EXPIRE" | "STOCK_CARD";
type StockFilterMode = "ALL" | "BELOW_MIN" | "IN_STOCK" | "OUT_OF_STOCK";
type BatchFilterMode =
  | "ALL"
  | "VALID"
  | "NEAR_EXPIRY"
  | "EXPIRED"
  | "MULTI_WITH_EXPIRED";
type RxFilterMode = "ALL" | "RX" | "OTC";
type ActiveFilterMode = "ACTIVE" | "INACTIVE" | "ALL";

export default function MedicinesPage() {
  const [roles, setRoles] = useState<RoleName[]>([]);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [extraMetaMap, setExtraMetaMap] = useState<
    Record<number, MedicineExtraMeta>
  >(DEFAULT_EXTRA_META);
  const [customCategories, setCustomCategories] = useState<string[]>(
    DEFAULT_PHARMACY_CATEGORIES
  );

  const [search, setSearch] = useState("");
  const [advBatchSearch, setAdvBatchSearch] = useState("");
  const [advIngredientSearch, setAdvIngredientSearch] = useState("");
  const [showAdvSearch, setShowAdvSearch] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Left Filter Rail States
  const [dosageFormFilter, setDosageFormFilter] = useState<string>("ALL");
  const [dosageGroupSearch, setDosageGroupSearch] = useState<string>("");
  const [supplierFilter, setSupplierFilter] = useState<string>("ALL");
  const [stockFilter, setStockFilter] = useState<StockFilterMode>("ALL");
  const [batchFilter, setBatchFilter] = useState<BatchFilterMode>("ALL");
  const [nearExpiryDays, setNearExpiryDays] = useState<number>(180);
  const [rxFilter, setRxFilter] = useState<RxFilterMode>("ALL");
  const [activeFilter, setActiveFilter] = useState<ActiveFilterMode>("ALL");

  // Table Selection & Column Visibility
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    code: false,
    ingredient: true,
    dosageForm: true,
    unit: true,
    rx: true,
    price: true,
    sellableStock: true,
    totalStock: true,
    status: true,
  });

  // Inline Master-Detail Expanded Row State
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("INFO");
  const [detailDataMap, setDetailDataMap] = useState<
    Record<number, MedicineAvailabilityData>
  >({});
  const [detailLoadingId, setDetailLoadingId] = useState<number | null>(null);
  const [inlineBatchSearch, setInlineBatchSearch] = useState("");

  // Add / Edit Modal State
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [activeIngredient, setActiveIngredient] = useState("");
  const [dosage, setDosage] = useState("");
  const [dosageForm, setDosageForm] = useState("Viên nén");
  const [unit, setUnit] = useState("Viên");
  const [price, setPrice] = useState("2000");
  const [costPrice, setCostPrice] = useState("1400");
  const [requiresPrescription, setRequiresPrescription] = useState(false);
  const [warningThreshold, setWarningThreshold] = useState(20);
  const [expiryWarningDaysInput, setExpiryWarningDaysInput] = useState(90);
  const [stopSaleThresholdDaysInput, setStopSaleThresholdDaysInput] = useState(30);
  const [isActive, setIsActive] = useState(true);

  // Extended Product Fields (Supplier, Manufacturer, Packaging, Image)
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | "">("");
  const [manufacturer, setManufacturer] = useState("");
  const [packagingSpec, setPackagingSpec] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  // Inline Quick-Create Group & Quick-Create Supplier inside Modal
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [showNewSupplierBox, setShowNewSupplierBox] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [newSupplierAddress, setNewSupplierAddress] = useState("");

  const showToast = useCallback((msg: string) => {
    const lower = msg.toLowerCase();
    if (
      lower.includes("lỗi") ||
      lower.includes("không thể") ||
      lower.includes("vui lòng") ||
      lower.includes("chưa")
    ) {
      notify.warning(msg);
    } else {
      notify.success(msg);
    }
  }, []);

  const hasLoadedOnceRef = React.useRef(false);

  const hydrateExtraMeta = useCallback((list: MedicineRecord[]) => {
    const hydratedMeta: Record<number, MedicineExtraMeta> = {
      ...DEFAULT_EXTRA_META,
    };
    for (const m of list) {
      const base = DEFAULT_EXTRA_META[m.id] ?? {};
      hydratedMeta[m.id] = {
        supplierId: m.supplierId ?? base.supplierId ?? null,
        supplierName: m.supplierName || base.supplierName,
        manufacturer: m.manufacturer || base.manufacturer,
        packagingSpec: m.packagingSpec || base.packagingSpec,
        costPrice: m.costPrice || base.costPrice,
        imageUrl: m.imageUrl || base.imageUrl || "",
      };
    }
    setExtraMetaMap(hydratedMeta);
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      try {
        const [meRes, res, supRes] = await Promise.all([
          getMeApi(),
          getMedicinesApi(),
          getSuppliersApi().catch(() => null),
        ]);
        setRoles(meRes.data.roles);
        setMedicines(res.data);
        if (supRes?.data) {
          setSuppliers(supRes.data);
        }
        hydrateExtraMeta(res.data);
        setCustomCategories(loadCustomCategories());
        setNearExpiryDays(getConfiguredNearExpiryDays());
        hasLoadedOnceRef.current = true;
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    },
    [hydrateExtraMeta]
  );

  const loadRowAvailability = useCallback(async (medId: number, silent = false) => {
    if (!silent) {
      setDetailLoadingId(medId);
    }
    try {
      const res = await getMedicineAvailabilityApi(medId);
      setDetailDataMap((prev) => ({ ...prev, [medId]: res.data }));
    } catch {
      // ignore
    } finally {
      if (!silent) {
        setDetailLoadingId(null);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("search");
      if (q) setSearch(q);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
    const onSync = () => {
      void loadData(true);
      if (expandedId !== null) {
        void loadRowAvailability(expandedId, true);
      }
    };
    window.addEventListener("pharmacy-db-updated", onSync);
    window.addEventListener("pharmacy-auth-updated", onSync);
    return () => {
      window.removeEventListener("pharmacy-db-updated", onSync);
      window.removeEventListener("pharmacy-auth-updated", onSync);
    };
  }, [loadData, expandedId, loadRowAvailability]);

  const canManageCatalog =
    roles.includes("QUAN_LY") || roles.includes("QUAN_LY_KHO");
  const canImport = roles.includes("QUAN_LY_KHO");
  const canSell = roles.includes("BAN_THUOC");

  function handleToggleExpand(medId: number) {
    if (expandedId === medId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(medId);
    setDetailTab("INFO");
    setInlineBatchSearch("");
    loadRowAvailability(medId);
  }

  // Distinct dosage forms / categories for Filter Card & Dropdown
  const dosageForms = useMemo(() => {
    const set = new Set<string>();
    medicines.forEach((m) => {
      if (m.dosageForm) set.add(m.dosageForm);
    });
    return Array.from(set);
  }, [medicines]);

  const allCategoryOptions = useMemo(() => {
    return Array.from(new Set([...dosageForms, ...customCategories]));
  }, [dosageForms, customCategories]);

  // Filtered Medicines matching all left filter cards + advanced search
  const filteredMedicines = useMemo(() => {
    return medicines.filter((m) => {
      if (dosageFormFilter !== "ALL" && m.dosageForm !== dosageFormFilter) {
        return false;
      }
      if (supplierFilter !== "ALL") {
        const meta = extraMetaMap[m.id];
        if (String(meta?.supplierId ?? "") !== supplierFilter) {
          return false;
        }
      }
      if (stockFilter === "BELOW_MIN" && m.sellableStock > m.warningThreshold) {
        return false;
      }
      if (stockFilter === "IN_STOCK" && m.sellableStock <= 0) {
        return false;
      }
      if (stockFilter === "OUT_OF_STOCK" && m.sellableStock > 0) {
        return false;
      }
      if (batchFilter === "VALID") {
        const hasValid = m.batches.some(
          (b) => !b.isExpired && b.stockQuantity > 0
        );
        if (!hasValid) return false;
      }
      if (batchFilter === "NEAR_EXPIRY") {
        const hasNear = m.batches.some(
          (b) =>
            !b.isExpired &&
            b.daysUntilExpiry <= nearExpiryDays &&
            b.stockQuantity > 0
        );
        if (!hasNear) return false;
      }
      if (batchFilter === "EXPIRED") {
        const hasExpired = m.batches.some(
          (b) => b.isExpired && b.stockQuantity > 0
        );
        if (!hasExpired) return false;
      }
      if (batchFilter === "MULTI_WITH_EXPIRED") {
        const hasMultiple = m.batches.length > 1;
        const hasExpired = m.batches.some((b) => b.isExpired);
        if (!hasMultiple || !hasExpired) return false;
      }
      if (rxFilter === "RX" && !m.requiresPrescription) return false;
      if (rxFilter === "OTC" && m.requiresPrescription) return false;
      if (activeFilter === "ACTIVE" && !m.isActive) return false;
      if (activeFilter === "INACTIVE" && m.isActive) return false;

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const code = `th${String(m.id).padStart(4, "0")}`;
        const matched =
          m.name.toLowerCase().includes(q) ||
          code.includes(q) ||
          (m.activeIngredient ?? "").toLowerCase().includes(q) ||
          (m.dosage ?? "").toLowerCase().includes(q) ||
          m.batches.some((b) => b.batchNumber.toLowerCase().includes(q));
        if (!matched) return false;
      }

      if (advIngredientSearch.trim()) {
        const q = advIngredientSearch.trim().toLowerCase();
        if (!(m.activeIngredient ?? "").toLowerCase().includes(q)) return false;
      }
      if (advBatchSearch.trim()) {
        const q = advBatchSearch.trim().toLowerCase();
        const matchBatch = m.batches.some((b) =>
          b.batchNumber.toLowerCase().includes(q)
        );
        if (!matchBatch) return false;
      }
      return true;
    });
  }, [
    medicines,
    search,
    dosageFormFilter,
    supplierFilter,
    extraMetaMap,
    stockFilter,
    batchFilter,
    nearExpiryDays,
    rxFilter,
    activeFilter,
    advIngredientSearch,
    advBatchSearch,
  ]);

  const totalSellableSum = useMemo(
    () => filteredMedicines.reduce((acc, m) => acc + m.sellableStock, 0),
    [filteredMedicines]
  );
  const totalPhysicalSum = useMemo(
    () => filteredMedicines.reduce((acc, m) => acc + m.totalStock, 0),
    [filteredMedicines]
  );

  function openEdit(med: MedicineRecord, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (!canManageCatalog) return;
    const meta = extraMetaMap[med.id] ?? {};
    setEditingId(med.id);
    setName(med.name);
    setActiveIngredient(med.activeIngredient ?? "");
    setDosage(med.dosage ?? "");
    setDosageForm(med.dosageForm ?? "Viên nén");
    setUnit(med.unit);
    setPrice(med.price);
    setCostPrice(
      meta.costPrice ?? String(Math.round(Number(med.price || 0) * 0.7))
    );
    setRequiresPrescription(med.requiresPrescription);
    setWarningThreshold(med.warningThreshold);
    setExpiryWarningDaysInput(med.expiryWarningDays ?? 90);
    setStopSaleThresholdDaysInput(med.stopSaleThresholdDays ?? 30);
    setIsActive(med.isActive);
    setSelectedSupplierId(meta.supplierId ?? "");
    setManufacturer(meta.manufacturer ?? "");
    setPackagingSpec(meta.packagingSpec ?? "");
    setImageUrl(meta.imageUrl || getFallbackMedicineSvg(med));
    setShowNewCategoryInput(false);
    setShowNewSupplierBox(false);
    setShowForm(true);
  }

  function resetForm(keepModalOpen = false) {
    setEditingId(null);
    setName("");
    setActiveIngredient("");
    setDosage("");
    setDosageForm("Viên nén");
    setUnit("Viên");
    setPrice("2000");
    setCostPrice("1400");
    setRequiresPrescription(false);
    setWarningThreshold(20);
    setExpiryWarningDaysInput(90);
    setStopSaleThresholdDaysInput(30);
    setIsActive(true);
    setSelectedSupplierId(suppliers[0]?.id ?? "");
    setManufacturer("");
    setPackagingSpec("");
    setImageUrl("");
    setShowNewCategoryInput(false);
    setShowNewSupplierBox(false);
    if (!keepModalOpen) {
      setShowForm(false);
    }
  }

  function handleAddCustomCategory() {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    const next = Array.from(new Set([trimmed, ...customCategories]));
    setCustomCategories(next);
    saveCustomCategories(next);
    setDosageForm(trimmed);
    setNewCategoryName("");
    setShowNewCategoryInput(false);
    showToast(`Đã thêm nhóm thuốc "${trimmed}".`);
  }

  async function handleQuickCreateSupplier() {
    if (!roles.includes("QUAN_LY")) return;
    const trimmed = newSupplierName.trim();
    if (!trimmed) return;
    try {
      const res = await createSupplierApi({
        name: trimmed,
        phone: newSupplierPhone.trim() || null,
        address: newSupplierAddress.trim() || null,
      });
      const updatedSuppliers = [res.data, ...suppliers];
      setSuppliers(updatedSuppliers);
      setSelectedSupplierId(res.data.id);
      setNewSupplierName("");
      setNewSupplierPhone("");
      setNewSupplierAddress("");
      setShowNewSupplierBox(false);
      showToast(`Đã thêm nhà cung cấp "${res.data.name}" vào hệ thống.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể thêm nhà cung cấp."
      );
    }
  }

  function handleImageFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("Vui lòng chọn ảnh có dung lượng nhỏ hơn 2MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function saveMedicineRecord(keepOpenAfterSave = false) {
    if (!canManageCatalog) return;
    if (!name.trim()) {
      showToast("Vui lòng nhập Tên thuốc thương mại.");
      return;
    }
    const chosenSupplier = suppliers.find(
      (s) => s.id === Number(selectedSupplierId)
    );
    const payload = {
      name: name.trim(),
      activeIngredient: activeIngredient.trim() || null,
      dosage: dosage.trim() || null,
      dosageForm: dosageForm.trim() || null,
      unit: unit.trim() || "Viên",
      price,
      requiresPrescription,
      warningThreshold,
      expiryWarningDays: expiryWarningDaysInput,
      stopSaleThresholdDays: stopSaleThresholdDaysInput,
      isActive,
      supplierId: chosenSupplier ? chosenSupplier.id : null,
      supplierName: chosenSupplier?.name ?? null,
      manufacturer: manufacturer.trim() || null,
      packagingSpec: packagingSpec.trim() || null,
      costPrice: costPrice.trim() || null,
      imageUrl: imageUrl.trim() || null,
    };

    try {
      if (editingId) {
        const updated = await updateMedicineApi(editingId, payload);
        setMedicines((prev) => {
          const next = prev.map((m) =>
            m.id === editingId ? updated.data : m
          );
          hydrateExtraMeta(next);
          return next;
        });
        if (expandedId === editingId) {
          void loadRowAvailability(editingId);
        }
        resetForm(false);
        showToast("Đã cập nhật thông tin thuốc thành công.");
      } else {
        const created = await createMedicineApi(payload);
        setMedicines((prev) => {
          const exists = prev.some((m) => m.id === created.data.id);
          const next = exists
            ? prev.map((m) => (m.id === created.data.id ? created.data : m))
            : [...prev, created.data];
          hydrateExtraMeta(next);
          return next;
        });
        resetForm(keepOpenAfterSave);
        showToast(
          keepOpenAfterSave
            ? `Đã lưu "${created.data.name}". Tiếp tục nhập thuốc tiếp theo.`
            : `Đã thêm thuốc "${created.data.name}" vào danh mục.`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Không thể lưu thông tin thuốc. Vui lòng thử lại."
      );
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveMedicineRecord(false);
  }

  async function handleToggleActiveStatus(med: MedicineRecord) {
    if (!canManageCatalog) return;
    const isManager = roles.includes("QUAN_LY");
    const nextActive = !med.isActive;
    if (isManager) {
      setMedicines((prev) =>
        prev.map((m) => (m.id === med.id ? { ...m, isActive: nextActive } : m))
      );
    }
    try {
      const updated = await updateMedicineApi(med.id, { isActive: nextActive });
      setMedicines((prev) =>
        prev.map((m) => (m.id === med.id ? updated.data : m))
      );
      if (expandedId === med.id) {
        void loadRowAvailability(med.id);
      }
      if (!isManager || updated.data.approvalEvent === "REQUESTED") {
        showToast(
          `Đã gửi đề xuất ${
            nextActive ? "mở kinh doanh lại" : "ngừng kinh doanh"
          } "${med.name}" chờ Quản lý phê duyệt.`
        );
      } else {
        showToast(
          med.isActive
            ? `Đã ngừng kinh doanh "${med.name}".`
            : `Đã mở kinh doanh lại "${med.name}".`
        );
      }
    } catch (err) {
      setMedicines((prev) =>
        prev.map((m) => (m.id === med.id ? { ...m, isActive: med.isActive } : m))
      );
      showToast(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật trạng thái kinh doanh."
      );
    }
  }

  async function handleApproveStatus(
    med: MedicineRecord,
    e?: React.MouseEvent
  ) {
    if (e) e.stopPropagation();
    try {
      const res = await approveMedicineStatusApi(med.id);
      setMedicines((prev) =>
        prev.map((m) => (m.id === med.id ? res.data : m))
      );
      if (expandedId === med.id) {
        void loadRowAvailability(med.id);
      }
      showToast(
        res.data.isActive
          ? `Đã phê duyệt mở bán lại "${med.name}".`
          : `Đã phê duyệt ngừng kinh doanh "${med.name}".`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể phê duyệt trạng thái."
      );
    }
  }

  async function handleRejectStatus(
    med: MedicineRecord,
    e?: React.MouseEvent
  ) {
    if (e) e.stopPropagation();
    try {
      const res = await rejectMedicineStatusApi(med.id);
      setMedicines((prev) =>
        prev.map((m) => (m.id === med.id ? res.data : m))
      );
      if (expandedId === med.id) {
        void loadRowAvailability(med.id);
      }
      showToast(`Đã hủy/từ chối đề xuất thay đổi trạng thái "${med.name}".`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể hủy đề xuất."
      );
    }
  }

  async function handleDeleteMedicine(
    med: MedicineRecord,
    e?: React.MouseEvent
  ) {
    if (e) e.stopPropagation();
    if (!canManageCatalog) return;
    const isManager = roles.includes("QUAN_LY");
    const confirmed = await notify.confirm({
      title: !isManager
        ? `Đề xuất ngừng kinh doanh "${med.name}"`
        : med.batches.length === 0
          ? `Xóa thuốc "${med.name}"`
          : `Ngừng kinh doanh "${med.name}"`,
      message: !isManager
        ? `Với vai trò Quản lý kho, thao tác ngừng kinh doanh thuốc "${med.name}" sẽ được gửi tới Quản lý nhà thuốc để phê duyệt. Bạn có muốn gửi đề xuất?`
        : med.batches.length === 0
          ? `Bạn có chắc chắn muốn xóa hẳn thuốc "${med.name}" khỏi hệ thống?`
          : `Thuốc "${med.name}" đang có ${med.batches.length} lô trong kho. Hệ thống sẽ chuyển sang trạng thái Ngừng kinh doanh và dọn sạch các phiếu nháp liên quan để giữ lịch sử giao dịch. Bạn có muốn tiếp tục?`,
      confirmText: !isManager
        ? "Gửi đề xuất duyệt"
        : med.batches.length === 0
          ? "Xóa thuốc"
          : "Ngừng kinh doanh",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      const res = await deleteMedicineApi(med.id);
      if (res.data.mode === "DELETED") {
        if (expandedId === med.id) {
          setExpandedId(null);
        }
        setMedicines((prev) => prev.filter((m) => m.id !== med.id));
      } else if (res.data.mode === "PENDING_APPROVAL") {
        await loadData();
      } else {
        setMedicines((prev) =>
          prev.map((m) => (m.id === med.id ? { ...m, isActive: false } : m))
        );
      }
      setDetailDataMap((prev) => {
        const next = { ...prev };
        delete next[med.id];
        return next;
      });
      setSelectedIds((prev) => prev.filter((id) => id !== med.id));
      showToast(res.data.message);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể xóa thuốc này."
      );
    }
  }

  async function handleBulkSetActive(nextActive: boolean) {
    if (!canManageCatalog || selectedIds.length === 0) return;
    for (const id of selectedIds) {
      await updateMedicineApi(id, { isActive: nextActive });
    }
    setSelectedIds([]);
    await loadData();
    showToast(
      `Đã cập nhật trạng thái cho ${selectedIds.length} mặt hàng thuốc.`
    );
  }

  async function handleZeroOutBatch(
    med: MedicineRecord,
    batch: MedicineRecord["batches"][number]
  ) {
    if (!canManageCatalog) return;
    const isManager = roles.includes("QUAN_LY");
    const ok = await notify.confirm({
      title: `Đưa tồn lô ${batch.batchNumber} về 0`,
      message: isManager
        ? `Xác nhận xuất hủy / cân bằng lô ${batch.batchNumber} (${med.name}, hiện tồn ${batch.stockQuantity} ${med.unit}) về 0? Hệ thống sẽ tự động ghi nhận biên bản kiểm kê và cập nhật tồn kho ngay.`
        : `Tạo phiếu kiểm kê đưa lô ${batch.batchNumber} (${med.name}, hiện tồn ${batch.stockQuantity} ${med.unit}) về 0 và gửi Quản lý phê duyệt?`,
      confirmText: isManager ? "Đưa về 0 ngay" : "Tạo phiếu đưa về 0",
      variant: "warning",
    });
    if (!ok) return;

    try {
      const res = await zeroOutInventoryLotApi(
        batch.id,
        batch.isExpired
          ? "Xuất hủy lô hết hạn — đưa tồn về 0"
          : "Cân bằng kiểm kê đưa tồn lô về 0"
      );
      await loadData(true);
      await loadRowAvailability(med.id, true);
      showToast(res.data.message);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể đưa tồn lô về 0."
      );
    }
  }

  async function handleDeleteBatch(
    med: MedicineRecord,
    batch: MedicineRecord["batches"][number]
  ) {
    if (!canManageCatalog) return;
    const ok = await notify.confirm({
      title: `Xóa lô ${batch.batchNumber} (${med.name})`,
      message: `Bạn có chắc chắn muốn xóa lô "${batch.batchNumber}" (HSD: ${formatDateVn(batch.expiryDate)}, tồn: ${batch.stockQuantity} ${med.unit}) khỏi danh sách lô của thuốc "${med.name}"?`,
      confirmText: "Xóa lô này",
      variant: "danger",
    });
    if (!ok) return;

    try {
      const res = await deleteInventoryLotApi(batch.id);
      await loadData(true);
      await loadRowAvailability(med.id, true);
      showToast(res.data.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể xóa lô thuốc.");
    }
  }

  function handleExportCsv() {
    const rows = [
      [
        "Mã thuốc",
        "Tên thuốc",
        "Hoạt chất",
        "Hàm lượng",
        "Dạng bào chế",
        "ĐVT",
        "Phân loại",
        "Giá bán",
        "Số lượng còn",
        "Tổng trong kho",
        "Trạng thái",
      ],
      ...filteredMedicines.map((m) => [
        `TH${String(m.id).padStart(4, "0")}`,
        m.name,
        m.activeIngredient ?? "",
        m.dosage ?? "",
        m.dosageForm ?? "",
        m.unit,
        m.requiresPrescription ? "Thuốc kê đơn" : "Không kê đơn",
        m.price,
        String(m.sellableStock),
        String(m.totalStock),
        m.isActive ? "Đang kinh doanh" : "Ngừng kinh doanh",
      ]),
    ];
    const csvContent =
      "\uFEFF" +
      rows
        .map((r) =>
          r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `danh-muc-thuoc-minh-duc-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Đã xuất ${filteredMedicines.length} mặt hàng ra file CSV.`);
  }

  const allSelected =
    filteredMedicines.length > 0 &&
    filteredMedicines.every((m) => selectedIds.includes(m.id));

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredMedicines.map((m) => m.id));
    }
  }

  function toggleSelectRow(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <div className="kv-page">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-[#086880] text-white text-[13px] font-medium shadow-lg flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">
            check_circle
          </span>
          <span>{toast}</span>
        </div>
      )}

      {/* ====================================================================
          HEADER ACTION BAR (kv-header-actions from product-list.html)
         ==================================================================== */}
      <div className="kv-header-actions">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <h1 className="kv-heading-page">Hàng hóa / Thuốc</h1>

          {/* Multi-Criteria Search Box */}
          <div className="relative flex items-center flex-1 max-w-[460px]">
            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#677484] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Theo mã, tên thuốc, hoạt chất, hàm lượng..."
              className="input-standard w-full pl-9 pr-16 h-[34px]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-9 text-[#677484] hover:text-[#14171a] cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <span className="material-symbols-outlined text-[16px]">
                  close
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAdvSearch((v) => !v)}
              className={`absolute right-1.5 w-7 h-7 rounded flex items-center justify-center cursor-pointer ${
                showAdvSearch || advBatchSearch || advIngredientSearch
                  ? "bg-[#e8f6f8] text-[#086880]"
                  : "text-[#677484] hover:bg-[#f8fafc]"
              }`}
              title="Mở rộng điều kiện tìm kiếm (Số lô, Hoạt chất)"
            >
              <span className="material-symbols-outlined text-[17px]">
                tune
              </span>
            </button>

            {/* Advanced Search Popover (idDropdownMenuSearch) */}
            {showAdvSearch && (
              <div className="absolute left-0 top-full mt-1.5 w-full bg-white rounded-lg border border-[#e2e8f0] shadow-xl p-4 z-40 flex flex-col gap-3">
                <div className="text-[12.5px] font-semibold text-[#14171a] border-b border-[#e2e8f0] pb-2">
                  Tìm kiếm nâng cao theo hoạt chất &amp; số lô
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-[12px] text-[#677484]">
                    <span>Hoạt chất chính</span>
                    <input
                      type="text"
                      value={advIngredientSearch}
                      onChange={(e) => setAdvIngredientSearch(e.target.value)}
                      placeholder="VD: Paracetamol, Amoxicillin..."
                      className="input-standard h-8"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[12px] text-[#677484]">
                    <span>Số lô sản xuất</span>
                    <input
                      type="text"
                      value={advBatchSearch}
                      onChange={(e) => setAdvBatchSearch(e.target.value)}
                      placeholder="VD: B2501, L26..."
                      className="input-standard h-8"
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAdvIngredientSearch("");
                      setAdvBatchSearch("");
                    }}
                    className="kv-btn kv-btn-outline h-8 text-[12px]"
                  >
                    Đặt lại
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAdvSearch(false)}
                    className="kv-btn kv-btn-primary h-8 text-[12px]"
                  >
                    Áp dụng
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Selected Rows Counter Tag (selectedProducts.length > 0) */}
          {canManageCatalog && selectedIds.length > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#e8f6f8] border border-[#b3d4fc] text-[#086880] text-[12.5px] font-semibold">
              <span>Đã chọn {selectedIds.length} thuốc</span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="hover:text-[#004392] cursor-pointer"
                title="Bỏ chọn tất cả"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {/* Right Context-Sensitive Action Buttons (kv-header-filter-buttons) */}
        <div className="flex flex-wrap items-center gap-2">
          {!canManageCatalog || selectedIds.length === 0 ? (
            <>
              {canManageCatalog && (
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setShowForm(true);
                  }}
                  className="kv-btn kv-btn-success"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    add
                  </span>
                  <span>Thêm thuốc</span>
                </button>
              )}

              {canImport && (
                <Link
                  href="/goods-receipts"
                  className="kv-btn kv-btn-outline-primary"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    move_to_inbox
                  </span>
                  <span>Nhập hàng</span>
                </Link>
              )}

              {canSell && !canManageCatalog && (
                <Link href="/sales" className="kv-btn kv-btn-primary">
                  <span className="material-symbols-outlined text-[17px]">
                    point_of_sale
                  </span>
                  <span>Bán thuốc tại quầy</span>
                </Link>
              )}

              {canManageCatalog && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="kv-btn kv-btn-outline"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    download
                  </span>
                  <span>Xuất file</span>
                </button>
              )}

              {/* Column Selector (columnSelection) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowColumnMenu((v) => !v)}
                  className="kv-btn kv-btn-outline px-2.5"
                  title="Tùy chọn hiển thị cột"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    view_column
                  </span>
                </button>
                {showColumnMenu && (
                  <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-lg border border-[#e2e8f0] shadow-xl p-3 z-40 flex flex-col gap-2">
                    <div className="text-[12px] font-semibold text-[#14171a] border-b border-[#e2e8f0] pb-1.5">
                      Cột hiển thị
                    </div>
                    {[
                      { k: "code", label: "Mã thuốc" },
                      { k: "ingredient", label: "Hoạt chất & Hàm lượng" },
                      { k: "dosageForm", label: "Dạng bào chế" },
                      { k: "unit", label: "Đơn vị tính" },
                      { k: "rx", label: "Phân loại kê đơn" },
                      { k: "price", label: "Giá bán" },
                      { k: "sellableStock", label: "Số lượng còn" },
                      ...(canManageCatalog
                        ? [{ k: "totalStock", label: "Tổng trong kho" }]
                        : []),
                      { k: "status", label: "Trạng thái" },
                    ].map((col) => (
                      <label
                        key={col.k}
                        className="kv-radio-row text-[12.5px]"
                      >
                        <input
                          type="checkbox"
                          checked={
                            visibleCols[col.k as keyof typeof visibleCols]
                          }
                          onChange={(e) =>
                            setVisibleCols((prev) => ({
                              ...prev,
                              [col.k]: e.target.checked,
                            }))
                          }
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleBulkSetActive(true)}
                className="kv-btn kv-btn-outline-primary"
              >
                <span className="material-symbols-outlined text-[17px]">
                  check_circle
                </span>
                <span>Đang kinh doanh</span>
              </button>
              <button
                type="button"
                onClick={() => handleBulkSetActive(false)}
                className="kv-btn kv-btn-outline"
              >
                <span className="material-symbols-outlined text-[17px]">
                  block
                </span>
                <span>Ngừng kinh doanh</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="kv-btn kv-btn-outline"
              >
                <span className="material-symbols-outlined text-[17px]">
                  download
                </span>
                <span>Xuất file ({selectedIds.length})</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ====================================================================
          MODAL FORM: TẠO / CẬP NHẬT THUỐC
         ==================================================================== */}
      {canManageCatalog && showForm && (
        <div className="kv-product-modal-overlay">
          <form onSubmit={handleSubmit} className="kv-product-modal-dialog">
            {/* Header + Tabs (Thông tin) */}
            <div className="kv-product-modal-header">
              <div className="flex items-center justify-between pb-3">
                <h2 className="text-[18px] font-bold text-[#14171a] m-0">
                  {editingId ? "Cập nhật thông tin thuốc" : "Tạo thuốc mới"}
                </h2>
                <button
                  type="button"
                  onClick={() => resetForm(false)}
                  className="text-[#475569] hover:text-[#0f172a] cursor-pointer p-1"
                  title="Đóng"
                >
                  <span className="material-symbols-outlined text-[22px]">
                    close
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-6 -mb-[1px]">
                <button
                  type="button"
                  className="pb-2.5 text-[13.5px] font-semibold text-[#086880] border-b-2 border-[#086880] cursor-pointer"
                >
                  Thông tin
                </button>
              </div>
            </div>

            {/* Scrollable Body (Block layout — zero flex-shrink clipping) */}
            <div className="kv-product-modal-body">
              {/* KHỐI TRÊN: Cột trái (Thông tin định danh & Phân nhóm) + Cột phải (Thêm ảnh) */}
              <div className="flex flex-col lg:flex-row gap-6 items-start">
                {/* Cột trái */}
                <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                  {/* Nhà cung cấp */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[12.5px] font-medium text-[#14171a]">
                        Nhà cung cấp
                      </label>
                      {roles.includes("QUAN_LY") && (
                        <button
                          type="button"
                          onClick={() => setShowNewSupplierBox((prev) => !prev)}
                          className="text-[12.5px] font-semibold text-[#086880] hover:underline cursor-pointer"
                        >
                          {showNewSupplierBox ? "Đóng" : "Tạo mới"}
                        </button>
                      )}
                    </div>
                    <select
                      value={selectedSupplierId}
                      onChange={(e) =>
                        setSelectedSupplierId(
                          e.target.value ? Number(e.target.value) : ""
                        )
                      }
                      aria-label="Chọn nhà cung cấp"
                      className="input-standard w-full"
                    >
                      <option value="">Chọn nhà cung cấp</option>
                      {suppliers.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.name} {sup.phone ? `(${sup.phone})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Khung tạo nhanh Nhà cung cấp (nếu bấm Tạo mới) */}
                  {roles.includes("QUAN_LY") && showNewSupplierBox && (
                    <div className="sm:col-span-2 p-3 rounded-lg bg-[#e8f6f8] border border-[#bce3ea]">
                      <div className="text-[12px] font-semibold text-[#004860] mb-2">
                        Thêm nhanh Nhà cung cấp mới vào danh sách
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={newSupplierName}
                          onChange={(e) => setNewSupplierName(e.target.value)}
                          placeholder="Tên nhà cung cấp *"
                          className="input-standard bg-white text-[12.5px]"
                        />
                        <input
                          type="text"
                          value={newSupplierPhone}
                          onChange={(e) => setNewSupplierPhone(e.target.value)}
                          placeholder="Số điện thoại"
                          className="input-standard bg-white text-[12.5px]"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newSupplierAddress}
                            onChange={(e) =>
                              setNewSupplierAddress(e.target.value)
                            }
                            placeholder="Địa chỉ"
                            className="input-standard flex-1 bg-white text-[12.5px]"
                          />
                          <button
                            type="button"
                            onClick={handleQuickCreateSupplier}
                            className="kv-btn kv-btn-primary shrink-0"
                          >
                            Lưu
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tên thuốc (Full width của cột trái) */}
                  <div className="sm:col-span-2">
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Tên thuốc <span className="text-[#dc2626]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Tìm hoặc nhập tên thuốc (VD: Hapacol 650, Berberin BM, Augmentin 625mg...)"
                      className="input-standard w-full"
                    />
                  </div>

                  {/* Hãng / Nước sản xuất */}
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Hãng / Nước sản xuất
                    </label>
                    <input
                      type="text"
                      value={manufacturer}
                      onChange={(e) => setManufacturer(e.target.value)}
                      placeholder="VD: DHG Pharma, Traphaco, GSK..."
                      className="input-standard w-full"
                    />
                  </div>

                  {/* Nhóm hàng + Tạo mới */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[12.5px] font-medium text-[#14171a]">
                        Nhóm hàng <span className="text-[#dc2626]">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setShowNewCategoryInput((prev) => !prev)
                        }
                        className="text-[12.5px] font-semibold text-[#086880] hover:underline cursor-pointer"
                      >
                        {showNewCategoryInput ? "Đóng" : "Tạo mới"}
                      </button>
                    </div>
                    <select
                      value={dosageForm}
                      onChange={(e) => setDosageForm(e.target.value)}
                      aria-label="Chọn nhóm hàng"
                      className="input-standard w-full"
                    >
                      {allCategoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  {showNewCategoryInput && (
                    <div className="sm:col-span-2 p-2.5 rounded-lg bg-[#f8fafc] border border-[#cbd5e1] flex items-center gap-2">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="Nhập tên nhóm hàng / dạng bào chế mới..."
                        className="input-standard flex-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomCategory}
                        className="kv-btn kv-btn-primary"
                      >
                        Thêm nhóm
                      </button>
                    </div>
                  )}
                </div>

                {/* Cột phải: Khung Thêm ảnh (Ô lớn + 4 ô nhỏ bên phải) */}
                <div className="shrink-0 flex flex-col gap-2">
                  <div className="flex items-start gap-2">
                    {/* Ô ảnh chính */}
                    <div
                      style={{ width: 156, height: 156 }}
                      className="rounded-lg border border-dashed border-[#cbd5e1] bg-[#f1f5f9] flex flex-col items-center justify-center relative overflow-hidden"
                    >
                      {imageUrl ? (
                        <>
                          <img
                            src={imageUrl}
                            alt={name || "Ảnh thuốc"}
                            className="w-full h-full object-contain bg-white p-1.5"
                          />
                          <button
                            type="button"
                            onClick={() => setImageUrl("")}
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white text-[12px] flex items-center justify-center hover:bg-[#dc2626] cursor-pointer"
                            title="Xóa ảnh"
                          >
                            ✕
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center p-2">
                          <label className="px-3 py-1.5 rounded-md bg-white border border-[#cbd5e1] text-[12.5px] font-semibold text-[#1e293b] shadow-sm hover:bg-[#f8fafc] cursor-pointer">
                            Thêm ảnh
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleImageFileUpload}
                              className="hidden"
                            />
                          </label>
                          <span className="text-[11px] text-[#64748b] mt-2">
                            Mỗi ảnh không quá 2 MB
                          </span>
                        </div>
                      )}
                    </div>

                    {/* 4 ô thumbnail phụ bên phải */}
                    <div className="flex flex-col gap-1.5">
                      {[0, 1, 2, 3].map((slot) => (
                        <label
                          key={slot}
                          style={{ width: 34, height: 34 }}
                          className="rounded bg-[#f1f5f9] border border-[#e2e8f0] flex items-center justify-center text-[#cbd5e1] hover:border-[#94a3b8] cursor-pointer overflow-hidden"
                          title="Chọn ảnh từ máy"
                        >
                          {slot === 0 && imageUrl ? (
                            <img
                              src={imageUrl}
                              alt="thumb"
                              className="w-full h-full object-cover bg-white"
                            />
                          ) : (
                            <span className="material-symbols-outlined text-[18px]">
                              image
                            </span>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleImageFileUpload}
                            className="hidden"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={imageUrl.startsWith("data:") ? "" : imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="Hoặc dán link ảnh (https://...)"
                    style={{ width: 198 }}
                    className="input-standard text-[11.5px]"
                  />
                </div>
              </div>

              {/* CARD 1: GIÁ VỐN, GIÁ BÁN */}
              <div className="kv-product-section-card">
                <div className="flex items-center justify-between mb-3.5">
                  <span className="text-[14px] font-bold text-[#14171a]">
                    Giá vốn, giá bán
                  </span>
                  <div className="flex items-center gap-2">
                    {Number(costPrice) > 0 &&
                      Number(price) >= Number(costPrice) && (
                        <span className="kv-badge kv-badge-success">
                          Lợi nhuận:{" "}
                          {formatVnd(Number(price) - Number(costPrice))} (
                          {Math.round(
                            ((Number(price) - Number(costPrice)) /
                              Math.max(1, Number(costPrice))) *
                              100
                          )}
                          %)
                        </span>
                      )}
                    <span className="material-symbols-outlined text-[18px] text-[#475569]">
                      expand_less
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Giá vốn
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={costPrice}
                      onChange={(e) => setCostPrice(e.target.value)}
                      className="input-standard w-full text-right tabular-nums"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[12.5px] font-medium text-[#14171a]">
                        Giá bán <span className="text-[#dc2626]">*</span>
                      </label>
                      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#086880]">
                        <span className="material-symbols-outlined text-[14px]">
                          sell
                        </span>
                        <span>Thiết lập giá niêm yết</span>
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="input-standard w-full text-right tabular-nums font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* CARD 2: THÔNG TIN THUỐC & ĐƠN VỊ TÍNH */}
              <div className="kv-product-section-card">
                <div className="flex items-center justify-between mb-3.5">
                  <span className="text-[14px] font-bold text-[#14171a]">
                    Thông tin thuốc
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-[#475569]">
                    expand_less
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Thuốc kê đơn */}
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Thuốc kê đơn
                    </label>
                    <select
                      value={requiresPrescription ? "YES" : "NO"}
                      onChange={(e) =>
                        setRequiresPrescription(e.target.value === "YES")
                      }
                      aria-label="Chọn phân loại thuốc kê đơn"
                      className="input-standard w-full"
                    >
                      <option value="NO">Không (Thuốc không kê đơn)</option>
                      <option value="YES">Có (Thuốc kê đơn Rx)</option>
                    </select>
                  </div>

                  {/* Đơn vị tính cơ bản */}
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Đơn vị tính chuẩn <span className="text-[#dc2626]">*</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={
                          DEFAULT_UNITS.includes(unit) ? unit : "CUSTOM_UNIT"
                        }
                        onChange={(e) => {
                          if (e.target.value !== "CUSTOM_UNIT") {
                            setUnit(e.target.value);
                          }
                        }}
                        aria-label="Chọn đơn vị tính"
                        className="input-standard flex-1"
                      >
                        {DEFAULT_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                        <option value="CUSTOM_UNIT">Khác...</option>
                      </select>
                      {!DEFAULT_UNITS.includes(unit) && (
                        <input
                          type="text"
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          placeholder="Nhập ĐVT"
                          className="input-standard w-24"
                        />
                      )}
                    </div>
                  </div>

                  {/* Quy cách đóng gói */}
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Quy cách đóng gói
                    </label>
                    <input
                      type="text"
                      value={packagingSpec}
                      onChange={(e) => setPackagingSpec(e.target.value)}
                      placeholder="VD: Hộp 10 vỉ × 10 viên, Lọ 100v"
                      className="input-standard w-full"
                    />
                  </div>

                  {/* Định mức tồn ít nhất */}
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Định mức tồn ít nhất
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={warningThreshold}
                      onChange={(e) =>
                        setWarningThreshold(Number(e.target.value))
                      }
                      className="input-standard w-full text-right tabular-nums"
                    />
                  </div>

                  {/* Báo sắp hết hạn trước (ngày) — Thiết lập riêng cho từng thuốc */}
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Báo cận hạn trước (ngày)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      required
                      value={expiryWarningDaysInput}
                      onChange={(e) =>
                        setExpiryWarningDaysInput(Number(e.target.value))
                      }
                      title="Số ngày báo trước khi lô thuốc này hết hạn (VD: 60, 90, 180 ngày)"
                      className="input-standard w-full text-right tabular-nums"
                    />
                  </div>

                  {/* Khóa bán trước hạn (ngày) — Thiết lập riêng cho từng thuốc */}
                  <div>
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Khóa bán trước hạn (ngày)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      required
                      value={stopSaleThresholdDaysInput}
                      onChange={(e) =>
                        setStopSaleThresholdDaysInput(Number(e.target.value))
                      }
                      title="Số ngày trước hạn dùng sẽ tự động khóa bán trên POS (VD: 30 ngày cho thuốc ngắn ngày, 90 ngày cho thuốc dài ngày)"
                      className="input-standard w-full text-right tabular-nums"
                    />
                  </div>

                  {/* Hoạt chất */}
                  <div className="sm:col-span-2">
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Hoạt chất
                    </label>
                    <input
                      type="text"
                      value={activeIngredient}
                      onChange={(e) => setActiveIngredient(e.target.value)}
                      placeholder="VD: Paracetamol, Berberin clorid, Amoxicillin..."
                      className="input-standard w-full"
                    />
                  </div>

                  {/* Hàm lượng */}
                  <div className="sm:col-span-2">
                    <label className="text-[12.5px] font-medium text-[#14171a] block mb-1.5">
                      Hàm lượng
                    </label>
                    <input
                      type="text"
                      value={dosage}
                      onChange={(e) => setDosage(e.target.value)}
                      placeholder="VD: 500mg, 650mg, 100mg/5ml..."
                      className="input-standard w-full"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="kv-product-modal-footer">
              <label className="kv-radio-row font-medium text-[13.5px] text-[#14171a]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>Bán trực tiếp</span>
                <span
                  className="material-symbols-outlined text-[16px] text-[#64748b]"
                  title="Cho phép hiển thị và bán trực tiếp tại màn hình Bán thuốc"
                >
                  info
                </span>
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => resetForm(false)}
                  className="kv-btn kv-btn-outline !px-4"
                >
                  Bỏ qua
                </button>
                {!editingId && (
                  <button
                    type="button"
                    onClick={() => void saveMedicineRecord(true)}
                    className="kv-btn kv-btn-outline !px-4 font-semibold text-[#1e293b]"
                  >
                    Lưu &amp; Tạo thêm hàng
                  </button>
                )}
                <button
                  type="submit"
                  className="kv-btn kv-btn-primary !px-5 font-semibold"
                >
                  Lưu
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ====================================================================
          2-COLUMN CONTENT SPLIT (mainLeft Filter + mainRight Table)
         ==================================================================== */}
      <div className="kv-main-content">
        {/* LEFT FILTER RAIL (section.mainLeft.kv-sidebar.kv-sidebar-filter) */}
        <aside className="kv-sidebar-filter">
          {/* Card 1: Nhóm thuốc / Dạng bào chế */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${
                  dosageFormFilter !== "ALL" ? "blue-dot" : ""
                }`}
              >
                Nhóm / Dạng bào chế
              </h6>
              {dosageFormFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setDosageFormFilter("ALL")}
                  className="text-[11.5px] text-[#086880] hover:underline cursor-pointer"
                >
                  Tất cả
                </button>
              )}
            </div>
            <div className="kv-card-body">
              <select
                value={dosageFormFilter}
                onChange={(e) => setDosageFormFilter(e.target.value)}
                aria-label="Lọc theo nhóm / dạng bào chế"
                className="input-standard w-full !h-8.5 text-[12.5px] font-medium cursor-pointer"
              >
                <option value="ALL">
                  Tất cả nhóm thuốc ({medicines.length})
                </option>
                {dosageForms.map((df) => {
                  const count = medicines.filter(
                    (m) => m.dosageForm === df
                  ).length;
                  return (
                    <option key={df} value={df}>
                      {df} ({count})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Card 1B: Nhà cung cấp phân phối */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${
                  supplierFilter !== "ALL" ? "blue-dot" : ""
                }`}
              >
                Nhà cung cấp
              </h6>
              {supplierFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSupplierFilter("ALL")}
                  className="text-[11.5px] text-[#086880] hover:underline cursor-pointer"
                >
                  Tất cả
                </button>
              )}
            </div>
            <div className="kv-card-body">
              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                aria-label="Lọc theo nhà cung cấp"
                className="input-standard w-full !h-8 text-[12.5px]"
              >
                <option value="ALL">Tất cả nhà cung cấp</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={String(sup.id)}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Card 2: Tồn kho (onhandFilter) */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${
                  stockFilter !== "ALL" ? "blue-dot" : ""
                }`}
              >
                Tồn kho
              </h6>
            </div>
            <div className="kv-card-body">
              {[
                { id: "ALL", label: "Tất cả" },
                { id: "BELOW_MIN", label: "Sắp hết hàng" },
                { id: "IN_STOCK", label: "Còn hàng" },
                { id: "OUT_OF_STOCK", label: "Đã hết hàng" },
              ].map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="stockFilter"
                    checked={stockFilter === opt.id}
                    onChange={() => setStockFilter(opt.id as StockFilterMode)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Card 3: Lô - Hạn sử dụng (BatchExpire) */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${
                  batchFilter !== "ALL" ? "blue-dot" : ""
                }`}
              >
                Lô &amp; Hạn sử dụng
              </h6>
            </div>
            <div className="kv-card-body">
              <div className="mb-2">
                <select
                  value={nearExpiryDays}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setNearExpiryDays(next);
                    setBatchFilter("NEAR_EXPIRY");
                    try {
                      setConfiguredNearExpiryDays(next);
                      showToast(`Đã áp dụng mốc cảnh báo hạn dùng: ≤ ${next} ngày.`);
                    } catch {
                      // Nếu nhân viên bán thuốc chọn thì áp dụng lọc tạm trên phiên
                    }
                  }}
                  aria-label="Chọn mốc cảnh báo hạn sử dụng"
                  className="input-standard w-full !h-8 text-[12px] font-semibold text-[#086880] bg-[#f8fafc] cursor-pointer"
                >
                  <option value={30}>Hạn dùng: ≤ 30 ngày</option>
                  <option value={60}>Hạn dùng: ≤ 60 ngày</option>
                  <option value={90}>Hạn dùng: ≤ 90 ngày</option>
                  <option value={180}>Hạn dùng: ≤ 180 ngày</option>
                </select>
              </div>
              {[
                { id: "ALL", label: "Tất cả" },
                { id: "VALID", label: "Còn hạn bán" },
                {
                  id: "NEAR_EXPIRY",
                  label: `Sắp hết hạn (≤ ${nearExpiryDays} ngày)`,
                },
                { id: "EXPIRED", label: "Có lô đã hết hạn" },
                {
                  id: "MULTI_WITH_EXPIRED",
                  label: "Có ≥ 2 lô & có lô hết hạn",
                },
              ].map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="batchFilter"
                    checked={batchFilter === opt.id}
                    onChange={() => setBatchFilter(opt.id as BatchFilterMode)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Card 4: Phân loại thuốc kê đơn */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${
                  rxFilter !== "ALL" ? "blue-dot" : ""
                }`}
              >
                Phân loại thuốc
              </h6>
            </div>
            <div className="kv-card-body">
              {[
                { id: "ALL", label: "Tất cả" },
                { id: "RX", label: "Thuốc kê đơn" },
                { id: "OTC", label: "Thuốc không kê đơn" },
              ].map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="rxFilter"
                    checked={rxFilter === opt.id}
                    onChange={() => setRxFilter(opt.id as RxFilterMode)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Card 5: Lựa chọn hiển thị */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${
                  activeFilter !== "ALL" ? "blue-dot" : ""
                }`}
              >
                Trạng thái bán
              </h6>
            </div>
            <div className="kv-card-body">
              {[
                { id: "ALL", label: "Tất cả" },
                { id: "ACTIVE", label: "Đang kinh doanh" },
                { id: "INACTIVE", label: "Ngừng kinh doanh" },
              ].map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="activeFilter"
                    checked={activeFilter === opt.id}
                    onChange={() => setActiveFilter(opt.id as ActiveFilterMode)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* RIGHT DATA GRID (section.mainRight.kv-view-detail -> grdProducts) */}
        <section className="kv-table-wrap">
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  {canManageCatalog && (
                    <th className="w-9 text-center">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        className="accent-[#086880] cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="w-8"></th>
                  {visibleCols.code && <th>Mã thuốc</th>}
                  <th>Tên thuốc</th>
                  {visibleCols.ingredient && <th>Hoạt chất &amp; Hàm lượng</th>}
                  {visibleCols.dosageForm && <th>Dạng bào chế</th>}
                  {visibleCols.unit && <th>Đơn vị</th>}
                  {visibleCols.rx && <th>Phân loại</th>}
                  {visibleCols.price && <th className="text-right">Giá bán</th>}
                  {visibleCols.sellableStock && (
                    <th className="text-right">Số lượng còn</th>
                  )}
                  {canManageCatalog && visibleCols.totalStock && (
                    <th className="text-right">Tổng trong kho</th>
                  )}
                  {visibleCols.status && <th>Trạng thái</th>}
                  {canManageCatalog && (
                    <th className="text-right">Thao tác</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="py-12 text-center text-[#677484]"
                    >
                      Đang tải dữ liệu danh mục thuốc...
                    </td>
                  </tr>
                ) : filteredMedicines.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="py-12 text-center text-[#677484]"
                    >
                      Không tìm thấy mặt hàng thuốc nào khớp với điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  filteredMedicines.map((m) => {
                    const isExpanded = expandedId === m.id;
                    const isChecked = selectedIds.includes(m.id);
                    const detailData = detailDataMap[m.id];
                    const isLowStock = m.sellableStock <= m.warningThreshold;
                    const meta = extraMetaMap[m.id];

                    return (
                      <React.Fragment key={m.id}>
                        <tr
                          onClick={() => handleToggleExpand(m.id)}
                          className={`kv-data-row ${
                            isExpanded ? "is-expanded" : ""
                          }`}
                        >
                          {canManageCatalog && (
                            <td
                              className="text-center"
                              onClick={(e) => toggleSelectRow(m.id, e)}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="accent-[#086880] cursor-pointer"
                              />
                            </td>
                          )}
                          <td className="text-center text-[#677484]">
                            <span className="material-symbols-outlined text-[18px] align-middle">
                              {isExpanded ? "expand_more" : "chevron_right"}
                            </span>
                          </td>
                          {visibleCols.code && (
                            <td className="font-semibold text-[#086880] tabular-nums">
                              TH{String(m.id).padStart(4, "0")}
                            </td>
                          )}
                          <td>
                            <div className="flex items-center gap-2.5">
                              <img
                                src={meta?.imageUrl || getFallbackMedicineSvg(m)}
                                alt={m.name}
                                className="w-10 h-10 rounded-lg border border-[#e2e8f0] object-contain shrink-0 bg-white p-0.5"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-[#14171a] truncate">
                                  {m.name}
                                </div>
                                <div className="text-[11px] text-[#677484] flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <span>Lô - HSD ({m.batches.length} lô)</span>
                                  {meta?.packagingSpec && (
                                    <>
                                      <span>•</span>
                                      <span className="text-[#475569] font-medium">
                                        {meta.packagingSpec}
                                      </span>
                                    </>
                                  )}
                                  {meta?.supplierName && (
                                    <>
                                      <span>•</span>
                                      <span className="text-[#086880] font-medium">
                                        {meta.supplierName}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          {visibleCols.ingredient && (
                            <td className="text-[#25292e]">
                              <div>{m.activeIngredient ?? "—"}</div>
                              {m.dosage && (
                                <div className="text-[11.5px] text-[#677484]">
                                  Hàm lượng: {m.dosage}
                                </div>
                              )}
                            </td>
                          )}
                          {visibleCols.dosageForm && (
                            <td className="text-[#25292e]">
                              {m.dosageForm ?? "—"}
                            </td>
                          )}
                          {visibleCols.unit && (
                            <td className="text-[#14171a] font-medium">
                              {m.unit}
                            </td>
                          )}
                          {visibleCols.rx && (
                            <td>
                              {m.requiresPrescription ? (
                                <span className="kv-badge kv-badge-warning">
                                  Thuốc kê đơn
                                </span>
                              ) : (
                                <span className="kv-badge kv-badge-gray">
                                  Không kê đơn
                                </span>
                              )}
                            </td>
                          )}
                          {visibleCols.price && (
                            <td className="text-right font-semibold text-[#14171a] tabular-nums">
                              {formatVnd(m.price)}
                            </td>
                          )}
                          {visibleCols.sellableStock && (
                            <td className="text-right tabular-nums">
                              <span
                                className={`font-bold ${
                                  isLowStock
                                    ? "text-[#dc2626]"
                                    : "text-[#2f6314]"
                                }`}
                              >
                                {m.sellableStock}
                              </span>
                              {isLowStock && (
                                <span
                                  className="ml-1 text-[11px] text-[#ff8800]"
                                  title={`Định mức tối thiểu: ${m.warningThreshold}`}
                                >
                                  (!)
                                </span>
                              )}
                            </td>
                          )}
                          {canManageCatalog && visibleCols.totalStock && (
                            <td className="text-right font-medium text-[#25292e] tabular-nums">
                              {m.totalStock}
                            </td>
                          )}
                          {visibleCols.status && (
                            <td>
                              <div className="flex flex-col items-start gap-1">
                                {m.isActive ? (
                                  <span className="kv-badge kv-badge-success">
                                    Đang kinh doanh
                                  </span>
                                ) : (
                                  <span className="kv-badge kv-badge-gray">
                                    Ngừng kinh doanh
                                  </span>
                                )}
                                {m.pendingStatusApproval && (
                                  <span className="kv-badge kv-badge-warning text-[11px]">
                                    Chờ duyệt{" "}
                                    {m.pendingStatusApproval.targetIsActive
                                      ? "mở bán"
                                      : "ngừng KD"}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                          {canManageCatalog && (
                            <td
                              className="text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                {m.pendingStatusApproval &&
                                  roles.includes("QUAN_LY") && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          handleApproveStatus(m, e)
                                        }
                                        className="kv-btn kv-btn-primary !h-7 !px-2.5 !text-[12px]"
                                        title={`Phê duyệt đề xuất của ${m.pendingStatusApproval.requestedByName}`}
                                      >
                                        Duyệt{" "}
                                        {m.pendingStatusApproval.targetIsActive
                                          ? "mở bán"
                                          : "ngừng KD"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          handleRejectStatus(m, e)
                                        }
                                        className="kv-btn kv-btn-outline !h-7 !px-2 !text-[12px] text-[#dc2626]"
                                        title="Từ chối đề xuất"
                                      >
                                        Từ chối
                                      </button>
                                    </>
                                  )}
                                {m.pendingStatusApproval &&
                                  !roles.includes("QUAN_LY") && (
                                    <button
                                      type="button"
                                      onClick={(e) => handleRejectStatus(m, e)}
                                      className="kv-btn kv-btn-outline !h-7 !px-2 !text-[12px] text-[#b45309]"
                                      title="Hủy đề xuất đang chờ Quản lý duyệt"
                                    >
                                      Hủy đề xuất
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={(e) => openEdit(m, e)}
                                  className="kv-btn kv-btn-outline-primary !h-7 !px-2.5 !text-[12px]"
                                  title="Chỉnh sửa thông tin thuốc"
                                >
                                  Sửa
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteMedicine(m, e)}
                                  className="kv-btn kv-btn-outline !h-7 !px-2.5 !text-[12px] text-[#dc2626]"
                                  title={
                                    roles.includes("QUAN_LY")
                                      ? "Xóa thuốc hoặc ngừng kinh doanh"
                                      : "Đề xuất ngừng kinh doanh (cần Quản lý duyệt)"
                                  }
                                >
                                  {roles.includes("QUAN_LY")
                                    ? "Xóa"
                                    : "Ngừng KD"}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>

                        {/* ====================================================
                            INLINE MASTER-DETAIL ROW
                           ==================================================== */}
                        {isExpanded && (
                          <tr>
                            <td colSpan={13} className="kv-detail-cell">
                              {/* Schema-Aligned Tabs: Thông tin thuốc | Lô - Hạn sử dụng | Thẻ kho (chỉ Quản lý/Kho) */}
                              <div className="kv-detail-tabs">
                                {[
                                  {
                                    id: "INFO" as const,
                                    label: "Thông tin thuốc",
                                    icon: "info",
                                  },
                                  {
                                    id: "BATCH_EXPIRE" as const,
                                    label: `Lô - Hạn sử dụng (${m.batches.length})`,
                                    icon: "layers",
                                  },
                                  ...(canManageCatalog
                                    ? [
                                        {
                                          id: "STOCK_CARD" as const,
                                          label: "Thẻ kho (Nhập - Xuất - Kiểm kê)",
                                          icon: "history",
                                        },
                                      ]
                                    : []),
                                ].map((t) => (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setDetailTab(t.id)}
                                    className={`kv-tab-btn ${
                                      detailTab === t.id ? "active" : ""
                                    }`}
                                  >
                                    <span className="material-symbols-outlined text-[16px]">
                                      {t.icon}
                                    </span>
                                    <span>{t.label}</span>
                                  </button>
                                ))}
                              </div>

                              <div className="kv-detail-body">
                                {/* TAB 1: THÔNG TIN THUỐC (Bảng Medicine) */}
                                {detailTab === "INFO" && (
                                  <div className="flex flex-col gap-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e2e8f0]">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[16px] font-bold text-[#086880]">
                                          {m.name}
                                        </span>
                                        <span className="kv-badge kv-badge-success">
                                          Quản lý theo Lô - HSD ({m.batches.length} lô)
                                        </span>
                                        {m.requiresPrescription ? (
                                          <span className="kv-badge kv-badge-warning">
                                            Thuốc kê đơn
                                          </span>
                                        ) : (
                                          <span className="kv-badge kv-badge-gray">
                                            Thuốc không kê đơn
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                                      {/* Cột ảnh đại diện thuốc */}
                                      <div className="lg:col-span-3 flex flex-col items-center justify-center rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3">
                                        <img
                                          src={
                                            meta?.imageUrl ||
                                            getFallbackMedicineSvg(m)
                                          }
                                          alt={m.name}
                                          className="w-36 h-36 rounded-lg object-contain bg-white border border-[#e2e8f0] p-1"
                                        />
                                        <span className="text-[11.5px] font-semibold text-[#475569] mt-2 text-center">
                                          {m.dosageForm || "Chưa phân nhóm"}
                                        </span>
                                      </div>

                                      {/* Cột thông số giá bán & định mức tồn */}
                                      <div className="lg:col-span-5 grid grid-cols-2 gap-x-6 gap-y-2.5 text-[13px]">
                                        <div className="flex justify-between py-1.5 border-b border-[#f8fafc]">
                                          <span className="text-[#677484]">
                                            Giá bán niêm yết:
                                          </span>
                                          <span className="font-bold text-[#086880] tabular-nums">
                                            {formatVnd(m.price)}
                                          </span>
                                        </div>
                                        {canManageCatalog && (
                                          <div className="flex justify-between py-1.5 border-b border-[#f8fafc]">
                                            <span className="text-[#677484]">
                                              Giá vốn tham khảo:
                                            </span>
                                            <span className="font-semibold text-[#475569] tabular-nums">
                                              {meta?.costPrice
                                                ? formatVnd(meta.costPrice)
                                                : "Theo lô nhập"}
                                            </span>
                                          </div>
                                        )}
                                        <div className="flex justify-between py-1.5 border-b border-[#f8fafc]">
                                          <span className="text-[#677484]">
                                            Đơn vị tính chuẩn:
                                          </span>
                                          <span className="font-semibold text-[#14171a]">
                                            {m.unit}
                                          </span>
                                        </div>
                                        <div className="flex justify-between py-1.5 border-b border-[#f8fafc]">
                                          <span className="text-[#677484]">
                                            Định mức tồn ít nhất:
                                          </span>
                                          <span className="font-medium text-[#14171a] tabular-nums">
                                            {m.warningThreshold} {m.unit}
                                          </span>
                                        </div>
                                        <div className="flex justify-between py-1.5 border-b border-[#f8fafc]">
                                          <span className="text-[#677484]">
                                            Tồn có thể bán:
                                          </span>
                                          <span className="font-bold text-[#2f6314] tabular-nums">
                                            {m.sellableStock} {m.unit}
                                          </span>
                                        </div>
                                        {canManageCatalog && (
                                          <div className="flex justify-between py-1.5 border-b border-[#f8fafc] col-span-2">
                                            <span className="text-[#677484]">
                                              Tổng tồn trong kho (gồm mọi lô):
                                            </span>
                                            <span className="font-semibold text-[#14171a] tabular-nums">
                                              {m.totalStock} {m.unit}
                                            </span>
                                          </div>
                                        )}
                                      </div>

                                      {/* Cột thông tin Dược học GPP & Nhà cung cấp */}
                                      <div className="lg:col-span-4 bg-[#f8fafd] rounded-lg border border-[#dce8fa] p-3.5 flex flex-col gap-2">
                                        <div className="text-[12.5px] font-bold text-[#00387a] flex items-center gap-1.5 pb-1.5 border-b border-[#dce8fa]">
                                          <span className="material-symbols-outlined text-[16px] text-[#086880]">
                                            medication
                                          </span>
                                          <span>
                                            Thông tin Dược học &amp; Nguồn cung ứng
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
                                          <div>
                                            <span className="text-[#677484] block text-[11.5px]">
                                              Hoạt chất chính
                                            </span>
                                            <span className="font-semibold text-[#14171a]">
                                              {m.activeIngredient ||
                                                "Chưa cập nhật"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-[#677484] block text-[11.5px]">
                                              Hàm lượng
                                            </span>
                                            <span className="font-semibold text-[#14171a]">
                                              {m.dosage || "Chưa cập nhật"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-[#677484] block text-[11.5px]">
                                              Quy cách đóng gói
                                            </span>
                                            <span className="font-semibold text-[#14171a]">
                                              {meta?.packagingSpec || "Theo đơn vị chuẩn"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-[#677484] block text-[11.5px]">
                                              Phân loại kê đơn
                                            </span>
                                            <span className="font-semibold text-[#14171a]">
                                              {m.requiresPrescription
                                                ? "Thuốc kê đơn"
                                                : "Thuốc không kê đơn"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-[#677484] block text-[11.5px]">
                                              Nhà cung cấp chính
                                            </span>
                                            <span className="font-semibold text-[#086880]">
                                              {meta?.supplierName || "Chưa gán NCC"}
                                            </span>
                                          </div>
                                          <div>
                                            <span className="text-[#677484] block text-[11.5px]">
                                              Hãng / Nước sản xuất
                                            </span>
                                            <span className="font-semibold text-[#14171a]">
                                              {meta?.manufacturer || "Chưa cập nhật"}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#e2e8f0]">
                                      {canManageCatalog && (
                                        <button
                                          type="button"
                                          onClick={(e) => openEdit(m, e)}
                                          className="kv-btn kv-btn-success"
                                        >
                                          <span className="material-symbols-outlined text-[17px]">
                                            edit_square
                                          </span>
                                          <span>Cập nhật</span>
                                        </button>
                                      )}
                                      {canImport && (
                                        <Link
                                          href="/goods-receipts"
                                          className="kv-btn kv-btn-primary"
                                        >
                                          <span className="material-symbols-outlined text-[17px]">
                                            add_box
                                          </span>
                                          <span>Nhập lô mới</span>
                                        </Link>
                                      )}
                                      {canSell && m.isActive && (
                                        <Link
                                          href="/sales"
                                          className="kv-btn kv-btn-outline-primary"
                                        >
                                          <span className="material-symbols-outlined text-[17px]">
                                            shopping_basket
                                          </span>
                                          <span>Bán tại quầy</span>
                                        </Link>
                                      )}
                                      {canManageCatalog && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleToggleActiveStatus(m)
                                          }
                                          className="kv-btn kv-btn-outline"
                                        >
                                          <span className="material-symbols-outlined text-[17px]">
                                            {m.isActive
                                              ? "visibility_off"
                                              : "visibility"}
                                          </span>
                                          <span>
                                            {roles.includes("QUAN_LY")
                                              ? m.isActive
                                                ? "Ngừng kinh doanh"
                                                : "Mở kinh doanh"
                                              : m.isActive
                                                ? "Đề xuất ngừng KD (Chờ duyệt)"
                                                : "Đề xuất mở bán (Chờ duyệt)"}
                                          </span>
                                        </button>
                                      )}
                                      {canManageCatalog && (
                                        <button
                                          type="button"
                                          onClick={(e) =>
                                            handleDeleteMedicine(m, e)
                                          }
                                          className="kv-btn kv-btn-outline text-[#dc2626]"
                                        >
                                          <span className="material-symbols-outlined text-[17px]">
                                            delete
                                          </span>
                                          <span>Xóa thuốc</span>
                                        </button>
                                      )}
                                      <Link
                                        href={`/medicines/${m.id}`}
                                        className="kv-btn kv-btn-outline"
                                      >
                                        <span className="material-symbols-outlined text-[17px]">
                                          open_in_new
                                        </span>
                                        <span>Xem chi tiết</span>
                                      </Link>
                                    </div>
                                  </div>
                                )}

                                {/* TAB 2: LÔ - HẠN SỬ DỤNG */}
                                {detailTab === "BATCH_EXPIRE" && (
                                  <div className="flex flex-col gap-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="relative w-72">
                                        <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-[#677484]">
                                          search
                                        </span>
                                        <input
                                          type="text"
                                          value={inlineBatchSearch}
                                          onChange={(e) =>
                                            setInlineBatchSearch(e.target.value)
                                          }
                                          placeholder="Tìm số lô, hạn sử dụng..."
                                          className="input-standard pl-8 h-8 w-full text-[12.5px]"
                                        />
                                      </div>

                                      {canManageCatalog && (
                                        <div className="flex flex-wrap items-center gap-2">
                                          {m.batches.some(
                                            (b) =>
                                              b.isExpired && b.stockQuantity > 0
                                          ) && (
                                            <Link
                                              href={`/stocktakes?action=create&medicineId=${m.id}&disposeExpired=1`}
                                              className="kv-btn kv-btn-danger !h-8 !px-3 !text-[12px]"
                                            >
                                              <span className="material-symbols-outlined text-[16px]">
                                                delete_sweep
                                              </span>
                                              <span>
                                                Kiểm kê đưa lô hết hạn về 0
                                              </span>
                                            </Link>
                                          )}
                                          <Link
                                            href={`/stocktakes?action=create&medicineId=${m.id}`}
                                            className="kv-btn kv-btn-outline-primary !h-8 !px-3 !text-[12px]"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              fact_check
                                            </span>
                                            <span>
                                              Kiểm kê thuốc này ({m.batches.length}{" "}
                                              lô)
                                            </span>
                                          </Link>
                                        </div>
                                      )}
                                    </div>

                                    <div className="border border-[#e2e8f0] rounded-md overflow-hidden">
                                      <table className="kv-table">
                                        <thead>
                                          <tr className="bg-[#f7f8f9] border-b border-[#e2e8f0]">
                                            <th>Số lô</th>
                                            <th>Hạn sử dụng</th>
                                            <th>Thứ tự ưu tiên bán</th>
                                            <th>Tình trạng hạn dùng</th>
                                            <th className="text-right">
                                              Số lượng còn
                                            </th>
                                            {canManageCatalog && (
                                              <th className="text-right">
                                                Thao tác xử lý lô
                                              </th>
                                            )}
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#e2e8f0]">
                                          {m.batches
                                            .filter((b) =>
                                              !inlineBatchSearch.trim()
                                                ? true
                                                : b.batchNumber
                                                    .toLowerCase()
                                                    .includes(
                                                      inlineBatchSearch
                                                        .trim()
                                                        .toLowerCase()
                                                    ) ||
                                                  formatDateVn(
                                                    b.expiryDate
                                                  ).includes(
                                                    inlineBatchSearch.trim()
                                                  )
                                            )
                                            .map((b) => {
                                              const sellableSorted = [
                                                ...m.batches,
                                              ]
                                                .filter(
                                                  (x) =>
                                                    !x.isExpired &&
                                                    x.stockQuantity > 0
                                                )
                                                .sort((x, y) =>
                                                  x.expiryDate.localeCompare(
                                                    y.expiryDate
                                                  )
                                                );
                                              const fefoIdx =
                                                sellableSorted.findIndex(
                                                  (x) => x.id === b.id
                                                );

                                              return (
                                                <tr key={b.id}>
                                                  <td className="font-bold text-[#14171a] tabular-nums">
                                                    {b.batchNumber}
                                                  </td>
                                                  <td className="tabular-nums font-medium">
                                                    {formatDateVn(b.expiryDate)}
                                                  </td>
                                                  <td>
                                                    {fefoIdx >= 0 ? (
                                                      <span className="kv-badge kv-badge-primary">
                                                        Bán trước #
                                                        {fefoIdx + 1}
                                                      </span>
                                                    ) : b.isExpired ? (
                                                      <span className="kv-badge kv-badge-danger">
                                                        Ngừng bán
                                                      </span>
                                                    ) : (
                                                      <span className="kv-badge kv-badge-gray">
                                                        Đã hết hàng (0)
                                                      </span>
                                                    )}
                                                  </td>
                                                  <td>
                                                    {b.isExpired ? (
                                                      <span className="kv-badge kv-badge-danger">
                                                        Quá hạn{" "}
                                                        {Math.abs(
                                                          b.daysUntilExpiry
                                                        )}{" "}
                                                        ngày
                                                      </span>
                                                    ) : b.daysUntilExpiry <=
                                                      60 ? (
                                                      <span className="kv-badge kv-badge-warning">
                                                        Sắp hết hạn (còn{" "}
                                                        {b.daysUntilExpiry}{" "}
                                                        ngày)
                                                      </span>
                                                    ) : (
                                                      <span className="kv-badge kv-badge-success">
                                                        Còn {b.daysUntilExpiry}{" "}
                                                        ngày
                                                      </span>
                                                    )}
                                                  </td>
                                                  <td className="text-right font-bold text-[#14171a] tabular-nums">
                                                    {b.stockQuantity} {m.unit}
                                                  </td>
                                                  {canManageCatalog && (
                                                    <td className="text-right whitespace-nowrap">
                                                      <div className="inline-flex items-center justify-end gap-1.5">
                                                        <Link
                                                          href={`/stocktakes?action=create&medicineId=${m.id}&disposeBatchId=${b.id}`}
                                                          className={`kv-btn !h-7 !px-2.5 !text-[11.5px] ${
                                                            b.isExpired
                                                              ? "kv-btn-danger"
                                                              : "kv-btn-outline-primary"
                                                          }`}
                                                          title={
                                                            b.isExpired
                                                              ? "Mở màn hình Kiểm kê để đưa lô hết hạn này về 0 và gửi Quản lý duyệt"
                                                              : "Mở màn hình Kiểm kê cho lô thuốc này"
                                                          }
                                                        >
                                                          {b.isExpired
                                                            ? "Kiểm kê loại bỏ lô hết hạn"
                                                            : "Kiểm kê lô"}
                                                        </Link>
                                                      </div>
                                                    </td>
                                                  )}
                                                </tr>
                                              );
                                            })}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}

                                {/* TAB 3: THẺ KHO (Lịch sử Nhập - Bán - Kiểm kê) */}
                                {detailTab === "STOCK_CARD" && (
                                  <div className="flex flex-col gap-3">
                                    {detailLoadingId === m.id && !detailData ? (
                                      <div className="py-8 text-center text-[#677484]">
                                        Đang tải lịch sử nhập - xuất - kiểm kê...
                                      </div>
                                    ) : detailData ? (
                                      <div className="overflow-x-auto border border-[#e2e8f0] rounded-md">
                                        <table className="kv-table">
                                          <thead>
                                            <tr className="bg-[#f7f8f9] border-b border-[#e2e8f0]">
                                              <th>Chứng từ</th>
                                              <th>Nghiệp vụ</th>
                                              <th>Lô liên quan</th>
                                              <th>Thời gian</th>
                                              <th className="text-right">
                                                Đơn giá giao dịch
                                              </th>
                                              <th className="text-right">
                                                SL biến động
                                              </th>
                                              <th>Trạng thái</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-[#e2e8f0]">
                                            {detailData.receiptHistory.map(
                                              (r, idx) => (
                                                <tr key={`rc-${idx}`}>
                                                  <td>
                                                    <Link
                                                      href={`/goods-receipts/${r.receiptId}`}
                                                      className="font-semibold text-[#086880] hover:underline tabular-nums"
                                                    >
                                                      PN-
                                                      {String(
                                                        r.receiptId
                                                      ).padStart(4, "0")}
                                                    </Link>
                                                  </td>
                                                  <td>
                                                    Nhập từ NCC:{" "}
                                                    <strong>
                                                      {r.supplierName}
                                                    </strong>
                                                  </td>
                                                  <td className="tabular-nums">
                                                    Lô {r.expectedBatchNumber}{" "}
                                                    (HSD:{" "}
                                                    {formatDateVn(
                                                      r.expectedExpiryDate
                                                    )}
                                                    )
                                                  </td>
                                                  <td className="tabular-nums text-[#677484]">
                                                    {formatDateTimeVn(
                                                      r.completedAt ??
                                                        r.createdAt
                                                    )}
                                                  </td>
                                                  <td className="text-right tabular-nums">
                                                    {formatVnd(r.unitPrice)}
                                                  </td>
                                                  <td className="text-right font-bold text-[#2f6314] tabular-nums">
                                                    +{r.quantity} {m.unit}
                                                  </td>
                                                  <td>
                                                    <span
                                                      className={`kv-badge ${
                                                        r.status === "HOAN_TAT"
                                                          ? "kv-badge-success"
                                                          : r.status === "NHAP"
                                                            ? "kv-badge-warning"
                                                            : "kv-badge-gray"
                                                      }`}
                                                    >
                                                      {r.status === "HOAN_TAT"
                                                        ? "HOAN_TAT"
                                                        : r.status === "NHAP"
                                                          ? "NHAP"
                                                          : "DA_HUY"}
                                                    </span>
                                                  </td>
                                                </tr>
                                              )
                                            )}
                                            {detailData.saleHistory.map(
                                              (s, idx) => (
                                                <tr key={`sl-${idx}`}>
                                                  <td>
                                                    <Link
                                                      href={`/invoices/${s.invoiceId}`}
                                                      className="font-semibold text-[#086880] hover:underline tabular-nums"
                                                    >
                                                      HĐ-
                                                      {String(
                                                        s.invoiceId
                                                      ).padStart(4, "0")}
                                                    </Link>
                                                  </td>
                                                  <td>
                                                    Bán tại quầy:{" "}
                                                    <strong>
                                                      {s.customerName}
                                                    </strong>
                                                  </td>
                                                  <td className="tabular-nums">
                                                    {s.allocations.length > 0
                                                      ? s.allocations
                                                          .map(
                                                            (a) =>
                                                              `Lô ${a.batchNumber} (${a.quantity})`
                                                          )
                                                          .join(", ")
                                                      : "Chưa xuất lô (Nháp)"}
                                                  </td>
                                                  <td className="tabular-nums text-[#677484]">
                                                    {formatDateTimeVn(
                                                      s.completedAt ??
                                                        s.createdAt
                                                    )}
                                                  </td>
                                                  <td className="text-right tabular-nums">
                                                    {formatVnd(s.unitPrice)}
                                                  </td>
                                                  <td className="text-right font-bold text-[#dc2626] tabular-nums">
                                                    -{s.quantity} {m.unit}
                                                  </td>
                                                  <td>
                                                    <span
                                                      className={`kv-badge ${
                                                        s.status === "HOAN_TAT"
                                                          ? "kv-badge-success"
                                                          : s.status === "NHAP"
                                                            ? "kv-badge-warning"
                                                            : "kv-badge-gray"
                                                      }`}
                                                    >
                                                      {s.status}
                                                    </span>
                                                  </td>
                                                </tr>
                                              )
                                            )}
                                            {detailData.stocktakeHistory.map(
                                              (st, idx) => (
                                                <tr key={`st-${idx}`}>
                                                  <td>
                                                    <Link
                                                      href={`/stocktakes/${st.stocktakeId}`}
                                                      className="font-semibold text-[#086880] hover:underline tabular-nums"
                                                    >
                                                      KK-
                                                      {String(
                                                        st.stocktakeId
                                                      ).padStart(4, "0")}
                                                    </Link>
                                                  </td>
                                                  <td>
                                                    Kiểm kê:{" "}
                                                    {st.reason ||
                                                      "Khớp số liệu"}
                                                  </td>
                                                  <td className="tabular-nums">
                                                    Lô {st.batchNumber}
                                                  </td>
                                                  <td className="tabular-nums text-[#677484]">
                                                    {formatDateTimeVn(
                                                      st.completedAt ??
                                                        st.createdAt
                                                    )}
                                                  </td>
                                                  <td className="text-right text-[#677484]">
                                                    —
                                                  </td>
                                                  <td className="text-right font-bold tabular-nums">
                                                    {st.discrepancy > 0
                                                      ? `+${st.discrepancy}`
                                                      : st.discrepancy}{" "}
                                                    {m.unit}
                                                  </td>
                                                  <td>
                                                    <span className="kv-badge kv-badge-primary">
                                                      {st.status}
                                                    </span>
                                                  </td>
                                                </tr>
                                              )
                                            )}
                                            {detailData.receiptHistory
                                              .length === 0 &&
                                              detailData.saleHistory.length ===
                                                0 &&
                                              detailData.stocktakeHistory
                                                .length === 0 && (
                                                <tr>
                                                  <td
                                                    colSpan={7}
                                                    className="py-6 text-center text-[#677484]"
                                                  >
                                                    Chưa có phát sinh giao dịch
                                                    cho thuốc này.
                                                  </td>
                                                </tr>
                                              )}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : null}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
