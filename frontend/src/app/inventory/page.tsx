"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getInventoryLotsApi,
  getInventoryAlertsApi,
  zeroOutInventoryLotApi,
  deleteInventoryLotApi,
  getConfiguredNearExpiryDays,
  setConfiguredNearExpiryDays,
  getStoredAuthUser,
  type InventoryLotRecord,
  type InventoryAlertsData,
} from "@/lib/api-client";
import { getFallbackMedicineSvg } from "@/lib/medicine-visuals";
import { notify } from "@/lib/notify";

function formatDateVn(dateStr: string): string {
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

type InventorySortMode =
  | "PRIORITY"
  | "CODE_ASC"
  | "NAME_ASC"
  | "FEFO_ASC"
  | "STOCK_ASC";

type HealthFilterMode =
  | "ALL"
  | "HEALTHY"
  | "LOW_STOCK"
  | "NEAR_EXPIRY"
  | "EXPIRED";

interface MedicineLotGroup {
  medicineId: number;
  medicine: InventoryLotRecord["medicine"];
  lots: InventoryLotRecord[];
  totalStock: number;
  sellableStock: number;
  expiredStock: number;
  isLowStock: boolean;
  fefoLot: InventoryLotRecord;
  worstStatus: "HET_HAN" | "SAP_HET_HAN" | "CON_HAN";
  urgencyRank: number;
}

export default function InventoryPage() {
  const [lots, setLots] = useState<InventoryLotRecord[]>([]);
  const [alerts, setAlerts] = useState<InventoryAlertsData | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [healthFilter, setHealthFilter] = useState<HealthFilterMode>("ALL");
  const [rxFilter, setRxFilter] = useState<"ALL" | "RX" | "OTC">("ALL");
  const [sortMode, setSortMode] = useState<InventorySortMode>("CODE_ASC");
  const [nearExpiryDays, setNearExpiryDays] = useState<number>(180);
  const [viewMode, setViewMode] = useState<"GROUPED" | "FLAT">("GROUPED");
  const [expandedMedicineId, setExpandedMedicineId] = useState<number | null>(
    null
  );
  const [expandedLotId, setExpandedLotId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const hasLoadedOnceRef = React.useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("search");
      if (q) setSearch(q);
    }
  }, []);

  const loadData = useCallback(async (silent = false, overrideDays?: number) => {
    if (!silent && !hasLoadedOnceRef.current) {
      setLoading(true);
    }
    try {
      const days = overrideDays ?? getConfiguredNearExpiryDays();
      setNearExpiryDays(days);
      const [lotsRes, alertsRes] = await Promise.all([
        getInventoryLotsApi(undefined, undefined, days),
        getInventoryAlertsApi(days),
      ]);
      setLots(lotsRes.data);
      setAlerts(alertsRes.data);
      hasLoadedOnceRef.current = true;
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleNearExpiryDaysChange(nextDays: number) {
    setNearExpiryDays(nextDays);
    try {
      setConfiguredNearExpiryDays(nextDays);
      notify.success(`Đã áp dụng mốc cảnh báo hạn dùng: ≤ ${nextDays} ngày.`);
    } catch {
      // Nếu là nhân viên bán thuốc chỉ xem tạm thời trên phiên
    }
    setHealthFilter("NEAR_EXPIRY");
    await loadData(true, nextDays);
  }

  useEffect(() => {
    void loadData(false);
    const onSync = () => void loadData(true);
    window.addEventListener("pharmacy-db-updated", onSync);
    return () => window.removeEventListener("pharmacy-db-updated", onSync);
  }, [loadData]);

  async function handleZeroOutLot(lot: InventoryLotRecord) {
    const user = getStoredAuthUser();
    const isManager = user.roles.includes("QUAN_LY");
    const ok = await notify.confirm({
      title: `Đưa tồn lô ${lot.batchNumber} về 0`,
      message: isManager
        ? `Xác nhận đưa tồn lô ${lot.batchNumber} (${lot.medicine.name}, hiện tồn ${lot.stockQuantity} ${lot.medicine.unit}) về 0 qua biên bản kiểm kê?`
        : `Tạo phiếu kiểm kê đưa lô ${lot.batchNumber} (${lot.medicine.name}, hiện tồn ${lot.stockQuantity} ${lot.medicine.unit}) về 0 và gửi Quản lý phê duyệt?`,
      confirmText: isManager ? "Đưa về 0 ngay" : "Tạo phiếu đưa về 0",
      variant: "warning",
    });
    if (!ok) return;

    try {
      const res = await zeroOutInventoryLotApi(
        lot.id,
        lot.lotStatus === "HET_HAN"
          ? "Xuất hủy lô hết hạn — đưa tồn về 0"
          : "Cân bằng kiểm kê đưa tồn lô về 0"
      );
      await loadData(true);
      notify.success(res.data.message);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Không thể đưa tồn lô về 0."
      );
    }
  }

  async function handleDeleteLot(lot: InventoryLotRecord) {
    const ok = await notify.confirm({
      title: `Xóa lô ${lot.batchNumber} (${lot.medicine.name})`,
      message: `Bạn có chắc chắn muốn xóa hoàn toàn lô "${lot.batchNumber}" (HSD: ${formatDateVn(lot.expiryDate)}, tồn: ${lot.stockQuantity} ${lot.medicine.unit}) khỏi kho?`,
      confirmText: "Xóa lô này",
      variant: "danger",
    });
    if (!ok) return;

    try {
      const res = await deleteInventoryLotApi(lot.id);
      await loadData(true);
      notify.success(res.data.message);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Không thể xóa lô thuốc."
      );
    }
  }

  // Danh sách loại thuốc có trong kho kèm số lượng thuốc
  const categoryStats = useMemo(() => {
    const medByCat = new Map<string, Set<number>>();
    for (const l of lots) {
      const cat = l.medicine.dosageForm || "Khác";
      if (!medByCat.has(cat)) medByCat.set(cat, new Set());
      medByCat.get(cat)!.add(l.medicineId);
    }
    return Array.from(medByCat.entries())
      .map(([name, set]) => ({ name, count: set.size }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [lots]);

  const baseFilteredLots = useMemo(() => {
    return lots.filter((l) => {
      if (
        categoryFilter !== "ALL" &&
        (l.medicine.dosageForm || "Khác") !== categoryFilter
      ) {
        return false;
      }
      if (rxFilter === "RX" && !l.medicine.requiresPrescription) return false;
      if (rxFilter === "OTC" && l.medicine.requiresPrescription) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const code = `th${String(l.medicineId).padStart(4, "0")}`;
        const matched =
          l.batchNumber.toLowerCase().includes(q) ||
          l.medicine.name.toLowerCase().includes(q) ||
          code.includes(q) ||
          (l.medicine.activeIngredient ?? "").toLowerCase().includes(q) ||
          (l.medicine.dosageForm ?? "").toLowerCase().includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [lots, categoryFilter, rxFilter, search]);

  const allGroupedMedicines = useMemo<MedicineLotGroup[]>(() => {
    const map = new Map<number, InventoryLotRecord[]>();
    for (const lot of baseFilteredLots) {
      const arr = map.get(lot.medicineId) ?? [];
      arr.push(lot);
      map.set(lot.medicineId, arr);
    }

    const groups: MedicineLotGroup[] = [];
    for (const [medicineId, medLots] of map.entries()) {
      const sortedLots = [...medLots].sort((a, b) =>
        a.expiryDate.localeCompare(b.expiryDate)
      );
      const totalStock = sortedLots.reduce((s, l) => s + l.stockQuantity, 0);
      const sellableStock = sortedLots
        .filter((l) => l.lotStatus !== "HET_HAN")
        .reduce((s, l) => s + l.stockQuantity, 0);
      const expiredStock = sortedLots
        .filter((l) => l.lotStatus === "HET_HAN")
        .reduce((s, l) => s + l.stockQuantity, 0);

      const fefoLot =
        sortedLots.find(
          (l) => l.stockQuantity > 0 && l.lotStatus !== "HET_HAN"
        ) ??
        sortedLots.find((l) => l.stockQuantity > 0) ??
        sortedLots[0];

      const hasExpired = sortedLots.some(
        (l) => l.lotStatus === "HET_HAN" && l.stockQuantity > 0
      );
      const hasNearExpiry = sortedLots.some(
        (l) => l.lotStatus === "SAP_HET_HAN" && l.stockQuantity > 0
      );
      const worstStatus: "HET_HAN" | "SAP_HET_HAN" | "CON_HAN" = hasExpired
        ? "HET_HAN"
        : hasNearExpiry
        ? "SAP_HET_HAN"
        : "CON_HAN";

      const med = sortedLots[0].medicine;
      const isLowStock = sellableStock <= med.warningThreshold;

      let urgencyRank = 4;
      if (sellableStock === 0 || hasExpired) urgencyRank = 1;
      else if (isLowStock) urgencyRank = 2;
      else if (hasNearExpiry) urgencyRank = 3;

      groups.push({
        medicineId,
        medicine: med,
        lots: sortedLots,
        totalStock,
        sellableStock,
        expiredStock,
        isLowStock,
        fefoLot,
        worstStatus,
        urgencyRank,
      });
    }

    return groups;
  }, [baseFilteredLots]);

  const groupedMedicines = useMemo<MedicineLotGroup[]>(() => {
    const filtered = allGroupedMedicines.filter((g) => {
      if (healthFilter === "LOW_STOCK") return g.isLowStock;
      if (healthFilter === "NEAR_EXPIRY")
        return g.lots.some(
          (l) => l.lotStatus === "SAP_HET_HAN" && l.stockQuantity > 0
        );
      if (healthFilter === "EXPIRED") return g.expiredStock > 0;
      if (healthFilter === "HEALTHY")
        return !g.isLowStock && g.worstStatus === "CON_HAN";
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === "CODE_ASC") return a.medicineId - b.medicineId;
      if (sortMode === "NAME_ASC")
        return a.medicine.name.localeCompare(b.medicine.name, "vi");
      if (sortMode === "FEFO_ASC") {
        return (
          a.fefoLot.expiryDate.localeCompare(b.fefoLot.expiryDate) ||
          a.medicineId - b.medicineId
        );
      }
      if (sortMode === "STOCK_ASC") {
        return a.sellableStock - b.sellableStock || a.medicineId - b.medicineId;
      }
      if (a.urgencyRank !== b.urgencyRank) return a.urgencyRank - b.urgencyRank;
      if (a.urgencyRank <= 2 && a.sellableStock !== b.sellableStock) {
        return a.sellableStock - b.sellableStock;
      }
      return a.medicineId - b.medicineId;
    });
  }, [allGroupedMedicines, healthFilter, sortMode]);

  const filteredLots = useMemo(() => {
    const allowedMedIds = new Set(groupedMedicines.map((g) => g.medicineId));
    const list = baseFilteredLots.filter((l) => {
      if (!allowedMedIds.has(l.medicineId)) return false;
      if (healthFilter === "NEAR_EXPIRY") return l.lotStatus === "SAP_HET_HAN";
      if (healthFilter === "EXPIRED") return l.lotStatus === "HET_HAN";
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortMode === "CODE_ASC") {
        return (
          a.medicineId - b.medicineId ||
          a.expiryDate.localeCompare(b.expiryDate)
        );
      }
      if (sortMode === "NAME_ASC")
        return a.medicine.name.localeCompare(b.medicine.name, "vi");
      if (sortMode === "STOCK_ASC") return a.stockQuantity - b.stockQuantity;
      return a.expiryDate.localeCompare(b.expiryDate) || a.id - b.id;
    });
  }, [baseFilteredLots, groupedMedicines, healthFilter, sortMode]);

  const summaryCounts = useMemo(() => {
    const lowStock = allGroupedMedicines.filter((g) => g.isLowStock).length;
    const nearExpiry = allGroupedMedicines.filter((g) =>
      g.lots.some((l) => l.lotStatus === "SAP_HET_HAN" && l.stockQuantity > 0)
    ).length;
    const expired = allGroupedMedicines.filter((g) => g.expiredStock > 0).length;
    const healthy = allGroupedMedicines.filter(
      (g) => !g.isLowStock && g.worstStatus === "CON_HAN"
    ).length;
    return { lowStock, nearExpiry, expired, healthy };
  }, [allGroupedMedicines]);

  const totalItems =
    viewMode === "GROUPED" ? groupedMedicines.length : filteredLots.length;
  const pagedGroupedMedicines = groupedMedicines;
  const pagedLots = filteredLots;

  return (
    <div className="kv-page">
      {/* HEADER ACTION BAR */}
      <div className="kv-header-actions mb-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="kv-heading-page">Sổ Tồn kho &amp; Lô Hạn sử dụng</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented View Toggle */}
          <div className="inline-flex items-center rounded-lg bg-[#e2e8f0]/70 p-0.5 border border-[#cbd5e1]">
            <button
              type="button"
              onClick={() => setViewMode("GROUPED")}
              className={`px-3 py-1 rounded-md text-[12px] font-semibold transition-all cursor-pointer ${
                viewMode === "GROUPED"
                  ? "bg-white text-[#086880] shadow-xs"
                  : "text-[#475569] hover:text-[#0f172a]"
              }`}
            >
              Gộp theo thuốc ({groupedMedicines.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("FLAT")}
              className={`px-3 py-1 rounded-md text-[12px] font-semibold transition-all cursor-pointer ${
                viewMode === "FLAT"
                  ? "bg-white text-[#086880] shadow-xs"
                  : "text-[#475569] hover:text-[#0f172a]"
              }`}
            >
              Tách từng lô ({filteredLots.length})
            </button>
          </div>

          <Link
            href="/goods-receipts?action=create"
            className="kv-btn kv-btn-success"
          >
            <span className="material-symbols-outlined text-[17px]">add</span>
            <span>Nhập lô mới</span>
          </Link>
          <Link
            href="/stocktakes?action=create"
            className="kv-btn kv-btn-primary"
          >
            <span className="material-symbols-outlined text-[17px]">
              fact_check
            </span>
            <span>Kiểm kho</span>
          </Link>
          <Link href="/inventory/alerts" className="kv-btn kv-btn-outline">
            <span className="material-symbols-outlined text-[17px] text-[#ff8800]">
              notification_important
            </span>
            <span>Cảnh báo ({alerts?.totalAlerts ?? 0})</span>
          </Link>
        </div>
      </div>

      {/* SINGLE UNIFIED WORKSPACE CARD WITH MENU TABS & COMPACT DROPDOWN FILTERS */}
      <div className="kv-table-wrap">
        <div className="px-4 py-3 bg-[#f8fafc] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3">
          {/* Menu Tabs Chọn Xem */}
          <div className="inline-flex flex-wrap items-center gap-1 bg-[#e2e8f0]/75 p-1 rounded-xl border border-[#cbd5e1]">
            {[
              {
                id: "ALL" as const,
                label: "Tất cả",
                count: allGroupedMedicines.length,
                activeCls: "bg-white text-[#086880] shadow-xs",
                badgeCls: "bg-[#e8f6f8] text-[#086880]",
              },
              {
                id: "HEALTHY" as const,
                label: "Đủ hàng & Còn hạn",
                count: summaryCounts.healthy,
                activeCls: "bg-white text-[#15803d] shadow-xs",
                badgeCls: "bg-[#dcfce7] text-[#15803d]",
              },
              {
                id: "LOW_STOCK" as const,
                label: "Sắp hết hàng",
                count: summaryCounts.lowStock,
                activeCls: "bg-white text-[#b45309] shadow-xs",
                badgeCls: "bg-[#fef3c7] text-[#b45309]",
              },
              {
                id: "NEAR_EXPIRY" as const,
                label: `Cận date (≤ ${nearExpiryDays} ngày)`,
                count: summaryCounts.nearExpiry,
                activeCls: "bg-white text-[#0369a1] shadow-xs",
                badgeCls: "bg-[#e0f2fe] text-[#0369a1]",
              },
              {
                id: "EXPIRED" as const,
                label: "Đã hết hạn",
                count: summaryCounts.expired,
                activeCls: "bg-white text-[#dc2626] shadow-xs",
                badgeCls: "bg-[#fee2e2] text-[#dc2626]",
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHealthFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-bold transition-all cursor-pointer ${
                  healthFilter === tab.id
                    ? tab.activeCls
                    : "text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${
                    healthFilter === tab.id
                      ? tab.badgeCls
                      : "bg-[#cbd5e1]/70 text-[#334155]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Compact Filter & Sort Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-[#677484]">
                search
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã, tên thuốc, số lô..."
                className="input-standard pl-8 pr-3 w-full h-[34px] text-[12.5px] bg-white"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="input-standard h-[34px] px-2.5 text-[12.5px] font-medium bg-white"
              title="Chọn nhóm / loại thuốc"
            >
              <option value="ALL">
                Loại thuốc: Tất cả ({categoryStats.reduce((s, c) => s + c.count, 0)})
              </option>
              {categoryStats.map((cat) => (
                <option key={cat.name} value={cat.name}>
                  {cat.name} ({cat.count})
                </option>
              ))}
            </select>

            <select
              value={rxFilter}
              onChange={(e) =>
                setRxFilter(e.target.value as "ALL" | "RX" | "OTC")
              }
              className="input-standard h-[34px] px-2.5 text-[12.5px] font-medium bg-white"
              title="Phân loại kê đơn"
            >
              <option value="ALL">Tất cả phân loại</option>
              <option value="RX">Thuốc kê đơn</option>
              <option value="OTC">Không kê đơn</option>
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as InventorySortMode)}
              className="input-standard h-[34px] px-2.5 text-[12.5px] font-medium bg-white"
              title="Thứ tự sắp xếp"
            >
              <option value="CODE_ASC">Sắp xếp: Mã thuốc (TH0001 → TH...)</option>
              <option value="PRIORITY">Sắp xếp: Cần chú ý lên đầu</option>
              <option value="NAME_ASC">Sắp xếp: Tên thuốc (A → Z)</option>
              <option value="FEFO_ASC">Sắp xếp: Hạn dùng gần nhất</option>
              <option value="STOCK_ASC">Sắp xếp: Tồn khả dụng (Thấp → Cao)</option>
            </select>

            <select
              value={nearExpiryDays}
              onChange={(e) => void handleNearExpiryDaysChange(Number(e.target.value))}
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

        {/* TABLE CONTENT */}
        <div className="overflow-x-auto">
          {viewMode === "GROUPED" ? (
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-8"></th>
                  <th>Mã &amp; Tên thuốc</th>
                  <th>Loại thuốc</th>
                  <th>Thứ tự xuất</th>
                  <th>Hạn dùng &amp; Thời gian còn</th>
                  <th className="text-right">Tồn khả dụng / Định mức</th>
                  <th>Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-[#677484]"
                    >
                      Đang tải danh sách tồn kho...
                    </td>
                  </tr>
                ) : pagedGroupedMedicines.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-[#677484]"
                    >
                      Không có thuốc nào khớp với mục đang chọn.
                    </td>
                  </tr>
                ) : (
                  pagedGroupedMedicines.map((group) => {
                    const isExpanded = expandedMedicineId === group.medicineId;
                    const { fefoLot, medicine, lots: medLots } = group;
                    const activeLotsCount = medLots.filter(
                      (l) => l.stockQuantity > 0
                    ).length;
                    const imgSrc = getFallbackMedicineSvg({
                      id: medicine.id,
                      name: medicine.name,
                      dosage: medicine.dosage,
                      dosageForm: medicine.dosageForm,
                      unit: medicine.unit,
                      requiresPrescription: medicine.requiresPrescription,
                    });
                    return (
                      <React.Fragment key={group.medicineId}>
                        <tr
                          onClick={() =>
                            setExpandedMedicineId((prev) =>
                              prev === group.medicineId
                                ? null
                                : group.medicineId
                            )
                          }
                          className={`kv-data-row ${
                            isExpanded ? "is-expanded" : ""
                          }`}
                        >
                          <td className="text-center text-[#677484]">
                            <span className="material-symbols-outlined text-[18px] align-middle">
                              {isExpanded ? "expand_more" : "chevron_right"}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center gap-2.5">
                              <img
                                src={imgSrc}
                                alt={medicine.name}
                                className="w-9 h-9 rounded-lg border border-[#e2e8f0] object-cover shrink-0 bg-white"
                              />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-bold text-[#086880] bg-[#e8f6f8] px-1.5 py-0.5 rounded tabular-nums">
                                    TH{String(group.medicineId).padStart(4, "0")}
                                  </span>
                                  <span className="font-bold text-[#14171a]">
                                    {medicine.name}
                                  </span>
                                </div>
                                <div className="text-[11.5px] text-[#677484]">
                                  {medicine.activeIngredient ?? "—"}
                                  {medicine.dosage
                                    ? ` • ${medicine.dosage}`
                                    : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="px-2 py-0.5 rounded-md bg-[#f1f5f9] text-[#334155] font-semibold text-[11.5px]">
                              {medicine.dosageForm || "Thuốc thành phẩm"}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#cfd3d8] font-mono font-bold text-[#14171a] tabular-nums text-[12.5px]">
                                {fefoLot.batchNumber}
                              </span>
                              {activeLotsCount > 1 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#e8f6f8] text-[#086880] font-semibold text-[11px] tabular-nums">
                                  +{activeLotsCount - 1} lô
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="tabular-nums">
                            <span className="font-semibold text-[#14171a] mr-2">
                              {formatDateVn(fefoLot.expiryDate)}
                            </span>
                            {fefoLot.daysUntilExpiry >= 0 ? (
                              <span
                                className={`text-[12px] ${
                                  fefoLot.daysUntilExpiry <= 60
                                    ? "text-[#b25f00] font-bold"
                                    : "text-[#64748b]"
                                }`}
                              >
                                ({fefoLot.daysUntilExpiry} ngày)
                              </span>
                            ) : (
                              <span className="text-[12px] text-[#dc2626] font-bold">
                                (Quá hạn {Math.abs(fefoLot.daysUntilExpiry)} ngày)
                              </span>
                            )}
                          </td>
                          <td className="text-right tabular-nums">
                            <span
                              className={`font-extrabold text-[13.5px] ${
                                group.sellableStock === 0
                                  ? "text-[#dc2626]"
                                  : group.isLowStock
                                  ? "text-[#b45309]"
                                  : "text-[#0f172a]"
                              }`}
                            >
                              {group.sellableStock.toLocaleString("vi-VN")}
                            </span>
                            <span className="text-[#94a3b8] mx-1">/</span>
                            <span className="text-[12px] text-[#64748b]">
                              {medicine.warningThreshold} {medicine.unit}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {group.sellableStock === 0 ? (
                                <span className="kv-badge kv-badge-danger">
                                  Hết hàng
                                </span>
                              ) : group.isLowStock ? (
                                <span className="kv-badge kv-badge-warning">
                                  Sắp hết hàng
                                </span>
                              ) : (
                                <span className="kv-badge kv-badge-success">
                                  Đủ hàng
                                </span>
                              )}

                              {group.worstStatus === "HET_HAN" && (
                                <span className="kv-badge kv-badge-danger">
                                  Có lô hết hạn
                                </span>
                              )}
                              {group.worstStatus === "SAP_HET_HAN" && (
                                <span className="kv-badge kv-badge-primary">
                                  Cận date
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={7} className="kv-detail-cell">
                              <div className="kv-detail-body flex flex-col gap-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex flex-wrap items-center gap-6 text-[13px]">
                                    <div>
                                      <span className="text-[#677484] text-[11.5px] mr-1.5">
                                        Giá bán:
                                      </span>
                                      <strong className="text-[#086880] tabular-nums">
                                        {formatVnd(medicine.price)} /{" "}
                                        {medicine.unit}
                                      </strong>
                                    </div>
                                    {medicine.packagingSpec && (
                                      <div>
                                        <span className="text-[#677484] text-[11.5px] mr-1.5">
                                          Quy cách:
                                        </span>
                                        <strong className="text-[#14171a]">
                                          {medicine.packagingSpec}
                                        </strong>
                                      </div>
                                    )}
                                    <div>
                                      <span className="text-[#677484] text-[11.5px] mr-1.5">
                                        Định mức tối thiểu:
                                      </span>
                                      <strong className="text-[#14171a] tabular-nums">
                                        {medicine.warningThreshold}{" "}
                                        {medicine.unit}
                                      </strong>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <Link
                                      href={`/goods-receipts?action=create&medicineId=${group.medicineId}`}
                                      className="kv-btn kv-btn-success h-8 text-[12px]"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        add_box
                                      </span>
                                      <span>Nhập thêm lô mới</span>
                                    </Link>
                                    <Link
                                      href={`/stocktakes?action=create&medicineId=${group.medicineId}`}
                                      className="kv-btn kv-btn-outline h-8 text-[12px]"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        fact_check
                                      </span>
                                      <span>
                                        Kiểm kê thuốc ({medLots.length} lô)
                                      </span>
                                    </Link>
                                  </div>
                                </div>

                                <div className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
                                  <table className="kv-table">
                                    <thead>
                                      <tr className="bg-[#f8fafc] text-[12px] text-[#475569]">
                                        <th className="py-2 px-3">
                                          Thứ tự xuất
                                        </th>
                                        <th className="py-2 px-3">Số lô</th>
                                        <th className="py-2 px-3">
                                          Hạn sử dụng
                                        </th>
                                        <th className="py-2 px-3">
                                          Thời gian còn
                                        </th>
                                        <th className="py-2 px-3 text-right">
                                          Tồn theo lô
                                        </th>
                                        <th className="py-2 px-3">
                                          Tình trạng lô
                                        </th>
                                        <th className="py-2 px-3 text-right">
                                          Thao tác xử lý
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {medLots.map((lot, idx) => {
                                        const isFefoFirst =
                                          lot.id === fefoLot.id &&
                                          lot.stockQuantity > 0 &&
                                          lot.lotStatus !== "HET_HAN";
                                        return (
                                          <tr
                                            key={lot.id}
                                            className="border-t border-[#f1f5f9] text-[12.5px]"
                                          >
                                            <td className="py-2 px-3">
                                              {isFefoFirst ? (
                                                <span className="inline-flex items-center gap-1 text-[#086880] font-semibold text-[12px]">
                                                  <span className="material-symbols-outlined text-[15px]">
                                                    priority_high
                                                  </span>
                                                  Ưu tiên xuất #1
                                                </span>
                                              ) : lot.lotStatus === "HET_HAN" ? (
                                                <span className="text-[#dc2626] font-semibold text-[12px]">
                                                  Khóa xuất bán
                                                </span>
                                              ) : (
                                                <span className="text-[#64748b] tabular-nums">
                                                  Lô #{idx + 1}
                                                </span>
                                              )}
                                            </td>
                                            <td className="py-2 px-3">
                                              <span className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#cfd3d8] font-mono font-bold text-[#14171a] tabular-nums">
                                                {lot.batchNumber}
                                              </span>
                                            </td>
                                            <td className="py-2 px-3 font-semibold tabular-nums">
                                              {formatDateVn(lot.expiryDate)}
                                            </td>
                                            <td className="py-2 px-3 tabular-nums">
                                              {lot.daysUntilExpiry >= 0 ? (
                                                <span
                                                  className={
                                                    lot.daysUntilExpiry <= 60
                                                      ? "text-[#b25f00] font-semibold"
                                                      : "text-[#334155]"
                                                  }
                                                >
                                                  Còn {lot.daysUntilExpiry} ngày
                                                </span>
                                              ) : (
                                                <span className="text-[#dc2626] font-semibold">
                                                  Quá hạn{" "}
                                                  {Math.abs(lot.daysUntilExpiry)}{" "}
                                                  ngày
                                                </span>
                                              )}
                                            </td>
                                            <td className="py-2 px-3 text-right font-bold tabular-nums text-[#0f172a]">
                                              {lot.stockQuantity.toLocaleString(
                                                "vi-VN"
                                              )}{" "}
                                              {medicine.unit}
                                            </td>
                                            <td className="py-2 px-3">
                                              {lot.lotStatus === "HET_HAN" ? (
                                                <span className="kv-badge kv-badge-danger">
                                                  Đã hết hạn
                                                </span>
                                              ) : lot.lotStatus ===
                                                "SAP_HET_HAN" ? (
                                                <span className="kv-badge kv-badge-warning">
                                                  Sắp hết hạn
                                                </span>
                                              ) : (
                                                <span className="kv-badge kv-badge-success">
                                                  Còn hạn
                                                </span>
                                              )}
                                            </td>
                                            <td className="py-2 px-3 text-right whitespace-nowrap">
                                              <div className="inline-flex items-center justify-end gap-1.5">
                                                <Link
                                                  href={`/stocktakes?action=create&medicineId=${lot.medicineId}&disposeBatchId=${lot.id}`}
                                                  className={`kv-btn !h-7 !px-2.5 !text-[11.5px] ${
                                                    lot.lotStatus === "HET_HAN"
                                                      ? "kv-btn-danger"
                                                      : "kv-btn-outline-primary"
                                                  }`}
                                                >
                                                  {lot.lotStatus === "HET_HAN"
                                                    ? "Kiểm kê loại bỏ lô hết hạn"
                                                    : "Kiểm kê lô"}
                                                </Link>
                                              </div>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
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
          ) : (
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-8"></th>
                  <th>Số lô</th>
                  <th>Mã &amp; Tên thuốc</th>
                  <th>Loại thuốc</th>
                  <th>Hạn sử dụng</th>
                  <th>Thời gian còn</th>
                  <th className="text-right">Số lượng tồn lô</th>
                  <th>Tình trạng lô</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-[#677484]"
                    >
                      Đang tải danh sách lô thuốc...
                    </td>
                  </tr>
                ) : pagedLots.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-[#677484]"
                    >
                      Không có lô thuốc nào khớp với mục đang chọn.
                    </td>
                  </tr>
                ) : (
                  pagedLots.map((lot) => {
                    const isExpanded = expandedLotId === lot.id;
                    const imgSrc = getFallbackMedicineSvg({
                      id: lot.medicine.id,
                      name: lot.medicine.name,
                      dosage: lot.medicine.dosage,
                      dosageForm: lot.medicine.dosageForm,
                      unit: lot.medicine.unit,
                      requiresPrescription: lot.medicine.requiresPrescription,
                    });
                    return (
                      <React.Fragment key={lot.id}>
                        <tr
                          onClick={() =>
                            setExpandedLotId((prev) =>
                              prev === lot.id ? null : lot.id
                            )
                          }
                          className={`kv-data-row ${
                            isExpanded ? "is-expanded" : ""
                          }`}
                        >
                          <td className="text-center text-[#677484]">
                            <span className="material-symbols-outlined text-[18px] align-middle">
                              {isExpanded ? "expand_more" : "chevron_right"}
                            </span>
                          </td>
                          <td>
                            <span className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#cfd3d8] font-mono font-bold text-[#14171a] tabular-nums text-[12.5px]">
                              {lot.batchNumber}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center gap-2.5">
                              <img
                                src={imgSrc}
                                alt={lot.medicine.name}
                                className="w-9 h-9 rounded-lg border border-[#e2e8f0] object-cover shrink-0 bg-white"
                              />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-bold text-[#086880] bg-[#e8f6f8] px-1.5 py-0.5 rounded tabular-nums">
                                    TH{String(lot.medicineId).padStart(4, "0")}
                                  </span>
                                  <span className="font-semibold text-[#14171a]">
                                    {lot.medicine.name}
                                  </span>
                                </div>
                                <div className="text-[11.5px] text-[#677484]">
                                  {lot.medicine.activeIngredient ?? "—"}
                                  {lot.medicine.dosage
                                    ? ` • ${lot.medicine.dosage}`
                                    : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="px-2 py-0.5 rounded-md bg-[#f1f5f9] text-[#334155] font-semibold text-[11.5px]">
                              {lot.medicine.dosageForm || "Thuốc thành phẩm"}
                            </span>
                          </td>
                          <td className="font-semibold tabular-nums text-[#14171a]">
                            {formatDateVn(lot.expiryDate)}
                          </td>
                          <td className="tabular-nums text-[12.5px]">
                            {lot.daysUntilExpiry >= 0 ? (
                              <span
                                className={
                                  lot.daysUntilExpiry <= 60
                                    ? "text-[#b25f00] font-semibold"
                                    : "text-[#25292e]"
                                }
                              >
                                Còn {lot.daysUntilExpiry} ngày
                              </span>
                            ) : (
                              <span className="text-[#dc2626] font-semibold">
                                Quá hạn {Math.abs(lot.daysUntilExpiry)} ngày
                              </span>
                            )}
                          </td>
                          <td className="text-right font-bold text-[#14171a] tabular-nums">
                            {lot.stockQuantity} {lot.medicine.unit}
                          </td>
                          <td>
                            {lot.lotStatus === "HET_HAN" ? (
                              <span className="kv-badge kv-badge-danger">
                                Đã hết hạn
                              </span>
                            ) : lot.lotStatus === "SAP_HET_HAN" ? (
                              <span className="kv-badge kv-badge-warning">
                                Sắp hết hạn
                              </span>
                            ) : (
                              <span className="kv-badge kv-badge-success">
                                Còn hạn
                              </span>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={8} className="kv-detail-cell">
                              <div className="kv-detail-body flex flex-wrap items-center justify-between gap-4">
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-[13px]">
                                  <div>
                                    <span className="text-[#677484] block text-[11.5px]">
                                      Số lô thuốc
                                    </span>
                                    <strong className="text-[#14171a] tabular-nums">
                                      {lot.batchNumber}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="text-[#677484] block text-[11.5px]">
                                      Giá bán niêm yết
                                    </span>
                                    <strong className="text-[#086880] tabular-nums">
                                      {formatVnd(lot.medicine.price)} /{" "}
                                      {lot.medicine.unit}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="text-[#677484] block text-[11.5px]">
                                      Phân loại thuốc
                                    </span>
                                    <strong className="text-[#14171a]">
                                      {lot.medicine.requiresPrescription
                                        ? "Thuốc kê đơn"
                                        : "Thuốc không kê đơn"}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="text-[#677484] block text-[11.5px]">
                                      Mức tồn tối thiểu
                                    </span>
                                    <strong className="text-[#14171a] tabular-nums">
                                      {lot.medicine.warningThreshold}{" "}
                                      {lot.medicine.unit}
                                    </strong>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    href={`/goods-receipts?action=create&medicineId=${lot.medicineId}`}
                                    className="kv-btn kv-btn-success"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">
                                      add_box
                                    </span>
                                    <span>Nhập thêm lô mới</span>
                                  </Link>
                                  <Link
                                    href={`/stocktakes?action=create&medicineId=${lot.medicineId}&disposeBatchId=${lot.id}`}
                                    className={`kv-btn ${
                                      lot.lotStatus === "HET_HAN"
                                        ? "kv-btn-danger"
                                        : "kv-btn-outline-primary"
                                    }`}
                                  >
                                    <span className="material-symbols-outlined text-[16px]">
                                      fact_check
                                    </span>
                                    <span>
                                      {lot.lotStatus === "HET_HAN"
                                        ? "Kiểm kê loại bỏ lô hết hạn"
                                        : "Kiểm kê lô này"}
                                    </span>
                                  </Link>
                                </div>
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
          )}
        </div>

        {/* SUMMARY FOOTER */}
        <div className="px-4 py-2.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#475569]">
          <span>
            Đang hiển thị{" "}
            <strong className="text-[#0f172a] tabular-nums">
              {totalItems}
            </strong>{" "}
            {viewMode === "GROUPED" ? "thuốc" : "lô hàng"}
          </span>
        </div>
      </div>
    </div>
  );
}
