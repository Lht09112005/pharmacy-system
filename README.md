# Hệ thống Quản lý Nhà thuốc Chuẩn GPP (Pharmacy Management System)

Ứng dụng web quản lý vận hành toàn diện cho **một nhà thuốc bán lẻ đạt chuẩn Thực hành tốt cơ sở bán lẻ thuốc (GPP)**, xây dựng trên nền tảng **Next.js 16**, **NestJS 11**, **TypeScript**, **Prisma ORM** và **PostgreSQL**.

---

## Điểm nổi bật về Nghiệp vụ & Kỹ thuật

- **Xác thực thực tế & Phân quyền đa vai trò (RBAC):** Bảo vệ phiên đăng nhập bằng JWT (`HttpOnly` cookie + `Bearer`), kiểm tra trạng thái tài khoản trên từng request API, hỗ trợ nhân sự kiêm nhiệm đa vai trò (`QUAN_LY` + `BAN_THUOC`) và cơ chế chống tự khóa / bảo vệ Quản lý cuối cùng.
- **Kê liều trực tiếp tại quầy & Tách rõ Nhân viên bán vs. Dược sĩ kê đơn:**
  - Khách mua lẻ không kê liều (`Mua lẻ`) thanh toán trực tiếp nhanh gọn (`prescriptionId = null`, không gắn dược sĩ kê đơn).
  - Khách mua thuốc theo liều / thuốc kê đơn (`Rx`) được **Dược sĩ tại quầy trực tiếp kê liều** ngay trên POS (`prescribingPharmacistId`), hóa đơn ghi nhận rõ đồng thời **Nhân viên bán hàng** (`staff`) và **Dược sĩ kê đơn** (`prescribingPharmacist`) mà không qua bước chọn đơn bác sĩ thẩm định rời rạc.
- **Quản lý Lô, Hạn dùng & Xuất kho tự động FEFO:**
  - Chặn nhập lô thuốc đã hết hạn, kiểm soát định danh lô `(medicineId, batchNumber)` chống lệch hạn dùng (`BATCH_EXPIRY_MISMATCH`), cảnh báo cận hạn và cảnh báo giá nhập vượt giá bán.
  - Tự động khóa các lô hết hạn trên POS và phân bổ lô xuất theo nguyên tắc **FEFO** (*First Expired, First Out*).
- **Kiểm kê kho an toàn đồng thời & Xuất hủy lô hết hạn:** Đối chiếu phiên bản lô (`Optimistic Locking` với `recordedVersion`) bên trong giao dịch `Serializable`, tích hợp thao tác 1 chạm xuất hủy lô hết hạn theo quy trình GPP.
- **Báo cáo Tài chính & Kế toán kho đầy đủ:** Thống kê Doanh thu, **Giá vốn hàng bán thực tế theo lô xuất (COGS)**, **Lợi nhuận gộp**, Top thuốc bán chạy và bảng cân đối **Tồn đầu kỳ + Nhập - Xuất + Điều chỉnh kiểm kê = Tồn cuối kỳ**.

---

## Khởi chạy nhanh

### 1. Backend API (`http://localhost:3001/api/v1`)
```powershell
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
npm run start:dev
```

### 2. Frontend Web (`http://localhost:3002`)
```powershell
cd frontend
npm install
npm run dev
```

### Tài khoản mẫu (Mật khẩu chung: `Password@123`)
- **Chủ nhà thuốc / Quản lý kiêm Bán thuốc:** `quanly` (`QUAN_LY`, `BAN_THUOC`)
- **Nhân viên Thủ kho:** `thukho` (`QUAN_LY_KHO`)
- **Dược sĩ Bán hàng:** `banthuoc` (`BAN_THUOC`)

---

## Tài liệu Hệ thống (`docs/`)

1. [01. Tổng quan Hệ thống & Ma trận Phân quyền](./docs/01-system-overview.md)
2. [02. Quy trình Nghiệp vụ & Quy tắc Kiểm soát GPP](./docs/02-business-workflows-and-rules.md)
3. [03. Đặc tả Cơ sở dữ liệu 3NF (PostgreSQL & Prisma)](./docs/03-database-specification.md)
4. [04. Tài liệu Tham chiếu REST API (`/api/v1`)](./docs/04-api-reference.md)
5. [05. Hướng dẫn Cài đặt, Khởi chạy & Kiểm thử E2E](./docs/05-setup-and-testing-guide.md)
6. [Sơ đồ Hệ thống & Luồng Nghiệp vụ (`docs/diagrams/`)](./docs/diagrams/README.md)
