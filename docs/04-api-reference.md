# 04. Tài liệu Tham chiếu REST API (`/api/v1`)

- **Base URL:** `http://localhost:3001/api/v1`
- **Cơ chế xác thực:** JWT gửi qua cookie `HttpOnly` (`access_token`) hoặc header `Authorization: Bearer <token>`.
- **Định dạng phản hồi chuẩn:**
  - Thành công: `{ "data": ... }` (hoặc kèm `"meta"`).
  - Lỗi nghiệp vụ / phân quyền: `{ "statusCode": number, "code"?: string, "message": string, "error"?: string }`.

---

## 1. Xác thực & Hồ sơ cá nhân (`/auth`)

| Phương thức | Endpoint | Quyền yêu cầu | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Công khai | Đăng nhập `{ username, password }`, thiết lập cookie `access_token` và trả về `{ accessToken, user }` (kèm mảng `roles: string[]`). |
| `POST` | `/auth/logout` | Đã đăng nhập | Xóa cookie `access_token`, kết thúc phiên. |
| `GET` | `/auth/me` | Đã đăng nhập | Trả về thông tin nhân viên, tài khoản và danh sách vai trò hiện hành từ CSDL. |
| `GET` | `/auth/profile-summary` | Đã đăng nhập | Trả về hồ sơ cá nhân kèm thống kê hoạt động của nhân viên. |
| `PATCH` | `/auth/profile` | Đã đăng nhập | Cập nhật `fullName`, `phone` của nhân viên đang đăng nhập. |

---

## 2. Nhân sự & Phân quyền (`/users`, `/roles`)

| Phương thức | Endpoint | Quyền (`@Roles`) | Mô tả & Quy tắc kiểm tra |
| :--- | :--- | :--- | :--- |
| `GET` | `/roles` | `QUAN_LY` | Danh sách các vai trò hệ thống (`QUAN_LY`, `QUAN_LY_KHO`, `BAN_THUOC`). |
| `GET` | `/users?search=` | `QUAN_LY` | Danh sách toàn bộ nhân viên, tài khoản và mảng vai trò. |
| `GET` | `/users/pharmacists` | `BAN_THUOC`, `QUAN_LY` | Danh sách dược sĩ nhà thuốc đang hoạt động để chọn **Dược sĩ kê đơn tại quầy** trên màn hình POS. |
| `POST` | `/users` | `QUAN_LY` | Tạo nhân viên + tài khoản mới + gán mảng `roles`. |
| `PATCH` | `/users/:id` | `QUAN_LY` | Cập nhật họ tên, SĐT, mật khẩu hoặc `isActive`. Chặn tự khóa tài khoản đang đăng nhập (`SELF_LOCKOUT_FORBIDDEN`) và chặn khóa `QUAN_LY` hoạt động cuối cùng (`LAST_ADMIN_LOCKOUT_FORBIDDEN`). |
| `PUT` | `/users/:id/roles` | `QUAN_LY` | Cập nhật danh sách vai trò `{ roles: string[] }`. Chặn tự gỡ `QUAN_LY` của chính mình và bảo vệ `QUAN_LY` cuối cùng. |

---

## 3. Danh mục Thuốc, Nhà cung cấp & Khách hàng

### 3.1. Thuốc (`/medicines`)
| Phương thức | Endpoint | Quyền (`@Roles`) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/medicines?search=&activeOnly=` | `BAN_THUOC`, `QUAN_LY_KHO`, `QUAN_LY` | Danh sách thuốc kèm tổng hợp tồn khả dụng, tồn hết hạn, cảnh báo tồn thấp. |
| `GET` | `/medicines/:id` | `BAN_THUOC`, `QUAN_LY_KHO`, `QUAN_LY` | Chi tiết thông tin một thuốc. |
| `GET` | `/medicines/:id/availability` | `BAN_THUOC`, `QUAN_LY_KHO`, `QUAN_LY` | Danh sách lô khả dụng (sắp xếp FEFO), lô hết hạn và lịch sử nhập/xuất của thuốc. |
| `POST` | `/medicines` | `QUAN_LY`, `QUAN_LY_KHO` | Tạo mới thuốc vào danh mục chuẩn. |
| `PATCH` | `/medicines/:id` | `QUAN_LY`, `QUAN_LY_KHO` | Cập nhật thông tin thuốc, giá bán, quy cách đóng gói, trạng thái kinh doanh. |
| `DELETE` | `/medicines/:id` | `QUAN_LY`, `QUAN_LY_KHO` | Xóa vật lý nếu chưa phát sinh dữ liệu; tự động chuyển `isActive = false` nếu đã có lịch sử. |

### 3.2. Nhà cung cấp (`/suppliers`) & Khách hàng (`/customers`)
| Phương thức | Endpoint | Quyền (`@Roles`) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/suppliers?search=` | `QUAN_LY`, `QUAN_LY_KHO` | Danh sách nhà cung cấp kèm thống kê số phiếu và tổng giá trị nhập. |
| `POST` | `/suppliers` | `QUAN_LY` | Thêm nhà cung cấp mới. |
| `PATCH` | `/suppliers/:id` | `QUAN_LY` | Cập nhật thông tin hoặc ngừng hợp tác (`isActive`). |
| `GET` | `/customers?search=` | `BAN_THUOC`, `QUAN_LY` | Danh sách khách hàng kèm thống kê mua hàng & lịch sử hóa đơn. |
| `POST` | `/customers` | `BAN_THUOC`, `QUAN_LY` | Tạo khách hàng mới. |
| `PATCH` | `/customers/:id` | `BAN_THUOC`, `QUAN_LY` | Cập nhật họ tên, số điện thoại khách hàng. |

---

## 4. Tồn kho & Nhập kho (`/inventory`, `/goods-receipts`)

| Phương thức | Endpoint | Quyền (`@Roles`) | Mô tả & Quy tắc kiểm tra |
| :--- | :--- | :--- | :--- |
| `GET` | `/inventory/lots` | `BAN_THUOC`, `QUAN_LY_KHO`, `QUAN_LY` | Tra cứu danh sách lô tồn kho (`search`, `status`, `nearExpiryDays`). |
| `GET` | `/inventory/alerts` | `BAN_THUOC`, `QUAN_LY_KHO`, `QUAN_LY` | Cảnh báo thuốc tồn thấp, lô cận hạn và lô đã hết hạn. |
| `GET` | `/goods-receipts?status=` | `QUAN_LY_KHO`, `QUAN_LY` | Danh sách phiếu nhập kho. |
| `GET` | `/goods-receipts/:id` | `QUAN_LY_KHO`, `QUAN_LY` | Chi tiết phiếu nhập kho. |
| `POST` | `/goods-receipts` | `QUAN_LY_KHO`, `QUAN_LY` | Tạo phiếu nhập nháp (`NHAP`). Chặn NCC/thuốc `isActive = false`, chặn `expectedExpiryDate <= hôm nay`, chặn xung đột hạn dùng với lô đã có (`409 BATCH_EXPIRY_MISMATCH`). |
| `PATCH` | `/goods-receipts/:id` | `QUAN_LY_KHO`, `QUAN_LY` | Cập nhật phiếu nhập đang ở trạng thái `NHAP`. |
| `POST` | `/goods-receipts/:id/confirm` | `QUAN_LY_KHO`, `QUAN_LY` | Xác nhận nhập kho (`HOAN_TAT`) trong giao dịch `Serializable`: tạo/cộng dồn lô, tăng `version`, cập nhật `Medicine.costPrice`. |
| `POST` | `/goods-receipts/:id/cancel` | `QUAN_LY_KHO`, `QUAN_LY` | Hủy phiếu nhập nháp (`DA_HUY`). |

---

## 5. Bán hàng POS & Kê đơn tại quầy (`/sales`)

| Phương thức | Endpoint | Quyền (`@Roles`) | Mô tả & Quy tắc kiểm tra |
| :--- | :--- | :--- | :--- |
| `GET` | `/sales` | `BAN_THUOC`, `QUAN_LY` | Danh sách hóa đơn (`status`, `search`, `from`, `to`) kèm thông tin `staff` (Nhân viên bán) và `prescribingPharmacist` (Dược sĩ kê đơn). |
| `GET` | `/sales/:id` | `BAN_THUOC`, `QUAN_LY` | Chi tiết hóa đơn kèm khách hàng, nhân viên bán, dược sĩ kê đơn, hướng dẫn liều dùng và phân bổ lô xuất (`allocations`). |
| `POST` | `/sales` | `BAN_THUOC` | Tạo hóa đơn nháp (`NHAP`). Mua lẻ không tính liều giữ `prescriptionId = null`; đơn có thuốc tính liều (`isPrescribed = true`) hoặc thuốc `Rx` tự động ghi nhận đơn kê tại quầy theo `prescribingPharmacistId` (mặc định là dược sĩ đang đăng nhập). |
| `PATCH` | `/sales/:id` | `BAN_THUOC` | Cập nhật hóa đơn nháp (`NHAP`), tính lại giá bán ở server và đồng bộ thông tin dược sĩ kê đơn tại quầy. |
| `POST` | `/sales/:id/confirm` | `BAN_THUOC` | Xác nhận thu tiền & xuất kho (`HOAN_TAT`) trong giao dịch `Serializable`: phân bổ lô **FEFO** trên các lô còn hạn, ghi `BatchAllocation` và tăng `version` lô. |
| `POST` | `/sales/:id/cancel` | `BAN_THUOC` | Hủy hóa đơn nháp (`DA_HUY`). |

---

## 6. Kiểm kê kho & Báo cáo (`/stocktakes`, `/reports`)

### 6.1. Kiểm kê kho (`/stocktakes`)
| Phương thức | Endpoint | Quyền (`@Roles`) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/stocktakes?status=` | `QUAN_LY_KHO`, `QUAN_LY` | Danh sách phiếu kiểm kê (chỉ đọc, không gây side-effect). |
| `GET` | `/stocktakes/:id` | `QUAN_LY_KHO`, `QUAN_LY` | Chi tiết phiếu kiểm kê và độ lệch phiên bản từng lô. |
| `POST` | `/stocktakes` | `QUAN_LY_KHO`, `QUAN_LY` | Lập phiếu kiểm kê nháp (`NHAP`), chụp snapshot `systemQuantity` và `recordedVersion`. |
| `PATCH` | `/stocktakes/:id` | `QUAN_LY_KHO`, `QUAN_LY` | Cập nhật số đếm thực tế và lý do chênh lệch (hỗ trợ `refreshSnapshot: true` khi đếm lại). |
| `POST` | `/stocktakes/:id/submit` | `QUAN_LY_KHO`, `QUAN_LY` | Gửi phiếu kiểm kê sang `CHO_DUYET` (bắt buộc đủ lý do cho mọi dòng chênh lệch). |
| `POST` | `/stocktakes/:id/approve` | `QUAN_LY` | Phê duyệt cân bằng kho (`DA_DUYET`) trong giao dịch `Serializable`; trả lỗi `409 Conflict` nếu bất kỳ lô nào đã đổi `version` từ lúc đếm. |
| `POST` | `/stocktakes/:id/request-recheck` | `QUAN_LY` | Yêu cầu kiểm đếm lại (`KIEM_TRA_LAI`). |

### 6.2. Báo cáo (`/reports`)
| Phương thức | Endpoint | Quyền (`@Roles`) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/reports/revenue?from=&to=` | `QUAN_LY` | Tổng doanh thu (`totalRevenue`), giá vốn hàng bán (`totalCogs`), lợi nhuận gộp (`grossProfit`) và chuỗi chi tiết theo ngày (`daily`). |
| `GET` | `/reports/top-medicines?from=&to=` | `QUAN_LY` | Xếp hạng thuốc bán chạy theo số lượng và doanh thu. |
| `GET` | `/reports/inventory?from=&to=` | `QUAN_LY_KHO`, `QUAN_LY` | Bảng cân đối Xuất - Nhập - Tồn: `openingStock`, `importedQuantity`, `exportedQuantity`, `stocktakeAdjustment`, `closingStock`, `sellableStock`, `expiredStock`. |
