"use client";

import React, {
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from "react";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { BrandLogoMark } from "@/components/brand-logo";
import {
  getInventoryAlertsApi,
  getGoodsReceiptsApi,
  getInventoryReportApi,
  getRevenueReportApi,
  getSalesApi,
  getStocktakesApi,
  getMedicinesApi,
  getCustomersApi,
  getSuppliersApi,
  getStoredAuthUser,
  type InventoryAlertsData,
  type AuthUser,
  type GoodsReceiptRecord,
  type InventoryReportData,
  type InvoiceRecord,
  type RevenueReportData,
  type StocktakeRecord,
  type MedicineRecord,
  type CustomerRecord,
  type SupplierRecord,
  type RoleName,
} from "@/lib/api-client";

gsap.registerPlugin(useGSAP);

const ROLE_BANNER_CONFIG: Record<
  RoleName,
  {
    label: string;
    image: string;
    title: string;
  }
> = {
  BAN_THUOC: {
    label: "Dược sĩ bán thuốc",
    image: "/pharmacy-consult.jpg",
    title: "Quầy bán thuốc",
  },
  QUAN_LY_KHO: {
    label: "Thủ kho dược",
    image: "/pharmacy-storage.jpg",
    title: "Kho dược",
  },
  QUAN_LY: {
    label: "Quản lý nhà thuốc",
    image: "/pharmacy-hero.jpg",
    title: "Quản lý nhà thuốc",
  },
};

function formatVnd(value: string | number): string {
  const num = typeof value === "number" ? value : Number(value || 0);
  return `${Math.round(num).toLocaleString("vi-VN")} ₫`;
}

function formatCompactVnd(value: number): string {
  if (value <= 0) return "0";
  if (value >= 1_000_000) {
    const tr = value / 1_000_000;
    return `${Number.isInteger(tr) ? tr : tr.toFixed(1)} tr`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000).toLocaleString("vi-VN")}k`;
  }
  return `${Math.round(value)}`;
}

function formatDateVn(isoDate: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function toVnDateKey(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function toVnHour(iso: string | null | undefined): number {
  if (!iso) return 12;
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "numeric",
      hour12: false,
    }).format(new Date(iso));
    const hr = parseInt(formatted, 10);
    return Number.isFinite(hr) ? hr % 24 : 12;
  } catch {
    return new Date(iso).getHours();
  }
}

function toVnWeekdayIndex(iso: string | null | undefined): number {
  const dateKey = toVnDateKey(iso);
  if (!dateKey) return 1;
  return new Date(`${dateKey}T12:00:00+07:00`).getDay();
}

function getVnOffsetDateKey(offsetDays = 0, baseMs = Date.now()): string {
  return new Date(baseMs + offsetDays * 86400000).toLocaleDateString(
    "en-CA",
    { timeZone: "Asia/Ho_Chi_Minh" }
  );
}

/**
 * Phân biệt hóa đơn bán theo đơn thuốc hay bán lẻ không kê đơn
 */
function isInvoiceSoldByPrescription(inv: InvoiceRecord): boolean {
  const rxItems = inv.prescription?.items ?? [];
  if (rxItems.length === 0) return false;
  return rxItems.some((item) => {
    const inst = (item.instruction ?? "").trim();
    const name = (item.medicineNameOnRx ?? "").trim();
    return !/^Mua lẻ/i.test(inst) && !name.includes("(Mua lẻ");
  });
}

function resolvePrimaryRole(user: AuthUser | null): RoleName {
  if (!user) return "QUAN_LY";
  if (user.roles.includes("QUAN_LY")) return "QUAN_LY";
  if (user.roles.includes("QUAN_LY_KHO")) return "QUAN_LY_KHO";
  return "BAN_THUOC";
}

export default function DashboardPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [revenueReport, setRevenueReport] = useState<RevenueReportData | null>(
    null
  );
  const [inventoryReport, setInventoryReport] =
    useState<InventoryReportData | null>(null);
  const [alerts, setAlerts] = useState<InventoryAlertsData | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [receipts, setReceipts] = useState<GoodsReceiptRecord[]>([]);
  const [stocktakes, setStocktakes] = useState<StocktakeRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);

  // Warehouse states
  const [warehouseAlertTab, setWarehouseAlertTab] = useState<
    "LOW_STOCK" | "NEAR_EXPIRY" | "EXPIRED"
  >("LOW_STOCK");
  const [warehouseChartMode, setWarehouseChartMode] = useState<
    "SELLABLE" | "TOTAL"
  >("SELLABLE");
  const [warehouseStockFilter, setWarehouseStockFilter] = useState<
    "ALL" | "LOW" | "OK"
  >("ALL");
  const [warehouseSortMode, setWarehouseSortMode] = useState<
    "LOW_FIRST" | "HIGH_FIRST" | "CODE"
  >("LOW_FIRST");
  const [warehouseSearch, setWarehouseSearch] = useState("");

  // Revenue chart unified filter mode (eliminates horizontal vs vertical time conflict)
  const [revenueViewMode, setRevenueViewMode] = useState<
    "TODAY_HOUR" | "LAST_7_DAYS" | "THIS_MONTH" | "BY_WEEKDAY"
  >("THIS_MONTH");
  const [topMetric, setTopMetric] = useState<"REVENUE" | "QUANTITY">("REVENUE");

  const dashboardRef = useRef<HTMLDivElement | null>(null);

  const activeRole = resolvePrimaryRole(user);
  const roleBanner = ROLE_BANNER_CONFIG[activeRole];

  const hasLoadedDashboardRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadDashboard = useCallback(async (silent = false) => {
    const currentUser = getStoredAuthUser();
    if (!currentUser || currentUser.id <= 0) {
      if (isMountedRef.current) {
        setLoading(false);
      }
      return;
    }

    if (!silent && !hasLoadedDashboardRef.current && isMountedRef.current) {
      setLoading(true);
    }
    if (isMountedRef.current) {
      setError(null);
    }
    try {
      if (isMountedRef.current) {
        setUser(currentUser);
      }
      const role = resolvePrimaryRole(currentUser);

      const isManager = role === "QUAN_LY";
      const isWarehouse = role === "QUAN_LY_KHO";
      const isPharmacist = role === "BAN_THUOC";

      const [
        revRes,
        invRes,
        alertRes,
        salesRes,
        grRes,
        stRes,
        medRes,
        custRes,
        supRes,
      ] = await Promise.all([
        isManager
          ? getRevenueReportApi().catch(() => null)
          : Promise.resolve(null),
        isManager || isWarehouse
          ? getInventoryReportApi().catch(() => null)
          : Promise.resolve(null),
        isManager || isWarehouse
          ? getInventoryAlertsApi().catch(() => null)
          : Promise.resolve(null),
        isManager || isPharmacist
          ? getSalesApi().catch(() => null)
          : Promise.resolve(null),
        isManager || isWarehouse
          ? getGoodsReceiptsApi().catch(() => null)
          : Promise.resolve(null),
        isManager || isWarehouse
          ? getStocktakesApi().catch(() => null)
          : Promise.resolve(null),
        getMedicinesApi(undefined, true).catch(() => null),
        isManager || isPharmacist
          ? getCustomersApi().catch(() => null)
          : Promise.resolve(null),
        isManager || isWarehouse
          ? getSuppliersApi().catch(() => null)
          : Promise.resolve(null),
      ]);

      if (!isMountedRef.current) return;
      if (revRes?.data) setRevenueReport(revRes.data);
      if (invRes?.data) setInventoryReport(invRes.data);
      if (alertRes?.data) setAlerts(alertRes.data);
      if (salesRes?.data) setInvoices(salesRes.data);
      if (grRes?.data) setReceipts(grRes.data);
      if (stRes?.data) setStocktakes(stRes.data);
      if (medRes?.data) setMedicines(medRes.data);
      if (custRes?.data) setCustomers(custRes.data);
      if (supRes?.data) setSuppliers(supRes.data);
      hasLoadedDashboardRef.current = true;
    } catch (err) {
      if (isMountedRef.current) {
        setError(
          err instanceof Error ? err.message : "Không thể tải dữ liệu tổng quan."
        );
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
    const handleUpdate = () => void loadDashboard(true);
    window.addEventListener("pharmacy-db-updated", handleUpdate);
    window.addEventListener("pharmacy-auth-updated", handleUpdate);
    return () => {
      window.removeEventListener("pharmacy-db-updated", handleUpdate);
      window.removeEventListener("pharmacy-auth-updated", handleUpdate);
    };
  }, [loadDashboard]);

  // ============================================================================
  // GSAP CHOREOGRAPHY
  // ============================================================================
  useGSAP(
    () => {
      if (!dashboardRef.current) return;

      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { reduceMotion } = context.conditions ?? {};
          if (reduceMotion || loading) return;

          const tl = gsap.timeline({
            defaults: { ease: "power3.out" },
          });

          tl.addLabel("start", 0)
            .fromTo(
              ".gsap-hero-banner",
              { y: 12, autoAlpha: 0, scale: 0.99 },
              {
                y: 0,
                autoAlpha: 1,
                scale: 1,
                duration: 0.55,
                overwrite: "auto",
                clearProps: "transform",
              },
              "start"
            )
            .fromTo(
              ".gsap-hero-img",
              { scale: 1.06 },
              {
                scale: 1,
                duration: 1.15,
                ease: "power3.out",
                overwrite: "auto",
              },
              "start"
            )
            .fromTo(
              ".gsap-kpi-card",
              { y: 16, autoAlpha: 0, scale: 0.985 },
              {
                y: 0,
                autoAlpha: 1,
                scale: 1,
                duration: 0.48,
                stagger: 0.055,
                overwrite: "auto",
                clearProps: "transform",
              },
              "start+=0.06"
            )
            .fromTo(
              ".gsap-panel-card",
              { y: 18, autoAlpha: 0 },
              {
                y: 0,
                autoAlpha: 1,
                duration: 0.52,
                stagger: 0.06,
                overwrite: "auto",
                clearProps: "transform",
              },
              "start+=0.14"
            );

          // Animate KPI Progress Strips
          gsap.fromTo(
            ".gsap-kpi-progress",
            { scaleX: 0 },
            {
              scaleX: 1,
              transformOrigin: "left center",
              duration: 0.65,
              stagger: 0.05,
              ease: "power3.out",
              overwrite: "auto",
              clearProps: "transform",
            }
          );

          // Animate Numeric Counters smoothly
          const root = dashboardRef.current;
          if (root) {
            const counters =
              root.querySelectorAll<HTMLElement>("[data-gsap-count]");
            counters.forEach((el) => {
              const targetVal = Number(el.dataset.gsapCount ?? 0);
              const suffix = el.dataset.gsapSuffix ?? "";
              const prefix = el.dataset.gsapPrefix ?? "";
              if (!Number.isFinite(targetVal)) return;

              const proxy = { val: 0 };
              gsap.to(proxy, {
                val: targetVal,
                duration: 0.75,
                ease: "power2.out",
                overwrite: "auto",
                onUpdate: () => {
                  el.textContent = `${prefix}${Math.round(
                    proxy.val
                  ).toLocaleString("vi-VN")}${suffix}`;
                },
              });
            });
          }
        }
      );
    },
    {
      dependencies: [
        loading,
        activeRole,
        medicines.length,
        inventoryReport?.rows.length,
      ],
      scope: dashboardRef,
    }
  );

  // Separate Chart & Bar Animation when filters/tabs change
  useGSAP(
    () => {
      if (loading) return;
      gsap.fromTo(
        ".gsap-chart-bar",
        { scaleY: 0 },
        {
          scaleY: 1,
          transformOrigin: "bottom center",
          duration: 0.42,
          stagger: 0.02,
          ease: "power3.out",
          overwrite: "auto",
          clearProps: "transform",
        }
      );
      gsap.fromTo(
        ".gsap-top-bar",
        { scaleX: 0 },
        {
          scaleX: 1,
          transformOrigin: "left center",
          duration: 0.46,
          stagger: 0.035,
          ease: "power3.out",
          overwrite: "auto",
          clearProps: "transform",
        }
      );
    },
    {
      dependencies: [
        loading,
        activeRole,
        revenueViewMode,
        warehouseChartMode,
        topMetric,
        warehouseAlertTab,
        medicines.length,
      ],
      scope: dashboardRef,
    }
  );

  const completedInvoices = useMemo(
    () => invoices.filter((i) => i.status === "HOAN_TAT"),
    [invoices]
  );

  const [nowMs] = useState(() => Date.now());

  const referenceAnchorMs = useMemo(() => {
    if (completedInvoices.length === 0) return nowMs;
    const currentMonthPrefix = getVnOffsetDateKey(0, nowMs).slice(0, 7);
    const hasCurrentMonthInvoice = completedInvoices.some((inv) =>
      toVnDateKey(inv.completedAt ?? inv.createdAt).startsWith(
        currentMonthPrefix
      )
    );
    if (hasCurrentMonthInvoice) return nowMs;

    let latestMs = 0;
    for (const inv of completedInvoices) {
      const ts = new Date(inv.completedAt ?? inv.createdAt).getTime();
      if (Number.isFinite(ts) && ts > latestMs) {
        latestMs = ts;
      }
    }
    return latestMs > 0 ? latestMs : nowMs;
  }, [completedInvoices, nowMs]);

  // ============================================================================
  // DỮ LIỆU BÁN HÀNG CA / NGÀY GIAO DỊCH GẦN NHẤT (Asia/Ho_Chi_Minh)
  // ============================================================================
  const todayStats = useMemo(() => {
    const todayKey = getVnOffsetDateKey(0, referenceAnchorMs);
    const todayInvs = completedInvoices.filter(
      (inv) => toVnDateKey(inv.completedAt ?? inv.createdAt) === todayKey
    );

    let todayRevenue = 0;
    let rxCount = 0;
    let rxRevenue = 0;
    let retailCount = 0;
    let retailRevenue = 0;

    for (const inv of todayInvs) {
      const amt = Number(inv.totalAmount || 0);
      todayRevenue += amt;
      if (isInvoiceSoldByPrescription(inv)) {
        rxCount += 1;
        rxRevenue += amt;
      } else {
        retailCount += 1;
        retailRevenue += amt;
      }
    }

    return {
      todayInvoiceCount: todayInvs.length,
      todayRevenue,
      rxCount,
      rxRevenue,
      retailCount,
      retailRevenue,
    };
  }, [completedInvoices, referenceAnchorMs]);

  // ============================================================================
  // BỘ LỌC BIỂU ĐỒ DOANH THU HỢP NHẤT (1 CHIỀU DUY NHẤT - KHÔNG XUNG ĐỘT NGANG/DỌC)
  // ============================================================================
  const revenueViewLabel = useMemo(() => {
    switch (revenueViewMode) {
      case "TODAY_HOUR":
        return "Theo khung giờ";
      case "LAST_7_DAYS":
        return "7 ngày qua";
      case "THIS_MONTH":
        return "Tháng này";
      case "BY_WEEKDAY":
        return "Theo thứ trong tuần";
    }
  }, [revenueViewMode]);

  const periodInvoices = useMemo(() => {
    const todayKey = getVnOffsetDateKey(0, referenceAnchorMs);
    const sevenDaysAgoKey = getVnOffsetDateKey(-6, referenceAnchorMs);
    const monthPrefix = todayKey.slice(0, 7);

    return completedInvoices.filter((inv) => {
      const dKey = toVnDateKey(inv.completedAt ?? inv.createdAt);
      if (revenueViewMode === "TODAY_HOUR") {
        return dKey === todayKey;
      }
      if (revenueViewMode === "LAST_7_DAYS") {
        return dKey >= sevenDaysAgoKey && dKey <= todayKey;
      }
      // THIS_MONTH hoặc BY_WEEKDAY: thống kê trên tập hóa đơn trong tháng
      return dKey.startsWith(monthPrefix);
    });
  }, [completedInvoices, revenueViewMode, referenceAnchorMs]);

  const periodRevenue = useMemo(
    () =>
      periodInvoices.reduce((s, inv) => s + Number(inv.totalAmount || 0), 0),
    [periodInvoices]
  );

  // Biểu đồ doanh thu tự động ánh xạ trục X chuẩn xác theo chế độ xem (revenueViewMode)
  const chartData = useMemo(() => {
    const todayKey = getVnOffsetDateKey(0, referenceAnchorMs);

    if (revenueViewMode === "TODAY_HOUR") {
      const hourBuckets = [
        { label: "08:00", hours: [6, 7, 8, 9], value: 0, count: 0 },
        { label: "10:00", hours: [10, 11], value: 0, count: 0 },
        { label: "12:00", hours: [12, 13], value: 0, count: 0 },
        { label: "14:00", hours: [14, 15], value: 0, count: 0 },
        { label: "16:00", hours: [16, 17], value: 0, count: 0 },
        { label: "18:00", hours: [18, 19], value: 0, count: 0 },
        { label: "20:00", hours: [20, 21, 22, 23], value: 0, count: 0 },
      ];
      for (const inv of periodInvoices) {
        const hr = toVnHour(inv.completedAt ?? inv.createdAt);
        const bucket =
          hourBuckets.find((b) => b.hours.includes(hr)) ?? hourBuckets[0];
        bucket.value += Number(inv.totalAmount || 0);
        bucket.count += 1;
      }
      return hourBuckets.map((b) => ({
        label: b.label,
        subLabel: `${b.count} đơn`,
        value: b.value,
      }));
    }

    if (revenueViewMode === "LAST_7_DAYS" || revenueViewMode === "THIS_MONTH") {
      const dailyMap = new Map<string, { revenue: number; count: number }>();
      for (const inv of periodInvoices) {
        const dayKey = toVnDateKey(inv.completedAt ?? inv.createdAt);
        const prev = dailyMap.get(dayKey) ?? { revenue: 0, count: 0 };
        prev.revenue += Number(inv.totalAmount || 0);
        prev.count += 1;
        dailyMap.set(dayKey, prev);
      }

      if (revenueViewMode === "LAST_7_DAYS") {
        const points: Array<{
          label: string;
          subLabel: string;
          value: number;
        }> = [];
        for (let offset = -6; offset <= 0; offset++) {
          const key = getVnOffsetDateKey(offset, referenceAnchorMs);
          const hit = dailyMap.get(key);
          points.push({
            label: `${key.slice(8, 10)}/${key.slice(5, 7)}`,
            subLabel: `${hit?.count ?? 0} đơn`,
            value: hit?.revenue ?? 0,
          });
        }
        return points;
      }

      const dateSet = new Set<string>(dailyMap.keys());
      const monthPrefix = todayKey.slice(0, 7);
      for (let offset = -6; offset <= 0; offset++) {
        const key = getVnOffsetDateKey(offset, referenceAnchorMs);
        if (key.startsWith(monthPrefix)) {
          dateSet.add(key);
        }
      }
      const sortedDates = Array.from(dateSet).sort();
      return sortedDates.map((key) => {
        const hit = dailyMap.get(key);
        return {
          label: `${key.slice(8, 10)}/${key.slice(5, 7)}`,
          subLabel: `${hit?.count ?? 0} đơn`,
          value: hit?.revenue ?? 0,
        };
      });
    }

    const weekdayNames = [
      "CN",
      "Thứ 2",
      "Thứ 3",
      "Thứ 4",
      "Thứ 5",
      "Thứ 6",
      "Thứ 7",
    ];
    const dayMap = weekdayNames.map((name) => ({
      label: name,
      value: 0,
      count: 0,
    }));
    for (const inv of periodInvoices) {
      const dayIdx = toVnWeekdayIndex(inv.completedAt ?? inv.createdAt);
      dayMap[dayIdx].value += Number(inv.totalAmount || 0);
      dayMap[dayIdx].count += 1;
    }
    const ordered = [...dayMap.slice(1), dayMap[0]];
    return ordered.map((d) => ({
      label: d.label,
      subLabel: `${d.count} đơn`,
      value: d.value,
    }));
  }, [periodInvoices, revenueViewMode, referenceAnchorMs]);

  const maxChartValue = useMemo(() => {
    const max = Math.max(0, ...chartData.map((d) => d.value));
    return max > 0 ? max : 100000;
  }, [chartData]);

  // Top thuốc bán chạy tính theo kỳ đang chọn (periodInvoices)
  const sortedTopProducts = useMemo(() => {
    const map = new Map<
      number,
      {
        medicineId: number;
        name: string;
        unit: string;
        quantitySold: number;
        revenue: number;
      }
    >();
    for (const inv of periodInvoices) {
      for (const it of inv.items || []) {
        const medId = it.medicine.id;
        const existing = map.get(medId) ?? {
          medicineId: medId,
          name: it.medicine.name,
          unit: it.medicine.unit,
          quantitySold: 0,
          revenue: 0,
        };
        existing.quantitySold += Number(it.quantity || 0);
        existing.revenue += Number(it.lineTotal || 0);
        map.set(medId, existing);
      }
    }
    const list = Array.from(map.values());
    if (topMetric === "REVENUE") {
      list.sort((a, b) => b.revenue - a.revenue);
    } else {
      list.sort((a, b) => b.quantitySold - a.quantitySold);
    }
    return list.slice(0, 8);
  }, [periodInvoices, topMetric]);

  const maxTopValue = useMemo(() => {
    if (sortedTopProducts.length === 0) return 1;
    if (topMetric === "REVENUE") {
      return Math.max(
        1,
        ...sortedTopProducts.map((item) => Number(item.revenue))
      );
    }
    return Math.max(1, ...sortedTopProducts.map((item) => item.quantitySold));
  }, [sortedTopProducts, topMetric]);

  const totalRevenue =
    Number(revenueReport?.totalRevenue ?? 0) ||
    completedInvoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
  const completedInvoicesCount =
    revenueReport?.completedInvoiceCount ?? completedInvoices.length;

  const lowStockCount =
    alerts?.lowStockMedicines.length ??
    inventoryReport?.rows.filter((r) => r.isLowStock).length ??
    0;
  const nearExpiryCount = alerts?.nearExpiryBatches.length ?? 0;
  const expiredCount = alerts?.expiredBatches.length ?? 0;

  const sellableMedicinesCount = useMemo(
    () => medicines.filter((m) => m.isActive && m.sellableStock > 0).length,
    [medicines]
  );

  const pendingStocktakes = useMemo(
    () => stocktakes.filter((s) => s.status === "CHO_DUYET"),
    [stocktakes]
  );

  const draftReceipts = useMemo(
    () => receipts.filter((r) => r.status === "NHAP"),
    [receipts]
  );
  const pendingApprovalMedicines = useMemo(
    () => medicines.filter((m) => Boolean(m.pendingStatusApproval)),
    [medicines]
  );
  const completedReceiptsCount = useMemo(
    () => receipts.filter((r) => r.status === "HOAN_TAT").length,
    [receipts]
  );
  const totalGoodsReceiptAmount = useMemo(
    () =>
      receipts
        .filter((r) => r.status === "HOAN_TAT")
        .reduce((sum, r) => sum + Number(r.totalAmount || 0), 0),
    [receipts]
  );

  // Map batchId -> actualQuantity từ phiếu kiểm kê mới nhất đang mở (hoặc vừa kiểm đếm)
  const stocktakeActualByBatchId = useMemo(() => {
    const map = new Map<number, number>();
    // Duyệt từ phiếu cũ đến mới để phiếu mới nhất ghi đè
    const openStocktakes = [...stocktakes]
      .filter((s) => s.status !== "DA_DUYET")
      .sort((a, b) => a.id - b.id);
    for (const st of openStocktakes) {
      for (const item of st.items ?? []) {
        map.set(item.batchId, item.actualQuantity);
      }
    }
    return map;
  }, [stocktakes]);

  const warehouseColumns = useMemo(() => {
    if (medicines.length > 0) {
      return medicines.map((m) => {
        let actualSellable = 0;
        let actualTotal = 0;
        for (const b of m.batches) {
          const effectiveQty = stocktakeActualByBatchId.has(b.id)
            ? (stocktakeActualByBatchId.get(b.id) ?? b.stockQuantity)
            : b.stockQuantity;
          actualTotal += effectiveQty;
          if (!b.isExpired) {
            actualSellable += effectiveQty;
          }
        }
        return {
          id: m.id,
          name: m.name,
          unit: m.unit,
          dosageForm: m.dosageForm ?? "Thuốc thành phẩm",
          sellableValue: actualSellable,
          totalValue: actualTotal,
          value:
            warehouseChartMode === "SELLABLE" ? actualSellable : actualTotal,
          threshold: m.warningThreshold,
          isLow: actualSellable <= m.warningThreshold,
        };
      });
    }
    const rows = inventoryReport?.rows ?? [];
    return rows.map((r) => ({
      id: r.medicineId,
      name: r.name,
      unit: r.unit,
      dosageForm: "Thuốc thành phẩm",
      sellableValue: r.sellableStock,
      totalValue: r.totalPhysicalStock,
      value:
        warehouseChartMode === "SELLABLE"
          ? r.sellableStock
          : r.totalPhysicalStock,
      threshold: r.warningThreshold,
      isLow: r.isLowStock,
    }));
  }, [medicines, inventoryReport, warehouseChartMode, stocktakeActualByBatchId]);

  const filteredWarehouseColumns = useMemo(() => {
    const q = warehouseSearch.trim().toLowerCase();
    const list = warehouseColumns.filter((col) => {
      if (warehouseStockFilter === "LOW" && !col.isLow) return false;
      if (warehouseStockFilter === "OK" && col.isLow) return false;
      if (!q) return true;
      const code = `th${String(col.id).padStart(4, "0")}`;
      return (
        col.name.toLowerCase().includes(q) ||
        code.includes(q) ||
        col.dosageForm.toLowerCase().includes(q)
      );
    });
    if (warehouseSortMode === "LOW_FIRST") {
      list.sort((a, b) => {
        if (a.isLow !== b.isLow) return a.isLow ? -1 : 1;
        return a.value - b.value || a.id - b.id;
      });
    } else if (warehouseSortMode === "HIGH_FIRST") {
      list.sort((a, b) => b.value - a.value || a.id - b.id);
    } else {
      list.sort((a, b) => a.id - b.id);
    }
    return list;
  }, [
    warehouseColumns,
    warehouseStockFilter,
    warehouseSortMode,
    warehouseSearch,
  ]);

  const maxWarehouseValue = useMemo(() => {
    if (warehouseColumns.length === 0) return 100;
    return Math.max(10, ...warehouseColumns.map((c) => c.value));
  }, [warehouseColumns]);

  const PLOT_HEIGHT = 196;

  const todayDisplayDate = useMemo(() => {
    try {
      return new Date().toLocaleDateString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return "";
    }
  }, []);

  const totalAlertCount = lowStockCount + nearExpiryCount + expiredCount;

  // Balanced 2-Column Pharmacy Hero Banner (Left: Identity, Real Data Summary & Quick Actions | Right: Live Shift Glass Card)
  const renderRoleHeroBanner = () => (
    <section className="gsap-hero-banner relative rounded-[22px] overflow-hidden mb-5 min-h-[208px] flex items-center bg-[#0f172a] border border-white/80 shadow-[0_18px_42px_-15px_rgba(15,23,42,0.16)]">
      {/* Pharmacy Space Photograph */}
      <img
        src={roleBanner.image}
        alt={roleBanner.title}
        style={{ willChange: "transform" }}
        className="gsap-hero-img absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
      />

      {/* Contrast-Optimized Soft Overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(102deg, rgba(15, 23, 42, 0.80) 0%, rgba(15, 23, 42, 0.52) 52%, rgba(15, 23, 42, 0.42) 100%)",
        }}
      />

      <div className="relative z-10 w-full p-5 sm:p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left Column: Brand Pill, Role Title, Operational Summary & Action Buttons */}
        <div className="flex flex-col gap-3.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1 rounded-full bg-white/18 backdrop-blur-md border border-white/30 text-white shadow-2xs">
              <BrandLogoMark size={24} />
              <span className="text-[12.5px] font-semibold tracking-tight">
                Nhà thuốc Minh Đức • TP. Hồ Chí Minh
              </span>
            </div>

            {todayDisplayDate && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/14 backdrop-blur-md border border-white/25 text-white/95 text-[12px] font-medium">
                <span className="material-symbols-outlined text-[15px] text-emerald-300">
                  calendar_today
                </span>
                Hôm nay, {todayDisplayDate}
              </span>
            )}
          </div>

          <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-white leading-snug m-0 drop-shadow-xs">
            {roleBanner.title}
          </h1>

          {/* Action Buttons Anchored Directly Under Left Column */}
          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
            {activeRole === "BAN_THUOC" && (
              <>
                <Link
                  href="/sales"
                  className="h-9.5 px-4 rounded-xl bg-[#086880] hover:bg-[#004860] text-white text-[13px] font-medium shadow-[0_8px_20px_-6px_rgba(37,99,235,0.65)] inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    point_of_sale
                  </span>
                  <span>Mở Quầy Bán Thuốc</span>
                </Link>
                <Link
                  href="/medicines"
                  className="h-9.5 px-3.5 rounded-xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    search
                  </span>
                  <span>Tra cứu thuốc &amp; giá bán</span>
                </Link>
                <Link
                  href="/invoices"
                  className="h-9.5 px-3.5 rounded-xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    receipt_long
                  </span>
                  <span>Lịch sử hóa đơn</span>
                </Link>
              </>
            )}

            {activeRole === "QUAN_LY_KHO" && (
              <>
                <Link
                  href="/goods-receipts?action=create"
                  className="h-9.5 px-4 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white text-[13px] font-medium shadow-[0_8px_20px_-6px_rgba(13,148,136,0.65)] inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    add_box
                  </span>
                  <span>Lập Phiếu Nhập Kho</span>
                </Link>
                <Link
                  href="/stocktakes?action=create"
                  className="h-9.5 px-3.5 rounded-xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    fact_check
                  </span>
                  <span>Kiểm kê kho dược</span>
                </Link>
                <Link
                  href="/inventory/alerts"
                  className="h-9.5 px-3.5 rounded-xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    notifications_active
                  </span>
                  <span>Cảnh báo tồn &amp; hạn dùng</span>
                </Link>
              </>
            )}

            {activeRole === "QUAN_LY" && (
              <>
                <Link
                  href="/reports"
                  className="h-9.5 px-4 rounded-xl bg-[#086880] hover:bg-[#004860] text-white text-[13px] font-medium shadow-[0_8px_20px_-6px_rgba(37,99,235,0.65)] inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    monitoring
                  </span>
                  <span>Báo cáo Doanh thu &amp; Kho</span>
                </Link>
                <Link
                  href="/stocktakes"
                  className="h-9.5 px-3.5 rounded-xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    task_alt
                  </span>
                  <span>
                    Chờ phê duyệt (
                    {draftReceipts.length +
                      pendingStocktakes.length +
                      pendingApprovalMedicines.length}
                    )
                  </span>
                </Link>
                <Link
                  href="/staff"
                  className="h-9.5 px-3.5 rounded-xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    badge
                  </span>
                  <span>Nhân sự &amp; Phân quyền</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Right Column: Balanced Glassmorphic Shift Status Card */}
        <div className="w-full lg:w-[356px] shrink-0 rounded-2xl bg-slate-900/45 backdrop-blur-xl border border-white/25 p-4 text-white shadow-[0_14px_34px_-10px_rgba(15,23,42,0.38)]">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/15">
            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-white/70">
                Nhân sự ca trực
              </div>
              <div className="text-[14.5px] font-semibold text-white mt-0.5">
                {user?.fullName ?? "Nhân viên"}
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/35 text-emerald-50 text-[11.5px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {roleBanner.label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 my-3">
            {activeRole === "BAN_THUOC" && (
              <>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Đơn đã bán</div>
                  <div className="text-[16px] font-bold text-white tabular-nums mt-0.5">
                    {completedInvoices.length}
                  </div>
                </div>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Thuốc sẵn bán</div>
                  <div className="text-[16px] font-bold text-emerald-300 tabular-nums mt-0.5">
                    {sellableMedicinesCount}
                  </div>
                </div>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Khách hàng</div>
                  <div className="text-[16px] font-bold text-white tabular-nums mt-0.5">
                    {customers.length}
                  </div>
                </div>
              </>
            )}

            {activeRole === "QUAN_LY_KHO" && (
              <>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Chờ duyệt</div>
                  <div className="text-[16px] font-bold text-emerald-300 tabular-nums mt-0.5">
                    {draftReceipts.length + pendingStocktakes.length}
                  </div>
                </div>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Sắp hết hàng</div>
                  <div className="text-[16px] font-bold text-white tabular-nums mt-0.5">
                    {lowStockCount}
                  </div>
                </div>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Cảnh báo lô</div>
                  <div className="text-[16px] font-bold text-amber-300 tabular-nums mt-0.5">
                    {totalAlertCount}
                  </div>
                </div>
              </>
            )}

            {activeRole === "QUAN_LY" && (
              <>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Đơn đã bán</div>
                  <div className="text-[16px] font-bold text-white tabular-nums mt-0.5">
                    {completedInvoicesCount}
                  </div>
                </div>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Chờ phê duyệt</div>
                  <div className="text-[16px] font-bold text-amber-300 tabular-nums mt-0.5">
                    {draftReceipts.length +
                      pendingStocktakes.length +
                      pendingApprovalMedicines.length}
                  </div>
                </div>
                <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2">
                  <div className="text-[11px] text-white/75">Cảnh báo kho</div>
                  <div className="text-[16px] font-bold text-rose-300 tabular-nums mt-0.5">
                    {totalAlertCount}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-between text-[11.5px] text-white/80">
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-emerald-300">
                location_on
              </span>
              TP. Hồ Chí Minh
            </span>
            <span className="font-medium text-white/95">
              Nhà thuốc Minh Đức
            </span>
          </div>
        </div>
      </div>
    </section>
  );

  // ============================================================================
  // ROLE 1: NHÂN VIÊN BÁN THUỐC (BAN_THUOC)
  // ============================================================================
  if (activeRole === "BAN_THUOC") {
    return (
      <div ref={dashboardRef} className="kv-page">
        {error && (
          <div className="mb-4 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#991b1b]">
            {error}
          </div>
        )}

        {renderRoleHeroBanner()}

        {/* STREAMLINED 12-COLUMN WORKSPACE: REVENUE CHART + TOP MEDICINES */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT 7 COLS: BIỂU ĐỒ DOANH THU */}
          <section className="lg:col-span-7 gsap-panel-card kv-card">
            <div className="px-5 py-3 border-b border-[#e8eaed] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[14px] font-semibold text-[#1c1e21] m-0">
                  Doanh thu bán hàng
                </h2>
                <span className="rounded-lg bg-[#e8f6f8] text-[#086880] px-2.5 py-0.5 text-[13px] font-bold tabular-nums">
                  {formatVnd(periodRevenue)}
                </span>
                <span className="rounded-md bg-[#f1f5f9] text-[#475569] px-2 py-0.5 text-[11.5px] font-medium tabular-nums">
                  {periodInvoices.length} đơn hoàn tất
                </span>
              </div>

              <div
                role="tablist"
                aria-label="Bộ lọc thời gian biểu đồ doanh thu"
                className="inline-flex items-center rounded-lg bg-[#f1f5f9] p-1 gap-0.5"
              >
                {(
                  [
                    { id: "TODAY_HOUR", label: "Theo khung giờ" },
                    { id: "LAST_7_DAYS", label: "7 ngày qua" },
                    { id: "THIS_MONTH", label: "Tháng này" },
                    { id: "BY_WEEKDAY", label: "Theo thứ" },
                  ] as const
                ).map((t) => {
                  const active = revenueViewMode === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setRevenueViewMode(t.id)}
                      className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                        active
                          ? "bg-white text-[#086880] font-semibold shadow-xs"
                          : "text-[#64748b] hover:text-[#0f172a]"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5">
              {periodInvoices.length === 0 && (
                <div className="mb-3 rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-[12px] text-[#64748b] flex items-center justify-between gap-2">
                  <span>
                    Chưa phát sinh hóa đơn hoàn tất trong kỳ{" "}
                    <strong className="text-[#334155]">
                      {revenueViewLabel}
                    </strong>
                    .
                  </span>
                  {revenueViewMode === "TODAY_HOUR" && (
                    <button
                      type="button"
                      onClick={() => setRevenueViewMode("LAST_7_DAYS")}
                      className="text-[#086880] font-semibold hover:underline cursor-pointer shrink-0"
                    >
                      Xem 7 ngày qua →
                    </button>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <div
                  className="flex flex-col justify-between text-right text-[11px] text-[#64748b] tabular-nums select-none shrink-0 w-14"
                  style={{ height: PLOT_HEIGHT }}
                >
                  <span>{formatCompactVnd(maxChartValue)}</span>
                  <span>{formatCompactVnd(maxChartValue * 0.75)}</span>
                  <span>{formatCompactVnd(maxChartValue * 0.5)}</span>
                  <span>{formatCompactVnd(maxChartValue * 0.25)}</span>
                  <span>0</span>
                </div>

                <div className="flex-1 min-w-0">
                  <div
                    className="relative border-b border-[#e2e8f0]"
                    style={{ height: PLOT_HEIGHT }}
                  >
                    {[0, 0.25, 0.5, 0.75].map((pct) => (
                      <div
                        key={pct}
                        className="absolute inset-x-0 border-t border-dashed border-[#f1f5f9]"
                        style={{ top: `${pct * 100}%` }}
                      />
                    ))}

                    <div className="relative z-10 h-full flex items-end justify-around gap-2 px-2">
                      {chartData.map((pt, idx) => {
                        const ratio =
                          maxChartValue > 0 ? pt.value / maxChartValue : 0;
                        const barPx =
                          pt.value > 0
                            ? Math.max(
                                16,
                                Math.round(ratio * (PLOT_HEIGHT - 28))
                              )
                            : 2;
                        return (
                          <div
                            key={`${pt.label}-${idx}`}
                            className="flex-1 flex flex-col items-center justify-end h-full group"
                          >
                            {pt.value > 0 && (
                              <div className="mb-1 text-[11px] font-semibold text-[#086880] tabular-nums whitespace-nowrap">
                                {formatCompactVnd(pt.value)}
                              </div>
                            )}
                            <div
                              title={`${pt.label}: ${formatVnd(pt.value)} (${pt.subLabel})`}
                              className={`gsap-chart-bar w-full max-w-[36px] rounded-t-md transition-opacity group-hover:opacity-90 ${
                                pt.value > 0
                                  ? "bg-gradient-to-t from-[#004860] to-[#086880]"
                                  : "bg-[#e2e8f0]"
                              }`}
                              style={{ height: `${barPx}px` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-start justify-around gap-2 px-2 pt-2">
                    {chartData.map((pt, idx) => (
                      <div
                        key={`lbl-${pt.label}-${idx}`}
                        className="flex-1 text-center min-w-0"
                      >
                        <div className="text-[11.5px] font-medium text-[#334155] truncate">
                          {pt.label}
                        </div>
                        <div className="text-[10.5px] text-[#64748b] truncate">
                          {pt.subLabel}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT 5 COLS: TOP THUỐC BÁN CHẠY */}
          <section className="lg:col-span-5 gsap-panel-card kv-card">
            <div className="px-5 py-3 border-b border-[#e8eaed] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-[#1c1e21] m-0">
                  Thuốc bán chạy tại quầy
                </h2>
                <span className="rounded-md bg-[#f1f5f9] text-[#64748b] px-2 py-0.5 text-[11px] font-medium">
                  {revenueViewLabel}
                </span>
              </div>

              <select
                aria-label="Tiêu chí xếp hạng thuốc bán chạy"
                value={topMetric}
                onChange={(e) =>
                  setTopMetric(e.target.value as "REVENUE" | "QUANTITY")
                }
                className="h-8 rounded-lg border border-[#dce3ec] bg-white px-2.5 text-[12.5px] font-medium text-[#1c1e21] focus:outline-none focus:border-[#086880]"
              >
                <option value="REVENUE">Theo doanh thu</option>
                <option value="QUANTITY">Theo số lượng</option>
              </select>
            </div>

            <div className="p-5">
              {sortedTopProducts.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#64748b]">
                  Chưa có dữ liệu thuốc bán ra trong kỳ này.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {sortedTopProducts.slice(0, 6).map((item, idx) => {
                    const metricVal =
                      topMetric === "REVENUE"
                        ? Number(item.revenue)
                        : item.quantitySold;
                    const widthPct = Math.max(
                      6,
                      Math.round((metricVal / maxTopValue) * 100)
                    );
                    return (
                      <div key={item.medicineId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-[13px]">
                          <div className="min-w-0 truncate flex items-center gap-2">
                            <span
                              className={`w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                idx < 3
                                  ? "bg-[#e8f6f8] text-[#086880]"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="font-medium text-[#0f172a] truncate">
                              {item.name}
                            </span>
                            <span className="text-[12px] text-[#64748b]">
                              ({item.unit})
                            </span>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 tabular-nums text-[12.5px]">
                            <span className="text-[#64748b]">
                              {item.quantitySold} {item.unit}
                            </span>
                            <span className="font-semibold text-[#0f172a] min-w-[85px] text-right">
                              {formatVnd(item.revenue)}
                            </span>
                          </div>
                        </div>

                        <div className="h-2 w-full rounded-full bg-[#f1f5f9] overflow-hidden">
                          <div
                            className="gsap-top-bar h-full rounded-full bg-gradient-to-r from-[#086880] to-[#38bdf8]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ============================================================================
  // ROLE 2: NHÂN VIÊN QUẢN LÝ KHO (QUAN_LY_KHO)
  // ============================================================================
  if (activeRole === "QUAN_LY_KHO") {
    return (
      <div ref={dashboardRef} className="kv-page">
        {error && (
          <div className="mb-4 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#991b1b]">
            {error}
          </div>
        )}

        {renderRoleHeroBanner()}

        {/* 3 HORIZONTAL SUMMARY CARDS */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
          <button
            type="button"
            onClick={() => setWarehouseAlertTab("LOW_STOCK")}
            className="gsap-kpi-card group w-full text-left bg-white rounded-2xl border border-[#e6ebf1] px-5 py-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] hover:border-[#fecdd3] hover:shadow-[0_8px_20px_-6px_rgba(225,29,72,0.12)] transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#fff1f2] text-[#e11d48] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]">
                  inventory_2
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#64748b] truncate">
                  Thuốc chạm mức tối thiểu
                </div>
                <div
                  data-gsap-count={lowStockCount}
                  data-gsap-suffix=" thuốc"
                  className="text-[24px] font-bold text-[#e11d48] tabular-nums leading-tight mt-0.5"
                >
                  {lowStockCount} thuốc
                </div>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-[#f8fafc] group-hover:bg-[#fff1f2] text-[#94a3b8] group-hover:text-[#e11d48] flex items-center justify-center shrink-0 transition-colors">
              <span className="material-symbols-outlined text-[18px]">
                chevron_right
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setWarehouseAlertTab("NEAR_EXPIRY")}
            className="gsap-kpi-card group w-full text-left bg-white rounded-2xl border border-[#e6ebf1] px-5 py-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] hover:border-[#fde68a] hover:shadow-[0_8px_20px_-6px_rgba(217,119,6,0.12)] transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#fffbeb] text-[#d97706] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]">
                  event_busy
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#64748b] truncate">
                  Lô sắp hết hạn &amp; quá hạn
                </div>
                <div
                  data-gsap-count={nearExpiryCount + expiredCount}
                  data-gsap-suffix=" lô"
                  className="text-[24px] font-bold text-[#d97706] tabular-nums leading-tight mt-0.5"
                >
                  {nearExpiryCount + expiredCount} lô
                </div>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-[#f8fafc] group-hover:bg-[#fffbeb] text-[#94a3b8] group-hover:text-[#d97706] flex items-center justify-center shrink-0 transition-colors">
              <span className="material-symbols-outlined text-[18px]">
                chevron_right
              </span>
            </div>
          </button>

          <Link
            href="/goods-receipts"
            className="gsap-kpi-card group w-full text-left bg-white rounded-2xl border border-[#e6ebf1] px-5 py-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] hover:border-[#b6e0ea] hover:shadow-[0_8px_20px_-6px_rgba(8,104,128,0.12)] transition-all flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#e8f6f8] text-[#086880] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]">
                  move_to_inbox
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#64748b] truncate">
                  Phiếu nhập chờ Quản lý duyệt
                </div>
                <div
                  data-gsap-count={draftReceipts.length}
                  data-gsap-suffix=" phiếu"
                  className="text-[24px] font-bold text-[#086880] tabular-nums leading-tight mt-0.5"
                >
                  {draftReceipts.length} phiếu
                </div>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-[#f8fafc] group-hover:bg-[#e8f6f8] text-[#94a3b8] group-hover:text-[#086880] flex items-center justify-center shrink-0 transition-colors">
              <span className="material-symbols-outlined text-[18px]">
                chevron_right
              </span>
            </div>
          </Link>
        </section>

        {/* STREAMLINED 12-COLUMN WAREHOUSE WORKSPACE: STOCK CHART + ALERTS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT 7 COLS: BIỂU ĐỒ TỒN KHO THEO THUỐC (DẠNG THANH NGANG HIỂN THỊ ĐẦY ĐỦ TÊN THUỐC) */}
          <div className="lg:col-span-7 gsap-panel-card kv-card overflow-hidden">
            <div className="px-5 py-3 border-b border-[#e8eaed] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-semibold text-[#1c1e21] m-0">
                  Biểu đồ Tồn kho theo thuốc
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#e8f6f8] text-[#086880] text-[11.5px] font-semibold tabular-nums">
                  {filteredWarehouseColumns.length}/{warehouseColumns.length} thuốc
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Lọc tình trạng tồn kho"
                  value={warehouseStockFilter}
                  onChange={(e) =>
                    setWarehouseStockFilter(
                      e.target.value as "ALL" | "LOW" | "OK"
                    )
                  }
                  className="h-8 rounded-lg border border-[#dce3ec] bg-white px-2.5 text-[12px] font-medium text-[#1c1e21]"
                >
                  <option value="ALL">
                    Tất cả ({warehouseColumns.length})
                  </option>
                  <option value="LOW">
                    Sắp hết / Cần nhập (
                    {warehouseColumns.filter((c) => c.isLow).length})
                  </option>
                  <option value="OK">
                    Đủ hàng (
                    {warehouseColumns.filter((c) => !c.isLow).length})
                  </option>
                </select>

                <select
                  aria-label="Sắp xếp biểu đồ tồn kho"
                  value={warehouseSortMode}
                  onChange={(e) =>
                    setWarehouseSortMode(
                      e.target.value as "LOW_FIRST" | "HIGH_FIRST" | "CODE"
                    )
                  }
                  className="h-8 rounded-lg border border-[#dce3ec] bg-white px-2.5 text-[12px] font-medium text-[#1c1e21]"
                >
                  <option value="LOW_FIRST">Sắp xếp: Cần nhập trước</option>
                  <option value="HIGH_FIRST">Sắp xếp: Tồn nhiều → ít</option>
                  <option value="CODE">Sắp xếp: Theo mã thuốc</option>
                </select>

                <select
                  aria-label="Chế độ xem biểu đồ tồn kho"
                  value={warehouseChartMode}
                  onChange={(e) =>
                    setWarehouseChartMode(
                      e.target.value as "SELLABLE" | "TOTAL"
                    )
                  }
                  className="h-8 rounded-lg border border-[#dce3ec] bg-white px-2.5 text-[12px] font-medium text-[#1c1e21]"
                >
                  <option value="SELLABLE">Còn hạn bán được</option>
                  <option value="TOTAL">Tổng tồn thực tế</option>
                </select>
              </div>
            </div>

            <div className="px-5 py-2.5 bg-[#f8fafc] border-b border-[#eef2f6] flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-[320px]">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#64748b] pointer-events-none">
                  search
                </span>
                <input
                  type="text"
                  value={warehouseSearch}
                  onChange={(e) => setWarehouseSearch(e.target.value)}
                  placeholder="Tìm nhanh tên thuốc, mã TH0001..."
                  className="w-full h-7.5 pl-8 pr-7 rounded-md border border-[#cbd5e1] bg-white text-[12px] text-[#0f172a] focus:outline-none focus:border-[#086880]"
                />
                {warehouseSearch && (
                  <button
                    type="button"
                    onClick={() => setWarehouseSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f172a]"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      close
                    </span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3 text-[11.5px] text-[#64748b]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#dc2626] inline-block" />
                  Chạm/dưới định mức
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#0d9488] inline-block" />
                  Đủ hàng an toàn
                </span>
              </div>
            </div>

            <div className="p-4 max-h-[380px] overflow-y-auto divide-y divide-[#f1f5f9]">
              {filteredWarehouseColumns.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#64748b]">
                  Không tìm thấy thuốc phù hợp bộ lọc.
                </div>
              ) : (
                filteredWarehouseColumns.map((col) => {
                  const codeStr = `TH${String(col.id).padStart(4, "0")}`;
                  const ratioToMax =
                    maxWarehouseValue > 0 ? col.value / maxWarehouseValue : 0;
                  const barPct =
                    col.value <= 0
                      ? 2
                      : Math.min(
                          100,
                          Math.max(8, Math.round(Math.sqrt(ratioToMax) * 100))
                        );
                  return (
                    <div
                      key={col.id}
                      className="py-2.5 first:pt-0 last:pb-0 hover:bg-[#f8fafc] px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="text-[11px] font-bold text-[#086880] bg-[#e8f6f8] px-1.5 py-0.5 rounded tabular-nums shrink-0">
                            {codeStr}
                          </span>
                          <Link
                            href={`/inventory?search=${encodeURIComponent(col.name)}`}
                            className="text-[13px] font-semibold text-[#0f172a] hover:text-[#086880] truncate"
                            title={col.name}
                          >
                            {col.name}
                          </Link>
                          <span className="hidden sm:inline-block text-[11px] text-[#64748b] bg-[#f1f5f9] px-1.5 py-0.5 rounded shrink-0">
                            {col.dosageForm}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span
                            className={`text-[13px] font-bold ${
                              col.isLow ? "text-[#dc2626]" : "text-[#0d9488]"
                            }`}
                          >
                            {col.value.toLocaleString("vi-VN")} {col.unit}
                          </span>
                          <span className="text-[11.5px] text-[#64748b]">
                            / Định mức {col.threshold} {col.unit}
                          </span>
                        </div>
                      </div>

                      <div className="w-full h-2.5 rounded-full bg-[#eef2f6] overflow-hidden">
                        <div
                          className={`gsap-top-bar h-full rounded-full ${
                            col.isLow
                              ? "bg-gradient-to-r from-[#dc2626] to-[#f87171]"
                              : "bg-gradient-to-r from-[#0d9488] to-[#2dd4bf]"
                          }`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT 5 COLS: CẢNH BÁO TỒN KHO & HẠN DÙNG */}
          <div className="lg:col-span-5 gsap-panel-card kv-card overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e8eaed] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setWarehouseAlertTab("LOW_STOCK")}
                  className={`pb-1 text-[12.5px] border-b-2 transition-colors cursor-pointer ${
                    warehouseAlertTab === "LOW_STOCK"
                      ? "border-[#086880] text-[#086880] font-semibold"
                      : "border-transparent text-[#64748b] hover:text-[#0f172a]"
                  }`}
                >
                  Sắp hết hàng ({lowStockCount})
                </button>
                <button
                  type="button"
                  onClick={() => setWarehouseAlertTab("NEAR_EXPIRY")}
                  className={`pb-1 text-[12.5px] border-b-2 transition-colors cursor-pointer ${
                    warehouseAlertTab === "NEAR_EXPIRY"
                      ? "border-[#086880] text-[#086880] font-semibold"
                      : "border-transparent text-[#64748b] hover:text-[#0f172a]"
                  }`}
                >
                  Sắp hết hạn ({nearExpiryCount})
                </button>
                <button
                  type="button"
                  onClick={() => setWarehouseAlertTab("EXPIRED")}
                  className={`pb-1 text-[12.5px] border-b-2 transition-colors cursor-pointer ${
                    warehouseAlertTab === "EXPIRED"
                      ? "border-[#086880] text-[#086880] font-semibold"
                      : "border-transparent text-[#64748b] hover:text-[#0f172a]"
                  }`}
                >
                  Đã hết hạn ({expiredCount})
                </button>
              </div>

              <Link
                href="/inventory/alerts"
                className="text-[12px] font-medium text-[#086880] hover:underline"
              >
                Chi tiết →
              </Link>
            </div>

            <div className="overflow-x-auto">
              {warehouseAlertTab === "LOW_STOCK" ? (
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>Tên thuốc</th>
                      <th className="text-right">Tồn khả dụng</th>
                      <th className="text-right">Ngưỡng</th>
                      <th className="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(alerts?.lowStockMedicines ?? []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-12 text-center text-[#64748b]"
                        >
                          Tất cả các loại thuốc đều còn đủ số lượng.
                        </td>
                      </tr>
                    ) : (
                      (alerts?.lowStockMedicines ?? []).map((item) => (
                        <tr key={item.id} className="kv-data-row">
                          <td className="font-semibold text-[#0f172a]">
                            {item.name}
                          </td>
                          <td className="text-right font-bold text-[#dc2626] tabular-nums">
                            {item.sellableStock} {item.unit}
                          </td>
                          <td className="text-right text-[#64748b] tabular-nums">
                            {item.warningThreshold} {item.unit}
                          </td>
                          <td className="text-right">
                            <Link
                              href={`/goods-receipts?action=create&medicineId=${item.id}`}
                              className="kv-btn kv-btn-primary !h-7 !px-2.5 !text-[11.5px]"
                            >
                              Nhập hàng
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : warehouseAlertTab === "NEAR_EXPIRY" ? (
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>Số lô</th>
                      <th>Tên thuốc</th>
                      <th>Hạn dùng</th>
                      <th className="text-right">Còn lại</th>
                      <th className="text-right">Tồn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(alerts?.nearExpiryBatches ?? []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-12 text-center text-[#64748b]"
                        >
                          Không có lô thuốc nào sắp hết hạn.
                        </td>
                      </tr>
                    ) : (
                      (alerts?.nearExpiryBatches ?? []).map((b) => (
                        <tr key={b.id} className="kv-data-row">
                          <td className="font-semibold text-[#086880] tabular-nums">
                            {b.batchNumber}
                          </td>
                          <td className="font-medium text-[#0f172a]">
                            {b.medicineName}
                          </td>
                          <td className="tabular-nums">
                            {formatDateVn(b.expiryDate)}
                          </td>
                          <td className="text-right">
                            <span className="kv-badge kv-badge-warning tabular-nums">
                              {b.daysUntilExpiry} ngày
                            </span>
                          </td>
                          <td className="text-right font-semibold tabular-nums">
                            {b.stockQuantity} {b.unit}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>Số lô</th>
                      <th>Tên thuốc</th>
                      <th>Hạn dùng</th>
                      <th className="text-right">Tình trạng</th>
                      <th className="text-right">Số lượng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(alerts?.expiredBatches ?? []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-12 text-center text-[#64748b]"
                        >
                          Không có lô thuốc quá hạn trong kho.
                        </td>
                      </tr>
                    ) : (
                      (alerts?.expiredBatches ?? []).map((b) => (
                        <tr key={b.id} className="kv-data-row">
                          <td className="font-semibold text-[#dc2626] tabular-nums">
                            {b.batchNumber}
                          </td>
                          <td className="font-medium text-[#0f172a]">
                            {b.medicineName}
                          </td>
                          <td className="tabular-nums">
                            {formatDateVn(b.expiryDate)}
                          </td>
                          <td className="text-right">
                            <span className="kv-badge kv-badge-danger">
                              Quá {Math.abs(b.daysUntilExpiry)} ngày
                            </span>
                          </td>
                          <td className="text-right font-semibold tabular-nums">
                            {b.stockQuantity} {b.unit}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // ROLE 3: QUẢN LÝ NHÀ THUỐC MINH ĐỨC (QUAN_LY)
  // ============================================================================
  return (
    <div ref={dashboardRef} className="kv-page">
      {error && (
        <div className="mb-4 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#991b1b]">
          {error}
        </div>
      )}

      {renderRoleHeroBanner()}

      {/* 3 FOCUSED OPERATIONAL KPI CARDS FOR MANAGER */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
        {/* KPI 1: TỔNG DOANH THU BÁN HÀNG */}
        <div className="gsap-kpi-card rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/85 p-5 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.07)] hover:-translate-y-0.5 transition-all">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[12.5px] font-medium text-[#64748b]">
                Tổng doanh thu bán hàng
              </span>
              <div
                data-gsap-count={totalRevenue}
                data-gsap-suffix=" ₫"
                className="text-[23px] font-bold text-[#086880] tabular-nums mt-1"
              >
                {formatVnd(totalRevenue)}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-[#086880] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[21px]">
                trending_up
              </span>
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-between text-[12px] text-[#64748b] pt-2.5 border-t border-slate-100">
            <span>{completedInvoicesCount} hóa đơn hoàn tất</span>
            <Link
              href="/reports"
              className="font-semibold text-[#086880] hover:underline"
            >
              Xem báo cáo →
            </Link>
          </div>
        </div>

        {/* KPI 2: YÊU CẦU CHỜ PHÊ DUYỆT */}
        <div className="gsap-kpi-card rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/85 p-5 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.07)] hover:-translate-y-0.5 transition-all">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[12.5px] font-medium text-[#64748b]">
                Chờ Quản lý phê duyệt
              </span>
              <div
                data-gsap-count={
                  draftReceipts.length +
                  pendingStocktakes.length +
                  pendingApprovalMedicines.length
                }
                data-gsap-suffix=" yêu cầu"
                className="text-[23px] font-bold text-[#d97706] tabular-nums mt-1"
              >
                {draftReceipts.length +
                  pendingStocktakes.length +
                  pendingApprovalMedicines.length}{" "}
                yêu cầu
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-[#d97706] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[21px]">
                fact_check
              </span>
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-between text-[12px] text-[#64748b] pt-2.5 border-t border-slate-100">
            <span>
              {draftReceipts.length} nhập kho • {pendingStocktakes.length} kiểm
              kê • {pendingApprovalMedicines.length} thuốc
            </span>
            <Link
              href="/goods-receipts"
              className="font-semibold text-[#086880] hover:underline shrink-0"
            >
              Duyệt ngay →
            </Link>
          </div>
        </div>

        {/* KPI 3: CẢNH BÁO TỒN KHO & HẠN DÙNG */}
        <div className="gsap-kpi-card rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/85 p-5 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.07)] hover:-translate-y-0.5 transition-all">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[12.5px] font-medium text-[#64748b]">
                Cảnh báo tồn &amp; hạn dùng
              </span>
              <div
                data-gsap-count={lowStockCount + nearExpiryCount + expiredCount}
                data-gsap-suffix=" mục"
                className="text-[23px] font-bold text-[#dc2626] tabular-nums mt-1"
              >
                {lowStockCount + nearExpiryCount + expiredCount} mục
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 text-[#dc2626] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[21px]">
                notifications_active
              </span>
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-between text-[12px] text-[#64748b] pt-2.5 border-t border-slate-100">
            <span>
              {lowStockCount} sắp hết • {nearExpiryCount + expiredCount} lô hạn
              dùng
            </span>
            <Link
              href="/inventory/alerts"
              className="font-semibold text-[#086880] hover:underline shrink-0"
            >
              Xem cảnh báo →
            </Link>
          </div>
        </div>
      </section>

      {/* HÀNG ĐỢI CẦN QUẢN LÝ PHÊ DUYỆT (NHẬP KHO LÔ MỚI / KIỂM KÊ / THUỐC) */}
      {(draftReceipts.length > 0 ||
        pendingStocktakes.length > 0 ||
        pendingApprovalMedicines.length > 0) && (
        <section className="gsap-panel-card kv-card mb-5 border-[#fde68a] bg-[#fffdf7]">
          <div className="px-5 py-3 border-b border-[#fde68a]/70 flex flex-wrap items-center justify-between gap-2 bg-[#fffbeb]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#d97706]">
                pending_actions
              </span>
              <h2 className="text-[14px] font-bold text-[#92400e] m-0">
                Yêu cầu từ Kho đang chờ Quản lý phê duyệt
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] border border-[#fde68a] text-[11.5px] font-bold tabular-nums">
                {draftReceipts.length +
                  pendingStocktakes.length +
                  pendingApprovalMedicines.length}{" "}
                yêu cầu
              </span>
            </div>
            <div className="flex items-center gap-3 text-[12px] font-semibold">
              {draftReceipts.length > 0 && (
                <Link
                  href="/goods-receipts"
                  className="text-[#086880] hover:underline"
                >
                  Phiếu nhập kho ({draftReceipts.length}) →
                </Link>
              )}
              {pendingStocktakes.length > 0 && (
                <Link
                  href="/stocktakes"
                  className="text-[#086880] hover:underline"
                >
                  Kiểm kê kho ({pendingStocktakes.length}) →
                </Link>
              )}
              {pendingApprovalMedicines.length > 0 && (
                <Link
                  href="/medicines"
                  className="text-[#086880] hover:underline"
                >
                  Danh mục thuốc ({pendingApprovalMedicines.length}) →
                </Link>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#f1f5f9] bg-white">
            {draftReceipts.map((gr) => (
              <div
                key={`pending-gr-${gr.id}`}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#f8fafc]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-[#e8f6f8] text-[#086880] font-mono text-[12px] font-bold">
                    PN{String(gr.id).padStart(4, "0")}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#0f172a]">
                      Nhập lô mới từ {gr.supplier.name} ({gr.items.length} lô
                      thuốc)
                    </div>
                    <div className="text-[12px] text-[#64748b]">
                      Người lập: {gr.staff.fullName} · Tổng giá trị:{" "}
                      <strong className="text-[#086880]">
                        {formatVnd(gr.totalAmount)}
                      </strong>
                    </div>
                  </div>
                </div>
                <Link
                  href={`/goods-receipts/${gr.id}`}
                  className="kv-btn kv-btn-primary !h-8 !px-3 !text-[12px]"
                >
                  Xem &amp; Phê duyệt nhập kho
                </Link>
              </div>
            ))}

            {pendingStocktakes.map((st) => (
              <div
                key={`pending-st-${st.id}`}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#f8fafc]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-[#fef3c7] text-[#b45309] font-mono text-[12px] font-bold">
                    KK{String(st.id).padStart(4, "0")}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#0f172a]">
                      Phiếu kiểm kê kho chờ duyệt ({st.items.length} lô thuốc)
                    </div>
                    <div className="text-[12px] text-[#64748b]">
                      Người kiểm: {st.creator.fullName}
                    </div>
                  </div>
                </div>
                <Link
                  href={`/stocktakes/${st.id}`}
                  className="kv-btn kv-btn-primary !h-8 !px-3 !text-[12px]"
                >
                  Xem &amp; Duyệt kiểm kê
                </Link>
              </div>
            ))}

            {pendingApprovalMedicines.map((med) => (
              <div
                key={`pending-med-${med.id}`}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#f8fafc]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-[#fffbeb] text-[#b45309] font-mono text-[12px] font-bold">
                    TH{String(med.id).padStart(4, "0")}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#0f172a]">
                      {med.pendingStatusApproval?.targetIsActive
                        ? `Đề xuất mở bán thuốc: ${med.name}`
                        : `Đề xuất ngừng kinh doanh: ${med.name}`}
                    </div>
                    <div className="text-[12px] text-[#64748b]">
                      Người đề xuất:{" "}
                      {med.pendingStatusApproval?.requestedByName ??
                        "Quản lý kho"}{" "}
                      · Giá bán lẻ: {formatVnd(med.price)}/{med.unit}
                    </div>
                  </div>
                </div>
                <Link
                  href={`/medicines/${med.id}`}
                  className="kv-btn kv-btn-primary !h-8 !px-3 !text-[12px]"
                >
                  Xem &amp; Phê duyệt thuốc
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* STREAMLINED 12-COLUMN MANAGER LAYOUT: REVENUE CHART + TOP MEDICINES & ALERTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT 7 COLS: BIỂU ĐỒ DOANH THU */}
        <section className="lg:col-span-7 gsap-panel-card kv-card">
          <div className="px-5 py-3 border-b border-[#e8eaed] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[14px] font-semibold text-[#1c1e21] m-0">
                Doanh thu Nhà thuốc Minh Đức
              </h2>
              <span className="rounded-lg bg-[#e8f6f8] text-[#086880] px-2.5 py-0.5 text-[13px] font-bold tabular-nums">
                {formatVnd(periodRevenue)}
              </span>
              <span className="rounded-md bg-[#f1f5f9] text-[#475569] px-2 py-0.5 text-[11.5px] font-medium tabular-nums">
                {periodInvoices.length} đơn hoàn tất
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Bộ lọc thời gian biểu đồ doanh thu"
              className="inline-flex items-center rounded-lg bg-[#f1f5f9] p-1 gap-0.5"
            >
              {(
                [
                  { id: "TODAY_HOUR", label: "Theo khung giờ" },
                  { id: "LAST_7_DAYS", label: "7 ngày qua" },
                  { id: "THIS_MONTH", label: "Tháng này" },
                  { id: "BY_WEEKDAY", label: "Theo thứ" },
                ] as const
              ).map((t) => {
                const active = revenueViewMode === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRevenueViewMode(t.id)}
                    className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                      active
                        ? "bg-white text-[#086880] font-semibold shadow-xs"
                        : "text-[#64748b] hover:text-[#0f172a]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5">
            {periodInvoices.length === 0 && (
              <div className="mb-3 rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-[12px] text-[#64748b] flex items-center justify-between gap-2">
                <span>
                  Chưa phát sinh hóa đơn hoàn tất trong kỳ{" "}
                  <strong className="text-[#334155]">
                    {revenueViewLabel}
                  </strong>
                  .
                </span>
                {revenueViewMode === "TODAY_HOUR" && (
                  <button
                    type="button"
                    onClick={() => setRevenueViewMode("LAST_7_DAYS")}
                    className="text-[#086880] font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    Xem 7 ngày qua →
                  </button>
                )}
              </div>
            )}

            <div className="flex gap-3">
              <div
                className="flex flex-col justify-between text-right text-[11px] text-[#64748b] tabular-nums select-none shrink-0 w-14"
                style={{ height: PLOT_HEIGHT }}
              >
                <span>{formatCompactVnd(maxChartValue)}</span>
                <span>{formatCompactVnd(maxChartValue * 0.75)}</span>
                <span>{formatCompactVnd(maxChartValue * 0.5)}</span>
                <span>{formatCompactVnd(maxChartValue * 0.25)}</span>
                <span>0</span>
              </div>

              <div className="flex-1 min-w-0">
                <div
                  className="relative border-b border-[#e2e8f0]"
                  style={{ height: PLOT_HEIGHT }}
                >
                  {[0, 0.25, 0.5, 0.75].map((pct) => (
                    <div
                      key={pct}
                      className="absolute inset-x-0 border-t border-dashed border-[#f1f5f9]"
                      style={{ top: `${pct * 100}%` }}
                    />
                  ))}

                  <div className="relative z-10 h-full flex items-end justify-around gap-2 px-2">
                    {chartData.map((pt, idx) => {
                      const ratio =
                        maxChartValue > 0 ? pt.value / maxChartValue : 0;
                      const barPx =
                        pt.value > 0
                          ? Math.max(
                              16,
                              Math.round(ratio * (PLOT_HEIGHT - 28))
                            )
                          : 2;
                      return (
                        <div
                          key={`${pt.label}-${idx}`}
                          className="flex-1 flex flex-col items-center justify-end h-full group"
                        >
                          {pt.value > 0 && (
                            <div className="mb-1 text-[11px] font-semibold text-[#086880] tabular-nums whitespace-nowrap">
                              {formatCompactVnd(pt.value)}
                            </div>
                          )}
                          <div
                            title={`${pt.label}: ${formatVnd(pt.value)} (${pt.subLabel})`}
                            className={`gsap-chart-bar w-full max-w-[36px] rounded-t-md transition-opacity group-hover:opacity-90 ${
                              pt.value > 0
                                ? "bg-gradient-to-t from-[#004860] to-[#086880]"
                                : "bg-[#e2e8f0]"
                            }`}
                            style={{ height: `${barPx}px` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-start justify-around gap-2 px-2 pt-2">
                  {chartData.map((pt, idx) => (
                    <div
                      key={`m-lbl-${pt.label}-${idx}`}
                      className="flex-1 text-center min-w-0"
                    >
                      <div className="text-[11.5px] font-medium text-[#334155] truncate">
                        {pt.label}
                      </div>
                      <div className="text-[10.5px] text-[#64748b] truncate">
                        {pt.subLabel}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT 5 COLS: TOP THUỐC BÁN CHẠY & AN TOÀN KHO */}
        <aside className="lg:col-span-5 space-y-4">
          {/* TOP THUỐC BÁN CHẠY */}
          <section className="gsap-panel-card kv-card">
            <div className="px-5 py-3 border-b border-[#e8eaed] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-[#1c1e21] m-0">
                  Thuốc bán chạy
                </h2>
                <span className="rounded-md bg-[#f1f5f9] text-[#64748b] px-2 py-0.5 text-[11px] font-medium">
                  {revenueViewLabel}
                </span>
              </div>

              <select
                aria-label="Tiêu chí xếp hạng thuốc bán chạy"
                value={topMetric}
                onChange={(e) =>
                  setTopMetric(e.target.value as "REVENUE" | "QUANTITY")
                }
                className="h-8 rounded-lg border border-[#dce3ec] bg-white px-2.5 text-[12.5px] font-medium text-[#1c1e21] focus:outline-none focus:border-[#086880]"
              >
                <option value="REVENUE">Theo doanh thu</option>
                <option value="QUANTITY">Theo số lượng</option>
              </select>
            </div>

            <div className="p-4">
              {sortedTopProducts.length === 0 ? (
                <div className="py-6 text-center text-[13px] text-[#64748b]">
                  Chưa có dữ liệu thuốc bán ra trong kỳ này.
                </div>
              ) : (
                <div className="space-y-3">
                  {sortedTopProducts.slice(0, 5).map((item, idx) => {
                    const metricVal =
                      topMetric === "REVENUE"
                        ? Number(item.revenue)
                        : item.quantitySold;
                    const widthPct = Math.max(
                      6,
                      Math.round((metricVal / maxTopValue) * 100)
                    );
                    return (
                      <div key={item.medicineId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-[13px]">
                          <div className="min-w-0 truncate flex items-center gap-2">
                            <span
                              className={`w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                idx < 3
                                  ? "bg-[#e8f6f8] text-[#086880]"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="font-medium text-[#0f172a] truncate">
                              {item.name}
                            </span>
                            <span className="text-[12px] text-[#64748b]">
                              ({item.unit})
                            </span>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 tabular-nums text-[12.5px]">
                            <span className="text-[#64748b]">
                              {item.quantitySold} {item.unit}
                            </span>
                            <span className="font-semibold text-[#0f172a] min-w-[85px] text-right">
                              {formatVnd(item.revenue)}
                            </span>
                          </div>
                        </div>

                        <div className="h-2 w-full rounded-full bg-[#f1f5f9] overflow-hidden">
                          <div
                            className="gsap-top-bar h-full rounded-full bg-gradient-to-r from-[#086880] to-[#0d9488]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* CẢNH BÁO KHO (Tóm tắt nhanh cho Quản lý) */}
          <section className="gsap-panel-card kv-card">
            <div className="px-4 py-3 border-b border-[#e8eaed] flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold text-[#1c1e21] m-0">
                An toàn tồn kho &amp; hạn dùng
              </h2>
              <Link
                href="/inventory/alerts"
                className="text-[12px] font-medium text-[#086880] hover:underline"
              >
                Thiết lập ngưỡng →
              </Link>
            </div>
            <div className="grid grid-cols-3 divide-x divide-[#f1f5f9] text-[12.5px]">
              <Link
                href="/inventory/alerts"
                className="p-3.5 flex flex-col items-start gap-1 hover:bg-slate-50 transition-colors"
              >
                <span className="text-[#64748b] text-[11.5px]">
                  Sắp hết hàng
                </span>
                <strong className="text-[16px] text-[#dc2626] tabular-nums">
                  {lowStockCount} thuốc
                </strong>
              </Link>
              <Link
                href="/inventory/alerts"
                className="p-3.5 flex flex-col items-start gap-1 hover:bg-slate-50 transition-colors"
              >
                <span className="text-[#64748b] text-[11.5px]">
                  Sắp hết hạn
                </span>
                <strong className="text-[16px] text-[#d97706] tabular-nums">
                  {nearExpiryCount} lô
                </strong>
              </Link>
              <Link
                href="/inventory/alerts"
                className="p-3.5 flex flex-col items-start gap-1 hover:bg-slate-50 transition-colors"
              >
                <span className="text-[#64748b] text-[11.5px]">
                  Đã quá hạn
                </span>
                <strong className="text-[16px] text-[#dc2626] tabular-nums">
                  {expiredCount} lô
                </strong>
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
