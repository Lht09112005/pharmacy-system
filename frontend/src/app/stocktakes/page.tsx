"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  getMeApi,
  getStocktakesApi,
  createStocktakeApi,
  submitStocktakeApi,
  approveStocktakeApi,
  requestRecheckStocktakeApi,
  getInventoryLotsApi,
  deleteInventoryLotApi,
  type StocktakeRecord,
  type InventoryLotRecord,
  type RoleName,
} from "@/lib/api-client";
import { notify } from "@/lib/notify";
import { WebSelect } from "@/components/web-select";

function formatDateVn(dateStr: string): string {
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

export default function StocktakesPage() {
  const [roles, setRoles] = useState<RoleName[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: number;
    fullName: string;
    roles: RoleName[];
  }>({ id: 2, fullName: "Trần Minh Quân", roles: ["QUAN_LY_KHO"] });
  const [stocktakeArea, setStocktakeArea] = useState(
    "Kho Dược chính"
  );
  const [stocktakeNote, setStocktakeNote] = useState(
    "Kiểm kê thực tế đối chiếu tồn kho và hạn dùng theo từng số lô."
  );
  const [stocktakes, setStocktakes] = useState<StocktakeRecord[]>([]);
  const [lots, setLots] = useState<InventoryLotRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [diffFilter, setDiffFilter] = useState<"ALL" | "HAS_DIFF" | "MATCHED">(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [countTab, setCountTab] = useState<"ALL" | "MATCH" | "DIFF">("ALL");
  const [feedback, setFeedback] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);

  const [createRows, setCreateRows] = useState<
    Array<{
      batchId: number;
      actualQuantity: number;
      reason: string;
      included?: boolean;
    }>
  >([{ batchId: 1, actualQuantity: 190, reason: "", included: true }]);
  const [selectedMedForCount, setSelectedMedForCount] = useState<string>("ALL");

  const hasLoadedOnceRef = React.useRef(false);
  const prefilledFromUrlRef = React.useRef(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      try {
        const [meRes, stRes, lotsRes] = await Promise.all([
          getMeApi(),
          getStocktakesApi(statusFilter || undefined),
          getInventoryLotsApi(),
        ]);
        setRoles(meRes.data.roles);
        setCurrentUser({
          id: meRes.data.id,
          fullName: meRes.data.fullName,
          roles: meRes.data.roles,
        });
        setStocktakes(stRes.data);
        setLots(lotsRes.data);
        if (lotsRes.data.length > 0 && !prefilledFromUrlRef.current) {
          const firstMedId = lotsRes.data[0]!.medicineId;
          const firstMedLots = lotsRes.data.filter(
            (l) => l.medicineId === firstMedId
          );
          setCreateRows((prev) =>
            prev.length <= 1 && prev[0]?.batchId === 1
              ? firstMedLots.map((l) => ({
                  batchId: l.id,
                  actualQuantity: l.stockQuantity,
                  reason: "",
                  included: true,
                }))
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
      lots.length === 0
    ) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") !== "create") return;

    prefilledFromUrlRef.current = true;
    const medicineIdParam = Number(params.get("medicineId") || 0);
    const batchIdParam = Number(params.get("batchId") || 0);
    const disposeBatchIdParam = Number(params.get("disposeBatchId") || 0);
    const disposeExpiredParam = params.get("disposeExpired") === "1";

    if (medicineIdParam) {
      const medLots = lots.filter((l) => l.medicineId === medicineIdParam);
      if (medLots.length > 0) {
        setSelectedMedForCount(String(medicineIdParam));
        setCreateRows(
          medLots.map((l) => {
            const shouldZero =
              l.id === disposeBatchIdParam ||
              (disposeExpiredParam && l.isExpired);
            return {
              batchId: l.id,
              actualQuantity: shouldZero ? 0 : l.stockQuantity,
              reason: shouldZero ? "Xuất hủy lô hết hạn" : "",
            };
          })
        );
        return;
      }
    }

    if (batchIdParam) {
      const targetLot = lots.find((l) => l.id === batchIdParam);
      if (targetLot) {
        const medLots = lots.filter(
          (l) => l.medicineId === targetLot.medicineId
        );
        setSelectedMedForCount(String(targetLot.medicineId));
        setCreateRows(
          medLots.map((l) => ({
            batchId: l.id,
            actualQuantity:
              l.id === batchIdParam && l.isExpired ? 0 : l.stockQuantity,
            reason:
              l.id === batchIdParam && l.isExpired
                ? "Xuất hủy lô hết hạn"
                : "",
          }))
        );
      }
    }
  }, [lots]);

  const canCreateAndSubmit =
    roles.includes("QUAN_LY_KHO") || roles.includes("QUAN_LY");
  const canApprove = roles.includes("QUAN_LY");

  const filteredStocktakes = useMemo(() => {
    return stocktakes.filter((st) => {
      const hasDiscrepancy = st.items.some((it) => it.discrepancy !== 0);
      if (diffFilter === "HAS_DIFF" && !hasDiscrepancy) return false;
      if (diffFilter === "MATCHED" && hasDiscrepancy) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const code = `kk-${String(st.id).padStart(4, "0")}`;
        const matchCode = code.includes(q) || String(st.id).includes(q);
        const matchCreator = st.creator.fullName.toLowerCase().includes(q);
        const matchItem = st.items.some(
          (it) =>
            it.batch.medicine.name.toLowerCase().includes(q) ||
            it.batch.batchNumber.toLowerCase().includes(q)
        );
        if (!matchCode && !matchCreator && !matchItem) return false;
      }
      return true;
    });
  }, [stocktakes, diffFilter, search]);

  async function handleSaveStocktake(
    submitImmediately: boolean,
    approveImmediately = false
  ) {
    if (!canCreateAndSubmit) return;
    try {
      const uniqueMap = new Map<
        number,
        { batchId: number; actualQuantity: number; reason: string | null }
      >();
      const includedRows = createRows.filter((r) => r.included !== false);
      if (includedRows.length === 0) {
        notify.warning("Vui lòng tích chọn ít nhất 1 lô thuốc để kiểm kê.");
        return;
      }
      for (const r of includedRows) {
        const lot = lots.find((l) => l.id === Number(r.batchId));
        const hasDiff = lot && Number(r.actualQuantity) !== lot.stockQuantity;
        if (hasDiff && !r.reason.trim()) {
          notify.warning(
            `Lô ${lot.batchNumber} có chênh lệch nên bắt buộc nhập lý do.`
          );
          return;
        }
        uniqueMap.set(Number(r.batchId), {
          batchId: Number(r.batchId),
          actualQuantity: Number(r.actualQuantity),
          reason: r.reason.trim() || null,
        });
      }
      const res = await createStocktakeApi({
        items: Array.from(uniqueMap.values()),
      });
      if (approveImmediately && canApprove) {
        await approveStocktakeApi(res.data.id);
        notify.success(
          `Đã hoàn tất & duyệt điều chỉnh tồn kho theo phiếu KK-${String(
            res.data.id
          ).padStart(4, "0")}.`
        );
      } else if (submitImmediately) {
        await submitStocktakeApi(res.data.id);
        notify.success(
          `Đã tạo và gửi phê duyệt phiếu kiểm kê KK-${String(
            res.data.id
          ).padStart(4, "0")}.`
        );
      } else {
        notify.info(
          `Đã lưu nháp phiếu kiểm kê KK-${String(res.data.id).padStart(
            4,
            "0"
          )}.`
        );
      }
      setShowCreate(false);
      await loadData();
      setExpandedId(res.data.id);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Lỗi tạo phiếu kiểm kê."
      );
    }
  }

  async function handleSubmit(id: number) {
    if (!canCreateAndSubmit) return;
    const ok = await notify.confirm({
      title: `Gửi phê duyệt phiếu KK-${String(id).padStart(4, "0")}`,
      message:
        "Phiếu kiểm kê sẽ được khóa chỉnh sửa và gửi cho Quản lý nhà thuốc phê duyệt điều chỉnh tồn kho.",
      confirmText: "Gửi phê duyệt",
      variant: "primary",
    });
    if (!ok) return;

    try {
      await submitStocktakeApi(id);
      await loadData();
      notify.success(
        `Đã gửi phiếu kiểm kê KK-${String(id).padStart(
          4,
          "0"
        )} chờ Quản lý phê duyệt.`
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Lỗi gửi duyệt.");
    }
  }

  async function handleApprove(id: number) {
    if (!canApprove) return;
    const ok = await notify.confirm({
      title: `Duyệt & cân bằng tồn kho KK-${String(id).padStart(4, "0")}`,
      message:
        "Hệ thống sẽ cập nhật số lượng tồn thực tế của từng lô thuốc theo kết quả kiểm đếm. Bạn có chắc chắn muốn phê duyệt?",
      confirmText: "Phê duyệt & Cân bằng kho",
      variant: "success",
    });
    if (!ok) return;

    try {
      await approveStocktakeApi(id);
      await loadData();
      notify.success(
        `Đã phê duyệt & điều chỉnh tồn kho theo phiếu KK-${String(
          id
        ).padStart(4, "0")}.`
      );
    } catch (err) {
      await loadData();
      notify.error(err instanceof Error ? err.message : "Lỗi duyệt kiểm kê.");
    }
  }

  async function handleRecheck(id: number) {
    if (!canApprove) return;
    const ok = await notify.confirm({
      title: `Yêu cầu kiểm đếm lại KK-${String(id).padStart(4, "0")}`,
      message:
        "Phiếu sẽ chuyển sang trạng thái Kiểm tra lại để Thủ kho đếm và đối chiếu lại số lượng thực tế tại kệ.",
      confirmText: "Yêu cầu kiểm lại",
      variant: "warning",
    });
    if (!ok) return;

    try {
      await requestRecheckStocktakeApi(id);
      await loadData();
      notify.info(
        `Đã chuyển phiếu KK-${String(id).padStart(
          4,
          "0"
        )} sang trạng thái kiểm tra lại.`
      );
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Lỗi yêu cầu kiểm tra lại."
      );
    }
  }

  function handleAddRow() {
    const usedMedIds = new Set(
      createRows
        .map((r) => lots.find((l) => l.id === r.batchId)?.medicineId)
        .filter((id): id is number => Boolean(id))
    );
    const nextLot =
      lots.find((l) => !usedMedIds.has(l.medicineId)) ?? lots[0];
    if (!nextLot) return;
    const medLots = lots
      .filter((l) => l.medicineId === nextLot.medicineId)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    setCreateRows((prev) => [
      ...prev.filter(
        (r) => !medLots.some((ml) => ml.id === r.batchId)
      ),
      ...medLots.map((l) => ({
        batchId: l.id,
        actualQuantity: l.isExpired ? 0 : l.stockQuantity,
        reason: l.isExpired ? "Xuất hủy lô hết hạn" : "",
        included: true,
      })),
    ]);
  }

  function handleQuickAddNearExpiry() {
    const targetMedIds = new Set(
      lots
        .filter((l) => l.isNearExpiry || l.isExpired)
        .map((l) => l.medicineId)
    );
    const targetLots = lots.filter((l) => targetMedIds.has(l.medicineId));
    if (targetLots.length === 0) {
      notify.info("Hiện không có lô thuốc nào cận hạn hoặc hết hạn.");
      return;
    }
    setCreateRows(
      targetLots.map((l) => ({
        batchId: l.id,
        actualQuantity: l.isExpired ? 0 : l.stockQuantity,
        reason: l.isExpired ? "Xuất hủy lô hết hạn" : "",
        included: true,
      }))
    );
  }

  function handleQuickDisposeExpiredLots() {
    const expiredMedIds = new Set(
      lots
        .filter((l) => l.isExpired && l.stockQuantity > 0)
        .map((l) => l.medicineId)
    );
    const targetLots = lots.filter((l) => expiredMedIds.has(l.medicineId));
    if (targetLots.length === 0) {
      notify.info(
        "Hiện không có lô thuốc đã hết hạn nào còn tồn vật lý (> 0) cần xuất hủy."
      );
      return;
    }
    setCreateRows(
      targetLots.map((l) => ({
        batchId: l.id,
        actualQuantity: l.isExpired ? 0 : l.stockQuantity,
        reason: l.isExpired ? "Xuất hủy lô hết hạn" : "",
        included: true,
      }))
    );
    setCountTab("ALL");
    notify.success(
      `Đã nạp đầy đủ các lô của ${expiredMedIds.size} thuốc có lô hết hạn (tự động đặt Thực tế = 0 cho lô hết hạn).`
    );
  }

  function handleQuickAddAllLots() {
    if (lots.length === 0) return;
    setSelectedMedForCount("ALL");
    setCreateRows(
      lots.map((l) => ({
        batchId: l.id,
        actualQuantity: l.stockQuantity,
        reason: "",
        included: true,
      }))
    );
  }

  function handleSelectMedicineForStocktake(medIdStr: string) {
    setSelectedMedForCount(medIdStr);
    if (medIdStr === "ALL") {
      handleQuickAddAllLots();
      return;
    }
    const medId = Number(medIdStr);
    const medLots = lots
      .filter((l) => l.medicineId === medId)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    if (medLots.length === 0) return;
    setCreateRows(
      medLots.map((l) => ({
        batchId: l.id,
        actualQuantity: l.isExpired ? 0 : l.stockQuantity,
        reason: l.isExpired ? "Xuất hủy lô hết hạn" : "",
        included: true,
      }))
    );
    setCountTab("ALL");
  }

  function handleQuickLoadMultiBatchWithExpired() {
    const byMed = new Map<number, InventoryLotRecord[]>();
    for (const l of lots) {
      const arr = byMed.get(l.medicineId) ?? [];
      arr.push(l);
      byMed.set(l.medicineId, arr);
    }
    const targetLots: InventoryLotRecord[] = [];
    for (const [, arr] of byMed.entries()) {
      if (arr.length > 1 && arr.some((x) => x.isExpired)) {
        targetLots.push(
          ...arr.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
        );
      }
    }
    if (targetLots.length === 0) {
      notify.info("Hiện không có thuốc nào có từ 2 lô trở lên kèm lô hết hạn.");
      return;
    }
    setSelectedMedForCount("ALL");
    setCreateRows(
      targetLots.map((l) => ({
        batchId: l.id,
        actualQuantity: l.isExpired ? 0 : l.stockQuantity,
        reason: l.isExpired ? "Xuất hủy lô hết hạn" : "",
        included: true,
      }))
    );
    setCountTab("ALL");
    notify.success(
      `Đã nạp đầy đủ các lô của thuốc có nhiều lô & tự động đặt Thực tế = 0 cho lô hết hạn.`
    );
  }

  async function handleDeleteBatchDirect(lot?: InventoryLotRecord) {
    if (!lot) return;
    const ok = await notify.confirm({
      title: `Xóa lô ${lot.batchNumber} (${lot.medicine.name})`,
      message: `Bạn có chắc chắn muốn xóa hoàn toàn lô "${lot.batchNumber}" (HSD: ${formatDateVn(lot.expiryDate)}, tồn: ${lot.stockQuantity} ${lot.medicine.unit}) khỏi kho?`,
      confirmText: "Xóa lô này",
      variant: "danger",
    });
    if (!ok) return;

    try {
      const res = await deleteInventoryLotApi(lot.id);
      setCreateRows((prev) => prev.filter((r) => r.batchId !== lot.id));
      await loadData(true);
      notify.success(res.data.message);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : "Không thể xóa lô thuốc."
      );
    }
  }

  // ==========================================================================
  // SPLIT WORKSPACE MODE: CREATE STOCKTAKE (stocktake-update.html)
  // ==========================================================================
  if (canCreateAndSubmit && showCreate) {
    const rowsWithMeta = createRows.map((r, idx) => {
      const lot = lots.find((l) => l.id === r.batchId);
      const sysQty = lot?.stockQuantity ?? 0;
      const diff = Number(r.actualQuantity) - sysQty;
      const isIncluded = r.included !== false;
      return { ...r, idx, lot, sysQty, diff, isIncluded };
    });

    const activeRowsWithMeta = rowsWithMeta.filter((r) => r.isIncluded);
    const matchCount = activeRowsWithMeta.filter((r) => r.diff === 0).length;
    const diffCount = activeRowsWithMeta.filter((r) => r.diff !== 0).length;
    const visibleRows = rowsWithMeta.filter((r) => {
      if (countTab === "MATCH") return r.isIncluded && r.diff === 0;
      if (countTab === "DIFF") return r.isIncluded && r.diff !== 0;
      return true;
    });

    // Gom nhóm các dòng lô theo từng loại thuốc để hiển thị tất cả lô của 1 thuốc ngay cùng nhau
    const medicineGroups: Array<{
      medicineId: number;
      rows: typeof visibleRows;
    }> = [];
    for (const r of visibleRows) {
      const mId = r.lot?.medicineId ?? 0;
      const existingGroup = medicineGroups.find((g) => g.medicineId === mId);
      if (existingGroup) {
        existingGroup.rows.push(r);
      } else {
        medicineGroups.push({ medicineId: mId, rows: [r] });
      }
    }

    const uniqueMedicineOptions = Array.from(
      lots.reduce((map, l) => {
        const arr = map.get(l.medicineId) ?? [];
        arr.push(l);
        map.set(l.medicineId, arr);
        return map;
      }, new Map<number, InventoryLotRecord[]>())
    )
      .sort(([aId], [bId]) => aId - bId)
      .map(([medId, medLots]) => {
        const med = medLots[0]!.medicine;
        const totalMedStock = medLots.reduce((s, x) => s + x.stockQuantity, 0);
        const expCount = medLots.filter((x) => x.isExpired).length;
        return {
          value: medId,
          label: `TH${String(medId).padStart(4, "0")} — ${med.name}`,
          sublabel: `${medLots.length} lô đang tồn${expCount > 0 ? ` • Có ${expCount} lô hết hạn` : ""}`,
          badge: `${totalMedStock} ${med.unit}`,
          badgeTone: (expCount > 0 ? "amber" : "teal") as "amber" | "teal",
        };
      });

    return (
      <div className="kv-page">
        {feedback && (
          <div
            className={`mb-3 px-4 py-2.5 rounded-md text-[13px] font-medium flex items-center justify-between ${
              feedback.type === "error"
                ? "bg-[#ffe5e5] text-[#990000] border border-[#ffc9c9]"
                : "bg-[#e8f6f8] text-[#004392] border border-[#b3d4fc]"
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

        <div className="kv-split-workspace">
          {/* LEFT PANE (kv2Left): Filter Tabs + Batch Counting Grid */}
          <div className="kv2Left p-4 gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e2e8f0]">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="kv-btn kv-btn-outline px-2.5"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    arrow_back
                  </span>
                </button>
                <h1 className="text-[16px] font-bold text-[#14171a]">
                  Lập phiếu Kiểm kê theo Lô
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleQuickAddAllLots}
                  className="kv-btn kv-btn-outline"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    layers
                  </span>
                  <span>Tất cả lô ({lots.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickLoadMultiBatchWithExpired}
                  className="kv-btn kv-btn-outline text-[#b45309] border-[#fcd34d] bg-[#fffbeb] hover:bg-[#fef3c7]"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    rule
                  </span>
                  <span>Thuốc nhiều lô &amp; có lô hết hạn</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickDisposeExpiredLots}
                  className="kv-btn kv-btn-outline text-[#dc2626] border-[#fecaca] bg-[#fff5f5] hover:bg-[#fee2e2]"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    delete_sweep
                  </span>
                  <span>Đưa tất cả lô hết hạn về 0</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="kv-btn kv-btn-outline-primary"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    add
                  </span>
                  <span>Thêm thuốc kiểm</span>
                </button>
              </div>
            </div>

            {/* Thanh chọn nhanh Thuốc cần kiểm kê (hiển thị đầy đủ các lô của thuốc đó) */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f8fbfb] border border-[#dce8eb] rounded-lg px-3.5 py-2">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                <span className="text-[12.5px] font-semibold text-[#004860] whitespace-nowrap">
                  Kiểm kê theo thuốc:
                </span>
                <select
                  value={selectedMedForCount}
                  onChange={(e) =>
                    handleSelectMedicineForStocktake(e.target.value)
                  }
                  className="input-standard !h-8 text-[12.5px] font-medium flex-1 max-w-[440px]"
                >
                  <option value="ALL">
                    -- Chọn thuốc để nạp tất cả các lô của thuốc đó --
                  </option>
                  {Array.from(
                    lots.reduce((map, l) => {
                      const arr = map.get(l.medicineId) ?? [];
                      arr.push(l);
                      map.set(l.medicineId, arr);
                      return map;
                    }, new Map<number, InventoryLotRecord[]>())
                  )
                    .sort(([aId, aLots], [bId, bLots]) => {
                      const aMultiExp =
                        aLots.length > 1 && aLots.some((x) => x.isExpired)
                          ? 0
                          : 1;
                      const bMultiExp =
                        bLots.length > 1 && bLots.some((x) => x.isExpired)
                          ? 0
                          : 1;
                      if (aMultiExp !== bMultiExp) return aMultiExp - bMultiExp;
                      return aId - bId;
                    })
                    .map(([medId, medLots]) => {
                      const medName = medLots[0]?.medicine.name ?? "";
                      const expCount = medLots.filter((x) => x.isExpired).length;
                      return (
                        <option key={medId} value={String(medId)}>
                          TH{String(medId).padStart(4, "0")} — {medName} (
                          {medLots.length} lô
                          {expCount > 0 ? ` • ${expCount} lô hết hạn` : ""})
                        </option>
                      );
                    })}
                </select>
              </div>

              {/* Stocktake Filter Tabs (Tất cả | Khớp | Lệch) */}
              <div className="flex items-center gap-1">
                {[
                  {
                    id: "ALL" as const,
                    label: `Tất cả (${activeRowsWithMeta.length})`,
                  },
                  { id: "MATCH" as const, label: `Khớp (${matchCount})` },
                  { id: "DIFF" as const, label: `Lệch (${diffCount})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCountTab(t.id)}
                    className={`kv-tab-btn !py-1.5 ${
                      countTab === t.id ? "active" : ""
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="kv-table">
                <thead>
                  <tr className="kv-thead-Row">
                    <th className="w-9 text-center">STT</th>
                    <th className="w-[26%] min-w-[220px]">
                      1. Chọn Thuốc kiểm kê
                    </th>
                    <th className="w-[25%] min-w-[225px]">
                      2. Các lô của thuốc (Tích chọn / Loại bỏ)
                    </th>
                    <th className="text-right w-[90px] whitespace-nowrap">
                      Tồn kho
                    </th>
                    <th className="text-right w-[100px] whitespace-nowrap">
                      Thực tế *
                    </th>
                    <th className="text-right w-[75px] whitespace-nowrap">
                      SL lệch
                    </th>
                    <th className="w-[26%] min-w-[220px]">Lý do chênh lệch</th>
                    <th className="w-9 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {medicineGroups.map((group, groupIdx) => {
                    const currentMedId = group.medicineId;
                    const allMedLotsInInventory = lots
                      .filter((l) => l.medicineId === currentMedId)
                      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
                    const missingMedLots = allMedLotsInInventory.filter(
                      (ml) => !createRows.some((cr) => cr.batchId === ml.id)
                    );

                    return (
                      <React.Fragment key={`${currentMedId}-${groupIdx}`}>
                        {group.rows.map((row, subIdx) => {
                          const isFirstInGroup = subIdx === 0;
                          const isIncluded = row.isIncluded;

                          return (
                            <tr
                              key={row.batchId}
                              className={`align-top ${
                                isIncluded
                                  ? "hover:bg-[#f8fafd]"
                                  : "bg-[#f8fafc] opacity-60"
                              }`}
                            >
                              {isFirstInGroup && (
                                <td
                                  rowSpan={group.rows.length}
                                  className="text-center text-[#677484] font-semibold tabular-nums pt-3.5 border-r border-[#edf5f6] bg-white"
                                >
                                  {groupIdx + 1}
                                </td>
                              )}

                              {/* CỘT 1: CHỌN THUỐC (Gộp theo thuốc — tự động hiện tất cả các lô của thuốc bên phải) */}
                              {isFirstInGroup && (
                                <td
                                  rowSpan={group.rows.length}
                                  className="py-2.5 border-r border-[#edf5f6] bg-white align-top"
                                >
                                  <div className="flex flex-col gap-1.5">
                                    <WebSelect
                                      value={currentMedId}
                                      onChange={(val) => {
                                        const nextMedId = Number(val);
                                        const nextMedLots = lots
                                          .filter(
                                            (l) => l.medicineId === nextMedId
                                          )
                                          .sort((a, b) =>
                                            a.expiryDate.localeCompare(
                                              b.expiryDate
                                            )
                                          );
                                        if (nextMedLots.length === 0) return;

                                        setCreateRows((prev) => {
                                          const oldBatchIds = new Set(
                                            group.rows.map((r) => r.batchId)
                                          );
                                          const nextBatchIds = new Set(
                                            nextMedLots.map((l) => l.id)
                                          );
                                          const newMedRows = nextMedLots.map(
                                            (l) => ({
                                              batchId: l.id,
                                              actualQuantity: l.isExpired
                                                ? 0
                                                : l.stockQuantity,
                                              reason: l.isExpired
                                                ? "Xuất hủy lô hết hạn"
                                                : "",
                                              included: true,
                                            })
                                          );

                                          const out: typeof prev = [];
                                          let replaced = false;
                                          for (const item of prev) {
                                            if (oldBatchIds.has(item.batchId)) {
                                              if (!replaced) {
                                                out.push(...newMedRows);
                                                replaced = true;
                                              }
                                            } else if (
                                              !nextBatchIds.has(item.batchId)
                                            ) {
                                              out.push(item);
                                            }
                                          }
                                          return out;
                                        });
                                      }}
                                      options={uniqueMedicineOptions}
                                      placeholder="Tìm theo mã, tên thuốc..."
                                    />

                                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#5c7a86] px-0.5">
                                      <span>
                                        Có{" "}
                                        <strong className="text-[#086880]">
                                          {allMedLotsInInventory.length} lô
                                        </strong>{" "}
                                        trong kho
                                      </span>
                                      {missingMedLots.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setCreateRows((prev) => [
                                              ...prev,
                                              ...missingMedLots.map((sl) => ({
                                                batchId: sl.id,
                                                actualQuantity: sl.isExpired
                                                  ? 0
                                                  : sl.stockQuantity,
                                                reason: sl.isExpired
                                                  ? "Xuất hủy lô hết hạn"
                                                  : "",
                                                included: true,
                                              })),
                                            ])
                                          }
                                          className="text-[#086880] font-semibold hover:underline cursor-pointer"
                                        >
                                          + Hiện đủ {allMedLotsInInventory.length}{" "}
                                          lô
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              )}

                              {/* CỘT 2: DANH SÁCH TẤT CẢ CÁC LÔ CỦA THUỐC ĐÓ (Có checkbox tích chọn kiểm / bỏ qua & nút Loại bỏ lô hết hạn) */}
                              <td className="py-2.5">
                                <div className="flex items-start gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={isIncluded}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setCreateRows((prev) =>
                                        prev.map((r, i) =>
                                          i === row.idx
                                            ? { ...r, included: checked }
                                            : r
                                        )
                                      );
                                    }}
                                    title="Tích chọn để đưa lô này vào phiếu kiểm kê (bỏ tích nếu không muốn kiểm lô này)"
                                    className="mt-1 w-4 h-4 accent-[#086880] cursor-pointer shrink-0"
                                  />
                                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#cbd5e1] font-mono font-bold text-[#0f172a] text-[12.5px] tabular-nums">
                                        Lô {row.lot?.batchNumber ?? "—"}
                                      </span>
                                      {row.lot?.isExpired ? (
                                        <span className="kv-badge kv-badge-danger !text-[11px]">
                                          Đã hết hạn
                                        </span>
                                      ) : (
                                        <span className="kv-badge kv-badge-success !text-[11px]">
                                          Còn hạn
                                        </span>
                                      )}
                                      {!isIncluded && (
                                        <span className="kv-badge kv-badge-gray !text-[11px]">
                                          Bỏ qua lô này
                                        </span>
                                      )}
                                    </div>

                                    {row.lot && (
                                      <div className="text-[11.5px] text-[#5c7a86]">
                                        HSD:{" "}
                                        <strong
                                          className={
                                            row.lot.isExpired
                                              ? "text-[#dc2626]"
                                              : "text-[#14171a]"
                                          }
                                        >
                                          {formatDateVn(row.lot.expiryDate)}
                                        </strong>
                                      </div>
                                    )}

                                    {isIncluded &&
                                      row.lot?.isExpired &&
                                      row.actualQuantity > 0 && (
                                        <div className="pt-0.5">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setCreateRows((prev) =>
                                                prev.map((r, i) =>
                                                  i === row.idx
                                                    ? {
                                                        ...r,
                                                        actualQuantity: 0,
                                                        reason:
                                                          "Xuất hủy lô hết hạn",
                                                      }
                                                    : r
                                                )
                                              )
                                            }
                                            className="px-2 py-0.5 rounded border bg-[#fef2f2] border-[#fecaca] text-[#dc2626] hover:bg-[#fee2e2] text-[11px] font-semibold cursor-pointer"
                                          >
                                            Loại bỏ lô hết hạn
                                          </button>
                                        </div>
                                      )}
                                  </div>
                                </div>
                              </td>

                              <td className="text-right font-semibold tabular-nums text-[#25292e] pt-3.5 whitespace-nowrap">
                                {row.sysQty} {row.lot?.medicine.unit ?? ""}
                              </td>

                              <td className="py-2.5 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  required={isIncluded}
                                  disabled={!isIncluded}
                                  value={row.actualQuantity}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    setCreateRows((prev) =>
                                      prev.map((r, i) =>
                                        i === row.idx
                                          ? { ...r, actualQuantity: val }
                                          : r
                                      )
                                    );
                                  }}
                                  className="input-standard w-24 text-right font-bold tabular-nums disabled:bg-[#f1f5f9]"
                                />
                              </td>

                              <td className="text-right font-bold tabular-nums pt-3.5 whitespace-nowrap">
                                {isIncluded ? (
                                  <span
                                    className={
                                      row.diff === 0
                                        ? "text-[#2f6314]"
                                        : row.diff > 0
                                          ? "text-[#086880]"
                                          : "text-[#dc2626]"
                                    }
                                  >
                                    {row.diff > 0 ? `+${row.diff}` : row.diff}
                                  </span>
                                ) : (
                                  <span className="text-[#94a3b8]">—</span>
                                )}
                              </td>

                              <td className="py-2.5">
                                {isIncluded ? (
                                  <div className="flex flex-col gap-1.5">
                                    <textarea
                                      rows={row.reason.length > 34 ? 2 : 1}
                                      placeholder={
                                        row.diff !== 0
                                          ? "Nhập lý do chênh lệch *"
                                          : "Khớp số liệu (ghi chú thêm nếu cần)"
                                      }
                                      value={row.reason}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setCreateRows((prev) =>
                                          prev.map((r, i) =>
                                            i === row.idx
                                              ? { ...r, reason: val }
                                              : r
                                          )
                                        );
                                      }}
                                      className={`input-standard w-full !h-auto min-h-[34px] py-1.5 px-2.5 leading-snug resize-y break-words ${
                                        row.diff !== 0 && !row.reason.trim()
                                          ? "border-[#dc2626] bg-[#fffafa]"
                                          : ""
                                      }`}
                                    />
                                    {row.diff !== 0 && (
                                      <div className="flex flex-wrap items-center gap-1">
                                        {[
                                          "Xuất hủy lô hết hạn",
                                          "Hư hỏng / Rách vỉ",
                                          "Sai lệch kiểm đếm kỳ trước",
                                          "Hao hụt bảo quản",
                                        ].map((preset) => (
                                          <button
                                            key={preset}
                                            type="button"
                                            onClick={() =>
                                              setCreateRows((prev) =>
                                                prev.map((r, i) =>
                                                  i === row.idx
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
                                ) : (
                                  <span className="text-[12px] text-[#94a3b8] pt-1.5 block">
                                    Không đưa lô này vào phiếu kiểm
                                  </span>
                                )}
                              </td>

                              {isFirstInGroup && (
                                <td
                                  rowSpan={group.rows.length}
                                  className="text-center pt-3 border-l border-[#edf5f6] bg-white"
                                >
                                  <button
                                    type="button"
                                    disabled={medicineGroups.length <= 1}
                                    onClick={() => {
                                      const groupBatchIds = new Set(
                                        group.rows.map((r) => r.batchId)
                                      );
                                      setCreateRows((prev) =>
                                        prev.filter(
                                          (r) => !groupBatchIds.has(r.batchId)
                                        )
                                      );
                                    }}
                                    title="Bỏ loại thuốc này khỏi phiếu kiểm kê"
                                    className="text-[#677484] hover:text-[#dc2626] disabled:opacity-30 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      delete
                                    </span>
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT PANE (kv2Right): Stocktake Summary & Dual Actions */}
          <aside className="kv2Right">
            <div className="flex flex-col gap-4">
              <div className="pb-3 border-b border-[#e2e8f0] flex items-center justify-between">
                <span className="text-[13.5px] font-bold text-[#14171a]">
                  Tổng hợp kiểm đếm
                </span>
                <span className="kv-badge kv-badge-primary">Kiểm kê lô</span>
              </div>

              <div className="bg-[#f8fafd] rounded-lg border border-[#e2e8f0] p-3.5 flex flex-col gap-2.5 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-[#677484]">Người kiểm đếm:</span>
                  <strong className="text-[#14171a]">
                    {currentUser.fullName}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#677484]">Số lô kiểm đếm:</span>
                  <strong className="text-[#14171a] tabular-nums">
                    {activeRowsWithMeta.length} lô
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#677484]">Số lô khớp:</span>
                  <strong className="text-[#2f6314] tabular-nums">
                    {activeRowsWithMeta.filter((r) => r.diff === 0).length} lô
                  </strong>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#e2e8f0]">
                  <span className="font-semibold text-[#14171a]">
                    Số lô chênh lệch:
                  </span>
                  <strong
                    className={`text-[14px] tabular-nums ${
                      activeRowsWithMeta.some((r) => r.diff !== 0)
                        ? "text-[#dc2626]"
                        : "text-[#2f6314]"
                    }`}
                  >
                    {activeRowsWithMeta.filter((r) => r.diff !== 0).length} lô
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-4 border-t border-[#e2e8f0]">
              {canApprove ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleSaveStocktake(true, true)}
                    className="kv-btn kv-btn-success w-full h-10 justify-center font-semibold"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      task_alt
                    </span>
                    <span>Hoàn tất &amp; Duyệt cân bằng kho ngay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveStocktake(false)}
                    className="kv-btn kv-btn-outline w-full h-9 justify-center font-medium"
                  >
                    <span className="material-symbols-outlined text-[17px]">
                      save
                    </span>
                    <span>Lưu tạm biên bản</span>
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveStocktake(false)}
                    className="kv-btn kv-btn-outline h-9 justify-center font-medium"
                  >
                    <span className="material-symbols-outlined text-[17px]">
                      save
                    </span>
                    <span>Lưu tạm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveStocktake(true, false)}
                    className="kv-btn kv-btn-primary h-9 justify-center font-semibold"
                  >
                    <span className="material-symbols-outlined text-[17px]">
                      send
                    </span>
                    <span>Gửi Quản lý duyệt</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // MASTER LIST MODE: 2-COLUMN FILTER + EXPANDABLE TABLE (stocktake-list.html)
  // ==========================================================================
  return (
    <div className="kv-page">
      {feedback && (
        <div
          className={`mb-3 px-4 py-2.5 rounded-md text-[13px] font-medium flex items-center justify-between ${
            feedback.type === "error"
              ? "bg-[#ffe5e5] text-[#990000] border border-[#ffc9c9]"
              : "bg-[#e8f6f8] text-[#004392] border border-[#b3d4fc]"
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
          <h1 className="kv-heading-page">Phiếu Kiểm kê Kho</h1>

          <div className="relative flex-1 max-w-[420px]">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#677484]">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã phiếu KK, người kiểm, tên thuốc, số lô..."
              className="input-standard pl-9 w-full h-[34px]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canCreateAndSubmit && (
            <button
              type="button"
              onClick={() => {
                if (lots.length > 0) {
                  const firstLot = lots[0]!;
                  setSelectedMedForCount("ALL");
                  setCreateRows([
                    {
                      batchId: firstLot.id,
                      actualQuantity: firstLot.stockQuantity,
                      reason: "",
                    },
                  ]);
                }
                setShowCreate(true);
              }}
              className="kv-btn kv-btn-success"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Kiểm kho</span>
            </button>
          )}
        </div>
      </div>

      {/* 2-COLUMN CONTENT SPLIT */}
      <div className="kv-main-content">
        {/* LEFT FILTER RAIL */}
        <aside className="kv-sidebar-filter">
          {/* Card 1: Trạng thái phiếu kiểm kê */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${statusFilter ? "blue-dot" : ""}`}
              >
                Trạng thái kiểm kê
              </h6>
            </div>
            <div className="kv-card-body">
              {[
                { v: "", label: "Tất cả" },
                { v: "NHAP", label: "Đang kiểm đếm" },
                { v: "CHO_DUYET", label: "Chờ phê duyệt" },
                { v: "KIEM_TRA_LAI", label: "Cần đếm lại" },
                { v: "DA_DUYET", label: "Đã cân bằng kho" },
              ].map((s) => (
                <label key={s.v} className="kv-radio-row">
                  <input
                    type="radio"
                    name="stStatusFilter"
                    checked={statusFilter === s.v}
                    onChange={() => setStatusFilter(s.v)}
                  />
                  <span>{s.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Card 2: Tình trạng lệch */}
          <div className="kv-card">
            <div className="kv-card-header">
              <h6
                className={`kv-card-title ${
                  diffFilter !== "ALL" ? "blue-dot" : ""
                }`}
              >
                Chênh lệch kiểm đếm
              </h6>
            </div>
            <div className="kv-card-body">
              {[
                { v: "ALL", label: "Tất cả phiếu" },
                { v: "HAS_DIFF", label: "Có lô chênh lệch (≠ 0)" },
                { v: "MATCHED", label: "Khớp 100% tồn sổ sách" },
              ].map((opt) => (
                <label key={opt.v} className="kv-radio-row">
                  <input
                    type="radio"
                    name="stDiffFilter"
                    checked={diffFilter === opt.v}
                    onChange={() =>
                      setDiffFilter(opt.v as "ALL" | "HAS_DIFF" | "MATCHED")
                    }
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* RIGHT DATA GRID WITH INLINE EXPANDABLE DETAIL */}
        <section className="kv-table-wrap">
          <div className="overflow-x-auto">
            <table className="kv-table">
              <thead>
                <tr className="kv-thead-Row">
                  <th className="w-8"></th>
                  <th>Mã kiểm kho</th>
                  <th>Thời gian tạo</th>
                  <th>Ngày cân bằng</th>
                  <th>Người kiểm</th>
                  <th>Người duyệt</th>
                  <th className="text-right">Số lô kiểm</th>
                  <th className="text-right">Lô chênh lệch</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-12 text-center text-[#677484]"
                    >
                      Đang tải danh sách phiếu kiểm kê...
                    </td>
                  </tr>
                ) : filteredStocktakes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-12 text-center text-[#677484]"
                    >
                      Không có phiếu kiểm kê phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredStocktakes.map((st) => {
                    const isExpanded = expandedId === st.id;
                    const diffItemsCount = st.items.filter(
                      (it) => it.discrepancy !== 0
                    ).length;

                    return (
                      <React.Fragment key={st.id}>
                        <tr
                          onClick={() =>
                            setExpandedId((prev) =>
                              prev === st.id ? null : st.id
                            )
                          }
                          className={`kv-data-row ${
                            isExpanded ? "is-expanded" : ""
                          }`}
                        >
                          <td className="text-center text-[#677484]">
                            <span className="material-symbols-outlined text-[18px] align-middle">
                              {isExpanded ? "expand_more" : "chevron_right"}
                            </span>
                          </td>
                          <td className="font-bold text-[#086880] tabular-nums">
                            KK-{String(st.id).padStart(4, "0")}
                          </td>
                          <td className="tabular-nums text-[#25292e]">
                            {formatDateTimeVn(st.createdAt)}
                          </td>
                          <td className="tabular-nums text-[#25292e]">
                            {formatDateTimeVn(st.completedAt)}
                          </td>
                          <td className="font-medium text-[#14171a]">
                            {st.creator.fullName}
                          </td>
                          <td className="text-[#25292e]">
                            {st.approver?.fullName ?? "—"}
                          </td>
                          <td className="text-right font-bold tabular-nums">
                            {st.items.length} lô
                          </td>
                          <td className="text-right font-bold tabular-nums">
                            <span
                              className={
                                diffItemsCount === 0
                                  ? "text-[#2f6314]"
                                  : "text-[#dc2626]"
                              }
                            >
                              {diffItemsCount === 0
                                ? "Khớp"
                                : `${diffItemsCount} lô`}
                            </span>
                          </td>
                          <td>
                            {st.status === "DA_DUYET" ? (
                              <span className="kv-badge kv-badge-success">
                                Đã cân bằng kho
                              </span>
                            ) : st.status === "CHO_DUYET" ? (
                              <span className="kv-badge kv-badge-primary">
                                Chờ phê duyệt
                              </span>
                            ) : st.status === "KIEM_TRA_LAI" ? (
                              <span className="kv-badge kv-badge-danger">
                                Yêu cầu đếm lại
                              </span>
                            ) : (
                              <span className="kv-badge kv-badge-warning">
                                Phiếu tạm
                              </span>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={9} className="kv-detail-cell">
                              <div className="kv-detail-tabs">
                                <span className="kv-tab-btn active">
                                  <span className="material-symbols-outlined text-[16px]">
                                    fact_check
                                  </span>
                                  <span>
                                    Chi tiết lô kiểm đếm ({st.items.length} lô)
                                  </span>
                                </span>
                              </div>

                              <div className="kv-detail-body flex flex-col gap-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex flex-wrap items-center gap-4 text-[13px]">
                                    <span>
                                      Mã kiểm kho:{" "}
                                      <strong className="text-[#086880] tabular-nums">
                                        KK-{String(st.id).padStart(4, "0")}
                                      </strong>
                                    </span>
                                    <span>
                                      Người kiểm:{" "}
                                      <strong>{st.creator.fullName}</strong>
                                    </span>
                                    {st.approver && (
                                      <span>
                                        Người duyệt:{" "}
                                        <strong>{st.approver.fullName}</strong>
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <Link
                                      href={`/stocktakes/${st.id}`}
                                      className="kv-btn kv-btn-outline"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        open_in_new
                                      </span>
                                      <span>
                                        {st.status !== "DA_DUYET"
                                          ? canApprove
                                            ? "Mở rà soát & Phê duyệt"
                                            : "Mở trang cập nhật đếm"
                                          : "Xem trang chi tiết"}
                                      </span>
                                    </Link>

                                    {!canApprove &&
                                      canCreateAndSubmit &&
                                      (st.status === "NHAP" ||
                                        st.status === "KIEM_TRA_LAI") && (
                                        <button
                                          type="button"
                                          onClick={() => handleSubmit(st.id)}
                                          className="kv-btn kv-btn-primary"
                                        >
                                          <span className="material-symbols-outlined text-[17px]">
                                            send
                                          </span>
                                          <span>
                                            {st.status === "KIEM_TRA_LAI"
                                              ? "Gửi duyệt lại"
                                              : "Gửi phê duyệt"}
                                          </span>
                                        </button>
                                      )}

                                    {canApprove &&
                                      st.status !== "DA_DUYET" && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleApprove(st.id)}
                                            className="kv-btn kv-btn-success"
                                          >
                                            <span className="material-symbols-outlined text-[17px]">
                                              check_circle
                                            </span>
                                            <span>
                                              Duyệt &amp; Cân bằng kho
                                            </span>
                                          </button>
                                          {st.status === "CHO_DUYET" && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleRecheck(st.id)
                                              }
                                              className="kv-btn kv-btn-outline text-[#dc2626]"
                                            >
                                              <span className="material-symbols-outlined text-[17px]">
                                                replay
                                              </span>
                                              <span>Yêu cầu đếm lại</span>
                                            </button>
                                          )}
                                        </>
                                      )}
                                  </div>
                                </div>

                                <div className="border border-[#e2e8f0] rounded-md overflow-hidden">
                                  <table className="kv-table">
                                    <thead>
                                      <tr className="bg-[#f7f8f9] border-b border-[#e2e8f0]">
                                        <th className="w-12">STT</th>
                                        <th>Số lô</th>
                                        <th>Tên thuốc</th>
                                        <th>Hạn sử dụng</th>
                                        <th className="text-right">
                                          Tồn hệ thống
                                        </th>
                                        <th className="text-right">Thực tế</th>
                                        <th className="text-right">SL lệch</th>
                                        <th>Lý do</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#e2e8f0]">
                                      {st.items.map((it, idx) => (
                                        <tr key={it.id}>
                                          <td className="text-[#677484] tabular-nums">
                                            {idx + 1}
                                          </td>
                                          <td className="font-bold tabular-nums">
                                            {it.batch.batchNumber}
                                          </td>
                                          <td className="font-semibold text-[#14171a]">
                                            {it.batch.medicine.name}{" "}
                                            <span className="text-[#677484] font-normal">
                                              ({it.batch.medicine.unit})
                                            </span>
                                          </td>
                                          <td className="tabular-nums">
                                            {formatDateVn(it.batch.expiryDate)}
                                          </td>
                                          <td className="text-right font-medium tabular-nums">
                                            {it.systemQuantity}{" "}
                                            {it.batch.medicine.unit}
                                          </td>
                                          <td className="text-right font-bold tabular-nums">
                                            {it.actualQuantity}{" "}
                                            {it.batch.medicine.unit}
                                          </td>
                                          <td className="text-right font-bold tabular-nums">
                                            <span
                                              className={
                                                it.discrepancy === 0
                                                  ? "text-[#2f6314]"
                                                  : "text-[#dc2626]"
                                              }
                                            >
                                              {it.discrepancy > 0
                                                ? `+${it.discrepancy}`
                                                : it.discrepancy}{" "}
                                              {it.batch.medicine.unit}
                                            </span>
                                          </td>
                                          <td>
                                            {it.reason ?? "Khớp số liệu"}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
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
