# 05. Hướng dẫn Cài đặt, Khởi chạy & Kiểm thử

## 1. Yêu cầu Môi trường

- **Node.js:** Phiên bản `20.x` trở lên (`npm` đi kèm).
- **PostgreSQL:** Phiên bản `15+` (cục bộ hoặc PostgreSQL Cloud như Neon).

---

## 2. Cấu hình Biến Môi trường

### 2.1. Backend (`backend/.env`)
Tạo file `backend/.env` dựa trên `backend/.env.example`:

```env
DATABASE_URL="postgresql://<user>:<password>@<host>:5432/<db_name>?sslmode=require"
PORT=3001
CORS_ORIGIN="http://localhost:3002"
JWT_SECRET="<chuoi-bi-mat-toi-thieu-32-ky-tu>"
JWT_EXPIRES_IN="8h"
```

### 2.2. Frontend (`frontend/.env.local` - tùy chọn)
Mặc định Frontend gọi tới `http://localhost:3001/api/v1`. Nếu đổi cổng Backend, khai báo trong `frontend/.env.local`:

```env
NEXT_PUBLIC_API_BASE_URL="http://localhost:3001/api/v1"
```

---

## 3. Khởi tạo Cơ sở dữ liệu & Chạy Dự án

### Bước 1: Cài đặt thư viện, chạy Migration và nạp dữ liệu mẫu (Backend)
```powershell
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
npm run start:dev
```
Backend sẽ lắng nghe tại: `http://localhost:3001/api/v1` (Health check: `http://localhost:3001/api/v1/health`).

### Bước 2: Khởi chạy giao diện Web (Frontend)
Mở một cửa sổ terminal mới:
```powershell
cd frontend
npm install
npm run dev
```
Truy cập ứng dụng tại: `http://localhost:3002`.

---

## 4. Tài khoản Kiểm thử Mặc định (Sau khi `prisma db seed`)

Mật khẩu chung cho các tài khoản mẫu: **`Password@123`**

| Tên đăng nhập | Họ và tên | Vai trò được gán | Mục đích kiểm thử |
| :--- | :--- | :--- | :--- |
| `quanly` | DS. Nguyễn Thị Minh Tâm | `QUAN_LY`, `BAN_THUOC` | Chủ nhà thuốc kiêm Dược sĩ phụ trách chuyên môn (quản trị toàn diện, xem báo cáo lãi gộp, duyệt kiểm kê và trực tiếp đứng quầy bán thuốc). |
| `thukho` | Trần Văn Hùng | `QUAN_LY_KHO` | Nhân viên thủ kho (quản lý danh mục thuốc, lập & xác nhận phiếu nhập kho, lập phiếu kiểm kê & xuất hủy lô hết hạn). |
| `banthuoc` | DS. Lê Thị Mai | `BAN_THUOC` | Dược sĩ bán hàng tại quầy (bán thuốc lẻ, trực tiếp kê liều tại quầy, lưu nháp & thu tiền POS). |

---

## 5. Lệnh Kiểm tra Chất lượng Mã nguồn (CI / QA)

### Kiểm tra Backend
```powershell
cd backend
npm run typecheck      # Kiểm tra kiểu TypeScript nghiêm ngặt
npm test               # Chạy bộ kiểm thử chấp nhận quy tắc nghiệp vụ (TC01 -> TC15)
npm run build          # Biên dịch bản phân phối dist/
```

### Kiểm tra Frontend
```powershell
cd frontend
npm run typecheck      # Kiểm tra kiểu TypeScript toàn bộ màn hình
npm run build          # Biên dịch Production Next.js
```

---

## 6. Danh mục Kịch bản Kiểm thử Đầu - Cuối (E2E Checklist)

1. **Bảo vệ phiên & Phân quyền:**
   - Mở ẩn danh `http://localhost:3002/` → tự động chuyển hướng ngay về `/login`.
   - Đăng nhập `quanly` → vào `/staff`, xác nhận không thể tự khóa tài khoản của chính mình hoặc gỡ vai trò `QUAN_LY` cuối cùng.
2. **Bán lẻ thuốc không kê đơn (`OTC`) & Lưu nháp POS:**
   - Đăng nhập `banthuoc` → vào `/sales`, thêm `Panadol Extra` (`OTC`) → bấm **Lưu đơn nháp** → kiểm tra đơn `NHAP` tại `/invoices` → bấm **Tiếp tục** để mở lại giỏ hàng → bấm **Thanh toán** → nhập tiền khách đưa trong hộp thoại xác nhận thu tiền → hoàn tất hóa đơn (`prescription = null`, trừ lô theo thứ tự FEFO).
3. **Kê liều trực tiếp tại quầy & Ghi nhận Nhân viên bán / Dược sĩ kê đơn:**
   - Chọn thuốc tính theo liều hoặc thuốc `Rx` (ví dụ `Augmentin 1g`) vào giỏ tại `/sales` → hệ thống hiển thị thanh chọn **Dược sĩ kê đơn tại quầy** (mặc định là dược sĩ đang đăng nhập, không yêu cầu chọn đơn bác sĩ thẩm định bên ngoài).
   - Sau khi thanh toán, kiểm tra tại `/invoices` và `/invoices/[id]` hiển thị rõ đồng thời **Nhân viên bán hàng** và **Dược sĩ kê đơn**.
4. **Nhập kho & Cảnh báo nghiệp vụ:**
   - Đăng nhập `thukho` → vào `/goods-receipts`, xác nhận không thể chọn hạn dùng quá khứ/hôm nay, hiển thị cảnh báo đỏ nếu giá nhập cao hơn giá bán niêm yết, và chặn lỗi `409 Conflict` nếu nhập trùng số lô nhưng khai sai hạn dùng so với lô đã có.
5. **Kiểm kê kho & Xuất hủy lô hết hạn:**
   - Tại `/stocktakes`, bấm **Lập phiếu kiểm kê** → bấm **Xuất hủy nhanh lô hết hạn** → gửi duyệt (`CHO_DUYET`) → đăng nhập `quanly` phê duyệt (`DA_DUYET`) để đưa tồn vật lý lô hết hạn về `0`.
6. **Báo cáo Tài chính & Xuất - Nhập - Tồn:**
   - Đăng nhập `quanly` → vào `/reports` kiểm tra 4 thẻ KPI (**Tổng doanh thu**, **Giá vốn hàng bán COGS**, **Lợi nhuận gộp**, **Tổng tiền nhập**) và bảng cân đối **Tồn đầu kỳ + Nhập - Xuất + Điều chỉnh KK = Tồn cuối kỳ**.
