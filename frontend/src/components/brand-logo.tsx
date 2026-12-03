import React from "react";

export interface BrandLogoProps {
  /**
   * - "default": Dark teal & herbal green text on light surface (Header, Login right column)
   * - "light": White & bright herbal green text on dark/glass surface (Login left gallery, Dashboard hero)
   * - "compact": Compact header lockup
   * - "print": High-contrast receipt/print header
   */
  variant?: "default" | "light" | "compact" | "print";
  showAddress?: boolean;
  className?: string;
  markSize?: number;
}

/**
 * Biểu tượng chính thức của Nhà thuốc Minh Đức — TP. Hồ Chí Minh
 * Chữ thập y tế viền Xanh Cổ Vịt (#086880 - #004860) kết hợp Lá thảo dược & Trái tim Xanh Lá (#80C040).
 */
export function BrandLogoMark({
  size = 38,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="/logo-minh-duc-mark.png"
      alt="Biểu tượng Nhà thuốc Minh Đức"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none object-contain ${className}`}
    />
  );
}

export function BrandLogo({
  variant = "default",
  showAddress = true,
  className = "",
  markSize,
}: BrandLogoProps) {
  const isLight = variant === "light";
  const isCompact = variant === "compact";
  const isPrint = variant === "print";

  const resolvedSize = markSize ?? (isCompact ? 36 : isPrint ? 44 : 42);

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <div
        className={`shrink-0 flex items-center justify-center transition-transform duration-200 ${
          isLight
            ? "bg-white/95 p-1.5 rounded-xl shadow-[0_6px_18px_-4px_rgba(0,72,96,0.35)]"
            : ""
        }`}
      >
        <BrandLogoMark size={isLight ? resolvedSize - 6 : resolvedSize} />
      </div>

      <div className="flex flex-col leading-none justify-center">
        <span
          className={`uppercase font-extrabold tracking-[0.04em] ${
            isCompact
              ? "text-[10.5px]"
              : isPrint
                ? "text-[11.5px]"
                : "text-[11px]"
          } ${isLight ? "text-[#9BE156]" : "text-[#72B636]"}`}
        >
          NHÀ THUỐC
        </span>

        <span
          className={`uppercase font-black tracking-[0.02em] mt-0.5 ${
            isCompact
              ? "text-[15.5px]"
              : isPrint
                ? "text-[18px]"
                : "text-[17px]"
          } ${isLight ? "text-white" : "text-[#004860]"}`}
        >
          MINH ĐỨC
        </span>

        {showAddress && (
          <span
            className={`mt-1 font-medium tracking-tight ${
              isCompact ? "text-[10.5px]" : "text-[11px]"
            } ${
              isLight
                ? "text-white/80"
                : isPrint
                  ? "text-[#2C4C58]"
                  : "text-[#5C7A86]"
            }`}
          >
            TP. Hồ Chí Minh
          </span>
        )}
      </div>
    </div>
  );
}
