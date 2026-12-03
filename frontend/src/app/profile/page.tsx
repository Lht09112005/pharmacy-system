"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  getMyProfileSummaryApi,
  updateMyProfileApi,
  type MyProfileSummaryData,
  type RoleName,
} from "@/lib/api-client";
import { notify } from "@/lib/notify";

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

function formatDateTimeVi(isoStr: string | null | undefined): string {
  if (!isoStr) return "—";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatStatusLabel(status: string): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "HOAN_TAT":
      return { label: "Hoàn tất", badgeClass: "kv-badge-success" };
    case "DA_DUYET":
      return { label: "Đã duyệt", badgeClass: "kv-badge-success" };
    case "CHO_DUYET":
      return { label: "Chờ duyệt", badgeClass: "kv-badge-warning" };
    case "KIEM_TRA_LAI":
      return { label: "Kiểm tra lại", badgeClass: "kv-badge-danger" };
    case "NHAP":
      return { label: "Phiếu tạm", badgeClass: "kv-badge-gray" };
    case "DA_HUY":
      return { label: "Đã hủy", badgeClass: "kv-badge-danger" };
    default:
      return { label: status, badgeClass: "kv-badge-gray" };
  }
}

function formatCategoryMeta(category: string): {
  typeLabel: string;
  icon: string;
  iconBg: string;
} {
  switch (category) {
    case "NHAP_KHO":
      return {
        typeLabel: "Phiếu nhập kho",
        icon: "move_to_inbox",
        iconBg: "bg-[#e8f6f8] text-[#086880]",
      };
    case "KIEM_KE":
      return {
        typeLabel: "Phiếu kiểm kê",
        icon: "fact_check",
        iconBg: "bg-[#fffbeb] text-[#d97706]",
      };
    case "BAN_HANG":
      return {
        typeLabel: "Hóa đơn bán",
        icon: "receipt_long",
        iconBg: "bg-[#f0fdf4] text-[#15803d]",
      };
    default:
      return {
        typeLabel: "Chứng từ",
        icon: "description",
        iconBg: "bg-[#f1f5f9] text-[#475569]",
      };
  }
}

const ROLE_INFO: Record<
  RoleName,
  { title: string; department: string; badgeClass: string }
> = {
  BAN_THUOC: {
    title: "Dược sĩ Bán thuốc",
    department: "Quầy Bán lẻ & Tư vấn Dược",
    badgeClass: "kv-badge-primary",
  },
  QUAN_LY_KHO: {
    title: "Thủ kho Dược",
    department: "Kho Dược chuẩn GPP",
    badgeClass: "kv-badge-warning",
  },
  QUAN_LY: {
    title: "Quản lý Nhà thuốc",
    department: "Ban Quản lý & Điều hành",
    badgeClass: "kv-badge-success",
  },
};

function resolvePrimaryRole(roles: RoleName[]): RoleName {
  if (roles.includes("QUAN_LY")) return "QUAN_LY";
  if (roles.includes("QUAN_LY_KHO")) return "QUAN_LY_KHO";
  return "BAN_THUOC";
}

export default function ProfilePage() {
  const [summary, setSummary] = useState<MyProfileSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | "BAN_HANG" | "NHAP_KHO" | "KIEM_KE"
  >("ALL");

  const hasLoadedOnceRef = useRef(false);

  async function loadData(silent = false) {
    if (!silent && !hasLoadedOnceRef.current) {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await getMyProfileSummaryApi();
      setSummary(res.data);
      setFullName(res.data.user.fullName);
      setPhone(res.data.user.phone ?? "");
      hasLoadedOnceRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tải hồ sơ cá nhân.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData(false);
    const handleSync = () => void loadData(true);
    window.addEventListener("pharmacy-auth-updated", handleSync);
    window.addEventListener("pharmacy-db-updated", handleSync);
    return () => {
      window.removeEventListener("pharmacy-auth-updated", handleSync);
      window.removeEventListener("pharmacy-db-updated", handleSync);
    };
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await updateMyProfileApi({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
      });
      notify.success("Đã lưu thông tin hồ sơ cá nhân.");
      await loadData(true);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Lỗi cập nhật hồ sơ.");
    } finally {
      setSaving(false);
    }
  }

  const primaryRole: RoleName = useMemo(
    () => resolvePrimaryRole(summary?.user.roles ?? []),
    [summary?.user.roles]
  );

  const availableTabs = useMemo(() => {
    if (primaryRole === "BAN_THUOC") {
      return [{ id: "BAN_HANG" as const, label: "Hóa đơn bán hàng" }];
    }
    if (primaryRole === "QUAN_LY_KHO") {
      return [
        { id: "ALL" as const, label: "Tất cả chứng từ" },
        { id: "NHAP_KHO" as const, label: "Phiếu nhập kho" },
        { id: "KIEM_KE" as const, label: "Phiếu kiểm kê" },
      ];
    }
    return [
      { id: "ALL" as const, label: "Tất cả chứng từ" },
      { id: "BAN_HANG" as const, label: "Hóa đơn bán" },
      { id: "NHAP_KHO" as const, label: "Phiếu nhập kho" },
      { id: "KIEM_KE" as const, label: "Phiếu kiểm kê" },
    ];
  }, [primaryRole]);

  useEffect(() => {
    if (primaryRole === "BAN_THUOC") {
      setCategoryFilter("BAN_HANG");
    } else {
      setCategoryFilter("ALL");
    }
  }, [primaryRole]);

  if (loading && !summary) {
    return (
      <div className="kv-page">
        <div className="kv-card p-12 text-center text-[#677484]">
          Đang tải thông tin hồ sơ cá nhân...
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="kv-page">
        <div className="kv-card p-8 text-center text-[#dc2626] font-semibold">
          {error ?? "Không tải được thông tin hồ sơ."}
        </div>
      </div>
    );
  }

  const { user, stats, recentActivities } = summary;
  const roleInfo = ROLE_INFO[primaryRole];
  const staffCode = `NV${String(user.staffId || user.id).padStart(3, "0")}`;
  const initials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  const validActivities = recentActivities.filter((act) => {
    if (act.category === "DON_THUOC") return false;
    if (primaryRole === "BAN_THUOC") return act.category === "BAN_HANG";
    if (primaryRole === "QUAN_LY_KHO") {
      return act.category === "NHAP_KHO" || act.category === "KIEM_KE";
    }
    return true;
  });

  const filteredActivities = validActivities.filter(
    (act) => categoryFilter === "ALL" || act.category === categoryFilter
  );

  return (
    <div className="kv-page flex flex-col gap-5">
      {/* TOP IDENTITY & OPERATIONAL METRICS BANNER */}
      <section className="bg-white rounded-2xl border border-[#e2e8f0] shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-[#004860] via-[#086880] to-[#0d9488] px-6 flex items-center justify-between">
          <div className="flex items-center gap-2 text-white/90 text-[12.5px] font-medium">
            <span className="material-symbols-outlined text-[17px]">
              verified_user
            </span>
            <span>Hồ sơ Nhân sự • Nhà thuốc Minh Đức</span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white text-[12px] font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Đang trực ca
          </span>
        </div>

        <div className="px-6 pb-5 pt-3 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Avatar + Identity */}
          <div className="flex items-center gap-4">
            <div className="-mt-9 w-16 h-16 rounded-2xl bg-[#086880] ring-4 ring-white text-white text-[20px] font-bold flex items-center justify-center shadow-md shrink-0">
              {initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[20px] font-bold text-[#0f172a] m-0">
                  {user.fullName}
                </h1>
                <span className={`kv-badge ${roleInfo.badgeClass}`}>
                  {roleInfo.title}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-[#64748b] mt-1">
                <span>
                  Mã NV: <strong className="text-[#334155]">{staffCode}</strong>
                </span>
                <span>•</span>
                <span>
                  Tài khoản:{" "}
                  <strong className="text-[#334155]">@{user.username}</strong>
                </span>
                <span>•</span>
                <span>{roleInfo.department}</span>
              </div>
            </div>
          </div>

          {/* Horizontal KPI Pills inside Header */}
          <div className="flex flex-wrap items-center gap-3">
            {primaryRole === "BAN_THUOC" && (
              <>
                <div className="flex items-center gap-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#e8f6f8] text-[#086880] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      payments
                    </span>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748b]">
                      Doanh thu phụ trách
                    </div>
                    <div className="text-[17px] font-bold text-[#086880] tabular-nums">
                      {formatVnd(stats.totalSalesRevenue)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#f0fdf4] text-[#15803d] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      receipt_long
                    </span>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748b]">
                      Hóa đơn hoàn tất
                    </div>
                    <div className="text-[17px] font-bold text-[#15803d] tabular-nums">
                      {stats.completedInvoicesCount} đơn
                    </div>
                  </div>
                </div>
              </>
            )}

            {primaryRole === "QUAN_LY_KHO" && (
              <>
                <div className="flex items-center gap-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#e8f6f8] text-[#086880] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      move_to_inbox
                    </span>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748b]">
                      Phiếu nhập đã xác nhận
                    </div>
                    <div className="text-[17px] font-bold text-[#086880] tabular-nums">
                      {stats.confirmedReceiptsCount} phiếu
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#fffbeb] text-[#d97706] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      fact_check
                    </span>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748b]">
                      Phiếu kiểm kê kho
                    </div>
                    <div className="text-[17px] font-bold text-[#d97706] tabular-nums">
                      {stats.stocktakesCreatedCount} phiếu
                    </div>
                  </div>
                </div>
              </>
            )}

            {primaryRole === "QUAN_LY" && (
              <>
                <div className="flex items-center gap-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#e8f6f8] text-[#086880] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      payments
                    </span>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748b]">
                      Tổng doanh thu
                    </div>
                    <div className="text-[17px] font-bold text-[#086880] tabular-nums">
                      {formatVnd(stats.totalSalesRevenue)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#f0fdf4] text-[#15803d] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      move_to_inbox
                    </span>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748b]">
                      Phiếu nhập hoàn tất
                    </div>
                    <div className="text-[17px] font-bold text-[#15803d] tabular-nums">
                      {stats.confirmedReceiptsCount} phiếu
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#fffbeb] text-[#d97706] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      fact_check
                    </span>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#64748b]">
                      Phiếu kiểm kê
                    </div>
                    <div className="text-[17px] font-bold text-[#d97706] tabular-nums">
                      {stats.stocktakesCreatedCount} phiếu
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-[13px] font-medium">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-[#f0fdf4] border border-[#bbf7d0] text-[#15803d] text-[13px] font-medium flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">
            check_circle
          </span>
          <span>{notice}</span>
        </div>
      )}

      {/* MAIN 12-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT 4 COLUMNS: PERSONAL DETAILS & DUTIES */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#f1f5f9] flex items-center gap-2">
              <span className="material-symbols-outlined text-[19px] text-[#086880]">
                badge
              </span>
              <h2 className="text-[14px] font-semibold text-[#0f172a] m-0">
                Thông tin cá nhân
              </h2>
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="p-5 flex flex-col gap-3.5"
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[12px] font-medium text-[#64748b]">
                    Mã nhân sự
                  </span>
                  <input
                    type="text"
                    disabled
                    value={staffCode}
                    className="input-standard bg-[#f8fafc] text-[#475569] font-semibold"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[12px] font-medium text-[#64748b]">
                    Tên đăng nhập
                  </span>
                  <input
                    type="text"
                    disabled
                    value={user.username}
                    className="input-standard bg-[#f8fafc] text-[#475569]"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-[#64748b]">
                  Họ và tên nhân viên *
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="input-standard font-medium"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-[#64748b]">
                  Số điện thoại liên hệ
                </span>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09xxxxxxxx"
                  className="input-standard tabular-nums"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="kv-btn kv-btn-primary w-full h-9.5 mt-1 justify-center font-semibold"
              >
                <span className="material-symbols-outlined text-[17px]">
                  save
                </span>
                <span>{saving ? "Đang lưu..." : "Lưu thay đổi hồ sơ"}</span>
              </button>
            </form>
          </div>
        </div>

        {/* RIGHT 8 COLUMNS: ACTIVITY & DOCUMENT LOG */}
        <div className="lg:col-span-8">
          <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] overflow-hidden">
            <div className="px-5 pt-3 border-b border-[#e8eaed] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1">
                {availableTabs.map((tab) => {
                  const active = categoryFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategoryFilter(tab.id)}
                      className={`px-3.5 pb-3 pt-1 text-[13px] font-medium border-b-2 transition-colors cursor-pointer ${
                        active
                          ? "border-[#086880] text-[#086880] font-semibold"
                          : "border-transparent text-[#64748b] hover:text-[#0f172a]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span className="mb-2.5 rounded-lg bg-[#f1f5f9] text-[#475569] px-2.5 py-1 text-[12px] font-semibold tabular-nums">
                {filteredActivities.length} chứng từ
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="kv-table">
                <thead>
                  <tr className="kv-thead-Row">
                    <th>Mã chứng từ</th>
                    <th>Loại nghiệp vụ &amp; Nội dung</th>
                    <th>Thời gian</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredActivities.map((act) => {
                    const st = formatStatusLabel(act.status);
                    const meta = formatCategoryMeta(act.category);
                    return (
                      <tr key={act.id} className="kv-data-row">
                        <td>
                          <Link
                            href={act.href}
                            className="inline-flex items-center gap-2.5 font-bold text-[#086880] hover:underline tabular-nums"
                          >
                            <span
                              className={`w-8 h-8 rounded-lg ${meta.iconBg} flex items-center justify-center shrink-0`}
                            >
                              <span className="material-symbols-outlined text-[17px]">
                                {meta.icon}
                              </span>
                            </span>
                            <span>{act.title}</span>
                          </Link>
                        </td>
                        <td>
                          <div className="font-medium text-[#0f172a]">
                            {meta.typeLabel}
                          </div>
                          <div className="text-[12px] text-[#64748b]">
                            {act.subtitle}
                          </div>
                        </td>
                        <td className="text-[#475569] tabular-nums">
                          {formatDateTimeVi(act.timestamp)}
                        </td>
                        <td>
                          <span className={`kv-badge ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="text-right">
                          <Link
                            href={act.href}
                            className="kv-btn kv-btn-outline h-7.5 px-3 text-[12px]"
                          >
                            Xem chi tiết
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredActivities.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-12 text-center text-[#64748b]"
                      >
                        Chưa có chứng từ nào được ghi nhận trong mục này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
