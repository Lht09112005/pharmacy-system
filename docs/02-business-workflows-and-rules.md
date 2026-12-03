# 02. Quy trình Nghiệp vụ & Quy tắc Kiểm soát (Chuẩn GPP)

Tài liệu này mô tả chi tiết các luồng xử lý thực tế trên giao diện Web và các quy tắc kiểm tra bắt buộc tại Backend.

---

## 1. Xác thực, Phiên làm việc & An toàn Quản trị Nhân sự

### 1.1. Bảo vệ phiên đăng nhập thực tế
- Mọi trang nghiệp vụ bên trong `AppShell` đều xác thực phiên qua `GET /api/v1/auth/me`. Khi chưa đăng nhập hoặc token hết hạn/không hợp lệ (`401 Unauthorized`), trình duyệt lập tức xóa thông tin phiên cục bộ và chuyển hướng về `/login`.
- Tại Backend, `JwtStrategy.validate()` truy vấn trực tiếp bảng `tai_khoan` và `nhan_vien` trên từng request:
  - Nếu `account.isActive === false` hoặc `account.staff.isActive === false` hoặc tài khoản không còn vai trò nào, API trả lỗi `401 Unauthorized` ngay lập tức (kể cả khi JWT chưa hết hạn thời gian).

### 1.2. Chống mất quyền quản trị (Anti-Lockout) tại `/staff`
- **Chống tự khóa chính mình:** Quản lý đang đăng nhập không thể tự chuyển trạng thái của chính mình sang *Ngừng hoạt động* (`SELF_LOCKOUT_FORBIDDEN`) và không thể tự gỡ vai trò `QUAN_LY` của chính mình (`SELF_ADMIN_ROLE_REMOVAL_FORBIDDEN`).
- **Bảo vệ Quản lý cuối cùng:** Hệ thống luôn đảm bảo tồn tại ít nhất **01 nhân sự đang hoạt động** giữ vai trò `QUAN_LY`. Mọi thao tác khóa tài khoản hoặc gỡ vai trò làm mất `QUAN_LY` hoạt động cuối cùng đều bị chặn ở cả giao diện và Backend (`LAST_ADMIN_LOCKOUT_FORBIDDEN`, `LAST_ADMIN_ROLE_REQUIRED`).

---

## 2. Danh mục Thuốc, Nhà cung cấp & Quy đổi Đơn vị tính

### 2.1. Quản lý đơn vị cơ sở và quy đổi động
- Mỗi thuốc lưu tồn kho và giá bán theo **đơn vị cơ sở nhỏ nhất dùng để xuất lẻ** (`Medicine.unit`, ví dụ: `Viên`, `Gói`, `Ống`, `Chai`, `Tuýp`).
- Trường `packagingSpec` (ví dụ: `"Hộp 10 vỉ x 10 viên"`, `"Hộp 3 vỉ x 10 viên"`, `"Hộp 20 ống"`) được bộ phân tích `getSaleUnitOptions()` và `getImportUnitOptions()` đọc tự động để cung cấp bộ chọn đơn vị nhanh khi Nhập kho và Bán lẻ (ví dụ chọn bán `2 Vỉ` → tự động quy đổi `20 Viên`; chọn nhập `5 Hộp` → tự động quy đổi `500 Viên` và chia đơn giá nhập tương ứng về đơn vị cơ sở).

### 2.2. Ngừng kinh doanh an toàn lịch sử
- Khi xóa thuốc (`DELETE /medicines/:id`):
  - Nếu thuốc chưa phát sinh bất kỳ lô, phiếu nhập, đơn thuốc hoặc hóa đơn nào → xóa vật lý bản ghi.
  - Nếu thuốc đã có lịch sử giao dịch → hệ thống tự động chuyển sang **Ngừng kinh doanh (`isActive = false`)**, giữ nguyên toàn bộ lịch sử hóa đơn và thẻ kho.
- Thuốc có `isActive = false` và Nhà cung cấp có `isActive = false` bị ẩn khỏi danh sách chọn trên màn hình tạo/sửa Phiếu nhập kho và màn hình Bán hàng POS, đồng thời bị chặn ở Backend nếu cố tình gửi ID qua API.

---

## 3. Nhập kho & Kiểm soát Lô / Hạn sử dụng (`/goods-receipts`)

### 3.1. Vòng đời Phiếu nhập kho
- **`NHAP` (Lưu nháp):** Chưa làm thay đổi số lượng tồn kho (`MedicineBatch.stockQuantity`). Cho phép chỉnh sửa nhà cung cấp, danh sách thuốc, số lô dự kiến, hạn dùng dự kiến, số lượng và đơn giá nhập, hoặc hủy phiếu (`DA_HUY`).
- **Tạo thuốc mới tách biệt:** Nếu hàng về có mặt hàng mới chưa có trong danh mục, Thủ kho mở hộp thoại *Thêm thuốc mới vào danh mục* (`POST /medicines`) trước, tránh sinh dữ liệu rác khi hủy phiếu nháp.
- **`HOAN_TAT` (Xác nhận nhập kho):** Thực thi trong giao dịch `Serializable` (có cơ chế retry tự động khi xung đột đồng thời):
  1. Kiểm tra phiếu đang ở trạng thái `NHAP` (chống bấm xác nhận lặp 2 lần).
  2. Gộp các dòng trùng `(medicineId, expectedBatchNumber, expectedExpiryDate)` trong cùng phiếu nếu có.
  3. Tìm lô hiện hữu theo cặp định danh **`(medicineId, batchNumber)`** (không phân biệt hoa/thường):
     - Nếu đã tồn tại lô trùng `batchNumber` nhưng **khác `expiryDate`** → chặn ngay với lỗi `409 Conflict (BATCH_EXPIRY_MISMATCH)` để tránh sai lệch hạn dùng của lô.
     - Nếu trùng cả `expiryDate` → cộng dồn `stockQuantity` và tăng `version + 1`.
     - Nếu chưa tồn tại → tạo bản ghi `MedicineBatch` mới.
  4. Cập nhật `Medicine.costPrice` theo đơn giá nhập thực tế mới nhất và ghi nhận `completedAt`.

### 3.2. Kiểm soát Hạn dùng & Cảnh báo Giá vốn
- **Chặn nhập lô hết hạn:** Backend từ chối mọi dòng phiếu nhập có `expectedExpiryDate <= ngày hiện tại` (theo múi giờ `Asia/Ho_Chi_Minh`).
- **Cảnh báo cận hạn khi nhập:** Giao diện cảnh báo trực quan khi hạn sử dụng còn dưới `180 ngày`.
- **Cảnh báo bán lỗ vốn:** Khi `Đơn giá nhập >= Giá bán niêm yết`, giao diện hiển thị cảnh báo đỏ ngay trên dòng nhập để Thủ kho/Quản lý kiểm tra lại quy đổi đơn vị hoặc điều chỉnh giá bán niêm yết.

---

## 4. Bán hàng tại quầy (POS), Kê liều trực tiếp & Xuất lô FEFO (`/sales`, `/invoices`)

### 4.1. Kê liều tại quầy & Ghi nhận Nhân viên bán vs. Dược sĩ kê đơn
1. **Mua thuốc lẻ tại quầy (`Mua lẻ`, không tính liều và không có thuốc `Rx`):**
   - Bán trực tiếp cho khách lẻ hoặc khách quen với `prescriptionId = null` và `prescribingPharmacist = null`.
   - Có thể ghi nhận triệu chứng và lời dặn vào `consultationNote`.
2. **Kê đơn / Cắt liều trực tiếp tại quầy (`Tính theo liều` hoặc thuốc `Rx`):**
   - Trong thực tế vận hành tại quầy, **Dược sĩ nhà thuốc trực tiếp kê liều** cho khách hàng (sáng/trưa/chiều/tối, số ngày uống, hướng dẫn trước/sau ăn) mà không qua bước chọn hay thẩm định đơn bác sĩ bên ngoài.
   - Trên màn hình POS (`/sales`), hệ thống hiển thị mục **Dược sĩ kê đơn tại quầy** (mặc định là dược sĩ đang đăng nhập trực quầy, hoặc chọn dược sĩ khác đang hoạt động qua `GET /users/pharmacists`).
   - Khi lưu hoặc xác nhận hóa đơn, Backend tự động tạo/cập nhật bản ghi đơn kê nội bộ (`don_thuoc` + `ct_don_thuoc`) trong cùng giao dịch, lưu rõ đồng thời:
     - **Nhân viên bán hàng (`Invoice.staff`):** Người thực hiện giao dịch thu tiền & xuất thuốc tại POS.
     - **Dược sĩ kê đơn (`Invoice.prescribingPharmacist`):** Dược sĩ chịu trách nhiệm chuyên môn kê liều cho đơn thuốc đó.
   - Trên danh sách hóa đơn (`/invoices`) và phiếu in chi tiết (`/invoices/[id]`), cả hai thông tin **Nhân viên bán** và **Dược sĩ kê đơn** đều được hiển thị minh bạch.

### 4.2. Thanh Đơn chờ tại quầy (Multi-Tab POS `F8`), Hộp thoại Thu tiền & Tính bất biến
- **Tạm giữ đơn khách chờ ngay trên POS (`NHAP` — Phím tắt `F8`):** Khi khách đang đợi chọn thêm thuốc, dược sĩ bấm **Tạm giữ / Khách chờ (`F8`)**: hệ thống lưu đơn chờ vào thanh **Đơn chờ tại quầy** ngay đầu màn hình `/sales` và lập tức làm trống giỏ hàng để tính tiền ngay cho khách tiếp theo. Khi khách quay lại, chỉ cần **1 chạm** vào thẻ `HĐ-xxxx` ngay trên `/sales` để mở lại giỏ hàng (nếu đang gõ dở đơn khác, hệ thống tự động giữ đơn đang gõ để không mất dữ liệu) hoặc bấm `✕` để hủy đơn chờ tại chỗ mà không cần chuyển sang trang Lịch sử hóa đơn.
- **Xác nhận thu tiền (`HOAN_TAT`):** Mở hộp thoại xác nhận tổng tiền phải thu, nhập tiền khách đưa (hỗ trợ mệnh giá gợi ý nhanh), tự động tính tiền thừa trả khách trước khi gọi `POST /sales/:id/confirm`.
- **Giá bán lịch sử bất biến:** Đơn giá bán (`InvoiceItem.unitPrice`) được chốt cứng từ `Medicine.price` tại thời điểm lập/cập nhật hóa đơn. Việc đổi giá danh mục thuốc về sau không làm thay đổi các hóa đơn cũ.

### 4.3. Thuật toán phân bổ lô tự động FEFO (`First Expired, First Out`)
Khi xác nhận hóa đơn (`POST /sales/:id/confirm`) bên trong giao dịch `Serializable`:
1. Chỉ truy vấn các lô của thuốc có `stockQuantity > 0` và **`expiryDate > hôm nay`** (lô đã hết hạn bị khóa tự động 100%).
2. Sắp xếp ưu tiên theo: `expiryDate ASC` (hết hạn sớm xuất trước) → `id ASC`.
3. Tự động tách số lượng cần xuất qua một hoặc nhiều lô liên tiếp, ghi nhận chi tiết vào bảng `BatchAllocation` (`ct_xuat_lo`), trừ `stockQuantity` và tăng `version + 1` trên từng lô xuất.
4. Nếu tổng tồn khả dụng không đủ đáp ứng số lượng mua → rollback toàn bộ giao dịch và trả lỗi tồn kho chi tiết.

---

## 5. Kiểm kê kho, Đối chiếu Phiên bản & Xuất hủy Lô hết hạn (`/stocktakes`)

### 5.1. Quy trình 4 trạng thái
`NHAP` (Đang đếm) → `CHO_DUYET` (Thủ kho gửi duyệt) → `DA_DUYET` (Quản lý phê duyệt cân bằng kho) hoặc `KIEM_TRA_LAI` (Quản lý yêu cầu đếm lại, mở khóa cho phép cập nhật lại số đếm và làm mới snapshot).

### 5.2. Chống ghi đè tồn kho bằng `Optimistic Concurrency Control`
- Khi tạo hoặc làm mới phiếu kiểm kê, mỗi dòng `StocktakeItem` chụp lại `systemQuantity` và `recordedVersion` của lô tại thời điểm đếm.
- Việc xem danh sách phiếu (`GET /stocktakes`) là thao tác chỉ đọc thuần túy, không tự động chèn thêm lô mới vào các phiếu đang mở.
- Khi Quản lý bấm **Phê duyệt (`POST /stocktakes/:id/approve`)** trong giao dịch `Serializable`:
  - Hệ thống kiểm tra từng lô trong phiếu: nếu `batch.version !== item.recordedVersion` (nghĩa là trong lúc chờ duyệt đã phát sinh bán hàng hoặc nhập kho làm thay đổi lô đó), hệ thống **từ chối phê duyệt (`409 Conflict`)** và chỉ rõ lô nào đã biến động để chuyển sang `KIEM_TRA_LAI` đếm lại chính xác.
  - Mọi dòng có `actualQuantity !== systemQuantity` bắt buộc phải có lý do giải trình (`reason`).

### 5.3. Xuất hủy lô thuốc hết hạn chuẩn GPP
- Các lô đã hết hạn (`expiryDate <= hôm nay`) bị chặn bán tự động trên POS nhưng vẫn còn tồn vật lý trong kho cho đến khi xuất hủy.
- Trên màn hình Kiểm kê kho (`/stocktakes` và `/stocktakes/[id]`), Thủ kho dùng nút **"Xuất hủy nhanh lô hết hạn"** (hoặc nút 1 chạm trên từng dòng lô hết hạn) để nạp nhanh toàn bộ lô hết hạn với `Thực tế = 0` và lý do chuẩn `"Xuất hủy lô hết hạn theo quy trình GPP"`, sau đó trình Quản lý duyệt để đưa tồn vật lý về `0` và lưu vết kiểm toán đầy đủ.

---

## 6. Công thức Báo cáo Tài chính & Xuất - Nhập - Tồn (`/reports`)

### 6.1. Doanh thu, Giá vốn hàng bán (COGS) & Lợi nhuận gộp
Trên các hóa đơn `HOAN_TAT` trong kỳ báo cáo:
- **Doanh thu (`totalRevenue`):** Tổng `Invoice.totalAmount`.
- **Giá vốn hàng bán (`totalCogs`):** Tính chính xác trên từng phân bổ xuất lô `BatchAllocation`:
  - Đơn giá vốn của lô `batchId` được tính bằng bình quân gia quyền từ các dòng phiếu nhập `HOAN_TAT` của lô đó (`GoodsReceiptItem`); nếu lô đầu kỳ chưa có phiếu nhập thì fallback về `Medicine.costPrice` (hoặc `0`).
  - `COGS = Σ (allocation.quantity × batchUnitCost)`.
- **Lợi nhuận gộp (`grossProfit`):** `totalRevenue - totalCogs`.

### 6.2. Đẳng thức Cân đối Xuất - Nhập - Tồn
Đối với từng thuốc trong kỳ `[from, to]`:
- `importedQuantity`: Tổng số lượng nhập từ các phiếu nhập `HOAN_TAT` trong kỳ.
- `exportedQuantity`: Tổng số lượng xuất bán từ các hóa đơn `HOAN_TAT` trong kỳ.
- `stocktakeAdjustment`: Tổng chênh lệch `(actualQuantity - systemQuantity)` từ các phiếu kiểm kê `DA_DUYET` trong kỳ.
- **Công thức truy ngược từ tồn thực tế hiện tại (`currentPhysicalStock`):**
  - `closingStock` (Tồn cuối kỳ tại thời điểm `to`) = `currentPhysicalStock - biến_động_ròng_sau_kỳ_to`.
  - `openingStock` (Tồn đầu kỳ tại thời điểm `from`) = `closingStock - (importedQuantity - exportedQuantity + stocktakeAdjustment)`.
  - Đảm bảo luôn thỏa mãn đẳng thức kế toán kho:
    $$\text{Tồn đầu kỳ} + \text{Nhập trong kỳ} - \text{Xuất bán} + \text{Điều chỉnh kiểm kê} = \text{Tồn cuối kỳ}$$
