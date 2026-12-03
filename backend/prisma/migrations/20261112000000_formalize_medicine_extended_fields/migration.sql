-- Formalize extended columns on "thuoc" (Medicine) in 3NF and remove redundant "ten_ncc_mac_dinh"

ALTER TABLE "thuoc"
  ADD COLUMN IF NOT EXISTS "gia_von" DECIMAL(15, 0),
  ADD COLUMN IF NOT EXISTS "hang_san_xuat" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "quy_cach_dong_goi" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "anh_thuoc" TEXT,
  ADD COLUMN IF NOT EXISTS "ma_ncc_mac_dinh" INTEGER;

-- Clean up any orphan supplier references before adding foreign key
UPDATE "thuoc"
SET "ma_ncc_mac_dinh" = NULL
WHERE "ma_ncc_mac_dinh" IS NOT NULL
  AND "ma_ncc_mac_dinh" NOT IN (SELECT "ma_ncc" FROM "nha_cung_cap");

-- Remove denormalized supplier name column (3NF: resolve via FK to nha_cung_cap)
ALTER TABLE "thuoc"
  DROP COLUMN IF EXISTS "ten_ncc_mac_dinh";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'thuoc_gia_von_check'
  ) THEN
    ALTER TABLE "thuoc"
      ADD CONSTRAINT "thuoc_gia_von_check" CHECK ("gia_von" IS NULL OR "gia_von" >= 0);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'thuoc_ma_ncc_mac_dinh_fkey'
  ) THEN
    ALTER TABLE "thuoc"
      ADD CONSTRAINT "thuoc_ma_ncc_mac_dinh_fkey"
      FOREIGN KEY ("ma_ncc_mac_dinh") REFERENCES "nha_cung_cap"("ma_ncc")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
