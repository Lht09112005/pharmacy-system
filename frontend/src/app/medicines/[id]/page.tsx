"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getMedicineAvailabilityApi,
  updateMedicineApi,
  approveMedicineStatusApi,
  rejectMedicineStatusApi,
  zeroOutInventoryLotApi,
  deleteInventoryLotApi,
  getStoredAuthUser,
  type MedicineAvailabilityData,
} from "@/lib/api-client";
import { notify } from "@/lib/notify";

type LedgerTab = "BATCHES" | "RECEIPTS" | "SALES" | "STOCKTAKES";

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

function formatMedCode(id: number): string {
  return `TH${String(id).padStart(4, "0")}`;
}

export default function MedicineDetailPage() {
  const params = useParams<{ id: string }>();
  const medicineId = Number(params?.id || 0);

  const [data, setData] = useState<MedicineAvailabilityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<LedgerTab>("BATCHES");

  const [canManageCatalog, setCanManageCatalog] = useState(false);
  const [isManager, setIsManager] = useState(false);
  const [canSell, setCanSell] = useState(false);
  const [canImport, setCanImport] = useState(false);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formName, setFormName] = useState("");
  const [formIngredient, setFormIngredient] = useState("");
  const [formDosage, setFormDosage] = useState("");
  const [formDosageForm, setFormDosageForm] = useState("");
  const [formUnit, setFormUnit] = useState("");
  const [formPrice, setFormPrice] = useState("");
  const [formCostPrice, setFormCostPrice] = useState("");
  const [formManufacturer, setFormManufacturer] = useState("");
  const [formPackagingSpec, setFormPackagingSpec] = useState("");
  const [formSupplierName, setFormSupplierName] = useState("");
  const [formWarningThreshold, setFormWarningThreshold] = useState("10");
  const [formRequiresRx, setFormRequiresRx] = useState(false);
  const [formIsActive, setFormIsActive] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const hasLoadedOnceRef = React.useRef(false);

  const loadDetail = useCallback(
    async (silent = false) => {
      if (!medicineId) return;
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await getMedicineAvailabilityApi(medicineId);
        setData(res.data);
        if (!silent || !hasLoadedOnceRef.current) {
          const med = res.data.medicine;
          setFormName(med.name);
          setFormIngredient(med.activeIngredient ?? "");
          setFormDosage(med.dosage ?? "");
          setFormDosageForm(med.dosageForm ?? "");
          setFormUnit(med.unit);
          setFormPrice(String(med.price));
          setFormCostPrice(med.costPrice ? String(med.costPrice) : "");
          setFormManufacturer(med.manufacturer ?? "");
          setFormPackagingSpec(med.packagingSpec ?? "");
          setFormSupplierName(med.supplierName ?? "");
          setFormWarningThreshold(String(med.warningThreshold));
          setFormRequiresRx(med.requiresPrescription);
          setFormIsActive(med.isActive);
        }
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải thông tin thuốc."
        );
      } finally {
        setLoading(false);
      }
    },
    [medicineId]
  );

  useEffect(() => {
    const syncRole = () => {
      const u = getStoredAuthUser();
      setCanManageCatalog(
        u.roles.includes("QUAN_LY") || u.roles.includes("QUAN_LY_KHO")
      );
      setIsManager(u.roles.includes("QUAN_LY"));
      setCanSell(u.roles.includes("BAN_THUOC") || u.roles.includes("QUAN_LY"));
      setCanImport(
        u.roles.includes("QUAN_LY_KHO") || u.roles.includes("QUAN_LY")
      );
    };
    syncRole();
    void loadDetail(false);
    const onDbSync = () => void loadDetail(true);
    window.addEventListener("pharmacy-db-updated", onDbSync);
    window.addEventListener("pharmacy-auth-updated", syncRole);
    return () => {
      window.removeEventListener("pharmacy-db-updated", onDbSync);
      window.removeEventListener("pharmacy-auth-updated", syncRole);
    };
  }, [loadDetail]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    try {
      const res = await updateMedicineApi(data.medicine.id, {
        name: formName,
        activeIngredient: formIngredient || null,
        dosage: formDosage || null,
        dosageForm: formDosageForm || null,
        unit: formUnit,
        price: formPrice,
        costPrice: formCostPrice || null,
        manufacturer: formManufacturer || null,
        packagingSpec: formPackagingSpec || null,
        supplierName: formSupplierName || null,
        warningThreshold: Number(formWarningThreshold),
        requiresPrescription: formRequiresRx,
        isActive: formIsActive,
      });
      setEditing(false);
      await loadDetail();
      setToast(
        res.data.approvalEvent === "REQUESTED"
          ? "Đã cập nhật thông tin và gửi đề xuất trạng thái chờ Quản lý phê duyệt."
          : "Đã cập nhật hồ sơ thuốc thành công."
      );
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi lưu thuốc.");
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveStatus() {
    if (!data) return;
    try {
      const res = await approveMedicineStatusApi(data.medicine.id);
      await loadDetail();
      setToast(
        res.data.isActive
          ? `Đã phê duyệt mở kinh doanh lại "${res.data.name}".`
          : `Đã phê duyệt ngừng kinh doanh "${res.data.name}".`
      );
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể phê duyệt trạng thái."
      );
    }
  }

  async function handleRejectStatus() {
    if (!data) return;
    try {
      await rejectMedicineStatusApi(data.medicine.id);
      await loadDetail();
      setToast("Đã từ chối / hủy đề xuất thay đổi trạng thái.");
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể từ chối đề xuất."
      );
    }
  }

  if (loading) {
    return (
      <div className="kv-page">
        <div className="kv-card p-12 text-center text-[#677484]">
          Đang tải hồ sơ thuốc và thẻ kho...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="kv-page">
        <div className="kv-card p-8 flex flex-col items-start gap-4">
          <div className="text-[14px] text-[#dc2626] font-semibold">
            {error ?? "Không tìm thấy thuốc."}
          </div>
          <Link href="/medicines" className="kv-btn kv-btn-outline">
            ← Quay lại danh mục thuốc
          </Link>
        </div>
      </div>
    );
  }

  const { medicine } = data;
  const nearExpiryCount = medicine.batches.filter(
    (b) => !b.isExpired && b.stockQuantity > 0 && b.daysUntilExpiry <= 60
  ).length;
  const expiredStockTotal = data.expiredBatches.reduce(
    (sum, b) => sum + b.stockQuantity,
    0
  );
  const isLowStock = medicine.sellableStock <= medicine.warningThreshold;

  return (
    <div className="kv-page flex flex-col gap-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg bg-[#086880] text-white text-[13px] font-medium shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Breadcrumb & Actions */}
      <div className="kv-header-actions">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/medicines" className="kv-btn kv-btn-outline">
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            <span>Danh mục thuốc</span>
          </Link>
          <span className="kv-badge kv-badge-primary font-mono tabular-nums">
            {formatMedCode(medicine.id)}
          </span>
          <h1 className="kv-heading-page">{medicine.name}</h1>
          {medicine.requiresPrescription ? (
            <span className="kv-badge kv-badge-warning">
              Thuốc kê đơn
            </span>
          ) : (
            <span className="kv-badge kv-badge-gray">Không kê đơn</span>
          )}
          <span
            className={`kv-badge ${
              medicine.isActive ? "kv-badge-success" : "kv-badge-danger"
            }`}
          >
            {medicine.isActive ? "Đang kinh doanh" : "Ngừng kinh doanh"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {canManageCatalog && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="kv-btn kv-btn-outline"
            >
              <span className="material-symbols-outlined text-[17px]">edit</span>
              <span>{editing ? "Đóng chỉnh sửa" : "Cập nhật danh mục"}</span>
            </button>
          )}
          {canImport && (
            <Link
              href={`/goods-receipts?action=create&medicineId=${medicine.id}`}
              className="kv-btn kv-btn-outline-primary"
            >
              <span className="material-symbols-outlined text-[17px]">
                move_to_inbox
              </span>
              <span>Nhập thêm lô</span>
            </Link>
          )}
          {canSell && medicine.isActive && (
            <Link href="/sales" className="kv-btn kv-btn-primary">
              <span className="material-symbols-outlined text-[17px]">
                point_of_sale
              </span>
              <span>Bán tại quầy</span>
            </Link>
          )}
        </div>
      </div>

      {/* Banner Phê duyệt Đề xuất Ngừng kinh doanh / Mở bán lại */}
      {medicine.pendingStatusApproval && (
        <div className="kv-card border border-[#fcd34d] bg-[#fffbeb] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-[#d97706] text-[24px]">
              pending_actions
            </span>
            <div>
              <div className="text-[13.5px] font-bold text-[#92400e]">
                Đề xuất{" "}
                {medicine.pendingStatusApproval.targetIsActive
                  ? "mở kinh doanh lại"
                  : "ngừng kinh doanh"}{" "}
                thuốc này đang chờ Quản lý phê duyệt
              </div>
              <div className="text-[12px] text-[#b45309]">
                Người đề xuất:{" "}
                <strong>{medicine.pendingStatusApproval.requestedByName}</strong>{" "}
                • Thời gian:{" "}
                {formatDateTimeVn(medicine.pendingStatusApproval.requestedAt)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isManager ? (
              <>
                <button
                  type="button"
                  onClick={handleApproveStatus}
                  className="kv-btn kv-btn-primary"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    check_circle
                  </span>
                  <span>
                    Phê duyệt{" "}
                    {medicine.pendingStatusApproval.targetIsActive
                      ? "mở bán lại"
                      : "ngừng kinh doanh"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleRejectStatus}
                  className="kv-btn kv-btn-outline text-[#dc2626]"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    close
                  </span>
                  <span>Từ chối</span>
                </button>
              </>
            ) : (
              canManageCatalog && (
                <button
                  type="button"
                  onClick={handleRejectStatus}
                  className="kv-btn kv-btn-outline text-[#b45309]"
                >
                  <span>Hủy đề xuất</span>
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Edit Form */}
      {editing && canManageCatalog && (
        <form onSubmit={handleSaveEdit} className="kv-card p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
            <span className="text-[14px] font-semibold text-[#14171a]">
              Cập nhật hồ sơ thuốc ({formatMedCode(medicine.id)})
            </span>
            <span className="kv-badge kv-badge-primary">Quyền QUAN_LY</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Tên thuốc *
              </span>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Hoạt chất
              </span>
              <input
                type="text"
                value={formIngredient}
                onChange={(e) => setFormIngredient(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Hàm lượng
              </span>
              <input
                type="text"
                value={formDosage}
                onChange={(e) => setFormDosage(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Dạng bào chế
              </span>
              <input
                type="text"
                value={formDosageForm}
                onChange={(e) => setFormDosageForm(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Đơn vị tính cơ sở *
              </span>
              <input
                type="text"
                required
                value={formUnit}
                onChange={(e) => setFormUnit(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Giá bán niêm yết *
              </span>
              <input
                type="number"
                min={0}
                required
                value={formPrice}
                onChange={(e) => setFormPrice(e.target.value)}
                className="input-standard tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Giá vốn tham khảo
              </span>
              <input
                type="number"
                min={0}
                value={formCostPrice}
                onChange={(e) => setFormCostPrice(e.target.value)}
                className="input-standard tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Hãng sản xuất
              </span>
              <input
                type="text"
                value={formManufacturer}
                onChange={(e) => setFormManufacturer(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Quy cách đóng gói
              </span>
              <input
                type="text"
                value={formPackagingSpec}
                onChange={(e) => setFormPackagingSpec(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Nhà cung cấp mặc định
              </span>
              <input
                type="text"
                value={formSupplierName}
                onChange={(e) => setFormSupplierName(e.target.value)}
                className="input-standard"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#677484]">
                Ngưỡng cảnh báo tồn
              </span>
              <input
                type="number"
                min={0}
                value={formWarningThreshold}
                onChange={(e) => setFormWarningThreshold(e.target.value)}
                className="input-standard tabular-nums"
              />
            </label>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="kv-radio-row">
                <input
                  type="checkbox"
                  checked={formRequiresRx}
                  onChange={(e) => setFormRequiresRx(e.target.checked)}
                />
                <span>Thuốc kê đơn bắt buộc</span>
              </label>
              <label className="kv-radio-row">
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                />
                <span>Đang kinh doanh</span>
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-3">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="kv-btn kv-btn-outline"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="kv-btn kv-btn-primary"
            >
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      )}

      {/* Clinical Profile + KPI Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
        <div className="kv-card p-4 flex flex-col justify-between gap-1.5">
          <span className="text-[12px] font-semibold text-[#677484]">
            Hoạt chất &amp; Quy cách bào chế
          </span>
          <div className="text-[14px] font-semibold text-[#14171a]">
            {medicine.activeIngredient || "Chưa cập nhật hoạt chất"}
          </div>
          <div className="text-[12px] text-[#677484]">
            {[
              medicine.dosage,
              medicine.dosageForm,
              `ĐVT chuẩn: ${medicine.unit}`,
            ]
              .filter(Boolean)
              .join(" • ")}
          </div>
        </div>

        <div className="kv-card p-4 flex flex-col justify-between gap-1.5">
          <span className="text-[12px] font-semibold text-[#677484]">
            Giá bán niêm yết
          </span>
          <div className="text-[20px] font-bold text-[#086880] tabular-nums">
            {formatVnd(medicine.price)}
          </div>
          <div className="text-[12px] text-[#677484]">
            Tính trên 1 {medicine.unit}
          </div>
        </div>

        <div className="kv-card p-4 flex flex-col justify-between gap-1.5 bg-[#f8fafd]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#677484]">
              Số lượng còn hạn
            </span>
            <span
              className={`kv-badge ${
                isLowStock ? "kv-badge-warning" : "kv-badge-success"
              }`}
            >
              {isLowStock ? "Sắp hết hàng" : "Còn hàng"}
            </span>
          </div>
          <div className="text-[20px] font-bold text-[#2f6314] tabular-nums">
            {medicine.sellableStock} {medicine.unit}
          </div>
          <div className="text-[12px] text-[#677484] tabular-nums">
            Mức tối thiểu: {medicine.warningThreshold} {medicine.unit}
          </div>
        </div>

        <div className="kv-card p-4 flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#677484]">
              Tổng số lượng trong kho
            </span>
            {nearExpiryCount > 0 && (
              <span className="kv-badge kv-badge-warning">
                {nearExpiryCount} lô sắp hết hạn
              </span>
            )}
          </div>
          <div className="text-[20px] font-bold text-[#14171a] tabular-nums">
            {medicine.totalStock} {medicine.unit}
          </div>
          <div className="text-[12px] text-[#677484]">
            {medicine.batches.length} lô ({data.sellableBatches.length} lô còn
            hạn)
          </div>
        </div>

        <div className="kv-card p-4 flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#677484]">
              Thuốc đã hết hạn
            </span>
            <span
              className={`kv-badge ${
                data.expiredBatches.length > 0
                  ? "kv-badge-danger"
                  : "kv-badge-gray"
              }`}
            >
              {data.expiredBatches.length} lô
            </span>
          </div>
          <div
            className={`text-[20px] font-bold tabular-nums ${
              expiredStockTotal > 0 ? "text-[#dc2626]" : "text-[#677484]"
            }`}
          >
            {expiredStockTotal} {medicine.unit}
          </div>
          <div className="text-[12px] text-[#677484]">
            Đã ngừng bán tự động
          </div>
        </div>
      </div>

      {/* Master-Detail Tabs Table */}
      <div className="kv-table-wrap">
        <div className="kv-detail-tabs">
          {[
            {
              id: "BATCHES" as const,
              label: "Danh sách lô & hạn sử dụng",
              count: medicine.batches.length,
              icon: "layers",
            },
            {
              id: "RECEIPTS" as const,
              label: "Lịch sử nhập kho",
              count: data.receiptHistory.length,
              icon: "move_to_inbox",
            },
            {
              id: "SALES" as const,
              label: "Lịch sử bán hàng",
              count: data.saleHistory.length,
              icon: "receipt_long",
            },
            {
              id: "STOCKTAKES" as const,
              label: "Lịch sử kiểm kho",
              count: data.stocktakeHistory.length,
              icon: "fact_check",
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`kv-tab-btn ${active ? "active" : ""}`}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                <span
                  className={`kv-badge tabular-nums ${
                    active ? "kv-badge-primary" : "kv-badge-gray"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === "BATCHES" && (
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th>Thứ tự ưu tiên bán</th>
                  <th>Mã lô</th>
                  <th>Số lô</th>
                  <th>Hạn sử dụng</th>
                  <th>Tình trạng hạn dùng</th>
                  <th className="text-right">Số lượng còn</th>
                  {canManageCatalog && (
                    <th className="text-right">Thao tác xử lý lô</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {medicine.batches.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManageCatalog ? 7 : 6}
                      className="py-10 text-center text-[#677484]"
                    >
                      Chưa có lô thuốc nào được nhập kho cho mặt hàng này.
                    </td>
                  </tr>
                ) : (
                  medicine.batches.map((b) => {
                    const fefoIndex = data.sellableBatches.findIndex(
                      (sb) => sb.id === b.id
                    );
                    return (
                      <tr key={b.id} className="kv-data-row">
                        <td>
                          {fefoIndex >= 0 ? (
                            <span className="kv-badge kv-badge-success tabular-nums">
                              Bán trước #{fefoIndex + 1}
                            </span>
                          ) : b.isExpired ? (
                            <span className="kv-badge kv-badge-danger">
                              Ngừng bán
                            </span>
                          ) : (
                            <span className="kv-badge kv-badge-gray">
                              Đã hết hàng (0)
                            </span>
                          )}
                        </td>
                        <td className="font-mono text-[#677484] tabular-nums">
                          LO{String(b.id).padStart(4, "0")}
                        </td>
                        <td className="font-mono font-semibold text-[#14171a] tabular-nums">
                          {b.batchNumber}
                        </td>
                        <td className="tabular-nums font-medium text-[#14171a]">
                          {formatDateVn(b.expiryDate)}
                        </td>
                        <td>
                          {b.isExpired ? (
                            <span className="kv-badge kv-badge-danger tabular-nums">
                              Đã quá hạn {Math.abs(b.daysUntilExpiry)} ngày
                            </span>
                          ) : b.daysUntilExpiry <= 60 ? (
                            <span className="kv-badge kv-badge-warning tabular-nums">
                              Sắp hết hạn (còn {b.daysUntilExpiry} ngày)
                            </span>
                          ) : (
                            <span className="kv-badge kv-badge-primary tabular-nums">
                              Còn {b.daysUntilExpiry} ngày
                            </span>
                          )}
                        </td>
                        <td className="text-right font-bold text-[#14171a] tabular-nums">
                          {b.stockQuantity} {medicine.unit}
                        </td>
                        {canManageCatalog && (
                          <td className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Link
                                href={`/stocktakes?action=create&medicineId=${medicine.id}&disposeBatchId=${b.id}`}
                                className={`kv-btn !h-7 !px-2.5 !text-[11.5px] ${
                                  b.isExpired
                                    ? "kv-btn-danger"
                                    : "kv-btn-outline-primary"
                                }`}
                              >
                                {b.isExpired
                                  ? "Kiểm kê loại bỏ lô hết hạn"
                                  : "Kiểm kê lô"}
                              </Link>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "RECEIPTS" && (
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th>Mã phiếu nhập</th>
                  <th>Nhà cung cấp</th>
                  <th>Số lô &amp; Hạn sử dụng</th>
                  <th className="text-right">Số lượng nhập</th>
                  <th className="text-right">Đơn giá nhập</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {data.receiptHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#677484]">
                      Chưa có lịch sử phiếu nhập cho thuốc này.
                    </td>
                  </tr>
                ) : (
                  data.receiptHistory.map((r, i) => (
                    <tr key={`${r.receiptId}-${i}`} className="kv-data-row">
                      <td className="font-mono font-semibold text-[#086880] tabular-nums">
                        <Link href={`/goods-receipts/${r.receiptId}`}>
                          PN{String(r.receiptId).padStart(4, "0")}
                        </Link>
                      </td>
                      <td className="font-medium text-[#14171a]">
                        {r.supplierName}
                      </td>
                      <td className="font-mono text-[#25292e] tabular-nums">
                        {r.expectedBatchNumber} • HSD:{" "}
                        {formatDateVn(r.expectedExpiryDate)}
                      </td>
                      <td className="text-right font-semibold text-[#2f6314] tabular-nums">
                        +{r.quantity} {medicine.unit}
                      </td>
                      <td className="text-right tabular-nums text-[#14171a]">
                        {formatVnd(r.unitPrice)}
                      </td>
                      <td>
                        <span
                          className={`kv-badge ${
                            r.status === "HOAN_TAT"
                              ? "kv-badge-success"
                              : r.status === "NHAP"
                                ? "kv-badge-warning"
                                : "kv-badge-gray"
                          }`}
                        >
                          {r.status === "HOAN_TAT"
                            ? "Đã nhập kho"
                            : r.status === "NHAP"
                              ? "Lưu tạm"
                              : "Đã hủy"}
                        </span>
                      </td>
                      <td className="text-right text-[12px] text-[#677484] tabular-nums">
                        {formatDateTimeVn(r.completedAt ?? r.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "SALES" && (
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th>Mã hóa đơn</th>
                  <th>Khách hàng</th>
                  <th>Lô thuốc đã xuất</th>
                  <th className="text-right">Số lượng bán</th>
                  <th className="text-right">Đơn giá bán</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {data.saleHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#677484]">
                      Chưa có lịch sử xuất bán cho thuốc này.
                    </td>
                  </tr>
                ) : (
                  data.saleHistory.map((s, i) => (
                    <tr key={`${s.invoiceId}-${i}`} className="kv-data-row">
                      <td className="font-mono font-semibold text-[#086880] tabular-nums">
                        <Link href={`/invoices/${s.invoiceId}`}>
                          HD{String(s.invoiceId).padStart(4, "0")}
                        </Link>
                      </td>
                      <td className="font-medium text-[#14171a]">
                        {s.customerName}
                      </td>
                      <td className="text-[12px] text-[#25292e]">
                        {s.allocations.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {s.allocations.map((a, idx) => (
                              <span
                                key={idx}
                                className="kv-badge kv-badge-primary font-mono tabular-nums"
                              >
                                {a.batchNumber}: {a.quantity} {medicine.unit}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#677484]">
                            Chưa phân bổ lô (Nháp)
                          </span>
                        )}
                      </td>
                      <td className="text-right font-semibold text-[#dc2626] tabular-nums">
                        -{s.quantity} {medicine.unit}
                      </td>
                      <td className="text-right tabular-nums text-[#14171a]">
                        {formatVnd(s.unitPrice)}
                      </td>
                      <td>
                        <span
                          className={`kv-badge ${
                            s.status === "HOAN_TAT"
                              ? "kv-badge-success"
                              : s.status === "NHAP"
                                ? "kv-badge-warning"
                                : "kv-badge-gray"
                          }`}
                        >
                          {s.status === "HOAN_TAT"
                            ? "HOAN_TAT"
                            : s.status === "NHAP"
                              ? "NHAP"
                              : "DA_HUY"}
                        </span>
                      </td>
                      <td className="text-right text-[12px] text-[#677484] tabular-nums">
                        {formatDateTimeVn(s.completedAt ?? s.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "STOCKTAKES" && (
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th>Mã phiếu kiểm kê</th>
                  <th>Số lô</th>
                  <th className="text-right">Tồn hệ thống</th>
                  <th className="text-right">Đếm thực tế</th>
                  <th className="text-right">Chênh lệch</th>
                  <th>Lý do điều chỉnh</th>
                  <th className="text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {data.stocktakeHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#677484]">
                      Chưa có lịch sử kiểm kê cho thuốc này.
                    </td>
                  </tr>
                ) : (
                  data.stocktakeHistory.map((st, i) => (
                    <tr key={`${st.stocktakeId}-${i}`} className="kv-data-row">
                      <td className="font-mono font-semibold text-[#086880] tabular-nums">
                        <Link href={`/stocktakes/${st.stocktakeId}`}>
                          KK{String(st.stocktakeId).padStart(4, "0")}
                        </Link>
                      </td>
                      <td className="font-mono font-semibold text-[#14171a] tabular-nums">
                        {st.batchNumber}
                      </td>
                      <td className="text-right tabular-nums text-[#25292e]">
                        {st.systemQuantity} {medicine.unit}
                      </td>
                      <td className="text-right font-semibold text-[#14171a] tabular-nums">
                        {st.actualQuantity} {medicine.unit}
                      </td>
                      <td
                        className={`text-right font-bold tabular-nums ${
                          st.discrepancy === 0
                            ? "text-[#2f6314]"
                            : "text-[#dc2626]"
                        }`}
                      >
                        {st.discrepancy > 0
                          ? `+${st.discrepancy}`
                          : st.discrepancy}{" "}
                        {medicine.unit}
                      </td>
                      <td className="text-[#25292e]">
                        {st.reason || "Khớp số liệu thực tế"}
                      </td>
                      <td className="text-right">
                        <span
                          className={`kv-badge ${
                            st.status === "DA_DUYET"
                              ? "kv-badge-success"
                              : st.status === "CHO_DUYET"
                                ? "kv-badge-warning"
                                : st.status === "KIEM_TRA_LAI"
                                  ? "kv-badge-danger"
                                  : "kv-badge-gray"
                          }`}
                        >
                          {st.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
