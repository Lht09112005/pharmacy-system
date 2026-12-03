"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getPrescriptionByIdApi,
  updatePrescriptionApi,
  reviewPrescriptionApi,
  getMedicinesApi,
  getStoredAuthUser,
  type PrescriptionRecord,
  type MedicineRecord,
} from "@/lib/api-client";

interface EditableRxItem {
  medicineId: number | null;
  medicineNameOnRx: string;
  dosageOnRx: string;
  unitOnRx: string;
  prescribedQuantity: string;
  instruction: string;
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

export default function PrescriptionDetailPage() {
  const params = useParams<{ id: string }>();
  const rxId = Number(params?.id || 0);

  const [rx, setRx] = useState<PrescriptionRecord | null>(null);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [canManageRx, setCanManageRx] = useState(false);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [formDate, setFormDate] = useState("");
  const [formPrescriber, setFormPrescriber] = useState("");
  const [formPatient, setFormPatient] = useState("");
  const [formBuyer, setFormBuyer] = useState("");
  const [formImage, setFormImage] = useState("");
  const [formItems, setFormItems] = useState<EditableRxItem[]>([]);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3800);
  }, []);

  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!rxId) return;
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setError(null);
      try {
        const [rxRes, medRes] = await Promise.all([
          getPrescriptionByIdApi(rxId),
          getMedicinesApi(undefined, true),
        ]);
        const data = rxRes.data;
        setRx(data);
        setMedicines(medRes.data);
        if (!silent || !hasLoadedOnceRef.current) {
          setFormDate(data.prescriptionDate.slice(0, 10));
          setFormPrescriber(data.prescriberName);
          setFormPatient(data.patientName);
          setFormBuyer(data.buyerName ?? "");
          setFormImage(data.imageUrl ?? "");
          setFormItems(
            data.items.map((it) => ({
              medicineId: it.medicineId,
              medicineNameOnRx: it.medicineNameOnRx,
              dosageOnRx: it.dosageOnRx ?? "",
              unitOnRx: it.unitOnRx,
              prescribedQuantity: String(it.prescribedQuantity),
              instruction: it.instruction ?? "",
            }))
          );
        }
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải chi tiết đơn thuốc."
        );
      } finally {
        setLoading(false);
      }
    },
    [rxId]
  );

  useEffect(() => {
    const syncRole = () => {
      const u = getStoredAuthUser();
      setCanManageRx(u.roles.includes("BAN_THUOC"));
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

  async function handleReviewRx() {
    if (!rx) return;
    setSubmitting(true);
    try {
      const res = await reviewPrescriptionApi(rx.id);
      setRx(res.data);
      showToast(
        "success",
        "Đã xác nhận thẩm định chuyên môn đơn thuốc bác sĩ."
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error
          ? err.message
          : "Không thể thẩm định đơn thuốc."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!rx) return;
    setSubmitting(true);
    try {
      const res = await updatePrescriptionApi(rx.id, {
        prescriptionDate: formDate,
        prescriberName: formPrescriber,
        patientName: formPatient,
        buyerName: formBuyer || null,
        imageUrl: formImage || null,
        items: formItems.map((it) => ({
          medicineId: it.medicineId,
          medicineNameOnRx: it.medicineNameOnRx,
          dosageOnRx: it.dosageOnRx || null,
          unitOnRx: it.unitOnRx,
          prescribedQuantity: Math.max(1, Number(it.prescribedQuantity) || 1),
          instruction: it.instruction || null,
        })),
      });
      setRx(res.data);
      setEditing(false);
      showToast(
        "success",
        res.data.reviewedByStaff
          ? "Đã cập nhật thông tin hành chính đơn thuốc."
          : "Đã cập nhật nội dung thuốc — vui lòng bấm Thẩm định lại chuyên môn trước khi xuất bán!"
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể cập nhật đơn thuốc."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const mappedCount = useMemo(
    () => (rx ? rx.items.filter((i) => i.medicineId !== null).length : 0),
    [rx]
  );

  if (loading) {
    return (
      <div className="kv-page">
        <div className="kv-card p-12 text-center text-[#677484]">
          Đang tải chi tiết đơn thuốc...
        </div>
      </div>
    );
  }

  if (error || !rx) {
    return (
      <div className="kv-page">
        <div className="kv-card p-8 flex flex-col items-start gap-4">
          <div className="text-[14px] text-[#dc2626] font-semibold">
            {error ?? "Không tìm thấy đơn thuốc."}
          </div>
          <Link href="/prescriptions" className="kv-btn kv-btn-outline">
            ← Quay lại danh sách đơn thuốc
          </Link>
        </div>
      </div>
    );
  }

  const isLockedByCompletedInvoice = rx.activeInvoiceStatus === "HOAN_TAT";

  return (
    <div className="kv-page">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-md shadow-lg border flex items-center gap-2 text-[13px] font-medium ${
            toast.type === "success"
              ? "bg-[#5ea632] text-white border-[#00a438]"
              : "bg-[#dc2626] text-white border-[#c81414]"
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            {toast.type === "success" ? "check_circle" : "error"}
          </span>
          <span>{toast.text}</span>
        </div>
      )}

      {/* Breadcrumb & Header Action Bar */}
      <div className="kv-header-actions">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/prescriptions" className="kv-btn kv-btn-outline">
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            <span>Đơn thuốc</span>
          </Link>
          <h1 className="kv-heading-page tabular-nums">
            ĐT-{String(rx.id).padStart(4, "0")} — {rx.patientName}
          </h1>
          {rx.activeInvoiceId ? (
            <span className="kv-badge kv-badge-success">
              Đã gắn HĐ-{String(rx.activeInvoiceId).padStart(4, "0")}
            </span>
          ) : (
            <span className="kv-badge kv-badge-primary">Chưa xuất bán</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageRx && !isLockedByCompletedInvoice && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="kv-btn kv-btn-outline"
            >
              <span className="material-symbols-outlined text-[16px]">
                edit
              </span>
              <span>{editing ? "Đóng chỉnh sửa" : "Chỉnh sửa đơn"}</span>
            </button>
          )}

          {canManageRx && !rx.activeInvoiceId && rx.reviewedByStaff && (
            <Link
              href={`/sales?rxId=${rx.id}`}
              className="kv-btn kv-btn-primary"
            >
              <span className="material-symbols-outlined text-[16px]">
                point_of_sale
              </span>
              <span>Bán thuốc theo đơn</span>
            </Link>
          )}
        </div>
      </div>

      {/* KiotViet 2-Pane Split Workspace (kv2Left + kv2Right) */}
      <div className="kv-split-workspace">
        {/* LEFT PANE (kv2Left): Danh sách thuốc kê đơn & Form chỉnh sửa */}
        <section className="kv2Left overflow-hidden">
          <div className="px-4 py-3 bg-[#f8fafd] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#086880]">
                medication
              </span>
              <h2 className="text-[13.5px] font-bold text-[#14171a]">
                {editing
                  ? "Chỉnh sửa danh sách thuốc kê trên đơn"
                  : `Danh sách thuốc kê trên đơn (${rx.items.length} thuốc)`}
              </h2>
            </div>

            {editing && canManageRx && (
              <button
                type="button"
                onClick={() =>
                  setFormItems((prev) => [
                    ...prev,
                    {
                      medicineId: medicines[0]?.id ?? null,
                      medicineNameOnRx: "",
                      dosageOnRx: "",
                      unitOnRx: "Viên",
                      prescribedQuantity: "10",
                      instruction: "Ngày uống 2 lần, mỗi lần 1 viên sau ăn",
                    },
                  ])
                }
                className="kv-btn kv-btn-outline-primary !h-8 !px-3 !text-[12px]"
              >
                + Thêm thuốc kê
              </button>
            )}
          </div>

          {editing && canManageRx ? (
            <form
              onSubmit={handleSaveUpdate}
              className="p-4 flex flex-col gap-4 flex-1 justify-between"
            >
              <div className="flex flex-col gap-4">

                {/* Metadata Edit Fields */}
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3 p-3.5 rounded-md bg-[#f8fafd] border border-[#e2e8f0]">
                  <label className="flex flex-col gap-1">
                    <span className="text-[12px] font-semibold text-[#25292e]">
                      Ngày kê đơn *
                    </span>
                    <input
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="input-standard tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1 md:col-span-2">
                    <span className="text-[12px] font-semibold text-[#25292e]">
                      Bác sĩ / Cơ sở khám bệnh *
                    </span>
                    <input
                      type="text"
                      required
                      value={formPrescriber}
                      onChange={(e) => setFormPrescriber(e.target.value)}
                      className="input-standard"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[12px] font-semibold text-[#25292e]">
                      Người bệnh *
                    </span>
                    <input
                      type="text"
                      required
                      value={formPatient}
                      onChange={(e) => setFormPatient(e.target.value)}
                      className="input-standard"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[12px] font-semibold text-[#25292e]">
                      Người mua hộ
                    </span>
                    <input
                      type="text"
                      value={formBuyer}
                      onChange={(e) => setFormBuyer(e.target.value)}
                      placeholder="Người đại diện mua"
                      className="input-standard"
                    />
                  </label>
                  <label className="flex flex-col gap-1 md:col-span-5">
                    <span className="text-[12px] font-semibold text-[#25292e]">
                      Tệp ảnh đơn thuốc đính kèm
                    </span>
                    <input
                      type="text"
                      value={formImage}
                      onChange={(e) => setFormImage(e.target.value)}
                      placeholder="Ví dụ: don-thuoc-ngoai-tru.jpg"
                      className="input-standard"
                    />
                  </label>
                </div>

                {/* Editable Table */}
                <div className="overflow-x-auto border border-[#e2e8f0] rounded-md">
                  <table className="kv-table">
                    <thead>
                      <tr className="kv-thead-Row">
                        <th>Tên thuốc trên đơn *</th>
                        <th>Hàm lượng</th>
                        <th>ĐVT *</th>
                        <th className="text-right">Số lượng *</th>
                        <th>Cách dùng / Liều uống</th>
                        <th>Thuốc trong kho</th>
                        <th className="text-right">Xóa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {formItems.map((it, idx) => (
                        <tr
                          key={idx}
                          className="border-b border-[#e2e8f0] last:border-b-0"
                        >
                          <td>
                            <input
                              type="text"
                              required
                              value={it.medicineNameOnRx}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, medicineNameOnRx: val }
                                      : r
                                  )
                                );
                              }}
                              className="input-standard !h-8 !px-2 text-[12.5px] w-full min-w-[150px]"
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={it.dosageOnRx}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, dosageOnRx: val } : r
                                  )
                                );
                              }}
                              className="input-standard !h-8 !px-2 text-[12.5px] w-24"
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              required
                              value={it.unitOnRx}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, unitOnRx: val } : r
                                  )
                                );
                              }}
                              className="input-standard !h-8 !px-2 text-[12.5px] w-20"
                            />
                          </td>
                          <td className="text-right">
                            <input
                              type="number"
                              min={1}
                              required
                              value={it.prescribedQuantity}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, prescribedQuantity: val }
                                      : r
                                  )
                                );
                              }}
                              className="input-standard !h-8 !px-2 text-[12.5px] w-20 text-right tabular-nums"
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={it.instruction}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, instruction: val } : r
                                  )
                                );
                              }}
                              className="input-standard !h-8 !px-2 text-[12.5px] w-full min-w-[170px]"
                            />
                          </td>
                          <td>
                            <select
                              value={it.medicineId ?? ""}
                              onChange={(e) => {
                                const val = e.target.value
                                  ? Number(e.target.value)
                                  : null;
                                setFormItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, medicineId: val } : r
                                  )
                                );
                              }}
                              aria-label="Thuốc trong kho"
                              className="input-standard !h-8 !px-2 text-[12.5px] w-48"
                            >
                              <option value="">-- Chưa chọn thuốc kho --</option>
                              {medicines.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name} (Tồn: {m.sellableStock} {m.unit})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              disabled={formItems.length <= 1}
                              onClick={() =>
                                setFormItems((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="kv-btn kv-btn-outline !h-7 !px-2 !text-[11.5px] !text-[#dc2626] disabled:opacity-40"
                            >
                              Xóa
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#e2e8f0]">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="kv-btn kv-btn-outline"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="kv-btn kv-btn-primary"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    save
                  </span>
                  <span>Lưu cập nhật</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="kv-table">
                <thead>
                  <tr className="kv-thead-Row">
                    <th className="w-12">STT</th>
                    <th>Tên thuốc kê đơn</th>
                    <th>Hàm lượng</th>
                    <th className="text-right">Số lượng kê</th>
                    <th>Cách dùng / Liều uống</th>
                    <th>Thuốc trong kho</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="kv-summary-row text-[12.5px]">
                    <td colSpan={3} className="text-[#3c444d]">
                      Tổng số dòng thuốc:{" "}
                      <strong className="text-[#086880] tabular-nums">
                        {rx.items.length}
                      </strong>
                    </td>
                    <td className="text-right text-[#086880] font-bold tabular-nums">
                      {rx.items.reduce((s, i) => s + i.prescribedQuantity, 0)}{" "}
                      đv
                    </td>
                    <td colSpan={2} className="text-[#3c444d]">
                      Đã khớp kho:{" "}
                      <strong className="text-[#2f6314] tabular-nums">
                        {mappedCount}/{rx.items.length}
                      </strong>
                    </td>
                  </tr>

                  {rx.items.map((item, idx) => {
                    const catalogMed = item.medicineId
                      ? medicines.find((m) => m.id === item.medicineId)
                      : null;
                    return (
                      <tr key={item.id} className="kv-data-row">
                        <td className="text-[#677484] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="font-semibold text-[#14171a]">
                          {item.medicineNameOnRx}
                        </td>
                        <td className="text-[#25292e]">
                          {item.dosageOnRx || "—"}
                        </td>
                        <td className="text-right font-semibold text-[#14171a] tabular-nums">
                          {item.prescribedQuantity} {item.unitOnRx}
                        </td>
                        <td className="text-[#25292e]">
                          {item.instruction || "Theo hướng dẫn bác sĩ"}
                        </td>
                        <td>
                          {item.medicine ? (
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link
                                href={`/medicines/${item.medicine.id}`}
                                className="font-semibold text-[#086880] hover:underline"
                              >
                                TH{String(item.medicine.id).padStart(4, "0")} •{" "}
                                {item.medicine.name}
                              </Link>
                              {catalogMed && (
                                <span
                                  className={`kv-badge tabular-nums ${
                                    catalogMed.sellableStock > 0
                                      ? "kv-badge-success"
                                      : "kv-badge-danger"
                                  }`}
                                >
                                  Tồn: {catalogMed.sellableStock}{" "}
                                  {catalogMed.unit}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="kv-badge kv-badge-warning">
                              Chưa gắn thuốc kho
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* RIGHT PANE (kv2Right): Minimalist Prescription Metadata & Action Footer */}
        <aside className="kv2Right gap-4">
          <div className="flex flex-col gap-3.5">
            {/* Metadata Block */}
            <div className="flex flex-col gap-2.5 border-b border-[#e2e8f0] pb-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[13.5px] font-bold text-[#14171a]">
                  Thông tin đơn thuốc
                </h3>
                <span className="font-bold text-[12.5px] text-[#086880] tabular-nums">
                  ĐT-{String(rx.id).padStart(4, "0")}
                </span>
              </div>

              <div className="flex flex-col gap-2 text-[12.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#677484]">Ngày kê đơn:</span>
                  <span className="font-semibold text-[#14171a] tabular-nums">
                    {formatDateVn(rx.prescriptionDate)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#677484]">Bác sĩ kê:</span>
                  <span className="font-semibold text-[#14171a] text-right">
                    {rx.prescriberName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#677484]">Người bệnh:</span>
                  <span className="font-semibold text-[#14171a] text-right">
                    {rx.patientName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#677484]">Người mua:</span>
                  <span className="font-semibold text-[#14171a] text-right">
                    {rx.buyerName ?? rx.patientName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#677484]">Ảnh đơn thuốc:</span>
                  <span className="text-[12px] text-[#086880] truncate max-w-[180px]">
                    {rx.imageUrl ?? "Chưa đính kèm"}
                  </span>
                </div>
              </div>
            </div>

            {/* Pharmacist Block */}
            <div className="flex flex-col gap-2 border-b border-[#e2e8f0] pb-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-bold text-[#14171a]">
                  Thẩm định chuyên môn (GPP)
                </h3>
                {rx.reviewedByStaff ? (
                  <span className="kv-badge kv-badge-success">
                    Đã thẩm định
                  </span>
                ) : (
                  <span className="kv-badge kv-badge-warning">
                    Chờ thẩm định lại
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1.5 text-[12.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#677484]">Dược sĩ thẩm định:</span>
                  <span className="font-semibold text-[#14171a] text-right">
                    {rx.reviewedByStaff
                      ? rx.reviewedByStaff.fullName
                      : "Chưa thẩm định"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#677484]">Thời gian duyệt:</span>
                  <span className="font-semibold text-[#14171a] tabular-nums">
                    {formatDateTimeVn(rx.reviewedAt)}
                  </span>
                </div>
              </div>

              {canManageRx && !rx.reviewedByStaff && !isLockedByCompletedInvoice && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleReviewRx}
                  className="kv-btn kv-btn-success w-full h-9 text-[12.5px] font-semibold mt-1"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    verified
                  </span>
                  <span>Xác nhận thẩm định chuyên môn</span>
                </button>
              )}
            </div>

            {/* Invoice Link Block */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-bold text-[#14171a]">
                  Hóa đơn bán thuốc
                </h3>
                {rx.activeInvoiceId ? (
                  <span className="kv-badge kv-badge-success">Đã gắn hóa đơn</span>
                ) : (
                  <span className="kv-badge kv-badge-primary">Chưa xuất bán</span>
                )}
              </div>

              {rx.activeInvoiceId ? (
                <div className="p-3 rounded-md bg-[#f8fafd] border border-[#e2e8f0] flex flex-col gap-1.5 text-[12.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#677484]">Mã hóa đơn:</span>
                    <Link
                      href={`/invoices/${rx.activeInvoiceId}`}
                      className="font-bold text-[#086880] hover:underline tabular-nums"
                    >
                      HĐ-{String(rx.activeInvoiceId).padStart(4, "0")} →
                    </Link>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#677484]">Trạng thái:</span>
                    <span
                      className={`kv-badge ${
                        rx.activeInvoiceStatus === "HOAN_TAT"
                          ? "kv-badge-success"
                          : "kv-badge-warning"
                      }`}
                    >
                      {rx.activeInvoiceStatus === "HOAN_TAT"
                        ? "Hoàn thành"
                        : "Phiếu tạm"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-[12px] text-[#677484]">
                  Chưa gắn với hóa đơn bán lẻ nào.
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Buttons */}
          {canManageRx && !rx.activeInvoiceId && (
            <div className="flex flex-col gap-2 pt-3 border-t border-[#e2e8f0]">
              {rx.reviewedByStaff ? (
                <Link
                  href={`/sales?rxId=${rx.id}`}
                  className="kv-btn kv-btn-primary w-full h-10 font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    point_of_sale
                  </span>
                  <span>Bán thuốc theo đơn</span>
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleReviewRx}
                  className="kv-btn kv-btn-warning w-full h-10 font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    verified
                  </span>
                  <span>Thẩm định đơn trước khi bán</span>
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
