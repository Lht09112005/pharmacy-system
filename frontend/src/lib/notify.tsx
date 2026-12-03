"use client";

import React, { useEffect, useState, useCallback } from "react";

export type NotifyType = "success" | "error" | "warning" | "info";
export type ConfirmVariant = "primary" | "success" | "danger" | "warning";

export interface ToastItem {
  id: string;
  type: NotifyType;
  title?: string;
  message: string;
  durationMs: number;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmVariant;
}

interface ActiveConfirmState extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

type ToastListener = (toasts: ToastItem[]) => void;
type ConfirmListener = (confirmState: ActiveConfirmState | null) => void;

let memoryToasts: ToastItem[] = [];
let activeConfirm: ActiveConfirmState | null = null;
const toastListeners = new Set<ToastListener>();
const confirmListeners = new Set<ConfirmListener>();

function emitToasts() {
  const snapshot = [...memoryToasts];
  toastListeners.forEach((fn) => fn(snapshot));
}

function emitConfirm() {
  confirmListeners.forEach((fn) => fn(activeConfirm));
}

function pushToast(
  type: NotifyType,
  message: string,
  title?: string,
  durationMs = 3600
) {
  if (!message) return;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const item: ToastItem = { id, type, title, message, durationMs };
  memoryToasts = [item, ...memoryToasts].slice(0, 4);
  emitToasts();

  if (durationMs > 0 && typeof window !== "undefined") {
    window.setTimeout(() => {
      dismissToast(id);
    }, durationMs);
  }
}

export function dismissToast(id: string) {
  memoryToasts = memoryToasts.filter((t) => t.id !== id);
  emitToasts();
}

function openConfirm(
  optionsOrMessage: ConfirmOptions | string
): Promise<boolean> {
  const opts: ConfirmOptions =
    typeof optionsOrMessage === "string"
      ? { message: optionsOrMessage }
      : optionsOrMessage;

  return new Promise<boolean>((resolve) => {
    if (activeConfirm) {
      activeConfirm.resolve(false);
    }
    activeConfirm = {
      title: opts.title ?? "Xác nhận thao tác",
      message: opts.message,
      confirmText: opts.confirmText ?? "Xác nhận",
      cancelText: opts.cancelText ?? "Hủy bỏ",
      variant: opts.variant ?? "primary",
      resolve,
    };
    emitConfirm();
  });
}

function closeConfirm(result: boolean) {
  if (!activeConfirm) return;
  const current = activeConfirm;
  activeConfirm = null;
  emitConfirm();
  current.resolve(result);
}

/**
 * Thư viện thông báo & hộp thoại xác nhận dùng chung toàn hệ thống Nhà thuốc Minh Đức.
 * Có thể gọi trực tiếp ở bất kỳ đâu:
 * - notify.success("Đã lưu thành công!")
 * - notify.error("Không thể xóa dữ liệu.")
 * - const ok = await notify.confirm({ title: "Xác nhận", message: "..." })
 */
export const notify = {
  success: (message: string, title?: string) =>
    pushToast("success", message, title),
  error: (message: string, title?: string) =>
    pushToast("error", message, title, 4800),
  warning: (message: string, title?: string) =>
    pushToast("warning", message, title, 4200),
  info: (message: string, title?: string) =>
    pushToast("info", message, title, 3600),
  confirm: (options: ConfirmOptions | string) => openConfirm(options),
  dismiss: dismissToast,
};

export function useNotify() {
  return notify;
}

const TOAST_META: Record<
  NotifyType,
  {
    defaultTitle: string;
    icon: string;
    accentBar: string;
    iconBox: string;
    titleColor: string;
  }
> = {
  success: {
    defaultTitle: "Thành công",
    icon: "check_circle",
    accentBar: "bg-[#16a34a]",
    iconBox: "bg-[#f0fdf4] text-[#16a34a]",
    titleColor: "text-[#15803d]",
  },
  error: {
    defaultTitle: "Không thể thực hiện",
    icon: "error",
    accentBar: "bg-[#dc2626]",
    iconBox: "bg-[#fef2f2] text-[#dc2626]",
    titleColor: "text-[#b91c1c]",
  },
  warning: {
    defaultTitle: "Cảnh báo",
    icon: "warning",
    accentBar: "bg-[#d97706]",
    iconBox: "bg-[#fffbeb] text-[#d97706]",
    titleColor: "text-[#b45309]",
  },
  info: {
    defaultTitle: "Thông báo hệ thống",
    icon: "info",
    accentBar: "bg-[#086880]",
    iconBox: "bg-[#e8f6f8] text-[#086880]",
    titleColor: "text-[#086880]",
  },
};

const CONFIRM_META: Record<
  ConfirmVariant,
  {
    icon: string;
    iconBox: string;
    btnClass: string;
  }
> = {
  primary: {
    icon: "help",
    iconBox: "bg-[#e8f6f8] text-[#086880]",
    btnClass: "kv-btn kv-btn-primary",
  },
  success: {
    icon: "task_alt",
    iconBox: "bg-[#f0fdf4] text-[#16a34a]",
    btnClass: "kv-btn kv-btn-success",
  },
  danger: {
    icon: "warning",
    iconBox: "bg-[#fef2f2] text-[#dc2626]",
    btnClass: "kv-btn kv-btn-danger",
  },
  warning: {
    icon: "report",
    iconBox: "bg-[#fffbeb] text-[#d97706]",
    btnClass: "kv-btn kv-btn-primary",
  },
};

export function NotificationViewport() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ActiveConfirmState | null>(
    null
  );

  useEffect(() => {
    const onToast: ToastListener = (next) => setToasts(next);
    const onConfirm: ConfirmListener = (next) => setConfirmDialog(next);
    toastListeners.add(onToast);
    confirmListeners.add(onConfirm);
    return () => {
      toastListeners.delete(onToast);
      confirmListeners.delete(onConfirm);
    };
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!confirmDialog) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeConfirm(false);
      } else if (e.key === "Enter") {
        e.preventDefault();
        closeConfirm(true);
      }
    },
    [confirmDialog]
  );

  useEffect(() => {
    if (!confirmDialog) return;
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmDialog, handleKeyDown]);

  return (
    <>
      {/* TOP-RIGHT TOAST STACK */}
      {toasts.length > 0 && (
        <div
          className="fixed top-16 right-5 z-[9999] flex flex-col gap-2.5 w-full max-w-[390px] pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((t) => {
            const meta = TOAST_META[t.type];
            return (
              <div
                key={t.id}
                className="pointer-events-auto relative overflow-hidden rounded-xl bg-white border border-[#e2e8f0] shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16)] flex items-start gap-3 p-3.5 pl-4 transition-all"
              >
                <div
                  className={`absolute left-0 top-0 bottom-0 w-1 ${meta.accentBar}`}
                />
                <div
                  className={`w-8 h-8 rounded-lg ${meta.iconBox} flex items-center justify-center shrink-0 mt-0.5`}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {meta.icon}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div
                    className={`text-[13px] font-bold leading-snug ${meta.titleColor}`}
                  >
                    {t.title || meta.defaultTitle}
                  </div>
                  <div className="text-[12.5px] text-[#334155] mt-0.5 leading-relaxed break-words">
                    {t.message}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="w-6 h-6 rounded-md text-[#94a3b8] hover:text-[#334155] hover:bg-[#f1f5f9] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Đóng thông báo"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    close
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* UNIFIED WEB-TEMPLATE CONFIRMATION MODAL */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-[10000] bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => closeConfirm(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#e2e8f0] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.25)] w-full max-w-[430px] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-xl ${
                  CONFIRM_META[confirmDialog.variant ?? "primary"].iconBox
                } flex items-center justify-center shrink-0`}
              >
                <span className="material-symbols-outlined text-[22px]">
                  {CONFIRM_META[confirmDialog.variant ?? "primary"].icon}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-[15.5px] font-bold text-[#0f172a] m-0 leading-snug">
                  {confirmDialog.title}
                </h3>
                <p className="text-[13px] text-[#475569] mt-1.5 mb-0 leading-relaxed">
                  {confirmDialog.message}
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                className="kv-btn kv-btn-outline h-9 px-4 text-[13px] font-medium cursor-pointer"
              >
                {confirmDialog.cancelText ?? "Hủy bỏ"}
              </button>
              <button
                type="button"
                onClick={() => closeConfirm(true)}
                className={`${
                  CONFIRM_META[confirmDialog.variant ?? "primary"].btnClass
                } h-9 px-4 text-[13px] font-semibold cursor-pointer`}
              >
                {confirmDialog.confirmText ?? "Xác nhận"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
