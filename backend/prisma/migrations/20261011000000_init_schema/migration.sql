-- CreateTable
CREATE TABLE "nhan_vien" (
    "ma_nv" SERIAL NOT NULL,
    "ho_ten" VARCHAR(100) NOT NULL,
    "sdt" VARCHAR(20),
    "dang_lam_viec" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "nhan_vien_pkey" PRIMARY KEY ("ma_nv")
);

-- CreateTable
CREATE TABLE "tai_khoan" (
    "ma_tk" SERIAL NOT NULL,
    "ma_nv" INTEGER NOT NULL,
    "ten_dang_nhap" VARCHAR(50) NOT NULL,
    "mat_khau_hash" VARCHAR(255) NOT NULL,
    "hoat_dong" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tai_khoan_pkey" PRIMARY KEY ("ma_tk")
);

-- CreateTable
CREATE TABLE "vai_tro" (
    "ma_vai_tro" SERIAL NOT NULL,
    "ten_vai_tro" VARCHAR(30) NOT NULL,

    CONSTRAINT "vai_tro_pkey" PRIMARY KEY ("ma_vai_tro")
);

-- CreateTable
CREATE TABLE "tai_khoan_vai_tro" (
    "ma_tk" INTEGER NOT NULL,
    "ma_vai_tro" INTEGER NOT NULL,

    CONSTRAINT "tai_khoan_vai_tro_pkey" PRIMARY KEY ("ma_tk","ma_vai_tro")
);

-- CreateTable
CREATE TABLE "thuoc" (
    "ma_thuoc" SERIAL NOT NULL,
    "ten_thuoc" VARCHAR(200) NOT NULL,
    "hoat_chat" VARCHAR(200),
    "ham_luong" VARCHAR(100),
    "dang_bao_che" VARCHAR(100),
    "don_vi_tinh" VARCHAR(50) NOT NULL,
    "gia_ban" DECIMAL(15,0) NOT NULL,
    "can_don" BOOLEAN NOT NULL,
    "nguong_canh_bao" INTEGER NOT NULL DEFAULT 10,
    "dang_kinh_doanh" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "thuoc_pkey" PRIMARY KEY ("ma_thuoc")
);

-- CreateTable
CREATE TABLE "lo_thuoc" (
    "ma_lo" SERIAL NOT NULL,
    "ma_thuoc" INTEGER NOT NULL,
    "so_lo" VARCHAR(100) NOT NULL,
    "han_su_dung" DATE NOT NULL,
    "so_luong_ton" INTEGER NOT NULL DEFAULT 0,
    "version" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "lo_thuoc_pkey" PRIMARY KEY ("ma_lo")
);

-- CreateTable
CREATE TABLE "nha_cung_cap" (
    "ma_ncc" SERIAL NOT NULL,
    "ten_ncc" VARCHAR(200) NOT NULL,
    "sdt" VARCHAR(20),
    "dia_chi" VARCHAR(255),
    "hoat_dong" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "nha_cung_cap_pkey" PRIMARY KEY ("ma_ncc")
);

-- CreateTable
CREATE TABLE "phieu_nhap" (
    "ma_pn" SERIAL NOT NULL,
    "ma_ncc" INTEGER NOT NULL,
    "ma_nv" INTEGER NOT NULL,
    "tao_luc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cap_nhat_luc" TIMESTAMPTZ NOT NULL,
    "hoan_tat_luc" TIMESTAMPTZ,
    "tong_tien" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "trang_thai" VARCHAR(20) NOT NULL DEFAULT 'NHAP',

    CONSTRAINT "phieu_nhap_pkey" PRIMARY KEY ("ma_pn")
);

-- CreateTable
CREATE TABLE "ct_phieu_nhap" (
    "ma_ct_nhap" SERIAL NOT NULL,
    "ma_pn" INTEGER NOT NULL,
    "ma_thuoc" INTEGER NOT NULL,
    "so_lo_du_kien" VARCHAR(100) NOT NULL,
    "han_su_dung_du_kien" DATE NOT NULL,
    "ma_lo" INTEGER,
    "so_luong" INTEGER NOT NULL,
    "don_gia_nhap" DECIMAL(15,0) NOT NULL,

    CONSTRAINT "ct_phieu_nhap_pkey" PRIMARY KEY ("ma_ct_nhap")
);

-- CreateTable
CREATE TABLE "khach_hang" (
    "ma_kh" SERIAL NOT NULL,
    "ho_ten" VARCHAR(100) NOT NULL,
    "sdt" VARCHAR(20),

    CONSTRAINT "khach_hang_pkey" PRIMARY KEY ("ma_kh")
);

-- CreateTable
CREATE TABLE "don_thuoc" (
    "ma_don" SERIAL NOT NULL,
    "ngay_ke" DATE NOT NULL,
    "nguoi_ke" VARCHAR(150) NOT NULL,
    "nguoi_benh" VARCHAR(255) NOT NULL,
    "nguoi_mua" VARCHAR(255),
    "anh_don" VARCHAR(500),
    "ma_nv_kiem_tra" INTEGER,
    "luc_kiem_tra" TIMESTAMPTZ,

    CONSTRAINT "don_thuoc_pkey" PRIMARY KEY ("ma_don")
);

-- CreateTable
CREATE TABLE "ct_don_thuoc" (
    "ma_ct_don" SERIAL NOT NULL,
    "ma_don" INTEGER NOT NULL,
    "ma_thuoc" INTEGER,
    "ten_thuoc_tren_don" VARCHAR(200) NOT NULL,
    "ham_luong_tren_don" VARCHAR(100),
    "don_vi_tren_don" VARCHAR(50) NOT NULL,
    "so_luong_ke" INTEGER NOT NULL,
    "huong_dan" VARCHAR(255),

    CONSTRAINT "ct_don_thuoc_pkey" PRIMARY KEY ("ma_ct_don")
);

-- CreateTable
CREATE TABLE "hoa_don" (
    "ma_hd" SERIAL NOT NULL,
    "ma_nv" INTEGER NOT NULL,
    "ma_kh" INTEGER,
    "ma_don" INTEGER,
    "tao_luc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cap_nhat_luc" TIMESTAMPTZ NOT NULL,
    "hoan_tat_luc" TIMESTAMPTZ,
    "ghi_chu_tu_van" TEXT,
    "tong_tien" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "trang_thai" VARCHAR(20) NOT NULL DEFAULT 'NHAP',

    CONSTRAINT "hoa_don_pkey" PRIMARY KEY ("ma_hd")
);

-- CreateTable
CREATE TABLE "ct_hoa_don" (
    "ma_ct_ban" SERIAL NOT NULL,
    "ma_hd" INTEGER NOT NULL,
    "ma_thuoc" INTEGER NOT NULL,
    "so_luong" INTEGER NOT NULL,
    "don_gia_ban" DECIMAL(15,0) NOT NULL,

    CONSTRAINT "ct_hoa_don_pkey" PRIMARY KEY ("ma_ct_ban")
);

-- CreateTable
CREATE TABLE "ct_xuat_lo" (
    "ma_ct_xuat" SERIAL NOT NULL,
    "ma_ct_ban" INTEGER NOT NULL,
    "ma_lo" INTEGER NOT NULL,
    "so_luong_xuat" INTEGER NOT NULL,

    CONSTRAINT "ct_xuat_lo_pkey" PRIMARY KEY ("ma_ct_xuat")
);

-- CreateTable
CREATE TABLE "phieu_kiem_ke" (
    "ma_kk" SERIAL NOT NULL,
    "ma_nguoi_lap" INTEGER NOT NULL,
    "ma_nguoi_duyet" INTEGER,
    "tao_luc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cap_nhat_luc" TIMESTAMPTZ NOT NULL,
    "hoan_tat_luc" TIMESTAMPTZ,
    "trang_thai" VARCHAR(30) NOT NULL DEFAULT 'NHAP',

    CONSTRAINT "phieu_kiem_ke_pkey" PRIMARY KEY ("ma_kk")
);

-- CreateTable
CREATE TABLE "ct_kiem_ke" (
    "ma_ct_kk" SERIAL NOT NULL,
    "ma_kk" INTEGER NOT NULL,
    "ma_lo" INTEGER NOT NULL,
    "so_luong_he_thong" INTEGER NOT NULL,
    "version_ghi_nhan" BIGINT NOT NULL,
    "ghi_nhan_luc" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "so_luong_thuc_te" INTEGER NOT NULL,
    "ly_do" VARCHAR(255),

    CONSTRAINT "ct_kiem_ke_pkey" PRIMARY KEY ("ma_ct_kk")
);

-- CreateIndex
CREATE UNIQUE INDEX "tai_khoan_ma_nv_key" ON "tai_khoan"("ma_nv");

-- CreateIndex
CREATE UNIQUE INDEX "tai_khoan_ten_dang_nhap_key" ON "tai_khoan"("ten_dang_nhap");

-- CreateIndex
CREATE UNIQUE INDEX "vai_tro_ten_vai_tro_key" ON "vai_tro"("ten_vai_tro");

-- CreateIndex
CREATE UNIQUE INDEX "lo_thuoc_ma_thuoc_so_lo_han_su_dung_key" ON "lo_thuoc"("ma_thuoc", "so_lo", "han_su_dung");

-- CreateIndex
CREATE UNIQUE INDEX "ct_xuat_lo_ma_ct_ban_ma_lo_key" ON "ct_xuat_lo"("ma_ct_ban", "ma_lo");

-- CreateIndex
CREATE UNIQUE INDEX "ct_kiem_ke_ma_kk_ma_lo_key" ON "ct_kiem_ke"("ma_kk", "ma_lo");

-- AddForeignKey
ALTER TABLE "tai_khoan" ADD CONSTRAINT "tai_khoan_ma_nv_fkey" FOREIGN KEY ("ma_nv") REFERENCES "nhan_vien"("ma_nv") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tai_khoan_vai_tro" ADD CONSTRAINT "tai_khoan_vai_tro_ma_tk_fkey" FOREIGN KEY ("ma_tk") REFERENCES "tai_khoan"("ma_tk") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tai_khoan_vai_tro" ADD CONSTRAINT "tai_khoan_vai_tro_ma_vai_tro_fkey" FOREIGN KEY ("ma_vai_tro") REFERENCES "vai_tro"("ma_vai_tro") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lo_thuoc" ADD CONSTRAINT "lo_thuoc_ma_thuoc_fkey" FOREIGN KEY ("ma_thuoc") REFERENCES "thuoc"("ma_thuoc") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phieu_nhap" ADD CONSTRAINT "phieu_nhap_ma_ncc_fkey" FOREIGN KEY ("ma_ncc") REFERENCES "nha_cung_cap"("ma_ncc") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phieu_nhap" ADD CONSTRAINT "phieu_nhap_ma_nv_fkey" FOREIGN KEY ("ma_nv") REFERENCES "nhan_vien"("ma_nv") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_phieu_nhap" ADD CONSTRAINT "ct_phieu_nhap_ma_pn_fkey" FOREIGN KEY ("ma_pn") REFERENCES "phieu_nhap"("ma_pn") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_phieu_nhap" ADD CONSTRAINT "ct_phieu_nhap_ma_thuoc_fkey" FOREIGN KEY ("ma_thuoc") REFERENCES "thuoc"("ma_thuoc") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_phieu_nhap" ADD CONSTRAINT "ct_phieu_nhap_ma_lo_fkey" FOREIGN KEY ("ma_lo") REFERENCES "lo_thuoc"("ma_lo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "don_thuoc" ADD CONSTRAINT "don_thuoc_ma_nv_kiem_tra_fkey" FOREIGN KEY ("ma_nv_kiem_tra") REFERENCES "nhan_vien"("ma_nv") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_don_thuoc" ADD CONSTRAINT "ct_don_thuoc_ma_don_fkey" FOREIGN KEY ("ma_don") REFERENCES "don_thuoc"("ma_don") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_don_thuoc" ADD CONSTRAINT "ct_don_thuoc_ma_thuoc_fkey" FOREIGN KEY ("ma_thuoc") REFERENCES "thuoc"("ma_thuoc") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoa_don" ADD CONSTRAINT "hoa_don_ma_nv_fkey" FOREIGN KEY ("ma_nv") REFERENCES "nhan_vien"("ma_nv") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoa_don" ADD CONSTRAINT "hoa_don_ma_kh_fkey" FOREIGN KEY ("ma_kh") REFERENCES "khach_hang"("ma_kh") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hoa_don" ADD CONSTRAINT "hoa_don_ma_don_fkey" FOREIGN KEY ("ma_don") REFERENCES "don_thuoc"("ma_don") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_hoa_don" ADD CONSTRAINT "ct_hoa_don_ma_hd_fkey" FOREIGN KEY ("ma_hd") REFERENCES "hoa_don"("ma_hd") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_hoa_don" ADD CONSTRAINT "ct_hoa_don_ma_thuoc_fkey" FOREIGN KEY ("ma_thuoc") REFERENCES "thuoc"("ma_thuoc") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_xuat_lo" ADD CONSTRAINT "ct_xuat_lo_ma_ct_ban_fkey" FOREIGN KEY ("ma_ct_ban") REFERENCES "ct_hoa_don"("ma_ct_ban") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_xuat_lo" ADD CONSTRAINT "ct_xuat_lo_ma_lo_fkey" FOREIGN KEY ("ma_lo") REFERENCES "lo_thuoc"("ma_lo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phieu_kiem_ke" ADD CONSTRAINT "phieu_kiem_ke_ma_nguoi_lap_fkey" FOREIGN KEY ("ma_nguoi_lap") REFERENCES "nhan_vien"("ma_nv") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phieu_kiem_ke" ADD CONSTRAINT "phieu_kiem_ke_ma_nguoi_duyet_fkey" FOREIGN KEY ("ma_nguoi_duyet") REFERENCES "nhan_vien"("ma_nv") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_kiem_ke" ADD CONSTRAINT "ct_kiem_ke_ma_kk_fkey" FOREIGN KEY ("ma_kk") REFERENCES "phieu_kiem_ke"("ma_kk") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ct_kiem_ke" ADD CONSTRAINT "ct_kiem_ke_ma_lo_fkey" FOREIGN KEY ("ma_lo") REFERENCES "lo_thuoc"("ma_lo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ====================================================================
-- RÀNG BUỘC BỔ SUNG THEO QUYẾT ĐỊNH D24 VÀ QUY TẮC NGHIỆP VỤ BR15
-- ====================================================================

-- 1. Partial Unique Index: Cho phép tái sử dụng đơn thuốc khi hóa đơn nháp bị hủy (D24)
CREATE UNIQUE INDEX "hoa_don_ma_don_active_unique" 
ON "hoa_don"("ma_don") 
WHERE "trang_thai" != 'DA_HUY' AND "ma_don" IS NOT NULL;

-- 2. CHECK constraints: Đảm bảo số lượng và tiền không âm (BR15)
ALTER TABLE "thuoc" ADD CONSTRAINT "thuoc_gia_ban_check" CHECK ("gia_ban" >= 0);
ALTER TABLE "thuoc" ADD CONSTRAINT "thuoc_nguong_canh_bao_check" CHECK ("nguong_canh_bao" >= 0);
ALTER TABLE "lo_thuoc" ADD CONSTRAINT "lo_thuoc_so_luong_ton_check" CHECK ("so_luong_ton" >= 0);
ALTER TABLE "lo_thuoc" ADD CONSTRAINT "lo_thuoc_version_check" CHECK ("version" >= 0);
ALTER TABLE "phieu_nhap" ADD CONSTRAINT "phieu_nhap_tong_tien_check" CHECK ("tong_tien" >= 0);
ALTER TABLE "ct_phieu_nhap" ADD CONSTRAINT "ct_phieu_nhap_so_luong_check" CHECK ("so_luong" > 0);
ALTER TABLE "ct_phieu_nhap" ADD CONSTRAINT "ct_phieu_nhap_don_gia_nhap_check" CHECK ("don_gia_nhap" >= 0);
ALTER TABLE "ct_don_thuoc" ADD CONSTRAINT "ct_don_thuoc_so_luong_ke_check" CHECK ("so_luong_ke" > 0);
ALTER TABLE "hoa_don" ADD CONSTRAINT "hoa_don_tong_tien_check" CHECK ("tong_tien" >= 0);
ALTER TABLE "ct_hoa_don" ADD CONSTRAINT "ct_hoa_don_so_luong_check" CHECK ("so_luong" > 0);
ALTER TABLE "ct_hoa_don" ADD CONSTRAINT "ct_hoa_don_don_gia_ban_check" CHECK ("don_gia_ban" >= 0);
ALTER TABLE "ct_xuat_lo" ADD CONSTRAINT "ct_xuat_lo_so_luong_xuat_check" CHECK ("so_luong_xuat" > 0);
ALTER TABLE "ct_kiem_ke" ADD CONSTRAINT "ct_kiem_ke_so_luong_he_thong_check" CHECK ("so_luong_he_thong" >= 0);
ALTER TABLE "ct_kiem_ke" ADD CONSTRAINT "ct_kiem_ke_so_luong_thuc_te_check" CHECK ("so_luong_thuc_te" >= 0);
ALTER TABLE "ct_kiem_ke" ADD CONSTRAINT "ct_kiem_ke_version_ghi_nhan_check" CHECK ("version_ghi_nhan" >= 0);
