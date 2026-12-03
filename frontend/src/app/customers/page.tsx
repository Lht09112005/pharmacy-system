"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getMeApi,
  getCustomersApi,
  createCustomerApi,
  updateCustomerApi,
  getSalesApi,
  type CustomerRecord,
  type InvoiceRecord,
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

type TransactionGroupFilter = "ALL" | "HAS_INVOICES" | "NEW";
type ContactFilter = "ALL" | "WITH_PHONE" | "NO_PHONE";
type CustomerDetailTab = "INFO" | "HISTORY";

export default function CustomersPage() {
  const [roles, setRoles] = useState<RoleName[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Left Filter Sidebar States (KiotViet #/Customers)
  const [txFilter, setTxFilter] = useState<TransactionGroupFilter>("ALL");
  const [contactFilter, setContactFilter] = useState<ContactFilter>("ALL");

  // Master-Detail Expanded Row State
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<CustomerDetailTab>("INFO");

  // Modal Form State
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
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
      const [meRes, custRes, salesRes] = await Promise.all([
        getMeApi().catch(() => null),
        getCustomersApi(),
        getSalesApi().catch(() => ({ data: [] as InvoiceRecord[] })),
      ]);
      if (meRes?.data) setRoles(meRes.data.roles);
      setCustomers(custRes.data);
      setInvoices(salesRes.data);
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

  const canEditCustomer =
    roles.includes("BAN_THUOC") || roles.includes("QUAN_LY");

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (q) {
        const matchName = c.fullName.toLowerCase().includes(q);
        const matchPhone = (c.phone ?? "").toLowerCase().includes(q);
        if (!matchName && !matchPhone) return false;
      }
      if (txFilter === "HAS_INVOICES" && c.invoiceCount <= 0) return false;
      if (txFilter === "NEW" && c.invoiceCount > 0) return false;
      if (contactFilter === "WITH_PHONE" && !c.phone) return false;
      if (contactFilter === "NO_PHONE" && Boolean(c.phone)) return false;
      return true;
    });
  }, [customers, search, txFilter, contactFilter]);

  const totalSpentSum = useMemo(
    () =>
      filteredCustomers.reduce((sum, c) => sum + Number(c.totalSpent || 0), 0),
    [filteredCustomers]
  );

  const totalInvoicesSum = useMemo(
    () => filteredCustomers.reduce((sum, c) => sum + c.invoiceCount, 0),
    [filteredCustomers]
  );

  function openCreateModal() {
    setEditingId(null);
    setFullName("");
    setPhone("");
    setFormError(null);
    setShowModal(true);
  }

  function openEditModal(c: CustomerRecord, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    setEditingId(c.id);
    setFullName(c.fullName);
    setPhone(c.phone ?? "");
    setFormError(null);
    setShowModal(true);
  }

  function handleToggleExpand(customerId: number) {
    if (expandedId === customerId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(customerId);
    setDetailTab("INFO");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      setFormError("Họ và tên khách hàng là bắt buộc.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      if (editingId) {
        await updateCustomerApi(editingId, {
          fullName: fullName.trim(),
          phone: phone.trim() || null,
        });
        showToastMsg(`Đã cập nhật thông tin khách hàng "${fullName.trim()}".`);
      } else {
        const res = await createCustomerApi({
          fullName: fullName.trim(),
          phone: phone.trim() || null,
        });
        setExpandedId(res.data.id);
        showToastMsg(`Đã thêm khách hàng mới "${res.data.fullName}".`);
      }
      setShowModal(false);
      setEditingId(null);
      setFullName("");
      setPhone("");
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Không thể lưu thông tin khách hàng."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleExportCsv() {
    const rows = [
      [
        "Họ và tên",
        "Số điện thoại",
        "Số hóa đơn mua thuốc",
        "Tổng chi tiêu hoàn tất (VND)",
      ],
      ...filteredCustomers.map((c) => [
        c.fullName,
        c.phone ?? "",
        String(c.invoiceCount),
        String(c.totalSpent),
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
    link.download = `danh-sach-khach-hang-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToastMsg(`Đã xuất ${filteredCustomers.length} khách hàng ra file CSV.`);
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
          <h1 className="kv-heading-page">Khách hàng</h1>

          <div className="relative flex items-center flex-1 max-w-[420px]">
            <span className="material-symbols-outlined absolute left-3 text-[18px] text-[#677484] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo họ tên hoặc số điện thoại khách hàng..."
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
          {canEditCustomer && (
            <button
              type="button"
              onClick={openCreateModal}
              className="kv-btn kv-btn-success"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Thêm khách hàng</span>
            </button>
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
          MODAL FORM: CREATE / EDIT CUSTOMER
         ==================================================================== */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-2xl w-full max-w-[480px] overflow-hidden">
            <div className="px-5 py-3.5 bg-[#f4f8fe] border-b border-[#dce8fa] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[19px] text-[#086880]">
                  person_add
                </span>
                <h2 className="text-[15px] font-bold text-[#14171a] m-0">
                  {editingId
                    ? "Cập nhật thông tin khách hàng"
                    : "Thêm khách hàng mới"}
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
                  Họ và tên khách hàng *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="VD: Nguyễn Thị Thu Lan"
                  className="input-standard w-full"
                />
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#14171a] mb-1.5">
                  Số điện thoại liên hệ
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="VD: 0909123456"
                  className="input-standard w-full tabular-nums"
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
                        : "Lưu khách hàng"}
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
          {/* Card 1: Phân nhóm giao dịch */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h3 className="kv-card-title blue-dot">Phân nhóm giao dịch</h3>
            </div>
            <div className="kv-card-body">
              {(
                [
                  { id: "ALL", label: "Tất cả khách hàng" },
                  { id: "HAS_INVOICES", label: "Đã có giao dịch mua thuốc" },
                  { id: "NEW", label: "Chưa có hóa đơn" },
                ] as const
              ).map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="customer-tx-filter"
                    checked={txFilter === opt.id}
                    onChange={() => setTxFilter(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Card 2: Thông tin liên hệ */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h3 className="kv-card-title blue-dot">Thông tin liên hệ</h3>
            </div>
            <div className="kv-card-body">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "WITH_PHONE", label: "Có lưu SĐT" },
                  { id: "NO_PHONE", label: "Không lưu SĐT" },
                ] as const
              ).map((opt) => (
                <label key={opt.id} className="kv-radio-row">
                  <input
                    type="radio"
                    name="customer-contact-filter"
                    checked={contactFilter === opt.id}
                    onChange={() => setContactFilter(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {(txFilter !== "ALL" || contactFilter !== "ALL" || search) && (
            <button
              type="button"
              onClick={() => {
                setTxFilter("ALL");
                setContactFilter("ALL");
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
                  <th>Tên khách hàng</th>
                  <th>Điện thoại</th>
                  <th className="text-right">Số lần mua thuốc</th>
                  <th className="text-right">Tổng chi tiêu tích lũy</th>
                  <th>Nhóm khách</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-[#677484]"
                    >
                      Đang tải danh sách khách hàng...
                    </td>
                  </tr>
                ) : filteredCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-[#677484]"
                    >
                      Không tìm thấy khách hàng nào phù hợp với điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => {
                    const isExpanded = expandedId === c.id;
                    const custInvoices = invoices.filter(
                      (inv) =>
                        inv.customerId === c.id && inv.status === "HOAN_TAT"
                    );

                    return (
                      <React.Fragment key={c.id}>
                        <tr
                          onClick={() => handleToggleExpand(c.id)}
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
                            {c.fullName}
                          </td>
                          <td className="tabular-nums text-[#3c444d]">
                            {c.phone ?? (
                              <span className="text-[#99a2ad]">Chưa lưu SĐT</span>
                            )}
                          </td>
                          <td className="text-right tabular-nums font-medium text-[#14171a]">
                            {c.invoiceCount} lần
                          </td>
                          <td className="text-right tabular-nums font-semibold text-[#14171a]">
                            {formatVnd(c.totalSpent)}
                          </td>
                          <td>
                            {c.invoiceCount > 0 ? (
                              <span className="kv-badge kv-badge-success">
                                Đã mua thuốc ({c.invoiceCount} lần)
                              </span>
                            ) : (
                              <span className="kv-badge kv-badge-gray">
                                Khách mới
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
                                    badge
                                  </span>
                                  <span>Thông tin khách hàng</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDetailTab("HISTORY")}
                                  className={`kv-tab-btn ${
                                    detailTab === "HISTORY" ? "active" : ""
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    receipt_long
                                  </span>
                                  <span>
                                    Lịch sử mua thuốc (
                                    {custInvoices.length})
                                  </span>
                                </button>
                              </div>

                              <div className="kv-detail-body">
                                {detailTab === "INFO" ? (
                                  <div className="flex flex-col gap-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0]">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Họ và tên khách hàng
                                        </div>
                                        <div className="text-[15px] font-bold text-[#14171a] mt-1">
                                          {c.fullName}
                                        </div>
                                      </div>

                                      <div className="p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0]">
                                        <div className="text-[11.5px] text-[#677484] uppercase font-semibold">
                                          Số điện thoại liên hệ
                                        </div>
                                        <div className="text-[15px] font-bold text-[#14171a] mt-1 tabular-nums">
                                          {c.phone ?? "Chưa cập nhật"}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div className="p-3.5 rounded-md border border-[#e2e8f0] flex items-center justify-between">
                                        <div>
                                          <div className="text-[12px] text-[#677484]">
                                            Tổng số lần giao dịch mua thuốc
                                          </div>
                                          <div className="text-[16px] font-bold text-[#14171a] mt-0.5 tabular-nums">
                                            {c.invoiceCount} lần
                                          </div>
                                        </div>
                                        <span className="material-symbols-outlined text-[24px] text-[#086880]">
                                          shopping_bag
                                        </span>
                                      </div>

                                      <div className="p-3.5 rounded-md border border-[#e2e8f0] flex items-center justify-between">
                                        <div>
                                          <div className="text-[12px] text-[#677484]">
                                            Tổng chi tiêu tích lũy
                                          </div>
                                          <div className="text-[16px] font-bold text-[#5ea632] mt-0.5 tabular-nums">
                                            {formatVnd(c.totalSpent)}
                                          </div>
                                        </div>
                                        <span className="material-symbols-outlined text-[24px] text-[#5ea632]">
                                          payments
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
                                      {canEditCustomer && (
                                        <button
                                          type="button"
                                          onClick={(e) => openEditModal(c, e)}
                                          className="kv-btn kv-btn-primary"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            edit
                                          </span>
                                          <span>Cập nhật</span>
                                        </button>
                                      )}
                                      <Link
                                        href="/sales"
                                        className="kv-btn kv-btn-outline-primary"
                                      >
                                        <span className="material-symbols-outlined text-[16px]">
                                          point_of_sale
                                        </span>
                                        <span>Bán thuốc cho khách này</span>
                                      </Link>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-3">
                                    {custInvoices.length === 0 ? (
                                      <div className="p-4 rounded-md bg-[#f8fafd] border border-[#e2e8f0] text-[#677484] text-[13px]">
                                        Khách hàng <strong>{c.fullName}</strong>{" "}
                                        chưa có giao dịch mua thuốc nào.
                                      </div>
                                    ) : (
                                      <div className="overflow-x-auto border border-[#e2e8f0] rounded-md">
                                        <table className="kv-table">
                                          <thead>
                                            <tr className="kv-thead-Row">
                                              <th>Ngày giao dịch</th>
                                              <th>Dược sĩ bán</th>
                                              <th>Danh sách thuốc đã mua</th>
                                              <th className="text-right">
                                                Tổng thanh toán
                                              </th>
                                              <th className="text-right">
                                                Chi tiết
                                              </th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {custInvoices.map((inv) => (
                                              <tr
                                                key={inv.id}
                                                className="kv-data-row"
                                              >
                                                <td className="tabular-nums font-medium text-[#14171a]">
                                                  {formatDateVn(
                                                    inv.completedAt ??
                                                      inv.createdAt
                                                  )}
                                                </td>
                                                <td className="text-[#3c444d]">
                                                  {inv.staff.fullName}
                                                </td>
                                                <td className="text-[12px] text-[#3c444d] max-w-[380px]">
                                                  {inv.items
                                                    .map(
                                                      (it) =>
                                                        `${it.medicine.name} (${it.quantity} ${it.medicine.unit})`
                                                    )
                                                    .join(", ")}
                                                </td>
                                                <td className="text-right font-semibold text-[#14171a] tabular-nums">
                                                  {formatVnd(inv.totalAmount)}
                                                </td>
                                                <td className="text-right">
                                                  <Link
                                                    href={`/invoices/${inv.id}`}
                                                    className="kv-btn kv-btn-outline h-7 px-2.5 text-[12px]"
                                                  >
                                                    Xem chi tiết →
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
