# Sơ đồ Nghiệp vụ & Cơ sở dữ liệu (Mermaid Diagrams)

Thư mục này lưu trữ các sơ đồ kỹ thuật định dạng Mermaid (`.mmd`) đồng bộ trực tiếp với mã nguồn thực thi:

1. [`erd.mmd`](./erd.mmd): Sơ đồ thực thể liên kết (ERD) của 14 bảng vật lý PostgreSQL chuẩn 3NF.
2. [`nhap-kho.mmd`](./nhap-kho.mmd): Luồng lập phiếu nhập kho, kiểm tra định danh lô `(medicineId, batchNumber)`, chặn lô hết hạn và xác nhận nhập kho `Serializable`.
3. [`ban-hang-fefo.mmd`](./ban-hang-fefo.mmd): Luồng bán hàng POS tách biệt thuốc OTC vs thuốc kê đơn Rx (đối chiếu dòng thuốc bác sĩ), lưu nháp, xác nhận thu tiền và phân bổ lô tự động FEFO.
4. [`kiem-ke.mmd`](./kiem-ke.mmd): Luồng kiểm kê kho 4 trạng thái, xuất hủy nhanh lô hết hạn và kiểm soát xung đột phiên bản (`recordedVersion`).
