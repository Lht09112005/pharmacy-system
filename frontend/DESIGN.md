# DESIGN.md — Pharmacy Management System (Tâm Đức GPP ERP)

## Visual Direction
- **Mode**: `Operate` (Clinical Pharmacy ERP & POS)
- **Aesthetic**: High-signal, quiet, precision clinical workspace inspired by Linear, Stripe Dashboard, and KiotViet ERP (`pbakaus/impeccable` craft-floor compliant).
- **Theme Polarity**: Daylight-first (`#f8fafc` cool alabaster canvas, `#ffffff` crisp elevated surfaces, `#e2e8f0` hairline borders) optimized for brightly lit pharmacy counters.

## Typography
- **Primary Sans (`--font-sans`)**: `Be Vietnam Pro` — humanist Vietnamese geometric sans with superior diacritic legibility at compact table sizes (`12px`–`14px`).
- **Monospace (`--font-mono`)**: `JetBrains Mono` — used for batch codes (`Lô`), invoice codes, dates, and financial columns with `font-variant-numeric: tabular-nums`.
- **Icon Font**: `Material Symbols Outlined` — clinical and operational iconography at `15px`, `16px`, `17px`, `18px`, `19px`, `20px`, `24px`.
- **Type Scale**:
  - Micro / Badge: `11px` (`0.6875rem`)
  - Table Header / Meta: `12px` (`0.75rem`)
  - Body / Table Cell: `13px` (`0.8125rem`)
  - Subheading / Control: `14px` (`0.875rem`) / `15px` (`0.9375rem`)
  - Section Title: `16px` (`1rem`) / `17px` / `18px` (`1.125rem`) / `19px` / `20px` (`1.25rem`)
  - Page Heading / KPI Value: `22px` (`1.375rem`) / `24px` (`1.5rem`) / `28px` (`1.75rem`)

## Color Palette
- **Canvas & Surfaces**:
  - `--kv-bg`: `#f8fafc`
  - `--kv-surface`: `#ffffff`
  - `--kv-surface-muted`: `#f1f5f9`
  - `--kv-border`: `#e2e8f0`
  - `--kv-border-strong`: `#cbd5e1`
- **Text Hierarchy**:
  - `--kv-text`: `#0f172a`
  - `--kv-ink-secondary`: `#1e293b`
  - `--kv-text-secondary`: `#334155`
  - `--kv-slate`: `#475569`
  - `--kv-text-muted`: `#64748b`
  - `--kv-placeholder`: `#94a3b8`
- **Semantic & Accent Tokens**:
  - Primary Brand (`--kv-blue`): `#2563eb` (Hover: `#1d4ed8`, Deep: `#1e3a8a`, Soft: `#eff6ff`, Selection: `#dbeafe`, Focus ring: `rgba(37, 99, 235, 0.12)`)
  - Clinical Safe / Complete (`--kv-green`): `#059669` (Hover: `#047857`, Soft: `#ecfdf5`)
  - Near-Expiry / Warning (`--kv-orange`): `#d97706` (Soft: `#fffbeb`)
  - Expired / Danger (`--kv-red`): `#dc2626` (Soft: `#fef2f2`, Border: `#fecaca`, Hover Border: `#fca5a5`)

## Radius & Spacing Scale
- **Border Radius**: `4px`, `5px`, `6px`, `8px`, `10px`, `12px`, `9999px`
- **Spacing Rhythm**: `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `28px`, `32px`

## Guardrails (`pbakaus/impeccable`)
1. **Single-tier navigation**: One compact `56px` top bar (`app-shell.tsx`) with inline role switcher and direct `Bán thuốc` POS launcher. No double or triple navigation bars.
2. **No decorative clutter**: No `.blue-dot` circles next to every filter header, no `border-l-4` side-stripe borders, no fabricated percentage badges (`+12.4%` vs yesterday), no internal database/rule codes (`BRxx`, `Dxx`, `HOA_DON`) in user-facing labels.
3. **Charts**: Vertical column charts on Dashboard (`Doanh thu thuần` & `Top 10 hàng hóa bán chạy`) use explicit pixel plot height (`196px`) so column percentages always render accurately.
4. **POS Checkout**: Direct pharmacist (`BAN_THUOC`) prescription entry and FEFO dispensing without waiting for manager or warehouse approval.
