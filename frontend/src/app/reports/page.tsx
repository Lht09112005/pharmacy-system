"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getRevenueReportApi,
  getTopMedicinesReportApi,
  getInventoryReportApi,
  type RevenueReportData,
  type TopMedicineRow,
  type InventoryReportData,
} from "@/lib/api-client";

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

function formatDateVn(dateStr: string): string {
  if (!dateStr) return "—";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatMedicineCode(id: number): string {
  return `TH${String(id).padStart(5, "0")}`;
}

function getMonthDateRange(
  year: number,
  month: number
): { from: string; to: string } {
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(year, month, 0).getDate();
  const dd = String(lastDay).padStart(2, "0");
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${dd}`,
  };
}

type ReportTab = "REVENUE" | "TOP_MEDICINES" | "INVENTORY";
type TimeFilterMode = "DAY" | "MONTH" | "CUSTOM";

const REPORT_TABS: Array<{
  id: ReportTab;
  label: string;
  exportLabel: string;
}> = [
  {
    id: "REVENUE",
    label: "Doanh thu bán hàng",
    exportLabel: "Xuất CSV Doanh thu",
  },
  {
    id: "TOP_MEDICINES",
    label: "Thuốc bán chạy",
    exportLabel: "Xuất CSV Thuốc bán chạy",
  },
  {
    id: "INVENTORY",
    label: "Xuất – Nhập – Tồn kho",
    exportLabel: "Xuất CSV Xuất – Nhập – Tồn",
  },
];

export default function ReportsPage() {
  const todayStr = useMemo(() => {
    return new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
  }, []);

  const yesterdayStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toLocaleDateString("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
  }, []);

  const currentYear = useMemo(() => {
    return Number(todayStr.split("-")[0]) || 2026;
  }, [todayStr]);

  const [revenue, setRevenue] = useState<RevenueReportData | null>(null);
  const [topMedicines, setTopMedicines] = useState<TopMedicineRow[]>([]);
  const [inventoryReport, setInventoryReport] =
    useState<InventoryReportData | null>(null);

  const [activeTab, setActiveTab] = useState<ReportTab>("REVENUE");
  const [timeMode, setTimeMode] = useState<TimeFilterMode>("MONTH");
  const [selectedMonth, setSelectedMonth] = useState<number>(0); // 0 = Tất cả các tháng
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const handleSingleDateChange = (dateVal: string) => {
    setSelectedMonth(0);
    setFromDate(dateVal);
    setToDate(dateVal);
  };

  const handleMonthChange = (month: number, year: number) => {
    setSelectedMonth(month);
    setSelectedYear(year);
    if (month === 0) {
      setFromDate("");
      setToDate("");
    } else {
      const range = getMonthDateRange(year, month);
      setFromDate(range.from);
      setToDate(range.to);
    }
  };

  const handleResetFilter = () => {
    setSelectedMonth(0);
    setFromDate("");
    setToDate("");
  };

  const periodText = useMemo(() => {
    if (!fromDate && !toDate) return "Tất cả thời gian";
    if (timeMode === "MONTH" && selectedMonth > 0) {
      return `Tháng ${String(selectedMonth).padStart(2, "0")}/${selectedYear}`;
    }
    if (fromDate && toDate && fromDate === toDate) {
      return `Ngày ${formatDateVn(fromDate)}`;
    }
    if (fromDate && toDate) {
      return `${formatDateVn(fromDate)} – ${formatDateVn(toDate)}`;
    }
    if (fromDate) return `Từ ${formatDateVn(fromDate)}`;
    return `Đến ${formatDateVn(toDate)}`;
  }, [fromDate, toDate, timeMode, selectedMonth, selectedYear]);

  const hasLoadedOnceRef = React.useRef(false);

  const loadReports = useCallback(
    async (silent = false) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      try {
        const [revRes, topRes, invRes] = await Promise.all([
          getRevenueReportApi(fromDate || undefined, toDate || undefined),
          getTopMedicinesReportApi(fromDate || undefined, toDate || undefined),
          getInventoryReportApi(fromDate || undefined, toDate || undefined),
        ]);
        setRevenue(revRes.data);
        setTopMedicines(topRes.data);
        setInventoryReport(invRes.data);
        hasLoadedOnceRef.current = true;
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    },
    [fromDate, toDate]
  );

  useEffect(() => {
    void loadReports(false);
    const onSync = () => void loadReports(true);
    window.addEventListener("pharmacy-db-updated", onSync);
    window.addEventListener("pharmacy-auth-updated", onSync);
    return () => {
      window.removeEventListener("pharmacy-db-updated", onSync);
      window.removeEventListener("pharmacy-auth-updated", onSync);
    };
  }, [loadReports]);

  const filteredTopMedicines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return topMedicines;
    return topMedicines.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.activeIngredient ?? "").toLowerCase().includes(q) ||
        formatMedicineCode(m.medicineId).toLowerCase().includes(q)
    );
  }, [topMedicines, searchQuery]);

  const filteredInventoryRows = useMemo(() => {
    const rows = inventoryReport?.rows ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        formatMedicineCode(r.medicineId).toLowerCase().includes(q)
    );
  }, [inventoryReport, searchQuery]);

  const revenueSummary = useMemo(() => {
    const daily = revenue?.daily ?? [];
    const revenueSum = Number(
      revenue?.totalRevenue ??
        daily.reduce((s, d) => s + Number(d.revenue || 0), 0)
    );
    const cogsSum = Number(
      revenue?.totalCogs ?? daily.reduce((s, d) => s + Number(d.cogs || 0), 0)
    );
    const grossProfitSum = Number(
      revenue?.grossProfit ?? revenueSum - cogsSum
    );
    const grossMarginPct =
      revenueSum > 0 ? Math.round((grossProfitSum / revenueSum) * 1000) / 10 : 0;

    return {
      daysCount: daily.length,
      invoicesSum: daily.reduce((s, d) => s + d.invoiceCount, 0),
      unitsSum: daily.reduce((s, d) => s + d.itemQuantity, 0),
      revenueSum,
      cogsSum,
      grossProfitSum,
      grossMarginPct,
    };
  }, [revenue]);

  function handleExportCsv() {
    const suffix =
      timeMode === "MONTH" && selectedMonth > 0
        ? `-thang-${String(selectedMonth).padStart(2, "0")}-${selectedYear}`
        : fromDate || toDate
          ? `-${fromDate || "dau"}-den-${toDate || "nay"}`
          : "";

    let filename = `bao-cao-doanh-thu${suffix}.csv`;
    let rows: string[][] = [];

    if (activeTab === "REVENUE") {
      filename = `bao-cao-doanh-thu${suffix}.csv`;
      rows = [
        [
          "Ngày bán",
          "Số đơn đã bán",
          "SL thuốc đã bán",
          "Doanh thu bán hàng (VND)",
          "Tiền vốn của thuốc đã bán (VND)",
          "Tiền lãi bán hàng (VND)",
          "Tỷ lệ lãi (%)",
        ],
        ...(revenue?.daily ?? []).map((d) => {
          const rev = Number(d.revenue || 0);
          const cogs = Number(d.cogs || 0);
          const gp = Number(d.grossProfit ?? rev - cogs);
          const margin = rev > 0 ? ((gp / rev) * 100).toFixed(1) : "0.0";
          return [
            formatDateVn(d.date),
            String(d.invoiceCount),
            String(d.itemQuantity),
            String(rev),
            String(cogs),
            String(gp),
            `${margin}%`,
          ];
        }),
        [
          `Tổng cộng (${periodText})`,
          String(revenueSummary.invoicesSum),
          String(revenueSummary.unitsSum),
          String(revenueSummary.revenueSum),
          String(revenueSummary.cogsSum),
          String(revenueSummary.grossProfitSum),
          `${revenueSummary.grossMarginPct.toFixed(1)}%`,
        ],
      ];
    } else if (activeTab === "TOP_MEDICINES") {
      filename = `bao-cao-thuoc-ban-chay${suffix}.csv`;
      rows = [
        [
          "Hạng",
          "Mã thuốc",
          "Tên thuốc",
          "Hoạt chất",
          "Phân loại",
          "Số hóa đơn",
          "Số lượng bán",
          "Đơn vị",
          "Doanh thu (VND)",
        ],
        ...filteredTopMedicines.map((m, idx) => [
          String(idx + 1),
          formatMedicineCode(m.medicineId),
          m.name,
          m.activeIngredient ?? "",
          m.requiresPrescription ? "Thuốc kê đơn" : "Thuốc không kê đơn",
          String(m.invoiceCount),
          String(m.quantitySold),
          m.unit,
          String(m.revenue),
        ]),
      ];
    } else {
      filename = `bao-cao-xuat-nhap-ton${suffix}.csv`;
      rows = [
        [
          "STT",
          "Mã thuốc",
          "Tên thuốc",
          "Đơn vị",
          "Tồn đầu kỳ",
          "Nhập trong kỳ",
          "Xuất bán trong kỳ",
          "Điều chỉnh kiểm kê",
          "Tồn cuối kỳ",
          "Hiện tại: Khả dụng",
          "Hiện tại: Hết hạn",
        ],
        ...filteredInventoryRows.map((r, idx) => [
          String(idx + 1),
          formatMedicineCode(r.medicineId),
          r.name,
          r.unit,
          String(r.openingStock ?? 0),
          String(r.importedQuantity),
          String(r.exportedQuantity),
          String(r.stocktakeAdjustment),
          String(r.closingStock),
          String(r.sellableStock),
          String(r.expiredStock),
        ]),
      ];
    }

    const csvContent =
      "\uFEFF" +
      rows
        .map((r) =>
          r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToastMsg(`Đã xuất "${filename}" thành công.`);
  }

  const activeTabInfo =
    REPORT_TABS.find((t) => t.id === activeTab) ?? REPORT_TABS[0];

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

      {/* HEADER BAR */}
      <div className="kv-header-actions">
        <div className="flex items-center gap-3">
          <h1 className="kv-heading-page">Báo cáo &amp; Thống kê</h1>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="kv-btn kv-btn-outline"
        >
          <span className="material-symbols-outlined text-[17px]">print</span>
          <span>In báo cáo</span>
        </button>
      </div>

      {/* MAIN CONTENT */}
      <div className="kv-main-content">
        {/* LEFT SIDEBAR: KHUNG LỌC THỜI GIAN (THEO NGÀY / THEO THÁNG / KHOẢNG NGÀY) */}
        <aside className="kv-sidebar-filter">
          <div className="kv-card">
            <div className="kv-card-header">
              <h3 className="kv-card-title blue-dot">Khoảng thời gian</h3>
            </div>
            <div className="kv-card-body flex flex-col gap-3">
              {/* Chuyển đổi: Theo ngày / Theo tháng / Khoảng ngày */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#f1f5f9]">
                <button
                  type="button"
                  onClick={() => {
                    setTimeMode("DAY");
                    setSelectedMonth(0);
                    const targetDay =
                      fromDate && fromDate === toDate ? fromDate : todayStr;
                    setFromDate(targetDay);
                    setToDate(targetDay);
                  }}
                  className={`py-1.5 rounded text-[11.5px] font-semibold transition-all cursor-pointer ${
                    timeMode === "DAY"
                      ? "bg-white text-[#086880] shadow-sm"
                      : "text-[#475569] hover:text-[#0f172a]"
                  }`}
                >
                  Theo ngày
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimeMode("MONTH");
                    handleMonthChange(selectedMonth, selectedYear);
                  }}
                  className={`py-1.5 rounded text-[11.5px] font-semibold transition-all cursor-pointer ${
                    timeMode === "MONTH"
                      ? "bg-white text-[#086880] shadow-sm"
                      : "text-[#475569] hover:text-[#0f172a]"
                  }`}
                >
                  Theo tháng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimeMode("CUSTOM");
                    setSelectedMonth(0);
                  }}
                  className={`py-1.5 rounded text-[11.5px] font-semibold transition-all cursor-pointer ${
                    timeMode === "CUSTOM"
                      ? "bg-white text-[#086880] shadow-sm"
                      : "text-[#475569] hover:text-[#0f172a]"
                  }`}
                >
                  Khoảng ngày
                </button>
              </div>

              {timeMode === "DAY" ? (
                <div className="flex flex-col gap-2.5">
                  <label className="flex flex-col gap-1 text-[12px] text-[#3c444d] font-medium">
                    <span>Chọn ngày cần xem</span>
                    <input
                      type="date"
                      value={fromDate === toDate ? fromDate : ""}
                      onChange={(e) => handleSingleDateChange(e.target.value)}
                      className="input-standard w-full h-[34px] tabular-nums"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSingleDateChange(todayStr)}
                      className={`h-7 rounded border text-[11.5px] font-medium transition-all cursor-pointer ${
                        fromDate === todayStr && toDate === todayStr
                          ? "border-[#086880] bg-[#e8f6f8] text-[#086880] font-semibold"
                          : "border-[#dce3ec] bg-white text-[#475569] hover:bg-[#f8fafc]"
                      }`}
                    >
                      Hôm nay
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSingleDateChange(yesterdayStr)}
                      className={`h-7 rounded border text-[11.5px] font-medium transition-all cursor-pointer ${
                        fromDate === yesterdayStr && toDate === yesterdayStr
                          ? "border-[#086880] bg-[#e8f6f8] text-[#086880] font-semibold"
                          : "border-[#dce3ec] bg-white text-[#475569] hover:bg-[#f8fafc]"
                      }`}
                    >
                      Hôm qua
                    </button>
                  </div>
                </div>
              ) : timeMode === "MONTH" ? (
                <div className="flex flex-col gap-2.5">
                  <label className="flex flex-col gap-1 text-[12px] text-[#3c444d] font-medium">
                    <span>Chọn tháng</span>
                    <select
                      value={selectedMonth}
                      onChange={(e) =>
                        handleMonthChange(Number(e.target.value), selectedYear)
                      }
                      className="input-standard w-full h-[34px] px-2.5"
                    >
                      <option value={0}>Tất cả các tháng</option>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          Tháng {String(m).padStart(2, "0")}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-[12px] text-[#3c444d] font-medium">
                    <span>Chọn năm</span>
                    <select
                      value={selectedYear}
                      onChange={(e) => {
                        const y = Number(e.target.value);
                        setSelectedYear(y);
                        if (selectedMonth > 0) {
                          handleMonthChange(selectedMonth, y);
                        }
                      }}
                      className="input-standard w-full h-[34px] px-2.5"
                    >
                      {[currentYear - 1, currentYear, currentYear + 1].map(
                        (y) => (
                          <option key={y} value={y}>
                            Năm {y}
                          </option>
                        )
                      )}
                    </select>
                  </label>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <label className="flex flex-col gap-1 text-[12px] text-[#3c444d] font-medium">
                    <span>Từ ngày</span>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => {
                        setSelectedMonth(0);
                        setFromDate(e.target.value);
                      }}
                      className="input-standard w-full h-[34px] tabular-nums"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-[12px] text-[#3c444d] font-medium">
                    <span>Đến ngày</span>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => {
                        setSelectedMonth(0);
                        setToDate(e.target.value);
                      }}
                      className="input-standard w-full h-[34px] tabular-nums"
                    />
                  </label>
                </div>
              )}

              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={handleResetFilter}
                  className="kv-btn kv-btn-outline h-8 text-[12px] w-full"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    restart_alt
                  </span>
                  <span>Xem tất cả thời gian</span>
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT WORKSPACE */}
        <section className="flex flex-col gap-4 min-w-0">
          {/* 3 KPI SUMMARY CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="kv-card border border-[#e2e8f0] p-4 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[12px] font-semibold text-[#677484] uppercase">
                    Doanh thu bán hàng
                  </span>
                  <div className="text-[21px] font-bold text-[#086880] mt-1 tabular-nums">
                    {loading ? "..." : formatVnd(revenueSummary.revenueSum)}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-md bg-[#e8f6f8] text-[#086880] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    payments
                  </span>
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-[#f2f4f7] text-[12px] text-[#3c444d] flex items-center justify-between">
                <span>
                  <strong>{revenue?.completedInvoiceCount ?? 0}</strong> hóa đơn
                </span>
                <span className="text-[#677484]">{periodText}</span>
              </div>
            </div>

            <div className="kv-card border border-[#e2e8f0] p-4 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[12px] font-semibold text-[#677484] uppercase">
                    Giá vốn hàng bán
                  </span>
                  <div className="text-[21px] font-bold text-[#b45309] mt-1 tabular-nums">
                    {loading ? "..." : formatVnd(revenueSummary.cogsSum)}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-md bg-[#fef3c7] text-[#b45309] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    receipt_long
                  </span>
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-[#f2f4f7] text-[12px] text-[#3c444d] flex items-center justify-between">
                <span>
                  <strong>{revenue?.completedInvoiceCount ?? 0}</strong> hóa đơn
                </span>
                <span className="text-[#677484]">{periodText}</span>
              </div>
            </div>

            <div className="kv-card border border-[#bbf7d0] bg-[#f0fdf4]/40 p-4 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[12px] font-semibold text-[#166534] uppercase">
                    Lợi nhuận
                  </span>
                  <div
                    className={`text-[21px] font-bold mt-1 tabular-nums ${
                      revenueSummary.grossProfitSum >= 0
                        ? "text-[#15803d]"
                        : "text-[#dc2626]"
                    }`}
                  >
                    {loading
                      ? "..."
                      : `${revenueSummary.grossProfitSum > 0 ? "+" : ""}${formatVnd(revenueSummary.grossProfitSum)}`}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-md bg-[#dcfce7] text-[#15803d] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    trending_up
                  </span>
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-[#dcfce7] text-[12px] text-[#166534] flex items-center justify-between">
                <span>Tỷ suất lợi nhuận</span>
                <strong className="text-[#15803d] tabular-nums">
                  {revenueSummary.grossMarginPct.toFixed(1)}%
                </strong>
              </div>
            </div>
          </div>

          {/* UNIFIED REPORT CARD: TABS + SEARCH + EXPORT CSV TRÊN CÙNG 1 THANH ĐẦU BẢNG */}
          <div className="kv-table-wrap">
            <div className="px-4 py-3 border-b border-[#e2e8f0] bg-white flex flex-wrap items-center justify-between gap-3">
              {/* 3 Tab chọn Loại báo cáo trực tiếp trên bảng */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#f1f5f9]">
                {REPORT_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3.5 py-1.5 rounded-md text-[13px] font-semibold transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#086880] text-white shadow-sm"
                          : "text-[#475569] hover:text-[#0f172a]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Tìm kiếm + Nút Xuất CSV nằm ngay cạnh Tab đang chọn */}
              <div className="flex flex-wrap items-center gap-2">
                {activeTab !== "REVENUE" && (
                  <div className="relative flex items-center w-[240px]">
                    <span className="material-symbols-outlined absolute left-3 text-[17px] text-[#677484] pointer-events-none">
                      search
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm mã hoặc tên thuốc..."
                      className="input-standard w-full pl-8 pr-7 h-[34px] text-[12.5px]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2 text-[#677484] hover:text-[#14171a] cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          close
                        </span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="kv-btn kv-btn-success h-[34px]"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    download
                  </span>
                  <span>
                    {activeTabInfo.exportLabel}
                    {selectedMonth > 0 && timeMode === "MONTH"
                      ? ` (T${String(selectedMonth).padStart(2, "0")}/${selectedYear})`
                      : ""}
                  </span>
                </button>
              </div>
            </div>

            {/* BẢNG 1: DOANH THU BÁN HÀNG */}
            {activeTab === "REVENUE" && (
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>Ngày bán</th>
                      <th className="text-right">Số hóa đơn</th>
                      <th className="text-right">Doanh thu</th>
                      <th className="text-right">Giá vốn</th>
                      <th className="text-right">Lợi nhuận</th>
                      <th className="text-right">Tỷ suất (%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="kv-summary-row">
                      <td className="text-[#3c444d]">
                        Tổng cộng ({periodText})
                      </td>
                      <td className="text-right tabular-nums text-[#14171a]">
                        {revenueSummary.invoicesSum} đơn
                      </td>
                      <td className="text-right tabular-nums text-[#086880]">
                        {formatVnd(revenueSummary.revenueSum)}
                      </td>
                      <td className="text-right tabular-nums text-[#b45309]">
                        {formatVnd(revenueSummary.cogsSum)}
                      </td>
                      <td
                        className={`text-right tabular-nums ${
                          revenueSummary.grossProfitSum >= 0
                            ? "text-[#15803d]"
                            : "text-[#dc2626]"
                        }`}
                      >
                        {revenueSummary.grossProfitSum > 0 ? "+" : ""}
                        {formatVnd(revenueSummary.grossProfitSum)}
                      </td>
                      <td className="text-right tabular-nums text-[#15803d]">
                        {revenueSummary.grossMarginPct.toFixed(1)}%
                      </td>
                    </tr>

                    {loading ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-[#677484]"
                        >
                          Đang tải báo cáo doanh thu...
                        </td>
                      </tr>
                    ) : (revenue?.daily ?? []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-[#677484]"
                        >
                          Chưa có hóa đơn bán hàng trong {periodText.toLowerCase()}.
                        </td>
                      </tr>
                    ) : (
                      revenue?.daily.map((d) => {
                        const rev = Number(d.revenue || 0);
                        const cogs = Number(d.cogs || 0);
                        const gp = Number(d.grossProfit ?? rev - cogs);
                        const margin =
                          rev > 0 ? Math.round((gp / rev) * 1000) / 10 : 0;
                        return (
                          <tr
                            key={d.date}
                            onClick={() => {
                              setTimeMode("DAY");
                              handleSingleDateChange(d.date);
                            }}
                            title="Nhấn để lọc xem riêng ngày này"
                            className="kv-data-row cursor-pointer hover:bg-[#f8fafc]"
                          >
                            <td className="font-semibold text-[#086880] hover:underline tabular-nums">
                              {formatDateVn(d.date)}
                            </td>
                            <td className="text-right tabular-nums text-[#3c444d]">
                              {d.invoiceCount} đơn
                            </td>
                            <td className="text-right font-bold text-[#086880] tabular-nums">
                              {formatVnd(rev)}
                            </td>
                            <td className="text-right tabular-nums text-[#b45309]">
                              {formatVnd(cogs)}
                            </td>
                            <td
                              className={`text-right font-bold tabular-nums ${
                                gp >= 0 ? "text-[#15803d]" : "text-[#dc2626]"
                              }`}
                            >
                              {gp > 0 ? "+" : ""}
                              {formatVnd(gp)}
                            </td>
                            <td className="text-right tabular-nums text-[#15803d] font-semibold">
                              +{margin.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* BẢNG 2: THUỐC BÁN CHẠY */}
            {activeTab === "TOP_MEDICINES" && (
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th className="w-16 text-center">Hạng</th>
                      <th className="w-28">Mã thuốc</th>
                      <th>Tên thuốc &amp; Hoạt chất</th>
                      <th>Phân loại</th>
                      <th className="text-right">Số hóa đơn</th>
                      <th className="text-right">Số lượng đã bán</th>
                      <th className="text-right">Doanh thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 text-center text-[#677484]"
                        >
                          Đang tải thống kê thuốc bán chạy...
                        </td>
                      </tr>
                    ) : filteredTopMedicines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 text-center text-[#677484]"
                        >
                          Chưa có dữ liệu thuốc bán ra phù hợp với bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      filteredTopMedicines.map((m, idx) => (
                        <tr key={m.medicineId} className="kv-data-row">
                          <td className="text-center font-bold text-[#677484] tabular-nums">
                            #{idx + 1}
                          </td>
                          <td className="font-semibold text-[#086880] tabular-nums">
                            <Link
                              href={`/medicines/${m.medicineId}`}
                              className="hover:underline"
                            >
                              {formatMedicineCode(m.medicineId)}
                            </Link>
                          </td>
                          <td>
                            <Link
                              href={`/medicines/${m.medicineId}`}
                              className="font-semibold text-[#14171a] hover:text-[#086880]"
                            >
                              {m.name}
                            </Link>
                            <div className="text-[11.5px] text-[#677484]">
                              {m.activeIngredient ?? "—"}
                            </div>
                          </td>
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
                          <td className="text-right tabular-nums text-[#3c444d]">
                            {m.invoiceCount}
                          </td>
                          <td className="text-right font-semibold text-[#14171a] tabular-nums">
                            {m.quantitySold} {m.unit}
                          </td>
                          <td className="text-right font-bold text-[#086880] tabular-nums">
                            {formatVnd(m.revenue)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* BẢNG 3: CÂN ĐỐI XUẤT - NHẬP - TỒN KHO */}
            {activeTab === "INVENTORY" && (
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th className="w-24">Mã thuốc</th>
                      <th>Tên thuốc &amp; ĐVT</th>
                      <th className="text-right">Tồn đầu kỳ</th>
                      <th className="text-right">Nhập trong kỳ</th>
                      <th className="text-right">Xuất bán</th>
                      <th className="text-right">Điều chỉnh KK</th>
                      <th className="text-right">Tồn cuối kỳ</th>
                      <th className="text-right">Khả dụng / Hết hạn</th>
                      <th>Tình trạng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="py-10 text-center text-[#677484]"
                        >
                          Đang tải báo cáo xuất nhập tồn...
                        </td>
                      </tr>
                    ) : filteredInventoryRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="py-10 text-center text-[#677484]"
                        >
                          Không có loại thuốc nào khớp với điều kiện lọc.
                        </td>
                      </tr>
                    ) : (
                      filteredInventoryRows.map((r) => (
                        <tr key={r.medicineId} className="kv-data-row">
                          <td className="font-semibold text-[#086880] tabular-nums">
                            <Link
                              href={`/medicines/${r.medicineId}`}
                              className="hover:underline"
                            >
                              {formatMedicineCode(r.medicineId)}
                            </Link>
                          </td>
                          <td>
                            <Link
                              href={`/medicines/${r.medicineId}`}
                              className="font-semibold text-[#14171a] hover:text-[#086880]"
                            >
                              {r.name}
                            </Link>{" "}
                            <span className="text-[#677484] text-[12px]">
                              ({r.unit})
                            </span>
                          </td>
                          <td className="text-right font-semibold text-[#334155] tabular-nums">
                            {r.openingStock ?? 0} {r.unit}
                          </td>
                          <td className="text-right font-semibold text-[#2f6314] tabular-nums">
                            +{r.importedQuantity} {r.unit}
                          </td>
                          <td className="text-right font-semibold text-[#dc2626] tabular-nums">
                            -{r.exportedQuantity} {r.unit}
                          </td>
                          <td className="text-right tabular-nums text-[#3c444d]">
                            {r.stocktakeAdjustment > 0
                              ? `+${r.stocktakeAdjustment}`
                              : r.stocktakeAdjustment}{" "}
                            {r.unit}
                          </td>
                          <td className="text-right font-bold text-[#086880] tabular-nums">
                            {r.closingStock} {r.unit}
                          </td>
                          <td className="text-right tabular-nums text-[12px]">
                            <span className="font-semibold text-[#14171a]">
                              {r.sellableStock}
                            </span>{" "}
                            <span className="text-[#677484]">/</span>{" "}
                            <span
                              className={
                                r.expiredStock > 0
                                  ? "font-semibold text-[#dc2626]"
                                  : "text-[#677484]"
                              }
                            >
                              {r.expiredStock}
                            </span>{" "}
                            <span className="text-[#677484]">{r.unit}</span>
                          </td>
                          <td>
                            {r.isLowStock ? (
                              <span className="kv-badge kv-badge-danger">
                                Sắp hết (≤ {r.warningThreshold})
                              </span>
                            ) : (
                              <span className="kv-badge kv-badge-success">
                                Còn đủ hàng
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
