"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getStocktakeByIdApi,
  updateStocktakeApi,
  submitStocktakeApi,
  approveStocktakeApi,
  requestRecheckStocktakeApi,
  getInventoryLotsApi,
  getStoredAuthUser,
  type StocktakeRecord,
  type InventoryLotRecord,
} from "@/lib/api-client";

interface EditableStocktakeRow {
  batchId: number;
  actualQuantity: string;
  reason: string;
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

function formatKkCode(id: number): string {
  return `KK${String(id).padStart(4, "0")}`;
}

export default function StocktakeDetailPage() {
  const params = useParams<{ id: string }>();
  const stocktakeId = Number(params?.id || 0);

  const [stocktake, setStocktake] = useState<StocktakeRecord | null>(null);
  const [lots, setLots] = useState<InventoryLotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [canCreateAndSubmit, setCanCreateAndSubmit] = useState(false);
  const [canApprove, setCanApprove] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [editRows, setEditRows] = useState<EditableStocktakeRow[]>([]);
  const [refreshSnapshotOnSave, setRefreshSnapshotOnSave] = useState(false);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3800);
  }, []);

  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!stocktakeId) return;
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setError(null);
      try {
        const [stRes, lotRes] = await Promise.all([
          getStocktakeByIdApi(stocktakeId),
          getInventoryLotsApi(),
        ]);
        const st = stRes.data;
        setStocktake(st);
        setLots(lotRes.data);
        const shouldRefresh =
          st.status === "KIEM_TRA_LAI" || st.items.some((i) => i.isStale);
        setRefreshSnapshotOnSave(shouldRefresh);
        setEditRows(
          st.items.map((it) => {
            const autoSyncStaleMatched =
              st.status !== "DA_DUYET" &&
              it.isStale &&
              it.actualQuantity === it.systemQuantity &&
              !it.reason?.trim();
            return {
              batchId: it.batchId,
              actualQuantity: String(
                autoSyncStaleMatched
                  ? it.batch.currentStockQuantity
                  : it.actualQuantity
              ),
              reason: it.reason ?? "",
            };
          })
        );
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải chi tiết phiếu kiểm kê."
        );
      } finally {
        setLoading(false);
      }
    },
    [stocktakeId]
  );

  useEffect(() => {
    const syncRole = () => {
      const u = getStoredAuthUser();
      setCanCreateAndSubmit(
        u.roles.includes("QUAN_LY_KHO") || u.roles.includes("QUAN_LY")
      );
      setCanApprove(u.roles.includes("QUAN_LY"));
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

  async function handleSaveEditableRows(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!stocktake) return;
    setSubmitting(true);
    try {
      const res = await updateStocktakeApi(stocktake.id, {
        refreshSnapshot: refreshSnapshotOnSave,
        items: editRows.map((r) => ({
          batchId: Number(r.batchId),
          actualQuantity: Math.max(0, Number(r.actualQuantity) || 0),
          reason: r.reason || null,
        })),
      });
      setStocktake(res.data);
      showToast("success", "Đã lưu cập nhật số liệu kiểm kê.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể lưu phiếu kiểm kê."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitForApproval() {
    if (!stocktake) return;
    setSubmitting(true);
    try {
      if (
        (stocktake.status === "NHAP" || stocktake.status === "KIEM_TRA_LAI") &&
        canCreateAndSubmit
      ) {
        await updateStocktakeApi(stocktake.id, {
          refreshSnapshot: refreshSnapshotOnSave,
          items: editRows.map((r) => ({
            batchId: Number(r.batchId),
            actualQuantity: Math.max(0, Number(r.actualQuantity) || 0),
            reason: r.reason || null,
          })),
        });
      }
      const res = await submitStocktakeApi(stocktake.id);
      setStocktake(res.data);
      showToast(
        "success",
        `Đã gửi phiếu kiểm kê ${formatKkCode(res.data.id)} sang trạng thái CHO_DUYET.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể gửi duyệt kiểm kê."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApprove() {
    if (!stocktake) return;
    const isEditing =
      stocktake.status !== "DA_DUYET" &&
      (canApprove ||
        ((stocktake.status === "NHAP" || stocktake.status === "KIEM_TRA_LAI") &&
          canCreateAndSubmit));

    if (isEditing && editRows.length > 0) {
      for (const r of editRows) {
        const lot = lots.find((l) => l.id === Number(r.batchId));
        const existingItem = stocktake.items.find(
          (i) => i.batchId === Number(r.batchId)
        );
        const sysQty =
          lot?.stockQuantity ?? existingItem?.systemQuantity ?? 0;
        const actualQty = Math.max(0, Number(r.actualQuantity) || 0);
        if (actualQty !== sysQty && !r.reason.trim()) {
          showToast(
            "error",
            `Lô ${lot?.batchNumber ?? r.batchId} có chênh lệch (${actualQty - sysQty > 0 ? `+${actualQty - sysQty}` : actualQty - sysQty}), vui lòng chọn hoặc nhập lý do chênh lệch trước khi duyệt.`
          );
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const payload =
        isEditing && editRows.length > 0
          ? {
              refreshSnapshot: true,
              items: editRows.map((r) => ({
                batchId: Number(r.batchId),
                actualQuantity: Math.max(0, Number(r.actualQuantity) || 0),
                reason: r.reason.trim() || null,
              })),
            }
          : { refreshSnapshot: refreshSnapshotOnSave };

      const res = await approveStocktakeApi(stocktake.id, payload);
      setStocktake(res.data);
      showToast(
        "success",
        `Đã phê duyệt phiếu ${formatKkCode(res.data.id)} và cân bằng tồn kho thực tế thành công!`
      );
    } catch (err) {
      await loadData();
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể phê duyệt kiểm kê."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleSyncStaleRowsToCurrentStock() {
    setRefreshSnapshotOnSave(true);
    setEditRows((prev) =>
      prev.map((r) => {
        const lot = lots.find((l) => l.id === Number(r.batchId));
        if (!lot) return r;
        const isExpiredDispose =
          Number(r.actualQuantity) === 0 &&
          r.reason.toLowerCase().includes("hết hạn");
        if (isExpiredDispose) return r;
        return {
          ...r,
          actualQuantity: String(lot.stockQuantity),
          reason: "",
        };
      })
    );
    showToast(
      "success",
      "Đã đồng bộ số lượng đếm thực tế khớp với tồn kho hiện tại."
    );
  }

  async function handleRequestRecheck() {
    if (!stocktake) return;
    setSubmitting(true);
    try {
      const res = await requestRecheckStocktakeApi(stocktake.id);
      setStocktake(res.data);
      showToast(
        "success",
        "Đã chuyển phiếu kiểm kê sang trạng thái kiểm tra lại."
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể yêu cầu kiểm tra lại."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="kv-page">
        <div className="kv-card p-12 text-center text-[#677484]">
          Đang tải chi tiết phiếu kiểm kê kho...
        </div>
      </div>
    );
  }

  if (error || !stocktake) {
    return (
      <div className="kv-page">
        <div className="kv-card p-8 flex flex-col items-start gap-4">
          <div className="text-[14px] text-[#dc2626] font-semibold">
            {error ?? "Không tìm thấy phiếu kiểm kê."}
          </div>
          <Link href="/stocktakes" className="kv-btn kv-btn-outline">
            ← Quay lại danh sách kiểm kê
          </Link>
        </div>
      </div>
    );
  }

  const isEditableState =
    stocktake.status === "NHAP" || stocktake.status === "KIEM_TRA_LAI";
  const isEditableByCurrentUser =
    stocktake.status !== "DA_DUYET" &&
    (canApprove || (isEditableState && canCreateAndSubmit));
  const hasStaleItems = stocktake.items.some((i) => i.isStale);
  const discrepancyCount = isEditableByCurrentUser
    ? editRows.filter((row) => {
        const existingItem = stocktake.items.find(
          (i) => i.batchId === Number(row.batchId)
        );
        const lot = lots.find((l) => l.id === Number(row.batchId));
        const sysQty = refreshSnapshotOnSave
          ? (lot?.stockQuantity ?? 0)
          : (existingItem?.systemQuantity ?? lot?.stockQuantity ?? 0);
        const actualQty = Number(row.actualQuantity) || 0;
        return actualQty !== sysQty;
      }).length
    : stocktake.items.filter((i) => i.discrepancy !== 0).length;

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
          <Link href="/stocktakes" className="kv-btn kv-btn-outline">
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            <span>Danh sách kiểm kê</span>
          </Link>
          <span className="kv-badge kv-badge-primary font-mono tabular-nums">
            {formatKkCode(stocktake.id)}
          </span>
          <h1 className="kv-heading-page">Chi tiết Phiếu kiểm kê kho</h1>
          <span
            className={`kv-badge ${
              stocktake.status === "DA_DUYET"
                ? "kv-badge-success"
                : stocktake.status === "CHO_DUYET"
                  ? "kv-badge-warning"
                  : stocktake.status === "KIEM_TRA_LAI"
                    ? "kv-badge-danger"
                    : "kv-badge-gray"
            }`}
          >
            {stocktake.status === "DA_DUYET"
              ? "Đã điều chỉnh tồn"
              : stocktake.status === "CHO_DUYET"
                ? "Chờ Quản lý duyệt"
                : stocktake.status === "KIEM_TRA_LAI"
                  ? "Cần đếm lại"
                  : "Đang ghi nhận đếm thực tế"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="kv-btn kv-btn-outline"
          >
            <span className="material-symbols-outlined text-[17px]">print</span>
            <span>In biên bản kiểm kê</span>
          </button>
          <Link href="/inventory" className="kv-btn kv-btn-outline-primary">
            <span className="material-symbols-outlined text-[17px]">
              inventory_2
            </span>
            <span>Tồn kho theo lô</span>
          </Link>
        </div>
      </div>

      {/* Header Nhà thuốc Minh Đức khi nhấn In biên bản kiểm kê */}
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
            BIÊN BẢN KIỂM KÊ KHO DƯỢC
          </h1>
          <div className="text-[12px] text-[#2c4c58] font-mono tabular-nums mt-0.5">
            Số biên bản: <strong>{formatKkCode(stocktake.id)}</strong> · Chốt tồn:{" "}
            <strong>{formatDateTimeVn(stocktake.createdAt)}</strong>
          </div>
        </div>
      </div>

      {/* KHỐI THÔNG TIN ĐỊNH DANH BIÊN BẢN KIỂM KÊ KHO DƯỢC (Chỉ hiển thị trên mẫu In biên bản) */}
      <div className="hidden print:grid grid-cols-2 gap-x-8 gap-y-2 p-3.5 mb-2 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] text-[12px]">
        <div className="flex flex-col gap-1.5 sm:pr-3 sm:border-r sm:border-[#edf5f6]">
          <span className="text-[11px] font-bold uppercase tracking-wide text-[#5c7a86]">
            1. Định danh biên bản &amp; Kho
          </span>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Mã biên bản:</span>
            <strong className="font-mono text-[#086880] tabular-nums text-[13.5px]">
              {formatKkCode(stocktake.id)}
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Trạng thái:</span>
            <span
              className={`kv-badge ${
                stocktake.status === "DA_DUYET"
                  ? "kv-badge-success"
                  : stocktake.status === "CHO_DUYET"
                    ? "kv-badge-warning"
                    : stocktake.status === "KIEM_TRA_LAI"
                      ? "kv-badge-danger"
                      : "kv-badge-gray"
              }`}
            >
              {stocktake.status === "DA_DUYET"
                ? "Đã duyệt & Cân bằng kho"
                : stocktake.status === "CHO_DUYET"
                  ? "Chờ Quản lý phê duyệt"
                  : stocktake.status === "KIEM_TRA_LAI"
                    ? "Yêu cầu kiểm đếm lại"
                    : "Phiếu tạm (Đang đếm)"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Phạm vi kho:</span>
            <strong className="text-[#072a36]">Kho Dược chính</strong>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 lg:pr-3 lg:border-r lg:border-[#edf5f6]">
          <span className="text-[11px] font-bold uppercase tracking-wide text-[#5c7a86]">
            2. Nhân sự kiểm đếm (Người lập)
          </span>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Họ và tên:</span>
            <strong className="text-[#072a36]">
              {stocktake.creator.fullName}
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Mã nhân viên:</span>
            <span className="font-mono font-semibold text-[#086880]">
              NV{String(stocktake.creator.id).padStart(3, "0")}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Nhiệm vụ:</span>
            <span className="font-medium text-[#2c4c58]">
              Kiểm đếm thực tế tại kệ
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 sm:pr-3 sm:border-r sm:border-[#edf5f6]">
          <span className="text-[11px] font-bold uppercase tracking-wide text-[#5c7a86]">
            3. Người phê duyệt &amp; Khóa sổ
          </span>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Người phê duyệt:</span>
            <strong className="text-[#072a36]">
              {stocktake.approver
                ? stocktake.approver.fullName
                : "Chưa phê duyệt"}
            </strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Mã người duyệt:</span>
            <span className="font-mono font-semibold text-[#086880]">
              {stocktake.approver
                ? `NV${String(stocktake.approver.id).padStart(3, "0")}`
                : "Chờ cấp Quản lý"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Hiệu lực tồn kho:</span>
            <span className="font-medium text-[#2c4c58]">
              {stocktake.status === "DA_DUYET"
                ? "Đã cập nhật tồn thực tế"
                : "Chưa điều chỉnh tồn"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wide text-[#5c7a86]">
            4. Thời gian &amp; Kết quả đối chiếu
          </span>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Thời điểm chốt tồn:</span>
            <span className="font-mono tabular-nums text-[#2c4c58]">
              {formatDateTimeVn(stocktake.createdAt)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Thời điểm duyệt:</span>
            <span className="font-mono tabular-nums font-semibold text-[#086880]">
              {stocktake.completedAt
                ? formatDateTimeVn(stocktake.completedAt)
                : "Chưa hoàn tất"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5c7a86]">Tổng hợp lô:</span>
            <strong className="text-[#004860] tabular-nums">
              {stocktake.items.length} lô (
              {stocktake.items.length - discrepancyCount} khớp •{" "}
              {discrepancyCount} lệch)
            </strong>
          </div>
        </div>
      </div>

      {/* Stale Version Warning Callout */}
      {(hasStaleItems || stocktake.status === "KIEM_TRA_LAI") && (
        <div className="p-3.5 rounded-lg bg-[#fff3e5] border border-[#ffd8a8] text-[#b25f00] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-[#ff8800]">
              warning
            </span>
            <span className="text-[13px] font-medium">
              <strong>Lưu ý biến động tồn kho:</strong> Một số lô phát sinh giao
              dịch bán/nhập sau thời điểm mở phiếu. Hệ thống đã cập nhật cột{" "}
              <strong>Tồn hiện tại</strong> để{" "}
              {canApprove
                ? "Quản lý kiểm tra và bấm Phê duyệt & Cân bằng kho ngay."
                : "Thủ kho rà soát trước khi gửi duyệt."}
            </span>
          </div>
          {isEditableByCurrentUser && (
            <button
              type="button"
              onClick={handleSyncStaleRowsToCurrentStock}
              className="px-3 py-1.5 rounded-md bg-white border border-[#f59e0b] text-[#b45309] hover:bg-[#fffbeb] text-[12px] font-bold shrink-0 cursor-pointer"
            >
              Đồng bộ đếm theo tồn hiện tại
            </button>
          )}
        </div>
      )}

      {/* 2-Pane Split Transaction Workspace (kv2Left + kv2Right) */}
      <div className="kv-split-workspace">
        {/* Left Pane: CT_KIEM_KE Batch Comparison Table */}
        <div className="kv2Left overflow-hidden">
          <div className="px-4 py-3 bg-[#f8fafd] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#086880]">
                fact_check
              </span>
              <h2 className="text-[13.5px] font-semibold text-[#14171a]">
                Bảng đối chiếu lô kiểm kê
              </h2>
              <span className="kv-badge kv-badge-primary tabular-nums">
                {isEditableByCurrentUser
                  ? editRows.length
                  : stocktake.items.length}{" "}
                lô
              </span>
            </div>

            {isEditableByCurrentUser && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="kv-radio-row text-[12.5px]">
                  <input
                    type="checkbox"
                    checked={refreshSnapshotOnSave}
                    onChange={(e) => setRefreshSnapshotOnSave(e.target.checked)}
                  />
                  <span>
                    Cập nhật lại số lượng tồn hệ thống hiện tại
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    setEditRows((prev) => [
                      ...prev,
                      {
                        batchId: lots[0]?.id ?? 1,
                        actualQuantity: String(lots[0]?.stockQuantity ?? 0),
                        reason: "",
                      },
                    ])
                  }
                  className="kv-btn kv-btn-outline-primary h-8 px-3 text-[12px]"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    add
                  </span>
                  <span>Thêm lô kiểm kê</span>
                </button>
              </div>
            )}
          </div>

          {isEditableByCurrentUser ? (
            <form
              onSubmit={handleSaveEditableRows}
              className="flex-1 flex flex-col justify-between"
            >
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>1. Thuốc kiểm kê</th>
                      <th>2. Số lô &amp; Hạn dùng</th>
                      <th className="text-right">
                        Tồn ghi nhận
                      </th>
                      <th className="text-right">Tồn hiện tại</th>
                      <th className="text-right">
                        Đếm thực tế *
                      </th>
                      <th className="text-right">Chênh lệch</th>
                      <th>Lý do chênh lệch</th>
                      <th className="text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {editRows.map((row, idx) => {
                      const existingItem = stocktake.items.find(
                        (i) => i.batchId === Number(row.batchId)
                      );
                      const lot = lots.find(
                        (l) => l.id === Number(row.batchId)
                      );
                      const currentMedId =
                        lot?.medicineId ??
                        existingItem?.batch.medicineId ??
                        lots[0]?.medicineId ??
                        0;
                      const siblingLots = lots.filter(
                        (l) => l.medicineId === currentMedId
                      );
                      const uniqueMedicines = Array.from(
                        lots.reduce(
                          (map, l) => {
                            if (!map.has(l.medicineId)) {
                              map.set(l.medicineId, l.medicine);
                            }
                            return map;
                          },
                          new Map<number, InventoryLotRecord["medicine"]>()
                        )
                      );

                      const sysQty = refreshSnapshotOnSave
                        ? (lot?.stockQuantity ?? 0)
                        : (existingItem?.systemQuantity ??
                          lot?.stockQuantity ??
                          0);
                      const actualQty = Number(row.actualQuantity) || 0;
                      const diff = actualQty - sysQty;

                      return (
                        <tr key={idx} className="kv-data-row">
                          <td>
                            <select
                              value={currentMedId}
                              onChange={(e) => {
                                const nextMedId = Number(e.target.value);
                                const firstLot = lots.find(
                                  (l) => l.medicineId === nextMedId
                                );
                                if (!firstLot) return;
                                setEditRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          batchId: firstLot.id,
                                          actualQuantity: String(
                                            firstLot.isExpired
                                              ? 0
                                              : firstLot.stockQuantity
                                          ),
                                          reason: firstLot.isExpired
                                            ? "Xuất hủy lô hết hạn"
                                            : "",
                                        }
                                      : r
                                  )
                                );
                              }}
                              aria-label="Thuốc kiểm kê"
                              className="input-standard w-full min-w-[200px]"
                            >
                              {uniqueMedicines.map(([mId, med]) => (
                                <option key={mId} value={mId}>
                                  TH{String(mId).padStart(4, "0")} — {med.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <div className="flex flex-col gap-1">
                              <select
                                value={row.batchId}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  const targetLot = lots.find(
                                    (l) => l.id === val
                                  );
                                  setEditRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            batchId: val,
                                            actualQuantity: String(
                                              targetLot?.isExpired
                                                ? 0
                                                : (targetLot?.stockQuantity ??
                                                  0)
                                            ),
                                            reason: targetLot?.isExpired
                                              ? "Xuất hủy lô hết hạn"
                                              : r.reason,
                                          }
                                        : r
                                    )
                                  );
                                }}
                                aria-label="Số lô kiểm kê"
                                className="input-standard w-full min-w-[190px]"
                              >
                                {(siblingLots.length > 0
                                  ? siblingLots
                                  : existingItem
                                    ? [
                                        {
                                          id: existingItem.batchId,
                                          batchNumber:
                                            existingItem.batch.batchNumber,
                                          expiryDate:
                                            existingItem.batch.expiryDate,
                                          isExpired: false,
                                        },
                                      ]
                                    : []
                                ).map((l) => (
                                  <option key={l.id} value={l.id}>
                                    Lô {l.batchNumber} (HSD:{" "}
                                    {formatDateVn(l.expiryDate)})
                                  </option>
                                ))}
                              </select>
                              {lot?.isExpired && actualQty > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? {
                                              ...r,
                                              actualQuantity: "0",
                                              reason:
                                                "Xuất hủy lô hết hạn theo quy trình GPP",
                                            }
                                          : r
                                      )
                                    )
                                  }
                                  className="self-start px-2 py-0.5 rounded bg-[#fef2f2] border border-[#fecaca] text-[#dc2626] hover:bg-[#fee2e2] text-[11px] font-semibold cursor-pointer"
                                >
                                  Loại bỏ lô hết hạn
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#25292e]">
                            {existingItem
                              ? `${existingItem.systemQuantity} ${lot?.medicine.unit ?? ""}`
                              : "Lô mới"}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#14171a]">
                            {lot
                              ? `${lot.stockQuantity} ${lot.medicine.unit}`
                              : "—"}
                          </td>
                          <td className="text-right">
                            <input
                              type="number"
                              min={0}
                              required
                              value={row.actualQuantity}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, actualQuantity: val }
                                      : r
                                  )
                                );
                              }}
                              className="input-standard w-24 text-right tabular-nums"
                            />
                          </td>
                          <td className="text-right tabular-nums">
                            <span
                              className={`kv-badge ${
                                diff === 0
                                  ? "kv-badge-success"
                                  : "kv-badge-danger"
                              }`}
                            >
                              {diff > 0 ? `+${diff}` : diff}
                            </span>
                          </td>
                          <td>
                            <div className="flex flex-col gap-1.5">
                              <textarea
                                rows={row.reason.length > 34 ? 2 : 1}
                                required={diff !== 0}
                                placeholder={
                                  diff !== 0
                                    ? "Bắt buộc nhập lý do lệch *"
                                    : "Ghi chú (tùy chọn)"
                                }
                                value={row.reason}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, reason: val } : r
                                    )
                                  );
                                }}
                                className={`input-standard w-full min-w-[240px] !h-auto min-h-[34px] py-1.5 px-2.5 leading-snug resize-y break-words ${
                                  diff !== 0 && !row.reason.trim()
                                    ? "border-[#dc2626]"
                                    : ""
                                }`}
                              />
                              {diff !== 0 && (
                                <div className="flex flex-wrap items-center gap-1">
                                  {[
                                    "Xuất hủy lô hết hạn theo quy trình GPP",
                                    "Hư hỏng / Rách vỉ",
                                    "Sai lệch kiểm đếm kỳ trước",
                                    "Hao hụt bảo quản",
                                  ].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() =>
                                        setEditRows((prev) =>
                                          prev.map((r, i) =>
                                            i === idx
                                              ? { ...r, reason: preset }
                                              : r
                                          )
                                        )
                                      }
                                      className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer ${
                                        row.reason === preset
                                          ? "bg-[#086880] text-white font-semibold"
                                          : "bg-[#edf5f6] text-[#2c4c58] hover:bg-[#dce8eb]"
                                      }`}
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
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
                              title="Xóa lô"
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
            </form>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              <div className="overflow-x-auto">
                <table className="kv-table">
                  <thead>
                    <tr className="kv-thead-Row">
                      <th>Số lô &amp; HSD</th>
                      <th>Mã &amp; Tên thuốc</th>
                      <th className="text-right">Tồn ghi nhận</th>
                      <th className="text-right">Tồn kho hiện tại</th>
                      <th className="text-right">Đếm thực tế</th>
                      <th className="text-right">Chênh lệch</th>
                      <th>Lý do chênh lệch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stocktake.items.map((item) => (
                      <tr key={item.id} className="kv-data-row">
                        <td className="font-mono tabular-nums">
                          <div className="font-semibold text-[#14171a]">
                            {item.batch.batchNumber}
                          </div>
                          <div className="text-[11.5px] text-[#677484]">
                            HSD: {formatDateVn(item.batch.expiryDate)}
                          </div>
                        </td>
                        <td>
                          <Link
                            href={`/medicines/${item.batch.medicineId}`}
                            className="font-semibold text-[#086880] hover:underline"
                          >
                            TH{String(item.batch.medicineId).padStart(4, "0")}{" "}
                            — {item.batch.medicine.name}
                          </Link>
                        </td>
                        <td className="text-right tabular-nums text-[#25292e]">
                          {item.systemQuantity} {item.batch.medicine.unit}
                        </td>
                        <td className="text-right tabular-nums text-[#14171a]">
                          {item.batch.currentStockQuantity}{" "}
                          {item.batch.medicine.unit}
                        </td>
                        <td className="text-right font-bold text-[#14171a] tabular-nums">
                          {item.actualQuantity} {item.batch.medicine.unit}
                        </td>
                        <td className="text-right tabular-nums">
                          <span
                            className={`kv-badge ${
                              item.discrepancy === 0
                                ? "kv-badge-success"
                                : "kv-badge-danger"
                            }`}
                          >
                            {item.discrepancy > 0
                              ? `+${item.discrepancy}`
                              : item.discrepancy}{" "}
                            {item.batch.medicine.unit}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#25292e]">
                              {item.reason || "Khớp số liệu"}
                            </span>
                            {item.isStale && (
                              <span className="kv-badge kv-badge-danger shrink-0">
                                Tồn kho đã biến động
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Chữ ký & Xác nhận Biên bản Kiểm kê chuẩn GPP (Hiển thị khi nhấn In biên bản) */}
              <div className="hidden print:grid grid-cols-3 gap-4 p-4 bg-[#f8fbfb] border-t border-[#cbd5e1] text-center text-[12px]">
                <div className="flex flex-col gap-1">
                  <span className="font-bold text-[#072a36] uppercase text-[11px]">
                    Nhân viên kiểm đếm (Người lập)
                  </span>
                  <span className="text-[11px] text-[#5c7a86]">
                    (Ký xác nhận số đếm thực tế)
                  </span>
                  <span className="mt-3 font-semibold text-[#004860]">
                    {stocktake.creator.fullName}
                  </span>
                  <span className="text-[11px] font-mono text-[#5c7a86]">
                    Mã NV: NV{String(stocktake.creator.id).padStart(3, "0")} •{" "}
                    {formatDateTimeVn(stocktake.createdAt)}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-bold text-[#072a36] uppercase text-[11px]">
                    Thủ kho dược đối chiếu
                  </span>
                  <span className="text-[11px] text-[#5c7a86]">
                    (Kiểm tra Lô, Hạn dùng &amp; Lý do lệch)
                  </span>
                  <span className="mt-3 font-semibold text-[#2c4c58]">
                    {stocktake.creator.fullName}
                  </span>
                  <span className="text-[11px] text-[#5c7a86]">
                    Kho Dược chính — Nhà thuốc Minh Đức
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-bold text-[#072a36] uppercase text-[11px]">
                    Quản lý nhà thuốc phê duyệt
                  </span>
                  <span className="text-[11px] text-[#5c7a86]">
                    (Duyệt cân bằng tồn kho theo lô)
                  </span>
                  <span className="mt-3 font-semibold text-[#2f6314]">
                    {stocktake.approver
                      ? `${stocktake.approver.fullName} (NV${String(stocktake.approver.id).padStart(3, "0")})`
                      : "Chờ Quản lý phê duyệt"}
                  </span>
                  <span className="text-[11px] text-[#5c7a86]">
                    {stocktake.completedAt
                      ? `Duyệt lúc: ${formatDateTimeVn(stocktake.completedAt)}`
                      : "Chưa khóa sổ"}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Pane: PHIEU_KIEM_KE Workflow & Role-Based Actions */}
        <aside className="kv2Right">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
              <div className="flex flex-col">
                <span className="text-[12px] font-semibold text-[#677484]">
                  BIÊN BẢN KIỂM KÊ KHO
                </span>
                <span className="text-[16px] font-bold text-[#086880] font-mono tabular-nums">
                  {formatKkCode(stocktake.id)}
                </span>
              </div>
              <span
                className={`kv-badge ${
                  stocktake.status === "DA_DUYET"
                    ? "kv-badge-success"
                    : stocktake.status === "CHO_DUYET"
                      ? "kv-badge-warning"
                      : stocktake.status === "KIEM_TRA_LAI"
                        ? "kv-badge-danger"
                        : "kv-badge-gray"
                }`}
              >
                {stocktake.status === "DA_DUYET"
                  ? "Đã cân bằng kho"
                  : stocktake.status === "CHO_DUYET"
                    ? "Chờ phê duyệt"
                    : stocktake.status === "KIEM_TRA_LAI"
                      ? "Yêu cầu đếm lại"
                      : "Phiếu tạm"}
              </span>
            </div>

            {/* Workflow Step Indicator */}
            <div className="p-3 rounded-md bg-[#f8fafd] border border-[#e2e8f0] flex flex-col gap-2">
              <span className="text-[11.5px] font-semibold text-[#677484] uppercase">
                {canApprove
                  ? "Thẩm quyền Quản lý (Chủ nhà thuốc)"
                  : "Quy trình kiểm soát 2 bước"}
              </span>
              {canApprove ? (
                <div className="text-[12px] font-medium text-[#086880]">
                  {stocktake.status === "DA_DUYET"
                    ? "✓ Đã phê duyệt & khóa sổ cân bằng kho"
                    : "Kiểm đếm, đối chiếu & Phê duyệt cân bằng kho trực tiếp (1 bước)"}
                </div>
              ) : (
                <div className="flex items-center justify-between text-[12px] font-medium">
                  <span
                    className={
                      stocktake.status === "NHAP" ||
                      stocktake.status === "KIEM_TRA_LAI"
                        ? "text-[#086880] font-bold"
                        : "text-[#677484]"
                    }
                  >
                    1. Kiểm đếm
                  </span>
                  <span className="text-[#99a2ad]">→</span>
                  <span
                    className={
                      stocktake.status === "CHO_DUYET"
                        ? "text-[#ff8800] font-bold"
                        : "text-[#677484]"
                    }
                  >
                    2. Chờ duyệt
                  </span>
                  <span className="text-[#99a2ad]">→</span>
                  <span
                    className={
                      stocktake.status === "DA_DUYET"
                        ? "text-[#2f6314] font-bold"
                        : "text-[#677484]"
                    }
                  >
                    3. Đã duyệt
                  </span>
                </div>
              )}
            </div>

            {/* Metadata Rows */}
            <div className="flex flex-col gap-2.5 py-2.5 border-y border-[#e2e8f0] text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">
                  Người lập phiếu:
                </span>
                <span className="font-semibold text-[#14171a]">
                  {stocktake.creator.fullName}{" "}
                  <span className="text-[11.5px] font-mono text-[#086880]">
                    (NV{String(stocktake.creator.id).padStart(3, "0")})
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">
                  Người phê duyệt:
                </span>
                <span className="font-semibold text-[#14171a]">
                  {stocktake.approver ? (
                    <>
                      {stocktake.approver.fullName}{" "}
                      <span className="text-[11.5px] font-mono text-[#086880]">
                        (NV{String(stocktake.approver.id).padStart(3, "0")})
                      </span>
                    </>
                  ) : (
                    "Chưa phê duyệt"
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">Phạm vi kiểm kê:</span>
                <span className="font-medium text-[#25292e]">
                  Kho Dược chính
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">Thời điểm chốt tồn:</span>
                <span className="tabular-nums text-[#25292e]">
                  {formatDateTimeVn(stocktake.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">
                  Cập nhật gần nhất:
                </span>
                <span className="tabular-nums text-[#25292e]">
                  {formatDateTimeVn(stocktake.updatedAt)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#677484]">
                  Thời điểm cân bằng kho:
                </span>
                <span className="tabular-nums font-semibold text-[#086880]">
                  {stocktake.completedAt
                    ? formatDateTimeVn(stocktake.completedAt)
                    : "Chưa duyệt"}
                </span>
              </div>
            </div>

            {/* Summary Box */}
            <div className="p-3.5 rounded-lg bg-[#e8f6f8] border border-[#b3d4fc] flex flex-col gap-1.5 text-[12.5px] text-[#004392]">
              <div className="flex items-center justify-between">
                <span>Tổng số lô kiểm đếm:</span>
                <span className="font-bold tabular-nums">
                  {stocktake.items.length} lô
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Số lô phát sinh chênh lệch:</span>
                <span
                  className={`font-bold tabular-nums ${
                    discrepancyCount > 0 ? "text-[#dc2626]" : "text-[#2f6314]"
                  }`}
                >
                  {discrepancyCount} lô
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Role-Based Action Buttons */}
          <div className="flex flex-col gap-2 pt-4 border-t border-[#e2e8f0] mt-4">
            {stocktake.status !== "DA_DUYET" && canApprove && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleApprove}
                  className="kv-btn kv-btn-success w-full h-10 text-[13.5px] font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    verified
                  </span>
                  <span>Phê duyệt &amp; Cân bằng kho ngay</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSaveEditableRows()}
                  className="kv-btn kv-btn-outline w-full"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    save
                  </span>
                  <span>Lưu tạm cập nhật kiểm kê</span>
                </button>
                {stocktake.status === "CHO_DUYET" && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRequestRecheck}
                    className="kv-btn kv-btn-danger w-full"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      replay
                    </span>
                    <span>Yêu cầu Thủ kho đếm lại</span>
                  </button>
                )}
              </>
            )}

            {isEditableState && canCreateAndSubmit && !canApprove && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitForApproval}
                  className="kv-btn kv-btn-primary w-full h-10 text-[13.5px] font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    send
                  </span>
                  <span>Gửi Quản lý phê duyệt</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSaveEditableRows()}
                  className="kv-btn kv-btn-outline w-full"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    save
                  </span>
                  <span>Lưu cập nhật kiểm kê</span>
                </button>
              </>
            )}

            <Link
              href="/stocktakes"
              className="kv-btn kv-btn-outline w-full mt-1"
            >
              Quay lại danh sách kiểm kê
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
