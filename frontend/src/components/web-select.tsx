"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";

export interface WebSelectOption<T extends string | number = string> {
  value: T;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeTone?: "teal" | "green" | "amber" | "gray";
  icon?: string;
}

interface WebSelectProps<T extends string | number = string> {
  value: T;
  options: WebSelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  tone?: "default" | "teal" | "green";
  ariaLabel?: string;
}

const TONE_TRIGGER_CLS: Record<"default" | "teal" | "green", string> = {
  default:
    "bg-white border-[#cfd3d8] text-[#072a36] hover:border-[#086880]",
  teal: "bg-[#f0f9fa] border-[#086880]/35 text-[#086880] hover:border-[#086880]",
  green:
    "bg-[#f2f9ec] border-[#5ea632]/50 text-[#2f6314] hover:border-[#5ea632]",
};

const BADGE_TONE_CLS: Record<"teal" | "green" | "amber" | "gray", string> = {
  teal: "bg-[#e8f6f8] text-[#086880]",
  green: "bg-[#f0fdf4] text-[#15803d]",
  amber: "bg-[#fffbeb] text-[#b45309]",
  gray: "bg-[#f1f5f9] text-[#475569]",
};

export function WebSelect<T extends string | number = string>({
  value,
  options,
  onChange,
  placeholder = "Chọn...",
  className = "",
  menuClassName = "",
  tone = "default",
  ariaLabel,
}: WebSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({ top: 0, left: 0, width: 280, maxHeight: 340 });

  const selected = options.find((opt) => opt.value === value);
  const showSearch = options.length > 7;

  const filteredOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
        (opt.badge && opt.badge.toLowerCase().includes(q))
    );
  }, [options, filterText]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const desiredWidth = Math.min(Math.max(rect.width, 320), viewportW - 24);
    const left = Math.max(
      12,
      Math.min(rect.left, viewportW - desiredWidth - 12)
    );

    const spaceBelow = viewportH - rect.bottom - 14;
    const spaceAbove = rect.top - 14;

    if (spaceBelow >= 240 || spaceBelow >= spaceAbove) {
      const maxH = Math.max(180, Math.min(360, spaceBelow));
      setMenuPos({
        top: rect.bottom + 4,
        left,
        width: desiredWidth,
        maxHeight: maxH,
      });
    } else {
      const maxH = Math.max(180, Math.min(360, spaceAbove));
      setMenuPos({
        top: Math.max(10, rect.top - maxH - 4),
        left,
        width: desiredWidth,
        maxHeight: maxH,
      });
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setFilterText("");
      return;
    }
    updatePosition();
    if (showSearch) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 15);
    }

    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function handleScrollOrResize(e: Event) {
      // Do not recalculate when scrolling inside the dropdown menu itself
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    }

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, updatePosition, showSearch]);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          if (!open) updatePosition();
          setOpen((prev) => !prev);
        }}
        className={`w-full h-[34px] px-2.5 rounded-lg border text-left flex items-center justify-between gap-2 text-[12.5px] font-semibold transition-all cursor-pointer ${
          TONE_TRIGGER_CLS[tone]
        } ${open ? "ring-2 ring-[#086880]/15 border-[#086880]" : ""}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1">
          {selected?.icon && (
            <span className="material-symbols-outlined text-[16px] shrink-0">
              {selected.icon}
            </span>
          )}
          <span className="truncate">
            {selected ? selected.label : placeholder}
          </span>
          {selected?.badge && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold tabular-nums shrink-0 ${
                BADGE_TONE_CLS[selected.badgeTone ?? "gray"]
              }`}
            >
              {selected.badge}
            </span>
          )}
        </span>
        <span
          className={`material-symbols-outlined text-[18px] text-[#64748b] shrink-0 transition-transform ${
            open ? "rotate-180 text-[#086880]" : ""
          }`}
        >
          expand_more
        </span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              maxHeight: `${menuPos.maxHeight}px`,
            }}
            className={`max-w-[440px] rounded-xl bg-white border border-[#cbd5e1] shadow-[0_16px_40px_-6px_rgba(15,23,42,0.28)] z-[9995] flex flex-col overflow-hidden ${menuClassName}`}
          >
            {showSearch && (
              <div className="p-2 border-b border-[#e2e8f0] bg-[#f8fafc] shrink-0">
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-2.5 text-[16px] text-[#64748b] pointer-events-none">
                    search
                  </span>
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder={`Tìm trong ${options.length} mục...`}
                    className="w-full h-8 pl-8 pr-7 rounded-md border border-[#cbd5e1] bg-white text-[12px] text-[#0f172a] focus:outline-none focus:border-[#086880]"
                  />
                  {filterText && (
                    <button
                      type="button"
                      onClick={() => setFilterText("")}
                      className="absolute right-2 text-[#64748b] hover:text-[#0f172a] cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        close
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              style={{
                maxHeight: `${showSearch ? menuPos.maxHeight - 50 : menuPos.maxHeight}px`,
              }}
              className="overflow-y-auto py-1 divide-y divide-[#f1f5f9]"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-6 text-center text-[12px] text-[#64748b]">
                  Không tìm thấy mục phù hợp.
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#e8f6f8] text-[#086880]"
                          : "text-[#0f172a] hover:bg-[#f8fafc]"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {opt.icon && (
                          <span
                            className={`material-symbols-outlined text-[17px] shrink-0 ${
                              isSelected ? "text-[#086880]" : "text-[#64748b]"
                            }`}
                          >
                            {opt.icon}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div
                            className={`text-[12.5px] truncate ${
                              isSelected
                                ? "font-bold text-[#086880]"
                                : "font-medium"
                            }`}
                          >
                            {opt.label}
                          </div>
                          {opt.sublabel && (
                            <div className="text-[11px] text-[#64748b] tabular-nums truncate">
                              {opt.sublabel}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                              BADGE_TONE_CLS[opt.badgeTone ?? "gray"]
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && (
                          <span className="material-symbols-outlined text-[17px] text-[#086880]">
                            check
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
