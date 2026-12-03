"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getSalesApi,
  getStoredAuthUser,
  type InvoiceRecord,
  type AuthUser,
} from "@/lib/api-client";
import { hasAnyRole } from "@/lib/navigation";

function getVnDateString(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
}

function getVnMonthStartString(): string {
  const today = getVnDateString(0);
  return `${today.slice(0, 7)}-01`;
}

function extractMedicineInstructionFromNote(
  consultationNote: string | null | undefined,
  medName: string
): string | null {
  if (!consultationNote) return null;
  const parts = consultationNote
    .split("|")
    .map((p) => p.trim())
    .filter(Boolean);
  const prefix = `${medName.toLowerCase()}:`;
  const found = parts.find((p) => p.toLowerCase().startsWith(prefix));
  if (!found) return null;
  return found.slice(medName.length + 1).trim();
}

function cleanInstructionText(raw: string | null | undefined): {
  isRetail: boolean;
  text: string;
} {
  if (!raw || !raw.trim()) {
    return { isRetail: true, text: "Dùng theo hướng dẫn dược sĩ / bao bì" };
  }
  const trimmed = raw
    .replace(
      /\s*[—\-]\s*Dùng theo hướng dẫn trên bao bì hoặc khi cần\.?/gi,
      ""
    )
    .replace(/^Kê đơn:\s*/i, "")
    .trim();

  if (/^Mua lẻ/i.test(trimmed)) {
    return {
      isRetail: true,
      text: trimmed,
    };
  }
  return {
    isRetail: false,
    text: trimmed,
  };
}

function getCustomConsultationNote(inv: InvoiceRecord): string | null {
  const note = inv.consultationNote?.trim();
  if (!note) return null;
  const parts = note
    .split("|")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  const medNames = inv.items.map((i) => i.medicine.name.toLowerCase());
  const extraParts = parts.filter((part) => {
    const lower = part.toLowerCase();
    return !medNames.some((name) => lower.startsWith(`${name}:`));
  });

  return extraParts.length > 0 ? extraParts.join(" | ") : null;
}

function getPrescribingPharmacistName(inv: InvoiceRecord): string | null {
  if (inv.prescribingPharmacist?.fullName) {
    return inv.prescribingPharmacist.fullName;
  }
  if (inv.prescription?.reviewedByStaff?.fullName) {
    return inv.prescription.reviewedByStaff.fullName;
  }
  return null;
}

function getInvoicePurchaseBreakdown(inv: InvoiceRecord): {
  hasRx: boolean;
  hasRetail: boolean;
} {
  const hasPharmacistRx = Boolean(getPrescribingPharmacistName(inv));
  if (!hasPharmacistRx && (!inv.prescription || inv.prescription.items.length === 0)) {
    return { hasRx: false, hasRetail: true };
  }

  const rxItems = inv.prescription?.items ?? [];
  let hasRx = false;
  let hasRetail = false;

  for (const item of inv.items) {
    const matchedRx = rxItems.find(
      (r) =>
        r.medicineId === item.medicineId ||
        r.medicineNameOnRx
          .toLowerCase()
          .includes(item.medicine.name.toLowerCase())
    );
    const noteAdvice = extractMedicineInstructionFromNote(
      inv.consultationNote,
      item.medicine.name
    );
    const raw = (matchedRx?.instruction ?? noteAdvice ?? "").trim();

    if (!raw) {
      if (matchedRx) {
        hasRx = true;
      } else {
        hasRetail = true;
      }
      continue;
    }

    const segments = raw
      .split(" · ")
      .map((s) => s.replace(/^Kê đơn:\s*/i, "").trim())
      .filter(Boolean);

    let itemHasRetail = false;
    let itemHasRx = false;
    for (const seg of segments) {
      if (/^Mua lẻ/i.test(seg)) {
        itemHasRetail = true;
      }
    }
    if (
      !itemHasRetail ||
      raw.includes("Sáng") ||
      raw.includes("Trưa") ||
      raw.includes("Chiều") ||
      raw.includes("Tối") ||
      raw.includes("Ngày ")
    ) {
      itemHasRx = true;
    }

    if (itemHasRx) hasRx = true;
    if (itemHasRetail) hasRetail = true;
  }

  if (!hasRx && !hasRetail) {
    return { hasRx: hasPharmacistRx, hasRetail: !hasPharmacistRx };
  }
  return { hasRx, hasRetail };
}

export default function InvoicesPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchaseTypeFilter, setPurchaseTypeFilter] = useState<
    "ALL" | "RX" | "RETAIL" | "MIXED"
  >("ALL");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [datePreset, setDatePreset] = useState<
    "ALL" | "TODAY" | "7DAYS" | "MONTH" | "CUSTOM"
  >("ALL");
  const [sortBy, setSortBy] = useState<
    | "NEWEST"
    | "OLDEST"
    | "TOTAL_DESC"
    | "TOTAL_ASC"
    | "QTY_DESC"
    | "CUSTOMER_ASC"
  >("NEWEST");

  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setUser(getStoredAuthUser());
    const handleAuth = () => setUser(getStoredAuthUser());
    window.addEventListener("pharmacy-auth-updated", handleAuth);
    return () =>
      window.removeEventListener("pharmacy-auth-updated", handleAuth);
  }, []);

  const canCreateSale = hasAnyRole(user?.roles ?? [], ["BAN_THUOC"]);
  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        // Lịch sử đơn hàng chỉ hiển thị những đơn thực sự đã mua & hoàn tất thu tiền (HOAN_TAT)
        const res = await getSalesApi(
          "HOAN_TAT",
          search || undefined,
          fromDate || undefined,
          toDate || undefined
        );
        setInvoices(res.data.filter((inv) => inv.status === "HOAN_TAT"));
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Không tải được lịch sử giao dịch đơn hàng."
        );
      } finally {
        setLoading(false);
      }
    },
    [search, fromDate, toDate]
  );

  useEffect(() => {
    void loadData(false);
    const handleDb = () => void loadData(true);
    window.addEventListener("pharmacy-db-updated", handleDb);
    return () => window.removeEventListener("pharmacy-db-updated", handleDb);
  }, [loadData]);

  const applyDatePreset = (preset: "ALL" | "TODAY" | "7DAYS" | "MONTH") => {
    setDatePreset(preset);
    if (preset === "ALL") {
      setFromDate("");
      setToDate("");
    } else if (preset === "TODAY") {
      const today = getVnDateString(0);
      setFromDate(today);
      setToDate(today);
    } else if (preset === "7DAYS") {
      setFromDate(getVnDateString(-6));
      setToDate(getVnDateString(0));
    } else if (preset === "MONTH") {
      setFromDate(getVnMonthStartString());
      setToDate(getVnDateString(0));
    }
  };

  const formatMoney = (v: string | number) =>
    Number(v || 0).toLocaleString("vi-VN") + " ₫";

  const formatDateTime = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const formatDateOnly = (iso: string | null | undefined) => {
    if (!iso) return "—";
    const parts = iso.slice(0, 10).split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const toggleExpand = (id: number) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (inv.status !== "HOAN_TAT") return false;
      const { hasRx, hasRetail } = getInvoicePurchaseBreakdown(inv);
      if (purchaseTypeFilter === "RX") return hasRx;
      if (purchaseTypeFilter === "RETAIL") return hasRetail;
      if (purchaseTypeFilter === "MIXED") return hasRx && hasRetail;
      return true;
    });
  }, [invoices, purchaseTypeFilter]);

  const summaryStats = useMemo(() => {
    const totalRevenue = filteredInvoices.reduce(
      (s, i) => s + Number(i.totalAmount),
      0
    );
    const totalUnits = filteredInvoices.reduce(
      (s, i) => s + i.items.reduce((acc, it) => acc + it.quantity, 0),
      0
    );
    return {
      totalCount: filteredInvoices.length,
      completedCount: filteredInvoices.length,
      totalRevenue,
      totalUnits,
    };
  }, [filteredInvoices]);

  const sortedInvoices = useMemo(() => {
    const arr = [...filteredInvoices];
    arr.sort((a, b) => {
      if (sortBy === "NEWEST" || sortBy === "OLDEST") {
        const tA = new Date(a.completedAt || a.createdAt).getTime();
        const tB = new Date(b.completedAt || b.createdAt).getTime();
        if (tA !== tB) {
          return sortBy === "NEWEST" ? tB - tA : tA - tB;
        }
        return sortBy === "NEWEST" ? b.id - a.id : a.id - b.id;
      }
      if (sortBy === "TOTAL_DESC" || sortBy === "TOTAL_ASC") {
        const diff = Number(b.totalAmount) - Number(a.totalAmount);
        if (diff !== 0) {
          return sortBy === "TOTAL_DESC" ? diff : -diff;
        }
        return b.id - a.id;
      }
      if (sortBy === "QTY_DESC") {
        const qtyA = a.items.reduce((s, it) => s + it.quantity, 0);
        const qtyB = b.items.reduce((s, it) => s + it.quantity, 0);
        if (qtyB !== qtyA) return qtyB - qtyA;
        return b.id - a.id;
      }
      if (sortBy === "CUSTOMER_ASC") {
        const nameA = a.customer?.fullName || "Khách vãng lai";
        const nameB = b.customer?.fullName || "Khách vãng lai";
        const cmp = nameA.localeCompare(nameB, "vi");
        if (cmp !== 0) return cmp;
        return b.id - a.id;
      }
      return b.id - a.id;
    });
    return arr;
  }, [filteredInvoices, sortBy]);

  return (
    <div className="kv-page">
      <div className="mx-auto max-w-[1600px]">
        {/* HEADER ACTIONS */}
        <div className="kv-header-actions">
          <div className="flex items-center gap-3">
            <h1 className="kv-heading-page">Hóa đơn &amp; Giao dịch bán lẻ</h1>
          </div>

          <div className="flex flex-1 max-w-xl items-center gap-2 mx-4">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#6c757d]">
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã HĐ, khách hàng, SĐT hoặc tên thuốc..."
                className="input-standard pl-9"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as
                    | "NEWEST"
                    | "OLDEST"
                    | "TOTAL_DESC"
                    | "TOTAL_ASC"
                    | "QTY_DESC"
                    | "CUSTOMER_ASC"
                )
              }
              aria-label="Thứ tự sắp xếp hóa đơn"
              className="input-standard !w-auto text-[12.5px] font-medium bg-white"
            >
              <option value="NEWEST">Sắp xếp: Mới nhất trước</option>
              <option value="OLDEST">Sắp xếp: Cũ nhất trước</option>
              <option value="TOTAL_DESC">Sắp xếp: Tổng tiền cao → thấp</option>
              <option value="TOTAL_ASC">Sắp xếp: Tổng tiền thấp → cao</option>
              <option value="QTY_DESC">Sắp xếp: Số lượng thuốc nhiều → ít</option>
              <option value="CUSTOMER_ASC">Sắp xếp: Tên khách hàng (A → Z)</option>
            </select>
            {canCreateSale && (
              <Link href="/sales" className="kv-btn kv-btn-success">
                + Mở quầy bán thuốc
              </Link>
            )}
          </div>
        </div>

        {/* ALERTS */}
        {errorMsg && (
          <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {/* MAIN 2-COLUMN WORKSPACE */}
        <div className="kv-main-content">
          {/* LEFT SIDEBAR FILTER */}
          <aside className="kv-sidebar-filter">
            <div className="kv-card">
              <div className="kv-card-header">
                <span className="kv-card-title">Hình thức mua thuốc</span>
              </div>
              <div className="kv-card-body space-y-1.5">
                {(
                  [
                    { key: "ALL", label: "Tất cả đơn đã mua" },
                    { key: "RX", label: "Có kê đơn tại quầy" },
                    { key: "RETAIL", label: "Có mua lẻ" },
                    { key: "MIXED", label: "Kết hợp (Kê đơn + Mua lẻ)" },
                  ] as const
                ).map((st) => (
                  <label key={st.key} className="kv-radio-row">
                    <input
                      type="radio"
                      name="invoicePurchaseTypeFilter"
                      checked={purchaseTypeFilter === st.key}
                      onChange={() => setPurchaseTypeFilter(st.key)}
                      className="h-3.5 w-3.5 accent-[#0070f4]"
                    />
                    <span className="text-[13px] font-medium text-[#1c1e21]">
                      {st.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="kv-card">
              <div className="kv-card-header">
                <span className="kv-card-title">Thời gian giao dịch</span>
              </div>
              <div className="kv-card-body space-y-2">
                {[
                  { key: "ALL" as const, label: "Toàn thời gian" },
                  { key: "TODAY" as const, label: "Hôm nay" },
                  { key: "7DAYS" as const, label: "7 ngày qua" },
                  { key: "MONTH" as const, label: "Tháng này" },
                ].map((opt) => (
                  <label key={opt.key} className="kv-radio-row">
                    <input
                      type="radio"
                      name="datePreset"
                      checked={datePreset === opt.key}
                      onChange={() => applyDatePreset(opt.key)}
                      className="h-3.5 w-3.5 accent-[#0070f4]"
                    />
                    <span className="text-[13px] font-medium text-[#1c1e21]">
                      {opt.label}
                    </span>
                  </label>
                ))}

                <div className="pt-2 border-t border-[#e8eaed] space-y-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-[#6c757d]">
                      Từ ngày
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => {
                        setDatePreset("CUSTOM");
                        setFromDate(e.target.value);
                      }}
                      className="input-standard text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-[#6c757d]">
                      Đến ngày
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => {
                        setDatePreset("CUSTOM");
                        setToDate(e.target.value);
                      }}
                      className="input-standard text-xs"
                    />
                  </div>
                  {(fromDate || toDate) && (
                    <button
                      type="button"
                      onClick={() => applyDatePreset("ALL")}
                      className="kv-btn kv-btn-outline w-full text-xs mt-1"
                    >
                      Xóa lọc ngày
                    </button>
                  )}
                </div>
              </div>
            </div>
          </aside>

          {/* RIGHT DATA TABLE */}
          <div className="flex-1 min-w-0">
            <div className="kv-table-wrap">
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th className="w-10 text-center" />
                      <th
                        className="w-28 cursor-pointer select-none hover:text-[#086880]"
                        onClick={() =>
                          setSortBy((s) =>
                            s === "NEWEST" ? "OLDEST" : "NEWEST"
                          )
                        }
                        title="Bấm để đảo chiều sắp xếp Mới nhất / Cũ nhất"
                      >
                        Mã HĐ{" "}
                        {sortBy === "NEWEST"
                          ? "↓"
                          : sortBy === "OLDEST"
                            ? "↑"
                            : ""}
                      </th>
                      <th
                        className="w-40 cursor-pointer select-none hover:text-[#086880]"
                        onClick={() =>
                          setSortBy((s) =>
                            s === "NEWEST" ? "OLDEST" : "NEWEST"
                          )
                        }
                        title="Bấm để đảo chiều sắp xếp theo Thời gian"
                      >
                        Thời gian{" "}
                        {sortBy === "NEWEST"
                          ? "↓"
                          : sortBy === "OLDEST"
                            ? "↑"
                            : ""}
                      </th>
                      <th
                        className="cursor-pointer select-none hover:text-[#086880]"
                        onClick={() => setSortBy("CUSTOMER_ASC")}
                        title="Bấm để sắp xếp Tên khách hàng (A → Z)"
                      >
                        Khách hàng {sortBy === "CUSTOMER_ASC" ? "↑" : ""}
                      </th>
                      <th className="w-40">Hình thức mua</th>
                      <th className="w-32">Trạng thái</th>
                      <th className="w-44">Dược sĩ phụ trách</th>
                      <th
                        className="w-36 text-right cursor-pointer select-none hover:text-[#086880]"
                        onClick={() =>
                          setSortBy((s) =>
                            s === "TOTAL_DESC" ? "TOTAL_ASC" : "TOTAL_DESC"
                          )
                        }
                        title="Bấm để đảo chiều sắp xếp theo Tổng tiền"
                      >
                        Tổng tiền{" "}
                        {sortBy === "TOTAL_DESC"
                          ? "↓"
                          : sortBy === "TOTAL_ASC"
                            ? "↑"
                            : ""}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-12 text-center text-sm text-[#64748b]"
                        >
                          Đang tải lịch sử giao dịch đơn hàng...
                        </td>
                      </tr>
                    ) : sortedInvoices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-12 text-center text-sm text-[#64748b]"
                        >
                          Chưa có hóa đơn nào khớp điều kiện lọc.
                        </td>
                      </tr>
                    ) : (
                      sortedInvoices.map((inv) => {
                        const isExpanded = expandedId === inv.id;
                        const rx = inv.prescription;
                        const rxItems = rx?.items ?? [];
                        const { hasRx, hasRetail } =
                          getInvoicePurchaseBreakdown(inv);
                        const purchaseModeLabel =
                          hasRx && hasRetail
                            ? "Kê đơn + Mua lẻ"
                            : hasRx
                              ? "Kê đơn tại quầy"
                              : "Mua lẻ";

                        const unifiedRows = inv.items.map((item) => {
                          const matchedRx = rxItems.find(
                            (r) =>
                              r.medicineId === item.medicineId ||
                              r.medicineNameOnRx
                                .toLowerCase()
                                .includes(item.medicine.name.toLowerCase())
                          );
                          const noteAdvice = extractMedicineInstructionFromNote(
                            inv.consultationNote,
                            item.medicine.name
                          );
                          const parsed = cleanInstructionText(
                            matchedRx?.instruction ?? noteAdvice
                          );

                          return {
                            ...item,
                            isPrescribed: Boolean(rx && matchedRx),
                            cleanInstruction: parsed.text,
                          };
                        });

                        const customNote = getCustomConsultationNote(inv);

                        return (
                          <React.Fragment key={inv.id}>
                            <tr
                              onClick={() => toggleExpand(inv.id)}
                              className={`kv-data-row ${
                                isExpanded ? "is-expanded" : ""
                              }`}
                            >
                              <td className="text-center text-[#64748b]">
                                <span className="material-symbols-outlined text-[18px] align-middle">
                                  {isExpanded ? "expand_more" : "chevron_right"}
                                </span>
                              </td>
                              <td className="font-semibold text-[#086880] tabular-nums">
                                HĐ-{String(inv.id).padStart(4, "0")}
                              </td>
                              <td className="tabular-nums text-[#334155]">
                                {formatDateTime(
                                  inv.completedAt || inv.createdAt
                                )}
                              </td>
                              <td>
                                {inv.customer ? (
                                  <div className="flex flex-wrap items-baseline gap-2">
                                    <span className="font-semibold text-[#0f172a]">
                                      {inv.customer.fullName}
                                    </span>
                                    {inv.customer.phone && (
                                      <span className="text-xs text-[#64748b] tabular-nums">
                                        {inv.customer.phone}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[#475569]">
                                    Khách vãng lai
                                  </span>
                                )}
                              </td>
                              <td>
                                {hasRx && hasRetail ? (
                                  <span className="kv-badge kv-badge-primary">
                                    Kê đơn + Mua lẻ
                                  </span>
                                ) : hasRx ? (
                                  <span className="kv-badge kv-badge-primary">
                                    Kê đơn tại quầy
                                  </span>
                                ) : (
                                  <span className="kv-badge kv-badge-gray">
                                    Mua lẻ
                                  </span>
                                )}
                              </td>
                              <td>
                                {inv.status === "HOAN_TAT" ? (
                                  <span className="kv-badge kv-badge-success">
                                    Hoàn tất
                                  </span>
                                ) : inv.status === "NHAP" ? (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="kv-badge kv-badge-warning">
                                      Đơn chờ
                                    </span>
                                    {canCreateSale && (
                                      <Link
                                        href={`/sales?draftId=${inv.id}`}
                                        onClick={(e) => e.stopPropagation()}
                                        className="px-2 py-0.5 rounded bg-[#086880] hover:bg-[#004860] text-white text-[11px] font-bold whitespace-nowrap transition-colors"
                                      >
                                        Thu tiền →
                                      </Link>
                                    )}
                                  </div>
                                ) : (
                                  <span className="kv-badge kv-badge-gray">
                                    Đã hủy
                                  </span>
                                )}
                              </td>
                              <td className="text-[#0f172a] font-medium">
                                {inv.staff.fullName}
                              </td>
                              <td className="text-right font-semibold text-[#0f172a] tabular-nums">
                                {formatMoney(inv.totalAmount)}
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr>
                                <td colSpan={8} className="kv-detail-cell">
                                  <div className="kv-detail-tabs">
                                    <span className="kv-tab-btn active">
                                      Chi tiết hóa đơn HĐ-
                                      {String(inv.id).padStart(4, "0")}
                                    </span>
                                  </div>

                                  <div className="kv-detail-body flex flex-col gap-3">
                                    <div className="px-3 py-2 rounded bg-[#f8fafc] border border-[#dce3ec] flex flex-wrap items-center justify-between gap-3 text-xs">
                                      <div className="flex flex-wrap items-center gap-4">
                                        <span>
                                          <span className="text-[#64748b]">
                                            Dược sĩ phụ trách:{" "}
                                          </span>
                                          <strong className="text-[#0f172a]">
                                            {inv.staff.fullName}
                                          </strong>
                                        </span>
                                        <span>
                                          <span className="text-[#64748b]">
                                            Hình thức mua:{" "}
                                          </span>
                                          <strong className="text-[#086880]">
                                            {purchaseModeLabel}
                                          </strong>
                                        </span>
                                      </div>
                                    </div>

                                    <div className="overflow-x-auto bg-white border border-[#dce3ec] rounded">
                                      <table className="kv-table">
                                        <thead>
                                          <tr className="kv-thead-Row">
                                            <th>Tên thuốc</th>
                                            <th className="w-44">
                                              Số lô · Hạn dùng
                                            </th>
                                            <th>Cách dùng / Ghi chú</th>
                                            <th className="w-24 text-center">
                                              ĐVT
                                            </th>
                                            <th className="w-24 text-right">
                                              Số lượng
                                            </th>
                                            <th className="w-32 text-right">
                                              Đơn giá
                                            </th>
                                            <th className="w-36 text-right">
                                              Thành tiền
                                            </th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {unifiedRows.map((row) => {
                                            const showDosage =
                                              row.medicine.dosage &&
                                              !row.medicine.name
                                                .toLowerCase()
                                                .includes(
                                                  row.medicine.dosage.toLowerCase()
                                                );

                                            return (
                                              <tr
                                                key={row.id}
                                                className="border-b border-[#f1f5f9] last:border-b-0"
                                              >
                                                <td className="font-semibold text-[#0f172a]">
                                                  {row.medicine.name}
                                                  {showDosage
                                                    ? ` (${row.medicine.dosage})`
                                                    : ""}
                                                </td>
                                                <td className="tabular-nums text-xs text-[#334155]">
                                                  {row.allocations &&
                                                  row.allocations.length > 0
                                                    ? row.allocations
                                                        .map(
                                                          (al) =>
                                                            `${al.batchNumber} (${formatDateOnly(
                                                              al.expiryDate
                                                            )}: ${al.quantity})`
                                                        )
                                                        .join(", ")
                                                    : inv.status === "NHAP"
                                                      ? "Chờ thanh toán"
                                                      : "—"}
                                                </td>
                                                <td className="text-[#334155]">
                                                  {row.cleanInstruction}
                                                </td>
                                                <td className="text-center text-[#475569]">
                                                  {row.medicine.unit}
                                                </td>
                                                <td className="text-right font-semibold text-[#0f172a] tabular-nums">
                                                  {row.quantity.toLocaleString(
                                                    "vi-VN"
                                                  )}
                                                </td>
                                                <td className="text-right tabular-nums text-[#334155]">
                                                  {formatMoney(row.unitPrice)}
                                                </td>
                                                <td className="text-right font-semibold text-[#086880] tabular-nums">
                                                  {formatMoney(row.lineTotal)}
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <div className="text-xs text-[#334155]">
                                        {customNote && (
                                          <>
                                            <strong className="text-[#0f172a]">
                                              Lời dặn dược sĩ:{" "}
                                            </strong>
                                            <span>{customNote}</span>
                                          </>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        <Link
                                          href={`/invoices/${inv.id}`}
                                          className="kv-btn kv-btn-primary"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            print
                                          </span>
                                          <span>
                                            Xem &amp; In phiếu bán thuốc
                                          </span>
                                        </Link>
                                      </div>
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
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
