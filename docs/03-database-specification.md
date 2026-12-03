# 03. Đặc tả Cơ sở dữ liệu (PostgreSQL & Prisma 3NF)

Hệ thống sử dụng PostgreSQL được ánh xạ qua Prisma ORM (`backend/prisma/schema.prisma`). Các model trong mã nguồn TypeScript sử dụng tên tiếng Anh chuẩn mực, ánh xạ (`@@map`, `@map`) sang **14 bảng vật lý tiếng Việt không dấu** đạt chuẩn thiết kế **3NF**.

---

## 1. Sơ đồ Thực thể Liên kết (ERD)

```mermaid
erDiagram
  nhan_vien ||--o| tai_khoan : "so_huu"
  tai_khoan ||--o{ tai_khoan_vai_tro : "gan_quyen"
  vai_tro ||--o{ tai_khoan_vai_tro : "thuoc_vai_tro"

  nha_cung_cap ||--o{ thuoc : "ncc_mac_dinh"
  nha_cung_cap ||--o{ phieu_nhap : "cung_ung"
  nhan_vien ||--o{ phieu_nhap : "lap_phieu"
  phieu_nhap ||--o{ ct_phieu_nhap : "chi_tiet"
  thuoc ||--o{ ct_phieu_nhap : "nhap_thuoc"
  lo_thuoc |o--o{ ct_phieu_nhap : "ghi_vao_lo"
  thuoc ||--o{ lo_thuoc : "quan_ly_lo"

  nhan_vien |o--o{ don_thuoc : "tham_dinh"
  don_thuoc ||--o{ ct_don_thuoc : "ke_thuoc"
  thuoc |o--o{ ct_don_thuoc : "anh_xa_thuoc"

  nhan_vien ||--o{ hoa_don : "ban_hang"
  khach_hang |o--o{ hoa_don : "mua_hang"
  don_thuoc |o--o{ hoa_don : "dinh_kem_don"
  hoa_don ||--o{ ct_hoa_don : "dong_hoa_don"
  thuoc ||--o{ ct_hoa_don : "ban_thuoc"
  ct_hoa_don ||--o{ ct_xuat_lo : "phan_bo_fefo"
  lo_thuoc ||--o{ ct_xuat_lo : "xuat_tu_lo"

  nhan_vien ||--o{ phieu_kiem_ke : "nguoi_lap"
  nhan_vien |o--o{ phieu_kiem_ke : "nguoi_duyet"
  phieu_kiem_ke ||--o{ ct_kiem_ke : "dong_kiem_ke"
  lo_thuoc ||--o{ ct_kiem_ke : "kiem_ke_lo"
```

---

## 2. Danh mục 14 Bảng Vật lý Chi tiết

### Nhóm 1: Nhân sự & Phân quyền

#### 2.1. Bảng `nhan_vien` (Model `Staff`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_nv` | `id` | `SERIAL` | `PK` | Mã định danh nhân viên |
| `ho_ten` | `fullName` | `VARCHAR(100)` | `NOT NULL` | Họ và tên nhân viên |
| `sdt` | `phone` | `VARCHAR(20)` | `NULL` | Số điện thoại liên hệ |
| `dang_lam_viec` | `isActive` | `BOOLEAN` | `DEFAULT true` | Trạng thái làm việc |

#### 2.2. Bảng `tai_khoan` (Model `Account`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_tk` | `id` | `SERIAL` | `PK` | Mã tài khoản |
| `ma_nv` | `staffId` | `INT` | `UNIQUE, FK -> nhan_vien(ma_nv)` | Liên kết 1-1 với nhân viên |
| `ten_dang_nhap` | `username` | `VARCHAR(50)` | `UNIQUE, NOT NULL` | Tên đăng nhập |
| `mat_khau_hash` | `passwordHash` | `VARCHAR(255)` | `NOT NULL` | Mật khẩu băm `bcrypt` |
| `hoat_dong` | `isActive` | `BOOLEAN` | `DEFAULT true` | Cho phép đăng nhập/gọi API |

#### 2.3. Bảng `vai_tro` (Model `Role`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_vai_tro` | `id` | `SERIAL` | `PK` | Mã vai trò |
| `ten_vai_tro` | `name` | `VARCHAR(30)` | `UNIQUE, NOT NULL` | `QUAN_LY`, `QUAN_LY_KHO`, `BAN_THUOC` |

#### 2.4. Bảng `tai_khoan_vai_tro` (Model `AccountRole`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_tk` | `accountId` | `INT` | `PK, FK -> tai_khoan(ma_tk) ON DELETE CASCADE` | Tài khoản được gán quyền |
| `ma_vai_tro` | `roleId` | `INT` | `PK, FK -> vai_tro(ma_vai_tro) ON DELETE CASCADE` | Vai trò được gán |

---

### Nhóm 2: Danh mục Thuốc, Lô tồn kho & Nhà cung cấp

#### 2.5. Bảng `nha_cung_cap` (Model `Supplier`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_ncc` | `id` | `SERIAL` | `PK` | Mã nhà cung cấp |
| `ten_ncc` | `name` | `VARCHAR(200)` | `NOT NULL` | Tên công ty phân phối dược |
| `sdt` | `phone` | `VARCHAR(20)` | `NULL` | Điện thoại liên hệ |
| `dia_chi` | `address` | `VARCHAR(255)` | `NULL` | Địa chỉ trụ sở/kho |
| `hoat_dong` | `isActive` | `BOOLEAN` | `DEFAULT true` | Còn hợp tác nhập hàng |

#### 2.6. Bảng `thuoc` (Model `Medicine`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_thuoc` | `id` | `SERIAL` | `PK` | Mã thuốc |
| `ten_thuoc` | `name` | `VARCHAR(200)` | `NOT NULL` | Tên thương mại của thuốc |
| `hoat_chat` | `activeIngredient` | `VARCHAR(200)` | `NULL` | Hoạt chất chính |
| `ham_luong` | `dosage` | `VARCHAR(100)` | `NULL` | Hàm lượng |
| `dang_bao_che` | `dosageForm` | `VARCHAR(100)` | `NULL` | Dạng bào chế (Viên nén, Hỗn dịch...) |
| `don_vi_tinh` | `unit` | `VARCHAR(50)` | `NOT NULL` | Đơn vị cơ sở quản lý tồn & bán lẻ |
| `gia_ban` | `price` | `DECIMAL(15,0)` | `NOT NULL` | Đơn giá bán niêm yết trên 1 đơn vị cơ sở |
| `gia_von` | `costPrice` | `DECIMAL(15,0)` | `NULL` | Đơn giá vốn nhập gần nhất |
| `hang_san_xuat` | `manufacturer` | `VARCHAR(200)` | `NULL` | Hãng / Nước sản xuất |
| `quy_cach_dong_goi`| `packagingSpec` | `VARCHAR(200)` | `NULL` | Quy cách (vd: `Hộp 10 vỉ x 10 viên`) |
| `anh_thuoc` | `imageUrl` | `TEXT` | `NULL` | Đường dẫn/Data URL ảnh sản phẩm |
| `ma_ncc_mac_dinh` | `defaultSupplierId`| `INT` | `NULL, FK -> nha_cung_cap(ma_ncc) ON DELETE SET NULL` | Nhà cung cấp mặc định |
| `can_don` | `requiresPrescription` | `BOOLEAN` | `NOT NULL` | `true` = Thuốc kê đơn (Rx), `false` = OTC |
| `nguong_canh_bao` | `warningThreshold`| `INT` | `DEFAULT 10` | Ngưỡng cảnh báo tồn khả dụng thấp |
| `dang_kinh_doanh` | `isActive` | `BOOLEAN` | `DEFAULT true` | Đang kinh doanh hay đã ngừng |

#### 2.7. Bảng `lo_thuoc` (Model `MedicineBatch`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_lo` | `id` | `SERIAL` | `PK` | Mã lô nội bộ |
| `ma_thuoc` | `medicineId` | `INT` | `FK -> thuoc(ma_thuoc)` | Thuốc thuộc lô |
| `so_lo` | `batchNumber` | `VARCHAR(100)` | `NOT NULL` | Số lô sản xuất in trên bao bì |
| `han_su_dung` | `expiryDate` | `DATE` | `NOT NULL` | Ngày hết hạn sử dụng |
| `so_luong_ton` | `stockQuantity` | `INT` | `DEFAULT 0` | Tồn vật lý hiện tại (đơn vị cơ sở) |
| `version` | `version` | `BIGINT` | `DEFAULT 0` | Phiên bản chống xung đột đồng thời |
| *Ràng buộc duy nhất* | | | `UNIQUE(ma_thuoc, so_lo, han_su_dung)` | Kết hợp kiểm tra nghiệp vụ duy nhất `(ma_thuoc, so_lo)` |

---

### Nhóm 3: Phiếu nhập kho

#### 2.8. Bảng `phieu_nhap` (Model `GoodsReceipt`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_pn` | `id` | `SERIAL` | `PK` | Mã phiếu nhập |
| `ma_ncc` | `supplierId` | `INT` | `FK -> nha_cung_cap(ma_ncc)` | Nhà cung cấp giao hàng |
| `ma_nv` | `staffId` | `INT` | `FK -> nhan_vien(ma_nv)` | Nhân viên lập phiếu |
| `tao_luc` | `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | Thời điểm tạo phiếu |
| `cap_nhat_luc` | `updatedAt` | `TIMESTAMPTZ` | `NOT NULL` | Thời điểm cập nhật cuối |
| `hoan_tat_luc` | `completedAt` | `TIMESTAMPTZ` | `NULL` | Thời điểm xác nhận nhập kho |
| `tong_tien` | `totalAmount` | `DECIMAL(15,0)` | `DEFAULT 0` | Tổng giá trị phiếu nhập |
| `trang_thai` | `status` | `VARCHAR(20)` | `DEFAULT 'NHAP'` | `NHAP`, `HOAN_TAT`, `DA_HUY` |

#### 2.9. Bảng `ct_phieu_nhap` (Model `GoodsReceiptItem`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_ct_nhap` | `id` | `SERIAL` | `PK` | Mã dòng phiếu nhập |
| `ma_pn` | `receiptId` | `INT` | `FK -> phieu_nhap(ma_pn) ON DELETE CASCADE` | Thuộc phiếu nhập |
| `ma_thuoc` | `medicineId` | `INT` | `FK -> thuoc(ma_thuoc)` | Thuốc nhập |
| `so_lo_du_kien` | `expectedBatchNumber` | `VARCHAR(100)` | `NOT NULL` | Số lô khai báo trên hóa đơn NCC |
| `han_su_dung_du_kien` | `expectedExpiryDate` | `DATE` | `NOT NULL` | Hạn sử dụng khai báo |
| `ma_lo` | `batchId` | `INT` | `NULL, FK -> lo_thuoc(ma_lo)` | Lô thực tế được gán sau khi `HOAN_TAT` |
| `so_luong` | `quantity` | `INT` | `NOT NULL` | Số lượng nhập (đơn vị cơ sở) |
| `don_gia_nhap` | `unitPrice` | `DECIMAL(15,0)` | `NOT NULL` | Đơn giá vốn nhập / 1 đơn vị cơ sở |

---

### Nhóm 4: Khách hàng, Đơn thuốc & Bán hàng POS

#### 2.10. Bảng `khach_hang` (Model `Customer`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_kh` | `id` | `SERIAL` | `PK` | Mã khách hàng |
| `ho_ten` | `fullName` | `VARCHAR(100)` | `NOT NULL` | Họ tên khách hàng |
| `sdt` | `phone` | `VARCHAR(20)` | `NULL` | Số điện thoại tra cứu nhanh |

#### 2.11. Bảng `don_thuoc` (Model `Prescription`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_don` | `id` | `SERIAL` | `PK` | Mã đơn thuốc |
| `ngay_ke` | `prescriptionDate` | `DATE` | `NOT NULL` | Ngày bác sĩ kê đơn |
| `nguoi_ke` | `prescriberName` | `VARCHAR(150)` | `NOT NULL` | Bác sĩ & Cơ sở khám chữa bệnh |
| `nguoi_benh` | `patientName` | `VARCHAR(255)` | `NOT NULL` | Họ tên / thông tin bệnh nhân |
| `nguoi_mua` | `buyerName` | `VARCHAR(255)` | `NULL` | Người trực tiếp mua thuốc & chẩn đoán |
| `anh_don` | `imageUrl` | `VARCHAR(500)` | `NULL` | Ảnh chụp đơn thuốc lưu trữ |
| `ma_nv_kiem_tra` | `reviewedByStaffId` | `INT` | `NULL, FK -> nhan_vien(ma_nv)` | Dược sĩ thẩm định đơn |
| `luc_kiem_tra` | `reviewedAt` | `TIMESTAMPTZ` | `NULL` | Thời điểm thẩm định hợp lệ |

#### 2.12. Bảng `ct_don_thuoc` (Model `PrescriptionItem`)
| Cột vật lý | Trường Prisma | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `ma_ct_don` | `id` | `SERIAL` | `PK` | Mã dòng thuốc trên đơn |
| `ma_don` | `prescriptionId` | `INT` | `FK -> don_thuoc(ma_don) ON DELETE CASCADE` | Thuộc đơn thuốc |
| `ma_thuoc` | `medicineId` | `INT` | `NULL, FK -> thuoc(ma_thuoc)` | Liên kết thuốc trong danh mục nhà thuốc |
| `ten_thuoc_tren_don` | `medicineNameOnRx` | `VARCHAR(200)` | `NOT NULL` | Tên thuốc ghi trên đơn bác sĩ |
| `ham_luong_tren_don` | `dosageOnRx` | `VARCHAR(100)` | `NULL` | Hàm lượng ghi trên đơn |
| `don_vi_tren_don` | `unitOnRx` | `VARCHAR(50)` | `NOT NULL` | Đơn vị tính trên đơn |
| `so_luong_ke` | `prescribedQuantity` | `INT` | `NOT NULL` | Số lượng tối đa bác sĩ cho phép mua |
| `huong_dan` | `instruction` | `VARCHAR(255)` | `NULL` | Liều dùng & cách dùng |

#### 2.13. Bảng `hoa_don` (Model `Invoice`) & `ct_hoa_don` (`InvoiceItem`) & `ct_xuat_lo` (`BatchAllocation`)
- **`hoa_don`:** `ma_hd` (`PK`), `ma_nv` (`FK`), `ma_kh` (`FK NULL`), `ma_don` (`FK NULL`), `tao_luc`, `cap_nhat_luc`, `hoan_tat_luc`, `ghi_chu_tu_van`, `tong_tien`, `trang_thai` (`NHAP`, `HOAN_TAT`, `DA_HUY`).
- **`ct_hoa_don`:** `ma_ct_ban` (`PK`), `ma_hd` (`FK CASCADE`), `ma_thuoc` (`FK`), `so_luong`, `don_gia_ban` (chốt cứng giá tại thời điểm lập đơn).
- **`ct_xuat_lo`:** `ma_ct_xuat` (`PK`), `ma_ct_ban` (`FK CASCADE`), `ma_lo` (`FK`), `so_luong_xuat`; ràng buộc `UNIQUE(ma_ct_ban, ma_lo)` phục vụ truy xuất nguồn gốc lô FEFO và tính giá vốn COGS chính xác.

---

### Nhóm 5: Kiểm kê kho

#### 2.14. Bảng `phieu_kiem_ke` (`Stocktake`) & `ct_kiem_ke` (`StocktakeItem`)
- **`phieu_kiem_ke`:** `ma_kk` (`PK`), `ma_nguoi_lap` (`FK`), `ma_nguoi_duyet` (`FK NULL`), `tao_luc`, `cap_nhat_luc`, `hoan_tat_luc`, `trang_thai` (`NHAP`, `CHO_DUYET`, `DA_DUYET`, `KIEM_TRA_LAI`).
- **`ct_kiem_ke`:** `ma_ct_kk` (`PK`), `ma_kk` (`FK CASCADE`), `ma_lo` (`FK`), `so_luong_he_thong`, `version_ghi_nhan` (`BIGINT`), `ghi_nhan_luc`, `so_luong_thuc_te`, `ly_do`; ràng buộc `UNIQUE(ma_kk, ma_lo)`.
