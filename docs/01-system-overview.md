# 01. Tổng quan Hệ thống Quản lý Nhà thuốc (GPP)

## 1. Mục tiêu và Phạm vi

Hệ thống Quản lý Nhà thuốc là ứng dụng web vận hành thực tế cho **một nhà thuốc bán lẻ chuẩn Thực hành tốt cơ sở bán lẻ thuốc (GPP)**.

### Phạm vi chức năng cốt lõi
- **Xác thực & Phân quyền đa vai trò (RBAC):** Đăng nhập bằng JWT (`HttpOnly` cookie kết hợp `Bearer` header), kiểm tra trạng thái hoạt động tài khoản/nhân viên theo thời gian thực trên từng request API, hỗ trợ gán nhiều vai trò cho cùng một nhân sự (ví dụ Chủ nhà thuốc/Quản lý kiêm Dược sĩ đứng quầy).
- **Quản lý Danh mục:** Thuốc (hoạt chất, hàm lượng, dạng bào chế, đơn vị cơ sở, quy cách đóng gói, giá bán niêm yết, giá vốn tham chiếu, ngưỡng cảnh báo tồn tối thiểu, phân loại thuốc kê đơn `Rx` / không kê đơn `OTC`), Nhà cung cấp, Khách hàng và Nhân sự.
- **Nhập kho & Quản lý Lô/Hạn dùng:** Phiếu nhập kho theo trạng thái (`NHAP` → `HOAN_TAT` / `DA_HUY`), kiểm soát nghiêm ngặt định danh lô `(medicineId, batchNumber)`, chặn nhập lô đã hết hạn, cảnh báo lô cận hạn và cảnh báo giá nhập vượt giá bán.
- **Tiếp nhận & Thẩm định Đơn thuốc Bác sĩ (`Rx`):** Lưu trữ thông tin đơn bác sĩ ngoại viện, danh mục thuốc kê trên đơn (`PrescriptionItem`), trạng thái thẩm định chuyên môn của dược sĩ (`reviewedByStaffId`, `reviewedAt`) và tự động yêu cầu thẩm định lại khi thay đổi nội dung chuyên môn.
- **Bán hàng tại quầy (POS) & Xuất lô tự động FEFO:**
  - Bán trực tiếp thuốc không kê đơn (`OTC`) không cần gắn đơn thuốc.
  - Bán thuốc kê đơn (`Rx`) bắt buộc đính kèm đơn bác sĩ đã thẩm định và đối chiếu từng dòng thuốc, số lượng bán không vượt số lượng kê.
  - Hỗ trợ lưu đơn nháp (`NHAP`), tiếp tục thanh toán đơn nháp, hộp thoại xác nhận thu tiền & tính tiền thừa, tự động phân bổ lô xuất theo nguyên tắc **FEFO** (*First Expired, First Out*) chỉ trên các lô còn hạn.
- **Kiểm kê kho & Xuất hủy lô hết hạn:** Lập phiếu kiểm kê theo lô (`NHAP` → `CHO_DUYET` → `DA_DUYET` / `KIEM_TRA_LAI`), đối chiếu phiên bản lô (`optimistic locking` qua `recordedVersion`), hỗ trợ thao tác nhanh xuất hủy lô hết hạn về tồn `0`.
- **Báo cáo Tài chính & Xuất - Nhập - Tồn:** Báo cáo doanh thu, **giá vốn hàng bán thực tế (COGS)**, **lợi nhuận gộp**, top thuốc bán chạy và bảng cân đối **Tồn đầu kỳ - Nhập - Xuất - Điều chỉnh kiểm kê - Tồn cuối kỳ**.

### Giới hạn phạm vi (Không bao gồm)
- Không quản lý chuỗi nhiều chi nhánh (multi-branch).
- Không quản lý công nợ khách hàng hoặc công nợ nhà cung cấp (thanh toán đủ tại thời điểm hoàn tất giao dịch).
- Không hỗ trợ hoàn trả / đổi trả sau khi hóa đơn hoặc phiếu nhập đã `HOAN_TAT` (mọi điều chỉnh tồn kho thực tế sau hoàn tất thực hiện minh bạch qua nghiệp vụ Kiểm kê kho).
- Không cho phép dược sĩ tự kê đơn thay bác sĩ đối với thuốc kê đơn (`Rx`).

---

## 2. Kiến trúc Công nghệ

| Tầng | Công nghệ sử dụng | Cổng mặc định | Vai trò chính |
| :--- | :--- | :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 | `http://localhost:3002` | Giao diện quản trị & POS bán hàng, bảo vệ định tuyến client-side (`AppShell`), gọi REST API trực tiếp |
| **Backend** | NestJS 11, TypeScript, Passport JWT, `class-validator` | `http://localhost:3001/api/v1` | Xử lý toàn bộ quy tắc nghiệp vụ GPP, phân quyền `@Roles`, giao dịch `Serializable` chống xung đột tồn kho |
| **ORM & CSDL** | Prisma ORM 6 + PostgreSQL | `5432` (Cloud/Local) | Lưu trữ dữ liệu quan hệ chuẩn 3NF, ràng buộc khóa ngoại, khóa duy nhất và kiểm soát phiên bản lô (`version`) |

```mermaid
flowchart LR
  Browser["Trình duyệt Nhân viên\n(Next.js App Router :3002)"]
  API["NestJS REST API\n(/api/v1 :3001)"]
  AuthGuard["JwtAuthGuard + RolesGuard\n(Kiểm tra phiên & RBAC thời gian thực)"]
  TxEngine["Transaction Engine\n(Prisma Serializable + Retry)"]
  DB[("PostgreSQL\n14 bảng vật lý 3NF")]

  Browser -->|"HTTPS / JSON + Cookie/Bearer JWT"| AuthGuard
  AuthGuard --> API
  API --> TxEngine
  TxEngine --> DB
```

---

## 3. Cấu trúc Thư mục Dự án

```text
Pharmacy System/
├── backend/                        # Ứng dụng Backend NestJS
│   ├── prisma/
│   │   ├── schema.prisma           # Định nghĩa mô hình dữ liệu 14 bảng 3NF
│   │   ├── migrations/             # Lịch sử migration SQL bất biến
│   │   └── seed.ts                 # Dữ liệu mẫu chuẩn GPP để kiểm thử
│   └── src/
│       ├── common/                 # Bộ lọc ngoại lệ HTTP, tiện ích dùng chung
│       ├── database/               # PrismaService & helper runSerializableTransaction
│       ├── modules/
│       │   ├── auth/               # Đăng nhập, đăng xuất, hồ sơ cá nhân, JwtStrategy, RolesGuard
│       │   ├── users/              # Quản trị nhân viên, tài khoản, gán đa vai trò & chống tự khóa
│       │   ├── roles/              # Danh mục vai trò hệ thống
│       │   ├── medicines/          # Danh mục thuốc & tra cứu tồn khả dụng theo lô
│       │   ├── suppliers/          # Danh mục nhà cung cấp & tổng hợp lịch sử nhập
│       │   ├── customers/          # Danh mục khách hàng & lịch sử mua thuốc
│       │   ├── goods-receipts/     # Phiếu nhập kho, kiểm tra lô/HSD & xác nhận nhập kho
│       │   ├── inventory/          # Tra cứu lô tồn kho & cảnh báo cận hạn / tồn thấp
│       │   ├── prescriptions/      # Lưu trữ bản ghi đơn kê liều nội bộ tại quầy
│       │   ├── sales/              # Hóa đơn POS, ghi nhận NV bán & DS kê đơn, phân bổ lô FEFO
│       │   ├── stocktakes/         # Kiểm kê kho theo lô, duyệt cân bằng kho & kiểm tra version
│       │   ├── reports/            # Báo cáo Doanh thu - COGS - Lợi nhuận gộp & Xuất-Nhập-Tồn
│       │   └── health/             # Kiểm tra trạng thái hoạt động API (/health)
│       └── business-rules.acceptance.spec.ts # Bộ kiểm thử chấp nhận quy tắc nghiệp vụ cốt lõi
├── frontend/                       # Ứng dụng Frontend Next.js
│   └── src/
│       ├── app/                    # Các trang màn hình theo App Router (/login, /sales, /inventory, ...)
│       ├── components/             # AppShell (Header, Guard xác thực, Chuông cảnh báo), Toast/Confirm
│       └── lib/                    # api-client.ts, navigation.ts, role-access.ts, medicine-visuals.ts
└── docs/                           # Bộ tài liệu kỹ thuật & sơ đồ hệ thống
```

---

## 4. Ma trận Phân quyền (RBAC)

Hệ thống định nghĩa 3 vai trò chuẩn trong bảng `vai_tro` và hỗ trợ **gán nhiều vai trò trên cùng một tài khoản** (`tai_khoan_vai_tro`):
- `QUAN_LY`: Chủ nhà thuốc / Dược sĩ phụ trách chuyên môn quản trị toàn diện. (Trong thực tế nhà thuốc bán lẻ, chủ nhà thuốc trực tiếp đứng quầy sẽ được gán đồng thời `['QUAN_LY', 'BAN_THUOC']`).
- `QUAN_LY_KHO`: Nhân viên thủ kho phụ trách danh mục thuốc, nhập hàng, theo dõi lô/hạn dùng và lập phiếu kiểm kê.
- `BAN_THUOC`: Dược sĩ đứng quầy phụ trách tư vấn bán thuốc, trực tiếp kê liều tại quầy và quản lý khách hàng.

| Nhóm chức năng | Đường dẫn Web / Endpoint chính | `BAN_THUOC` | `QUAN_LY_KHO` | `QUAN_LY` |
| :--- | :--- | :---: | :---: | :---: |
| Tổng quan & Cảnh báo tồn kho | `/`, `/inventory`, `/inventory/alerts` | Xem | Xem | Xem |
| Tra cứu Danh mục thuốc | `GET /medicines`, `/medicines/[id]` | Xem | Xem | Xem |
| Thêm / Sửa / Ngừng kinh doanh thuốc | `POST/PATCH/DELETE /medicines` | - | Toàn quyền | Toàn quyền |
| Nhà cung cấp | `/suppliers` (`GET` vs `POST/PATCH`) | - | Chỉ xem | Toàn quyền |
| Phiếu nhập kho | `/goods-receipts` (`create`, `confirm`, `cancel`) | - | Toàn quyền | Toàn quyền |
| Kiểm kê kho (Lập & Gửi duyệt) | `/stocktakes` (`create`, `update`, `submit`) | - | Thực hiện | Thực hiện |
| Kiểm kê kho (Phê duyệt / Yêu cầu đếm lại) | `POST /stocktakes/:id/approve`, `request-recheck` | - | - | Phê duyệt |
| Bán hàng POS, Kê liều tại quầy & Thu tiền | `/sales` (`POST/PATCH /sales`, `confirm`, `cancel`) | Thực hiện | - | Cần kiêm `BAN_THUOC` |
| Tra cứu Hóa đơn & Danh sách Dược sĩ trực quầy | `GET /sales`, `GET /users/pharmacists` | Xem | - | Xem |
| Khách hàng | `/customers` | Toàn quyền | - | Toàn quyền |
| Báo cáo Doanh thu, Giá vốn & Lợi nhuận | `/reports` (`GET /reports/revenue`, `top-medicines`) | - | - | Toàn quyền |
| Báo cáo Xuất - Nhập - Tồn | `GET /reports/inventory` | - | Xem API | Toàn quyền |
| Quản lý Nhân sự & Phân quyền | `/staff` (`/users`, `/roles`) | - | - | Toàn quyền |
