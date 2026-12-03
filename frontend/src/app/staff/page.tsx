"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  getUsersApi,
  createUserApi,
  updateUserApi,
  updateUserRolesApi,
  getStoredAuthUserOrNull,
  type AuthUser,
  type StaffRecord,
  type RoleName,
} from "@/lib/api-client";

const ROLE_OPTIONS: ReadonlyArray<{
  code: RoleName;
  label: string;
  badgeCls: string;
  description: string;
}> = [
  {
    code: "BAN_THUOC",
    label: "Nhân viên bán thuốc",
    badgeCls: "kv-badge kv-badge-primary",
    description:
      "Tư vấn đơn thuốc, lập & xác nhận hóa đơn bán thuốc tại quầy, quản lý khách hàng.",
  },
  {
    code: "QUAN_LY_KHO",
    label: "Nhân viên quản lý kho",
    badgeCls: "kv-badge kv-badge-warning",
    description:
      "Tạo & xác nhận phiếu nhập kho lô thuốc, lập phiếu kiểm kê kho định kỳ và gửi duyệt.",
  },
  {
    code: "QUAN_LY",
    label: "Quản lý nhà thuốc",
    badgeCls: "kv-badge kv-badge-success",
    description:
      "Quản trị danh mục thuốc & giá bán, nhà cung cấp, duyệt phiếu kiểm kê, phân quyền nhân sự & xem báo cáo doanh thu.",
  },
];

function getRoleMeta(role: RoleName) {
  return (
    ROLE_OPTIONS.find((r) => r.code === role) ?? {
      code: role,
      label: role,
      badgeCls: "kv-badge kv-badge-gray",
      description: "",
    }
  );
}

type RoleFilter = "ALL" | RoleName;
type WorkStatusFilter = "ALL" | "ACTIVE" | "INACTIVE";
type StaffDetailTab = "PROFILE" | "RBAC";

export default function StaffPage() {
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Left Filter Sidebar States (KiotViet #/Users)
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<WorkStatusFilter>("ALL");

  // Master-Detail Expanded Row State
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<StaffDetailTab>("PROFILE");

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<RoleName[]>(["BAN_THUOC"]);
  const [submitting, setSubmitting] = useState(false);

  // Edit Profile Modal State
  const [editingStaff, setEditingStaff] = useState<StaffRecord | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent && !hasLoadedOnceRef.current) {
      setLoading(true);
    }
    setCurrentUser(getStoredAuthUserOrNull());
    try {
      const res = await getUsersApi();
      setStaffList(res.data);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách nhân viên."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
    const onSync = () => void loadData(true);
    window.addEventListener("pharmacy-db-updated", onSync);
    window.addEventListener("pharmacy-auth-updated", onSync);
    return () => {
      window.removeEventListener("pharmacy-db-updated", onSync);
      window.removeEventListener("pharmacy-auth-updated", onSync);
    };
  }, [loadData]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffList.filter((s) => {
      if (q) {
        const matchName = s.fullName.toLowerCase().includes(q);
        const matchUser = (s.account?.username ?? "").toLowerCase().includes(q);
        const matchPhone = (s.phone ?? "").toLowerCase().includes(q);
        if (!matchName && !matchUser && !matchPhone) return false;
      }
      if (roleFilter !== "ALL") {
        if (!s.account?.roles.includes(roleFilter)) return false;
      }
      if (statusFilter === "ACTIVE" && !s.isActive) return false;
      if (statusFilter === "INACTIVE" && s.isActive) return false;
      return true;
    });
  }, [staffList, search, roleFilter, statusFilter]);

  const activeCount = useMemo(
    () => filteredStaff.filter((s) => s.isActive).length,
    [filteredStaff]
  );

  const activeManagerCount = useMemo(
    () =>
      staffList.filter(
        (s) =>
          s.isActive &&
          s.account?.isActive &&
          s.account.roles.includes("QUAN_LY")
      ).length,
    [staffList]
  );

  function handleToggleExpand(staffId: number) {
    if (expandedId === staffId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(staffId);
    setDetailTab("PROFILE");
  }

  function openCreateModal() {
    setFullName("");
    setPhone("");
    setUsername("");
    setPassword("");
    setSelectedRoles(["BAN_THUOC"]);
    setErrorBanner(null);
    setShowCreateModal(true);
  }

  function openEditModal(staff: StaffRecord, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    setEditingStaff(staff);
    setEditFullName(staff.fullName);
    setEditPhone(staff.phone ?? "");
    setErrorBanner(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !username.trim()) {
      setErrorBanner("Họ và tên nhân viên và tên đăng nhập là bắt buộc.");
      return;
    }
    if (selectedRoles.length === 0) {
      setErrorBanner("Vui lòng chọn ít nhất 1 vai trò hệ thống.");
      return;
    }
    setSubmitting(true);
    setErrorBanner(null);
    try {
      const res = await createUserApi({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        username: username.trim(),
        password,
        roles: selectedRoles,
      });
      setShowCreateModal(false);
      setExpandedId(res.data.id);
      await loadData();
      showToastMsg(
        `Đã thêm nhân viên "${res.data.fullName}" (@${res.data.account?.username}).`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Lỗi tạo nhân viên mới."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStaff || !editFullName.trim()) return;
    setSubmitting(true);
    setErrorBanner(null);
    try {
      await updateUserApi(editingStaff.id, {
        fullName: editFullName.trim(),
        phone: editPhone.trim() || null,
      });
      setEditingStaff(null);
      await loadData();
      showToastMsg(`Đã cập nhật hồ sơ nhân viên "${editFullName.trim()}".`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Lỗi cập nhật thông tin nhân viên."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleRole(
    staff: StaffRecord,
    role: RoleName,
    e?: React.MouseEvent
  ) {
    if (e) e.stopPropagation();
    if (!staff.account) return;
    const current = staff.account.roles;
    const next = current.includes(role)
      ? current.filter((r) => r !== role)
      : [...current, role];
    if (next.length === 0) {
      setErrorBanner(
        "Mỗi tài khoản phải được gán ít nhất 1 vai trò ."
      );
      return;
    }
    try {
      await updateUserRolesApi(staff.id, next);
      await loadData();
      showToastMsg(
        `Đã cập nhật quyền của ${staff.fullName}: ${next
          .map((r) => getRoleMeta(r).label)
          .join(", ")}.`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Không thể cập nhật phân quyền."
      );
    }
  }

  async function handleToggleActive(staff: StaffRecord, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    try {
      await updateUserApi(staff.id, {
        isActive: !staff.isActive,
        accountActive: !staff.isActive,
      });
      await loadData();
      showToastMsg(
        `Đã ${!staff.isActive ? "mở khóa" : "khóa"} tài khoản của ${staff.fullName}.`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Không thể thay đổi trạng thái làm việc."
      );
    }
  }

  function handleExportCsv() {
    const rows = [
      [
        "Họ và tên",
        "Số điện thoại",
        "Tài khoản",
        "Vai trò hệ thống",
        "Trạng thái",
      ],
      ...filteredStaff.map((s) => [
        s.fullName,
        s.phone ?? "",
        s.account?.username ?? "",
        (s.account?.roles ?? []).map((r) => getRoleMeta(r).label).join(" | "),
        s.isActive ? "Đang làm việc" : "Đã khóa / Ngừng làm việc",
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
    const link = document.createElement("a");
    link.href = url;
    link.download = `nhan-vien-phan-quyen-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToastMsg(`Đã xuất ${filteredStaff.length} hồ sơ nhân viên ra file CSV.`);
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
          HEADER ACTION BAR (.kv-header-actions)
         ==================================================================== */}
      <div className="kv-header-actions">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <h1 className="kv-heading-page">Nhân viên &amp; Phân quyền (RBAC)</h1>

          <div className="relative flex items-center flex-1 max-w-[440px]">
            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#677484] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo họ tên, tên đăng nhập, SĐT..."
              className="input-standard w-full pl-9 pr-8 h-[34px]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 text-[#677484] hover:text-[#14171a] cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <span className="material-symbols-outlined text-[16px]">
                  close
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="kv-btn kv-btn-success"
          >
            <span className="material-symbols-outlined text-[18px]">
              person_add
            </span>
            <span>Thêm nhân viên</span>
          </button>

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
        </div>
      </div>

      {errorBanner && (
        <div className="mb-3.5 p-3 rounded-md bg-[#ffe5e5] border border-[#f8b4b4] text-[#990000] text-[13px] font-medium flex items-center justify-between">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="font-bold px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ====================================================================
          MODAL 1: CREATE STAFF + ACCOUNT + ROLES
         ==================================================================== */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-2xl w-full max-w-[580px] overflow-hidden">
            <div className="px-5 py-3.5 bg-[#f4f8fe] border-b border-[#dce8fa] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[19px] text-[#086880]">
                  person_add
                </span>
                <h2 className="text-[15px] font-bold text-[#14171a] m-0">
                  Thêm nhân viên &amp; Cấp tài khoản hệ thống
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-[#677484] hover:text-[#14171a] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                    Họ và tên nhân viên *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="VD: DS. Phạm Quốc Bảo"
                    className="input-standard w-full"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 0912345678"
                    className="input-standard w-full tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                    Tên đăng nhập *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="VD: duocsi02"
                    className="input-standard w-full"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                    Mật khẩu khởi tạo *
                  </label>
                  <input
                    type="text"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-standard w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#14171a] mb-2">
                  Phân quyền vai trò  *
                </label>
                <div className="flex flex-col gap-2">
                  {ROLE_OPTIONS.map((role) => {
                    const checked = selectedRoles.includes(role.code);
                    return (
                      <label
                        key={role.code}
                        className={`p-3 rounded-md border cursor-pointer flex items-start gap-2.5 transition-colors ${
                          checked
                            ? "bg-[#e8f6f8] border-[#086880]"
                            : "bg-[#f8fafd] border-[#e2e8f0]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedRoles((prev) => [...prev, role.code]);
                            } else {
                              setSelectedRoles((prev) =>
                                prev.filter((r) => r !== role.code)
                              );
                            }
                          }}
                          className="mt-0.5 accent-[#086880]"
                        />
                        <div>
                          <div className="font-semibold text-[13px] text-[#14171a] flex items-center gap-2">
                            <span>{role.label}</span>
                            <code className="text-[11px] text-[#086880]">
                              {role.code}
                            </code>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="kv-btn kv-btn-outline"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="kv-btn kv-btn-primary"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    save
                  </span>
                  <span>{submitting ? "Đang tạo..." : "Lưu nhân viên"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 2: EDIT STAFF PROFILE
         ==================================================================== */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-2xl w-full max-w-[460px] overflow-hidden">
            <div className="px-5 py-3.5 bg-[#f4f8fe] border-b border-[#dce8fa] flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#14171a] m-0">
                Cập nhật hồ sơ nhân viên
              </h2>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="text-[#677484] hover:text-[#14171a] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 flex flex-col gap-4">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                  Họ và tên nhân viên *
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="input-standard w-full"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                  Số điện thoại
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="input-standard w-full tabular-nums"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="kv-btn kv-btn-outline"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="kv-btn kv-btn-primary"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          2-COLUMN MASTER-DETAIL WORKSPACE (.kv-main-content)
         ==================================================================== */}
      <div className="kv-main-content">
        {/* LEFT FILTER SIDEBAR (.kv-sidebar-filter) */}
        <aside className="kv-sidebar-filter">
          {/* Card 1: Vai trò hệ thống */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h3 className="kv-card-title blue-dot">Vai trò hệ thống</h3>
            </div>
            <div className="kv-card-body">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "BAN_THUOC", label: "Nhân viên bán thuốc" },
                  { id: "QUAN_LY_KHO", label: "Nhân viên quản lý kho" },
                  { id: "QUAN_LY", label: "Quản lý nhà thuốc" },
                ] as const
              ).map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="staff-role-filter"
                    checked={roleFilter === opt.id}
                    onChange={() => setRoleFilter(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Card 2: Trạng thái làm việc */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h3 className="kv-card-title blue-dot">Trạng thái làm việc</h3>
            </div>
            <div className="kv-card-body">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "ACTIVE", label: "Đang làm việc" },
                  { id: "INACTIVE", label: "Đã khóa / Ngừng làm việc" },
                ] as const
              ).map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="staff-status-filter"
                    checked={statusFilter === opt.id}
                    onChange={() => setStatusFilter(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {(roleFilter !== "ALL" || statusFilter !== "ALL" || search) && (
            <button
              type="button"
              onClick={() => {
                setRoleFilter("ALL");
                setStatusFilter("ALL");
                setSearch("");
              }}
              className="kv-btn kv-btn-outline h-8 text-[12px] w-full"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </aside>

        {/* RIGHT DATA GRID (.kv-table-wrap) */}
        <section className="kv-table-wrap">
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-10 text-center" />
                  <th>Họ và tên nhân viên</th>
                  <th>Tên đăng nhập</th>
                  <th>Số điện thoại</th>
                  <th>Vai trò được gán</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-[#677484]"
                    >
                      Đang tải danh sách nhân viên...
                    </td>
                  </tr>
                ) : filteredStaff.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-[#677484]"
                    >
                      Không tìm thấy nhân viên nào phù hợp với điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((s) => {
                    const isExpanded = expandedId === s.id;
                    const assignedRoles = s.account?.roles ?? [];

                    return (
                      <React.Fragment key={s.id}>
                        <tr
                          onClick={() => handleToggleExpand(s.id)}
                          className={`kv-data-row ${
                            isExpanded ? "is-expanded" : ""
                          }`}
                        >
                          <td className="text-center text-[#677484]">
                            <span className="material-symbols-outlined text-[18px] align-middle">
                              {isExpanded ? "expand_more" : "chevron_right"}
                            </span>
                          </td>
                          <td className="font-semibold text-[#14171a]">
                            {s.fullName}
                          </td>
                          <td>
                            {s.account ? (
                              <span className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#e2e8f0] font-mono text-[12px] text-[#14171a]">
                                @{s.account.username}
                              </span>
                            ) : (
                              <span className="text-[#99a2ad]">Chưa cấp</span>
                            )}
                          </td>
                          <td className="tabular-nums text-[#3c444d]">
                            {s.phone ?? "—"}
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1.5">
                              {assignedRoles.map((r) => {
                                const meta = getRoleMeta(r);
                                return (
                                  <span key={r} className={meta.badgeCls}>
                                    {meta.label}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          <td>
                            {s.isActive ? (
                              <span className="kv-badge kv-badge-success">
                                Đang làm việc
                              </span>
                            ) : (
                              <span className="kv-badge kv-badge-danger">
                                Đã khóa
                              </span>
                            )}
                          </td>
                        </tr>

                        {/* INLINE EXPANDED MASTER-DETAIL ROW (.kv-detail-cell) */}
                        {isExpanded && (
                          <tr>
                            <td colSpan={6} className="kv-detail-cell">
                              <div className="kv-detail-tabs">
                                <button
                                  type="button"
                                  onClick={() => setDetailTab("PROFILE")}
                                  className={`kv-tab-btn ${
                                    detailTab === "PROFILE" ? "active" : ""
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    badge
                                  </span>
                                  <span>
                                    Hồ sơ nhân viên &amp; Tài khoản
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDetailTab("RBAC")}
                                  className={`kv-tab-btn ${
                                    detailTab === "RBAC" ? "active" : ""
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    admin_panel_settings
                                  </span>
                                  <span>
                                    Phân quyền vai trò
                                  </span>
                                </button>
                              </div>

                              <div className="kv-detail-body">
                                {detailTab === "PROFILE" ? (
                                  <div className="flex flex-col gap-4">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0]">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Họ và tên
                                        </div>
                                        <div className="text-[15px] font-bold text-[#14171a] mt-1">
                                          {s.fullName}
                                        </div>
                                      </div>

                                      <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0]">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Số điện thoại
                                        </div>
                                        <div className="text-[15px] font-bold text-[#14171a] mt-1 tabular-nums">
                                          {s.phone ?? "Chưa cập nhật"}
                                        </div>
                                      </div>

                                      <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0]">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Tài khoản đăng nhập
                                        </div>
                                        <div className="text-[15px] font-bold text-[#14171a] mt-1 font-mono">
                                          {s.account
                                            ? `@${s.account.username}`
                                            : "Chưa cấp"}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e2e8f0]">
                                      <div className="text-[12.5px] text-[#677484]">
                                        Trạng thái hoạt động:{" "}
                                        <strong className="text-[#14171a]">
                                          {s.isActive
                                            ? "Đang làm việc & Cho phép đăng nhập"
                                            : "Tài khoản đang bị khóa"}
                                        </strong>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={(e) => openEditModal(s, e)}
                                          className="kv-btn kv-btn-primary"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            edit
                                          </span>
                                          <span>Cập nhật hồ sơ</span>
                                        </button>
                                        {(() => {
                                          const isSelf =
                                            currentUser?.staffId === s.id;
                                          const isLastActiveManager =
                                            s.isActive &&
                                            s.account?.isActive &&
                                            s.account?.roles.includes(
                                              "QUAN_LY"
                                            ) &&
                                            activeManagerCount <= 1;
                                          const disableLock =
                                            s.isActive &&
                                            Boolean(
                                              isSelf || isLastActiveManager
                                            );
                                          const lockTitle = isSelf
                                            ? "Không thể tự khóa tài khoản đang đăng nhập"
                                            : isLastActiveManager
                                              ? "Không thể khóa Quản lý (QUAN_LY) đang hoạt động cuối cùng"
                                              : undefined;
                                          return (
                                            <button
                                              type="button"
                                              disabled={disableLock}
                                              title={lockTitle}
                                              onClick={(e) =>
                                                handleToggleActive(s, e)
                                              }
                                              className={`kv-btn ${
                                                s.isActive
                                                  ? "kv-btn-danger"
                                                  : "kv-btn-success"
                                              } ${
                                                disableLock
                                                  ? "opacity-50 cursor-not-allowed"
                                                  : ""
                                              }`}
                                            >
                                              <span className="material-symbols-outlined text-[16px]">
                                                {s.isActive
                                                  ? "lock"
                                                  : "lock_open"}
                                              </span>
                                              <span>
                                                {s.isActive
                                                  ? isSelf
                                                    ? "Tài khoản đang dùng"
                                                    : isLastActiveManager
                                                      ? "Quản lý duy nhất"
                                                      : "Khóa tài khoản"
                                                  : "Mở khóa tài khoản"}
                                              </span>
                                            </button>
                                          );
                                        })()}
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-3">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                      {ROLE_OPTIONS.map((role) => {
                                        const hasRole =
                                          s.account?.roles.includes(role.code);
                                        return (
                                          <div
                                            key={role.code}
                                            className={`p-4 rounded-md border flex flex-col justify-between gap-3 ${
                                              hasRole
                                                ? "bg-[#e8f6f8] border-[#086880]"
                                                : "bg-[#f8fafd] border-[#e2e8f0]"
                                            }`}
                                          >
                                            <div>
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-[13.5px] text-[#14171a]">
                                                  {role.label}
                                                </span>
                                                <code className="text-[11px] font-semibold text-[#086880]">
                                                  {role.code}
                                                </code>
                                              </div>
                                            </div>

                                            {(() => {
                                              const isSelfManager =
                                                hasRole &&
                                                role.code === "QUAN_LY" &&
                                                currentUser?.staffId === s.id;
                                              const isLastManagerRole =
                                                hasRole &&
                                                role.code === "QUAN_LY" &&
                                                s.isActive &&
                                                s.account?.isActive &&
                                                activeManagerCount <= 1;
                                              const disableRoleRemove = Boolean(
                                                isSelfManager ||
                                                  isLastManagerRole
                                              );
                                              return (
                                                <button
                                                  type="button"
                                                  disabled={disableRoleRemove}
                                                  title={
                                                    isSelfManager
                                                      ? "Không thể tự gỡ quyền Quản lý của chính mình"
                                                      : isLastManagerRole
                                                        ? "Hệ thống bắt buộc có ít nhất 1 Quản lý đang hoạt động"
                                                        : undefined
                                                  }
                                                  onClick={(e) =>
                                                    handleToggleRole(
                                                      s,
                                                      role.code,
                                                      e
                                                    )
                                                  }
                                                  className={`kv-btn w-full ${
                                                    hasRole
                                                      ? "kv-btn-primary"
                                                      : "kv-btn-outline"
                                                  } ${
                                                    disableRoleRemove
                                                      ? "opacity-60 cursor-not-allowed"
                                                      : ""
                                                  }`}
                                                >
                                                  <span className="material-symbols-outlined text-[16px]">
                                                    {hasRole
                                                      ? "check_circle"
                                                      : "add_circle"}
                                                  </span>
                                                  <span>
                                                    {hasRole
                                                      ? disableRoleRemove
                                                        ? "Đang cấp quyền (Bắt buộc giữ)"
                                                        : "Đang cấp quyền (Nhấn để gỡ)"
                                                      : "Cấp vai trò này"}
                                                  </span>
                                                </button>
                                              );
                                            })()}
                                          </div>
                                        );
                                      })}
                                    </div>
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
