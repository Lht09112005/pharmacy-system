"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import Link from "next/link";
import {
  getMedicinesApi,
  getCustomersApi,
  createCustomerApi,
  getPharmacistsApi,
  getSalesApi,
  getSaleByIdApi,
  createSaleApi,
  updateSaleApi,
  confirmSaleApi,
  cancelSaleApi,
  getConfiguredNearExpiryDays,
  getStoredAuthUser,
  type MedicineRecord,
  type CustomerRecord,
  type PharmacistOptionRecord,
  type InvoiceRecord,
} from "@/lib/api-client";
import { notify } from "@/lib/notify";
import {
  getFallbackMedicineSvg,
  getSaleUnitOptions,
  DEFAULT_MEDICINE_VISUALS,
} from "@/lib/medicine-visuals";

type FilterTab = "ALL" | "NEAR_EXPIRY";

function formatVnd(amount: string | number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

function formatDateVn(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function normalizeSearchText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const idx = lowerText.indexOf(lowerQ);
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[#fef08a] text-[#0f172a] rounded px-0.5 font-bold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export interface CartLine {
  lineId: string;
  medicineId: number;
  mode: "PRESCRIBED" | "RETAIL";
  saleUnitLabel: string;
  multiplier: number;
  displayQty: number;
  days: number;
  timesPerDay: number;
  dosePerTime: number;
  doseUnit: string;
  timing: string;
  retailNote: string;
}

const DOSE_UNIT_OPTIONS = ["viên", "gói", "ml", "giọt", "ống", "lần"];

function isContainerUnit(unit: string): boolean {
  const norm = (unit || "").trim().toLowerCase();
  return ["lọ", "chai", "hộp", "tuýp", "bình", "vỉ", "túi", "cây"].includes(
    norm
  );
}

function inferDefaultDoseUnit(med?: {
  unit?: string;
  dosageForm?: string | null;
  name?: string;
}): string {
  const unit = (med?.unit || "viên").trim();
  if (!isContainerUnit(unit)) {
    return unit.toLowerCase();
  }
  const text = `${med?.dosageForm ?? ""} ${med?.name ?? ""}`.toLowerCase();
  if (/siro|hỗn dịch|dung dịch uống|ống uống/.test(text)) return "ml";
  if (/nhỏ mắt|nhỏ mũi|nhỏ tai|xịt/.test(text)) return "giọt";
  if (/kem|mỡ|gel|bôi/.test(text)) return "lần";
  if (/bột|cốm/.test(text)) return "gói";
  return "viên";
}

const TIMING_OPTIONS = [
  "Sau ăn",
  "Trước ăn 30 phút",
  "Sau ăn / Khi sốt",
  "Sáng - Tối sau ăn",
  "Pha 200ml nước ấm",
];

const QUICK_DOSE_PRESETS = [
  { label: "Sáng 1 - Tối 1", timesPerDay: 2, dosePerTime: 1 },
  { label: "Sáng 1 - Trưa 1 - Tối 1", timesPerDay: 3, dosePerTime: 1 },
  { label: "Ngày 1 lần", timesPerDay: 1, dosePerTime: 1 },
  { label: "Ngày 2 lần × 2", timesPerDay: 2, dosePerTime: 2 },
];

function createDefaultCartLine(
  med: {
    id: number;
    name?: string;
    unit: string;
    dosageForm?: string | null;
    packagingSpec?: string | null;
  },
  mode: "PRESCRIBED" | "RETAIL",
  preferredUnitLabel?: string
): CartLine {
  const doseUnit = inferDefaultDoseUnit(med);
  const container = isContainerUnit(med.unit);
  const unitOptions = getSaleUnitOptions(med);

  let chosenOption = unitOptions[0];
  if (preferredUnitLabel) {
    const found = unitOptions.find(
      (u) => u.unitLabel.toLowerCase() === preferredUnitLabel.toLowerCase()
    );
    if (found) chosenOption = found;
  } else if (mode === "RETAIL") {
    const blisterOpt = unitOptions.find((u) => u.unitLabel === "Vỉ");
    if (blisterOpt) chosenOption = blisterOpt;
  }

  const timesPerDay = med.id === 4 ? 1 : 2;
  const dosePerTime = container ? 2 : 1;
  const days = med.id === 2 ? 7 : 3;
  const timing =
    med.id === 4
      ? "Trước ăn 30 phút"
      : med.id === 1 || med.id === 3
        ? "Sau ăn / Khi sốt"
        : "Sau ăn";

  const displayQty =
    mode === "RETAIL"
      ? 1
      : container
        ? 1
        : days * timesPerDay * dosePerTime;

  return {
    lineId:
      mode === "PRESCRIBED"
        ? `rx-${med.id}`
        : `retail-${med.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    medicineId: med.id,
    mode,
    saleUnitLabel: mode === "PRESCRIBED" ? med.unit : chosenOption.unitLabel,
    multiplier: mode === "PRESCRIBED" ? 1 : chosenOption.multiplier,
    displayQty,
    days,
    timesPerDay,
    dosePerTime,
    doseUnit,
    timing,
    retailNote: "Dùng theo hướng dẫn trên bao bì hoặc khi cần",
  };
}

function formatLineSummary(line: CartLine, baseUnit: string): string {
  const baseQty = line.displayQty * line.multiplier;
  if (line.mode === "RETAIL") {
    if (line.multiplier > 1) {
      return `Mua lẻ: ${line.displayQty} ${line.saleUnitLabel} (Quy đổi ${baseQty} ${baseUnit}) — ${line.retailNote}`;
    }
    return `Mua lẻ: ${line.displayQty} ${baseUnit} — ${line.retailNote}`;
  }
  const unitLabel = line.doseUnit || inferDefaultDoseUnit({ unit: baseUnit });
  const dailyTotal = line.timesPerDay * line.dosePerTime;
  return `Ngày uống ${line.timesPerDay} lần, mỗi lần ${line.dosePerTime} ${unitLabel} (${dailyTotal} ${unitLabel}/ngày • ${line.timing}) — Dùng trong ${line.days} ngày`;
}

function extractMedicineNoteSegment(
  consultationNote: string | null | undefined,
  medName: string
): string | null {
  if (!consultationNote) return null;
  const parts = consultationNote
    .split("|")
    .map((p) => p.trim())
    .filter(Boolean);
  const lowerName = medName.toLowerCase();
  for (const part of parts) {
    if (part.toLowerCase().startsWith(`${lowerName}:`)) {
      return part.slice(medName.length + 1).trim();
    }
  }
  return null;
}

function extractExtraAdviceFromDraft(inv: InvoiceRecord): string {
  const note = inv.consultationNote?.trim();
  if (!note) return "";
  const medNames = inv.items.map((i) => i.medicine.name.toLowerCase());
  const extraParts = note
    .split("|")
    .map((p) => p.trim())
    .filter((part) => {
      if (!part) return false;
      const lower = part.toLowerCase();
      return !medNames.some((name) => lower.startsWith(`${name}:`));
    });
  return extraParts.join(" | ");
}

function buildCartLinesFromDraft(
  inv: InvoiceRecord,
  catalogList: MedicineRecord[]
): CartLine[] {
  const rxItemMap = new Map<number, string | null>();
  for (const ri of inv.prescription?.items ?? []) {
    if (ri.medicineId !== null) {
      rxItemMap.set(ri.medicineId, ri.instruction ?? null);
    }
  }

  const loadedLines: CartLine[] = [];
  for (const it of inv.items) {
    const med = catalogList.find((m) => m.id === it.medicineId);
    if (!med) continue;

    const hasRxEntry = rxItemMap.has(med.id);
    const rawNote =
      rxItemMap.get(med.id) ??
      extractMedicineNoteSegment(inv.consultationNote, med.name) ??
      "";
    const isPrescribedMode =
      hasRxEntry ||
      (!rawNote.startsWith("Mua lẻ:") && med.requiresPrescription);

    const baseLine = createDefaultCartLine(
      med,
      isPrescribedMode ? "PRESCRIBED" : "RETAIL",
      med.unit
    );

    let saleUnitLabel = med.unit;
    let multiplier = 1;
    let displayQty = it.quantity;
    let days = baseLine.days;
    let timesPerDay = baseLine.timesPerDay;
    let dosePerTime = baseLine.dosePerTime;
    let doseUnit = baseLine.doseUnit;
    let timing = baseLine.timing;

    if (isPrescribedMode) {
      const doseMatch = rawNote.match(
        /Ngày uống\s+(\d+)\s+lần,\s*mỗi lần\s+(\d+)\s+([^\s(]+)\s*\([^•]*•\s*([^)]+)\)\s*—\s*Dùng trong\s+(\d+)\s+ngày/i
      );
      if (doseMatch) {
        timesPerDay = Math.max(1, Number(doseMatch[1]));
        dosePerTime = Math.max(1, Number(doseMatch[2]));
        doseUnit = doseMatch[3].trim();
        timing = doseMatch[4].trim();
        days = Math.max(1, Number(doseMatch[5]));
      }
    } else {
      const retailPackMatch = rawNote.match(
        /Mua lẻ:\s*(\d+)\s+([^\s(]+)\s*\(Quy đổi/i
      );
      if (retailPackMatch) {
        const parsedDisplay = Number(retailPackMatch[1]);
        const parsedLabel = retailPackMatch[2].trim();
        const unitOpt = getSaleUnitOptions(med).find(
          (u) => u.unitLabel.toLowerCase() === parsedLabel.toLowerCase()
        );
        if (
          unitOpt &&
          parsedDisplay > 0 &&
          parsedDisplay * unitOpt.multiplier === it.quantity
        ) {
          saleUnitLabel = unitOpt.unitLabel;
          multiplier = unitOpt.multiplier;
          displayQty = parsedDisplay;
        }
      }
    }

    loadedLines.push({
      ...baseLine,
      lineId: `draft-${inv.id}-${it.medicineId}`,
      saleUnitLabel,
      multiplier,
      displayQty,
      days,
      timesPerDay,
      dosePerTime,
      doseUnit,
      timing,
    });
  }
  return loadedLines;
}

export default function SalesPosPage() {
  const [catalog, setCatalog] = useState<MedicineRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [pharmacists, setPharmacists] = useState<PharmacistOptionRecord[]>([]);
  const [heldDrafts, setHeldDrafts] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [nearExpiryDays, setNearExpiryDays] = useState<number>(60);

  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);
  const [highlightedSuggestionIdx, setHighlightedSuggestionIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [selectedBatchIndex, setSelectedBatchIndex] = useState<
    Record<number, number>
  >({});

  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null);
  const [extraAdviceNote, setExtraAdviceNote] = useState("");

  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
    null
  );
  const [customerSearch, setCustomerSearch] = useState("");
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  const [sellerStaffId, setSellerStaffId] = useState<number>(0);
  const [staffFullName, setStaffFullName] = useState("Dược sĩ bán thuốc");
  const [prescribingPharmacistId, setPrescribingPharmacistId] = useState<
    number | null
  >(null);

  // Modal Xác nhận thu tiền (Payment Confirmation)
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [cashReceivedInput, setCashReceivedInput] = useState("");

  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const initialParamsProcessedRef = useRef(false);
  const hasLoadedPosOnceRef = useRef(false);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4200);
  }, []);

  const loadPosData = useCallback(async (silent = false) => {
    if (!silent && !hasLoadedPosOnceRef.current) {
      setLoading(true);
    }
    try {
      const [medRes, custRes, pharmRes, draftRes] = await Promise.all([
        getMedicinesApi(undefined, true),
        getCustomersApi(),
        getPharmacistsApi().catch(() => ({
          data: [] as PharmacistOptionRecord[],
        })),
        getSalesApi("NHAP").catch(() => ({
          data: [] as InvoiceRecord[],
        })),
      ]);
      setCatalog(medRes.data);
      setCustomers(custRes.data);
      setPharmacists(pharmRes.data);
      setHeldDrafts(draftRes.data);
      hasLoadedPosOnceRef.current = true;
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  const applyDraftToPos = useCallback(
    (inv: InvoiceRecord, catalogList: MedicineRecord[]) => {
      setEditingDraftId(inv.id);
      setSelectedCustomerId(inv.customerId ?? null);
      setCustomerSearch("");
      setShowCustomerDropdown(false);
      if (inv.prescribingPharmacist?.id) {
        setPrescribingPharmacistId(inv.prescribingPharmacist.id);
      } else if (inv.prescription?.reviewedByStaffId) {
        setPrescribingPharmacistId(inv.prescription.reviewedByStaffId);
      } else {
        setPrescribingPharmacistId(sellerStaffId > 0 ? sellerStaffId : null);
      }
      setQtyDrafts({});
      setExtraAdviceNote(extractExtraAdviceFromDraft(inv));
      setCartLines(buildCartLinesFromDraft(inv, catalogList));
    },
    [sellerStaffId]
  );

  const resetCartForNewCustomer = useCallback(() => {
    setEditingDraftId(null);
    setCartLines([]);
    setQtyDrafts({});
    setSelectedCustomerId(null);
    setCustomerSearch("");
    setShowCustomerDropdown(false);
    setExtraAdviceNote("");
    setPrescribingPharmacistId(sellerStaffId > 0 ? sellerStaffId : null);
  }, [sellerStaffId]);

  useEffect(() => {
    void loadPosData(false);
    setNearExpiryDays(getConfiguredNearExpiryDays());
    const user = getStoredAuthUser();
    if (user?.fullName) {
      setStaffFullName(user.fullName);
    }
    if (user?.staffId) {
      setSellerStaffId(user.staffId);
      setPrescribingPharmacistId((prev) => prev ?? user.staffId);
    }
    const syncNear = () => setNearExpiryDays(getConfiguredNearExpiryDays());
    const handleSilentSync = () => void loadPosData(true);
    window.addEventListener("pharmacy-db-updated", handleSilentSync);
    window.addEventListener("pharmacy-settings-updated", syncNear);
    return () => {
      window.removeEventListener("pharmacy-db-updated", handleSilentSync);
      window.removeEventListener("pharmacy-settings-updated", syncNear);
    };
  }, [loadPosData]);

  // Support URL query params (?draftId=, ?customerId=, ?addMedId=&mode=&unit=)
  useEffect(() => {
    if (
      initialParamsProcessedRef.current ||
      catalog.length === 0 ||
      typeof window === "undefined"
    ) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const draftIdParam = params.get("draftId");
    const customerIdParam = params.get("customerId");
    const addMedIdParam = params.get("addMedId");
    const modeParam = params.get("mode") as "PRESCRIBED" | "RETAIL" | null;
    const unitParam = params.get("unit");

    if (draftIdParam) {
      const dId = Number(draftIdParam);
      if (Number.isFinite(dId) && dId > 0) {
        initialParamsProcessedRef.current = true;
        void getSaleByIdApi(dId)
          .then((res) => {
            const inv = res.data;
            if (inv.status !== "NHAP") {
              showToast(
                "error",
                `Hóa đơn HĐ-${String(inv.id).padStart(4, "0")} không còn ở trạng thái đơn nháp.`
              );
              return;
            }
            applyDraftToPos(inv, catalog);
            showToast(
              "success",
              `Đã mở đơn chờ HĐ-${String(inv.id).padStart(4, "0")} để tiếp tục thanh toán.`
            );
          })
          .catch(() => {
            showToast("error", "Không thể tải đơn nháp cần thanh toán.");
          });
        return;
      }
    }

    if (customerIdParam) {
      const cid = Number(customerIdParam);
      if (Number.isFinite(cid) && cid > 0) {
        setSelectedCustomerId(cid);
      }
    }

    if (addMedIdParam) {
      const medId = Number(addMedIdParam);
      const foundMed = catalog.find((m) => m.id === medId);
      if (foundMed && foundMed.sellableStock > 0) {
        initialParamsProcessedRef.current = true;
        const line = createDefaultCartLine(
          foundMed,
          modeParam === "RETAIL" ? "RETAIL" : "PRESCRIBED",
          unitParam || undefined
        );
        setCartLines([line]);
        return;
      }
    }

    initialParamsProcessedRef.current = true;
  }, [catalog, showToast]);

  const filteredCatalog = useMemo(() => {
    const qNorm = normalizeSearchText(searchQuery);
    return catalog.filter((med) => {
      const matchesSearch =
        !qNorm ||
        normalizeSearchText(med.name).includes(qNorm) ||
        normalizeSearchText(med.activeIngredient).includes(qNorm) ||
        normalizeSearchText(med.dosage).includes(qNorm) ||
        med.batches.some((b) =>
          normalizeSearchText(b.batchNumber).includes(qNorm)
        );

      if (!matchesSearch) return false;
      if (activeTab === "NEAR_EXPIRY") {
        return med.batches.some(
          (b) =>
            !b.isExpired &&
            b.stockQuantity > 0 &&
            b.daysUntilExpiry <= nearExpiryDays
        );
      }
      return true;
    });
  }, [catalog, searchQuery, activeTab, nearExpiryDays]);

  const searchSuggestions = useMemo(() => {
    const qNorm = normalizeSearchText(searchQuery);
    if (!qNorm) return [];

    const scored: Array<{ med: MedicineRecord; score: number }> = [];
    for (const med of catalog) {
      const nameNorm = normalizeSearchText(med.name);
      const ingredientNorm = normalizeSearchText(med.activeIngredient);
      const dosageNorm = normalizeSearchText(med.dosage);
      const batchMatch = med.batches.some((b) =>
        normalizeSearchText(b.batchNumber).includes(qNorm)
      );

      let score = -1;
      if (nameNorm.startsWith(qNorm)) score = 0;
      else if (nameNorm.includes(qNorm)) score = 1;
      else if (ingredientNorm.startsWith(qNorm)) score = 2;
      else if (ingredientNorm.includes(qNorm)) score = 3;
      else if (dosageNorm.includes(qNorm) || batchMatch) score = 4;

      if (score >= 0) {
        scored.push({ med, score });
      }
    }

    scored.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.med.name.localeCompare(b.med.name, "vi");
    });

    return scored.slice(0, 8).map((item) => item.med);
  }, [catalog, searchQuery]);

  useEffect(() => {
    setHighlightedSuggestionIdx(0);
  }, [searchQuery]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setShowSearchSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Tổng số lượng từng thuốc đang được tạm giữ ở các Đơn chờ (NHAP) của khách khác
  // (Trừ đơn chờ đang mở hiện tại editingDraftId để khách quay lại vẫn lấy đủ số lượng đã giữ của mình)
  const heldInOtherDraftsByMedId = useMemo(() => {
    const map = new Map<number, number>();
    for (const draft of heldDrafts) {
      if (draft.id === editingDraftId) continue;
      for (const item of draft.items ?? []) {
        map.set(
          item.medicineId,
          (map.get(item.medicineId) ?? 0) + Number(item.quantity || 0)
        );
      }
    }
    return map;
  }, [heldDrafts, editingDraftId]);

  const getHeldInOtherDrafts = useCallback(
    (medicineId: number): number => {
      return heldInOtherDraftsByMedId.get(medicineId) ?? 0;
    },
    [heldInOtherDraftsByMedId]
  );

  const getEffectiveSellableStock = useCallback(
    (med: MedicineRecord): number => {
      return Math.max(0, med.sellableStock - getHeldInOtherDrafts(med.id));
    },
    [getHeldInOtherDrafts]
  );

  const cartDetails = useMemo(() => {
    const batchUsedMap: Record<number, number> = {};

    // Khấu trừ tạm thời số lượng đang giữ ở các Đơn chờ khác theo đúng thứ tự FEFO
    for (const [medId, heldQty] of heldInOtherDraftsByMedId.entries()) {
      if (heldQty <= 0) continue;
      const med = catalog.find((m) => m.id === medId);
      if (!med) continue;
      const sellableBatches = med.batches.filter(
        (b) => !b.isExpired && !b.isStopSaleLocked && b.stockQuantity > 0
      );
      let remHeld = heldQty;
      for (const b of sellableBatches) {
        if (remHeld <= 0) break;
        const alreadyUsed = batchUsedMap[b.id] ?? 0;
        const availInBatch = Math.max(0, b.stockQuantity - alreadyUsed);
        if (availInBatch <= 0) continue;
        const take = Math.min(availInBatch, remHeld);
        batchUsedMap[b.id] = alreadyUsed + take;
        remHeld -= take;
      }
    }

    return cartLines
      .map((line) => {
        const med = catalog.find((m) => m.id === line.medicineId);
        if (!med) return null;

        const baseQuantity = Math.max(1, line.displayQty * line.multiplier);
        const stopSaleDays = med.stopSaleThresholdDays ?? 30;
        const requiredDays =
          line.mode === "PRESCRIBED" && line.days > 0
            ? Math.max(stopSaleDays + 1, line.days + 7)
            : stopSaleDays + 1;
        const sellableBatches = med.batches.filter(
          (b) =>
            !b.isExpired &&
            !b.isStopSaleLocked &&
            b.daysUntilExpiry >= requiredDays &&
            b.stockQuantity > 0
        );

        let remaining = baseQuantity;
        const allocations: Array<{
          batchId: number;
          batchNumber: string;
          expiryDate: string;
          daysUntilExpiry: number;
          quantity: number;
        }> = [];

        for (const b of sellableBatches) {
          if (remaining <= 0) break;
          const alreadyUsed = batchUsedMap[b.id] ?? 0;
          const availInBatch = Math.max(0, b.stockQuantity - alreadyUsed);
          if (availInBatch <= 0) continue;

          const take = Math.min(availInBatch, remaining);
          allocations.push({
            batchId: b.id,
            batchNumber: b.batchNumber,
            expiryDate: b.expiryDate,
            daysUntilExpiry: b.daysUntilExpiry,
            quantity: take,
          });
          batchUsedMap[b.id] = alreadyUsed + take;
          remaining -= take;
        }

        const baseUnitPrice = Number(med.price);
        const saleUnitPrice = baseUnitPrice * line.multiplier;
        const lineTotal = baseUnitPrice * baseQuantity;
        const unitOptions = getSaleUnitOptions(med);

        return {
          line,
          medicine: med,
          baseQuantity,
          baseUnitPrice,
          saleUnitPrice,
          lineTotal,
          allocations,
          insufficientStock: remaining > 0,
          unitOptions,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cartLines, catalog, heldInOtherDraftsByMedId]);

  const totalAmount = useMemo(
    () => cartDetails.reduce((s, d) => s + d.lineTotal, 0),
    [cartDetails]
  );

  const totalBaseUnits = useMemo(
    () => cartDetails.reduce((s, d) => s + d.baseQuantity, 0),
    [cartDetails]
  );

  const hasPrescribedOrRxItems = useMemo(
    () =>
      cartDetails.some(
        (d) =>
          d.line.mode === "PRESCRIBED" || d.medicine.requiresPrescription
      ),
    [cartDetails]
  );

  const hasRetailItems = useMemo(
    () => cartDetails.some((d) => d.line.mode === "RETAIL"),
    [cartDetails]
  );

  const effectivePharmacistId = sellerStaffId > 0 ? sellerStaffId : null;

  const aggregatedSaleItems = useMemo(() => {
    const map = new Map<
      number,
      { quantity: number; isPrescribed: boolean; instructions: string[] }
    >();
    for (const d of cartDetails) {
      const prev = map.get(d.medicine.id);
      const summary = formatLineSummary(d.line, d.medicine.unit);
      const isPrescribedLine =
        d.line.mode === "PRESCRIBED" || d.medicine.requiresPrescription;
      map.set(d.medicine.id, {
        quantity: (prev?.quantity ?? 0) + d.baseQuantity,
        isPrescribed: Boolean(prev?.isPrescribed || isPrescribedLine),
        instructions: [...(prev?.instructions ?? []), summary],
      });
    }
    return Array.from(map.entries()).map(([medicineId, val]) => ({
      medicineId,
      quantity: val.quantity,
      isPrescribed: val.isPrescribed,
      instruction: val.instructions.join(" · "),
    }));
  }, [cartDetails]);

  const consultationNote = useMemo(() => {
    if (cartDetails.length === 0) return "";
    const medNotes = cartDetails.map(
      (d) => `${d.medicine.name}: ${formatLineSummary(d.line, d.medicine.unit)}`
    );
    if (extraAdviceNote.trim()) {
      medNotes.push(extraAdviceNote.trim());
    }
    return medNotes.join(" | ");
  }, [cartDetails, extraAdviceNote]);

  function getUsedStockForMedicine(
    medicineId: number,
    excludeLineId?: string
  ): number {
    return cartLines
      .filter(
        (l) => l.medicineId === medicineId && l.lineId !== excludeLineId
      )
      .reduce((sum, l) => sum + l.displayQty * l.multiplier, 0);
  }

  function handleAddPrescribedLine(med: MedicineRecord) {
    const heldQty = getHeldInOtherDrafts(med.id);
    const effectiveSellable = getEffectiveSellableStock(med);
    if (effectiveSellable <= 0) {
      showToast(
        "error",
        heldQty > 0
          ? `Thuốc "${med.name}" hiện đã được giữ hết ở đơn chờ (${heldQty}/${med.sellableStock} ${med.unit}).`
          : `Thuốc "${med.name}" hiện đã hết hàng khả dụng.`
      );
      return;
    }
    const alreadyPrescribed = cartLines.some(
      (l) => l.medicineId === med.id && l.mode === "PRESCRIBED"
    );
    if (alreadyPrescribed) {
      showToast(
        "error",
        `Thuốc "${med.name}" đã có dòng tính liều. Nếu mua lẻ thêm Vỉ/Hộp, vui lòng bấm "+ Mua lẻ".`
      );
      return;
    }

    const usedByRetail = getUsedStockForMedicine(med.id);
    const remainingStock = effectiveSellable - usedByRetail;
    if (remainingStock <= 0) {
      showToast(
        "error",
        heldQty > 0
          ? `Số lượng "${med.name}" có thể bán (${effectiveSellable} ${med.unit}, đang giữ ${heldQty} ${med.unit} ở đơn chờ) đã được chọn hết.`
          : `Tồn kho khả dụng của "${med.name}" (${med.sellableStock} ${med.unit}) đã được chọn hết.`
      );
      return;
    }

    const newLine = createDefaultCartLine(med, "PRESCRIBED");
    if (newLine.displayQty * newLine.multiplier > remainingStock) {
      newLine.displayQty = Math.max(1, remainingStock);
    }

    setCartLines((prev) => [...prev, newLine]);
  }

  function handleSelectMedicineSuggestion(med: MedicineRecord) {
    const alreadyInCart = cartLines.some((l) => l.medicineId === med.id);
    if (alreadyInCart) {
      showToast(
        "success",
        `"${med.name}" đã có trong giỏ hàng — bạn có thể chỉnh số lượng ở cột bên phải.`
      );
      setShowSearchSuggestions(false);
      return;
    }
    handleAddPrescribedLine(med);
    setSearchQuery("");
    setShowSearchSuggestions(false);
  }

  function handleCreateRetailLine(
    med: MedicineRecord,
    preferredUnitLabel?: string
  ) {
    const heldQty = getHeldInOtherDrafts(med.id);
    const effectiveSellable = getEffectiveSellableStock(med);
    if (effectiveSellable <= 0) {
      showToast(
        "error",
        heldQty > 0
          ? `Thuốc "${med.name}" hiện đã được giữ hết ở đơn chờ (${heldQty}/${med.sellableStock} ${med.unit}).`
          : `Thuốc "${med.name}" hiện đã hết hàng khả dụng.`
      );
      return;
    }
    const usedStock = getUsedStockForMedicine(med.id);
    const remainingStock = effectiveSellable - usedStock;
    if (remainingStock <= 0) {
      showToast(
        "error",
        heldQty > 0
          ? `Số lượng "${med.name}" có thể bán chỉ còn ${effectiveSellable} ${med.unit} (Tổng tồn ${med.sellableStock} ${med.unit}, đang tạm giữ ${heldQty} ${med.unit} ở đơn chờ).`
          : `Số lượng "${med.name}" còn lại trong kho không đủ để thêm dòng mới (Tối đa ${med.sellableStock} ${med.unit}).`
      );
      return;
    }

    const newLine = createDefaultCartLine(med, "RETAIL", preferredUnitLabel);
    if (newLine.displayQty * newLine.multiplier > remainingStock) {
      newLine.saleUnitLabel = med.unit;
      newLine.multiplier = 1;
      newLine.displayQty = Math.min(1, remainingStock);
    }

    setCartLines((prev) => [...prev, newLine]);
  }

  function handleRemoveLine(lineId: string) {
    setCartLines((prev) => prev.filter((l) => l.lineId !== lineId));
    setQtyDrafts((prev) => {
      const next = { ...prev };
      delete next[lineId];
      return next;
    });
  }

  function handleChangeSaleUnit(lineId: string, newUnitLabel: string) {
    const targetLine = cartLines.find((l) => l.lineId === lineId);
    if (!targetLine) return;
    const med = catalog.find((m) => m.id === targetLine.medicineId);
    if (!med) return;

    const options = getSaleUnitOptions(med);
    const chosen =
      options.find((o) => o.unitLabel === newUnitLabel) ?? options[0];

    const heldQty = getHeldInOtherDrafts(med.id);
    const effectiveSellable = getEffectiveSellableStock(med);
    const usedOther = getUsedStockForMedicine(med.id, lineId);
    const maxAvailBase = Math.max(1, effectiveSellable - usedOther);
    const maxDisplayQty = Math.floor(maxAvailBase / chosen.multiplier);

    if (maxDisplayQty < 1) {
      showToast(
        "error",
        heldQty > 0
          ? `Số lượng còn lại (${maxAvailBase} ${med.unit}, đang giữ ${heldQty} ${med.unit} ở đơn chờ) không đủ 1 ${chosen.displayLabel}.`
          : `Tồn kho còn lại (${maxAvailBase} ${med.unit}) không đủ 1 ${chosen.displayLabel}.`
      );
      return;
    }

    const nextDisplayQty = Math.min(targetLine.displayQty, maxDisplayQty);

    setQtyDrafts((prev) => {
      const next = { ...prev };
      delete next[lineId];
      return next;
    });

    setCartLines((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              saleUnitLabel: chosen.unitLabel,
              multiplier: chosen.multiplier,
              displayQty: Math.max(1, nextDisplayQty),
            }
          : l
      )
    );
  }

  function handleUpdateLineSchedule(
    lineId: string,
    patch: Partial<CartLine>
  ) {
    const targetLine = cartLines.find((l) => l.lineId === lineId);
    if (!targetLine) return;
    const med = catalog.find((m) => m.id === targetLine.medicineId);
    if (!med) return;

    const nextMode = patch.mode ?? targetLine.mode;
    const nextDays = Math.max(1, patch.days ?? targetLine.days);
    const nextTimes = Math.max(1, patch.timesPerDay ?? targetLine.timesPerDay);
    const nextDose = Math.max(1, patch.dosePerTime ?? targetLine.dosePerTime);
    const container = isContainerUnit(med.unit);

    const heldQty = getHeldInOtherDrafts(med.id);
    const effectiveSellable = getEffectiveSellableStock(med);
    const usedOther = getUsedStockForMedicine(med.id, lineId);
    const maxAvailBase = Math.max(1, effectiveSellable - usedOther);

    let nextSaleUnit = patch.saleUnitLabel ?? targetLine.saleUnitLabel;
    let nextMultiplier = patch.multiplier ?? targetLine.multiplier;
    let nextDisplayQty = patch.displayQty ?? targetLine.displayQty;

    if (nextMode === "PRESCRIBED") {
      nextSaleUnit = med.unit;
      nextMultiplier = 1;
      if (
        !container &&
        (patch.days !== undefined ||
          patch.timesPerDay !== undefined ||
          patch.dosePerTime !== undefined ||
          patch.mode === "PRESCRIBED")
      ) {
        const calcQty = nextDays * nextTimes * nextDose;
        if (calcQty > maxAvailBase) {
          showToast(
            "error",
            heldQty > 0
              ? `Thuốc "${med.name}" chỉ còn ${maxAvailBase} ${med.unit} có thể bán (Tổng tồn ${med.sellableStock} ${med.unit}, đang tạm giữ ${heldQty} ${med.unit} ở đơn chờ).`
              : `Tồn kho khả dụng của "${med.name}" chỉ còn tối đa ${maxAvailBase} ${med.unit}.`
          );
        }
        nextDisplayQty = Math.min(Math.max(1, calcQty), maxAvailBase);
      }
    }

    setQtyDrafts((prev) => {
      const next = { ...prev };
      delete next[lineId];
      return next;
    });

    setCartLines((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              ...patch,
              mode: nextMode,
              days: nextDays,
              timesPerDay: nextTimes,
              dosePerTime: nextDose,
              saleUnitLabel: nextSaleUnit,
              multiplier: nextMultiplier,
              displayQty: nextDisplayQty,
            }
          : l
      )
    );
  }

  function handleStepLineQty(lineId: string, delta: number) {
    const targetLine = cartLines.find((l) => l.lineId === lineId);
    if (!targetLine) return;
    const med = catalog.find((m) => m.id === targetLine.medicineId);
    if (!med) return;

    setQtyDrafts((prev) => {
      const next = { ...prev };
      delete next[lineId];
      return next;
    });

    const nextDisplayQty = targetLine.displayQty + delta;
    if (nextDisplayQty <= 0) {
      handleRemoveLine(lineId);
      return;
    }

    const heldQty = getHeldInOtherDrafts(med.id);
    const effectiveSellable = getEffectiveSellableStock(med);
    const usedOther = getUsedStockForMedicine(med.id, lineId);
    const maxAvailBase = Math.max(0, effectiveSellable - usedOther);
    const requestedBase = nextDisplayQty * targetLine.multiplier;

    if (requestedBase > maxAvailBase) {
      showToast(
        "error",
        heldQty > 0
          ? `Thuốc "${med.name}" chỉ còn ${maxAvailBase} ${med.unit} có thể bán (Tổng tồn ${med.sellableStock} ${med.unit}, đang tạm giữ ${heldQty} ${med.unit} ở đơn chờ).`
          : `Tồn kho khả dụng của "${med.name}" chỉ còn ${maxAvailBase} ${med.unit}.`
      );
      return;
    }

    const container = isContainerUnit(med.unit);
    const dailyTotal = Math.max(
      1,
      targetLine.timesPerDay * targetLine.dosePerTime
    );
    const nextDays =
      targetLine.mode === "PRESCRIBED" && !container
        ? Math.max(1, Math.ceil(nextDisplayQty / dailyTotal))
        : targetLine.days;

    setCartLines((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              displayQty: nextDisplayQty,
              days: nextDays,
            }
          : l
      )
    );
  }

  function handleDirectQtyInput(lineId: string, rawValue: string) {
    const targetLine = cartLines.find((l) => l.lineId === lineId);
    if (!targetLine) return;
    const med = catalog.find((m) => m.id === targetLine.medicineId);
    if (!med) return;

    const digitsOnly = rawValue.replace(/[^0-9]/g, "");
    setQtyDrafts((prev) => ({ ...prev, [lineId]: digitsOnly }));

    if (digitsOnly === "") return;
    const parsed = parseInt(digitsOnly, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    const heldQty = getHeldInOtherDrafts(med.id);
    const effectiveSellable = getEffectiveSellableStock(med);
    const usedOther = getUsedStockForMedicine(med.id, lineId);
    const maxAvailBase = Math.max(1, effectiveSellable - usedOther);
    const maxDisplay = Math.max(
      1,
      Math.floor(maxAvailBase / targetLine.multiplier)
    );

    let clamped = parsed;
    if (parsed > maxDisplay) {
      clamped = maxDisplay;
      showToast(
        "error",
        heldQty > 0
          ? `Thuốc "${med.name}" chỉ còn tối đa ${maxDisplay} ${targetLine.saleUnitLabel} (${maxAvailBase} ${med.unit}) có thể bán — đang tạm giữ ${heldQty} ${med.unit} ở đơn chờ.`
          : `Tồn kho tối đa còn lại là ${maxDisplay} ${targetLine.saleUnitLabel} (${maxAvailBase} ${med.unit}).`
      );
      setQtyDrafts((prev) => ({ ...prev, [lineId]: String(clamped) }));
    }

    const container = isContainerUnit(med.unit);
    const dailyTotal = Math.max(
      1,
      targetLine.timesPerDay * targetLine.dosePerTime
    );
    const nextDays =
      targetLine.mode === "PRESCRIBED" && !container
        ? Math.max(1, Math.ceil(clamped / dailyTotal))
        : targetLine.days;

    setCartLines((prev) =>
      prev.map((l) =>
        l.lineId === lineId
          ? {
              ...l,
              displayQty: clamped,
              days: nextDays,
            }
          : l
      )
    );
  }

  function handleDirectQtyBlur(lineId: string) {
    setQtyDrafts((prev) => {
      const next = { ...prev };
      delete next[lineId];
      return next;
    });
  }

  async function handleQuickCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!newCustomerName.trim()) return;
    try {
      const res = await createCustomerApi({
        fullName: newCustomerName.trim(),
        phone: newCustomerPhone.trim() || null,
      });
      await loadPosData();
      setSelectedCustomerId(res.data.id);
      setNewCustomerName("");
      setNewCustomerPhone("");
      setShowNewCustomer(false);
      showToast("success", `Đã lưu khách hàng ${res.data.fullName}.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể thêm khách hàng."
      );
    }
  }

  // Tạm giữ đơn chờ tại quầy (NHAP - chưa trừ tồn kho) và làm trống giỏ để tính ngay cho khách tiếp theo
  const handleSaveDraftOnly = useCallback(async () => {
    if (cartDetails.length === 0) {
      showToast("error", "Giỏ hàng đang trống, vui lòng chọn thuốc.");
      return;
    }
    if (cartDetails.some((d) => d.insufficientStock)) {
      showToast(
        "error",
        "Có mặt hàng vượt quá số lượng khả dụng còn lại (sau khi trừ đơn chờ). Vui lòng kiểm tra lại số lượng."
      );
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        customerId: selectedCustomerId,
        prescribingPharmacistId: hasPrescribedOrRxItems
          ? effectivePharmacistId
          : null,
        consultationNote: consultationNote || null,
        respectHeldStock: true,
        items: aggregatedSaleItems,
      };
      const res = editingDraftId
        ? await updateSaleApi(editingDraftId, payload)
        : await createSaleApi(payload);

      setHeldDrafts((prev) => [
        res.data,
        ...prev.filter((d) => d.id !== res.data.id),
      ]);
      resetCartForNewCustomer();
      if (typeof window !== "undefined" && window.location.search) {
        window.history.replaceState(null, "", "/sales");
      }
      void loadPosData(true);
      showToast(
        "success",
        `Đã tạm giữ HĐ-${String(res.data.id).padStart(4, "0")} trên thanh Đơn chờ! Sẵn sàng tính cho khách tiếp theo.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể tạm giữ đơn chờ."
      );
    } finally {
      setSubmitting(false);
    }
  }, [
    cartDetails,
    selectedCustomerId,
    hasPrescribedOrRxItems,
    effectivePharmacistId,
    consultationNote,
    aggregatedSaleItems,
    editingDraftId,
    resetCartForNewCustomer,
    loadPosData,
    showToast,
  ]);

  // Chuyển nhanh sang 1 đơn chờ khác ngay trên màn hình POS (tự động giữ đơn đang gõ dở nếu có)
  async function handleSelectHeldDraft(targetDraft: InvoiceRecord) {
    if (submitting || editingDraftId === targetDraft.id) return;
    setSubmitting(true);
    try {
      let autoParkedCode: string | null = null;
      if (cartDetails.length > 0) {
        const payload = {
          customerId: selectedCustomerId,
          prescribingPharmacistId: hasPrescribedOrRxItems
            ? effectivePharmacistId
            : null,
          consultationNote: consultationNote || null,
          respectHeldStock: true,
          items: aggregatedSaleItems,
        };
        if (editingDraftId !== null) {
          await updateSaleApi(editingDraftId, payload);
        } else {
          const created = await createSaleApi(payload);
          autoParkedCode = `HĐ-${String(created.data.id).padStart(4, "0")}`;
        }
      }

      const freshRes = await getSaleByIdApi(targetDraft.id);
      void loadPosData(true);
      if (freshRes.data.status !== "NHAP") {
        showToast(
          "error",
          `Đơn HĐ-${String(targetDraft.id).padStart(4, "0")} đã hoàn tất hoặc đã hủy.`
        );
        return;
      }
      applyDraftToPos(freshRes.data, catalog);
      if (typeof window !== "undefined" && window.location.search) {
        window.history.replaceState(null, "", "/sales");
      }
      showToast(
        "success",
        autoParkedCode
          ? `Đã tự động tạm giữ ${autoParkedCode} và mở đơn chờ HĐ-${String(targetDraft.id).padStart(4, "0")}.`
          : `Đã mở đơn chờ HĐ-${String(targetDraft.id).padStart(4, "0")} ngay tại quầy.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể chuyển sang đơn chờ."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Chuyển sang tab "+ Đơn khách mới" (nếu đang mở đơn chờ hoặc gõ dở thì tự động lưu tạm giữ trước)
  async function handleSwitchToNewOrder() {
    if (submitting) return;
    if (editingDraftId === null && cartDetails.length === 0) {
      searchInputRef.current?.focus();
      return;
    }
    if (cartDetails.length > 0) {
      await handleSaveDraftOnly();
      return;
    }
    resetCartForNewCustomer();
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", "/sales");
    }
  }

  // Hủy nhanh 1 đơn chờ ngay trên thanh tab POS
  async function handleQuickCancelHeldDraft(
    draft: InvoiceRecord,
    e: React.MouseEvent
  ) {
    e.stopPropagation();
    if (submitting) return;
    const custLabel = draft.customer?.fullName ?? "Khách vãng lai";
    const ok = await notify.confirm({
      title: `Hủy đơn chờ HĐ-${String(draft.id).padStart(4, "0")}`,
      message: `Hủy đơn chờ của "${custLabel}" (${formatVnd(draft.totalAmount)})? Tồn kho chưa bị trừ.`,
      confirmText: "Hủy đơn chờ",
      variant: "danger",
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      await cancelSaleApi(draft.id);
      setHeldDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      if (editingDraftId === draft.id) {
        resetCartForNewCustomer();
      }
      void loadPosData(true);
      showToast(
        "success",
        `Đã hủy đơn chờ HĐ-${String(draft.id).padStart(4, "0")}.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể hủy đơn chờ."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Mở Modal Xác nhận thu tiền trước khi khóa hóa đơn & trừ tồn FEFO
  const handleOpenPaymentModal = useCallback(() => {
    if (cartDetails.length === 0) {
      showToast("error", "Giỏ hàng đang trống, vui lòng chọn thuốc.");
      return;
    }
    if (cartDetails.some((d) => d.insufficientStock)) {
      showToast(
        "error",
        "Có mặt hàng vượt quá tồn kho khả dụng. Vui lòng kiểm tra lại số lượng."
      );
      return;
    }
    setCashReceivedInput(String(totalAmount));
    setShowPaymentModal(true);
  }, [cartDetails, totalAmount, showToast]);

  async function handleExecuteConfirmPayment(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const cashNum = Number(cashReceivedInput || 0);
    if (cashNum < totalAmount) {
      showToast(
        "error",
        `Tiền khách đưa (${formatVnd(cashNum)}) chưa đủ tổng thanh toán (${formatVnd(totalAmount)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      // Gộp Tạo + Khóa hóa đơn & Xuất kho FEFO trong 1 request duy nhất (confirmImmediately: true)
      // Không tạo đơn nháp trung gian, không bắn thông báo "Lưu đơn chờ" và phản hồi tức thì
      const payload = {
        customerId: selectedCustomerId,
        prescribingPharmacistId: hasPrescribedOrRxItems
          ? effectivePharmacistId
          : null,
        consultationNote: consultationNote || null,
        confirmImmediately: true,
        items: aggregatedSaleItems,
      };
      const confirmedRes = editingDraftId
        ? await updateSaleApi(editingDraftId, payload)
        : await createSaleApi(payload);

      // Cập nhật tức thì tồn kho trên RAM theo lô FEFO vừa phân bổ
      const batchDeductions = new Map<number, number>();
      for (const item of confirmedRes.data.items ?? []) {
        for (const alloc of item.allocations ?? []) {
          batchDeductions.set(
            alloc.batchId,
            (batchDeductions.get(alloc.batchId) ?? 0) + Number(alloc.quantity || 0)
          );
        }
      }
      if (batchDeductions.size > 0) {
        setCatalog((prev) =>
          prev.map((med) => {
            const updatedBatches = med.batches.map((b) => {
              const deduct = batchDeductions.get(b.id) ?? 0;
              if (deduct <= 0) return b;
              return {
                ...b,
                stockQuantity: Math.max(0, b.stockQuantity - deduct),
              };
            });
            const newSellable = updatedBatches
              .filter((b) => !b.isExpired && b.stockQuantity > 0)
              .reduce((sum, b) => sum + b.stockQuantity, 0);
            const newTotal = updatedBatches.reduce(
              (sum, b) => sum + b.stockQuantity,
              0
            );
            return {
              ...med,
              sellableStock: newSellable,
              totalStock: newTotal,
              isLowStock: newSellable <= med.warningThreshold,
              batches: updatedBatches,
            };
          })
        );
      }

      if (editingDraftId) {
        setHeldDrafts((prev) => prev.filter((d) => d.id !== editingDraftId));
      }

      setShowPaymentModal(false);
      resetCartForNewCustomer();
      if (typeof window !== "undefined" && window.location.search) {
        window.history.replaceState(null, "", "/sales");
      }
      void loadPosData(true);
      showToast(
        "success",
        `Đã thu tiền & xuất kho FEFO hóa đơn HĐ-${String(confirmedRes.data.id).padStart(4, "0")} (${formatVnd(confirmedRes.data.totalAmount)})!`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể hoàn tất hóa đơn."
      );
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F8") {
        e.preventDefault();
        if (!submitting && cartDetails.length > 0 && !showPaymentModal) {
          void handleSaveDraftOnly();
        }
      } else if (e.key === "F9") {
        e.preventDefault();
        if (!submitting && cartDetails.length > 0 && !showPaymentModal) {
          handleOpenPaymentModal();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    submitting,
    cartDetails.length,
    showPaymentModal,
    handleSaveDraftOnly,
    handleOpenPaymentModal,
  ]);

  const nearExpiryCount = useMemo(
    () =>
      catalog.filter((m) =>
        m.batches.some(
          (b) =>
            !b.isExpired &&
            b.stockQuantity > 0 &&
            b.daysUntilExpiry <= nearExpiryDays
        )
      ).length,
    [catalog, nearExpiryDays]
  );

  const cashReceivedNumber = Number(cashReceivedInput || 0);
  const changeAmount = cashReceivedNumber - totalAmount;

  return (
    <div className="kv-page">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-ambient border flex items-center gap-2 text-[13px] font-medium ${
            toastMessage.type === "success"
              ? "bg-[#0f172a] text-white border-[#1e293b]"
              : "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]"
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            {toastMessage.type === "success" ? "check_circle" : "error"}
          </span>
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="kv-header-actions">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <h1 className="kv-heading-page">Quầy Bán thuốc</h1>
          {editingDraftId && (
            <span className="kv-badge kv-badge-warning font-semibold">
              Đang mở Đơn nháp HĐ-{String(editingDraftId).padStart(4, "0")}
            </span>
          )}

          <div
            ref={searchContainerRef}
            className="relative flex-1 max-w-[460px] flex items-center"
          >
            <span className="material-symbols-outlined absolute left-3 text-[#64748b] text-[18px] pointer-events-none">
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => {
                if (searchQuery.trim().length > 0) {
                  setShowSearchSuggestions(true);
                }
              }}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                setShowSearchSuggestions(val.trim().length > 0);
              }}
              onKeyDown={(e) => {
                if (!showSearchSuggestions || searchSuggestions.length === 0) {
                  if (e.key === "Escape") {
                    setShowSearchSuggestions(false);
                  }
                  return;
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setHighlightedSuggestionIdx((prev) =>
                    prev + 1 < searchSuggestions.length ? prev + 1 : 0
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setHighlightedSuggestionIdx((prev) =>
                    prev - 1 >= 0 ? prev - 1 : searchSuggestions.length - 1
                  );
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const chosen = searchSuggestions[highlightedSuggestionIdx];
                  if (chosen) {
                    handleSelectMedicineSuggestion(chosen);
                  }
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setShowSearchSuggestions(false);
                }
              }}
              placeholder="Tìm tên thuốc, hoạt chất hoặc số lô (F2)..."
              aria-autocomplete="list"
              aria-expanded={
                showSearchSuggestions && searchQuery.trim().length > 0
              }
              className="input-standard w-full pl-9 pr-9 h-[36px]"
            />
            {searchQuery && (
              <div className="absolute right-2.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setShowSearchSuggestions(false);
                    searchInputRef.current?.focus();
                  }}
                  className="w-5 h-5 rounded-full text-[#64748b] hover:text-[#0f172a] flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    close
                  </span>
                </button>
              </div>
            )}

            {showSearchSuggestions && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-[#cbd5e1] bg-white shadow-xl max-h-[380px] overflow-y-auto z-40">
                <div className="px-3 py-1.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between text-[11.5px] text-[#64748b]">
                  <span>
                    Gợi ý thuốc ({searchSuggestions.length}) · Nhấn ↑/↓ và Enter
                    để chọn nhanh
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSearchSuggestions(false)}
                    className="text-[#086880] font-semibold hover:underline cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>

                {searchSuggestions.length === 0 ? (
                  <div className="px-4 py-6 text-center text-[12.5px] text-[#64748b]">
                    Không tìm thấy thuốc nào khớp với &ldquo;{searchQuery.trim()}
                    &rdquo;.
                  </div>
                ) : (
                  <ul role="listbox" className="divide-y divide-[#f1f5f9]">
                    {searchSuggestions.map((med, idx) => {
                      const effectiveSellable = getEffectiveSellableStock(med);
                      const inCartQty = getUsedStockForMedicine(med.id);
                      const isHighlighted = idx === highlightedSuggestionIdx;
                      const outOfStock = effectiveSellable <= 0;

                      return (
                        <li key={med.id} role="option" aria-selected={isHighlighted}>
                          <button
                            type="button"
                            onMouseEnter={() => setHighlightedSuggestionIdx(idx)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectMedicineSuggestion(med);
                            }}
                            className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              isHighlighted ? "bg-[#e8f6f8]" : "hover:bg-[#f8fafc]"
                            } ${outOfStock ? "opacity-65" : ""}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <img
                                src={getFallbackMedicineSvg(med)}
                                alt={med.name}
                                className="w-8 h-8 rounded-md border border-[#e2e8f0] object-contain shrink-0 bg-white p-0.5"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[13px] font-semibold text-[#0f172a] truncate">
                                    {renderHighlightedText(med.name, searchQuery)}
                                  </span>
                                  {med.requiresPrescription ? (
                                    <span className="kv-badge kv-badge-warning !text-[10px] !px-1.5 !py-0">
                                      Kê đơn
                                    </span>
                                  ) : (
                                    <span className="kv-badge kv-badge-gray !text-[10px] !px-1.5 !py-0">
                                      Không kê đơn
                                    </span>
                                  )}
                                  {inCartQty > 0 && (
                                    <span className="kv-badge kv-badge-primary !text-[10px] !px-1.5 !py-0 tabular-nums">
                                      Trong giỏ: {inCartQty} {med.unit}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11.5px] text-[#64748b] truncate mt-0.5">
                                  {[med.activeIngredient, med.dosage]
                                    .filter(Boolean)
                                    .map((part, pIdx) => (
                                      <React.Fragment key={pIdx}>
                                        {pIdx > 0 && " · "}
                                        {renderHighlightedText(
                                          String(part),
                                          searchQuery
                                        )}
                                      </React.Fragment>
                                    ))}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[12.5px] font-bold text-[#086880] tabular-nums">
                                {formatVnd(med.price)}/{med.unit}
                              </div>
                              <div
                                className={`text-[11px] font-medium tabular-nums ${
                                  outOfStock
                                    ? "text-[#dc2626]"
                                    : effectiveSellable <= med.warningThreshold
                                      ? "text-[#d97706]"
                                      : "text-[#475569]"
                                }`}
                              >
                                {outOfStock
                                  ? "Hết hàng"
                                  : `Còn ${effectiveSellable} ${med.unit}`}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/invoices" className="kv-btn kv-btn-outline">
            <span className="material-symbols-outlined text-[16px]">
              receipt_long
            </span>
            <span>Hóa đơn &amp; Đơn nháp</span>
          </Link>
        </div>
      </div>

      {/* BALANCED 12-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE (5 COLS): MEDICINE CATALOG PICKER */}
        <section className="lg:col-span-5 bg-white border border-[#e2e8f0] rounded-xl shadow-whisper overflow-hidden flex flex-col">
          <div className="px-4 py-3 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between gap-2">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#f1f5f9] border border-[#e2e8f0]">
              {[
                {
                  id: "ALL" as const,
                  label: "Tất cả thuốc",
                  count: catalog.length,
                },
                {
                  id: "NEAR_EXPIRY" as const,
                  label: `Cận hạn (≤${nearExpiryDays}N)`,
                  count: nearExpiryCount,
                },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1 rounded-md inline-flex items-center gap-1.5 text-[12.5px] transition-all cursor-pointer ${
                      active
                        ? "bg-white text-[#0f172a] font-semibold shadow-whisper"
                        : "text-[#64748b] font-medium hover:text-[#0f172a]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[11px] text-[#94a3b8] tabular-nums">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th>Tên thuốc &amp; Phân loại</th>
                  <th className="text-right">Còn</th>
                  <th className="text-right">Đơn giá</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-12 text-center text-[#64748b]"
                    >
                      Đang tải danh mục thuốc...
                    </td>
                  </tr>
                ) : filteredCatalog.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-12 text-center text-[#64748b]"
                    >
                      Không tìm thấy thuốc phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredCatalog.map((med) => {
                    const sellableBatches = med.batches.filter(
                      (b) => !b.isExpired && b.stockQuantity > 0
                    );
                    const idx =
                      (selectedBatchIndex[med.id] ?? 0) %
                      Math.max(1, sellableBatches.length);
                    const activeBatch = sellableBatches[idx];
                    const isNearExpiry =
                      activeBatch &&
                      activeBatch.daysUntilExpiry <= nearExpiryDays;

                    const prescribedLine = cartLines.find(
                      (l) => l.medicineId === med.id && l.mode === "PRESCRIBED"
                    );
                    const retailLines = cartLines.filter(
                      (l) => l.medicineId === med.id && l.mode === "RETAIL"
                    );
                    const totalSelectedBase = getUsedStockForMedicine(med.id);
                    const heldQty = getHeldInOtherDrafts(med.id);
                    const effectiveSellable = getEffectiveSellableStock(med);
                    const unitOptions = getSaleUnitOptions(med);
                    const blisterOpt = unitOptions.find(
                      (u) => u.unitLabel === "Vỉ"
                    );
                    const packSpec =
                      med.packagingSpec ??
                      DEFAULT_MEDICINE_VISUALS[med.id]?.packagingSpec;

                    return (
                      <tr
                        key={med.id}
                        onClick={() => {
                          if (!prescribedLine) {
                            handleAddPrescribedLine(med);
                          }
                        }}
                        className={`kv-data-row ${
                          prescribedLine || retailLines.length > 0
                            ? "bg-[#f8fafc]"
                            : ""
                        }`}
                      >
                        <td>
                          <div className="flex items-start gap-2.5">
                            <img
                              src={getFallbackMedicineSvg(med)}
                              alt={med.name}
                              className="w-10 h-10 rounded-lg border border-[#e2e8f0] object-contain shrink-0 bg-white p-0.5 mt-0.5"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-[13.5px] text-[#0f172a]">
                                  {med.name}
                                </span>
                                {med.requiresPrescription ? (
                                  <span className="kv-badge kv-badge-warning !text-[10px] !px-1.5 !py-0">
                                    Kê đơn
                                  </span>
                                ) : (
                                  <span className="kv-badge kv-badge-gray !text-[10px] !px-1.5 !py-0">
                                    Không kê đơn
                                  </span>
                                )}
                                {totalSelectedBase > 0 && (
                                  <span className="kv-badge kv-badge-primary tabular-nums">
                                    Trong giỏ: {totalSelectedBase} {med.unit}
                                  </span>
                                )}
                                {heldQty > 0 && (
                                  <span className="kv-badge kv-badge-warning !text-[10.5px] !px-1.5 !py-0 tabular-nums">
                                    Đơn chờ giữ: {heldQty} {med.unit}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11.5px] text-[#64748b] mt-0.5">
                                {[med.activeIngredient, med.dosage, packSpec]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                              <div
                                className="mt-1 flex items-center gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {!activeBatch ? (
                                  <span className="kv-badge kv-badge-danger">
                                    Hết hàng khả dụng
                                  </span>
                                ) : effectiveSellable <= 0 && heldQty > 0 ? (
                                  <span className="kv-badge kv-badge-warning">
                                    Đã tạm giữ hết ở đơn chờ ({heldQty}/{med.sellableStock} {med.unit})
                                  </span>
                                ) : (
                                  <>
                                    <span
                                      className={`text-[11px] font-mono tabular-nums ${
                                        isNearExpiry
                                          ? "text-[#d97706] font-semibold"
                                          : "text-[#475569]"
                                      }`}
                                    >
                                      Lô {activeBatch.batchNumber} · HSD{" "}
                                      {formatDateVn(activeBatch.expiryDate)}
                                    </span>
                                    {sellableBatches.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedBatchIndex((prev) => ({
                                            ...prev,
                                            [med.id]:
                                              (idx + 1) %
                                              sellableBatches.length,
                                          }))
                                        }
                                        className="text-[11px] font-semibold text-[#086880] hover:underline cursor-pointer"
                                      >
                                        +{sellableBatches.length - 1} lô
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="text-right whitespace-nowrap">
                          <div>
                            <span
                              className={`font-semibold tabular-nums ${
                                effectiveSellable <= med.warningThreshold
                                  ? "text-[#dc2626]"
                                  : "text-[#0f172a]"
                              }`}
                            >
                              {effectiveSellable}
                            </span>{" "}
                            <span className="text-[11.5px] text-[#64748b]">
                              {med.unit}
                            </span>
                          </div>
                          {heldQty > 0 && (
                            <div
                              className="text-[10.5px] font-semibold text-[#d97706] tabular-nums"
                              title={`Tổng tồn kho ${med.sellableStock} ${med.unit}, đang tạm giữ ${heldQty} ${med.unit} ở đơn chờ thanh toán`}
                            >
                              Giữ {heldQty}/{med.sellableStock} {med.unit}
                            </div>
                          )}
                        </td>

                        <td className="text-right whitespace-nowrap">
                          <div className="font-semibold text-[#0f172a] tabular-nums">
                            {formatVnd(med.price)}/{med.unit}
                          </div>
                        </td>

                        <td
                          className="text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {prescribedLine || retailLines.length > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f2f9ec] text-[#5ea632] border border-[#a7f3d0] text-[11.5px] font-semibold">
                              ✓ Đã chọn
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddPrescribedLine(med)}
                              disabled={effectiveSellable <= 0}
                              className="kv-btn kv-btn-outline-primary !h-[28px] !px-3 !text-[12px]"
                            >
                              + Chọn
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* RIGHT PANE (7 COLS): POS CART & CHECKOUT */}
        <section className="lg:col-span-7 bg-white border border-[#e2e8f0] rounded-xl shadow-whisper p-5 flex flex-col gap-3.5">
          {/* 0. THANH ĐƠN CHỜ (CHỈ HIỂN THỊ KHI THỰC SỰ CÓ ĐƠN KHÁCH CHỜ) */}
          {heldDrafts.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2.5 border-b border-[#e2e8f0]">
              <button
                type="button"
                onClick={() => void handleSwitchToNewOrder()}
                disabled={submitting}
                className={`shrink-0 h-8 px-3 rounded-lg border text-[12px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  editingDraftId === null
                    ? "bg-[#086880] text-white border-[#086880]"
                    : "bg-[#f8fafc] text-[#086880] border-[#cbd5e1] hover:bg-[#e8f6f8]"
                }`}
              >
                <span>
                  {editingDraftId === null ? "Đơn đang tính" : "+ Đơn mới"}
                </span>
              </button>

              {heldDrafts.map((draft) => {
                const isCurrent = editingDraftId === draft.id;
                const custName = draft.customer?.fullName ?? "Khách lẻ";
                return (
                  <div
                    key={draft.id}
                    onClick={() => void handleSelectHeldDraft(draft)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void handleSelectHeldDraft(draft);
                      }
                    }}
                    className={`shrink-0 h-8 pl-2.5 pr-1.5 rounded-lg border text-[12px] flex items-center gap-2 transition-colors cursor-pointer ${
                      isCurrent
                        ? "bg-[#fffbeb] border-[#f59e0b] text-[#92400e] font-bold"
                        : "bg-[#f8fafc] border-[#cbd5e1] text-[#334155] hover:bg-[#f1f5f9]"
                    }`}
                  >
                    <span className="font-mono font-bold text-[#086880]">
                      HĐ-{String(draft.id).padStart(4, "0")}
                    </span>
                    <span className="max-w-[110px] truncate">{custName}</span>
                    <button
                      type="button"
                      onClick={(e) => void handleQuickCancelHeldDraft(draft, e)}
                      title={`Hủy đơn chờ HĐ-${String(draft.id).padStart(4, "0")}`}
                      className="w-5 h-5 rounded hover:bg-[#fee2e2] text-[#94a3b8] hover:text-[#dc2626] flex items-center justify-center font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* 1. Header & Customer Selector */}
          <div className="flex flex-col gap-2.5 pb-3 border-b border-[#e2e8f0]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#086880]">
                  shopping_cart
                </span>
                <h2 className="text-[16px] font-bold text-[#0f172a] m-0">
                  Giỏ hàng ({cartDetails.length})
                </h2>
              </div>

              {(cartDetails.length > 0 || editingDraftId) && (
                <button
                  type="button"
                  onClick={resetCartForNewCustomer}
                  className="kv-btn kv-btn-outline !h-7 !px-2.5 !text-[12px] text-[#dc2626]"
                >
                  {editingDraftId ? "Đóng đơn chờ" : "Xóa giỏ"}
                </button>
              )}
            </div>

            {/* CUSTOMER BAR - GỌN TRÊN 1 DÒNG */}
            {(() => {
              const selectedCustomer = customers.find(
                (c) => c.id === selectedCustomerId
              );
              const qCust = customerSearch.trim().toLowerCase();
              const matchingCustomers = customers.filter((c) => {
                if (!qCust) return true;
                return (
                  c.fullName.toLowerCase().includes(qCust) ||
                  (c.phone ?? "").toLowerCase().includes(qCust)
                );
              });

              return (
                <div className="flex flex-col gap-2">
                  {selectedCustomer ? (
                    <div className="px-3 py-2 rounded-lg bg-[#e8f6f8]/70 border border-[#bce3ea] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
                        <strong className="text-[#0f172a]">
                          {selectedCustomer.fullName}
                        </strong>
                        <span className="text-[#334155] tabular-nums">
                          • {selectedCustomer.phone || "Chưa có SĐT"}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(null);
                          setCustomerSearch("");
                        }}
                        className="text-[12px] font-semibold text-[#dc2626] hover:underline cursor-pointer"
                      >
                        ✕ Đổi khách
                      </button>
                    </div>
                  ) : (
                    <div className="relative flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-[#64748b] pointer-events-none">
                          person_search
                        </span>
                        <input
                          type="text"
                          value={customerSearch}
                          onFocus={() => setShowCustomerDropdown(true)}
                          onChange={(e) => {
                            setCustomerSearch(e.target.value);
                            setShowCustomerDropdown(true);
                          }}
                          placeholder="Khách lẻ — Tìm tên hoặc SĐT khách hàng..."
                          className="input-standard w-full pl-9 pr-8 h-[34px] text-[12.5px]"
                        />
                        {customerSearch && (
                          <button
                            type="button"
                            onClick={() => setCustomerSearch("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f172a]"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowNewCustomer((v) => !v)}
                        className="kv-btn kv-btn-outline !h-[34px] !px-3 !text-[12px] shrink-0"
                      >
                        {showNewCustomer ? "Đóng" : "+ Khách mới"}
                      </button>

                      {showCustomerDropdown && (
                        <div className="absolute left-0 right-0 top-full mt-1 rounded-lg border border-[#cbd5e1] bg-white shadow-lg max-h-48 overflow-y-auto z-30">
                          <div className="px-3 py-1.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between text-[11.5px] text-[#64748b]">
                            <span>Chọn khách hàng</span>
                            <button
                              type="button"
                              onClick={() => setShowCustomerDropdown(false)}
                              className="text-[#086880] font-semibold hover:underline cursor-pointer"
                            >
                              Đóng
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomerId(null);
                              setShowCustomerDropdown(false);
                            }}
                            className="w-full px-3 py-2 text-left text-[12.5px] hover:bg-[#f1f5f9] flex items-center justify-between border-b border-[#f1f5f9] cursor-pointer"
                          >
                            <span className="font-semibold text-[#5ea632]">
                              Khách lẻ
                            </span>
                            <span className="text-[11.5px] text-[#64748b]">
                              Mặc định
                            </span>
                          </button>
                          {matchingCustomers.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setSelectedCustomerId(c.id);
                                setCustomerSearch("");
                                setShowCustomerDropdown(false);
                              }}
                              className="w-full px-3 py-2 text-left text-[12.5px] hover:bg-[#e8f6f8] flex items-center justify-between border-b border-[#f8fafc] cursor-pointer"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#0f172a]">
                                  {c.fullName}
                                </span>
                                <span className="text-[#475569] tabular-nums">
                                  • {c.phone || "Chưa có SĐT"}
                                </span>
                              </div>
                              <span className="text-[11.5px] text-[#64748b] tabular-nums">
                                {c.invoiceCount} lần • {formatVnd(c.totalSpent)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {showNewCustomer && (
              <form
                onSubmit={handleQuickCreateCustomer}
                className="p-3 rounded-lg bg-[#f8fafc] border border-[#cbd5e1] flex flex-wrap items-center gap-2.5"
              >
                <input
                  type="text"
                  placeholder="Họ tên khách hàng mới *"
                  required
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  className="input-standard flex-1 min-w-[180px] bg-white"
                />
                <input
                  type="text"
                  placeholder="Số điện thoại (VD: 0909123456)"
                  value={newCustomerPhone}
                  onChange={(e) => setNewCustomerPhone(e.target.value)}
                  className="input-standard w-48 bg-white"
                />
                <button
                  type="submit"
                  className="kv-btn kv-btn-primary h-[36px] px-4"
                >
                  Lưu khách hàng
                </button>
              </form>
            )}
          </div>

          {/* 2. Medicine Cart List */}
          <div className="flex flex-col gap-2">
            {cartDetails.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[#64748b] border border-dashed border-[#cbd5e1] rounded-xl bg-[#f8fafc]">
                Chưa có thuốc trong giỏ. Chọn thuốc ở bảng bên trái để thêm vào đơn.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[460px] overflow-y-auto pr-1">
                {cartDetails.map((detail, index) => {
                  const { line, medicine, unitOptions } = detail;
                  const draftVal =
                    qtyDrafts[line.lineId] !== undefined
                      ? qtyDrafts[line.lineId]
                      : String(line.displayQty);

                  return (
                    <div
                      key={line.lineId}
                      className="p-2.5 rounded-xl border border-[#dce8eb] bg-[#fcfdff] flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="w-5 h-5 rounded bg-[#e8f6f8] text-[#086880] font-bold text-[11.5px] flex items-center justify-center shrink-0 tabular-nums">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <span className="text-[13.5px] font-bold text-[#0f172a]">
                              {medicine.name}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="inline-flex items-center rounded-lg border border-[#cbd5e1] bg-white overflow-hidden h-[30px]">
                            <button
                              type="button"
                              onClick={() =>
                                handleStepLineQty(line.lineId, -1)
                              }
                              className="w-7 h-full hover:bg-[#f1f5f9] text-[#334155] flex items-center justify-center font-bold text-[14px] cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Số lượng ${medicine.name}`}
                              value={draftVal}
                              onChange={(e) =>
                                handleDirectQtyInput(
                                  line.lineId,
                                  e.target.value
                                )
                              }
                              onBlur={() => handleDirectQtyBlur(line.lineId)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.currentTarget.blur();
                                }
                              }}
                              className="w-11 h-full px-1 text-center bg-white border-x border-[#cbd5e1] text-[13px] font-bold text-[#086880] tabular-nums outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleStepLineQty(line.lineId, 1)}
                              className="w-7 h-full hover:bg-[#f1f5f9] text-[#334155] flex items-center justify-center font-bold text-[14px] cursor-pointer"
                            >
                              +
                            </button>
                          </div>

                          {line.mode === "RETAIL" && unitOptions.length > 1 ? (
                            <select
                              value={line.saleUnitLabel}
                              onChange={(e) =>
                                handleChangeSaleUnit(
                                  line.lineId,
                                  e.target.value
                                )
                              }
                              aria-label="Chọn đơn vị mua lẻ"
                              className="input-standard !h-[30px] !px-2 text-[12px] font-semibold text-[#004860] bg-white"
                            >
                              {unitOptions.map((opt) => (
                                <option
                                  key={opt.unitLabel}
                                  value={opt.unitLabel}
                                >
                                  {opt.unitLabel}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[12px] font-medium text-[#64748b] min-w-[34px]">
                              {line.saleUnitLabel}
                            </span>
                          )}

                          <span className="text-[14px] font-bold text-[#0f172a] tabular-nums min-w-[82px] text-right">
                            {formatVnd(detail.lineTotal)}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleRemoveLine(line.lineId)}
                            title="Xóa"
                            className="w-7 h-7 rounded-lg text-[#94a3b8] hover:text-[#dc2626] hover:bg-[#fef2f2] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[17px]">
                              delete
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="px-2.5 py-1.5 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        {line.mode === "PRESCRIBED" ? (
                          <>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={`${line.timesPerDay}-${line.dosePerTime}`}
                                onChange={(e) => {
                                  if (e.target.value === "RETAIL") {
                                    handleUpdateLineSchedule(line.lineId, {
                                      mode: "RETAIL",
                                    });
                                    return;
                                  }
                                  const [t, d] = e.target.value
                                    .split("-")
                                    .map(Number);
                                  if (t && d) {
                                    handleUpdateLineSchedule(line.lineId, {
                                      mode: "PRESCRIBED",
                                      timesPerDay: t,
                                      dosePerTime: d,
                                    });
                                  }
                                }}
                                aria-label="Chọn cách dùng (theo liều hoặc dùng khi cần)"
                                className="input-standard !h-7 !px-2 text-[12px] font-semibold text-[#086880] bg-white cursor-pointer"
                              >
                                {QUICK_DOSE_PRESETS.map((p) => (
                                  <option
                                    key={p.label}
                                    value={`${p.timesPerDay}-${p.dosePerTime}`}
                                  >
                                    {p.label}
                                  </option>
                                ))}
                                {!QUICK_DOSE_PRESETS.some(
                                  (p) =>
                                    p.timesPerDay === line.timesPerDay &&
                                    p.dosePerTime === line.dosePerTime
                                ) && (
                                  <option
                                    value={`${line.timesPerDay}-${line.dosePerTime}`}
                                  >
                                    Ngày {line.timesPerDay} lần ×{" "}
                                    {line.dosePerTime}
                                  </option>
                                )}
                                <option value="RETAIL">
                                  Không chia liều
                                </option>
                              </select>

                              <span className="text-[#64748b]">·</span>
                              <span className="text-[#334155]">Ngày</span>
                              <input
                                type="number"
                                min={1}
                                max={6}
                                value={line.timesPerDay}
                                onChange={(e) =>
                                  handleUpdateLineSchedule(line.lineId, {
                                    timesPerDay: Math.max(
                                      1,
                                      Number(e.target.value) || 1
                                    ),
                                  })
                                }
                                aria-label="Số lần uống mỗi ngày"
                                className="input-standard !h-7 w-11 !px-1 text-center font-bold bg-white tabular-nums"
                              />
                              <span className="text-[#334155]">lần ×</span>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={line.dosePerTime}
                                onChange={(e) =>
                                  handleUpdateLineSchedule(line.lineId, {
                                    dosePerTime: Math.max(
                                      1,
                                      Number(e.target.value) || 1
                                    ),
                                  })
                                }
                                aria-label="Liều mỗi lần"
                                className="input-standard !h-7 w-11 !px-1 text-center font-bold bg-white tabular-nums"
                              />
                              {isContainerUnit(medicine.unit) ? (
                                <select
                                  value={line.doseUnit}
                                  onChange={(e) =>
                                    handleUpdateLineSchedule(line.lineId, {
                                      doseUnit: e.target.value,
                                    })
                                  }
                                  aria-label="Đơn vị liều dùng"
                                  className="input-standard !h-7 !px-1.5 text-[12px] font-semibold bg-white"
                                >
                                  {DOSE_UNIT_OPTIONS.map((u) => (
                                    <option key={u} value={u}>
                                      {u}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[#334155] font-medium">
                                  {line.doseUnit}
                                </span>
                              )}

                              <span className="text-[#64748b]">·</span>
                              <span className="text-[#334155]">Trong</span>
                              <select
                                value={String(line.days)}
                                onChange={(e) =>
                                  handleUpdateLineSchedule(line.lineId, {
                                    days: Number(e.target.value) || 1,
                                  })
                                }
                                aria-label="Số ngày dùng"
                                className="input-standard !h-7 !px-2 text-[12px] font-bold bg-white tabular-nums cursor-pointer"
                              >
                                {Array.from(
                                  new Set([
                                    1,
                                    2,
                                    3,
                                    5,
                                    7,
                                    10,
                                    14,
                                    21,
                                    30,
                                    line.days,
                                  ])
                                )
                                  .sort((a, b) => a - b)
                                  .map((d) => (
                                    <option key={d} value={String(d)}>
                                      {d} ngày
                                    </option>
                                  ))}
                              </select>
                            </div>

                            <select
                              value={line.timing}
                              onChange={(e) =>
                                handleUpdateLineSchedule(line.lineId, {
                                  timing: e.target.value,
                                })
                              }
                              aria-label="Thời điểm uống"
                              className="input-standard !h-7 !px-2 text-[12px] font-medium bg-white"
                            >
                              {TIMING_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 w-full">
                            <select
                              value="RETAIL"
                              onChange={(e) => {
                                if (e.target.value === "RETAIL") return;
                                const [t, d] = e.target.value
                                  .split("-")
                                  .map(Number);
                                if (t && d) {
                                  handleUpdateLineSchedule(line.lineId, {
                                    mode: "PRESCRIBED",
                                    timesPerDay: t,
                                    dosePerTime: d,
                                  });
                                }
                              }}
                              aria-label="Chọn cách dùng (theo liều hoặc dùng khi cần)"
                              className="input-standard !h-7 !px-2 text-[12px] font-semibold text-[#086880] bg-white cursor-pointer"
                            >
                              {QUICK_DOSE_PRESETS.map((p) => (
                                <option
                                  key={p.label}
                                  value={`${p.timesPerDay}-${p.dosePerTime}`}
                                >
                                  {p.label}
                                </option>
                              ))}
                              <option value="RETAIL">
                                Không chia liều
                              </option>
                            </select>

                            <input
                              type="text"
                              value={line.retailNote}
                              onChange={(e) =>
                                handleUpdateLineSchedule(line.lineId, {
                                  retailNote: e.target.value,
                                })
                              }
                              placeholder="Hướng dẫn (vd: Nhỏ khi mỏi mắt, bôi ngoài da...)"
                              aria-label="Hướng dẫn dùng khi cần"
                              className="input-standard !h-7 !px-2.5 text-[12px] bg-white flex-1 min-w-[200px]"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Ghi chú tư vấn dược lâm sàng / Triệu chứng */}
          {cartDetails.length > 0 && (
            <div>
              <input
                type="text"
                value={extraAdviceNote}
                onChange={(e) => setExtraAdviceNote(e.target.value)}
                placeholder="Ghi chú triệu chứng / lời dặn dược sĩ in trên phiếu (tùy chọn)..."
                className="input-standard w-full text-[12.5px]"
              />
            </div>
          )}

          {/* 3. Checkout Footer: Save Draft (NHAP) + Payment Confirmation (HOAN_TAT) */}
          <div className="pt-3.5 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-[12.5px] font-medium text-[#64748b]">
                Tổng thanh toán
              </span>
              <strong className="text-[24px] font-bold text-[#086880] tabular-nums tracking-tight">
                {formatVnd(totalAmount)}
              </strong>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={submitting || cartDetails.length === 0}
                onClick={() => void handleSaveDraftOnly()}
                className="kv-btn kv-btn-outline h-10 px-3.5 text-[13px] font-semibold"
              >
                <span className="material-symbols-outlined text-[17px]">
                  pause_circle
                </span>
                <span>Tạm giữ (F8)</span>
              </button>

              <button
                type="button"
                disabled={submitting || cartDetails.length === 0}
                onClick={handleOpenPaymentModal}
                className="kv-btn kv-btn-primary h-10 px-5 text-[13.5px] font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">
                  payments
                </span>
                <span>
                  {submitting ? "Đang xử lý..." : "Thanh toán (F9)"}
                </span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* MODAL XÁC NHẬN THU TIỀN & XUẤT KHO FEFO */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#cbd5e1] shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#004860] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px]">
                  payments
                </span>
                <h3 className="text-[15px] font-bold m-0">
                  Xác nhận thu tiền &amp; Xuất thuốc
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="text-white/80 hover:text-white font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleExecuteConfirmPayment}
              className="p-5 flex flex-col gap-3.5 text-[13px]"
            >
              <div className="p-3 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Khách mua:</span>
                  <strong className="text-[#0f172a]">
                    {customers.find((c) => c.id === selectedCustomerId)
                      ?.fullName ?? "Khách vãng lai"}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Dược sĩ phụ trách:</span>
                  <strong className="text-[#0f172a]">{staffFullName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Hình thức bán:</span>
                  <strong className="text-[#086880]">
                    {hasPrescribedOrRxItems && hasRetailItems
                      ? "Kê đơn + Mua lẻ"
                      : hasPrescribedOrRxItems
                        ? "Kê đơn tại quầy"
                        : "Mua lẻ"}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Tổng mặt hàng:</span>
                  <span className="font-semibold tabular-nums">
                    {aggregatedSaleItems.length} thuốc ({totalBaseUnits} đơn vị)
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-[#e2e8f0]">
                  <span className="font-bold text-[#0f172a]">
                    Khách cần trả:
                  </span>
                  <strong className="text-[22px] font-extrabold text-[#086880] tabular-nums">
                    {formatVnd(totalAmount)}
                  </strong>
                </div>
              </div>

              <div>
                <label className="text-[12px] font-semibold text-[#334155] block mb-1">
                  Tiền khách đưa (₫) *
                </label>
                <input
                  type="number"
                  min={totalAmount}
                  required
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                  className="input-standard w-full text-right text-[16px] font-bold tabular-nums text-[#0f172a] !h-10"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    { label: "Đủ tiền", val: totalAmount },
                    {
                      label: "50.000 ₫",
                      val: Math.max(totalAmount, 50000),
                    },
                    {
                      label: "100.000 ₫",
                      val: Math.max(totalAmount, 100000),
                    },
                    {
                      label: "200.000 ₫",
                      val: Math.max(totalAmount, 200000),
                    },
                    {
                      label: "500.000 ₫",
                      val: Math.max(totalAmount, 500000),
                    },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setCashReceivedInput(String(chip.val))}
                      className="px-2.5 py-1 rounded-md border border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#e8f6f8] text-[11.5px] font-semibold text-[#0f172a] tabular-nums cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#f2f9ec] border border-[#bbf7d0] flex items-center justify-between">
                <span className="font-semibold text-[#166534]">
                  Tiền thừa trả khách:
                </span>
                <strong
                  className={`text-[18px] font-bold tabular-nums ${
                    changeAmount >= 0 ? "text-[#15803d]" : "text-[#dc2626]"
                  }`}
                >
                  {changeAmount >= 0
                    ? formatVnd(changeAmount)
                    : `Thiếu ${formatVnd(Math.abs(changeAmount))}`}
                </strong>
              </div>

              <div className="text-[11.5px] text-[#64748b]">
                Lưu ý: Sau khi xác nhận thu tiền, hệ thống sẽ tự động trừ tồn
                kho theo nguyên tắc FEFO và khóa sổ hóa đơn (không hoàn trả).
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="kv-btn kv-btn-outline h-10 px-4"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={submitting || changeAmount < 0}
                  className="kv-btn kv-btn-success h-10 px-5 font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    check_circle
                  </span>
                  <span>
                    {submitting
                      ? "Đang khóa sổ..."
                      : "Xác nhận đã thu tiền & Hoàn tất"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
