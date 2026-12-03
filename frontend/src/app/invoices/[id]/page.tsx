"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  getSaleByIdApi,
  cancelSaleApi,
  getStoredAuthUser,
  type InvoiceRecord,
  type AuthUser,
} from "@/lib/api-client";
import { hasAnyRole } from "@/lib/navigation";
import { BrandLogoMark } from "@/components/brand-logo";
import { notify } from "@/lib/notify";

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

export default function InvoiceDetailPage() {
  const params = useParams();
  const invoiceId = Number(params?.id);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUser(getStoredAuthUser());
    const onAuthUpdate = () => setUser(getStoredAuthUser());
    window.addEventListener("pharmacy-auth-updated", onAuthUpdate);
    return () =>
      window.removeEventListener("pharmacy-auth-updated", onAuthUpdate);
  }, []);

  const canCreateSale = hasAnyRole(user?.roles ?? [], ["BAN_THUOC"]);
  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!invoiceId || Number.isNaN(invoiceId)) return;
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setError(null);
      try {
        const invRes = await getSaleByIdApi(invoiceId);
        setInvoice(invRes.data);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải thông tin phiếu bán thuốc."
        );
      } finally {
        setLoading(false);
      }
    },
    [invoiceId]
  );

  useEffect(() => {
    void loadData(false);
    const onDbUpdate = () => void loadData(true);
    window.addEventListener("pharmacy-db-updated", onDbUpdate);
    return () => window.removeEventListener("pharmacy-db-updated", onDbUpdate);
  }, [loadData]);

  async function handleCancelDraft() {
    if (!invoice) return;
    const ok = await notify.confirm({
      title: `Hủy đơn nháp HĐ-${String(invoice.id).padStart(4, "0")}`,
      message:
        "Bạn có chắc chắn muốn hủy đơn nháp này? Tồn kho chưa bị trừ.",
      confirmText: "Hủy đơn nháp",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const res = await cancelSaleApi(invoice.id);
      setInvoice(res.data);
      notify.info(`Đã hủy đơn nháp HĐ-${String(invoice.id).padStart(4, "0")}.`);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Không thể hủy đơn nháp."
      );
    }
  }

  const formatCurrency = (val: string | number) =>
    Number(val || 0).toLocaleString("vi-VN") + " ₫";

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

  if (loading && !invoice) {
    return (
      <div className="kv-page">
        <div className="kv-card p-12 text-center text-sm text-[#6c757d]">
          Đang tải phiếu bán thuốc...
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="kv-page">
        <div className="kv-card p-8 text-center">
          <p className="mb-4 text-sm font-semibold text-red-600">
            {error ?? "Không tìm thấy thông tin phiếu bán thuốc."}
          </p>
          <Link href="/invoices" className="kv-btn kv-btn-primary">
            ← Quay lại lịch sử giao dịch
          </Link>
        </div>
      </div>
    );
  }

  const rx = invoice.prescription;
  const rxItems = rx?.items ?? [];
  const totalQuantity = invoice.items.reduce((s, it) => s + it.quantity, 0);

  const unifiedRows = invoice.items.map((item) => {
    const matchedRx = rxItems.find(
      (r) =>
        r.medicineId === item.medicineId ||
        r.medicineNameOnRx
          .toLowerCase()
          .includes(item.medicine.name.toLowerCase())
    );
    const noteAdvice = extractMedicineInstructionFromNote(
      invoice.consultationNote,
      item.medicine.name
    );
    const parsed = cleanInstructionText(matchedRx?.instruction ?? noteAdvice);

    return {
      ...item,
      isPrescribed: !parsed.isRetail,
      cleanInstruction: parsed.text,
    };
  });

  const customerName = invoice.customer
    ? invoice.customer.fullName
    : rx?.patientName && rx.patientName !== "Khách vãng lai"
      ? rx.patientName
      : "Khách vãng lai";
  const customerPhone = invoice.customer?.phone ?? null;
  const prescribingName =
    invoice.prescribingPharmacist?.fullName ??
    rx?.reviewedByStaff?.fullName ??
    null;
  const hasRxItems = unifiedRows.some((r) => r.isPrescribed) || Boolean(prescribingName && !unifiedRows.every((r) => !r.isPrescribed));
  const hasRetailItems = unifiedRows.some((r) => !r.isPrescribed);
  const purchaseModeLabel =
    hasRxItems && hasRetailItems
      ? "Kê đơn + Mua lẻ tại quầy"
      : hasRxItems
        ? "Kê đơn tại quầy"
        : "Mua lẻ tại quầy";
  const customNote = getCustomConsultationNote(invoice);

  return (
    <div className="kv-page py-5">
      {/* THANH THAO TÁC TRÊN MÀN HÌNH (Tự động ẩn khi bấm In) */}
      <div className="no-print mx-auto max-w-[780px] mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/invoices" className="kv-btn kv-btn-outline">
            ← Lịch sử hóa đơn
          </Link>
          <span
            className={`kv-badge ${
              invoice.status === "HOAN_TAT"
                ? "kv-badge-success"
                : invoice.status === "NHAP"
                  ? "kv-badge-warning"
                  : "kv-badge-gray"
            }`}
          >
            {invoice.status === "HOAN_TAT"
              ? "Đã hoàn tất & thu tiền"
              : invoice.status === "NHAP"
                ? "Đơn nháp (Chưa trừ tồn kho)"
                : "Đã hủy"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.status === "NHAP" && canCreateSale && (
            <>
              <button
                type="button"
                onClick={handleCancelDraft}
                className="kv-btn kv-btn-danger"
              >
                Hủy đơn nháp
              </button>
              <Link
                href={`/sales?draftId=${invoice.id}`}
                className="kv-btn kv-btn-success"
              >
                <span className="material-symbols-outlined text-[17px]">
                  point_of_sale
                </span>
                <span>Tiếp tục thu tiền tại POS</span>
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="kv-btn kv-btn-primary"
          >
            <span className="material-symbols-outlined text-[17px]">print</span>
            <span>In phiếu bán thuốc</span>
          </button>
          {canCreateSale && (
            <Link href="/sales" className="kv-btn kv-btn-outline-primary">
              + Bán đơn mới
            </Link>
          )}
        </div>
      </div>

      {/* TỜ PHIẾU BÁN THUỐC & HƯỚNG DẪN SỬ DỤNG THỰC TẾ (Chuẩn khổ in Nhà thuốc GPP) */}
      <div className="pharmacy-receipt-sheet mx-auto max-w-[780px] rounded-xl border border-[#cbd5e1] bg-white p-6 sm:p-8 shadow-sm text-[#0f172a]">
        {/* 1. HEADER NHÀ THUỐC */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-[#004860]">
          <div className="flex items-start gap-3">
            <BrandLogoMark size={44} className="mt-0.5" />
            <div>
              <div className="text-[17px] font-black uppercase tracking-wide">
                <span className="text-[#72B636]">NHÀ THUỐC </span>
                <span className="text-[#004860]">MINH ĐỨC</span>
              </div>
              <div className="text-[12px] text-[#2c4c58] mt-0.5">
                Tư vấn dược lâm sàng &amp; Bán lẻ dược phẩm đạt chuẩn GPP
              </div>
              <div className="text-[12px] text-[#5c7a86]">
                ĐC: TP. Hồ Chí Minh · ĐT tư vấn dược: 028 3822 6868
              </div>
            </div>
          </div>

          <div className="sm:text-right">
            <h1 className="text-[18px] font-extrabold uppercase tracking-tight text-[#004860] m-0">
              PHIẾU BÁN THUỐC{" "}
              <span className="font-mono">
                HĐ-{String(invoice.id).padStart(4, "0")}
              </span>
            </h1>
            <div className="text-[12px] text-[#475569] mt-1 tabular-nums">
              Ngày giờ:{" "}
              <strong className="text-[#0f172a]">
                {formatDateTime(invoice.completedAt || invoice.createdAt)}
              </strong>
            </div>
          </div>
        </div>

        {/* 2. THÔNG TIN KHÁCH HÀNG & DƯỢC SĨ PHỤ TRÁCH */}
        <div className="py-3.5 border-b border-dashed border-[#cbd5e1] flex flex-col gap-1.5 text-[13px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-6">
            <div>
              <span className="text-[#64748b]">Khách hàng: </span>
              <strong className="text-[#0f172a]">{customerName}</strong>
              {customerPhone && (
                <span className="text-[#334155] tabular-nums">
                  {" "}
                  — ĐT: <strong>{customerPhone}</strong>
                </span>
              )}
            </div>
            <div className="sm:text-right">
              <span className="text-[#64748b]">Dược sĩ phụ trách: </span>
              <strong className="text-[#0f172a]">
                {invoice.staff.fullName}
              </strong>
            </div>
          </div>

          <div className="text-[12.5px] pt-0.5">
            <span className="text-[#64748b]">Hình thức mua: </span>
            <strong className="text-[#086880]">
              {purchaseModeLabel}
            </strong>
          </div>
        </div>

        {/* 3. BẢNG KÊ THUỐC & HƯỚNG DẪN CÁCH DÙNG */}
        <div className="mt-4">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-[#cbd5e1] text-[11.5px] font-bold uppercase text-[#475569]">
                <th className="py-2 pr-2 w-8 text-center">STT</th>
                <th className="py-2 px-2">Tên thuốc &amp; Cách dùng</th>
                <th className="py-2 px-2 w-36">Số lô · HSD</th>
                <th className="py-2 px-2 w-20 text-center">SL</th>
                <th className="py-2 px-2 w-24 text-right">Đơn giá</th>
                <th className="py-2 pl-2 w-28 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0] text-[13px]">
              {unifiedRows.map((row, idx) => {
                const showDosage =
                  row.medicine.dosage &&
                  !row.medicine.name
                    .toLowerCase()
                    .includes(row.medicine.dosage.toLowerCase());
                return (
                  <tr key={row.id} className="align-top">
                    <td className="py-2.5 pr-2 text-center text-xs text-[#64748b] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-bold text-[#0f172a]">
                        {row.medicine.name}
                        {showDosage ? ` (${row.medicine.dosage})` : ""}
                      </div>
                      <div className="text-[12px] text-[#334155] mt-0.5">
                        {row.isPrescribed ? (
                          <>
                            <span className="text-[#475569]">
                              Chỉ định đơn:{" "}
                            </span>
                            <span className="font-medium">
                              {row.cleanInstruction}
                            </span>
                          </>
                        ) : (
                          <span className="text-[#475569]">
                            {row.cleanInstruction}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-[11.5px] text-[#475569] tabular-nums">
                      {row.allocations && row.allocations.length > 0 ? (
                        <div className="space-y-0.5">
                          {row.allocations.map((al) => (
                            <div key={al.id}>
                              <span className="font-semibold text-[#0f172a]">
                                {al.batchNumber}
                              </span>{" "}
                              <span>({al.quantity})</span>
                              <div className="text-[11px] text-[#64748b]">
                                HSD: {formatDateOnly(al.expiryDate)}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : invoice.status === "NHAP" ? (
                        <span className="text-[#b45309]">Chờ thanh toán</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-center font-bold text-[#0f172a] tabular-nums whitespace-nowrap">
                      {row.quantity.toLocaleString("vi-VN")} {row.medicine.unit}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#334155] tabular-nums whitespace-nowrap">
                      {formatCurrency(row.unitPrice)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-bold text-[#0f172a] tabular-nums whitespace-nowrap">
                      {formatCurrency(row.lineTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 4. LỜI DẶN CỦA DƯỢC SĨ & TỔNG THANH TOÁN */}
        <div className="mt-4 pt-3.5 border-t-2 border-[#0f172a] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[12.5px] text-[#1e293b] flex-1">
            {customNote ? (
              <div>
                <strong className="text-[#0f172a]">
                  Lời dặn của dược sĩ:{" "}
                </strong>
                <span>{customNote}</span>
              </div>
            ) : (
              <span className="text-[#475569]">
                Uống thuốc đúng liều lượng và thời gian hướng dẫn.
              </span>
            )}
          </div>

          <div className="sm:text-right shrink-0">
            <div className="text-[12px] text-[#64748b]">
              Tổng cộng ({invoice.items.length} khoản · {totalQuantity} đơn vị)
            </div>
            <div className="text-[20px] font-extrabold text-[#0070f4] tabular-nums mt-0.5">
              {formatCurrency(invoice.totalAmount)}
            </div>
          </div>
        </div>

        {/* 5. CHỮ KÝ & GHI CHÚ CUỐI PHIẾU */}
        <div className="mt-6 pt-4 border-t border-dashed border-[#cbd5e1] flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 text-[11.5px] text-[#64748b]">
          <div className="max-w-[340px] leading-relaxed">
            Quý khách vui lòng kiểm tra kỹ tên thuốc, số lượng, hạn dùng tại
            quầy trước khi rời nhà thuốc (hóa đơn đã hoàn tất khóa sổ không hỗ
            trợ hoàn trả). Bảo quản thuốc nơi khô ráo, tránh ánh nắng trực tiếp.
          </div>

          <div className="flex items-end gap-6 shrink-0 text-[#0f172a]">
            <div className="sm:text-center min-w-[140px]">
              <div className="text-[11.5px] text-[#64748b]">
                Dược sĩ phụ trách
              </div>
              <div className="font-bold text-[13px] mt-6">
                {invoice.staff.fullName}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
