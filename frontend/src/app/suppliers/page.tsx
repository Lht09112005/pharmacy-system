"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getMeApi,
  getSuppliersApi,
  createSupplierApi,
  updateSupplierApi,
  getGoodsReceiptsApi,
  type SupplierRecord,
  type GoodsReceiptRecord,
  type RoleName,
} from "@/lib/api-client";

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

function formatDateVn(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";
type SupplyHistoryFilter = "ALL" | "HAS_RECEIPTS" | "NO_RECEIPTS";
type SupplierDetailTab = "INFO" | "RECEIPTS";

export default function SuppliersPage() {
  const [roles, setRoles] = useState<RoleName[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [receipts, setReceipts] = useState<GoodsReceiptRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Left Filter Sidebar States (KiotViet #/Suppliers)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [historyFilter, setHistoryFilter] =
    useState<SupplyHistoryFilter>("ALL");

  // Master-Detail Expanded Row State
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<SupplierDetailTab>("INFO");

  // Modal Form State
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent && !hasLoadedOnceRef.current) {
      setLoading(true);
    }
    try {
      const [meRes, supRes, grRes] = await Promise.all([
        getMeApi().catch(() => null),
        getSuppliersApi(),
        getGoodsReceiptsApi().catch(() => ({ data: [] as GoodsReceiptRecord[] })),
      ]);
      if (meRes?.data) setRoles(meRes.data.roles);
      setSuppliers(supRes.data);
      setReceipts(grRes.data);
      hasLoadedOnceRef.current = true;
    } catch {
      // ignore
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

  const canManageSuppliers = roles.includes("QUAN_LY");
  const canCreateSuppliers = canManageSuppliers;
  const canSubmitSupplier =
    editingId !== null ? canManageSuppliers : canCreateSuppliers;
  const canImport = roles.includes("QUAN_LY_KHO");

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (q) {
        const matchName = s.name.toLowerCase().includes(q);
        const matchPhone = (s.phone ?? "").toLowerCase().includes(q);
        const matchAddr = (s.address ?? "").toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchAddr) return false;
      }
      if (statusFilter === "ACTIVE" && !s.isActive) return false;
      if (statusFilter === "INACTIVE" && s.isActive) return false;
      if (historyFilter === "HAS_RECEIPTS" && s.receiptCount <= 0) return false;
      if (historyFilter === "NO_RECEIPTS" && s.receiptCount > 0) return false;
      return true;
    });
  }, [suppliers, search, statusFilter, historyFilter]);

  const totalReceiptsSum = useMemo(
    () => filteredSuppliers.reduce((sum, s) => sum + s.receiptCount, 0),
    [filteredSuppliers]
  );

  function openCreateModal() {
    if (!canCreateSuppliers) return;
    setEditingId(null);
    setName("");
    setPhone("");
    setAddress("");
    setIsActive(true);
    setFormError(null);
    setShowModal(true);
  }

  function openEditModal(s: SupplierRecord, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (!canManageSuppliers) return;
    setEditingId(s.id);
    setName(s.name);
    setPhone(s.phone ?? "");
    setAddress(s.address ?? "");
    setIsActive(s.isActive);
    setFormError(null);
    setShowModal(true);
  }

  function handleToggleExpand(supplierId: number) {
    if (expandedId === supplierId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(supplierId);
    setDetailTab("INFO");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmitSupplier) return;
    if (!name.trim()) {
      setFormError("Tên nhà cung cấp dược là bắt buộc.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      if (editingId) {
        await updateSupplierApi(editingId, {
          name: name.trim(),
          phone: phone.trim() || null,
          address: address.trim() || null,
          isActive,
        });
        showToastMsg(`Đã cập nhật nhà cung cấp "${name.trim()}".`);
      } else {
        const res = await createSupplierApi({
          name: name.trim(),
          phone: phone.trim() || null,
          address: address.trim() || null,
          isActive,
        });
        setExpandedId(res.data.id);
        showToastMsg(`Đã thêm nhà cung cấp "${res.data.name}".`);
      }
      setShowModal(false);
      setEditingId(null);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Không thể lưu nhà cung cấp."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(s: SupplierRecord, e: React.MouseEvent) {
    e.stopPropagation();
    if (!canManageSuppliers) return;
    await updateSupplierApi(s.id, { isActive: !s.isActive });
    showToastMsg(
      `Đã chuyển trạng thái "${s.name}" sang ${!s.isActive ? "Đang hợp tác" : "Ngừng giao dịch"}.`
    );
    await loadData();
  }

  function handleExportCsv() {
    const rows = [
      [
        "Tên công ty dược",
        "Số điện thoại",
        "Địa chỉ",
        "Số phiếu nhập kho",
        "Trạng thái",
      ],
      ...filteredSuppliers.map((s) => [
        s.name,
        s.phone ?? "",
        s.address ?? "",
        String(s.receiptCount),
        s.isActive ? "Đang hợp tác" : "Ngừng giao dịch",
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
    link.download = `danh-sach-nha-cung-cap-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToastMsg(`Đã xuất ${filteredSuppliers.length} nhà cung cấp ra file CSV.`);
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
          <h1 className="kv-heading-page">Nhà cung cấp</h1>
          {!canCreateSuppliers && (
            <span className="kv-badge kv-badge-gray">Chế độ tra cứu</span>
          )}

          <div className="relative flex items-center flex-1 max-w-[440px]">
            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#677484] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên công ty dược, SĐT, địa chỉ..."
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
          {canCreateSuppliers && (
            <button
              type="button"
              onClick={openCreateModal}
              className="kv-btn kv-btn-success"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Thêm nhà cung cấp</span>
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
              <span>Tạo phiếu nhập kho</span>
            </Link>
          )}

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

      {/* ====================================================================
          MODAL FORM: CREATE / EDIT SUPPLIER
         ==================================================================== */}
      {canSubmitSupplier && showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-2xl w-full max-w-[520px] overflow-hidden">
            <div className="px-5 py-3.5 bg-[#f4f8fe] border-b border-[#dce8fa] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[19px] text-[#086880]">
                  domain_add
                </span>
                <h2 className="text-[15px] font-bold text-[#14171a] m-0">
                  {editingId
                    ? "Cập nhật thông tin nhà cung cấp"
                    : "Thêm nhà cung cấp mới"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-[#677484] hover:text-[#14171a] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
              {formError && (
                <div className="p-3 rounded-md bg-[#ffe5e5] border border-[#f8b4b4] text-[#990000] text-[12.5px] font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                  Tên công ty / Nhà cung cấp dược *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Công ty Cổ phần Dược Hậu Giang (DHG Pharma)"
                  className="input-standard w-full"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 02923891433"
                    className="input-standard w-full tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                    Trạng thái hợp tác
                  </label>
                  <label className="kv-radio-row h-[36px] px-3 rounded border border-[#cfd3d8] bg-[#f8fafd]">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                    />
                    <span className="font-medium text-[#14171a]">
                      Đang hợp tác cung ứng
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                  Địa chỉ trụ sở / kho phân phối
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="VD: 288 Bis Nguyễn Văn Cừ, Q. Ninh Kiều, TP. Cần Thơ"
                  className="input-standard w-full"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="kv-btn kv-btn-outline"
                >
                  Bỏ qua
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="kv-btn kv-btn-primary"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    save
                  </span>
                  <span>
                    {submitting
                      ? "Đang lưu..."
                      : editingId
                        ? "Lưu cập nhật"
                        : "Thêm nhà cung cấp"}
                  </span>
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
          {/* Card 1: Trạng thái hợp tác */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h3 className="kv-card-title blue-dot">Trạng thái hợp tác</h3>
            </div>
            <div className="kv-card-body">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "ACTIVE", label: "Đang hợp tác" },
                  { id: "INACTIVE", label: "Ngừng giao dịch" },
                ] as const
              ).map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="supplier-status-filter"
                    checked={statusFilter === opt.id}
                    onChange={() => setStatusFilter(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Card 2: Lịch sử cung ứng */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h3 className="kv-card-title blue-dot">Lịch sử cung ứng</h3>
            </div>
            <div className="kv-card-body">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "HAS_RECEIPTS", label: "Đã có phiếu nhập kho" },
                  { id: "NO_RECEIPTS", label: "Chưa phát sinh phiếu nhập" },
                ] as const
              ).map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="supplier-history-filter"
                    checked={historyFilter === opt.id}
                    onChange={() => setHistoryFilter(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Filter Reset Card */}
          {(statusFilter !== "ALL" || historyFilter !== "ALL" || search) && (
            <div className="kv-card">
              <div className="kv-card-body">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("ALL");
                    setHistoryFilter("ALL");
                    setSearch("");
                  }}
                  className="kv-btn kv-btn-outline h-8 text-[12px] w-full"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* RIGHT DATA GRID (.kv-table-wrap) */}
        <section className="kv-table-wrap">
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-10 text-center" />
                  <th>Tên nhà cung cấp dược</th>
                  <th>Số điện thoại</th>
                  <th>Địa chỉ</th>
                  <th className="text-right">Số phiếu nhập</th>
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
                      Đang tải danh sách nhà cung cấp...
                    </td>
                  </tr>
                ) : filteredSuppliers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-[#677484]"
                    >
                      Không tìm thấy nhà cung cấp phù hợp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((s) => {
                    const isExpanded = expandedId === s.id;
                    const supReceipts = receipts.filter(
                      (gr) => gr.supplierId === s.id
                    );
                    const totalImportVal = supReceipts
                      .filter((gr) => gr.status === "HOAN_TAT")
                      .reduce(
                        (sum, gr) => sum + Number(gr.totalAmount || 0),
                        0
                      );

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
                            {s.name}
                          </td>
                          <td className="tabular-nums text-[#3c444d]">
                            {s.phone ?? "—"}
                          </td>
                          <td className="text-[#3c444d] max-w-[300px] truncate">
                            {s.address ?? "—"}
                          </td>
                          <td className="text-right tabular-nums font-semibold text-[#14171a]">
                            {s.receiptCount}
                          </td>
                          <td>
                            {s.isActive ? (
                              <span className="kv-badge kv-badge-success">
                                Đang hợp tác
                              </span>
                            ) : (
                              <span className="kv-badge kv-badge-gray">
                                Ngừng giao dịch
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
                                  onClick={() => setDetailTab("INFO")}
                                  className={`kv-tab-btn ${
                                    detailTab === "INFO" ? "active" : ""
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    business
                                  </span>
                                  <span>Thông tin nhà cung cấp</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDetailTab("RECEIPTS")}
                                  className={`kv-tab-btn ${
                                    detailTab === "RECEIPTS" ? "active" : ""
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    inventory_2
                                  </span>
                                  <span>
                                    Lịch sử phiếu nhập kho (
                                    {supReceipts.length})
                                  </span>
                                </button>
                              </div>

                              <div className="kv-detail-body">
                                {detailTab === "INFO" ? (
                                  <div className="flex flex-col gap-4">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0] md:col-span-2">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Tên nhà cung cấp
                                        </div>
                                        <div className="text-[15px] font-bold text-[#14171a] mt-1">
                                          {s.name}
                                        </div>
                                      </div>

                                      <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0]">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Điện thoại
                                        </div>
                                        <div className="text-[15px] font-bold text-[#14171a] mt-1 tabular-nums">
                                          {s.phone ?? "Chưa cập nhật"}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      <div className="p-3.5 rounded-md border border-[#e2e8f0] md:col-span-2">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Địa chỉ
                                        </div>
                                        <div className="text-[13.5px] font-medium text-[#14171a] mt-1">
                                          {s.address ?? "Chưa cập nhật địa chỉ"}
                                        </div>
                                      </div>

                                      <div className="p-3.5 rounded-md border border-[#e2e8f0] flex items-center justify-between">
                                        <div>
                                          <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                            Tổng giá trị đã nhập
                                          </div>
                                          <div className="text-[15px] font-bold text-[#5ea632] mt-1 tabular-nums">
                                            {formatVnd(totalImportVal)}
                                          </div>
                                        </div>
                                        <span className="kv-badge kv-badge-primary">
                                          {s.receiptCount} phiếu
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
                                      {canManageSuppliers && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={(e) =>
                                              openEditModal(s, e)
                                            }
                                            className="kv-btn kv-btn-primary"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              edit
                                            </span>
                                            <span>Cập nhật</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) =>
                                              handleToggleActive(s, e)
                                            }
                                            className="kv-btn kv-btn-outline"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              {s.isActive
                                                ? "block"
                                                : "check_circle"}
                                            </span>
                                            <span>
                                              {s.isActive
                                                ? "Ngừng giao dịch"
                                                : "Kích hoạt lại"}
                                            </span>
                                          </button>
                                        </>
                                      )}
                                      {canImport && (
                                        <Link
                                          href="/goods-receipts"
                                          className="kv-btn kv-btn-outline-primary"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            move_to_inbox
                                          </span>
                                          <span>Tạo phiếu nhập kho</span>
                                        </Link>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-3">
                                    {supReceipts.length === 0 ? (
                                      <div className="p-4 rounded-md bg-[#f8fafd] border border-[#e2e8f0] text-[#677484] text-[13px]">
                                        Chưa có phiếu nhập kho nào từ nhà cung
                                        cấp <strong>{s.name}</strong>.
                                      </div>
                                    ) : (
                                      <div className="overflow-x-auto border border-[#e2e8f0] rounded-md">
                                        <table className="kv-table">
                                          <thead>
                                            <tr className="kv-thead-Row">
                                              <th>Ngày nhập</th>
                                              <th>Nhân viên kho</th>
                                              <th>Chi tiết lô thuốc nhập</th>
                                              <th className="text-right">
                                                Tổng tiền nhập
                                              </th>
                                              <th>Trạng thái</th>
                                              <th className="text-right">
                                                Thao tác
                                              </th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {supReceipts.map((gr) => (
                                              <tr
                                                key={gr.id}
                                                className="kv-data-row"
                                              >
                                                <td className="tabular-nums font-medium text-[#14171a]">
                                                  {formatDateVn(
                                                    gr.completedAt ??
                                                      gr.createdAt
                                                  )}
                                                </td>
                                                <td className="text-[#3c444d]">
                                                  {gr.staff.fullName}
                                                </td>
                                                <td className="text-[12px] text-[#3c444d] max-w-[380px]">
                                                  {gr.items
                                                    .map(
                                                      (it) =>
                                                        `${it.medicine.name} (Lô ${it.expectedBatchNumber}: +${it.quantity} ${it.medicine.unit})`
                                                    )
                                                    .join(", ")}
                                                </td>
                                                <td className="text-right font-semibold text-[#14171a] tabular-nums">
                                                  {formatVnd(gr.totalAmount)}
                                                </td>
                                                <td>
                                                  {gr.status === "HOAN_TAT" ? (
                                                    <span className="kv-badge kv-badge-success">
                                                      Đã nhập kho
                                                    </span>
                                                  ) : gr.status === "NHAP" ? (
                                                    <span className="kv-badge kv-badge-warning">
                                                      Phiếu nháp
                                                    </span>
                                                  ) : (
                                                    <span className="kv-badge kv-badge-gray">
                                                      Đã hủy
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="text-right">
                                                  <Link
                                                    href={`/goods-receipts/${gr.id}`}
                                                    className="kv-btn kv-btn-outline h-7 px-2.5 text-[12px]"
                                                  >
                                                    Xem phiếu nhập →
                                                  </Link>
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}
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
