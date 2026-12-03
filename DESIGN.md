# Design System — Nhà thuốc Tâm Đức (KiotViet Pharmacy GPP Edition)

## 1. Visual Direction & Domain Archetype
- **Reference Benchmark**: `https://baka.kiotviet.vn/man/#/Products` (KiotViet Manager — Phân hệ Nhà thuốc GPP).
- **Core Philosophy**: High-density operational clarity for retail & GPP pharmacy workflows. Prioritizes keyboard-first speed (`F3` search, `F4` partner, `F9` complete), instant in-place Master-Detail inspection (4-tab expandable rows without losing list context), left contextual filter rails (`mainLeft.kv-sidebar-filter`), and full-screen 2-pane split transaction workspaces (`kv2Left` + `kv2Right`).

## 2. Color Palette & `--kv-*` Tokens

| Token | Hex | Role & Operational Usage |
| :--- | :--- | :--- |
| `--kv-primary` | `#0070F4` | Main KiotViet horizontal navigation bar (`kv-navbar-main`), primary filter action buttons (`+ Thêm mới`), active tab borders, `blue-dot` filter indicator, active links. |
| `--kv-primary-hover` | `#0065DB` | Hover state for primary blue controls. |
| `--kv-primary-bg` | `#E6F1FE` | Expanded row highlight, selected row background, active submenu tint. |
| `--kv-success` | `#00B63E` | Operational completion CTA (`Hoàn thành`, `Cân bằng kho`, `Thanh toán F9`), `Đang kinh doanh` / `Đã hoàn tất` / `Còn hạn` status badges. |
| `--kv-success-hover` | `#00A438` | Hover state for completion CTAs. |
| `--kv-success-bg` | `#E5F8EC` | Soft green badge and summary card background. |
| `--kv-warning` | `#FF8800` | `Phiếu tạm` (`NHAP`), near-expiry (`SAP_HET_HAN` ≤ 90 days), and low-stock warning badges. |
| `--kv-warning-bg` | `#FFF3E5` | Soft amber surface for warning states. |
| `--kv-danger` | `#E51919` | Expired batch lock (`HET_HAN`), prescription-only (`Rx`) enforcement alerts, `Đã hủy` (`DA_HUY`). |
| `--kv-danger-bg` | `#FFE5E5` | Soft red alert surface. |
| `--kv-canvas` | `#F0F2F5` | Main application background (`body`, `main-content`) providing crisp contrast against `#FFFFFF` filter cards and data tables. |
| `--kv-surface` | `#FFFFFF` | Cards (`kv-card`), data tables (`kv-table-main`), modals, and header top bar (`kv-header-top`). |
| `--kv-border` | `#E1E3E6` | Hairline borders for cards, inputs, and table rows (`1px solid #E1E3E6`). |
| `--kv-ink` | `#14171A` | Primary body & table text (`--kv-gray-900`). |
| `--kv-muted` | `#677484` | Secondary labels, column headers, and metadata (`--kv-gray-600`). |

## 3. Typography & Density Scale
- **Font Family**: `'Inter', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif`.
- **Numeric Discipline**: All prices (`₫`), stock counts, batch numbers, dates (`DD/MM/YYYY`), and document codes (`TH0001`, `PN0001`, `KK0001`, `HD0001`) use `font-variant-numeric: tabular-nums`.
- **Scale**:
  - Page Heading (`kv-heading-page`): `18px` (`font-weight: 600`, `#14171A`)
  - Card Filter Title (`kv-card-title`): `13px` (`font-weight: 600`, `#14171A`) with `.blue-dot` active indicator (`6px` `#0070F4` circle)
  - Table Header (`kv-table th`): `12.5px` (`font-weight: 600`, `#14171A`, background `#E6F1FE` or `#F7F8F9`)
  - Table Cell (`kv-table td`) & Controls: `13px` (`line-height: 1.45`)

## 4. Layout & Operational Patterns (Scoped to Capstone Project Limits)

> **Ràng buộc Phạm vi Đồ án (`docs/01-project-overview.md` & `docs/02-business-rules.md`)**:
> - Chỉ phục vụ **một nhà thuốc duy nhất**, bán trực tiếp tại quầy với 3 Actor (`BAN_THUOC`, `QUAN_LY_KHO`, `QUAN_LY`).
> - **Không kéo về các tính năng ngoài phạm vi đồ án của KiotViet**: Không đa chi nhánh, không công nợ NCC/khách hàng, không trả hàng sau bán, không giao hàng COD, không thanh toán trực tuyến, không liên thông Dược Quốc Gia / HĐĐT, không tự động kê đơn.

### 4.1. Two-Tier KiotViet Global Header (`app-shell.tsx`)
1. **Top Utility Bar (`kv-header-top` — `44px`, `#FFFFFF`, bottom border `#E1E3E6`)**:
   - **Left**: Brand logo + `Nhà thuốc Tâm Đức` + Breadcrumb phân hệ hiện tại.
   - **Right**:
     - **3-Actor Switcher**: Chuyển nhanh 3 vai trò chuẩn đồ án (`BAN_THUOC`, `QUAN_LY_KHO`, `QUAN_LY`).
     - **Alert Bell**: Số lượng cảnh báo tồn kho thấp & lô cận hạn/hết hạn (`/inventory/alerts`).
     - **Staff Profile & Logout**: Hồ sơ nhân viên ca trực (`/profile`) và đăng xuất.
2. **Main Horizontal Navigation Bar (`kv-navbar-main` — `46px`, `#0070F4` text `#FFFFFF`)**:
   - **Left Menu Groups** (ẩn/hiện theo `allowedRoles`):
     - `Tổng quan` (`/`)
     - `Hàng hóa` ▾ (`Danh mục thuốc` `/medicines`, `Tồn kho & Lô HSD` `/inventory`, `Kiểm kho` `/stocktakes`, `Cảnh báo tồn & hạn dùng` `/inventory/alerts`)
     - `Giao dịch` ▾ (`Hóa đơn` `/invoices`, `Đơn thuốc (Rx)` `/prescriptions`, `Nhập hàng` `/goods-receipts`)
     - `Đối tác` ▾ (`Khách hàng` `/customers`, `Nhà cung cấp` `/suppliers`)
     - `Nhân viên` (`/staff`)
     - `Báo cáo` (`/reports`)
   - **Right Quick POS Action**:
     - Nút **`Bán hàng` (`/sales`)** nổi bật bên phải (`#FFFFFF` background, `#0070F4` bold text).

### 4.2. Master List View (`#/Products` -> `/medicines`, `/inventory`, `/goods-receipts`, `/stocktakes`, `/invoices`)
- **Header Action Bar (`kv-header-actions`)**:
  - Left: `h1.kv-heading-page` + Ô tìm kiếm đa tiêu chí (Mã/Tên thuốc, Hoạt chất, Số lô).
  - Right: Các nút nghiệp vụ đúng phạm vi đồ án (`+ Thêm thuốc`, `Nhập hàng`, `Xuất file CSV`, `Ẩn/hiện cột`).
- **2-Column Content Split (`kv-main-content`)**:
  - **Left Filter Rail (`kv-sidebar-filter` — `248px`)**: Các thẻ `kv-card` có chấm xanh `.blue-dot` lọc theo đúng thuộc tính trong CSDL đồ án (`dosageForm`, `sellableStock <= warningThreshold`, trạng thái lô `CON_HAN / SAP_HET_HAN / HET_HAN`, `requiresPrescription`, `isActive`).
  - **Right Data Grid (`kv-table-wrap`)**:
    - Dòng tổng hợp (`kv-summary-row`) trên đầu bảng.
    - Bấm vào dòng sẽ mở rộng **Master-Detail Row (`kv-detail-cell`)** với đúng 3 tab dữ liệu thật của đồ án:
      1. `Thông tin thuốc` (8 trường bảng `Medicine` + nút `Cập nhật`, `Nhập lô mới`, `Bán tại quầy`, `Ngừng/Mở kinh doanh`)
      2. `Lô - Hạn sử dụng` (Bảng `MedicineBatch` kèm thứ tự xuất `FEFO` BR04–BR05 và `version` BR18)
      3. `Thẻ kho (Nhập - Xuất - Kiểm kê)` (Lịch sử thật từ `GoodsReceipt`, `Invoice`, `Stocktake`)

### 4.3. Full-Screen Split Transaction Workspace (`kv2Left` + `kv2Right`)
Áp dụng cho **Nhập hàng (`/goods-receipts`)** và **Kiểm kê (`/stocktakes`)** đúng theo quy trình trạng thái của đồ án:
- **Nhập hàng**: `kv2Left` chọn thuốc & nhập `expectedBatchNumber`, `expectedExpiryDate`, `quantity`, `unitPrice`; `kv2Right` chọn Nhà cung cấp, tính tổng tiền và 2 nút: **`Lưu tạm (NHAP)`** (chưa cộng tồn - BR09) và **`Hoàn thành (HOAN_TAT)`** (tạo/cộng tồn lô trong transaction `Serializable` - BR10, BR16).
- **Kiểm kê**: `kv2Left` có 3 tab lọc nhanh (`Tất cả | Khớp | Lệch`) và bảng đếm thực tế từng lô kèm lý do; `kv2Right` tổng hợp chênh lệch và 2 nút: **`Lưu tạm (NHAP)`** và **`Gửi duyệt (CHO_DUYET)`** để Quản lý phê duyệt (`DA_DUYET` hoặc `KIEM_TRA_LAI` - BR14, BR18).
