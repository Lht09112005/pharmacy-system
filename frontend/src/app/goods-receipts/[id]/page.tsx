"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getGoodsReceiptByIdApi,
  updateGoodsReceiptApi,
  confirmGoodsReceiptApi,
  cancelGoodsReceiptApi,
  getSuppliersApi,
  getMedicinesApi,
  getInventoryLotsApi,
  getStoredAuthUser,
  type GoodsReceiptRecord,
  type SupplierRecord,
  type MedicineRecord,
  type InventoryLotRecord,
} from "@/lib/api-client";

interface EditableReceiptRow {
  medicineId: number;
  expectedBatchNumber: string;
  expectedExpiryDate: string;
  quantity: string;
  unitPrice: string;
}

function getVnTodayAndTomorrow(): {
  todayStr: string;
  tomorrowStr: string;
  daysUntil: (exp: string) => number;
} {
  const todayStr = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
  const todayUtc = new Date(`${todayStr}T00:00:00.000Z`);
  const tomorrowUtc = new Date(todayUtc.getTime() + 24 * 60 * 60 * 1000);
  const tomorrowStr = tomorrowUtc.toISOString().slice(0, 10);
  return {
    todayStr,
    tomorrowStr,
    daysUntil: (exp: string) => {
      if (!exp) return -1;
      const expUtc = new Date(`${exp.slice(0, 10)}T00:00:00.000Z`);
      return Math.ceil(
        (expUtc.getTime() - todayUtc.getTime()) / (1000 * 60 * 60 * 24)
      );
    },
  };
}

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

function formatDateVn(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeVn(isoString: string | null): string {
  if (!isoString) return "—";
  try {
    return new Date(isoString).toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

function formatPnCode(id: number): string {
  return `PN${String(id).padStart(4, "0")}`;
}

export default function GoodsReceiptDetailPage() {
  const params = useParams<{ id: string }>();
  const receiptId = Number(params?.id || 0);
  const { todayStr, tomorrowStr, daysUntil } = useMemo(
    () => getVnTodayAndTomorrow(),
    []
  );

  const [receipt, setReceipt] = useState<GoodsReceiptRecord | null>(null);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [batches, setBatches] = useState<InventoryLotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [canManageReceipt, setCanManageReceipt] = useState(false);
  const [currentStaffId, setCurrentStaffId] = useState<number | null>(null);
  const canEditReceipt = canManageReceipt && currentStaffId === receipt?.staffId;
  const [isManager, setIsManager] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [editSupplierId, setEditSupplierId] = useState<number>(1);
  const [editRows, setEditRows] = useState<EditableReceiptRow[]>([]);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3800);
  }, []);

  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!receiptId) return;
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setError(null);
      try {
        const [grRes, supRes, medRes, batchRes] = await Promise.all([
          getGoodsReceiptByIdApi(receiptId),
          getSuppliersApi(),
          getMedicinesApi(),
          getInventoryLotsApi(),
        ]);
        setReceipt(grRes.data);
        setSuppliers(supRes.data);
        setMedicines(medRes.data);
        setBatches(batchRes.data);
        if (!silent || !hasLoadedOnceRef.current) {
          setEditSupplierId(grRes.data.supplierId);
          setEditRows(
            grRes.data.items.map((it) => ({
              medicineId: it.medicineId,
              expectedBatchNumber: it.expectedBatchNumber,
              expectedExpiryDate: it.expectedExpiryDate.slice(0, 10),
              quantity: String(it.quantity),
              unitPrice: String(it.unitPrice),
            }))
          );
        }
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải chi tiết phiếu nhập kho."
        );
      } finally {
        setLoading(false);
      }
    },
    [receiptId]
  );

  useEffect(() => {
    const syncRole = () => {
      const u = getStoredAuthUser();
      setIsManager(u.roles.includes("QUAN_LY"));
      setCurrentStaffId(u.staffId);
      setCanManageReceipt(
        u.roles.includes("QUAN_LY_KHO") || u.roles.includes("QUAN_LY")
      );
    };
    syncRole();
    void loadData(false);
    const onDbSync = () => void loadData(true);
    window.addEventListener("pharmacy-db-updated", onDbSync);
    window.addEventListener("pharmacy-auth-updated", syncRole);
    return () => {
      window.removeEventListener("pharmacy-db-updated", onDbSync);
      window.removeEventListener("pharmacy-auth-updated", syncRole);
    };
  }, [loadData]);

  const selectableSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive || s.id === editSupplierId),
    [suppliers, editSupplierId]
  );

  function buildPayloadItems() {
    return editRows.map((r, idx) => {
      const normalizedExpiry = r.expectedExpiryDate.slice(0, 10);
      return {
        medicineId: Number(r.medicineId),
        expectedBatchNumber:
          r.expectedBatchNumber.trim() ||
          `LO-${normalizedExpiry.replace(/-/g, "").slice(2)}-${idx + 1}`,
        expectedExpiryDate: normalizedExpiry,
        quantity: Number(r.quantity),
        unitPrice: r.unitPrice,
      };
    });
  }

  async function handleSaveDraftChanges(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!receipt || receipt.status !== "NHAP" || !canEditReceipt) return;
    setSubmitting(true);
    try {
      const res = await updateGoodsReceiptApi(receipt.id, {
        supplierId: editSupplierId,
        items: buildPayloadItems(),
      });
      setReceipt(res.data);
      await loadData();
      showToast("success", "Đã lưu cập nhật phiếu nhập nháp.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể cập nhật phiếu nháp."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmReceipt() {
    if (!receipt) return;
    setSubmitting(true);
    try {
      if (receipt.status === "NHAP" && canEditReceipt) {
        await updateGoodsReceiptApi(receipt.id, {
          supplierId: editSupplierId,
          items: buildPayloadItems(),
        });
      }
      const res = await confirmGoodsReceiptApi(receipt.id);
      setReceipt(res.data);
      await loadData();
      showToast(
        "success",
        `Đã xác nhận nhập kho phiếu ${formatPnCode(res.data.id)} thành công.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể xác nhận phiếu nhập."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelReceipt() {
    if (!receipt) return;
    setSubmitting(true);
    try {
      const res = await cancelGoodsReceiptApi(receipt.id);
      setReceipt(res.data);
      showToast("success", "Đã hủy phiếu nhập nháp.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể hủy phiếu nhập."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="kv-page">
        <div className="kv-card p-12 text-center text-[#677484]">
          Đang tải chi tiết phiếu nhập kho...
        </div>
      </div>
    );
  }

  if (error || !receipt) {
    return (
      <div className="kv-page">
        <div className="kv-card p-8 flex flex-col items-start gap-4">
          <div className="text-[14px] text-[#dc2626] font-semibold">
            {error ?? "Không tìm thấy phiếu nhập kho."}
          </div>
          <Link href="/goods-receipts" className="kv-btn kv-btn-outline">
            ← Quay lại danh sách phiếu nhập
          </Link>
        </div>
      </div>
    );
  }

  const isDraft = receipt.status === "NHAP";
  const draftCalculatedTotal = editRows.reduce(
    (sum, r) => sum + (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0),
    0
  );
  const totalQuantity =
    isDraft && canEditReceipt
      ? editRows.reduce((s, r) => s + (Number(r.quantity) || 0), 0)
      : receipt.items.reduce((s, it) => s + it.quantity, 0);

  return (
    <div className="kv-page flex flex-col gap-4">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg text-white text-[13px] font-medium shadow-lg ${
            toast.type === "success" ? "bg-[#086880]" : "bg-[#dc2626]"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Top Action Bar (Ẩn khi nhấn In) */}
      <div className="kv-header-actions no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/goods-receipts" className="kv-btn kv-btn-outline">
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            <span>Danh sách phiếu nhập</span>
          </Link>
          <span className="kv-badge kv-badge-primary font-mono tabular-nums">
            {formatPnCode(receipt.id)}
          </span>
          <h1 className="kv-heading-page">Chi tiết Phiếu nhập kho</h1>
          <span
            className={`kv-badge ${
              receipt.status === "HOAN_TAT"
                ? "kv-badge-success"
                : receipt.status === "NHAP"
                  ? "kv-badge-warning"
                  : "kv-badge-gray"
            }`}
          >
            {receipt.status === "HOAN_TAT"
              ? "Đã duyệt nhập kho"
              : receipt.status === "NHAP"
                ? "Chờ Quản lý phê duyệt"
                : "Đã từ chối / Hủy"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="kv-btn kv-btn-outline"
          >
            <span className="material-symbols-outlined text-[17px]">print</span>
            <span>In phiếu nhập</span>
          </button>
          <Link href="/inventory" className="kv-btn kv-btn-outline-primary">
            <span className="material-symbols-outlined text-[17px]">
              inventory_2
            </span>
            <span>Tồn kho theo lô</span>
          </Link>
        </div>
      </div>

      {/* Quốc hiệu & Header Nhà thuốc Minh Đức khi nhấn In phiếu nhập */}
      <div className="hidden print:flex items-start justify-between pb-3 mb-2 border-b-2 border-[#004860]">
        <div>
          <div className="text-[16px] font-black uppercase tracking-wide">
            <span className="text-[#72B636]">NHÀ THUỐC </span>
            <span className="text-[#004860]">MINH ĐỨC</span>
          </div>
          <div className="text-[11.5px] text-[#2c4c58]">
            Hệ thống Quản lý Kho Dược đạt chuẩn Thực hành tốt (GPP)
          </div>
          <div className="text-[11.5px] text-[#5c7a86]">
            ĐC: TP. Hồ Chí Minh · ĐT: 028 3822 6868
          </div>
        </div>
        <div className="text-right">
          <h1 className="text-[17px] font-extrabold uppercase text-[#004860] m-0">
            PHIẾU NHẬP KHO DƯỢC PHẨM
          </h1>
          <div className="text-[12px] text-[#2c4c58] font-mono tabular-nums mt-0.5">
            Số chứng từ: <strong>{formatPnCode(receipt.id)}</strong> · Ngày lập:{" "}
            <strong>{formatDateTimeVn(receipt.createdAt)}</strong>
          </div>
        </div>
      </div>

      {/* 2-Pane Split Transaction Workspace */}
      <div className="kv-split-workspace">
        <div className="kv2Left overflow-hidden">
          <div className="px-4 py-3 bg-[#f8fafd] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#086880]">
                list_alt
              </span>
              <h2 className="text-[13.5px] font-semibold text-[#14171a]">
                Chi tiết mặt hàng &amp; Lô nhập kho
              </h2>
              <span className="kv-badge kv-badge-primary tabular-nums">
                {isDraft && canEditReceipt
                  ? editRows.length
                  : receipt.items.length}{" "}
                dòng
              </span>
            </div>

            {isDraft && canEditReceipt && (
              <button
                type="button"
                onClick={() => {
                  const activeMeds = medicines.filter((m) => m.isActive);
                  const firstMed = activeMeds[0] ?? medicines[0];
                  setEditRows((prev) => [
                    ...prev,
                    {
                      medicineId: firstMed?.id ?? 1,
                      expectedBatchNumber: `LO-281231-${prev.length + 1}`,
                      expectedExpiryDate: "2028-12-31",
                      quantity: "100",
                      unitPrice: firstMed?.costPrice
                        ? String(Math.round(Number(firstMed.costPrice)))
                        : "1500",
                    },
                  ]);
                }}
                className="kv-btn kv-btn-outline-primary h-8 px-3 text-[12px]"
              >
                <span className="material-symbols-outlined text-[16px]">
                  add
                </span>
                <span>Thêm dòng lô nhập</span>
              </button>
            )}
          </div>

          {isDraft && canEditReceipt ? (
            <form
              onSubmit={handleSaveDraftChanges}
              className="flex-1 flex flex-col justify-between"
            >
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>STT</th>
                      <th>Thuốc nhập kho</th>
                      <th>Số lô &amp; Hạn dùng</th>
                      <th className="text-right">Số lượng</th>
                      <th className="text-right">Đơn giá nhập</th>
                      <th className="text-right">Thành tiền</th>
                      <th className="text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {editRows.map((row, idx) => {
                      const lineTotal =
                        (Number(row.quantity) || 0) *
                        (Number(row.unitPrice) || 0);
                      const selectedMed = medicines.find(
                        (m) => m.id === Number(row.medicineId)
                      );
                      const medBatches = batches.filter(
                        (b) => b.medicineId === Number(row.medicineId)
                      );
                      const matchedBatchByNo = medBatches.find(
                        (b) =>
                          b.batchNumber.trim().toLowerCase() ===
                          row.expectedBatchNumber.trim().toLowerCase()
                      );
                      const expiryMismatch = Boolean(
                        matchedBatchByNo &&
                          matchedBatchByNo.expiryDate.slice(0, 10) !==
                            row.expectedExpiryDate.slice(0, 10)
                      );
                      const isExpiredOrToday =
                        !row.expectedExpiryDate ||
                        row.expectedExpiryDate.slice(0, 10) <= todayStr;
                      const daysLeft = daysUntil(row.expectedExpiryDate);
                      const isShortExpiry =
                        !isExpiredOrToday && daysLeft > 0 && daysLeft < 180;
                      const isNegativeMargin = selectedMed
                        ? Number(row.unitPrice || 0) >=
                          Number(selectedMed.price || 0)
                        : false;

                      return (
                        <tr key={idx} className="kv-data-row align-top">
                          <td className="font-mono text-[#677484] tabular-nums">
                            {idx + 1}
                          </td>
                          <td>
                            <div className="flex flex-col gap-1 min-w-[230px]">
                              <select
                                value={row.medicineId}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setEditRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, medicineId: val } : r
                                    )
                                  );
                                }}
                                aria-label="Chọn thuốc nhập"
                                className="input-standard w-full"
                              >
                                {medicines
                                  .filter(
                                    (m) =>
                                      m.isActive || m.id === Number(row.medicineId)
                                  )
                                  .map((m) => (
                                    <option key={m.id} value={m.id}>
                                      TH{String(m.id).padStart(4, "0")} —{" "}
                                      {m.name} ({m.unit})
                                      {!m.isActive ? " [Ngừng KD]" : ""}
                                    </option>
                                  ))}
                              </select>
                              {selectedMed && (
                                <span className="text-[11px] text-[#64748b]">
                                  Giá bán lẻ: {formatVnd(selectedMed.price)}/
                                  {selectedMed.unit}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="flex flex-col gap-1.5 min-w-[240px]">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  required
                                  placeholder="Số lô"
                                  value={row.expectedBatchNumber}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? { ...r, expectedBatchNumber: val }
                                          : r
                                      )
                                    );
                                  }}
                                  className="input-standard w-32 font-mono tabular-nums font-semibold"
                                />
                                <input
                                  type="date"
                                  required
                                  min={tomorrowStr}
                                  value={row.expectedExpiryDate}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? { ...r, expectedExpiryDate: val }
                                          : r
                                      )
                                    );
                                  }}
                                  className="input-standard tabular-nums"
                                />
                              </div>

                              {medBatches.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {medBatches
                                    .filter(
                                      (b) => b.expiryDate.slice(0, 10) > todayStr
                                    )
                                    .map((b) => {
                                      const isSelected =
                                        matchedBatchByNo?.id === b.id &&
                                        !expiryMismatch;
                                      return (
                                        <button
                                          key={b.id}
                                          type="button"
                                          onClick={() =>
                                            setEditRows((prev) =>
                                              prev.map((r, i) =>
                                                i === idx
                                                  ? {
                                                      ...r,
                                                      expectedExpiryDate:
                                                        b.expiryDate.slice(0, 10),
                                                      expectedBatchNumber:
                                                        b.batchNumber,
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                          className={`px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums border cursor-pointer ${
                                            isSelected
                                              ? "bg-[#e8f6f8] text-[#086880] border-[#086880] font-semibold"
                                              : "bg-white text-[#475569] border-[#cbd5e1]"
                                          }`}
                                        >
                                          {b.batchNumber} (
                                          {formatDateVn(b.expiryDate)})
                                        </button>
                                      );
                                    })}
                                </div>
                              )}

                              <div className="flex flex-col gap-0.5">
                                {isExpiredOrToday && (
                                  <span className="text-[11px] font-semibold text-[#dc2626]">
                                    ⛔ Lô đã hết hạn — không thể xác nhận nhập!
                                  </span>
                                )}
                                {isShortExpiry && (
                                  <span className="text-[11px] font-semibold text-[#b45309]">
                                    ⚠️ Lô cận hạn: còn {daysLeft} ngày (&lt; 6
                                    tháng)
                                  </span>
                                )}
                                {expiryMismatch && matchedBatchByNo ? (
                                  <span className="text-[11px] font-semibold text-[#dc2626]">
                                    ⛔ Trùng số lô{" "}
                                    {matchedBatchByNo.batchNumber} nhưng lệch
                                    HSD (
                                    {formatDateVn(matchedBatchByNo.expiryDate)})
                                  </span>
                                ) : matchedBatchByNo ? (
                                  <span className="kv-badge kv-badge-success w-fit">
                                    Cộng dồn lô {matchedBatchByNo.batchNumber}{" "}
                                    (+{Number(row.quantity) || 0})
                                  </span>
                                ) : (
                                  <span className="kv-badge kv-badge-primary w-fit">
                                    Số lô mới → Tạo lô mới
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="text-right">
                            <input
                              type="number"
                              min={1}
                              required
                              value={row.quantity}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, quantity: val } : r
                                  )
                                );
                              }}
                              className="input-standard w-24 text-right tabular-nums"
                            />
                          </td>
                          <td className="text-right">
                            <div className="flex flex-col items-end gap-1">
                              <input
                                type="number"
                                min={0}
                                required
                                value={row.unitPrice}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, unitPrice: val } : r
                                    )
                                  );
                                }}
                                className={`input-standard w-32 text-right tabular-nums ${
                                  isNegativeMargin
                                    ? "!border-[#d97706] !bg-[#fffbeb]"
                                    : ""
                                }`}
                              />
                              {isNegativeMargin && selectedMed && (
                                <span className="text-[10.5px] font-bold text-[#b45309]">
                                  ⚠️ ≥ Giá bán lẻ ({formatVnd(selectedMed.price)}
                                  )
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="text-right font-semibold text-[#14171a] tabular-nums whitespace-nowrap">
                            {formatVnd(lineTotal)}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              disabled={editRows.length <= 1}
                              onClick={() =>
                                setEditRows((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="kv-btn kv-btn-outline h-8 px-2 text-[#dc2626]"
                              title="Xóa dòng"
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                delete
                              </span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="p-4 bg-[#f8fafd] border-t border-[#e2e8f0] flex items-center justify-end text-[12.5px] text-[#677484]">
                <span className="font-semibold text-[#14171a] tabular-nums">
                  Tổng số lượng: {totalQuantity} đơn vị
                </span>
              </div>
            </form>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>STT</th>
                      <th>Mã &amp; Tên thuốc</th>
                      <th>Số lô &amp; HSD dự kiến</th>
                      <th>Lô kho đã gắn</th>
                      <th className="text-right">Số lượng</th>
                      <th className="text-right">Đơn giá nhập</th>
                      <th className="text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="kv-summary-row">
                      <td colSpan={4} className="text-[#677484]">
                        Tổng cộng ({receipt.items.length} dòng lô hàng)
                      </td>
                      <td className="text-right tabular-nums text-[#086880]">
                        {totalQuantity}
                      </td>
                      <td></td>
                      <td className="text-right tabular-nums text-[#086880]">
                        {formatVnd(receipt.totalAmount)}
                      </td>
                    </tr>
                    {receipt.items.map((item, idx) => (
                      <tr key={item.id} className="kv-data-row">
                        <td className="font-mono text-[#677484] tabular-nums">
                          {idx + 1}
                        </td>
                        <td>
                          <Link
                            href={`/medicines/${item.medicineId}`}
                            className="font-semibold text-[#086880] hover:underline"
                          >
                            TH{String(item.medicineId).padStart(4, "0")} —{" "}
                            {item.medicine.name}
                          </Link>
                          {item.medicine.dosage && (
                            <div className="text-[12px] text-[#677484]">
                              {item.medicine.dosage} • ĐVT: {item.medicine.unit}
                            </div>
                          )}
                        </td>
                        <td className="font-mono text-[#25292e] tabular-nums">
                          <div>Số lô: {item.expectedBatchNumber}</div>
                          <div className="text-[12px] text-[#677484]">
                            HSD: {formatDateVn(item.expectedExpiryDate)}
                          </div>
                        </td>
                        <td>
                          {item.batch ? (
                            <div className="flex flex-col gap-0.5">
                              <span className="kv-badge kv-badge-success font-mono tabular-nums w-fit">
                                LO{String(item.batch.id).padStart(4, "0")} •{" "}
                                {item.batch.batchNumber}
                              </span>
                              <span className="text-[11.5px] text-[#677484] tabular-nums">
                                Tồn hiện tại: {item.batch.stockQuantity}{" "}
                                {item.medicine.unit}
                              </span>
                            </div>
                          ) : (
                            <span className="kv-badge kv-badge-gray">
                              Chưa gắn lô
                            </span>
                          )}
                        </td>
                        <td className="text-right font-semibold text-[#14171a] tabular-nums">
                          +{item.quantity} {item.medicine.unit}
                        </td>
                        <td className="text-right tabular-nums text-[#25292e]">
                          {formatVnd(item.unitPrice)}
                        </td>
                        <td className="text-right font-bold text-[#14171a] tabular-nums whitespace-nowrap">
                          {formatVnd(item.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Pane: Voucher Summary & Actions */}
        <aside className="kv2Right">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
              <div className="flex flex-col">
                <span className="text-[12px] font-semibold text-[#677484]">
                  THÔNG TIN CHỨNG TỪ NHẬP KHO
                </span>
                <span className="text-[16px] font-bold text-[#086880] font-mono tabular-nums">
                  {formatPnCode(receipt.id)}
                </span>
              </div>
              <span
                className={`kv-badge ${
                  receipt.status === "HOAN_TAT"
                    ? "kv-badge-success"
                    : receipt.status === "NHAP"
                      ? "kv-badge-warning"
                      : "kv-badge-gray"
                }`}
              >
                {receipt.status === "HOAN_TAT"
                  ? "Đã duyệt nhập kho"
                  : receipt.status === "NHAP"
                    ? "Chờ Quản lý phê duyệt"
                    : "Đã từ chối / Hủy"}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-semibold text-[#677484]">
                Nhà cung cấp dược phẩm
              </label>
              {isDraft && canEditReceipt ? (
                <select
                  value={editSupplierId}
                  onChange={(e) => setEditSupplierId(Number(e.target.value))}
                  aria-label="Chọn nhà cung cấp"
                  className="input-standard w-full"
                >
                  {selectableSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      NCC{String(s.id).padStart(4, "0")} — {s.name}
                      {!s.isActive ? " [Ngừng HT]" : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="p-3 rounded-md bg-[#f8fafd] border border-[#e2e8f0] flex flex-col gap-1">
                  <span className="font-semibold text-[#14171a]">
                    {receipt.supplier.name}
                  </span>
                  <span className="text-[12px] text-[#677484] tabular-nums">
                    Mã NCC:{" "}
                    <strong className="text-[#086880]">
                      NCC{String(receipt.supplier.id).padStart(4, "0")}
                    </strong>{" "}
                    • SĐT: {receipt.supplier.phone ?? "Chưa cập nhật"}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5 py-2.5 border-y border-[#e2e8f0] text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">Người lập phiếu:</span>
                <span className="font-semibold text-[#14171a]">
                  {receipt.staff.fullName}{" "}
                  <span className="text-[11.5px] font-mono text-[#086880]">
                    (NV{String(receipt.staff.id).padStart(3, "0")})
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">Kho nhận hàng:</span>
                <span className="font-medium text-[#25292e]">
                  Kho Dược chính
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">Thời điểm tạo:</span>
                <span className="tabular-nums text-[#25292e]">
                  {formatDateTimeVn(receipt.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">Thời điểm hoàn tất:</span>
                <span className="tabular-nums font-semibold text-[#086880]">
                  {receipt.completedAt
                    ? formatDateTimeVn(receipt.completedAt)
                    : "Chưa hoàn tất"}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#e8f6f8] border border-[#b3d4fc] flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[12.5px] text-[#004392]">
                <span>Tổng dòng lô nhập:</span>
                <span className="font-semibold tabular-nums">
                  {isDraft && canEditReceipt
                    ? editRows.length
                    : receipt.items.length}{" "}
                  dòng ({totalQuantity} ĐVT)
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-1 border-t border-[#cce2fd]">
                <span className="text-[13px] font-bold text-[#004392]">
                  Tổng tiền nhập:
                </span>
                <span className="text-[20px] font-bold text-[#086880] tabular-nums">
                  {formatVnd(
                    isDraft && canEditReceipt
                      ? draftCalculatedTotal
                      : receipt.totalAmount
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-4 border-t border-[#e2e8f0] mt-4">
            {isDraft && canManageReceipt ? (
              <>
                {isManager ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmReceipt}
                    className="kv-btn kv-btn-success w-full h-10 text-[13.5px] font-semibold"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      check_circle
                    </span>
                    <span>Xác nhận nhập kho</span>
                  </button>
                ) : (
                  <div className="p-2.5 rounded-lg bg-[#fffbeb] border border-[#fde68a] text-[#b45309] text-[12px] font-medium text-center">
                    ⏳ Phiếu nhập này đang chờ <strong>Quản lý nhà thuốc</strong> kiểm tra và phê duyệt để cộng tồn kho.
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {canEditReceipt && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSaveDraftChanges()}
                      className="kv-btn kv-btn-primary w-full"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        save
                      </span>
                      <span>Lưu cập nhật</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCancelReceipt}
                    className="kv-btn kv-btn-danger w-full"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      cancel
                    </span>
                    <span>{isManager ? "Từ chối / Hủy" : "Hủy đề xuất"}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="text-[12px] text-[#677484] text-center py-1">
                  {receipt.status === "HOAN_TAT"
                    ? "Chứng từ đã khóa sổ và cập nhật tồn kho theo lô."
                    : receipt.status === "DA_HUY"
                      ? "Phiếu nhập này đã bị hủy, không phát sinh tồn kho."
                      : "Chỉ Nhân viên Quản lý kho / Quản lý mới có quyền xác nhận phiếu nháp."}
                </div>
                <Link
                  href="/goods-receipts"
                  className="kv-btn kv-btn-outline w-full"
                >
                  Quay lại danh sách phiếu nhập
                </Link>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
