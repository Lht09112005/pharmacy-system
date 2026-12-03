"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getInventoryAlertsApi,
  getMedicinesApi,
  updateMedicineApi,
  zeroOutInventoryLotApi,
  deleteInventoryLotApi,
  getConfiguredNearExpiryDays,
  setConfiguredNearExpiryDays,
  getStoredAuthUser,
  type InventoryAlertsData,
  type MedicineRecord,
} from "@/lib/api-client";
import { getFallbackMedicineSvg } from "@/lib/medicine-visuals";
import { notify } from "@/lib/notify";

type AlertMenuTab = "LOW_STOCK" | "NEAR_EXPIRY" | "EXPIRED";
type AlertSortOrder = "URGENCY" | "STOCK_ASC" | "NAME_ASC" | "CODE_ASC";

function formatDateVn(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function InventoryAlertsPage() {
  const [alerts, setAlerts] = useState<InventoryAlertsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AlertMenuTab>("LOW_STOCK");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [sortOrder, setSortOrder] = useState<AlertSortOrder>("URGENCY");

  const [expiryHorizonDays, setExpiryHorizonDays] = useState<number>(60);
  const [searchQuery, setSearchQuery] = useState("");

  const [canConfigureAlerts, setCanConfigureAlerts] = useState(false);
  const [canManageWarehouse, setCanManageWarehouse] = useState(false);
  const [canSell, setCanSell] = useState(false);

  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [editingMedId, setEditingMedId] = useState<number | null>(null);
  const [editingThresholdVal, setEditingThresholdVal] = useState<string>("");
  const [editingExpiryMedId, setEditingExpiryMedId] = useState<number | null>(null);
  const [editingExpiryVal, setEditingExpiryVal] = useState<string>("");
  const [savingMedId, setSavingMedId] = useState<number | null>(null);

  const [showThresholdModal, setShowThresholdModal] = useState(false);
  const [modalMode, setModalMode] = useState<"BY_CATEGORY" | "BY_MEDICINE">(
    "BY_CATEGORY"
  );
  const [modalCategoryFilter, setModalCategoryFilter] = useState<string>("ALL");
  const [allMedicines, setAllMedicines] = useState<MedicineRecord[]>([]);
  const [loadingMedicines, setLoadingMedicines] = useState(false);
  const [modalSearch, setModalSearch] = useState("");
  const [draftThresholds, setDraftThresholds] = useState<Record<number, string>>(
    {}
  );
  const [draftExpiryDays, setDraftExpiryDays] = useState<Record<number, string>>(
    {}
  );
  const [draftStopSaleDays, setDraftStopSaleDays] = useState<Record<number, string>>(
    {}
  );
  const [catDraftThresholds, setCatDraftThresholds] = useState<
    Record<string, string>
  >({});
  const [catDraftExpiryDays, setCatDraftExpiryDays] = useState<
    Record<string, string>
  >({});
  const [catDraftStopSaleDays, setCatDraftStopSaleDays] = useState<
    Record<string, string>
  >({});
  const [savingBulk, setSavingBulk] = useState(false);

  const showNotice = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const hasLoadedOnceRef = React.useRef(false);

  const loadAlerts = useCallback(
    async (overrideDays?: number, silent = false) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      try {
        const days = overrideDays ?? getConfiguredNearExpiryDays();
        const res = await getInventoryAlertsApi(days);
        setAlerts(res.data);
        hasLoadedOnceRef.current = true;
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const syncAuthAndData = (silent = false) => {
      const user = getStoredAuthUser();
      const isManagerOrWarehouse =
        user.roles.includes("QUAN_LY") || user.roles.includes("QUAN_LY_KHO");
      setCanConfigureAlerts(isManagerOrWarehouse);
      setCanManageWarehouse(isManagerOrWarehouse);
      setCanSell(
        user.roles.includes("QUAN_LY") || user.roles.includes("BAN_THUOC")
      );

      const savedDays = getConfiguredNearExpiryDays();
      setExpiryHorizonDays(savedDays);
      void loadAlerts(savedDays, silent);
    };
    syncAuthAndData(false);
    const onSync = () => syncAuthAndData(true);
    window.addEventListener("pharmacy-db-updated", onSync);
    window.addEventListener("pharmacy-auth-updated", onSync);
    return () => {
      window.removeEventListener("pharmacy-db-updated", onSync);
      window.removeEventListener("pharmacy-auth-updated", onSync);
    };
  }, [loadAlerts]);

  const handleApplyNearExpiryDays = async (daysToApply: number) => {
    const parsed = Math.min(3650, Math.max(1, Math.round(daysToApply || 60)));
    setExpiryHorizonDays(parsed);

    if (canConfigureAlerts) {
      try {
        setConfiguredNearExpiryDays(parsed);
        await loadAlerts(parsed);
        showNotice(
          "success",
          `Đã áp dụng mốc báo sắp hết hạn: trước ${parsed} ngày.`
        );
      } catch (err) {
        showNotice(
          "error",
          err instanceof Error
            ? err.message
            : "Không thể lưu ngưỡng cảnh báo hạn dùng."
        );
      }
    } else {
      await loadAlerts(parsed);
    }
  };

  const handleSaveInlineThreshold = async (
    medicineId: number,
    medicineName: string
  ) => {
    const nextThreshold = Math.max(0, Math.round(Number(editingThresholdVal)));
    if (Number.isNaN(nextThreshold)) {
      showNotice("error", "Định mức tồn kho tối thiểu phải là số không âm.");
      return;
    }
    setSavingMedId(medicineId);
    try {
      await updateMedicineApi(medicineId, { warningThreshold: nextThreshold });
      setEditingMedId(null);
      await loadAlerts(expiryHorizonDays);
      showNotice(
        "success",
        `Đã cập nhật mức tồn tối thiểu của "${medicineName}" thành ${nextThreshold}.`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof Error
          ? err.message
          : "Không thể cập nhật định mức tồn kho."
      );
    } finally {
      setSavingMedId(null);
    }
  };

  const handleSaveInlineExpiryDays = async (
    medicineId: number,
    medicineName: string
  ) => {
    const nextDays = Math.min(3650, Math.max(1, Math.round(Number(editingExpiryVal))));
    if (Number.isNaN(nextDays) || nextDays <= 0) {
      showNotice("error", "Số ngày báo trước hạn dùng phải lớn hơn 0.");
      return;
    }
    setSavingMedId(medicineId);
    try {
      await updateMedicineApi(medicineId, { expiryWarningDays: nextDays });
      setEditingExpiryMedId(null);
      await loadAlerts(expiryHorizonDays);
      showNotice(
        "success",
        `Đã thiết lập báo sắp hết hạn trước ${nextDays} ngày cho "${medicineName}".`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof Error
          ? err.message
          : "Không thể cập nhật mốc cảnh báo hạn dùng."
      );
    } finally {
      setSavingMedId(null);
    }
  };

  const openAllMedicinesThresholdModal = async () => {
    setShowThresholdModal(true);
    setModalMode("BY_CATEGORY");
    setModalCategoryFilter("ALL");
    setLoadingMedicines(true);
    setModalSearch("");
    try {
      const res = await getMedicinesApi(undefined, true);
      setAllMedicines(res.data);
      const initialDrafts: Record<number, string> = {};
      const initialExpiry: Record<number, string> = {};
      const initialStopSale: Record<number, string> = {};
      const catTh: Record<string, string> = {};
      const catExp: Record<string, string> = {};
      const catStop: Record<string, string> = {};
      for (const m of res.data) {
        initialDrafts[m.id] = String(m.warningThreshold);
        initialExpiry[m.id] = String(m.expiryWarningDays ?? 90);
        initialStopSale[m.id] = String(m.stopSaleThresholdDays ?? 30);
        const catKey = (m.dosageForm || "Khác").trim();
        if (!(catKey in catTh)) {
          catTh[catKey] = String(m.warningThreshold);
          catExp[catKey] = String(m.expiryWarningDays ?? 90);
          catStop[catKey] = String(m.stopSaleThresholdDays ?? 30);
        }
      }
      setDraftThresholds(initialDrafts);
      setDraftExpiryDays(initialExpiry);
      setDraftStopSaleDays(initialStopSale);
      setCatDraftThresholds(catTh);
      setCatDraftExpiryDays(catExp);
      setCatDraftStopSaleDays(catStop);
    } catch (err) {
      showNotice(
        "error",
        err instanceof Error ? err.message : "Không thể tải danh mục thuốc."
      );
    } finally {
      setLoadingMedicines(false);
    }
  };

  const applyCategoryDraftToMedicines = (
    catName: string,
    nextTh?: string,
    nextExp?: string,
    nextStop?: string
  ) => {
    const thVal = nextTh ?? catDraftThresholds[catName];
    const expVal = nextExp ?? catDraftExpiryDays[catName];
    const stopVal = nextStop ?? catDraftStopSaleDays[catName];

    setDraftThresholds((prev) => {
      const copy = { ...prev };
      for (const m of allMedicines) {
        if ((m.dosageForm || "Khác").trim() === catName && thVal !== undefined) {
          copy[m.id] = thVal;
        }
      }
      return copy;
    });
    setDraftExpiryDays((prev) => {
      const copy = { ...prev };
      for (const m of allMedicines) {
        if ((m.dosageForm || "Khác").trim() === catName && expVal !== undefined) {
          copy[m.id] = expVal;
        }
      }
      return copy;
    });
    setDraftStopSaleDays((prev) => {
      const copy = { ...prev };
      for (const m of allMedicines) {
        if ((m.dosageForm || "Khác").trim() === catName && stopVal !== undefined) {
          copy[m.id] = stopVal;
        }
      }
      return copy;
    });
  };

  const handleSaveAllModalThresholds = async () => {
    const changedMeds = allMedicines.filter((m) => {
      const rawTh = draftThresholds[m.id];
      const rawExp = draftExpiryDays[m.id];
      const rawStop = draftStopSaleDays[m.id];
      const numTh = rawTh !== undefined ? Math.max(0, Math.round(Number(rawTh))) : m.warningThreshold;
      const numExp = rawExp !== undefined ? Math.max(1, Math.round(Number(rawExp))) : (m.expiryWarningDays ?? 90);
      const numStop = rawStop !== undefined ? Math.max(0, Math.round(Number(rawStop))) : (m.stopSaleThresholdDays ?? 30);
      return (
        numTh !== m.warningThreshold ||
        numExp !== (m.expiryWarningDays ?? 90) ||
        numStop !== (m.stopSaleThresholdDays ?? 30)
      );
    });

    if (changedMeds.length === 0) {
      setShowThresholdModal(false);
      return;
    }

    setSavingBulk(true);
    try {
      for (const m of changedMeds) {
        const nextVal = Math.max(0, Math.round(Number(draftThresholds[m.id] ?? m.warningThreshold)));
        const nextExp = Math.max(1, Math.round(Number(draftExpiryDays[m.id] ?? m.expiryWarningDays ?? 90)));
        const nextStop = Math.max(0, Math.round(Number(draftStopSaleDays[m.id] ?? m.stopSaleThresholdDays ?? 30)));
        await updateMedicineApi(m.id, {
          warningThreshold: nextVal,
          expiryWarningDays: nextExp,
          stopSaleThresholdDays: nextStop,
        });
      }
      setShowThresholdModal(false);
      await loadAlerts(expiryHorizonDays);
      showNotice(
        "success",
        `Đã lưu định mức tồn kho & mốc hạn báo cho ${changedMeds.length} loại thuốc.`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof Error
          ? err.message
          : "Có lỗi khi lưu thiết lập cảnh báo."
      );
    } finally {
      setSavingBulk(false);
    }
  };

  const availableCategories = useMemo(() => {
    if (!alerts) return [];
    const set = new Set<string>();
    for (const m of alerts.lowStockMedicines) {
      if (m.dosageForm) set.add(m.dosageForm);
    }
    for (const b of alerts.nearExpiryBatches) {
      if (b.dosageForm) set.add(b.dosageForm);
    }
    for (const b of alerts.expiredBatches) {
      if (b.dosageForm) set.add(b.dosageForm);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [alerts]);

  const filteredLowStock = useMemo(() => {
    if (!alerts) return [];
    const q = searchQuery.trim().toLowerCase();
    return [...alerts.lowStockMedicines]
      .filter((m) => {
        if (categoryFilter !== "ALL" && (m.dosageForm || "") !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        const code = `th${String(m.id).padStart(4, "0")}`;
        return (
          m.name.toLowerCase().includes(q) ||
          code.includes(q) ||
          (m.activeIngredient ?? "").toLowerCase().includes(q) ||
          (m.dosageForm ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortOrder === "NAME_ASC") return a.name.localeCompare(b.name, "vi");
        if (sortOrder === "CODE_ASC") return a.id - b.id;
        if (sortOrder === "STOCK_ASC")
          return a.sellableStock - b.sellableStock || a.id - b.id;
        if (a.sellableStock === 0 && b.sellableStock > 0) return -1;
        if (b.sellableStock === 0 && a.sellableStock > 0) return 1;
        const ratioA =
          a.warningThreshold > 0 ? a.sellableStock / a.warningThreshold : 1;
        const ratioB =
          b.warningThreshold > 0 ? b.sellableStock / b.warningThreshold : 1;
        if (ratioA !== ratioB) return ratioA - ratioB;
        return a.sellableStock - b.sellableStock || a.id - b.id;
      });
  }, [alerts, searchQuery, categoryFilter, sortOrder]);

  const filteredNearExpiry = useMemo(() => {
    if (!alerts) return [];
    const q = searchQuery.trim().toLowerCase();
    return [...alerts.nearExpiryBatches]
      .filter((b) => {
        if (b.daysUntilExpiry > expiryHorizonDays) return false;
        if (categoryFilter !== "ALL" && (b.dosageForm || "") !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        const code = `th${String(b.medicineId).padStart(4, "0")}`;
        return (
          b.medicineName.toLowerCase().includes(q) ||
          b.batchNumber.toLowerCase().includes(q) ||
          code.includes(q) ||
          (b.activeIngredient ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortOrder === "NAME_ASC")
          return a.medicineName.localeCompare(b.medicineName, "vi");
        if (sortOrder === "CODE_ASC")
          return a.medicineId - b.medicineId || a.daysUntilExpiry - b.daysUntilExpiry;
        if (sortOrder === "STOCK_ASC") return a.stockQuantity - b.stockQuantity;
        return a.daysUntilExpiry - b.daysUntilExpiry || a.id - b.id;
      });
  }, [alerts, expiryHorizonDays, searchQuery, categoryFilter, sortOrder]);

  const filteredExpired = useMemo(() => {
    if (!alerts) return [];
    const q = searchQuery.trim().toLowerCase();
    return [...alerts.expiredBatches]
      .filter((b) => {
        if (categoryFilter !== "ALL" && (b.dosageForm || "") !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        const code = `th${String(b.medicineId).padStart(4, "0")}`;
        return (
          b.medicineName.toLowerCase().includes(q) ||
          b.batchNumber.toLowerCase().includes(q) ||
          code.includes(q) ||
          (b.activeIngredient ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortOrder === "NAME_ASC")
          return a.medicineName.localeCompare(b.medicineName, "vi");
        if (sortOrder === "CODE_ASC") return a.medicineId - b.medicineId;
        if (sortOrder === "STOCK_ASC") return a.stockQuantity - b.stockQuantity;
        return a.daysUntilExpiry - b.daysUntilExpiry;
      });
  }, [alerts, searchQuery, categoryFilter, sortOrder]);

  const filteredModalMedicines = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return allMedicines.filter((m) => {
      const catName = (m.dosageForm || "Khác").trim();
      if (modalCategoryFilter !== "ALL" && catName !== modalCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.activeIngredient ?? "").toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q)
      );
    });
  }, [allMedicines, modalSearch, modalCategoryFilter]);

  const modalCategoryGroups = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    const map = new Map<
      string,
      { name: string; count: number; sampleNames: string[] }
    >();
    for (const m of allMedicines) {
      const catName = (m.dosageForm || "Khác").trim();
      const existing = map.get(catName) ?? {
        name: catName,
        count: 0,
        sampleNames: [],
      };
      existing.count += 1;
      if (existing.sampleNames.length < 3) {
        existing.sampleNames.push(m.name);
      }
      map.set(catName, existing);
    }
    return Array.from(map.values())
      .filter(
        (g) =>
          !q ||
          g.name.toLowerCase().includes(q) ||
          g.sampleNames.some((n) => n.toLowerCase().includes(q))
      )
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [allMedicines, modalSearch]);

  return (
    <div className="kv-page">
      {toast && (
        <div
          className={`mb-3 px-4 py-2.5 rounded-lg border text-[13px] font-medium flex items-center justify-between ${
            toast.type === "success"
              ? "bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]"
              : "bg-[#fef2f2] border-[#fecaca] text-[#991b1b]"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[12px] underline ml-4 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* TOP HEADER BAR */}
      <div className="kv-header-actions mb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {showThresholdModal ? (
            <div>
              <h1 className="kv-heading-page">
                Thiết lập Định mức tồn &amp; Thời hạn cảnh báo hạn dùng
              </h1>
              <p className="text-[12.5px] text-[#64748b] mt-0.5">
                Cấu hình đồng loạt theo Loại danh mục thuốc (Nhóm / Dạng bào chế) hoặc tùy chỉnh chi tiết cho từng thuốc riêng lẻ
              </p>
            </div>
          ) : (
            <h1 className="kv-heading-page">
              Cảnh báo Tồn kho &amp; Hạn sử dụng
            </h1>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showThresholdModal ? (
            <>
              <button
                type="button"
                onClick={() => setShowThresholdModal(false)}
                className="kv-btn kv-btn-outline cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">
                  arrow_back
                </span>
                <span>Quay lại danh sách cảnh báo</span>
              </button>
              <button
                type="button"
                disabled={savingBulk}
                onClick={handleSaveAllModalThresholds}
                className="kv-btn kv-btn-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">
                  save
                </span>
                <span>{savingBulk ? "Đang lưu..." : "Lưu áp dụng thiết lập"}</span>
              </button>
            </>
          ) : (
            <>
              {canConfigureAlerts && (
                <button
                  type="button"
                  onClick={openAllMedicinesThresholdModal}
                  className="kv-btn kv-btn-outline-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    tune
                  </span>
                  <span>Thiết lập Tồn &amp; Hạn báo từng thuốc</span>
                </button>
              )}

              <Link href="/inventory" className="kv-btn kv-btn-outline">
                <span className="material-symbols-outlined text-[17px]">
                  inventory_2
                </span>
                <span>Sổ tồn kho</span>
              </Link>

              {canManageWarehouse && (
                <Link
                  href="/goods-receipts?action=create"
                  className="kv-btn kv-btn-primary"
                >
                  <span className="material-symbols-outlined text-[17px]">add</span>
                  <span>Nhập kho bổ sung</span>
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      {/* SINGLE CARD WORKSPACE WITH TOP MENU TABS (HIDDEN WHEN FULL-PAGE SETTINGS SCREEN IS ACTIVE) */}
      {!showThresholdModal && (
      <div className="kv-table-wrap">
        {/* MENU CHỌN XEM + BỘ LỌC GỌN TRONG 1 THANH */}
        <div className="px-4 py-3 bg-[#f8fafc] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3">
          {/* 3 Menu Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-[#e2e8f0]/75 p-1 rounded-xl border border-[#cbd5e1]">
            <button
              type="button"
              onClick={() => setActiveTab("LOW_STOCK")}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
                activeTab === "LOW_STOCK"
                  ? "bg-white text-[#b45309] shadow-xs"
                  : "text-[#475569] hover:text-[#0f172a]"
              }`}
            >
              <span className="material-symbols-outlined text-[18px] text-[#d97706]">
                inventory
              </span>
              <span>Thuốc sắp hết hàng</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11.5px] font-extrabold tabular-nums ${
                  activeTab === "LOW_STOCK"
                    ? "bg-[#fef3c7] text-[#b45309]"
                    : "bg-[#cbd5e1]/70 text-[#334155]"
                }`}
              >
                {filteredLowStock.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("NEAR_EXPIRY")}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
                activeTab === "NEAR_EXPIRY"
                  ? "bg-white text-[#0369a1] shadow-xs"
                  : "text-[#475569] hover:text-[#0f172a]"
              }`}
            >
              <span className="material-symbols-outlined text-[18px] text-[#0284c7]">
                event_upcoming
              </span>
              <span>Lô sắp hết hạn</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11.5px] font-extrabold tabular-nums ${
                  activeTab === "NEAR_EXPIRY"
                    ? "bg-[#e0f2fe] text-[#0369a1]"
                    : "bg-[#cbd5e1]/70 text-[#334155]"
                }`}
              >
                {filteredNearExpiry.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("EXPIRED")}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
                activeTab === "EXPIRED"
                  ? "bg-white text-[#dc2626] shadow-xs"
                  : "text-[#475569] hover:text-[#0f172a]"
              }`}
            >
              <span className="material-symbols-outlined text-[18px] text-[#dc2626]">
                dangerous
              </span>
              <span>Lô đã hết hạn</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11.5px] font-extrabold tabular-nums ${
                  activeTab === "EXPIRED"
                    ? "bg-[#fee2e2] text-[#dc2626]"
                    : "bg-[#cbd5e1]/70 text-[#334155]"
                }`}
              >
                {filteredExpired.length}
              </span>
            </button>
          </div>

          {/* Compact Filter & Sort Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[#677484] text-[17px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên thuốc, mã, số lô..."
                className="input-standard pl-8 pr-3 w-full h-[34px] text-[12.5px] bg-white"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="input-standard h-[34px] px-2.5 text-[12.5px] font-medium bg-white"
              title="Lọc theo nhóm / loại thuốc"
            >
              <option value="ALL">Loại thuốc: Tất cả</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as AlertSortOrder)}
              className="input-standard h-[34px] px-2.5 text-[12.5px] font-medium bg-white"
              title="Thứ tự sắp xếp"
            >
              <option value="URGENCY">Sắp xếp: Khẩn cấp nhất</option>
              <option value="STOCK_ASC">Sắp xếp: Tồn thấp → cao</option>
              <option value="NAME_ASC">Sắp xếp: Tên thuốc A → Z</option>
              <option value="CODE_ASC">Sắp xếp: Mã thuốc</option>
            </select>

            <select
              value={expiryHorizonDays}
              onChange={(e) => {
                setActiveTab("NEAR_EXPIRY");
                void handleApplyNearExpiryDays(Number(e.target.value));
              }}
              className="input-standard h-[34px] px-2.5 text-[12.5px] font-semibold text-[#0369a1] bg-white"
              title="Thiết lập mốc cảnh báo hạn dùng"
            >
              <option value={30}>Hạn dùng: ≤ 30 ngày</option>
              <option value={60}>Hạn dùng: ≤ 60 ngày</option>
              <option value={90}>Hạn dùng: ≤ 90 ngày</option>
              <option value={180}>Hạn dùng: ≤ 180 ngày</option>
            </select>
          </div>
        </div>

        {/* BODY: ONLY RENDER THE ACTIVE TAB'S TABLE */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-[#677484]">
              Đang tải dữ liệu cảnh báo...
            </div>
          ) : activeTab === "LOW_STOCK" ? (
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-12 text-center">STT</th>
                  <th>Mã &amp; Tên thuốc</th>
                  <th>Loại thuốc</th>
                  <th>Tình trạng</th>
                  <th className="text-right">Tồn khả dụng / Định mức</th>
                  <th className="text-right">Cần nhập bù</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredLowStock.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-[#677484]"
                    >
                      Tất cả các loại thuốc đều còn đủ số lượng trên định mức tối thiểu.
                    </td>
                  </tr>
                ) : (
                  filteredLowStock.map((med, idx) => {
                    const deficit = Math.max(
                      0,
                      med.warningThreshold - med.sellableStock
                    );
                    const isEditing = editingMedId === med.id;
                    const imgSrc = getFallbackMedicineSvg({
                      id: med.id,
                      name: med.name,
                      dosage: med.dosage,
                      dosageForm: med.dosageForm,
                      unit: med.unit,
                      requiresPrescription: med.requiresPrescription,
                    });
                    return (
                      <tr key={med.id} className="kv-data-row">
                        <td className="text-center text-[#64748b] tabular-nums">
                          {idx + 1}
                        </td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <img
                              src={imgSrc}
                              alt={med.name}
                              className="w-9 h-9 rounded-lg border border-[#e2e8f0] object-cover shrink-0 bg-white"
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[#086880] bg-[#e8f6f8] px-1.5 py-0.5 rounded tabular-nums">
                                  TH{String(med.id).padStart(4, "0")}
                                </span>
                                <Link
                                  href={`/medicines?search=${encodeURIComponent(med.name)}`}
                                  className="font-bold text-[#0f172a] hover:text-[#086880]"
                                >
                                  {med.name}
                                </Link>
                              </div>
                              <div className="text-[11.5px] text-[#64748b]">
                                {med.activeIngredient || "—"}
                                {med.dosage ? ` • ${med.dosage}` : ""}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="px-2 py-0.5 rounded-md bg-[#f1f5f9] text-[#334155] font-semibold text-[11.5px]">
                            {med.dosageForm || "Thuốc thành phẩm"}
                          </span>
                        </td>
                        <td>
                          {med.sellableStock === 0 ? (
                            <span className="kv-badge kv-badge-danger">
                              Hết hàng (0 {med.unit})
                            </span>
                          ) : (
                            <span className="kv-badge kv-badge-warning">
                              Sắp hết hàng
                            </span>
                          )}
                        </td>
                        <td className="text-right tabular-nums">
                          {isEditing ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <input
                                type="number"
                                min={0}
                                value={editingThresholdVal}
                                onChange={(e) =>
                                  setEditingThresholdVal(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    handleSaveInlineThreshold(med.id, med.name);
                                  } else if (e.key === "Escape") {
                                    setEditingMedId(null);
                                  }
                                }}
                                className="input-standard h-7 w-20 px-2 text-right tabular-nums text-[12.5px]"
                                autoFocus
                              />
                              <button
                                type="button"
                                disabled={savingMedId === med.id}
                                onClick={() =>
                                  handleSaveInlineThreshold(med.id, med.name)
                                }
                                className="kv-btn kv-btn-primary h-7 px-2 text-[11.5px] cursor-pointer"
                              >
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMedId(null)}
                                className="kv-btn kv-btn-outline h-7 px-2 text-[11.5px] cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5 text-[13px]">
                              <strong
                                className={
                                  med.sellableStock === 0
                                    ? "text-[#dc2626]"
                                    : "text-[#b45309]"
                                }
                              >
                                {med.sellableStock}
                              </strong>
                              <span className="text-[#94a3b8]">/</span>
                              <span className="font-semibold text-[#334155]">
                                {med.warningThreshold} {med.unit}
                              </span>
                              {canConfigureAlerts && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMedId(med.id);
                                    setEditingThresholdVal(
                                      String(med.warningThreshold)
                                    );
                                  }}
                                  className="text-[#086880] hover:underline text-[11.5px] font-medium ml-1 cursor-pointer"
                                >
                                  Sửa
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="text-right tabular-nums font-bold text-[#dc2626]">
                          {deficit > 0
                            ? `Thiếu ${deficit} ${med.unit}`
                            : "Chạm định mức"}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/inventory?search=${encodeURIComponent(med.name)}`}
                              className="kv-btn kv-btn-outline h-7 px-2.5 text-[12px]"
                            >
                              Xem lô
                            </Link>
                            {canManageWarehouse && (
                              <Link
                                href={`/goods-receipts?action=create&medicineId=${med.id}`}
                                className="kv-btn kv-btn-primary h-7 px-2.5 text-[12px]"
                              >
                                + Nhập thêm
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : activeTab === "NEAR_EXPIRY" ? (
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-12 text-center">STT</th>
                  <th>Mã &amp; Tên thuốc</th>
                  <th>Loại thuốc</th>
                  <th>Số lô</th>
                  <th>Hạn sử dụng</th>
                  <th className="text-right">Thời gian còn</th>
                  <th className="text-right">Tồn theo lô</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredNearExpiry.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-[#677484]"
                    >
                      Không có lô thuốc nào sắp hết hạn trong vòng{" "}
                      {expiryHorizonDays} ngày.
                    </td>
                  </tr>
                ) : (
                  filteredNearExpiry.map((batch, idx) => {
                    const imgSrc = getFallbackMedicineSvg({
                      id: batch.medicineId,
                      name: batch.medicineName,
                      dosage: batch.dosage,
                      dosageForm: batch.dosageForm,
                      unit: batch.unit,
                      requiresPrescription: batch.requiresPrescription,
                    });
                    return (
                      <tr key={batch.id} className="kv-data-row">
                        <td className="text-center text-[#64748b] tabular-nums">
                          {idx + 1}
                        </td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <img
                              src={imgSrc}
                              alt={batch.medicineName}
                              className="w-9 h-9 rounded-lg border border-[#e2e8f0] object-cover shrink-0 bg-white"
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[#086880] bg-[#e8f6f8] px-1.5 py-0.5 rounded tabular-nums">
                                  TH{String(batch.medicineId).padStart(4, "0")}
                                </span>
                                <Link
                                  href={`/inventory?search=${encodeURIComponent(batch.medicineName)}`}
                                  className="font-bold text-[#0f172a] hover:text-[#086880]"
                                >
                                  {batch.medicineName}
                                </Link>
                              </div>
                              <div className="text-[11.5px] text-[#64748b]">
                                {batch.activeIngredient || "—"}
                                {batch.dosage ? ` • ${batch.dosage}` : ""}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="px-2 py-0.5 rounded-md bg-[#f1f5f9] text-[#334155] font-semibold text-[11.5px]">
                            {batch.dosageForm || "Thuốc thành phẩm"}
                          </span>
                        </td>
                        <td>
                          <span className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#cbd5e1] font-mono font-bold text-[#0f172a] text-[12.5px] tabular-nums">
                            {batch.batchNumber}
                          </span>
                        </td>
                        <td className="font-semibold text-[#1e293b] tabular-nums">
                          {formatDateVn(batch.expiryDate)}
                        </td>
                        <td className="text-right">
                          <div className="flex flex-col items-end gap-1">
                            <span
                              className={`kv-badge tabular-nums ${
                                batch.daysUntilExpiry <= (batch.stopSaleThresholdDays ?? 30)
                                  ? "kv-badge-danger"
                                  : "kv-badge-warning"
                              }`}
                            >
                              Còn {batch.daysUntilExpiry} ngày
                            </span>
                            {editingExpiryMedId === batch.medicineId ? (
                              <div className="inline-flex items-center gap-1 mt-0.5">
                                <input
                                  type="number"
                                  min={1}
                                  max={3650}
                                  value={editingExpiryVal}
                                  onChange={(e) => setEditingExpiryVal(e.target.value)}
                                  className="input-standard h-6 w-16 px-1.5 text-right text-[11.5px] tabular-nums"
                                />
                                <button
                                  type="button"
                                  disabled={savingMedId === batch.medicineId}
                                  onClick={() =>
                                    void handleSaveInlineExpiryDays(
                                      batch.medicineId,
                                      batch.medicineName
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-[#086880] text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingExpiryMedId(null)}
                                  className="px-1 py-0.5 text-[11px] text-[#64748b] cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1 text-[11px] text-[#64748b]">
                                <span>
                                  Báo trước: {batch.expiryWarningDays ?? 90} ngày
                                </span>
                                {canConfigureAlerts && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingExpiryMedId(batch.medicineId);
                                      setEditingExpiryVal(
                                        String(batch.expiryWarningDays ?? 90)
                                      );
                                    }}
                                    className="text-[#086880] hover:underline font-semibold cursor-pointer"
                                    title="Chỉnh số ngày báo trước hạn dùng cho riêng loại thuốc này"
                                  >
                                    ✎
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="text-right font-bold text-[#0f172a] tabular-nums">
                          {batch.stockQuantity.toLocaleString("vi-VN")}{" "}
                          {batch.unit}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/inventory?search=${encodeURIComponent(batch.batchNumber)}`}
                              className="kv-btn kv-btn-outline h-7 px-2.5 text-[12px]"
                            >
                              Xem lô trong kho
                            </Link>
                            {canManageWarehouse && (
                              <Link
                                href={`/stocktakes?action=create&batchId=${batch.id}`}
                                className="kv-btn kv-btn-outline-primary h-7 px-2.5 text-[12px]"
                              >
                                Kiểm kê lô
                              </Link>
                            )}
                            {canSell && (
                              <Link
                                href={`/sales?medicineId=${batch.medicineId}`}
                                className="kv-btn kv-btn-primary h-7 px-2.5 text-[12px]"
                              >
                                Mở quầy bán
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-12 text-center">STT</th>
                  <th>Mã &amp; Tên thuốc</th>
                  <th>Loại thuốc</th>
                  <th>Số lô</th>
                  <th>Hạn sử dụng</th>
                  <th className="text-right">Tình trạng quá hạn</th>
                  <th className="text-right">Số lượng bị khóa</th>
                  <th className="text-right">Thao tác xử lý</th>
                </tr>
              </thead>
              <tbody>
                {filteredExpired.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-[#677484]"
                    >
                      Không có lô thuốc nào quá hạn tồn đọng trong kho.
                    </td>
                  </tr>
                ) : (
                  filteredExpired.map((batch, idx) => {
                    const imgSrc = getFallbackMedicineSvg({
                      id: batch.medicineId,
                      name: batch.medicineName,
                      dosage: batch.dosage,
                      dosageForm: batch.dosageForm,
                      unit: batch.unit,
                      requiresPrescription: batch.requiresPrescription,
                    });
                    return (
                      <tr key={batch.id} className="kv-data-row">
                        <td className="text-center text-[#64748b] tabular-nums">
                          {idx + 1}
                        </td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <img
                              src={imgSrc}
                              alt={batch.medicineName}
                              className="w-9 h-9 rounded-lg border border-[#e2e8f0] object-cover shrink-0 bg-white"
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[#991b1b] bg-[#fef2f2] px-1.5 py-0.5 rounded tabular-nums">
                                  TH{String(batch.medicineId).padStart(4, "0")}
                                </span>
                                <Link
                                  href={`/inventory?search=${encodeURIComponent(batch.medicineName)}`}
                                  className="font-bold text-[#0f172a] hover:text-[#086880]"
                                >
                                  {batch.medicineName}
                                </Link>
                              </div>
                              <div className="text-[11.5px] text-[#64748b]">
                                {batch.activeIngredient || "—"}
                                {batch.dosage ? ` • ${batch.dosage}` : ""}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="px-2 py-0.5 rounded-md bg-[#f1f5f9] text-[#334155] font-semibold text-[11.5px]">
                            {batch.dosageForm || "Thuốc thành phẩm"}
                          </span>
                        </td>
                        <td>
                          <span className="px-2 py-0.5 rounded bg-[#fef2f2] border border-[#fecaca] font-mono font-bold text-[#991b1b] text-[12.5px] tabular-nums">
                            {batch.batchNumber}
                          </span>
                        </td>
                        <td className="font-semibold text-[#dc2626] tabular-nums">
                          {formatDateVn(batch.expiryDate)}
                        </td>
                        <td className="text-right">
                          <span className="kv-badge kv-badge-danger tabular-nums">
                            Quá hạn {Math.abs(batch.daysUntilExpiry)} ngày
                          </span>
                        </td>
                        <td className="text-right font-bold text-[#dc2626] tabular-nums">
                          {batch.stockQuantity.toLocaleString("vi-VN")}{" "}
                          {batch.unit}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canManageWarehouse && (
                              <Link
                                href={`/stocktakes?action=create&medicineId=${batch.medicineId}&disposeBatchId=${batch.id}`}
                                className="kv-btn kv-btn-danger h-7 px-2.5 text-[12px]"
                              >
                                Kiểm kê loại bỏ lô hết hạn
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
      )}

      {/* Màn hình toàn trang: Thiết lập định mức tồn kho & mốc hạn báo theo loại danh mục thuốc hoặc từng thuốc */}
      {showThresholdModal && (
        <div className="kv-table-wrap">
          <div className="px-4 py-3 border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3 bg-[#f8fafc]">
            <div className="inline-flex flex-wrap items-center gap-1.5 bg-[#e2e8f0]/75 p-1 rounded-xl border border-[#cbd5e1]">
              <button
                type="button"
                onClick={() => setModalMode("BY_CATEGORY")}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
                  modalMode === "BY_CATEGORY"
                    ? "bg-white text-[#086880] shadow-xs"
                    : "text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                <span className="material-symbols-outlined text-[18px] text-[#086880]">
                  category
                </span>
                <span>Theo loại danh mục thuốc</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11.5px] font-extrabold tabular-nums ${
                    modalMode === "BY_CATEGORY"
                      ? "bg-[#e0f2fe] text-[#0369a1]"
                      : "bg-[#cbd5e1]/70 text-[#334155]"
                  }`}
                >
                  {modalCategoryGroups.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setModalMode("BY_MEDICINE")}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
                  modalMode === "BY_MEDICINE"
                    ? "bg-white text-[#086880] shadow-xs"
                    : "text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                <span className="material-symbols-outlined text-[18px] text-[#086880]">
                  medication
                </span>
                <span>Theo từng thuốc riêng lẻ</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11.5px] font-extrabold tabular-nums ${
                    modalMode === "BY_MEDICINE"
                      ? "bg-[#e0f2fe] text-[#0369a1]"
                      : "bg-[#cbd5e1]/70 text-[#334155]"
                  }`}
                >
                  {allMedicines.length}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-80 max-w-full">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[#677484] text-[17px]">
                  search
                </span>
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder={
                    modalMode === "BY_CATEGORY"
                      ? "Tìm loại danh mục thuốc (VD: Viên nén, Siro...)"
                      : "Tìm tên thuốc, nhóm thuốc hoặc hoạt chất..."
                  }
                  className="input-standard h-9 pl-8 pr-3 w-full text-[12.5px] bg-white"
                />
              </div>
              {modalMode === "BY_MEDICINE" && (
                <select
                  value={modalCategoryFilter}
                  onChange={(e) => setModalCategoryFilter(e.target.value)}
                  className="input-standard h-9 px-2.5 text-[12.5px] font-medium bg-white"
                >
                  <option value="ALL">Tất cả loại danh mục thuốc</option>
                  {modalCategoryGroups.map((g) => (
                    <option key={g.name} value={g.name}>
                      {g.name} ({g.count} thuốc)
                    </option>
                  ))}
                </select>
              )}
              <span className="px-2.5 py-1 rounded-md bg-white border border-[#e2e8f0] text-[12px] font-semibold text-[#475569] tabular-nums shrink-0">
                {modalMode === "BY_CATEGORY"
                  ? `Hiển thị ${modalCategoryGroups.length} loại danh mục`
                  : `Hiển thị ${filteredModalMedicines.length} thuốc`}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
              {loadingMedicines ? (
                <div className="p-10 text-center text-[#64748b] text-[13px]">
                  Đang tải danh sách...
                </div>
              ) : modalMode === "BY_CATEGORY" ? (
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th className="w-10 text-center">STT</th>
                      <th>Loại danh mục thuốc (Nhóm / Dạng bào chế)</th>
                      <th className="text-center w-28">Số lượng thuốc</th>
                      <th className="text-right w-40">
                        Định mức tồn chung
                      </th>
                      <th className="text-right w-44">
                        Báo sắp hết hạn trước
                      </th>
                      <th className="text-right w-44">
                        Khóa bán trước hạn
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalCategoryGroups.map((grp, i) => {
                      const thVal = catDraftThresholds[grp.name] ?? "20";
                      const expVal = catDraftExpiryDays[grp.name] ?? "90";
                      const stopVal = catDraftStopSaleDays[grp.name] ?? "30";
                      return (
                        <tr key={grp.name} className="kv-data-row">
                          <td className="text-center text-[#64748b] tabular-nums">
                            {i + 1}
                          </td>
                          <td>
                            <div className="font-bold text-[#0f172a] text-[13.5px]">
                              {grp.name}
                            </div>
                            <div className="text-[11.5px] text-[#64748b]">
                              Gồm: {grp.sampleNames.join(", ")}
                              {grp.count > grp.sampleNames.length ? "..." : ""}
                            </div>
                          </td>
                          <td className="text-center tabular-nums">
                            <button
                              type="button"
                              onClick={() => {
                                setModalCategoryFilter(grp.name);
                                setModalMode("BY_MEDICINE");
                              }}
                              className="px-2.5 py-1 rounded-full bg-[#e8f6f8] text-[#086880] font-bold text-[12px] hover:underline cursor-pointer"
                              title="Bấm để xem các thuốc thuộc loại danh mục này"
                            >
                              {grp.count} thuốc
                            </button>
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={0}
                                value={thVal}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCatDraftThresholds((prev) => ({
                                    ...prev,
                                    [grp.name]: val,
                                  }));
                                  applyCategoryDraftToMedicines(
                                    grp.name,
                                    val,
                                    undefined,
                                    undefined
                                  );
                                }}
                                className="input-standard h-8 w-20 px-2 text-right tabular-nums font-semibold"
                              />
                              <span className="text-[12px] text-[#64748b]">
                                ĐVT
                              </span>
                            </div>
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={1}
                                max={3650}
                                value={expVal}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCatDraftExpiryDays((prev) => ({
                                    ...prev,
                                    [grp.name]: val,
                                  }));
                                  applyCategoryDraftToMedicines(
                                    grp.name,
                                    undefined,
                                    val,
                                    undefined
                                  );
                                }}
                                className="input-standard h-8 w-20 px-2 text-right tabular-nums font-semibold text-[#0369a1]"
                              />
                              <span className="text-[12px] text-[#64748b]">
                                ngày
                              </span>
                            </div>
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={3650}
                                value={stopVal}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCatDraftStopSaleDays((prev) => ({
                                    ...prev,
                                    [grp.name]: val,
                                  }));
                                  applyCategoryDraftToMedicines(
                                    grp.name,
                                    undefined,
                                    undefined,
                                    val
                                  );
                                }}
                                className="input-standard h-8 w-20 px-2 text-right tabular-nums font-semibold text-[#dc2626]"
                              />
                              <span className="text-[12px] text-[#64748b]">
                                ngày
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th className="w-10 text-center">STT</th>
                      <th>Tên thuốc &amp; Phân loại</th>
                      <th className="text-right">Tồn khả dụng</th>
                      <th className="text-right w-40">
                        Định mức tồn ít nhất
                      </th>
                      <th className="text-right w-44">
                        Báo sắp hết hạn trước
                      </th>
                      <th className="text-right w-44">
                        Khóa bán trước hạn
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredModalMedicines.map((m, i) => {
                      const draftVal =
                        draftThresholds[m.id] ?? String(m.warningThreshold);
                      const draftExpVal =
                        draftExpiryDays[m.id] ?? String(m.expiryWarningDays ?? 90);
                      const draftStopVal =
                        draftStopSaleDays[m.id] ?? String(m.stopSaleThresholdDays ?? 30);
                      const isLow = m.sellableStock <= Number(draftVal || 0);
                      return (
                        <tr key={m.id} className="kv-data-row">
                          <td className="text-center text-[#64748b] tabular-nums">
                            {i + 1}
                          </td>
                          <td>
                            <div className="font-semibold text-[#0f172a]">
                              {m.name}
                            </div>
                            <div className="text-[11.5px] text-[#64748b]">
                              {m.dosageForm ? `${m.dosageForm} • ` : ""}
                              {m.activeIngredient || ""}
                              {m.dosage ? ` (${m.dosage})` : ""}
                            </div>
                          </td>
                          <td className="text-right tabular-nums">
                            <span
                              className={`kv-badge ${
                                isLow ? "kv-badge-warning" : "kv-badge-success"
                              }`}
                            >
                              {m.sellableStock} {m.unit}
                            </span>
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={0}
                                value={draftVal}
                                onChange={(e) =>
                                  setDraftThresholds((prev) => ({
                                    ...prev,
                                    [m.id]: e.target.value,
                                  }))
                                }
                                className="input-standard h-8 w-20 px-2 text-right tabular-nums font-semibold"
                              />
                              <span className="text-[12px] text-[#64748b] w-9 text-left">
                                {m.unit}
                              </span>
                            </div>
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={1}
                                max={3650}
                                value={draftExpVal}
                                onChange={(e) =>
                                  setDraftExpiryDays((prev) => ({
                                    ...prev,
                                    [m.id]: e.target.value,
                                  }))
                                }
                                className="input-standard h-8 w-20 px-2 text-right tabular-nums font-semibold text-[#0369a1]"
                              />
                              <span className="text-[12px] text-[#64748b]">
                                ngày
                              </span>
                            </div>
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={3650}
                                value={draftStopVal}
                                onChange={(e) =>
                                  setDraftStopSaleDays((prev) => ({
                                    ...prev,
                                    [m.id]: e.target.value,
                                  }))
                                }
                                className="input-standard h-8 w-20 px-2 text-right tabular-nums font-semibold text-[#dc2626]"
                              />
                              <span className="text-[12px] text-[#64748b]">
                                ngày
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-end gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowThresholdModal(false)}
                  className="kv-btn kv-btn-outline cursor-pointer"
                >
                  Quay lại danh sách cảnh báo
                </button>
                <button
                  type="button"
                  disabled={savingBulk}
                  onClick={handleSaveAllModalThresholds}
                  className="kv-btn kv-btn-primary cursor-pointer"
                >
                  {savingBulk ? "Đang lưu..." : "Lưu áp dụng thiết lập"}
                </button>
              </div>
            </div>
        </div>
      )}
    </div>
  );
}
