"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  navigationItems,
  canAccessRoute,
  getDefaultRouteForRoles,
  hasAnyRole,
} from "@/lib/navigation";
import {
  getMeApi,
  getStoredAuthUserOrNull,
  getMedicinesApi,
  getInventoryAlertsApi,
  getStocktakesApi,
  getGoodsReceiptsApi,
  getSalesApi,
  getRealtimeStreamUrl,
  getRecentRealtimeEventsApi,
  getLastLocalMutationTs,
  clearApiGetCache,
  logoutApi,
  type AuthUser,
  type RoleName,
  type RealtimeEventPayload,
} from "@/lib/api-client";
import { BrandLogoMark } from "@/components/brand-logo";
import { notify } from "@/lib/notify";

gsap.registerPlugin(useGSAP);

const ROLE_LABELS: Record<RoleName, string> = {
  BAN_THUOC: "Bán thuốc",
  QUAN_LY_KHO: "Quản lý kho",
  QUAN_LY: "Quản lý",
};

interface KvMenuGroup {
  id: string;
  label: string;
  icon: string;
  href?: string;
  allowedRoles: readonly RoleName[];
  children?: ReadonlyArray<{
    href: string;
    label: string;
    icon: string;
    allowedRoles: readonly RoleName[];
  }>;
}

const KV_MENU_GROUPS: ReadonlyArray<KvMenuGroup> = [
  {
    id: "overview",
    label: "Tổng quan",
    icon: "space_dashboard",
    href: "/",
    allowedRoles: ["QUAN_LY", "QUAN_LY_KHO", "BAN_THUOC"],
  },
  {
    id: "products",
    label: "Hàng hóa",
    icon: "inventory_2",
    allowedRoles: ["QUAN_LY", "QUAN_LY_KHO", "BAN_THUOC"],
    children: [
      {
        href: "/medicines",
        label: "Danh mục thuốc",
        icon: "medication",
        allowedRoles: ["QUAN_LY", "QUAN_LY_KHO", "BAN_THUOC"],
      },
      {
        href: "/inventory",
        label: "Tồn kho & Lô hạn dùng",
        icon: "layers",
        allowedRoles: ["QUAN_LY_KHO", "QUAN_LY"],
      },
      {
        href: "/stocktakes",
        label: "Kiểm kho",
        icon: "fact_check",
        allowedRoles: ["QUAN_LY_KHO", "QUAN_LY"],
      },
      {
        href: "/inventory/alerts",
        label: "Cảnh báo tồn & hạn dùng",
        icon: "notifications_active",
        allowedRoles: ["QUAN_LY_KHO", "QUAN_LY"],
      },
    ],
  },
  {
    id: "transactions",
    label: "Giao dịch",
    icon: "receipt_long",
    allowedRoles: ["QUAN_LY", "QUAN_LY_KHO", "BAN_THUOC"],
    children: [
      {
        href: "/invoices",
        label: "Lịch sử đơn hàng",
        icon: "receipt_long",
        allowedRoles: ["BAN_THUOC", "QUAN_LY"],
      },
      {
        href: "/goods-receipts",
        label: "Phiếu nhập kho",
        icon: "move_to_inbox",
        allowedRoles: ["QUAN_LY_KHO", "QUAN_LY"],
      },
    ],
  },
  {
    id: "partners",
    label: "Đối tác",
    icon: "group",
    allowedRoles: ["QUAN_LY", "QUAN_LY_KHO", "BAN_THUOC"],
    children: [
      {
        href: "/customers",
        label: "Khách hàng",
        icon: "person",
        allowedRoles: ["BAN_THUOC", "QUAN_LY"],
      },
      {
        href: "/suppliers",
        label: "Nhà cung cấp",
        icon: "local_shipping",
        allowedRoles: ["QUAN_LY", "QUAN_LY_KHO"],
      },
    ],
  },
  {
    id: "staff",
    label: "Nhân viên",
    icon: "badge",
    href: "/staff",
    allowedRoles: ["QUAN_LY"],
  },
  {
    id: "reports",
    label: "Báo cáo",
    icon: "bar_chart",
    href: "/reports",
    allowedRoles: ["QUAN_LY"],
  },
];

interface AppNotificationItem {
  id: string;
  category: "TASK" | "EXPIRY" | "STOCK" | "SALE";
  tone: "danger" | "warning" | "primary" | "success";
  icon: string;
  title: string;
  desc: string;
  timeLabel: string;
  sortTimestamp: number;
  href: string;
}

const READ_NOTIFICATIONS_STORAGE_KEY = "pharmacy_read_notifications_v1";

function getReadNotificationsKey(userId?: number | null): string {
  const uid = userId ?? getStoredAuthUserOrNull()?.id ?? "anon";
  return `${READ_NOTIFICATIONS_STORAGE_KEY}_u${uid}`;
}

function loadReadNotificationIds(userId?: number | null): Set<string> {
  if (typeof window === "undefined") return new Set();
  const merged = new Set<string>();
  try {
    const keys = [
      getReadNotificationsKey(userId),
      READ_NOTIFICATIONS_STORAGE_KEY,
    ];
    for (const key of keys) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (typeof item === "string") merged.add(item);
        }
      }
    }
  } catch {
    // ignore
  }
  return merged;
}

function saveReadNotificationIds(ids: Set<string>, userId?: number | null) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(Array.from(ids));
    window.localStorage.setItem(getReadNotificationsKey(userId), serialized);
    window.localStorage.setItem(READ_NOTIFICATIONS_STORAGE_KEY, serialized);
  } catch {
    // ignore
  }
}

function formatShortDate(iso: string): string {
  if (!iso) return "";
  const d = iso.slice(0, 10).split("-");
  if (d.length !== 3) return iso;
  return `${d[2]}/${d[1]}/${d[0]}`;
}

function formatDateTimeShort(iso: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });
  } catch {
    return formatShortDate(iso);
  }
}

function formatVnd(value: string | number): string {
  const num = typeof value === "number" ? value : Number(value || 0);
  return `${Math.round(num).toLocaleString("vi-VN")} ₫`;
}

function shouldShowRealtimeEventInBell(
  evt: RealtimeEventPayload,
  roles?: RoleName[]
): boolean {
  // Không đẩy các thao tác phụ (như tạo/sửa khách hàng tại quầy, sửa hồ sơ cá nhân,
  // hoặc bước tạo/cập nhật đơn nháp tạm thời) vào Chuông thông báo để tránh rác thông báo.
  if (
    evt.domain === "CUSTOMERS" ||
    evt.domain === "PROFILE" ||
    evt.action === "CREATE_SALE" ||
    evt.action === "UPDATE_SALE"
  ) {
    return false;
  }

  const activeRoles = roles ?? getStoredAuthUserOrNull()?.roles ?? [];
  if (activeRoles.length === 0) return false;

  const isManager = activeRoles.includes("QUAN_LY");
  const isWarehouse = activeRoles.includes("QUAN_LY_KHO");
  const isSeller = activeRoles.includes("BAN_THUOC");

  // 1. Nghiệp vụ Kho (Nhập kho, Kiểm kê kho, Nhà cung cấp): CHỈ gửi cho Quản lý và Quản lý kho (KHÔNG gửi cho Dược sĩ bán thuốc)
  if (
    evt.domain === "GOODS_RECEIPTS" ||
    evt.domain === "STOCKTAKES" ||
    evt.domain === "SUPPLIERS"
  ) {
    return isManager || isWarehouse;
  }

  // 2. Nghiệp vụ Bán hàng tại quầy & Đơn thuốc: CHỈ gửi cho Quản lý và Dược sĩ bán thuốc (KHÔNG gửi cho Quản lý kho)
  if (evt.domain === "SALES" || evt.domain === "PRESCRIPTIONS") {
    return isManager || isSeller;
  }

  // 3. Nghiệp vụ Nhân sự: CHỈ gửi cho Quản lý
  if (evt.domain === "USERS") {
    return isManager;
  }

  // 4. Nghiệp vụ Danh mục thuốc:
  // - Đề xuất chờ duyệt / từ chối duyệt trạng thái KD hoặc chỉnh định mức kho: chỉ Quản lý và Quản lý kho
  // - Thuốc chính thức ngừng KD / mở bán lại / thêm mới / cập nhật giá: tất cả vai trò đều cần biết
  if (evt.domain === "MEDICINES") {
    if (
      evt.action === "REQUEST_MEDICINE_STATUS" ||
      evt.action === "REJECT_MEDICINE_STATUS" ||
      evt.action === "UPDATE_MEDICINE_THRESHOLD"
    ) {
      return isManager || isWarehouse;
    }
    return isManager || isWarehouse || isSeller;
  }

  return isManager || isWarehouse || isSeller;
}

function getCanonicalNotificationEntityKey(href: string, id: string): string {
  const invMatch =
    href.match(/^\/invoices\/(\d+)/) ?? href.match(/draftId=(\d+)/);
  if (invMatch) return `invoice:${invMatch[1]}`;
  const grMatch = href.match(/^\/goods-receipts\/(\d+)/);
  if (grMatch) return `gr:${grMatch[1]}`;
  const stMatch = href.match(/^\/stocktakes\/(\d+)/);
  if (stMatch) return `st:${stMatch[1]}`;
  const rxMatch = href.match(/^\/prescriptions\/(\d+)/);
  if (rxMatch) return `rx:${rxMatch[1]}`;
  const medMatch = href.match(/^\/medicines\/(\d+)/);
  if (
    medMatch &&
    (id.startsWith("rt-") ||
      id.startsWith("inactive-med-") ||
      id.startsWith("pending-med-"))
  ) {
    return `med-status:${medMatch[1]}`;
  }
  return id;
}

function getNotificationStageSignature(item: AppNotificationItem): string {
  const href = item.href || "";
  const t = item.title.toLowerCase();

  const invMatch =
    href.match(/^\/invoices\/(\d+)/) ?? href.match(/draftId=(\d+)/);
  if (invMatch) return `stage:invoice:${invMatch[1]}`;

  const grMatch = href.match(/^\/goods-receipts\/(\d+)/);
  if (grMatch) {
    const stage =
      t.includes("chờ") || t.includes("cần duyệt") || t.includes("nháp")
        ? "draft"
        : t.includes("từ chối") || t.includes("hủy")
          ? "canceled"
          : "done";
    return `stage:gr:${grMatch[1]}:${stage}`;
  }

  const stMatch = href.match(/^\/stocktakes\/(\d+)/);
  if (stMatch) {
    const stage =
      t.includes("chờ duyệt") || t.includes("gửi duyệt")
        ? "pending"
        : t.includes("kiểm tra lại") || t.includes("từ chối")
          ? "recheck"
          : "approved";
    return `stage:st:${stMatch[1]}:${stage}`;
  }

  const medMatch = href.match(/^\/medicines\/(\d+)/);
  if (
    medMatch &&
    (item.id.startsWith("rt-") ||
      item.id.startsWith("inactive-med-") ||
      item.id.startsWith("pending-med-"))
  ) {
    const stage =
      t.includes("chờ") || t.includes("cần duyệt") || t.includes("đề xuất")
        ? "pending"
        : t.includes("từ chối") || t.includes("hủy đề xuất")
          ? "rejected"
          : t.includes("ngừng")
            ? "inactive"
            : t.includes("mở bán")
              ? "active"
              : t;
    return `stage:med:${medMatch[1]}:${stage}`;
  }

  return `stage:id:${item.id}`;
}

function getNotificationReadSignatures(item: AppNotificationItem): string[] {
  const entityKey = getCanonicalNotificationEntityKey(
    item.href || "",
    item.id
  );
  return [
    item.id,
    getNotificationStageSignature(item),
    `canon:${entityKey}:${item.title}`,
    `title:${item.title}`,
  ];
}

function isNotificationRead(
  item: AppNotificationItem,
  readSet: Set<string>
): boolean {
  return getNotificationReadSignatures(item).some((sig) => readSet.has(sig));
}

function deduplicateRealtimeEvents(
  events: RealtimeEventPayload[],
  roles?: RoleName[]
): RealtimeEventPayload[] {
  const seenKeys = new Set<string>();
  const out: RealtimeEventPayload[] = [];
  for (const item of events) {
    if (!shouldShowRealtimeEventInBell(item, roles)) continue;
    const key = getCanonicalNotificationEntityKey(item.href || "", item.id);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    out.push(item);
  }
  return out.slice(0, 20);
}

function mapRealtimeEventToNotification(
  evt: RealtimeEventPayload
): AppNotificationItem {
  const iconByDomain: Record<string, string> = {
    SALES: "point_of_sale",
    GOODS_RECEIPTS: "move_to_inbox",
    STOCKTAKES: "fact_check",
    MEDICINES: "medication",
    INVENTORY: "layers",
    CUSTOMERS: "person",
    SUPPLIERS: "local_shipping",
    USERS: "badge",
    PRESCRIPTIONS: "clinical_notes",
    PROFILE: "manage_accounts",
  };
  const toneMap: Record<
    RealtimeEventPayload["tone"],
    AppNotificationItem["tone"]
  > = {
    success: "success",
    info: "primary",
    warning: "warning",
    danger: "danger",
  };
  return {
    id: evt.id,
    category: evt.domain === "SALES" ? "SALE" : "TASK",
    tone: toneMap[evt.tone] ?? "primary",
    icon: iconByDomain[evt.domain] ?? "bolt",
    title: evt.title,
    desc: evt.message,
    timeLabel: formatDateTimeShort(evt.timestamp),
    sortTimestamp: (new Date(evt.timestamp).getTime() || Date.now()) + 1_000_000,
    href: evt.href || "/",
  };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);
  useEffect(() => {
    pathnameRef.current = pathname;
    routerRef.current = router;
  }, [pathname, router]);

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [realtimeEvents, setRealtimeEvents] = useState<RealtimeEventPayload[]>(
    []
  );
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [bellPulse, setBellPulse] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() =>
    loadReadNotificationIds()
  );

  const navRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const seenRealtimeIdsRef = useRef<Set<string>>(new Set());
  const prefetchedRoutesRef = useRef(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authStatus, setAuthStatus] = useState<
    "checking" | "authenticated" | "unauthenticated"
  >("checking");

  const loadSessionAndNotifications = useCallback(async () => {
    if (pathnameRef.current === "/login") {
      setAuthStatus("unauthenticated");
      return;
    }

    // Optimistic Session Hydration: Hiển thị giao diện ngay lập tức (0ms) nếu đã có phiên trong localStorage
    const cachedUser = getStoredAuthUserOrNull();
    if (cachedUser) {
      setUser(cachedUser);
      setReadIds(loadReadNotificationIds(cachedUser.id));
      setAuthStatus("authenticated");
    }

    try {
      const meRes = await getMeApi();
      const currentUser = meRes.data;
      setUser(currentUser);
      setReadIds(loadReadNotificationIds(currentUser.id));
      setAuthStatus("authenticated");

      const isManager = currentUser.roles.includes("QUAN_LY");
      const isWarehouse = currentUser.roles.includes("QUAN_LY_KHO");
      const isSeller = currentUser.roles.includes("BAN_THUOC");

      const activityItems: AppNotificationItem[] = [];
      const alertItems: AppNotificationItem[] = [];

      // 0. Tải danh sách sự kiện thời gian thực gần nhất & danh mục thuốc từ Backend (lọc theo đúng vai trò)
      const [rtRes, medRes] = await Promise.all([
        getRecentRealtimeEventsApi().catch(() => null),
        getMedicinesApi(undefined, true).catch(() => null),
      ]);

      if (rtRes?.data) {
        setRealtimeEvents((prev) => {
          for (const item of rtRes.data) {
            seenRealtimeIdsRef.current.add(item.id);
          }
          return deduplicateRealtimeEvents(
            [...rtRes.data, ...prev],
            currentUser.roles
          );
        });
      }

      if (medRes?.data) {
        for (const med of medRes.data) {
          // Đề xuất ngừng kinh doanh / mở bán lại đang chờ Quản lý phê duyệt (Chỉ hiển thị cho Quản lý và Quản lý kho)
          if (med.pendingStatusApproval && (isManager || isWarehouse)) {
            const req = med.pendingStatusApproval;
            const reqTs = new Date(req.requestedAt).getTime() || Date.now();
            const actionLabel = req.targetIsActive ? "mở bán" : "ngừng KD";
            activityItems.push({
              id: `pending-med-${med.id}-${req.requestedAt}`,
              category: "TASK",
              tone: "warning",
              icon: "pending_actions",
              title: isManager
                ? `Duyệt ${actionLabel}: ${med.name}`
                : `Chờ duyệt ${actionLabel}: ${med.name}`,
              desc: `${req.requestedByName} • TH${String(med.id).padStart(4, "0")} (${med.totalStock} ${med.unit})`,
              timeLabel: formatDateTimeShort(req.requestedAt),
              sortTimestamp: reqTs + 500_000,
              href: `/medicines/${med.id}`,
            });
          } else if (!med.isActive) {
            // Thuốc đã chính thức ngừng kinh doanh (hiển thị với mốc ưu tiên cố định để không nhảy lên đầu khi F5/run lại)
            alertItems.push({
              id: `inactive-med-${med.id}`,
              category: "STOCK",
              tone: "warning",
              icon: "medication",
              title: `Ngừng KD: ${med.name}`,
              desc: `TH${String(med.id).padStart(4, "0")} • Tồn kho: ${med.totalStock} ${med.unit}`,
              timeLabel: "Khóa bán",
              sortTimestamp: -50000 + med.id,
              href: `/medicines/${med.id}`,
            });
          }
        }
      }

      // 1. Operational workflow notifications (Stocktakes, Goods Receipts, Sales & Alerts) for Manager / Warehouse
      if (isManager || isWarehouse) {
        const [stRes, grRes, salesRes, alertsRes] = await Promise.all([
          getStocktakesApi().catch(() => null),
          getGoodsReceiptsApi().catch(() => null),
          isManager
            ? getSalesApi().catch(() => null)
            : Promise.resolve(null),
          getInventoryAlertsApi().catch(() => null),
        ]);

        if (stRes?.data) {
          for (const st of stRes.data) {
            const eventIso = st.completedAt ?? st.updatedAt ?? st.createdAt;
            const eventTs = new Date(eventIso).getTime() || 0;
            if (st.status === "CHO_DUYET") {
              activityItems.push({
                id: `st-pending-${st.id}-${st.updatedAt}`,
                category: "TASK",
                tone: "primary",
                icon: "fact_check",
                title: `Duyệt kiểm kho KK${String(st.id).padStart(4, "0")}`,
                desc: `${st.creator.fullName} • ${st.items.length} lô thuốc`,
                timeLabel: formatDateTimeShort(eventIso),
                sortTimestamp: eventTs,
                href: `/stocktakes/${st.id}`,
              });
            } else if (st.status === "KIEM_TRA_LAI") {
              activityItems.push({
                id: `st-recheck-${st.id}-${st.updatedAt}`,
                category: "TASK",
                tone: "warning",
                icon: "sync_problem",
                title: `Đếm lại kiểm kho KK${String(st.id).padStart(4, "0")}`,
                desc: `${st.items.length} lô thuốc cần đối chiếu lại`,
                timeLabel: formatDateTimeShort(eventIso),
                sortTimestamp: eventTs,
                href: `/stocktakes/${st.id}`,
              });
            } else if (st.status === "DA_DUYET") {
              activityItems.push({
                id: `st-approved-${st.id}-${st.completedAt ?? st.updatedAt}`,
                category: "TASK",
                tone: "success",
                icon: "task_alt",
                title: `Đã cân bằng kho KK${String(st.id).padStart(4, "0")}`,
                desc: `${st.approver?.fullName ?? "Quản lý"} • ${st.items.length} lô thuốc`,
                timeLabel: formatDateTimeShort(eventIso),
                sortTimestamp: eventTs,
                href: `/stocktakes/${st.id}`,
              });
            }
          }
        }

        if (grRes?.data) {
          for (const gr of grRes.data) {
            const eventIso = gr.completedAt ?? gr.updatedAt ?? gr.createdAt;
            const eventTs = new Date(eventIso).getTime() || 0;
            if (gr.status === "NHAP") {
              activityItems.push({
                id: `gr-draft-${gr.id}-${gr.updatedAt}`,
                category: "TASK",
                tone: "warning",
                icon: "move_to_inbox",
                title: isManager
                  ? `Duyệt nhập kho PN${String(gr.id).padStart(4, "0")}`
                  : `Chờ duyệt PN${String(gr.id).padStart(4, "0")}`,
                desc: `${formatVnd(gr.totalAmount)} • ${gr.items.length} lô • ${gr.supplier.name}`,
                timeLabel: formatDateTimeShort(eventIso),
                sortTimestamp: eventTs + 400_000,
                href: `/goods-receipts/${gr.id}`,
              });
            } else if (gr.status === "HOAN_TAT") {
              activityItems.push({
                id: `gr-done-${gr.id}-${gr.completedAt ?? gr.updatedAt}`,
                category: "TASK",
                tone: "success",
                icon: "inventory_2",
                title: `Đã nhập kho PN${String(gr.id).padStart(4, "0")}`,
                desc: `${formatVnd(gr.totalAmount)} • ${gr.items.length} lô • ${gr.supplier.name}`,
                timeLabel: formatDateTimeShort(eventIso),
                sortTimestamp: eventTs,
                href: `/goods-receipts/${gr.id}`,
              });
            }
          }
        }

        if (salesRes?.data) {
          for (const inv of salesRes.data.slice(0, 6)) {
            const eventIso = inv.completedAt ?? inv.updatedAt ?? inv.createdAt;
            const eventTs = new Date(eventIso).getTime() || 0;
            if (inv.status === "HOAN_TAT") {
              activityItems.push({
                id: `mgr-sale-done-${inv.id}-${inv.completedAt ?? inv.updatedAt}`,
                category: "SALE",
                tone: "success",
                icon: "receipt_long",
                title: `HĐ-${String(inv.id).padStart(4, "0")} • ${inv.customer?.fullName ?? "Khách lẻ"}`,
                desc: `${formatVnd(inv.totalAmount)} • ${inv.items.length} mặt hàng`,
                timeLabel: formatDateTimeShort(eventIso),
                sortTimestamp: eventTs,
                href: `/invoices/${inv.id}`,
              });
            }
          }
        }

        if (alertsRes?.data) {
          const sortedExpired = [...alertsRes.data.expiredBatches].sort(
            (a, b) => b.daysUntilExpiry - a.daysUntilExpiry
          );
          for (const exp of sortedExpired) {
            alertItems.push({
              id: `exp-batch-${exp.id}-${exp.stockQuantity}`,
              category: "EXPIRY",
              tone: "danger",
              icon: "dangerous",
              title: `Quá hạn: ${exp.medicineName}`,
              desc: `Lô ${exp.batchNumber} • ${exp.stockQuantity} ${exp.unit} • HSD ${formatShortDate(exp.expiryDate)}`,
              timeLabel: `Quá ${Math.abs(exp.daysUntilExpiry)} ngày`,
              sortTimestamp: -Math.abs(exp.daysUntilExpiry),
              href: `/medicines/${exp.medicineId}`,
            });
          }

          const sortedNearExpiry = [...alertsRes.data.nearExpiryBatches].sort(
            (a, b) => a.daysUntilExpiry - b.daysUntilExpiry
          );
          for (const near of sortedNearExpiry) {
            alertItems.push({
              id: `near-batch-${near.id}-${near.stockQuantity}`,
              category: "EXPIRY",
              tone: "warning",
              icon: "event_upcoming",
              title: `Sắp hết hạn: ${near.medicineName}`,
              desc: `Lô ${near.batchNumber} • ${near.stockQuantity} ${near.unit} • HSD ${formatShortDate(near.expiryDate)}`,
              timeLabel: `Còn ${near.daysUntilExpiry} ngày`,
              sortTimestamp: -near.daysUntilExpiry,
              href: `/medicines/${near.medicineId}`,
            });
          }

          const sortedLowStock = [...alertsRes.data.lowStockMedicines].sort(
            (a, b) => a.sellableStock - b.sellableStock
          );
          for (const low of sortedLowStock) {
            alertItems.push({
              id: `low-med-${low.id}-${low.sellableStock}`,
              category: "STOCK",
              tone: low.sellableStock === 0 ? "danger" : "warning",
              icon: "inventory",
              title:
                low.sellableStock === 0
                  ? `Hết hàng: ${low.name}`
                  : `Sắp hết: ${low.name}`,
              desc: `Còn ${low.sellableStock} / ${low.warningThreshold} ${low.unit}`,
              timeLabel: low.sellableStock === 0 ? "0 khả dụng" : "Dưới định mức",
              sortTimestamp: -10000 - low.sellableStock,
              href: `/medicines/${low.id}`,
            });
          }
        }
      }

      // 2. Sales & Counter notifications for Pharmacist (BAN_THUOC)
      if (isSeller && !isManager && !isWarehouse) {
        const [salesRes, alertsRes] = await Promise.all([
          getSalesApi().catch(() => null),
          getInventoryAlertsApi().catch(() => null),
        ]);

        if (salesRes?.data) {
          for (const inv of salesRes.data.slice(0, 6)) {
            const eventIso = inv.completedAt ?? inv.updatedAt ?? inv.createdAt;
            const eventTs = new Date(eventIso).getTime() || 0;
            if (inv.status === "HOAN_TAT") {
              activityItems.push({
                id: `sale-done-${inv.id}-${inv.completedAt ?? inv.updatedAt}`,
                category: "SALE",
                tone: "success",
                icon: "receipt_long",
                title: `HĐ-${String(inv.id).padStart(4, "0")} • ${inv.customer?.fullName ?? "Khách lẻ"}`,
                desc: `${formatVnd(inv.totalAmount)} • ${inv.items.length} mặt hàng`,
                timeLabel: formatDateTimeShort(eventIso),
                sortTimestamp: eventTs,
                href: `/invoices/${inv.id}`,
              });
            }
          }
        }

        if (alertsRes?.data) {
          for (const low of alertsRes.data.lowStockMedicines.slice(0, 4)) {
            alertItems.push({
              id: `seller-low-${low.id}-${low.sellableStock}`,
              category: "STOCK",
              tone: low.sellableStock === 0 ? "danger" : "warning",
              icon: "inventory",
              title:
                low.sellableStock === 0
                  ? `Hết hàng: ${low.name}`
                  : `Sắp hết: ${low.name}`,
              desc: `Còn ${low.sellableStock} / ${low.warningThreshold} ${low.unit}`,
              timeLabel: low.sellableStock === 0 ? "0 khả dụng" : "Dưới định mức",
              sortTimestamp: -10000 - low.sellableStock,
              href: `/medicines/${low.id}`,
            });
          }

          const sortedNearExpiry = [...alertsRes.data.nearExpiryBatches]
            .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)
            .slice(0, 4);
          for (const near of sortedNearExpiry) {
            alertItems.push({
              id: `seller-near-${near.id}-${near.stockQuantity}`,
              category: "EXPIRY",
              tone: "warning",
              icon: "schedule",
              title: `Sắp hết hạn: ${near.medicineName}`,
              desc: `Lô ${near.batchNumber} • ${near.stockQuantity} ${near.unit} • HSD ${formatShortDate(near.expiryDate)}`,
              timeLabel: `Còn ${near.daysUntilExpiry} ngày`,
              sortTimestamp: -near.daysUntilExpiry,
              href: `/medicines/${near.medicineId}`,
            });
          }
        }
      }

      // Xếp thông báo theo ngày gần nhất lên trên cùng
      activityItems.sort((a, b) => b.sortTimestamp - a.sortTimestamp);
      alertItems.sort((a, b) => b.sortTimestamp - a.sortTimestamp);

      setNotifications([...activityItems, ...alertItems]);
    } catch {
      setUser(null);
      setNotifications([]);
      setAuthStatus("unauthenticated");
      if (pathnameRef.current !== "/login") {
        routerRef.current.replace("/login");
      }
    }
  }, []);

  // Chạy duy nhất khi pathname thay đổi (ví dụ vừa đăng nhập xong chuyển từ /login vào hệ thống)
  useEffect(() => {
    if (pathname === "/login") {
      setAuthStatus((prev) => (prev === "unauthenticated" ? prev : "unauthenticated"));
      return;
    }
    void loadSessionAndNotifications();
  }, [pathname, loadSessionAndNotifications]);

  // Prefetch các route chính ngay sau khi xác thực để chuyển trang 0ms
  useEffect(() => {
    if (authStatus !== "authenticated" || prefetchedRoutesRef.current) return;
    prefetchedRoutesRef.current = true;
    const routesToPrefetch = [
      "/",
      "/sales",
      "/medicines",
      "/inventory",
      "/inventory/alerts",
      "/stocktakes",
      "/invoices",
      "/goods-receipts",
      "/customers",
      "/suppliers",
      "/staff",
      "/reports",
      "/profile",
    ];
    for (const r of routesToPrefetch) {
      try {
        router.prefetch(r);
      } catch {
        // ignore
      }
    }
  }, [authStatus, router]);

  // Lắng nghe sự kiện đồng bộ nội bộ, đa tab (BroadcastChannel) và luồng Realtime SSE từ Backend
  useEffect(() => {
    const handleSync = () => {
      void loadSessionAndNotifications();
    };
    const handleExpired = () => {
      setUser(null);
      setNotifications([]);
      setAuthStatus((prev) => (prev === "unauthenticated" ? prev : "unauthenticated"));
      if (pathnameRef.current !== "/login") {
        routerRef.current.replace("/login");
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && pathnameRef.current !== "/login") {
        clearApiGetCache();
        window.dispatchEvent(new Event("pharmacy-db-updated"));
      }
    };

    window.addEventListener("pharmacy-db-updated", handleSync);
    window.addEventListener("pharmacy-auth-updated", handleSync);
    window.addEventListener("pharmacy-auth-expired", handleExpired);
    document.addEventListener("visibilitychange", handleVisibility);

    // Đồng bộ tức thì giữa các Tab cùng trình duyệt qua BroadcastChannel
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("pharmacy_realtime_bus_v1");
        bc.onmessage = (msg) => {
          if (msg?.data?.type === "DB_UPDATED") {
            clearApiGetCache();
            window.dispatchEvent(new Event("pharmacy-db-updated"));
          }
        };
      } catch {
        bc = null;
      }
    }

    return () => {
      window.removeEventListener("pharmacy-db-updated", handleSync);
      window.removeEventListener("pharmacy-auth-updated", handleSync);
      window.removeEventListener("pharmacy-auth-expired", handleExpired);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (bc) {
        bc.close();
      }
    };
  }, [loadSessionAndNotifications]);

  // Kết nối Server-Sent Events (SSE) thời gian thực tới Backend
  useEffect(() => {
    if (authStatus !== "authenticated" || pathname === "/login") {
      setRealtimeConnected(false);
      return;
    }

    let es: EventSource | null = null;
    let pulseTimer: number | null = null;

    try {
      es = new EventSource(getRealtimeStreamUrl(), { withCredentials: true });

      es.onopen = () => {
        setRealtimeConnected(true);
      };

      es.onerror = () => {
        setRealtimeConnected(false);
      };

      es.addEventListener("pharmacy-event", (rawEvent: MessageEvent) => {
        try {
          const evt = JSON.parse(rawEvent.data) as RealtimeEventPayload;
          if (!evt || !evt.id) return;
          if (seenRealtimeIdsRef.current.has(evt.id)) return;
          seenRealtimeIdsRef.current.add(evt.id);

          const currentUser = getStoredAuthUserOrNull();
          const isRelevantForRole = shouldShowRealtimeEventInBell(
            evt,
            currentUser?.roles
          );

          // Đưa sự kiện mới lên đầu danh sách thông báo thời gian thực (khử trùng & lọc đúng vai trò)
          if (isRelevantForRole) {
            setRealtimeEvents((prev) =>
              deduplicateRealtimeEvents(
                [evt, ...prev.filter((x) => x.id !== evt.id)],
                currentUser?.roles
              )
            );

            // Hiệu ứng rung nhẹ chuông thông báo
            setBellPulse(true);
            if (pulseTimer) window.clearTimeout(pulseTimer);
            pulseTimer = window.setTimeout(() => setBellPulse(false), 1800);
          }

          // Xóa cache GET và kích hoạt cập nhật ngầm toàn bộ màn hình đang mở
          clearApiGetCache();
          if (evt.domain === "USERS" || evt.domain === "PROFILE") {
            void getMeApi(true).catch(() => null);
          }
          window.dispatchEvent(new Event("pharmacy-db-updated"));

          // Hiển thị Toast thời gian thực nếu thao tác đến từ nhân viên/tab khác VÀ thuộc phạm vi vai trò
          const isFromAnotherTabOrUser =
            Date.now() - getLastLocalMutationTs() > 1800 ||
            (evt.actorId !== null &&
              currentUser !== null &&
              evt.actorId !== currentUser.id);

          if (isRelevantForRole && isFromAnotherTabOrUser) {
            const toastTitle = evt.title;
            if (evt.tone === "success") {
              notify.success(evt.message, toastTitle);
            } else if (evt.tone === "warning") {
              notify.warning(evt.message, toastTitle);
            } else if (evt.tone === "danger") {
              notify.error(evt.message, toastTitle);
            } else {
              notify.info(evt.message, toastTitle);
            }
          }
        } catch {
          // ignore parse error
        }
      });
    } catch {
      setRealtimeConnected(false);
    }

    return () => {
      if (pulseTimer) window.clearTimeout(pulseTimer);
      if (es) es.close();
    };
  }, [authStatus, pathname]);

  useEffect(() => {
    setOpenDropdown(null);
    setNotifOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const allNotifications = useMemo(() => {
    const activeRoles = user?.roles ?? getStoredAuthUserOrNull()?.roles ?? [];
    const rtMapped = realtimeEvents
      .filter((evt) => shouldShowRealtimeEventInBell(evt, activeRoles))
      .map(mapRealtimeEventToNotification);
    const seenEntityKeys = new Set<string>();
    const combined: AppNotificationItem[] = [];

    for (const item of [...rtMapped, ...notifications]) {
      const entityKey = getCanonicalNotificationEntityKey(
        item.href || "",
        item.id
      );
      if (seenEntityKeys.has(entityKey)) continue;
      seenEntityKeys.add(entityKey);
      combined.push(item);
    }
    return combined;
  }, [realtimeEvents, notifications, user?.roles]);

  const unreadCount = useMemo(
    () => allNotifications.filter((n) => !isNotificationRead(n, readIds)).length,
    [allNotifications, readIds]
  );

  const visibleNotifications = useMemo(
    () =>
      notifFilter === "UNREAD"
        ? allNotifications.filter((n) => !isNotificationRead(n, readIds))
        : allNotifications,
    [allNotifications, notifFilter, readIds]
  );

  const handleMarkAsRead = (item: AppNotificationItem) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const sig of getNotificationReadSignatures(item)) {
        next.add(sig);
      }
      saveReadNotificationIds(next, user?.id);
      return next;
    });
  };

  const handleMarkAllAsRead = () => {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const n of allNotifications) {
        for (const sig of getNotificationReadSignatures(n)) {
          next.add(sig);
        }
      }
      saveReadNotificationIds(next, user?.id);
      return next;
    });
  };

  // 1. Dropdown Menu & Notification Popover Animation (GSAP)
  useGSAP(
    () => {
      if (!openDropdown || pathname === "/login") return;
      gsap.fromTo(
        ".gsap-nav-dropdown",
        { y: -6, opacity: 0, scale: 0.98 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.18,
          ease: "power2.out",
          overwrite: "auto",
        }
      );
      gsap.fromTo(
        ".gsap-nav-dropdown-item",
        { x: -5, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.16,
          stagger: 0.025,
          ease: "power2.out",
          overwrite: "auto",
        }
      );
    },
    { dependencies: [openDropdown, pathname], scope: navRef }
  );

  useGSAP(
    () => {
      if (!notifOpen || pathname === "/login") return;
      gsap.fromTo(
        ".gsap-notif-popover",
        { y: -8, opacity: 0, scale: 0.975 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.22,
          ease: "power3.out",
          overwrite: "auto",
        }
      );
      gsap.fromTo(
        ".gsap-notif-item",
        { y: 6, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.2,
          stagger: 0.025,
          ease: "power2.out",
          overwrite: "auto",
        }
      );
    },
    { dependencies: [notifOpen, notifFilter, pathname], scope: navRef }
  );

  // 2. Page Route Entrance + Dynamic Master-Detail & Modal Observer (GSAP)
  useGSAP(
    () => {
      if (pathname === "/login" || !mainRef.current) return;

      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { reduceMotion } = context.conditions ?? {};
          if (reduceMotion) return;

          const root = mainRef.current;
          if (!root) return;

          const headerEls = root.querySelectorAll(".kv-header-actions");
          const blockEls = root.querySelectorAll(
            ".kv-sidebar-filter > .kv-card, .kv-main-content > div > .kv-card, .kv-table-wrap, .kv-dashboard-grid .kv-card, .kv-split-workspace > div"
          );

          const tl = gsap.timeline({
            defaults: { ease: "power2.out" },
          });

          if (headerEls.length > 0) {
            tl.fromTo(
              headerEls,
              { y: 3, opacity: 0.82 },
              {
                y: 0,
                opacity: 1,
                duration: 0.12,
                clearProps: "transform",
              },
              0
            );
          }

          if (blockEls.length > 0) {
            tl.fromTo(
              blockEls,
              { y: 4, opacity: 0.8 },
              {
                y: 0,
                opacity: 1,
                duration: 0.14,
                stagger: 0.012,
                clearProps: "transform",
              },
              0.01
            );
          }

          const observer = new MutationObserver((mutations) => {
            for (const m of mutations) {
              m.addedNodes.forEach((node) => {
                if (!(node instanceof HTMLElement)) return;

                const detailBody = node.classList.contains("kv-detail-body")
                  ? node
                  : node.querySelector<HTMLElement>(".kv-detail-body");

                if (detailBody) {
                  gsap.fromTo(
                    detailBody,
                    { y: -6, opacity: 0 },
                    {
                      y: 0,
                      opacity: 1,
                      duration: 0.22,
                      ease: "power2.out",
                      clearProps: "transform",
                    }
                  );
                }

                const modalDialog = node.classList.contains(
                  "kv-product-modal-dialog"
                )
                  ? node
                  : node.querySelector<HTMLElement>(
                      ".kv-product-modal-dialog, .fixed > div.bg-white"
                    );

                if (modalDialog) {
                  gsap.fromTo(
                    modalDialog,
                    { y: 12, scale: 0.975, opacity: 0 },
                    {
                      y: 0,
                      scale: 1,
                      opacity: 1,
                      duration: 0.24,
                      ease: "power3.out",
                      clearProps: "transform",
                    }
                  );
                }
              });
            }
          });

          observer.observe(root, { childList: true, subtree: true });
          return () => observer.disconnect();
        }
      );
    },
    { dependencies: [pathname, user?.username ?? ""], scope: mainRef }
  );

  // 3. Interactive Flexible Filter Sidebar (Collapse Rail + Collapse Individual Filter Cards)
  useEffect(() => {
    if (pathname === "/login" || !mainRef.current) return;
    const root = mainRef.current;

    const enhanceFilterSidebars = () => {
      const mainContents = root.querySelectorAll<HTMLElement>(".kv-main-content");
      mainContents.forEach((container) => {
        const sidebar = container.querySelector<HTMLElement>(
          ":scope > .kv-sidebar-filter"
        );
        if (!sidebar) return;

        // 3a. Inject "Thu gọn bộ lọc" top control bar inside .kv-sidebar-filter if not present
        if (!sidebar.querySelector(".kv-sidebar-collapse-bar")) {
          const bar = document.createElement("div");
          bar.className =
            "kv-sidebar-collapse-bar flex items-center justify-between px-3 py-1.5 rounded-lg bg-white border border-[#dce8eb] text-[12px] font-semibold text-[#004860] shadow-2xs";
          bar.innerHTML = `
            <span class="inline-flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[16px] text-[#086880]">tune</span>
              <span>Bộ lọc tìm kiếm</span>
            </span>
            <button type="button" class="kv-collapse-rail-btn inline-flex items-center gap-0.5 text-[11.5px] font-medium text-[#5c7a86] hover:text-[#086880] cursor-pointer" title="Thu gọn thanh lọc bên trái">
              <span>Thu gọn</span>
              <span class="material-symbols-outlined text-[15px]">chevron_left</span>
            </button>
          `;
          sidebar.insertBefore(bar, sidebar.firstChild);

          const collapseBtn = bar.querySelector(".kv-collapse-rail-btn");
          collapseBtn?.addEventListener("click", (e) => {
            e.stopPropagation();
            container.classList.add("is-sidebar-collapsed");
            let reopenBtn = container.parentElement?.querySelector<HTMLButtonElement>(
              ".kv-reopen-sidebar-btn"
            );
            if (!reopenBtn && container.parentElement) {
              reopenBtn = document.createElement("button");
              reopenBtn.type = "button";
              reopenBtn.className =
                "kv-reopen-sidebar-btn mb-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#bce3ea] text-[#086880] hover:bg-[#e8f6f8] text-[12.5px] font-semibold shadow-2xs cursor-pointer transition-colors";
              reopenBtn.innerHTML = `
                <span class="material-symbols-outlined text-[16px]">tune</span>
                <span>Mở thanh bộ lọc</span>
                <span class="material-symbols-outlined text-[16px]">chevron_right</span>
              `;
              reopenBtn.addEventListener("click", () => {
                container.classList.remove("is-sidebar-collapsed");
                reopenBtn?.remove();
              });
              container.parentElement.insertBefore(reopenBtn, container);
            }
          });
        }

        // 3b. Make each .kv-card-header inside .kv-sidebar-filter toggleable
        const cards = sidebar.querySelectorAll<HTMLElement>(":scope > .kv-card");
        cards.forEach((card) => {
          const header = card.querySelector<HTMLElement>(":scope > .kv-card-header");
          if (!header || header.dataset.collapsibleBound === "1") return;
          header.dataset.collapsibleBound = "1";
          header.title = "Nhấn để thu gọn / mở rộng mục lọc này";
          header.addEventListener("click", (e) => {
            const target = e.target as HTMLElement;
            if (target.closest("button, a, input, select")) return;
            card.classList.toggle("is-card-collapsed");
          });
        });
      });
    };

    enhanceFilterSidebars();
    const obs = new MutationObserver(() => enhanceFilterSidebars());
    obs.observe(root, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [pathname]);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (authStatus === "checking") {
    return (
      <div className="min-h-screen bg-[#f6fafa] text-[#072a36] flex items-center justify-center">
        <div className="flex items-center gap-3 px-5 py-3.5 rounded-xl bg-white border border-[#dce8eb] shadow-sm text-[13.5px] font-medium text-[#475569]">
          <span className="material-symbols-outlined text-[20px] text-[#007090] animate-spin">
            progress_activity
          </span>
          Đang xác thực phiên đăng nhập...
        </div>
      </div>
    );
  }

  if (authStatus === "unauthenticated" || !user) {
    return null;
  }

  const currentNav =
    navigationItems.find((item) => item.href === pathname) ??
    [...navigationItems]
      .filter(
        (item) => item.href !== "/" && pathname.startsWith(`${item.href}/`)
      )
      .sort((a, b) => b.href.length - a.href.length)[0] ??
    navigationItems[0];

  const isRouteAllowed = canAccessRoute(pathname, user.roles);
  const canViewInventoryAlerts = hasAnyRole(user.roles, [
    "QUAN_LY_KHO",
    "QUAN_LY",
  ]);
  const canSellDirect = hasAnyRole(user.roles, ["BAN_THUOC"]);

  const isChildRouteActive = (href: string) =>
    pathname === href ||
    (href !== "/inventory" && pathname.startsWith(`${href}/`));

  async function handleLogout() {
    await logoutApi();
    setUser(null);
    setAuthStatus("unauthenticated");
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-[#f6fafa] text-[#072a36] font-sans antialiased flex flex-col">
      {/* ====================================================================
          CLEAN MINIMALIST / LIGHT GLASSMORPHISM HEADER
         ==================================================================== */}
      <header
        ref={navRef}
        className="no-print sticky top-0 z-50 bg-white/95 backdrop-blur-xl border-b border-[#dce8eb] select-none"
      >
        <div className="max-w-[1520px] mx-auto h-[58px] px-4 lg:px-6 flex items-center justify-between gap-4">
          {/* Left: Brand Lockup + Primary Navigation */}
          <div className="flex items-center gap-5 min-w-0">
            <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
              <div className="transition-transform duration-200 group-hover:scale-[1.04]">
                <BrandLogoMark size={38} />
              </div>
              <div className="flex flex-col leading-none">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.05em] text-[#72B636]">
                  NHÀ THUỐC
                </span>
                <span className="text-[15.5px] font-black uppercase tracking-[0.02em] text-[#004860] mt-0.5">
                  MINH ĐỨC
                </span>
              </div>
            </Link>

            <div className="hidden md:block h-4 w-px bg-[#dce8eb]" />

            {/* Navigation Items */}
            <nav
              aria-label="Điều hướng chính"
              className="flex items-center gap-1 flex-wrap"
            >
              {KV_MENU_GROUPS.map((group) => {
                const visibleChildren =
                  group.children?.filter((c) =>
                    hasAnyRole(user.roles, c.allowedRoles)
                  ) ?? [];
                const canSeeGroup =
                  group.children !== undefined
                    ? visibleChildren.length > 0
                    : hasAnyRole(user.roles, group.allowedRoles);

                if (!canSeeGroup) return null;

                const isGroupActive = group.href
                  ? pathname === group.href
                  : visibleChildren.some((c) => isChildRouteActive(c.href));

                if (group.href) {
                  return (
                    <Link
                      key={group.id}
                      href={group.href}
                      className={`relative h-[34px] px-3 rounded-lg inline-flex items-center gap-1.5 text-[13px] transition-colors whitespace-nowrap ${
                        isGroupActive
                          ? "bg-[#e8f6f8] text-[#004860] font-semibold"
                          : "text-[#2c4c58] font-medium hover:text-[#004860] hover:bg-[#edf5f6]"
                      }`}
                    >
                      <span>{group.label}</span>
                      {isGroupActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#80c040]" />
                      )}
                    </Link>
                  );
                }

                const isOpen = openDropdown === group.id;

                return (
                  <div
                    key={group.id}
                    className="relative"
                    onMouseEnter={() => {
                      setOpenDropdown(group.id);
                      setNotifOpen(false);
                    }}
                    onMouseLeave={() => setOpenDropdown(null)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setOpenDropdown((prev) =>
                          prev === group.id ? null : group.id
                        );
                      }}
                      aria-expanded={isOpen}
                      className={`h-[34px] px-3 rounded-lg inline-flex items-center gap-1 text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                        isGroupActive || isOpen
                          ? "bg-[#e8f6f8] text-[#004860] font-semibold"
                          : "text-[#2c4c58] font-medium hover:text-[#004860] hover:bg-[#edf5f6]"
                      }`}
                    >
                      <span>{group.label}</span>
                      {isGroupActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#80c040] ml-0.5" />
                      )}
                      <span
                        className={`material-symbols-outlined text-[16px] opacity-75 transition-transform duration-150 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      >
                        expand_more
                      </span>
                    </button>

                    {isOpen && (
                      <div className="absolute left-0 top-full pt-1.5 w-56 z-[100]">
                        <div className="gsap-nav-dropdown bg-white text-[#072a36] rounded-xl border border-[#c3d7de] shadow-[0_16px_36px_-6px_rgba(0,72,96,0.22)] py-1.5 overflow-hidden">
                          {visibleChildren.map((child) => {
                            const childActive = isChildRouteActive(child.href);
                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                onClick={() => setOpenDropdown(null)}
                                className={`gsap-nav-dropdown-item flex items-center gap-2.5 px-3.5 py-2 text-[13px] transition-colors ${
                                  childActive
                                    ? "bg-[#e8f6f8] text-[#004860] font-semibold"
                                    : "text-[#2c4c58] font-medium hover:bg-[#f6fafa] hover:text-[#004860]"
                                }`}
                              >
                                <span
                                  className={`material-symbols-outlined text-[18px] ${
                                    childActive
                                      ? "text-[#086880]"
                                      : "text-[#5c7a86]"
                                  }`}
                                >
                                  {child.icon}
                                </span>
                                <span>{child.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          {/* Right: Notification Popover + POS CTA (if seller) + Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Interactive Notification Center Button & Popover */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={notifOpen}
                onClick={() => {
                  setOpenDropdown(null);
                  setNotifOpen((prev) => !prev);
                }}
                className={`relative h-[34px] px-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[12px] transition-all cursor-pointer ${
                  bellPulse
                    ? "bg-[#f0fdf4] border-[#86efac] text-[#15803d] ring-2 ring-[#86efac]/50 scale-[1.04]"
                    : notifOpen
                      ? "bg-[#e8f6f8] border-[#bce3ea] text-[#004860]"
                      : "bg-white hover:bg-[#f6fafa] border-[#dce8eb] text-[#2c4c58]"
                }`}
                title="Thông báo"
              >
                <span className="relative inline-flex items-center justify-center">
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      bellPulse
                        ? "text-[#16a34a] animate-bounce"
                        : notifOpen
                          ? "text-[#086880]"
                          : "text-[#5c7a86]"
                    }`}
                  >
                    {bellPulse ? "notifications_active" : "notifications"}
                  </span>
                  {realtimeConnected && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#16a34a] ring-1 ring-white"
                      title="Đang trực tuyến"
                    />
                  )}
                </span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#fef2f2] text-[#dc2626] border border-[#fecaca] text-[11px] font-semibold tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="gsap-notif-popover absolute right-0 top-full mt-2 w-[360px] sm:w-[390px] rounded-2xl bg-white border border-[#c3d7de] shadow-[0_20px_48px_-12px_rgba(0,72,96,0.24)] z-[110] overflow-hidden">
                  {/* Popover Header + Filter Tabs on 1 clean bar */}
                  <div className="px-3.5 py-2.5 border-b border-[#edf5f6] flex items-center justify-between gap-2 bg-[#f6fafa]">
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-bold text-[#072a36]">
                        Thông báo
                      </span>
                      <div className="inline-flex items-center gap-0.5 bg-[#e6eff2] p-0.5 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setNotifFilter("ALL")}
                          className={`px-2 py-0.5 rounded-md text-[11.5px] transition-colors cursor-pointer ${
                            notifFilter === "ALL"
                              ? "bg-white text-[#004860] font-semibold shadow-2xs"
                              : "text-[#5c7a86] hover:text-[#072a36]"
                          }`}
                        >
                          Tất cả ({allNotifications.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifFilter("UNREAD")}
                          className={`px-2 py-0.5 rounded-md text-[11.5px] transition-colors cursor-pointer ${
                            notifFilter === "UNREAD"
                              ? "bg-white text-[#004860] font-semibold shadow-2xs"
                              : "text-[#5c7a86] hover:text-[#072a36]"
                          }`}
                        >
                          Chưa đọc ({unreadCount})
                        </button>
                      </div>
                    </div>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllAsRead}
                        className="text-[11.5px] font-medium text-[#086880] hover:underline cursor-pointer shrink-0"
                      >
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>

                  {/* Notification List */}
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-[#edf5f6]">
                    {visibleNotifications.length === 0 ? (
                      <div className="py-10 px-6 text-center">
                        <span className="material-symbols-outlined text-[28px] text-[#89a5b0] mb-1 block">
                          notifications_off
                        </span>
                        <p className="text-[12.5px] font-medium text-[#2c4c58]">
                          {notifFilter === "UNREAD"
                            ? "Đã đọc hết thông báo."
                            : "Chưa có thông báo mới."}
                        </p>
                      </div>
                    ) : (
                      visibleNotifications.map((item) => {
                        const isUnread = !isNotificationRead(item, readIds);
                        const toneColors =
                          item.tone === "danger"
                            ? "bg-red-50 text-red-600 border-red-200"
                            : item.tone === "warning"
                              ? "bg-amber-50 text-amber-600 border-amber-200"
                              : item.tone === "success"
                                ? "bg-[#f2f9ec] text-[#2f6314] border-[#c8e6b0]"
                                : "bg-[#e8f6f8] text-[#086880] border-[#bce3ea]";

                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              handleMarkAsRead(item);
                              setNotifOpen(false);
                              router.push(item.href);
                            }}
                            className={`gsap-notif-item px-3.5 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                              isUnread
                                ? "bg-[#f6fafa] hover:bg-[#e8f6f8]/70"
                                : "bg-white hover:bg-[#f6fafa]"
                            }`}
                          >
                            <div
                              className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${toneColors}`}
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                {item.icon}
                              </span>
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[12.5px] truncate ${
                                    isUnread
                                      ? "font-semibold text-[#072a36]"
                                      : "font-medium text-[#2c4c58]"
                                  }`}
                                >
                                  {item.title}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[11px] text-[#64748b] tabular-nums">
                                    {item.timeLabel}
                                  </span>
                                  {isUnread && (
                                    <span
                                      className="w-1.5 h-1.5 rounded-full bg-[#80c040] shrink-0"
                                      title="Chưa đọc"
                                    />
                                  )}
                                </div>
                              </div>
                              <p className="text-[11.5px] text-[#5c7a86] mt-0.5 truncate">
                                {item.desc}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Popover Footer */}
                  <div className="px-3.5 py-2 border-t border-[#edf5f6] bg-[#f6fafa] flex items-center justify-between text-[12px]">
                    {canViewInventoryAlerts ? (
                      <Link
                        href="/inventory/alerts"
                        onClick={() => setNotifOpen(false)}
                        className="font-medium text-[#086880] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Mở Trung tâm cảnh báo tồn &amp; hạn dùng</span>
                        <span className="material-symbols-outlined text-[15px]">
                          open_in_new
                        </span>
                      </Link>
                    ) : (
                      <Link
                        href="/invoices"
                        onClick={() => setNotifOpen(false)}
                        className="font-medium text-[#086880] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Xem lịch sử đơn hàng trong ca</span>
                        <span className="material-symbols-outlined text-[15px]">
                          open_in_new
                        </span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[#5c7a86] hover:text-[#072a36] cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Primary Sales Counter Button (Only for roles with sales permission) */}
            {canSellDirect && (
              <>
                <Link
                  href="/sales"
                  className={`h-[34px] px-3.5 rounded-lg inline-flex items-center gap-1.5 text-[13px] font-medium transition-all active:scale-[0.98] ${
                    pathname === "/sales"
                      ? "bg-[#004860] text-white"
                      : "bg-[#086880] text-white hover:bg-[#004860]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]">
                    point_of_sale
                  </span>
                  <span>Bán thuốc</span>
                </Link>

                <div className="h-4 w-px bg-[#dce8eb] hidden sm:block" />
              </>
            )}

            {/* User Profile & Logout */}
            <Link
              href="/profile"
              className="h-[34px] px-2.5 rounded-lg hover:bg-[#edf5f6] inline-flex items-center gap-2 text-[12.5px] text-[#2c4c58] transition-colors"
              title="Hồ sơ ca trực"
            >
              <div className="w-6 h-6 rounded-full bg-[#e8f6f8] text-[#004860] border border-[#bce3ea] font-bold text-[11px] flex items-center justify-center">
                {user.fullName.slice(-1).toUpperCase()}
              </div>
              <span className="hidden xl:inline font-medium text-[#072a36] max-w-[130px] truncate">
                {user.fullName}
              </span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              className="w-8 h-8 rounded-lg hover:bg-[#fef2f2] text-[#64748b] hover:text-[#dc2626] flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                logout
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main ref={mainRef} className="flex-1 min-w-0">
        {isRouteAllowed ? (
          children
        ) : (
          <div className="max-w-xl mx-auto px-6 py-16">
            <div className="bg-white rounded-xl border border-[#e2e8f0] p-7 flex flex-col gap-5">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-[#fffbeb] border border-[#fde68a] flex items-center justify-center text-[#d97706] shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    lock
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <h1 className="text-[17px] font-semibold text-[#0f172a]">
                    Giới hạn quyền truy cập ({currentNav.label})
                  </h1>
                  <p className="text-[13px] text-[#64748b]">
                    Tài khoản hiện tại ({user.fullName}) không thuộc nhóm vai trò
                    được cấp quyền cho màn hình này.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#f1f5f9]">
                <Link
                  href={getDefaultRouteForRoles(user.roles)}
                  className="kv-btn kv-btn-outline"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    arrow_back
                  </span>
                  Về màn hình chính
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="kv-btn kv-btn-primary"
                >
                  Đăng nhập tài khoản khác
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
