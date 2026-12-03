"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getGoodsReceiptsApi,
  createGoodsReceiptApi,
  confirmGoodsReceiptApi,
  cancelGoodsReceiptApi,
  createMedicineApi,
  getSuppliersApi,
  getMedicinesApi,
  getStoredAuthUser,
  type GoodsReceiptRecord,
  type SupplierRecord,
  type MedicineRecord,
} from "@/lib/api-client";
import { getImportUnitOptions } from "@/lib/medicine-visuals";
import { notify } from "@/lib/notify";
import { WebSelect } from "@/components/web-select";

type PackUnitType = "HOP" | "THUNG" | "VI" | "LE";

interface ReceiptDraftRow {
  medicineId: number;
  expectedBatchNumber: string;
  expectedExpiryDate: string;
  packUnit: PackUnitType;
  packQty: number | "";
  packConversion: number | "";
  packPrice: string;
  quantity: number;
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

function getPackUnitLabel(packUnit: PackUnitType, baseUnit: string): string {
  if (packUnit === "HOP") return "Hộp";
  if (packUnit === "THUNG") return "Thùng";
  if (packUnit === "VI") return "Vỉ";
  return baseUnit || "ĐV";
}

function inferDefaultConversion(
  med: MedicineRecord | null | undefined,
  packUnit: PackUnitType
): number {
  if (packUnit === "LE" || !med) return 1;
  const unit = (med.unit || "Viên").trim().toLowerCase();

  if (unit === "hộp") {
    if (packUnit === "HOP") return 1;
    if (packUnit === "THUNG") return 20;
    return 1;
  }

  const options = getImportUnitOptions(med);
  const viOpt = options.find((o) => o.unitLabel.toLowerCase() === "vỉ");
  const hopOpt = options.find(
    (o) =>
      o.unitLabel.toLowerCase() === "hộp" ||
      o.unitLabel.toLowerCase() === "lọ"
  );
  const thungOpt = options.find((o) =>
    o.unitLabel.toLowerCase().startsWith("thùng")
  );

  if (packUnit === "VI") {
    return viOpt?.multiplier ?? 10;
  }
  const boxRate =
    hopOpt?.multiplier ??
    (unit === "gói" ? 20 : unit === "viên" ? 100 : 1);
  if (packUnit === "HOP") return boxRate;
  if (packUnit === "THUNG") {
    return thungOpt?.multiplier ?? Math.max(10, boxRate * 10);
  }
  return 1;
}

function getFreshNewLotInfo(
  med: MedicineRecord | null | undefined,
  rowIndex = 0
): { expiryDate: string; batchNumber: string } {
  const existingExpiries = new Set(
    (med?.batches ?? []).map((b) => b.expiryDate.slice(0, 10))
  );
  const existingBatchNos = new Set(
    (med?.batches ?? []).map((b) => b.batchNumber.trim().toUpperCase())
  );
  const candidates = [
    "2028-12-31",
    "2029-06-30",
    "2029-12-31",
    "2030-06-30",
    "2030-12-31",
    "2031-06-30",
    "2031-12-31",
    "2032-06-30",
    "2032-12-31",
  ];
  let chosenExpiry =
    candidates.find((d) => !existingExpiries.has(d)) ?? "2033-12-31";
  if (existingExpiries.has(chosenExpiry)) {
    const year = 2034 + rowIndex;
    chosenExpiry = `${year}-12-31`;
  }
  const medId = med?.id ?? rowIndex + 1;
  let batchNumber = `LO-${chosenExpiry.replace(/-/g, "").slice(2)}-${medId}`;
  let suffix = 2;
  while (existingBatchNos.has(batchNumber.toUpperCase())) {
    batchNumber = `LO-${chosenExpiry.replace(/-/g, "").slice(2)}-${medId}-${suffix}`;
    suffix++;
  }
  return { expiryDate: chosenExpiry, batchNumber };
}

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

function formatDateVn(dateStr: string): string {
  if (!dateStr) return "—";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr;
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

export default function GoodsReceiptsPage() {
  const { todayStr, tomorrowStr, daysUntil } = useMemo(
    () => getVnTodayAndTomorrow(),
    []
  );
  const [receipts, setReceipts] = useState<GoodsReceiptRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [supplierFilter, setSupplierFilter] = useState<number | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [canManageReceipts, setCanManageReceipts] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id: number;
    fullName: string;
    roles: string[];
  }>({ id: 0, fullName: "", roles: [] });
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [supplierId, setSupplierId] = useState<number>(1);
  const [medQuickSearch, setMedQuickSearch] = useState("");
  const [items, setItems] = useState<ReceiptDraftRow[]>([
    {
      medicineId: 1,
      expectedBatchNumber: "LO-281231-1",
      expectedExpiryDate: "2028-12-31",
      packUnit: "HOP",
      packQty: 5,
      packConversion: 100,
      packPrice: "140000",
      quantity: 500,
      unitPrice: "1400",
    },
  ]);

  // Quick Catalog Medicine Creation Modal (creates medicine in catalog BEFORE draft receipt)
  const [showNewMedModal, setShowNewMedModal] = useState(false);
  const [creatingMed, setCreatingMed] = useState(false);
  const [newMedForm, setNewMedForm] = useState({
    name: "",
    activeIngredient: "",
    dosage: "",
    dosageForm: "Viên nén",
    packagingSpec: "Hộp 10 vỉ × 10 viên",
    unit: "Viên",
    price: "2500",
    warningThreshold: "100",
    requiresPrescription: false,
  });

  const isManager = useMemo(
    () => currentUser.roles.includes("QUAN_LY"),
    [currentUser.roles]
  );

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive),
    [suppliers]
  );
  const activeMedicines = useMemo(
    () =>
      medicines.filter(
        (m) => m.isActive || Boolean(m.pendingStatusApproval?.targetIsActive)
      ),
    [medicines]
  );

  const hasLoadedOnceRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      try {
        const [grRes, supRes, medRes] = await Promise.all([
          getGoodsReceiptsApi(statusFilter || undefined),
          getSuppliersApi(),
          getMedicinesApi(),
        ]);
        setReceipts(grRes.data);
        setSuppliers(supRes.data);
        setMedicines(medRes.data);

        const activeSups = supRes.data.filter((s) => s.isActive);
        if (activeSups.length > 0) {
          setSupplierId((prev) =>
            activeSups.some((s) => s.id === prev) ? prev : activeSups[0].id
          );
        }

        const activeMeds = medRes.data.filter((m) => m.isActive);
        if (activeMeds.length > 0 && !hasLoadedOnceRef.current) {
          const firstMed = activeMeds[0];
          const fresh = getFreshNewLotInfo(firstMed, 0);
          const refPrice = firstMed.costPrice
            ? String(Math.round(Number(firstMed.costPrice)))
            : String(Math.max(500, Math.round(Number(firstMed.price) * 0.75)));
          const conv = inferDefaultConversion(firstMed, "HOP");
          setItems((prev) =>
            prev.length === 1 && prev[0].medicineId === 1
              ? [
                  {
                    medicineId: firstMed.id,
                    expectedBatchNumber: fresh.batchNumber,
                    expectedExpiryDate: fresh.expiryDate,
                    packUnit: "HOP",
                    packQty: 5,
                    packConversion: conv,
                    packPrice: String(Number(refPrice) * conv),
                    quantity: 5 * conv,
                    unitPrice: refPrice,
                  },
                ]
              : prev
          );
        }

        hasLoadedOnceRef.current = true;
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    },
    [statusFilter]
  );

  const prefilledFromUrlRef = React.useRef(false);

  useEffect(() => {
    const syncRole = () => {
      const u = getStoredAuthUser();
      setCurrentUser({
        id: u.id,
        fullName: u.fullName,
        roles: u.roles,
      });
      setCanManageReceipts(
        u.roles.includes("QUAN_LY_KHO") || u.roles.includes("QUAN_LY")
      );
    };
    syncRole();
    void loadData(false);
    const onSync = () => void loadData(true);
    window.addEventListener("pharmacy-db-updated", onSync);
    window.addEventListener("pharmacy-auth-updated", syncRole);
    return () => {
      window.removeEventListener("pharmacy-db-updated", onSync);
      window.removeEventListener("pharmacy-auth-updated", syncRole);
    };
  }, [loadData]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") === "create") {
      setShowCreate(true);
    }
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      prefilledFromUrlRef.current ||
      activeMedicines.length === 0
    ) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") !== "create") return;

    prefilledFromUrlRef.current = true;
    const medIdParam = Number(params.get("medicineId") || 0);
    if (!medIdParam) return;

    const targetMed = activeMedicines.find((m) => m.id === medIdParam);
    if (!targetMed) return;

    const expiryParam = params.get("expiryDate")?.slice(0, 10) || "";
    const batchParam = params.get("batchNumber")?.trim() || "";

    const freshLot = getFreshNewLotInfo(targetMed, 0);
    const matchedBatch = batchParam
      ? targetMed.batches.find(
          (b) => b.batchNumber.trim().toLowerCase() === batchParam.toLowerCase()
        )
      : undefined;

    const defaultBatchNo =
      matchedBatch?.batchNumber || batchParam || freshLot.batchNumber;
    const defaultExpiry = matchedBatch
      ? matchedBatch.expiryDate.slice(0, 10)
      : expiryParam && expiryParam > todayStr
        ? expiryParam
        : freshLot.expiryDate;

    const refUnitPrice = targetMed.costPrice
      ? String(Math.round(Number(targetMed.costPrice)))
      : String(Math.max(500, Math.round(Number(targetMed.price) * 0.75)));

    if (targetMed.supplierName) {
      const matchedSup = activeSuppliers.find(
        (s) =>
          s.name.trim().toLowerCase() ===
            targetMed.supplierName!.trim().toLowerCase() ||
          s.name
            .trim()
            .toLowerCase()
            .includes(targetMed.supplierName!.trim().toLowerCase())
      );
      if (matchedSup) {
        setSupplierId(matchedSup.id);
      }
    }

    const defaultConv = inferDefaultConversion(targetMed, "HOP");
    const defaultPackQty = 5;
    const defaultPackPrice = String(Number(refUnitPrice) * defaultConv);

    setItems([
      {
        medicineId: targetMed.id,
        expectedBatchNumber: defaultBatchNo,
        expectedExpiryDate: defaultExpiry,
        packUnit: "HOP",
        packQty: defaultPackQty,
        packConversion: defaultConv,
        packPrice: defaultPackPrice,
        quantity: defaultPackQty * defaultConv,
        unitPrice: refUnitPrice,
      },
    ]);
  }, [activeMedicines, activeSuppliers, todayStr]);

  const filteredReceipts = useMemo(() => {
    return receipts.filter((gr) => {
      if (supplierFilter !== "ALL" && gr.supplierId !== supplierFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const code = `pn-${String(gr.id).padStart(4, "0")}`;
        const matchCode = code.includes(q) || String(gr.id).includes(q);
        const matchSup = gr.supplier.name.toLowerCase().includes(q);
        const matchItem = gr.items.some(
          (it) =>
            it.medicine.name.toLowerCase().includes(q) ||
            it.expectedBatchNumber.toLowerCase().includes(q)
        );
        if (!matchCode && !matchSup && !matchItem) return false;
      }
      return true;
    });
  }, [receipts, supplierFilter, search]);

  const totalImportSum = useMemo(
    () =>
      filteredReceipts
        .filter((r) => r.status === "HOAN_TAT")
        .reduce((acc, r) => acc + Number(r.totalAmount || 0), 0),
    [filteredReceipts]
  );

  const draftTotalAmount = useMemo(
    () =>
      items.reduce(
        (acc, it) => acc + Number(it.quantity || 0) * Number(it.unitPrice || 0),
        0
      ),
    [items]
  );

  const draftTotalQty = useMemo(
    () => items.reduce((acc, it) => acc + Number(it.quantity || 0), 0),
    [items]
  );

  // Strict GPP batch matching by (medicineId, batchNumber)
  const rowDecisions = useMemo(() => {
    return items.map((it) => {
      const med = medicines.find((m) => m.id === it.medicineId) ?? null;
      const matchedBatchByNo =
        med?.batches.find(
          (b) =>
            b.batchNumber.trim().toLowerCase() ===
            it.expectedBatchNumber.trim().toLowerCase()
        ) ?? null;
      const expiryMismatch = Boolean(
        matchedBatchByNo &&
          matchedBatchByNo.expiryDate.slice(0, 10) !==
            it.expectedExpiryDate.slice(0, 10)
      );
      const isExpiredOrToday =
        !it.expectedExpiryDate || it.expectedExpiryDate.slice(0, 10) <= todayStr;
      const daysLeft = daysUntil(it.expectedExpiryDate);
      const isShortExpiry = !isExpiredOrToday && daysLeft > 0 && daysLeft < 180;
      const isNegativeMargin = med
        ? Number(it.unitPrice || 0) >= Number(med.price || 0)
        : false;

      return {
        medicine: med,
        matchedBatchByNo,
        expiryMismatch,
        isExpiredOrToday,
        daysLeft,
        isShortExpiry,
        isNegativeMargin,
        actionType:
          matchedBatchByNo && !expiryMismatch
            ? ("INCREMENT_QTY" as const)
            : ("CREATE_NEW_BATCH" as const),
      };
    });
  }, [items, medicines, todayStr, daysUntil]);

  function handleQuickPickExistingMedicine(med: MedicineRecord) {
    const freshLot = getFreshNewLotInfo(med, items.length);
    const refUnitPrice = med.costPrice
      ? String(Math.round(Number(med.costPrice)))
      : String(Math.max(500, Math.round(Number(med.price) * 0.75)));
    const conv = inferDefaultConversion(med, "HOP");
    const pQty = 5;
    const pPrice = String(Number(refUnitPrice) * conv);

    setItems((prev) => [
      ...prev,
      {
        medicineId: med.id,
        expectedBatchNumber: freshLot.batchNumber,
        expectedExpiryDate: freshLot.expiryDate,
        packUnit: "HOP",
        packQty: pQty,
        packConversion: conv,
        packPrice: pPrice,
        quantity: pQty * conv,
        unitPrice: refUnitPrice,
      },
    ]);
    setMedQuickSearch("");
  }

  function openNewMedModal(prefillName = "") {
    setNewMedForm((prev) => ({
      ...prev,
      name: prefillName.trim(),
    }));
    setMedQuickSearch("");
    setShowNewMedModal(true);
  }

  async function handleCreateCatalogMedicine(e: React.FormEvent) {
    e.preventDefault();
    if (!newMedForm.name.trim()) {
      notify.warning("Vui lòng nhập tên thuốc mới.");
      return;
    }
    setCreatingMed(true);
    try {
      const selectedSup = activeSuppliers.find((s) => s.id === supplierId);
      const res = await createMedicineApi({
        name: newMedForm.name.trim(),
        activeIngredient: newMedForm.activeIngredient.trim() || null,
        dosage: newMedForm.dosage.trim() || null,
        dosageForm: newMedForm.dosageForm.trim() || null,
        packagingSpec: newMedForm.packagingSpec.trim() || null,
        unit: newMedForm.unit.trim() || "Viên",
        price: Number(newMedForm.price || 1000),
        warningThreshold: Number(newMedForm.warningThreshold || 50),
        requiresPrescription: newMedForm.requiresPrescription,
        supplierName: selectedSup?.name ?? null,
      });
      await loadData(true);
      handleQuickPickExistingMedicine(res.data);
      setShowNewMedModal(false);
      notify.success(
        isManager
          ? `Đã thêm thuốc "${res.data.name}" vào Danh mục thuốc và đưa vào phiếu nhập.`
          : `Đã khai báo thuốc "${res.data.name}" (chờ Quản lý duyệt mở bán) và đưa vào phiếu nhập.`
      );
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Không thể tạo thuốc mới."
      );
    } finally {
      setCreatingMed(false);
    }
  }

  function handleSelectExistingBatch(
    idx: number,
    batch: MedicineRecord["batches"][number]
  ) {
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              expectedExpiryDate: batch.expiryDate.slice(0, 10),
              expectedBatchNumber: batch.batchNumber,
            }
          : row
      )
    );
  }

  function handleSwitchToNewBatch(idx: number) {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const med = medicines.find((m) => m.id === row.medicineId);
        const fresh = getFreshNewLotInfo(med, idx);
        return {
          ...row,
          expectedExpiryDate: fresh.expiryDate,
          expectedBatchNumber: fresh.batchNumber,
        };
      })
    );
  }

  function handleExpiryChange(idx: number, nextExpiry: string) {
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx ? { ...row, expectedExpiryDate: nextExpiry } : row
      )
    );
  }

  async function handleSaveReceipt(confirmImmediately: boolean) {
    if (activeSuppliers.length === 0) {
      notify.error(
        "Chưa có Nhà cung cấp đang hoạt động để lập phiếu nhập kho."
      );
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const dec = rowDecisions[i];
      if (it.packQty === "" || it.packConversion === "") {
        notify.error(
          `Dòng #${i + 1}: Vui lòng nhập ${it.packQty === "" ? "số lượng nhập" : "hệ số quy đổi"}.`
        );
        return;
      }
      if (!it.expectedBatchNumber.trim()) {
        notify.error(`Dòng #${i + 1}: Vui lòng nhập mã số lô.`);
        return;
      }
      if (dec.isExpiredOrToday) {
        notify.error(
          `Dòng #${i + 1} (${dec.medicine?.name ?? "Thuốc"}): Không được phép nhập lô đã hết hạn hoặc hết hạn ngay hôm nay (${formatDateVn(it.expectedExpiryDate)}).`
        );
        return;
      }
      if (dec.expiryMismatch && dec.matchedBatchByNo) {
        notify.error(
          `Dòng #${i + 1}: Số lô "${it.expectedBatchNumber}" đã tồn tại với HSD ${formatDateVn(dec.matchedBatchByNo.expiryDate)}. Không thể nhập trùng số lô nhưng khác hạn dùng.`
        );
        return;
      }
    }

    const shouldConfirmImmediately = confirmImmediately && isManager;
    const negativeRows = rowDecisions.filter((d) => d.isNegativeMargin);
    if (shouldConfirmImmediately) {
      const marginWarningText =
        negativeRows.length > 0
          ? `\n⚠️ LƯU Ý: Có ${negativeRows.length} dòng có Đơn giá nhập ≥ Giá bán lẻ niêm yết (nguy cơ bán lỗ vốn).`
          : "";
      const ok = await notify.confirm({
        title: "Phê duyệt & Hoàn tất nhập kho",
        message: `Hệ thống sẽ phê duyệt ${items.length} dòng thuốc (Tổng tiền: ${formatVnd(
          draftTotalAmount
        )}) và cộng trực tiếp tồn kho theo định danh (Thuốc + Số lô).${marginWarningText}\nBạn có chắc chắn muốn phê duyệt hoàn tất?`,
        confirmText: "Phê duyệt & Hoàn tất",
        variant: negativeRows.length > 0 ? "warning" : "success",
      });
      if (!ok) return;
    }

    try {
      const payloadItems = items.map((it) => ({
        medicineId: it.medicineId,
        expectedBatchNumber: it.expectedBatchNumber.trim(),
        expectedExpiryDate: it.expectedExpiryDate.slice(0, 10),
        quantity: it.quantity,
        unitPrice: it.unitPrice,
      }));

      const res = await createGoodsReceiptApi({
        supplierId,
        items: payloadItems,
      });

      if (shouldConfirmImmediately) {
        await confirmGoodsReceiptApi(res.data.id);
        notify.success(
          `Đã phê duyệt và hoàn tất nhập kho phiếu PN-${String(
            res.data.id
          ).padStart(4, "0")}.`
        );
      } else {
        notify.success(
          isManager
            ? `Đã lưu phiếu nhập chờ duyệt PN-${String(res.data.id).padStart(4, "0")}.`
            : `Đã lập phiếu nhập PN-${String(res.data.id).padStart(
                4,
                "0"
              )} và gửi Quản lý phê duyệt nhập kho.`
        );
      }
      setShowCreate(false);
      await loadData();
      setExpandedId(res.data.id);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Lỗi tạo phiếu nhập kho."
      );
    }
  }

  async function handleConfirm(id: number) {
    if (!isManager) {
      notify.warning(
        "Chỉ Quản lý nhà thuốc mới có quyền phê duyệt phiếu nhập kho để cộng tồn lô."
      );
      return;
    }
    const ok = await notify.confirm({
      title: `Phê duyệt nhập kho PN-${String(id).padStart(4, "0")}`,
      message:
        "Sau khi Quản lý phê duyệt, số lượng thuốc sẽ được cộng trực tiếp vào tồn kho theo lô tương ứng, cập nhật giá vốn gần nhất và khóa chứng từ.",
      confirmText: "Phê duyệt & Nhập kho",
      variant: "success",
    });
    if (!ok) return;

    try {
      await confirmGoodsReceiptApi(id);
      await loadData();
      notify.success(
        `Đã phê duyệt phiếu nhập PN-${String(id).padStart(
          4,
          "0"
        )} và cập nhật tồn kho.`
      );
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Lỗi phê duyệt phiếu nhập."
      );
    }
  }

  async function handleCancel(id: number) {
    const ok = await notify.confirm({
      title: isManager
        ? `Từ chối / Hủy phiếu nhập PN-${String(id).padStart(4, "0")}`
        : `Hủy phiếu nhập đề xuất PN-${String(id).padStart(4, "0")}`,
      message: isManager
        ? "Bạn có chắc chắn muốn từ chối / hủy phiếu nhập chờ duyệt này? Phiếu sẽ không được cộng tồn kho."
        : "Bạn có chắc chắn muốn hủy phiếu nhập đang chờ Quản lý duyệt này?",
      confirmText: isManager ? "Từ chối / Hủy phiếu" : "Hủy phiếu đề xuất",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await cancelGoodsReceiptApi(id);
      await loadData();
      notify.info(
        `Đã hủy phiếu nhập PN-${String(id).padStart(4, "0")}.`
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Lỗi hủy phiếu nhập.");
    }
  }

  // ==========================================================================
  // CLEAN TABULAR WORKSPACE: LẬP PHIẾU NHẬP KHO
  // ==========================================================================
  if (showCreate) {
    const quickMedCandidates = medQuickSearch.trim()
      ? activeMedicines.filter(
          (m) =>
            m.name.toLowerCase().includes(medQuickSearch.toLowerCase()) ||
            (m.activeIngredient ?? "")
              .toLowerCase()
              .includes(medQuickSearch.toLowerCase())
        )
      : [];

    return (
      <div className="kv-page">
        {/* TOP BAR: HEADER + SUPPLIER & SUMMARY ACTIONS */}
        <div className="kv-card p-4 mb-4 flex flex-col gap-3.5 overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e2e8f0]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="kv-btn kv-btn-outline"
              >
                <span className="material-symbols-outlined text-[16px]">
                  arrow_back
                </span>
                <span>Danh sách phiếu nhập</span>
              </button>
              <h1 className="kv-heading-page m-0">Lập phiếu nhập kho</h1>
              <span className="kv-badge kv-badge-primary tabular-nums">
                {items.length} dòng thuốc
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isManager ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleSaveReceipt(false)}
                    className="kv-btn kv-btn-outline h-9.5 px-3.5 font-medium"
                  >
                    <span>Lưu phiếu chờ duyệt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveReceipt(true)}
                    className="kv-btn kv-btn-success h-9.5 px-4 font-semibold text-[13.5px]"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      check_circle
                    </span>
                    <span>Phê duyệt &amp; Hoàn tất nhập kho</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSaveReceipt(false)}
                  className="kv-btn kv-btn-primary h-9.5 px-4 font-semibold text-[13.5px]"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    send
                  </span>
                  <span>Gửi Quản lý phê duyệt nhập kho</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5">
              <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                Nhà cung cấp dược phẩm (Đang hợp tác) *
              </label>
              <WebSelect
                value={supplierId}
                onChange={(val) => setSupplierId(Number(val))}
                ariaLabel="Chọn nhà cung cấp dược phẩm"
                options={activeSuppliers.map((s) => ({
                  value: s.id,
                  label: s.name,
                  badge: s.phone ?? undefined,
                  badgeTone: "gray",
                  icon: "local_shipping",
                }))}
              />
            </div>

            <div className="md:col-span-7 flex flex-wrap items-center justify-end gap-6 bg-[#f8fbfb] border border-[#dce8eb] rounded-xl px-4 py-2.5">
              <div>
                <div className="text-[11.5px] text-[#5c7a86]">
                  Người lập phiếu
                </div>
                <div className="text-[13.5px] font-bold text-[#072a36]">
                  {currentUser.fullName || "Nhân viên kho"}
                </div>
              </div>
              <div className="h-7 w-px bg-[#dce8eb]" />
              <div>
                <div className="text-[11.5px] text-[#5c7a86]">
                  Số lô nhập
                </div>
                <div className="text-[14px] font-bold text-[#072a36] tabular-nums">
                  {items.length} lô
                </div>
              </div>
              <div className="h-7 w-px bg-[#dce8eb]" />
              <div>
                <div className="text-[11.5px] text-[#5c7a86]">
                  Tổng tiền hàng
                </div>
                <div className="text-[18px] font-bold text-[#004860] tabular-nums">
                  {formatVnd(draftTotalAmount)}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="w-full">
          {/* FULL-WIDTH TABLE OF IMPORT ITEMS */}
          <div className="kv-card overflow-visible">
            {/* Search & Add Row Toolbar */}
            <div className="p-3.5 border-b border-[#dce8eb] bg-[#f8fbfb] flex flex-wrap items-center justify-between gap-2.5 rounded-t-xl">
              <div className="relative flex-1 min-w-[260px] max-w-[460px]">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#086880]">
                  search
                </span>
                <input
                  type="text"
                  value={medQuickSearch}
                  onChange={(e) => setMedQuickSearch(e.target.value)}
                  placeholder="Tìm nhanh thuốc đang kinh doanh theo tên, hoạt chất..."
                  className="input-standard pl-9 w-full h-[34px] bg-white"
                />

                {medQuickSearch.trim() !== "" && (
                  <div className="absolute left-0 top-full mt-1 w-full bg-white rounded-lg border border-[#dce8eb] shadow-lg z-50 py-1 max-h-72 overflow-y-auto">
                    {quickMedCandidates.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleQuickPickExistingMedicine(m)}
                        className="w-full text-left px-3.5 py-2 hover:bg-[#e8f6f8] flex items-center justify-between text-[13px] cursor-pointer"
                      >
                        <div>
                          <div className="font-semibold text-[#072a36]">
                            TH{String(m.id).padStart(4, "0")} — {m.name}{" "}
                            <span className="text-[#5c7a86] font-normal">
                              ({m.unit})
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#5c7a86]">
                            Tồn khả dụng: {m.sellableStock} {m.unit} · Giá bán:{" "}
                            {formatVnd(m.price)}
                          </div>
                        </div>
                        <span className="kv-badge kv-badge-primary">
                          + Thêm vào phiếu
                        </span>
                      </button>
                    ))}

                    <div className="px-3.5 py-2 border-t border-[#edf5f6] flex items-center justify-between bg-[#f8fbfb]">
                      <span className="text-[12px] text-[#2c4c58]">
                        Chưa có{" "}
                        <strong className="text-[#072a36]">
                          &ldquo;{medQuickSearch}&rdquo;
                        </strong>{" "}
                        trong Danh mục?
                      </span>
                      <button
                        type="button"
                        onClick={() => openNewMedModal(medQuickSearch)}
                        className="kv-btn kv-btn-primary !h-7 !px-2.5 !text-[12px]"
                      >
                        + Tạo thuốc vào Danh mục
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const med = activeMedicines[0];
                    if (med) handleQuickPickExistingMedicine(med);
                  }}
                  className="kv-btn kv-btn-outline-primary !h-[34px]"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    add
                  </span>
                  <span>Thêm dòng thuốc</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewMedModal("")}
                  className="kv-btn kv-btn-outline !h-[34px]"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    new_label
                  </span>
                  <span>Tạo nhanh thuốc mới vào Danh mục</span>
                </button>
              </div>
            </div>

            {/* Clean Single-Glance Items Table */}
            <div className="overflow-x-auto">
              <table className="kv-table">
                <thead>
                  <tr className="kv-thead-Row">
                    <th className="w-9 text-center">#</th>
                    <th className="min-w-[250px]">Thuốc / Hàng hóa</th>
                    <th className="min-w-[165px]">Hạn sử dụng</th>
                    <th className="min-w-[195px]">Số lô (Định danh lô)</th>
                    <th className="min-w-[145px]">
                      Đơn vị nhập &amp; Quy đổi
                    </th>
                    <th className="min-w-[100px] text-right">SL nhập</th>
                    <th className="min-w-[155px] text-right">Đơn giá nhập</th>
                    <th className="min-w-[120px] text-right">Thành tiền</th>
                    <th className="w-9 text-center"></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, idx) => {
                    const decision = rowDecisions[idx];
                    const selectedMed = decision.medicine;
                    const matchedBatch = decision.matchedBatchByNo;
                    const lineTotal =
                      Number(it.quantity || 0) * Number(it.unitPrice || 0);
                    const unitLabel = selectedMed?.unit || "Viên";
                    const packLabel = getPackUnitLabel(it.packUnit, unitLabel);

                    return (
                      <tr key={idx} className="kv-data-row align-top">
                        <td className="text-center text-[#5c7a86] font-semibold tabular-nums pt-3.5">
                          {idx + 1}
                        </td>

                        {/* Col 2: Medicine Selector */}
                        <td className="py-2.5 min-w-[250px]">
                          <div className="flex flex-col gap-1.5">
                            <WebSelect
                              value={it.medicineId}
                              onChange={(val) => {
                                const nextMedId = Number(val);
                                const med = activeMedicines.find(
                                  (m) => m.id === nextMedId
                                );
                                const fresh = getFreshNewLotInfo(med, idx);
                                const refPrice = med?.costPrice
                                  ? String(Math.round(Number(med.costPrice)))
                                  : med
                                    ? String(
                                        Math.max(
                                          500,
                                          Math.round(Number(med.price) * 0.75)
                                        )
                                      )
                                    : it.unitPrice;
                                const nextConv = inferDefaultConversion(
                                  med,
                                  it.packUnit
                                );
                                const nextQty = Number(it.packQty) * nextConv;
                                const nextPackPrice = String(
                                  Number(refPrice) * nextConv
                                );
                                setItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          medicineId: nextMedId,
                                          packConversion: nextConv,
                                          packPrice: nextPackPrice,
                                          quantity: nextQty,
                                          unitPrice: refPrice,
                                          expectedBatchNumber:
                                            fresh.batchNumber,
                                          expectedExpiryDate: fresh.expiryDate,
                                        }
                                      : r
                                  )
                                );
                              }}
                              options={activeMedicines.map((m) => ({
                                value: m.id,
                                label: `TH${String(m.id).padStart(
                                  4,
                                  "0"
                                )} — ${m.name}`,
                                sublabel: `${m.packagingSpec ? `${m.packagingSpec} · ` : ""}Giá bán lẻ: ${formatVnd(m.price)}/${m.unit}`,
                                badge: `${m.sellableStock} ${m.unit}`,
                                badgeTone:
                                  m.sellableStock > m.warningThreshold
                                    ? "teal"
                                    : "amber",
                              }))}
                            />

                            {/* Quick 1-click lot chips if existing batches exist */}
                            {selectedMed && selectedMed.batches.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 text-[11.5px]">
                                <span className="text-[#5c7a86]">
                                  Lô có sẵn:
                                </span>
                                {selectedMed.batches
                                  .filter(
                                    (b) => b.expiryDate.slice(0, 10) > todayStr
                                  )
                                  .map((b) => {
                                    const isSelectedBatch =
                                      matchedBatch?.id === b.id &&
                                      !decision.expiryMismatch;
                                    return (
                                      <button
                                        key={b.id}
                                        type="button"
                                        onClick={() =>
                                          handleSelectExistingBatch(idx, b)
                                        }
                                        title="Bấm để cộng dồn số lượng vào đúng Số lô & HSD này"
                                        className={`px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                                          isSelectedBatch
                                            ? "bg-[#5ea632] text-white shadow-xs"
                                            : "bg-[#edf5f6] text-[#2c4c58] hover:bg-[#dce8eb]"
                                        }`}
                                      >
                                        {b.batchNumber} (
                                        {formatDateVn(b.expiryDate)})
                                      </button>
                                    );
                                  })}
                                {matchedBatch && (
                                  <button
                                    type="button"
                                    onClick={() => handleSwitchToNewBatch(idx)}
                                    className="px-2 py-0.5 rounded text-[11px] font-semibold text-[#086880] bg-[#e8f6f8] hover:bg-[#d0eef2] transition-colors cursor-pointer"
                                  >
                                    + Tách lô mới
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Col 3: Expiry Date + Short/Expired validation */}
                        <td className="py-2.5 min-w-[165px]">
                          <div className="flex flex-col gap-1">
                            <input
                              type="date"
                              required
                              min={tomorrowStr}
                              value={it.expectedExpiryDate}
                              onChange={(e) =>
                                handleExpiryChange(idx, e.target.value)
                              }
                              className={`input-standard w-full min-w-[136px] tabular-nums font-medium ${
                                decision.isExpiredOrToday
                                  ? "!border-[#dc2626] !bg-[#fef2f2] !text-[#dc2626]"
                                  : ""
                              }`}
                            />
                            {decision.isExpiredOrToday && (
                              <span className="text-[11px] font-semibold text-[#dc2626]">
                                ⛔ Lô hết hạn — không thể nhập kho!
                              </span>
                            )}
                            {decision.isShortExpiry && (
                              <span className="text-[11px] font-semibold text-[#b45309]">
                                ⚠️ Cận hạn: còn {decision.daysLeft} ngày (&lt; 6
                                tháng)
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Col 4: Strict Batch Number Input + Auto Merge/Mismatch Status */}
                        <td className="py-2.5 min-w-[195px]">
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              required
                              placeholder="Nhập mã số lô..."
                              value={it.expectedBatchNumber}
                              onChange={(e) =>
                                setItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          expectedBatchNumber: e.target.value,
                                        }
                                      : r
                                  )
                                )
                              }
                              className={`input-standard w-full min-w-[170px] tabular-nums font-bold text-[#072a36] ${
                                decision.expiryMismatch
                                  ? "!border-[#dc2626] !bg-[#fef2f2]"
                                  : ""
                              }`}
                            />
                            {decision.expiryMismatch && matchedBatch ? (
                              <span className="text-[11px] font-semibold text-[#dc2626]">
                                ⛔ Trùng số lô {matchedBatch.batchNumber} nhưng
                                lệch HSD ({formatDateVn(matchedBatch.expiryDate)}
                                )!
                              </span>
                            ) : decision.actionType === "INCREMENT_QTY" &&
                              matchedBatch ? (
                              <span className="text-[11px] font-semibold text-[#2f6314] tabular-nums">
                                + Cộng dồn vào lô {matchedBatch.batchNumber} (Hiện
                                tồn: {matchedBatch.stockQuantity})
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-[#086880]">
                                • Tạo lô mới độc lập
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Col 5: Pack Unit & Conversion Rate */}
                        <td className="py-2.5 min-w-[145px]">
                          <div className="flex flex-col gap-1.5">
                            <WebSelect
                              value={it.packUnit}
                              onChange={(val) => {
                                const nextPack = val as PackUnitType;
                                const nextConv = inferDefaultConversion(
                                  selectedMed,
                                  nextPack
                                );
                                const basePrice = Math.max(
                                  1,
                                  Number(it.unitPrice || 1000)
                                );
                                setItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          packUnit: nextPack,
                                          packConversion: nextConv,
                                          packPrice: String(
                                            Math.round(basePrice * nextConv)
                                          ),
                                          quantity: Number(r.packQty) * nextConv,
                                        }
                                      : r
                                  )
                                );
                              }}
                              options={[
                                { value: "HOP", label: "Hộp" },
                                { value: "THUNG", label: "Thùng" },
                                ...(unitLabel.toLowerCase() === "viên"
                                  ? [{ value: "VI", label: "Vỉ" }]
                                  : []),
                                ...(unitLabel.toLowerCase() !== "hộp"
                                  ? [
                                      {
                                        value: "LE",
                                        label: `${unitLabel} (Đơn vị lẻ)`,
                                      },
                                    ]
                                  : []),
                              ]}
                            />

                            {it.packUnit !== "LE" &&
                              !(
                                packLabel.toLowerCase() ===
                                  unitLabel.toLowerCase() &&
                                it.packConversion === 1
                              ) && (
                                <div className="flex items-center gap-1 text-[11px] text-[#2c4c58]">
                                  <span className="whitespace-nowrap">
                                    1 {packLabel} =
                                  </span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={it.packConversion}
                                    onChange={(e) => {
                                      const nextConv = e.target.value === ""
                                        ? ""
                                        : Math.max(1, Number(e.target.value));
                                      const baseUnitPrice = Math.max(
                                        0,
                                        Number(it.unitPrice || 0)
                                      );
                                      setItems((prev) =>
                                        prev.map((r, i) =>
                                          i === idx
                                            ? {
                                                ...r,
                                                packConversion: nextConv,
                                                quantity: Number(r.packQty) * Number(nextConv),
                                                packPrice: String(
                                                  Math.round(
                                                    baseUnitPrice * Number(nextConv)
                                                  )
                                                ),
                                              }
                                            : r
                                        )
                                      );
                                    }}
                                    className="input-standard !h-6 w-14 !px-1.5 text-center tabular-nums font-semibold !text-[11.5px] bg-white"
                                  />
                                  <span className="whitespace-nowrap">
                                    {unitLabel}
                                  </span>
                                </div>
                              )}
                          </div>
                        </td>

                        {/* Col 6: Quantity in Pack Unit */}
                        <td className="py-2.5 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <div className="relative w-full">
                              <input
                                type="number"
                                min={1}
                                required
                                value={it.packQty}
                                onChange={(e) => {
                                  const nextPackQty = e.target.value === ""
                                    ? ""
                                    : Math.max(1, Number(e.target.value));
                                  setItems((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            packQty: nextPackQty,
                                            quantity:
                                              Number(nextPackQty) * Number(r.packConversion),
                                          }
                                        : r
                                    )
                                  );
                                }}
                                className="input-standard w-full text-right tabular-nums font-bold text-[#086880]"
                              />
                            </div>
                            <span className="text-[11px] font-medium text-[#2c4c58] tabular-nums">
                              {it.packUnit === "LE" ||
                              (packLabel.toLowerCase() ===
                                unitLabel.toLowerCase() &&
                                it.packConversion === 1) ? (
                                `${it.packQty === "" ? "" : it.packQty.toLocaleString("vi-VN")} ${unitLabel}`
                              ) : (
                                <>
                                  {it.packQty} {packLabel} ={" "}
                                  <strong className="text-[#086880]">
                                    {it.quantity.toLocaleString("vi-VN")}{" "}
                                    {unitLabel}
                                  </strong>
                                </>
                              )}
                            </span>
                          </div>
                        </td>

                        {/* Col 7: Unit Import Price + Negative Margin Warning */}
                        <td className="py-2.5 text-right min-w-[155px]">
                          <div className="flex flex-col items-end gap-1">
                            <input
                              type="number"
                              min={0}
                              required
                              value={it.unitPrice}
                              onChange={(e) => {
                                const nextUnitPrice = e.target.value;
                                const nextPackPrice = Math.max(
                                  0,
                                  Math.round(
                                    Number(nextUnitPrice || 0) *
                                      Math.max(1, Number(it.packConversion))
                                  )
                                );
                                setItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          unitPrice: nextUnitPrice,
                                          packPrice: String(nextPackPrice),
                                        }
                                      : r
                                  )
                                );
                              }}
                              className={`input-standard w-full text-right tabular-nums font-semibold text-[#072a36] ${
                                decision.isNegativeMargin
                                  ? "!border-[#d97706] !bg-[#fffbeb]"
                                  : ""
                              }`}
                            />
                            <span className="text-[11px] text-[#5c7a86] tabular-nums whitespace-nowrap">
                              {it.packUnit === "LE" ||
                              Number(it.packConversion) <= 1 ? (
                                `₫ / ${unitLabel}`
                              ) : (
                                <>
                                  ₫/{unitLabel} · 1 {packLabel} ={" "}
                                  <strong className="text-[#2c4c58]">
                                    {(
                                      Number(it.unitPrice || 0) *
                                      Number(it.packConversion)
                                    ).toLocaleString("vi-VN")}{" "}
                                    ₫
                                  </strong>
                                </>
                              )}
                            </span>
                            {decision.isNegativeMargin && selectedMed && (
                              <span className="text-[10.5px] font-bold text-[#b45309] text-right leading-tight">
                                ⚠️ Giá nhập ≥ Giá bán lẻ (
                                {formatVnd(selectedMed.price)}/{unitLabel})!
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Col 8: Line Total */}
                        <td className="py-2.5 text-right font-bold text-[#072a36] tabular-nums pt-3.5">
                          {formatVnd(lineTotal)}
                        </td>

                        {/* Col 9: Remove Row */}
                        <td className="py-2.5 text-center pt-3">
                          <button
                            type="button"
                            disabled={items.length <= 1}
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="w-7 h-7 rounded-md text-[#5c7a86] hover:text-[#dc2626] hover:bg-[#fef2f2] inline-flex items-center justify-center disabled:opacity-25 cursor-pointer"
                            title="Xóa dòng này"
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
          </div>
        </div>

        {/* MODAL TẠO NHANH THUỐC VÀO DANH MỤC (TRÁNH TẠO RÁC TRONG PHIẾU NHÁP) */}
        {showNewMedModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-[#dce8eb] shadow-2xl w-full max-w-lg overflow-hidden">
              <div className="px-5 py-3.5 bg-[#f8fbfb] border-b border-[#dce8eb] flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-[#072a36] m-0">
                  Khai báo thuốc mới vào Danh mục chuẩn
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewMedModal(false)}
                  className="text-[#5c7a86] hover:text-[#072a36] px-2 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <form
                onSubmit={handleCreateCatalogMedicine}
                className="p-5 flex flex-col gap-3 text-[13px]"
              >
                <div>
                  <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                    Tên thương mại của thuốc *
                  </label>
                  <input
                    type="text"
                    required
                    value={newMedForm.name}
                    onChange={(e) =>
                      setNewMedForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="VD: Panadol Extra Đỏ 500mg"
                    className="input-standard w-full"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                      Hoạt chất chính
                    </label>
                    <input
                      type="text"
                      value={newMedForm.activeIngredient}
                      onChange={(e) =>
                        setNewMedForm((p) => ({
                          ...p,
                          activeIngredient: e.target.value,
                        }))
                      }
                      placeholder="VD: Paracetamol, Caffeine"
                      className="input-standard w-full"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                      Hàm lượng
                    </label>
                    <input
                      type="text"
                      value={newMedForm.dosage}
                      onChange={(e) =>
                        setNewMedForm((p) => ({ ...p, dosage: e.target.value }))
                      }
                      placeholder="VD: 500mg + 65mg"
                      className="input-standard w-full"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                      Quy cách đóng gói
                    </label>
                    <input
                      type="text"
                      value={newMedForm.packagingSpec}
                      onChange={(e) =>
                        setNewMedForm((p) => ({
                          ...p,
                          packagingSpec: e.target.value,
                        }))
                      }
                      placeholder="VD: Hộp 15 vỉ × 12 viên"
                      className="input-standard w-full"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                      Đơn vị cơ sở (tồn kho / bán lẻ) *
                    </label>
                    <input
                      type="text"
                      required
                      value={newMedForm.unit}
                      onChange={(e) =>
                        setNewMedForm((p) => ({ ...p, unit: e.target.value }))
                      }
                      placeholder="Viên / Gói / Lọ / Tuýp"
                      className="input-standard w-full"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                      Giá bán lẻ niêm yết (₫ / {newMedForm.unit || "ĐVT"}) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newMedForm.price}
                      onChange={(e) =>
                        setNewMedForm((p) => ({ ...p, price: e.target.value }))
                      }
                      className="input-standard w-full tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[#2c4c58] block mb-1">
                      Ngưỡng cảnh báo tồn tối thiểu
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newMedForm.warningThreshold}
                      onChange={(e) =>
                        setNewMedForm((p) => ({
                          ...p,
                          warningThreshold: e.target.value,
                        }))
                      }
                      className="input-standard w-full tabular-nums"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newMedForm.requiresPrescription}
                    onChange={(e) =>
                      setNewMedForm((p) => ({
                        ...p,
                        requiresPrescription: e.target.checked,
                      }))
                    }
                  />
                  <span className="font-medium text-[#072a36]">
                    Thuốc kê đơn (Rx)
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#edf5f6]">
                  <button
                    type="button"
                    onClick={() => setShowNewMedModal(false)}
                    className="kv-btn kv-btn-outline"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={creatingMed}
                    className="kv-btn kv-btn-primary"
                  >
                    {creatingMed
                      ? "Đang lưu Danh mục..."
                      : "Lưu vào Danh mục & Thêm dòng nhập"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================================================
  // MASTER LIST MODE: 2-COLUMN FILTER + EXPANDABLE TABLE
  // ==========================================================================
  return (
    <div className="kv-page">
      {feedback && (
        <div
          className={`mb-3.5 px-4 py-2.5 rounded-lg border flex items-center justify-between text-[13px] font-medium ${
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

      {/* HEADER ACTION BAR */}
      <div className="kv-header-actions">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <h1 className="kv-heading-page">Phiếu Nhập hàng</h1>

          <div className="relative flex-1 max-w-[420px]">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#64748b]">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã phiếu PN, nhà cung cấp, tên thuốc, số lô..."
              className="input-standard pl-9 w-full h-[34px]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canManageReceipts ? (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="kv-btn kv-btn-primary"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Nhập thuốc vào kho</span>
            </button>
          ) : (
            <span className="kv-badge kv-badge-gray">
              Chế độ theo dõi chứng từ nhập kho
            </span>
          )}
        </div>
      </div>

      {/* 2-COLUMN CONTENT SPLIT */}
      <div className="kv-main-content">
        <aside className="kv-sidebar-filter">
          <div className="kv-card">
            <div className="kv-card-header">
              <h6 className="kv-card-title">Trạng thái phiếu nhập</h6>
            </div>
            <div className="kv-card-body">
              {[
                { v: "", label: "Tất cả" },
                { v: "NHAP", label: "Chờ Quản lý duyệt" },
                { v: "HOAN_TAT", label: "Đã duyệt nhập kho" },
                { v: "DA_HUY", label: "Đã từ chối / Hủy" },
              ].map((s) => (
                <label key={s.v} className="kv-radio-row">
                  <input
                    type="radio"
                    name="grStatusFilter"
                    checked={statusFilter === s.v}
                    onChange={() => setStatusFilter(s.v)}
                  />
                  <span>{s.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="kv-card">
            <div className="kv-card-header">
              <h6 className="kv-card-title">Nhà cung cấp</h6>
            </div>
            <div className="kv-card-body">
              <button
                type="button"
                onClick={() => setSupplierFilter("ALL")}
                className={`text-left px-2.5 py-1.5 rounded text-[12.5px] cursor-pointer ${
                  supplierFilter === "ALL"
                    ? "bg-[#e8f6f8] text-[#086880] font-semibold"
                    : "text-[#334155] hover:bg-[#f8fafc]"
                }`}
              >
                Tất cả nhà cung cấp
              </button>
              {suppliers.map((sup) => (
                <button
                  key={sup.id}
                  type="button"
                  onClick={() => setSupplierFilter(sup.id)}
                  className={`text-left px-2.5 py-1.5 rounded text-[12.5px] truncate cursor-pointer ${
                    supplierFilter === sup.id
                      ? "bg-[#e8f6f8] text-[#086880] font-semibold"
                      : "text-[#334155] hover:bg-[#f8fafc]"
                  }`}
                >
                  {sup.name}
                  {!sup.isActive ? " (Ngừng HT)" : ""}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* RIGHT DATA GRID */}
        <section className="kv-table-wrap">
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-8"></th>
                  <th>Mã nhập hàng</th>
                  <th>Thời gian</th>
                  <th>Nhà cung cấp</th>
                  <th>Người lập</th>
                  <th className="text-right">Số dòng lô</th>
                  <th className="text-right">Tổng tiền hàng</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-[#64748b]"
                    >
                      Đang tải danh sách phiếu nhập...
                    </td>
                  </tr>
                ) : filteredReceipts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-12 text-center text-[#64748b]"
                    >
                      Không có phiếu nhập nào khớp với điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  filteredReceipts.map((gr) => {
                    const isExpanded = expandedId === gr.id;
                    return (
                      <React.Fragment key={gr.id}>
                        <tr
                          onClick={() =>
                            setExpandedId((prev) =>
                              prev === gr.id ? null : gr.id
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
                          <td className="font-semibold text-[#086880] tabular-nums">
                            PN-{String(gr.id).padStart(4, "0")}
                          </td>
                          <td className="tabular-nums text-[#334155]">
                            {formatDateTimeVn(gr.completedAt ?? gr.createdAt)}
                          </td>
                          <td className="font-semibold text-[#0f172a]">
                            {gr.supplier.name}
                          </td>
                          <td className="text-[#334155]">{gr.staff.fullName}</td>
                          <td className="text-right tabular-nums font-medium">
                            {gr.items.length} lô
                          </td>
                          <td className="text-right font-semibold text-[#0f172a] tabular-nums">
                            {formatVnd(gr.totalAmount)}
                          </td>
                          <td>
                            {gr.status === "HOAN_TAT" ? (
                              <span className="kv-badge kv-badge-success">
                                Đã duyệt nhập kho
                              </span>
                            ) : gr.status === "NHAP" ? (
                              <div
                                className="flex flex-wrap items-center gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="kv-badge kv-badge-warning">
                                  Chờ Quản lý duyệt
                                </span>
                                {isManager && (
                                  <button
                                    type="button"
                                    onClick={() => handleConfirm(gr.id)}
                                    className="px-2.5 py-1 rounded-md bg-[#16a34a] hover:bg-[#15803d] text-white text-[11.5px] font-semibold cursor-pointer shadow-2xs"
                                  >
                                    Duyệt nhập kho
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="kv-badge kv-badge-gray">
                                Đã từ chối / Hủy
                              </span>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={8} className="kv-detail-cell">
                              <div className="kv-detail-tabs">
                                <span className="kv-tab-btn active">
                                  <span>
                                    Thông tin phiếu nhập &amp; Xử lý Lô / HSD
                                  </span>
                                </span>
                              </div>

                              <div className="kv-detail-body flex flex-col gap-4">
                                <div className="overflow-x-auto">
                                  <table className="kv-table">
                                    <thead>
                                      <tr className="kv-thead-Row">
                                        <th>Mã thuốc</th>
                                        <th>Tên thuốc</th>
                                        <th>Số lô</th>
                                        <th>Hạn sử dụng</th>
                                        <th>Xử lý lô (Thuốc + Số lô)</th>
                                        <th className="text-right">
                                          Số lượng nhập
                                        </th>
                                        <th className="text-right">Đơn giá</th>
                                        <th className="text-right">
                                          Thành tiền
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {gr.items.map((it) => {
                                        const medInCatalog = medicines.find(
                                          (m) => m.id === it.medicineId
                                        );
                                        const sameNoBatch =
                                          medInCatalog?.batches.find(
                                            (b) =>
                                              b.batchNumber
                                                .trim()
                                                .toLowerCase() ===
                                              it.expectedBatchNumber
                                                .trim()
                                                .toLowerCase()
                                          );
                                        return (
                                          <tr key={it.id}>
                                            <td className="font-semibold text-[#086880] tabular-nums">
                                              TH
                                              {String(it.medicineId).padStart(
                                                4,
                                                "0"
                                              )}
                                            </td>
                                            <td className="font-semibold text-[#0f172a]">
                                              {it.medicine.name}{" "}
                                              <span className="text-[#64748b] font-normal">
                                                ({it.medicine.unit})
                                              </span>
                                            </td>
                                            <td className="tabular-nums font-medium">
                                              {it.expectedBatchNumber}
                                            </td>
                                            <td className="tabular-nums">
                                              {formatDateVn(
                                                it.expectedExpiryDate
                                              )}
                                            </td>
                                            <td>
                                              {gr.status === "HOAN_TAT" ? (
                                                <span className="kv-badge kv-badge-success tabular-nums">
                                                  Đã ghi nhận tồn lô (Hiện tồn:{" "}
                                                  {it.batch?.stockQuantity ??
                                                    sameNoBatch?.stockQuantity ??
                                                    it.quantity}
                                                  )
                                                </span>
                                              ) : sameNoBatch ? (
                                                <span className="kv-badge kv-badge-success tabular-nums">
                                                  Trùng số lô{" "}
                                                  {sameNoBatch.batchNumber} →
                                                  Cộng dồn (+{it.quantity})
                                                </span>
                                              ) : (
                                                <span className="kv-badge kv-badge-primary tabular-nums">
                                                  Số lô mới → Tạo lô mới (+
                                                  {it.quantity})
                                                </span>
                                              )}
                                            </td>
                                            <td className="text-right font-semibold text-[#0f172a] tabular-nums">
                                              {it.quantity.toLocaleString(
                                                "vi-VN"
                                              )}
                                            </td>
                                            <td className="text-right tabular-nums">
                                              {formatVnd(it.unitPrice)}
                                            </td>
                                            <td className="text-right font-semibold text-[#086880] tabular-nums">
                                              {formatVnd(it.lineTotal)}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                                  <Link
                                    href={`/goods-receipts/${gr.id}`}
                                    className="kv-btn kv-btn-outline"
                                  >
                                    <span>Mở chi tiết phiếu</span>
                                  </Link>

                                  {gr.status === "NHAP" && canManageReceipts && (
                                    <div className="flex flex-wrap items-center gap-2">
                                      {isManager ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleCancel(gr.id)}
                                            className="kv-btn kv-btn-danger"
                                          >
                                            <span>Từ chối / Hủy phiếu</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleConfirm(gr.id)}
                                            className="kv-btn kv-btn-primary"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              check_circle
                                            </span>
                                            <span>
                                              Xác nhận nhập kho
                                            </span>
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <span className="px-3 py-1.5 rounded-lg bg-[#fffbeb] border border-[#fde68a] text-[#b45309] text-[12px] font-medium">
                                            ⏳ Đang chờ Quản lý nhà thuốc phê duyệt để cộng tồn kho
                                          </span>
                                          <Link
                                            href={`/goods-receipts/${gr.id}`}
                                            className="kv-btn kv-btn-outline-primary"
                                          >
                                            <span>Chỉnh sửa phiếu đề xuất</span>
                                          </Link>
                                          <button
                                            type="button"
                                            onClick={() => handleCancel(gr.id)}
                                            className="kv-btn kv-btn-danger"
                                          >
                                            <span>Hủy phiếu đề xuất</span>
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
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
        </section>
      </div>
    </div>
  );
}
