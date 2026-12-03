"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getPrescriptionsApi,
  createPrescriptionApi,
  reviewPrescriptionApi,
  getMedicinesApi,
  getCustomersApi,
  getStoredAuthUser,
  type PrescriptionRecord,
  type MedicineRecord,
  type CustomerRecord,
} from "@/lib/api-client";

type UsageFilter = "ALL" | "AVAILABLE" | "USED";
type DetailTab = "ITEMS" | "REVIEW_INVOICE";

interface RxDraftItem {
  medicineId: number | null;
  medicineNameOnRx: string;
  dosageOnRx: string;
  unitOnRx: string;
  prescribedQuantity: number;
  instruction: string;
  days: number;
  timesPerDay: number;
  dosePerTime: number;
  timing: string;
}

const TIMING_CHIPS = [
  "Sau ăn",
  "Trước ăn 30 phút",
  "Sau ăn / Khi sốt",
  "Sáng - Tối sau ăn",
  "Pha 200ml nước ấm",
];

const DAY_CHIPS = [3, 5, 7, 10, 14];

const DOSE_PRESETS = [
  { label: "Sáng 1 - Tối 1", timesPerDay: 2, dosePerTime: 1 },
  { label: "Sáng 1 - Trưa 1 - Tối 1", timesPerDay: 3, dosePerTime: 1 },
  { label: "Ngày 1 lần × 1", timesPerDay: 1, dosePerTime: 1 },
  { label: "Ngày 2 lần × 2", timesPerDay: 2, dosePerTime: 2 },
];

function buildInstructionText(
  timesPerDay: number,
  dosePerTime: number,
  unit: string,
  timing: string,
  days: number
): string {
  return `Ngày uống ${timesPerDay} lần, mỗi lần ${dosePerTime} ${unit} (${timing}) — Uống trong ${days} ngày`;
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

export default function PrescriptionsPage() {
  const router = useRouter();
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [search, setSearch] = useState("");
  const [usageFilter, setUsageFilter] = useState<UsageFilter>("ALL");

  const [expandedRxId, setExpandedRxId] = useState<number | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTab>("ITEMS");

  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogFilter, setCatalogFilter] = useState<"ALL" | "RX" | "OTC">(
    "ALL"
  );

  const [canManageRx, setCanManageRx] = useState(false);
  const [prescriptionDate, setPrescriptionDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [prescriberName, setPrescriberName] = useState(
    "BS.CKI Nguyễn Hữu Phước - BV Nhân dân Gia Định"
  );
  const [patientName, setPatientName] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [items, setItems] = useState<RxDraftItem[]>([
    {
      medicineId: 2,
      medicineNameOnRx: "Augmentin 1g GSK",
      dosageOnRx: "875mg/125mg",
      unitOnRx: "Viên",
      prescribedQuantity: 14,
      days: 7,
      timesPerDay: 2,
      dosePerTime: 1,
      timing: "Sau ăn",
      instruction: buildInstructionText(2, 1, "Viên", "Sau ăn", 7),
    },
  ]);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      try {
        const [rxRes, medRes, custRes] = await Promise.all([
          getPrescriptionsApi(search),
          getMedicinesApi(undefined, true),
          getCustomersApi().catch(() => ({ data: [] as CustomerRecord[] })),
        ]);
        setPrescriptions(rxRes.data);
        setMedicines(medRes.data);
        setCustomers(custRes.data);
        hasLoadedOnceRef.current = true;
      } finally {
        setLoading(false);
      }
    },
    [search]
  );

  useEffect(() => {
    const syncRole = () => {
      const user = getStoredAuthUser();
      setCanManageRx(user.roles.includes("BAN_THUOC"));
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

  const filteredPrescriptions = useMemo(() => {
    return prescriptions.filter((rx) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const code = `#đt-${String(rx.id).padStart(4, "0")}`;
        const matchesSearch =
          code.includes(q) ||
          String(rx.id).includes(q) ||
          rx.patientName.toLowerCase().includes(q) ||
          rx.prescriberName.toLowerCase().includes(q) ||
          (rx.buyerName ?? "").toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      if (usageFilter === "AVAILABLE" && rx.activeInvoiceId !== null)
        return false;
      if (usageFilter === "USED" && rx.activeInvoiceId === null) return false;

      return true;
    });
  }, [prescriptions, search, usageFilter]);

  const usableCount = useMemo(
    () => filteredPrescriptions.filter((r) => !r.activeInvoiceId).length,
    [filteredPrescriptions]
  );

  const draftTotalQty = useMemo(
    () =>
      items.reduce((sum, it) => sum + Number(it.prescribedQuantity || 0), 0),
    [items]
  );

  const filteredCatalogForPicker = useMemo(() => {
    return medicines.filter((m) => {
      if (catalogFilter === "RX" && !m.requiresPrescription) return false;
      if (catalogFilter === "OTC" && m.requiresPrescription) return false;
      const q = catalogSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.activeIngredient ?? "").toLowerCase().includes(q) ||
        (m.dosage ?? "").toLowerCase().includes(q)
      );
    });
  }, [medicines, catalogSearch, catalogFilter]);

  function handleQuickPickMedicine(med: MedicineRecord) {
    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.medicineId === med.id);
      if (existingIdx >= 0) {
        return prev.map((row, idx) => {
          if (idx !== existingIdx) return row;
          const nextDays = row.days + 2;
          const nextQty = nextDays * row.timesPerDay * row.dosePerTime;
          return {
            ...row,
            days: nextDays,
            prescribedQuantity: nextQty,
            instruction: buildInstructionText(
              row.timesPerDay,
              row.dosePerTime,
              row.unitOnRx,
              row.timing,
              nextDays
            ),
          };
        });
      }

      const defaultDays = 5;
      const defaultTimes = med.id === 4 ? 1 : 2;
      const defaultDose = 1;
      const defaultTiming =
        med.id === 4
          ? "Trước ăn 30 phút"
          : med.id === 1 || med.id === 3
          ? "Sau ăn / Khi sốt"
          : "Sau ăn";
      const defaultQty = defaultDays * defaultTimes * defaultDose;

      return [
        ...prev,
        {
          medicineId: med.id,
          medicineNameOnRx: med.name,
          dosageOnRx: med.dosage ?? "",
          unitOnRx: med.unit,
          prescribedQuantity: defaultQty,
          days: defaultDays,
          timesPerDay: defaultTimes,
          dosePerTime: defaultDose,
          timing: defaultTiming,
          instruction: buildInstructionText(
            defaultTimes,
            defaultDose,
            med.unit,
            defaultTiming,
            defaultDays
          ),
        },
      ];
    });
  }

  function updateItemSchedule(
    idx: number,
    patch: Partial<{
      days: number;
      timesPerDay: number;
      dosePerTime: number;
      timing: string;
      prescribedQuantity: number;
    }>
  ) {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const nextDays = Math.max(1, patch.days ?? row.days);
        const nextTimes = Math.max(1, patch.timesPerDay ?? row.timesPerDay);
        const nextDose = Math.max(1, patch.dosePerTime ?? row.dosePerTime);
        const nextTiming = patch.timing ?? row.timing;
        const nextQty =
          patch.prescribedQuantity !== undefined
            ? Math.max(1, patch.prescribedQuantity)
            : nextDays * nextTimes * nextDose;

        return {
          ...row,
          days: nextDays,
          timesPerDay: nextTimes,
          dosePerTime: nextDose,
          timing: nextTiming,
          prescribedQuantity: nextQty,
          instruction: buildInstructionText(
            nextTimes,
            nextDose,
            row.unitOnRx || "Viên",
            nextTiming,
            nextDays
          ),
        };
      })
    );
  }

  async function handleQuickReview(id: number) {
    try {
      const res = await reviewPrescriptionApi(id);
      await loadData();
      setFeedback({
        type: "success",
        text: `Đã thẩm định chuyên môn đơn thuốc ĐT-${String(res.data.id).padStart(4, "0")}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Không thể thẩm định đơn thuốc.",
      });
    }
  }

  async function handleCreate(redirectToPos: boolean) {
    if (!patientName.trim()) {
      setFeedback({
        type: "error",
        text: "Vui lòng nhập họ tên người bệnh trên đơn bác sĩ.",
      });
      return;
    }
    if (!prescriberName.trim()) {
      setFeedback({
        type: "error",
        text: "Vui lòng nhập tên Bác sĩ kê đơn và Cơ sở khám chữa bệnh.",
      });
      return;
    }
    if (items.length === 0) {
      setFeedback({
        type: "error",
        text: "Vui lòng chọn ít nhất 1 thuốc kê trên đơn.",
      });
      return;
    }
    try {
      const res = await createPrescriptionApi({
        prescriptionDate,
        prescriberName: prescriberName.trim(),
        patientName: patientName.trim(),
        buyerName: buyerName.trim() || patientName.trim(),
        imageUrl: imageUrl.trim() || null,
        autoReview: true,
        items: items.map((it) => ({
          medicineId: it.medicineId,
          medicineNameOnRx: it.medicineNameOnRx,
          dosageOnRx: it.dosageOnRx,
          unitOnRx: it.unitOnRx,
          prescribedQuantity: it.prescribedQuantity,
          instruction: it.instruction,
        })),
      });

      if (redirectToPos) {
        router.push(`/sales?rxId=${res.data.id}`);
        return;
      }

      setShowCreate(false);
      setPatientName("");
      setBuyerName("");
      setImageUrl("");
      await loadData();
      setExpandedRxId(res.data.id);
      setFeedback({
        type: "success",
        text: `Đã tiếp nhận & thẩm định đơn thuốc bác sĩ ĐT-${String(res.data.id).padStart(4, "0")} cho bệnh nhân ${res.data.patientName}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể lưu đơn thuốc.",
      });
    }
  }

  // ==========================================================================
  // CREATE PRESCRIPTION MODE: INTUITIVE 1-CLICK CLINICAL PRESCRIPTION BUILDER
  // ==========================================================================
  if (showCreate) {
    return (
      <div className="kv-page">
        {feedback && (
          <div
            className={`mb-3 px-4 py-2.5 rounded-lg border flex items-center justify-between text-[13px] font-medium ${
              feedback.type === "success"
                ? "bg-[#f2f9ec] border-[#5ea632]/30 text-[#5ea632]"
                : "bg-[#fef2f2] border-[#fecaca] text-[#dc2626]"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="font-bold px-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="kv-header-actions">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="kv-btn kv-btn-outline"
            >
              <span className="material-symbols-outlined text-[16px]">
                arrow_back
              </span>
              <span>Danh sách đơn thuốc</span>
            </button>
            <h1 className="kv-heading-page">
              Tiếp nhận &amp; Thẩm định Đơn thuốc Bác sĩ
            </h1>
          </div>
        </div>

        <div className="kv-split-workspace">
          {/* LEFT PANE: 1-Click Catalog Picker + Interactive Prescribed Medicine Cards */}
          <div className="kv2Left flex flex-col">
            {/* Step 1: Quick Medicine Search & 1-Click Picker */}
            <div className="p-4 border-b border-[#e2e8f0] bg-[#f8fafc] flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold text-[#0f172a]">
                    1. Chạm để chọn thuốc vào đơn
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-[#f1f5f9] border border-[#e2e8f0]">
                    {[
                      { id: "ALL" as const, label: "Tất cả" },
                      { id: "RX" as const, label: "Thuốc kê đơn" },
                      { id: "OTC" as const, label: "Bán lẻ" },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setCatalogFilter(t.id)}
                        className={`px-2.5 py-0.5 rounded-md text-[11.5px] transition-all cursor-pointer ${
                          catalogFilter === t.id
                            ? "bg-white text-[#0f172a] font-semibold shadow-whisper"
                            : "text-[#64748b] font-medium hover:text-[#0f172a]"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative w-full sm:w-64">
                  <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[#64748b] text-[16px]">
                    search
                  </span>
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Tìm tên thuốc, hoạt chất..."
                    className="input-standard w-full pl-8 !h-[30px] text-[12px]"
                  />
                </div>
              </div>

              {/* 1-Click Medicine Chips Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[156px] overflow-y-auto pr-1">
                {filteredCatalogForPicker.map((med) => {
                  const selectedRow = items.find(
                    (it) => it.medicineId === med.id
                  );
                  return (
                    <button
                      key={med.id}
                      type="button"
                      onClick={() => handleQuickPickMedicine(med)}
                      className={`p-2.5 rounded-lg border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        selectedRow
                          ? "bg-[#e8f6f8] border-[#086880]"
                          : "bg-white border-[#e2e8f0] hover:border-[#cbd5e1]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12.5px] font-semibold text-[#0f172a] truncate">
                            {med.name}
                          </span>
                          {med.requiresPrescription && (
                            <span className="kv-badge kv-badge-warning !text-[10px] !px-1 !py-0">
                              Kê đơn
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#64748b] truncate mt-0.5">
                          {med.dosage ?? med.activeIngredient} · Tồn:{" "}
                          <strong className="text-[#334155] tabular-nums">
                            {med.sellableStock} {med.unit}
                          </strong>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums ${
                          selectedRow
                            ? "bg-[#086880] text-white"
                            : "bg-[#f1f5f9] text-[#086880]"
                        }`}
                      >
                        {selectedRow
                          ? `Đã kê: ${selectedRow.prescribedQuantity}`
                          : "+ Chọn"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Interactive Prescribed Items & Smart Dosage Builder */}
            <div className="p-4 flex flex-col gap-3 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#0f172a]">
                  2. Chỉnh liều dùng &amp; số ngày uống ({items.length} thuốc)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      {
                        medicineId: null,
                        medicineNameOnRx: "",
                        dosageOnRx: "",
                        unitOnRx: "Viên",
                        prescribedQuantity: 10,
                        days: 5,
                        timesPerDay: 2,
                        dosePerTime: 1,
                        timing: "Sau ăn",
                        instruction: buildInstructionText(
                          2,
                          1,
                          "Viên",
                          "Sau ăn",
                          5
                        ),
                      },
                    ])
                  }
                  className="text-[12px] font-medium text-[#086880] hover:underline cursor-pointer"
                >
                  + Thêm dòng thuốc tự nhập
                </button>
              </div>

              {items.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#64748b] border border-dashed border-[#e2e8f0] rounded-lg">
                  Chưa có thuốc trong đơn. Hãy bấm chọn thuốc ở danh sách phía
                  trên.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-lg border border-[#e2e8f0] bg-white flex flex-col gap-2.5"
                    >
                      {/* Top Row: Medicine Name, Dosage, Unit, Total Qty Stepper, Delete */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                          <span className="w-6 h-6 rounded-md bg-[#f1f5f9] text-[#0f172a] text-[12px] font-semibold flex items-center justify-center tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            required
                            placeholder="Tên thuốc kê đơn *"
                            value={it.medicineNameOnRx}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, medicineNameOnRx: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="input-standard flex-1 font-semibold text-[#0f172a] !h-8"
                          />
                          <input
                            type="text"
                            placeholder="Hàm lượng"
                            value={it.dosageOnRx}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, dosageOnRx: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="input-standard w-28 !h-8 text-[12px]"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[12px] text-[#64748b]">
                            Tổng SL:
                          </span>
                          <div className="inline-flex items-center rounded-md border border-[#e2e8f0] bg-white overflow-hidden h-8">
                            <button
                              type="button"
                              onClick={() =>
                                updateItemSchedule(idx, {
                                  prescribedQuantity: Math.max(
                                    1,
                                    it.prescribedQuantity - 1
                                  ),
                                })
                              }
                              className="w-7 h-full hover:bg-[#f8fafc] text-[#475569] font-medium cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={it.prescribedQuantity}
                              onChange={(e) =>
                                updateItemSchedule(idx, {
                                  prescribedQuantity: Math.max(
                                    1,
                                    Number(e.target.value || 1)
                                  ),
                                })
                              }
                              className="w-12 h-full text-center font-semibold text-[#086880] tabular-nums border-x border-[#e2e8f0] outline-none text-[13px]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateItemSchedule(idx, {
                                  prescribedQuantity: it.prescribedQuantity + 1,
                                })
                              }
                              className="w-7 h-full hover:bg-[#f8fafc] text-[#475569] font-medium cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                          <input
                            type="text"
                            value={it.unitOnRx}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, unitOnRx: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="input-standard w-16 !h-8 text-center text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            title="Bỏ thuốc này"
                            className="w-8 h-8 rounded-md text-[#94a3b8] hover:text-[#dc2626] hover:bg-[#fef2f2] flex items-center justify-center cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[17px]">
                              close
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Middle Row: 1-Click Quick Dosage Presets & Day Chips */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-[#f1f5f9] text-[12px]">
                        {/* Cữ uống nhanh */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[#64748b] font-medium">
                            Liều uống:
                          </span>
                          {DOSE_PRESETS.map((preset) => {
                            const active =
                              it.timesPerDay === preset.timesPerDay &&
                              it.dosePerTime === preset.dosePerTime;
                            return (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() =>
                                  updateItemSchedule(idx, {
                                    timesPerDay: preset.timesPerDay,
                                    dosePerTime: preset.dosePerTime,
                                  })
                                }
                                className={`px-2 py-0.5 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[#086880] text-white"
                                    : "bg-[#f1f5f9] text-[#475569] hover:text-[#0f172a]"
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Số ngày uống */}
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[#64748b] font-medium">
                            Số ngày:
                          </span>
                          {DAY_CHIPS.map((d) => {
                            const active = it.days === d;
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() =>
                                  updateItemSchedule(idx, { days: d })
                                }
                                className={`px-2 py-0.5 rounded-md text-[11.5px] font-medium tabular-nums transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[#0f172a] text-white"
                                    : "bg-[#f1f5f9] text-[#475569] hover:text-[#0f172a]"
                                }`}
                              >
                                {d} ngày
                              </button>
                            );
                          })}
                        </div>

                        {/* Thời điểm */}
                        <div className="flex items-center gap-1 flex-wrap">
                          {TIMING_CHIPS.slice(0, 3).map((tm) => {
                            const active = it.timing === tm;
                            return (
                              <button
                                key={tm}
                                type="button"
                                onClick={() =>
                                  updateItemSchedule(idx, { timing: tm })
                                }
                                className={`px-2 py-0.5 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[#e8f6f8] text-[#086880] border border-[#086880]/30"
                                    : "bg-[#f8fafc] text-[#64748b] hover:text-[#0f172a]"
                                }`}
                              >
                                {tm}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bottom Row: Auto-generated Instruction (Editable) */}
                      <div className="flex items-center gap-2">
                        <span className="text-[11.5px] text-[#64748b] shrink-0">
                          Hướng dẫn:
                        </span>
                        <input
                          type="text"
                          value={it.instruction}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, instruction: e.target.value }
                                  : r
                              )
                            )
                          }
                          placeholder="Hướng dẫn liều dùng in trên đơn..."
                          className="input-standard w-full !h-7 text-[12px] text-[#334155] bg-[#f8fafc]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANE: Patient Info & 1-Click Save / Dispense */}
          <aside className="kv2Right">
            <div className="flex flex-col gap-3.5">
              <div className="pb-2.5 border-b border-[#f1f5f9] flex items-center justify-between">
                <span className="text-[14px] font-semibold text-[#0f172a]">
                  Thông tin đơn bác sĩ
                </span>
                <span className="kv-badge kv-badge-primary">Chuẩn GPP</span>
              </div>

              {/* Quick Customer Picker */}
              <div>
                <label className="text-[12px] font-medium text-[#475569] block mb-1">
                  Chọn nhanh khách quen (nếu có)
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    const cust = customers.find(
                      (c) => c.id === Number(e.target.value)
                    );
                    if (cust) {
                      setPatientName(cust.fullName);
                      setBuyerName(cust.fullName);
                    }
                  }}
                  className="input-standard w-full text-[12.5px]"
                >
                  <option value="">-- Chọn từ danh bạ khách hàng --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} {c.phone ? `· ${c.phone}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[12px] font-medium text-[#0f172a] block mb-1">
                  Họ và tên người bệnh *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Nhập họ tên người bệnh..."
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="input-standard w-full font-medium"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[12px] font-medium text-[#0f172a]">
                    Bác sĩ kê đơn &amp; Cơ sở khám bệnh *
                  </label>
                </div>
                <input
                  type="text"
                  required
                  placeholder="VD: BS. Nguyễn Văn A — BV Đại học Y Dược..."
                  value={prescriberName}
                  onChange={(e) => setPrescriberName(e.target.value)}
                  className="input-standard w-full"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {[
                    "BS.CKI Nguyễn Hữu Phước - BV Nhân dân Gia Định",
                    "BV Đại học Y Dược TP.HCM",
                    "BV Chợ Rẫy",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPrescriberName(preset)}
                      className="px-2 py-0.5 rounded bg-[#f1f5f9] text-[#475569] hover:text-[#0f172a] text-[11px] font-medium cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[12px] font-medium text-[#475569] block mb-1">
                    Ngày kê đơn
                  </label>
                  <input
                    type="date"
                    required
                    value={prescriptionDate}
                    onChange={(e) => setPrescriptionDate(e.target.value)}
                    className="input-standard w-full tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[12px] font-medium text-[#475569] block mb-1">
                    Người nhận thuốc
                  </label>
                  <input
                    type="text"
                    placeholder="Cùng người bệnh..."
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="input-standard w-full"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#f1f5f9] flex flex-col gap-1.5 text-[12.5px]">
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Số mặt hàng kê:</span>
                  <strong className="text-[#0f172a] tabular-nums">
                    {items.length} thuốc
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Tổng số lượng đơn vị:</span>
                  <strong className="text-[#086880] tabular-nums">
                    {draftTotalQty} đơn vị
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-3 border-t border-[#e2e8f0]">
              <button
                type="button"
                onClick={() => handleCreate(true)}
                className="kv-btn kv-btn-primary w-full h-10 font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">
                  point_of_sale
                </span>
                <span>Lưu &amp; Xuất bán ngay tại quầy</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="kv-btn kv-btn-outline h-9 font-medium"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => handleCreate(false)}
                  className="kv-btn kv-btn-outline-primary h-9 font-semibold"
                >
                  Chỉ lưu đơn thuốc
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // MASTER LIST MODE: 2-COLUMN FILTER + EXPANDABLE TABLE WITH 1-CLICK POS LOAD
  // ==========================================================================
  return (
    <div className="kv-page">
      <div className="kv-header-actions">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <h1 className="kv-heading-page">Đơn thuốc Bác sĩ</h1>

          <div className="relative flex-1 max-w-[400px] flex items-center">
            <span className="material-symbols-outlined absolute left-3 text-[#64748b] text-[18px] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã đơn, tên người bệnh, bác sĩ kê..."
              className="input-standard pl-9 w-full h-[34px]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageRx ? (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="kv-btn kv-btn-primary"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Tiếp nhận đơn bác sĩ</span>
            </button>
          ) : (
            <span className="kv-badge kv-badge-gray">
              Chế độ tra cứu đơn thuốc
            </span>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-3.5 px-4 py-2.5 rounded-lg border flex items-center justify-between text-[13px] font-medium ${
            feedback.type === "success"
              ? "bg-[#f2f9ec] border-[#5ea632]/30 text-[#5ea632]"
              : "bg-[#fef2f2] border-[#fecaca] text-[#dc2626]"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">
              {feedback.type === "success" ? "check_circle" : "error"}
            </span>
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-semibold px-2 hover:opacity-75 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <div className="kv-main-content">
        <aside className="kv-sidebar-filter">
          <div className="kv-card">
            <div className="kv-card-header">
              <h2 className="kv-card-title">Tình trạng bán thuốc</h2>
            </div>
            <div className="kv-card-body">
              <label className="kv-radio-row">
                <input
                  type="radio"
                  name="usageFilter"
                  checked={usageFilter === "ALL"}
                  onChange={() => setUsageFilter("ALL")}
                />
                <span>Tất cả ({prescriptions.length})</span>
              </label>
              <label className="kv-radio-row">
                <input
                  type="radio"
                  name="usageFilter"
                  checked={usageFilter === "AVAILABLE"}
                  onChange={() => setUsageFilter("AVAILABLE")}
                />
                <span>
                  Chờ lấy thuốc (
                  {prescriptions.filter((r) => !r.activeInvoiceId).length})
                </span>
              </label>
              <label className="kv-radio-row">
                <input
                  type="radio"
                  name="usageFilter"
                  checked={usageFilter === "USED"}
                  onChange={() => setUsageFilter("USED")}
                />
                <span>
                  Đã bán (
                  {
                    prescriptions.filter((r) => r.activeInvoiceId !== null)
                      .length
                  }
                  )
                </span>
              </label>
            </div>
          </div>
        </aside>

        <section className="kv-table-wrap">
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-8"></th>
                  <th>Mã đơn</th>
                  <th>Ngày kê</th>
                  <th>Người bệnh</th>
                  <th>Người kê / Nơi kê</th>
                  <th className="text-center">Số thuốc</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr className="kv-summary-row text-[12.5px]">
                  <td></td>
                  <td colSpan={4} className="text-[#334155]">
                    Tổng số:{" "}
                    <strong className="text-[#0f172a] tabular-nums">
                      {filteredPrescriptions.length}
                    </strong>{" "}
                    đơn thuốc
                  </td>
                  <td colSpan={3} className="text-[#334155]">
                    Chờ lấy thuốc:{" "}
                    <strong className="text-[#086880] tabular-nums">
                      {usableCount}
                    </strong>
                  </td>
                </tr>

                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-[#64748b]"
                    >
                      Đang tải danh sách đơn thuốc...
                    </td>
                  </tr>
                ) : filteredPrescriptions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-[#64748b]"
                    >
                      Không tìm thấy đơn thuốc phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredPrescriptions.map((rx) => {
                    const isExpanded = expandedRxId === rx.id;
                    return (
                      <React.Fragment key={rx.id}>
                        <tr
                          onClick={() =>
                            setExpandedRxId((prev) =>
                              prev === rx.id ? null : rx.id
                            )
                          }
                          className={`kv-data-row ${
                            isExpanded ? "is-expanded" : ""
                          }`}
                        >
                          <td className="text-center text-[#64748b]">
                            <span className="material-symbols-outlined text-[18px] align-middle">
                              {isExpanded ? "expand_more" : "chevron_right"}
                            </span>
                          </td>
                          <td className="font-semibold text-[#086880] whitespace-nowrap tabular-nums">
                            ĐT-{String(rx.id).padStart(4, "0")}
                          </td>
                          <td className="tabular-nums whitespace-nowrap">
                            {formatDateVn(rx.prescriptionDate)}
                          </td>
                          <td>
                            <div className="font-semibold text-[#0f172a]">
                              {rx.patientName}
                            </div>
                          </td>
                          <td className="text-[#334155]">
                            {rx.prescriberName}
                          </td>
                          <td className="text-center font-semibold tabular-nums">
                            {rx.items.length}
                          </td>
                          <td>
                            <div className="flex flex-wrap items-center gap-1">
                              {rx.reviewedByStaff ? (
                                <span className="kv-badge kv-badge-success">
                                  Đã thẩm định
                                </span>
                              ) : (
                                <span className="kv-badge kv-badge-warning">
                                  Chờ thẩm định
                                </span>
                              )}
                              {rx.activeInvoiceId ? (
                                rx.activeInvoiceStatus === "HOAN_TAT" ? (
                                  <span className="kv-badge kv-badge-success">
                                    Đã bán (HĐ-
                                    {String(rx.activeInvoiceId).padStart(
                                      4,
                                      "0"
                                    )}
                                    )
                                  </span>
                                ) : (
                                  <span className="kv-badge kv-badge-warning">
                                    Đơn nháp (HĐ-
                                    {String(rx.activeInvoiceId).padStart(
                                      4,
                                      "0"
                                    )}
                                    )
                                  </span>
                                )
                              ) : (
                                <span className="kv-badge kv-badge-primary">
                                  Chưa xuất bán
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className="text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!rx.activeInvoiceId ? (
                              canManageRx ? (
                                !rx.reviewedByStaff ? (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickReview(rx.id)}
                                    className="kv-btn kv-btn-warning !h-7 !px-2.5 !text-[12px]"
                                  >
                                    Thẩm định đơn
                                  </button>
                                ) : (
                                  <Link
                                    href={`/sales?rxId=${rx.id}`}
                                    className="kv-btn kv-btn-primary !h-7 !px-2.5 !text-[12px]"
                                  >
                                    <span>Bán theo đơn</span>
                                    <span className="material-symbols-outlined text-[14px]">
                                      arrow_forward
                                    </span>
                                  </Link>
                                )
                              ) : (
                                <Link
                                  href={`/prescriptions/${rx.id}`}
                                  className="kv-btn kv-btn-outline !h-7 !px-2.5 !text-[12px]"
                                >
                                  Chi tiết đơn
                                </Link>
                              )
                            ) : (
                              <Link
                                href={`/invoices/${rx.activeInvoiceId}`}
                                className="kv-btn kv-btn-outline !h-7 !px-2.5 !text-[12px]"
                              >
                                Xem hóa đơn
                              </Link>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={8} className="kv-detail-cell">
                              <div className="kv-detail-tabs">
                                <button
                                  type="button"
                                  onClick={() => setActiveDetailTab("ITEMS")}
                                  className={`kv-tab-btn ${
                                    activeDetailTab === "ITEMS" ? "active" : ""
                                  }`}
                                >
                                  Chi tiết thuốc kê đơn ({rx.items.length})
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveDetailTab("REVIEW_INVOICE")
                                  }
                                  className={`kv-tab-btn ${
                                    activeDetailTab === "REVIEW_INVOICE"
                                      ? "active"
                                      : ""
                                  }`}
                                >
                                  Thông tin &amp; Hóa đơn liên kết
                                </button>
                              </div>

                              <div className="kv-detail-body">
                                {activeDetailTab === "ITEMS" ? (
                                  <div className="flex flex-col gap-4">
                                    <div className="overflow-x-auto">
                                      <table className="kv-table">
                                        <thead>
                                          <tr className="kv-thead-Row">
                                            <th className="w-12">STT</th>
                                            <th>Tên thuốc kê</th>
                                            <th>Thuốc khớp kho</th>
                                            <th>Hàm lượng</th>
                                            <th>ĐVT</th>
                                            <th className="text-right">
                                              Số lượng
                                            </th>
                                            <th>Liều dùng &amp; Cách uống</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {rx.items.map((item, index) => (
                                            <tr key={item.id}>
                                              <td className="text-[#64748b] tabular-nums">
                                                {index + 1}
                                              </td>
                                              <td className="font-semibold text-[#0f172a]">
                                                {item.medicineNameOnRx}
                                              </td>
                                              <td>
                                                {item.medicine?.name ? (
                                                  <span className="kv-badge kv-badge-primary">
                                                    {item.medicine.name}
                                                  </span>
                                                ) : (
                                                  <span className="kv-badge kv-badge-gray">
                                                    Thuốc ngoài danh mục
                                                  </span>
                                                )}
                                              </td>
                                              <td>{item.dosageOnRx || "—"}</td>
                                              <td>{item.unitOnRx}</td>
                                              <td className="text-right font-semibold text-[#086880] tabular-nums">
                                                {item.prescribedQuantity}
                                              </td>
                                              <td className="text-[#334155]">
                                                {item.instruction || "—"}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                                      <Link
                                        href={`/prescriptions/${rx.id}`}
                                        className="kv-btn kv-btn-outline"
                                      >
                                        <span>Chỉnh sửa đơn thuốc</span>
                                      </Link>
                                      {!rx.activeInvoiceId && (
                                        <Link
                                          href={`/sales?rxId=${rx.id}`}
                                          className="kv-btn kv-btn-primary"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            point_of_sale
                                          </span>
                                          <span>
                                            Nạp vào quầy Bán thuốc ngay
                                          </span>
                                        </Link>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-[13px]">
                                    <div className="flex flex-col gap-2">
                                      <div className="flex justify-between py-1.5 border-b border-[#e2e8f0]">
                                        <span className="text-[#64748b]">
                                          Người bệnh:
                                        </span>
                                        <strong className="text-[#0f172a]">
                                          {rx.patientName}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between py-1.5 border-b border-[#e2e8f0]">
                                        <span className="text-[#64748b]">
                                          Người kê đơn:
                                        </span>
                                        <span className="text-[#0f172a] font-medium">
                                          {rx.prescriberName}
                                        </span>
                                      </div>
                                      <div className="flex justify-between py-1.5 border-b border-[#e2e8f0]">
                                        <span className="text-[#64748b]">
                                          Dược sĩ thẩm định:
                                        </span>
                                        <span className="text-[#0f172a] font-medium">
                                          {rx.reviewedByStaff?.fullName ??
                                            "Chưa thẩm định (Cần duyệt lại)"}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex flex-col gap-2">
                                      <div className="flex justify-between py-1.5 border-b border-[#e2e8f0]">
                                        <span className="text-[#64748b]">
                                          Thời gian lập:
                                        </span>
                                        <span className="tabular-nums text-[#0f172a]">
                                          {formatDateTimeVn(rx.reviewedAt)}
                                        </span>
                                      </div>
                                      <div className="flex justify-between py-1.5 border-b border-[#e2e8f0]">
                                        <span className="text-[#64748b]">
                                          Hóa đơn liên kết:
                                        </span>
                                        {rx.activeInvoiceId ? (
                                          <Link
                                            href={`/invoices/${rx.activeInvoiceId}`}
                                            className="font-semibold text-[#086880] hover:underline tabular-nums"
                                          >
                                            HĐ-
                                            {String(
                                              rx.activeInvoiceId
                                            ).padStart(4, "0")}
                                          </Link>
                                        ) : (
                                          <span className="text-[#64748b]">
                                            Chưa gắn hóa đơn
                                          </span>
                                        )}
                                      </div>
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
