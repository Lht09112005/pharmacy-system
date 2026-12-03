import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

export const SEED_SUPPLIERS = [
  {
    "id": 1,
    "name": "Công ty Cổ phần Dược Hậu Giang (DHG Pharma)",
    "phone": "02923891433",
    "address": "288 Bis Nguyễn Văn Cừ, Q. Ninh Kiều, TP. Cần Thơ",
    "isActive": true
  },
  {
    "id": 2,
    "name": "Công ty CP Traphaco",
    "phone": "02436815097",
    "address": "75 Yên Ninh, Q. Ba Đình, TP. Hà Nội",
    "isActive": true
  },
  {
    "id": 3,
    "name": "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    "phone": "02773851270",
    "address": "66 Quốc lộ 30, P. Mỹ Phú, TP. Cao Lãnh, Đồng Tháp",
    "isActive": true
  }
];

export const SEED_MEDICINES = [
  {
    "id": 1,
    "name": "Hapacol 650 DHG",
    "activeIngredient": "Paracetamol",
    "dosage": "650mg",
    "dosageForm": "Viên nén",
    "unit": "Viên",
    "price": 2000,
    "costPrice": 1400,
    "manufacturer": "DHG Pharma (Việt Nam)",
    "packagingSpec": "Hộp 10 vỉ × 10 viên nén",
    "imageUrl": null,
    "defaultSupplierId": 1,
    "requiresPrescription": false,
    "warningThreshold": 50,
    "isActive": true
  },
  {
    "id": 2,
    "name": "Augmentin 1g GSK",
    "activeIngredient": "Amoxicillin + Clavulanic Acid",
    "dosage": "875mg/125mg",
    "dosageForm": "Viên nén bao phim",
    "unit": "Viên",
    "price": 22000,
    "costPrice": 17500,
    "manufacturer": "GlaxoSmithKline - GSK (Anh)",
    "packagingSpec": "Hộp 2 vỉ × 7 viên nén bao phim",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": true,
    "warningThreshold": 30,
    "isActive": true
  },
  {
    "id": 3,
    "name": "Panadol Extra Đỏ",
    "activeIngredient": "Paracetamol + Caffeine",
    "dosage": "500mg/65mg",
    "dosageForm": "Viên nén",
    "unit": "Viên",
    "price": 2500,
    "costPrice": 1900,
    "manufacturer": "GSK (Thái Lan / Anh)",
    "packagingSpec": "Hộp 15 vỉ × 12 viên nén",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 60,
    "isActive": true
  },
  {
    "id": 4,
    "name": "Nexium Mups 40mg",
    "activeIngredient": "Esomeprazole",
    "dosage": "40mg",
    "dosageForm": "Viên nén kháng dịch vị",
    "unit": "Viên",
    "price": 28000,
    "costPrice": 22500,
    "manufacturer": "AstraZeneca (Thụy Điển)",
    "packagingSpec": "Hộp 4 vỉ × 7 viên kháng dịch vị",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": true,
    "warningThreshold": 25,
    "isActive": true
  },
  {
    "id": 5,
    "name": "Berberin BM 100mg",
    "activeIngredient": "Berberin clorid",
    "dosage": "100mg",
    "dosageForm": "Viên bao đường",
    "unit": "Lọ",
    "price": 32000,
    "costPrice": 24000,
    "manufacturer": "Công ty CP Traphaco (Việt Nam)",
    "packagingSpec": "Lọ 100 viên bao đường",
    "imageUrl": null,
    "defaultSupplierId": 2,
    "requiresPrescription": false,
    "warningThreshold": 15,
    "isActive": true
  },
  {
    "id": 6,
    "name": "Oresol 245 DHG (Cam)",
    "activeIngredient": "Natri clorid + Kali clorid + Glucose",
    "dosage": "4.1g",
    "dosageForm": "Thuốc bột pha uống",
    "unit": "Gói",
    "price": 3000,
    "costPrice": 2100,
    "manufacturer": "DHG Pharma (Việt Nam)",
    "packagingSpec": "Hộp 20 gói × 4.1g hương cam",
    "imageUrl": null,
    "defaultSupplierId": 1,
    "requiresPrescription": false,
    "warningThreshold": 40,
    "isActive": true
  },
  {
    "id": 7,
    "name": "Hoạt huyết Nhất Nhất",
    "activeIngredient": "Cao khô dược liệu hoạt huyết (Đương quy, Xuyên khung, Ích mẫu...)",
    "dosage": "672mg",
    "dosageForm": "Viên nén bao phim",
    "unit": "Viên",
    "price": 4000,
    "costPrice": 3100,
    "manufacturer": "Dược phẩm Nhất Nhất (Việt Nam)",
    "packagingSpec": "Hộp 3 vỉ × 10 viên nén bao phim",
    "imageUrl": null,
    "defaultSupplierId": 2,
    "requiresPrescription": false,
    "warningThreshold": 30,
    "isActive": true
  },
  {
    "id": 8,
    "name": "Telfast HD 180mg Sanofi",
    "activeIngredient": "Fexofenadine HCl",
    "dosage": "180mg",
    "dosageForm": "Viên nén bao phim",
    "unit": "Viên",
    "price": 9500,
    "costPrice": 7200,
    "manufacturer": "Sanofi Aventis (Pháp)",
    "packagingSpec": "Hộp 1 vỉ × 10 viên nén bao phim",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 30,
    "isActive": true
  },
  {
    "id": 9,
    "name": "Pantoloc 40mg Takeda",
    "activeIngredient": "Pantoprazole",
    "dosage": "40mg",
    "dosageForm": "Viên nén kháng dịch vị",
    "unit": "Viên",
    "price": 18500,
    "costPrice": 14500,
    "manufacturer": "Takeda GmbH (Đức)",
    "packagingSpec": "Hộp 2 vỉ × 7 viên kháng dịch vị",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": true,
    "warningThreshold": 28,
    "isActive": true
  },
  {
    "id": 10,
    "name": "Boganic Forte Traphaco",
    "activeIngredient": "Cao Actiso + Cao Rau đắng đất + Cao Bìm bìm",
    "dosage": "200mg/150mg/16mg",
    "dosageForm": "Viên bao đường",
    "unit": "Viên",
    "price": 1500,
    "costPrice": 950,
    "manufacturer": "Công ty CP Traphaco (Việt Nam)",
    "packagingSpec": "Hộp 5 vỉ × 20 viên bao đường",
    "imageUrl": null,
    "defaultSupplierId": 2,
    "requiresPrescription": false,
    "warningThreshold": 60,
    "isActive": true
  },
  {
    "id": 11,
    "name": "Hidrasec 30mg Children",
    "activeIngredient": "Racecadotril",
    "dosage": "30mg",
    "dosageForm": "Thuốc bột pha uống",
    "unit": "Gói",
    "price": 7500,
    "costPrice": 5800,
    "manufacturer": "Abbott / Ferrer (Tây Ban Nha)",
    "packagingSpec": "Hộp 16 gói thuốc bột pha uống",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": true,
    "warningThreshold": 32,
    "isActive": true
  },
  {
    "id": 12,
    "name": "Omeprazol 20mg DHG",
    "activeIngredient": "Omeprazole",
    "dosage": "20mg",
    "dosageForm": "Viên nang",
    "unit": "Viên",
    "price": 1800,
    "costPrice": 1200,
    "manufacturer": "DHG Pharma (Việt Nam)",
    "packagingSpec": "Hộp 3 vỉ × 10 viên nang cứng",
    "imageUrl": null,
    "defaultSupplierId": 1,
    "requiresPrescription": false,
    "warningThreshold": 45,
    "isActive": true
  },
  {
    "id": 13,
    "name": "Celebrex 200mg Pfizer",
    "activeIngredient": "Celecoxib",
    "dosage": "200mg",
    "dosageForm": "Viên nang",
    "unit": "Viên",
    "price": 14500,
    "costPrice": 11200,
    "manufacturer": "Pfizer Pharmaceuticals (Mỹ)",
    "packagingSpec": "Hộp 3 vỉ × 10 viên nang cứng",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": true,
    "warningThreshold": 30,
    "isActive": true
  },
  {
    "id": 14,
    "name": "Efferalgan 500mg UPSA",
    "activeIngredient": "Paracetamol",
    "dosage": "500mg",
    "dosageForm": "Viên sủi",
    "unit": "Viên",
    "price": 3800,
    "costPrice": 2800,
    "manufacturer": "UPSA SAS (Pháp)",
    "packagingSpec": "Hộp 4 vỉ × 4 viên sủi",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 32,
    "isActive": true
  },
  {
    "id": 15,
    "name": "Berocca Performance Cam",
    "activeIngredient": "Vitamin nhóm B + Vitamin C + Kẽm + Magnesi",
    "dosage": "500mg/10mg",
    "dosageForm": "Viên sủi",
    "unit": "Viên",
    "price": 9000,
    "costPrice": 6800,
    "manufacturer": "Bayer Consumer Care (Đức)",
    "packagingSpec": "Tuýp 10 viên sủi hương cam",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 20,
    "isActive": true
  },
  {
    "id": 16,
    "name": "Klamentin 250/31.25 DHG",
    "activeIngredient": "Amoxicillin + Acid Clavulanic",
    "dosage": "250mg/31.25mg",
    "dosageForm": "Bột pha hỗn dịch",
    "unit": "Gói",
    "price": 6500,
    "costPrice": 4800,
    "manufacturer": "DHG Pharma (Việt Nam)",
    "packagingSpec": "Hộp 12 gói bột pha hỗn dịch",
    "imageUrl": null,
    "defaultSupplierId": 1,
    "requiresPrescription": true,
    "warningThreshold": 24,
    "isActive": true
  },
  {
    "id": 17,
    "name": "Smecta Pháp (Hương Cam)",
    "activeIngredient": "Diosmectite",
    "dosage": "3g",
    "dosageForm": "Bột pha hỗn dịch",
    "unit": "Gói",
    "price": 4500,
    "costPrice": 3400,
    "manufacturer": "Ipsen Pharma (Pháp)",
    "packagingSpec": "Hộp 30 gói bột pha hỗn dịch",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 40,
    "isActive": true
  },
  {
    "id": 18,
    "name": "Siro Ho Prospan Đức 100ml",
    "activeIngredient": "Cao khô lá Thường xuân (Hedera helix)",
    "dosage": "700mg/100ml",
    "dosageForm": "Siro - Hỗn dịch uống",
    "unit": "Chai",
    "price": 78000,
    "costPrice": 62000,
    "manufacturer": "Engelhard Arzneimittel (Đức)",
    "packagingSpec": "Chai 100ml siro thảo dược",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 12,
    "isActive": true
  },
  {
    "id": 19,
    "name": "Gaviscon Dual Action 10ml",
    "activeIngredient": "Natri Alginat + Natri Bicarbonat + Calci Carbonat",
    "dosage": "500mg/213mg/325mg",
    "dosageForm": "Siro - Hỗn dịch uống",
    "unit": "Gói",
    "price": 7500,
    "costPrice": 5600,
    "manufacturer": "Reckitt Benckiser (Anh)",
    "packagingSpec": "Hộp 24 gói × 10ml hỗn dịch uống",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 30,
    "isActive": true
  },
  {
    "id": 20,
    "name": "V.Rohto Vitamin 13ml",
    "activeIngredient": "Vitamin E + Vitamin B6 + Na Chondroitin Sulfat",
    "dosage": "13ml",
    "dosageForm": "Thuốc nhỏ mắt - mũi",
    "unit": "Lọ",
    "price": 52000,
    "costPrice": 39000,
    "manufacturer": "Rohto-Mentholatum (Nhật Bản / VN)",
    "packagingSpec": "Lọ 13ml dung dịch nhỏ mắt",
    "imageUrl": null,
    "defaultSupplierId": 2,
    "requiresPrescription": false,
    "warningThreshold": 20,
    "isActive": true
  },
  {
    "id": 21,
    "name": "Otrivin 0.05% Nhỏ mũi",
    "activeIngredient": "Xylometazoline HCl",
    "dosage": "0.05% (10ml)",
    "dosageForm": "Thuốc nhỏ mắt - mũi",
    "unit": "Lọ",
    "price": 58000,
    "costPrice": 44000,
    "manufacturer": "Novartis / GSK (Thụy Sĩ)",
    "packagingSpec": "Lọ 10ml thuốc nhỏ mũi",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 15,
    "isActive": true
  },
  {
    "id": 22,
    "name": "Kem bôi da Silkron 10g",
    "activeIngredient": "Betamethason + Clotrimazol + Gentamicin",
    "dosage": "10g",
    "dosageForm": "Kem - Gel bôi ngoài da",
    "unit": "Tuýp",
    "price": 26000,
    "costPrice": 19000,
    "manufacturer": "Dongkwang Pharm (Hàn Quốc)",
    "packagingSpec": "Tuýp 10g kem bôi ngoài da",
    "imageUrl": null,
    "defaultSupplierId": 2,
    "requiresPrescription": false,
    "warningThreshold": 15,
    "isActive": true
  },
  {
    "id": 23,
    "name": "Gel giảm đau Voltaren Emulgel 20g",
    "activeIngredient": "Diclofenac diethylamine",
    "dosage": "1.16% (20g)",
    "dosageForm": "Kem - Gel bôi ngoài da",
    "unit": "Tuýp",
    "price": 65000,
    "costPrice": 49000,
    "manufacturer": "GSK / Novartis (Thụy Sĩ)",
    "packagingSpec": "Tuýp 20g gel bôi ngoài da",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 12,
    "isActive": true
  },
  {
    "id": 24,
    "name": "Alaxan United Pharma",
    "activeIngredient": "Paracetamol + Ibuprofen",
    "dosage": "325mg/200mg",
    "dosageForm": "Giảm đau - Hạ sốt",
    "unit": "Viên",
    "price": 2000,
    "costPrice": 1450,
    "manufacturer": "United International Pharma",
    "packagingSpec": "Hộp 10 vỉ × 10 viên nén",
    "imageUrl": null,
    "defaultSupplierId": 1,
    "requiresPrescription": false,
    "warningThreshold": 50,
    "isActive": true
  },
  {
    "id": 25,
    "name": "Zinnat 500mg GSK",
    "activeIngredient": "Cefuroxime axetil",
    "dosage": "500mg",
    "dosageForm": "Kháng sinh - Kháng viêm",
    "unit": "Viên",
    "price": 26000,
    "costPrice": 20500,
    "manufacturer": "GlaxoSmithKline - GSK (Anh)",
    "packagingSpec": "Hộp 1 vỉ × 10 viên nén bao phim",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": true,
    "warningThreshold": 25,
    "isActive": true
  },
  {
    "id": 26,
    "name": "Alpha Choay Sanofi",
    "activeIngredient": "Alphachymotrypsin",
    "dosage": "4.2mg (21 microkatals)",
    "dosageForm": "Kháng sinh - Kháng viêm",
    "unit": "Viên",
    "price": 2400,
    "costPrice": 1750,
    "manufacturer": "Sanofi Aventis (Việt Nam / Pháp)",
    "packagingSpec": "Hộp 2 vỉ × 15 viên nén",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 45,
    "isActive": true
  },
  {
    "id": 27,
    "name": "Men vi sinh Enterogermina 2 tỷ/5ml",
    "activeIngredient": "Bào tử Bacillus clausii kháng đa kháng sinh",
    "dosage": "2 tỷ/5ml",
    "dosageForm": "Tiêu hóa - Dạ dày",
    "unit": "Ống",
    "price": 8500,
    "costPrice": 6400,
    "manufacturer": "Sanofi (Ý)",
    "packagingSpec": "Hộp 2 vỉ × 10 ống uống 5ml",
    "imageUrl": null,
    "defaultSupplierId": 3,
    "requiresPrescription": false,
    "warningThreshold": 40,
    "isActive": true
  },
  {
    "id": 28,
    "name": "Enervon C 500mg United",
    "activeIngredient": "Vitamin C + Vitamin B1, B2, B3, B5, B6",
    "dosage": "500mg",
    "dosageForm": "Vitamin & Khoáng chất",
    "unit": "Viên",
    "price": 2500,
    "costPrice": 1800,
    "manufacturer": "United International Pharma",
    "packagingSpec": "Hộp 10 vỉ × 10 viên bao đường",
    "imageUrl": null,
    "defaultSupplierId": 1,
    "requiresPrescription": false,
    "warningThreshold": 50,
    "isActive": true
  }
];

export const SEED_BATCHES = [
  {
    "id": 1,
    "medicineId": 1,
    "batchNumber": "HP2501",
    "expiryDate": "2027-08-15T00:00:00.000Z",
    "stockQuantity": 132,
    "version": 11
  },
  {
    "id": 2,
    "medicineId": 2,
    "batchNumber": "AU2409",
    "expiryDate": "2026-11-20T00:00:00.000Z",
    "stockQuantity": 0,
    "version": 6
  },
  {
    "id": 3,
    "medicineId": 2,
    "batchNumber": "AU2504",
    "expiryDate": "2027-10-30T00:00:00.000Z",
    "stockQuantity": 59,
    "version": 8
  },
  {
    "id": 4,
    "medicineId": 3,
    "batchNumber": "PN2502",
    "expiryDate": "2027-12-31T00:00:00.000Z",
    "stockQuantity": 202,
    "version": 8
  },
  {
    "id": 5,
    "medicineId": 4,
    "batchNumber": "NX2501",
    "expiryDate": "2027-06-30T00:00:00.000Z",
    "stockQuantity": 8,
    "version": 6
  },
  {
    "id": 6,
    "medicineId": 5,
    "batchNumber": "BB2408",
    "expiryDate": "2026-11-10T00:00:00.000Z",
    "stockQuantity": 12,
    "version": 3
  },
  {
    "id": 7,
    "medicineId": 6,
    "batchNumber": "OR2503",
    "expiryDate": "2028-03-15T00:00:00.000Z",
    "stockQuantity": 138,
    "version": 5
  },
  {
    "id": 8,
    "medicineId": 1,
    "batchNumber": "LO-281231-1",
    "expiryDate": "2028-12-31T00:00:00.000Z",
    "stockQuantity": 1000,
    "version": 3
  },
  {
    "id": 9,
    "medicineId": 7,
    "batchNumber": "LO-281231-7",
    "expiryDate": "2028-12-31T00:00:00.000Z",
    "stockQuantity": 0,
    "version": 5
  },
  {
    "id": 10,
    "medicineId": 7,
    "batchNumber": "LO-290630-7",
    "expiryDate": "2029-06-30T00:00:00.000Z",
    "stockQuantity": 39,
    "version": 4
  },
  {
    "id": 11,
    "medicineId": 8,
    "batchNumber": "TF2506",
    "expiryDate": "2028-01-20T00:00:00.000Z",
    "stockQuantity": 90,
    "version": 1
  },
  {
    "id": 12,
    "medicineId": 9,
    "batchNumber": "PT2505",
    "expiryDate": "2027-11-15T00:00:00.000Z",
    "stockQuantity": 84,
    "version": 1
  },
  {
    "id": 13,
    "medicineId": 10,
    "batchNumber": "BG2507",
    "expiryDate": "2028-05-30T00:00:00.000Z",
    "stockQuantity": 300,
    "version": 1
  },
  {
    "id": 14,
    "medicineId": 11,
    "batchNumber": "HD2504",
    "expiryDate": "2027-09-25T00:00:00.000Z",
    "stockQuantity": 80,
    "version": 1
  },
  {
    "id": 15,
    "medicineId": 12,
    "batchNumber": "OM2508",
    "expiryDate": "2028-04-10T00:00:00.000Z",
    "stockQuantity": 174,
    "version": 2
  },
  {
    "id": 16,
    "medicineId": 13,
    "batchNumber": "CB2503",
    "expiryDate": "2027-10-18T00:00:00.000Z",
    "stockQuantity": 90,
    "version": 1
  },
  {
    "id": 17,
    "medicineId": 14,
    "batchNumber": "EF2412",
    "expiryDate": "2026-12-05T00:00:00.000Z",
    "stockQuantity": 26,
    "version": 2
  },
  {
    "id": 18,
    "medicineId": 14,
    "batchNumber": "EF2509",
    "expiryDate": "2027-11-30T00:00:00.000Z",
    "stockQuantity": 128,
    "version": 1
  },
  {
    "id": 19,
    "medicineId": 15,
    "batchNumber": "BR2506",
    "expiryDate": "2028-02-28T00:00:00.000Z",
    "stockQuantity": 70,
    "version": 1
  },
  {
    "id": 20,
    "medicineId": 16,
    "batchNumber": "KL2505",
    "expiryDate": "2027-12-15T00:00:00.000Z",
    "stockQuantity": 96,
    "version": 1
  },
  {
    "id": 21,
    "medicineId": 17,
    "batchNumber": "SM2501",
    "expiryDate": "2026-12-28T00:00:00.000Z",
    "stockQuantity": 45,
    "version": 1
  },
  {
    "id": 22,
    "medicineId": 17,
    "batchNumber": "SM2509",
    "expiryDate": "2028-04-15T00:00:00.000Z",
    "stockQuantity": 150,
    "version": 1
  },
  {
    "id": 23,
    "medicineId": 18,
    "batchNumber": "PR2412",
    "expiryDate": "2026-12-18T00:00:00.000Z",
    "stockQuantity": 14,
    "version": 1
  },
  {
    "id": 24,
    "medicineId": 18,
    "batchNumber": "PR2508",
    "expiryDate": "2028-02-20T00:00:00.000Z",
    "stockQuantity": 36,
    "version": 1
  },
  {
    "id": 25,
    "medicineId": 19,
    "batchNumber": "GV2507",
    "expiryDate": "2028-03-20T00:00:00.000Z",
    "stockQuantity": 120,
    "version": 1
  },
  {
    "id": 26,
    "medicineId": 20,
    "batchNumber": "VR2504",
    "expiryDate": "2027-09-10T00:00:00.000Z",
    "stockQuantity": 8,
    "version": 1
  },
  {
    "id": 27,
    "medicineId": 21,
    "batchNumber": "OT2406",
    "expiryDate": "2026-10-25T00:00:00.000Z",
    "stockQuantity": 6,
    "version": 1
  },
  {
    "id": 28,
    "medicineId": 21,
    "batchNumber": "OT2505",
    "expiryDate": "2027-09-30T00:00:00.000Z",
    "stockQuantity": 35,
    "version": 1
  },
  {
    "id": 29,
    "medicineId": 22,
    "batchNumber": "SK2503",
    "expiryDate": "2027-08-20T00:00:00.000Z",
    "stockQuantity": 5,
    "version": 1
  },
  {
    "id": 30,
    "medicineId": 23,
    "batchNumber": "VT2506",
    "expiryDate": "2028-01-15T00:00:00.000Z",
    "stockQuantity": 32,
    "version": 1
  },
  {
    "id": 31,
    "medicineId": 24,
    "batchNumber": "AX2508",
    "expiryDate": "2028-06-30T00:00:00.000Z",
    "stockQuantity": 250,
    "version": 1
  },
  {
    "id": 32,
    "medicineId": 25,
    "batchNumber": "ZN2505",
    "expiryDate": "2027-11-20T00:00:00.000Z",
    "stockQuantity": 70,
    "version": 1
  },
  {
    "id": 33,
    "medicineId": 26,
    "batchNumber": "AC2507",
    "expiryDate": "2028-03-31T00:00:00.000Z",
    "stockQuantity": 150,
    "version": 1
  },
  {
    "id": 34,
    "medicineId": 27,
    "batchNumber": "EG2509",
    "expiryDate": "2028-05-15T00:00:00.000Z",
    "stockQuantity": 140,
    "version": 1
  },
  {
    "id": 35,
    "medicineId": 28,
    "batchNumber": "EV2508",
    "expiryDate": "2028-07-20T00:00:00.000Z",
    "stockQuantity": 200,
    "version": 1
  }
];

export const SEED_CUSTOMERS = [
  {
    "id": 1,
    "fullName": "Trần Thị Thu Hà",
    "phone": "0909123456"
  },
  {
    "id": 2,
    "fullName": "Phạm Hoàng Nam",
    "phone": "0918234567"
  },
  {
    "id": 3,
    "fullName": "Lê Văn Hùng",
    "phone": "0933456789"
  },
  {
    "id": 4,
    "fullName": "Danisa",
    "phone": "0903123456"
  }
];

export const SEED_PRESCRIPTIONS = [
  {
    "id": 1,
    "prescriptionDate": "2026-10-14T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Trần Thị Thu Hà",
    "buyerName": "Trần Thị Thu Hà",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-10-14T08:30:00.000Z",
    "items": [
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g (Amoxicillin 875mg + Clavulanic 125mg)",
        "dosageOnRx": "1g",
        "unitOnRx": "Viên",
        "prescribedQuantity": 14,
        "instruction": "Uống ngày 2 lần, mỗi lần 1 viên sau ăn"
      }
    ]
  },
  {
    "id": 2,
    "prescriptionDate": "2026-10-15T00:00:00.000Z",
    "prescriberName": "DS. Nguyễn Văn A",
    "patientName": "Phạm Hoàng Nam",
    "buyerName": "Phạm Hoàng Nam",
    "imageUrl": null,
    "reviewedByStaffId": 1,
    "reviewedAt": "2026-10-15T07:45:00.000Z",
    "items": [
      {
        "medicineId": 4,
        "medicineNameOnRx": "Nexium Mups 40mg (Esomeprazole)",
        "dosageOnRx": "40mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 14,
        "instruction": "Uống 1 viên trước bữa ăn sáng 30 phút"
      }
    ]
  },
  {
    "id": 3,
    "prescriptionDate": "2026-10-16T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Lê Văn Hùng",
    "buyerName": "Lê Văn Hùng",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-10-16T09:15:00.000Z",
    "items": [
      {
        "medicineId": 5,
        "medicineNameOnRx": "Berberin BM 100mg",
        "dosageOnRx": "100mg",
        "unitOnRx": "Lọ",
        "prescribedQuantity": 1,
        "instruction": "Uống theo hướng dẫn trên nhãn lọ thuốc"
      },
      {
        "medicineId": 6,
        "medicineNameOnRx": "Oresol 245 DHG (Cam)",
        "dosageOnRx": "4.1g",
        "unitOnRx": "Gói",
        "prescribedQuantity": 5,
        "instruction": "Pha 1 gói trong 200ml nước đun sôi để nguội"
      }
    ]
  },
  {
    "id": 4,
    "prescriptionDate": "2026-10-27T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách vãng lai",
    "buyerName": "Khách vãng lai",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-10-27T00:59:50.578Z",
    "items": [
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG (Mua lẻ 1 Vỉ)",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 10,
        "instruction": "Mua lẻ: 1 Vỉ (Quy đổi 10 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần"
      }
    ]
  },
  {
    "id": 5,
    "prescriptionDate": "2026-10-27T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách vãng lai",
    "buyerName": "Khách vãng lai",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-10-27T07:53:07.330Z",
    "items": [
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 3,
        "medicineNameOnRx": "Panadol Extra Đỏ",
        "dosageOnRx": "500mg/65mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      }
    ]
  },
  {
    "id": 6,
    "prescriptionDate": "2026-11-05T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách vãng lai",
    "buyerName": "Khách vãng lai",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-05T03:20:45.132Z",
    "items": [
      {
        "medicineId": 4,
        "medicineNameOnRx": "Nexium Mups 40mg",
        "dosageOnRx": "40mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 1,
        "instruction": "Mua lẻ: 1 Viên — Dùng theo hướng dẫn trên bao bì hoặc khi cần"
      }
    ]
  },
  {
    "id": 7,
    "prescriptionDate": "2026-11-11T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách vãng lai",
    "buyerName": "Khách vãng lai",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-11T15:24:44.003Z",
    "items": [
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 14,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 7 ngày"
      }
    ]
  },
  {
    "id": 8,
    "prescriptionDate": "2026-11-12T00:00:00.000Z",
    "prescriberName": "BS.CKI Nguyễn Hữu Phước - BV Nhân dân Gia Định",
    "patientName": "Trần Văn Bệnh",
    "buyerName": "Trần Văn Bệnh",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-12T02:28:17.832Z",
    "items": [
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 7,
        "instruction": "Mua lẻ: 1 Vỉ (Quy đổi 7 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần"
      }
    ]
  },
  {
    "id": 9,
    "prescriptionDate": "2026-11-12T00:00:00.000Z",
    "prescriberName": "DS. Nguyễn Văn A",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 1,
    "reviewedAt": "2026-11-12T13:12:32.734Z",
    "items": [
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 14,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 7 ngày"
      }
    ]
  },
  {
    "id": 10,
    "prescriptionDate": "2026-11-12T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-12T13:33:39.392Z",
    "items": [
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 14,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 7 ngày"
      },
      {
        "medicineId": 3,
        "medicineNameOnRx": "Panadol Extra Đỏ",
        "dosageOnRx": "500mg/65mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      }
    ]
  },
  {
    "id": 11,
    "prescriptionDate": "2026-11-12T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-12T13:54:39.078Z",
    "items": [
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 14,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 7 ngày"
      }
    ]
  },
  {
    "id": 12,
    "prescriptionDate": "2026-11-12T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-12T13:59:50.240Z",
    "items": [
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 7,
        "instruction": "Mua lẻ: 1 Vỉ (Quy đổi 7 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần"
      },
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 4,
        "medicineNameOnRx": "Nexium Mups 40mg",
        "dosageOnRx": "40mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 3,
        "instruction": "Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Trước ăn 30 phút) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 6,
        "medicineNameOnRx": "Oresol 245 DHG (Cam)",
        "dosageOnRx": "4.1g",
        "unitOnRx": "Gói",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 gói (2 gói/ngày • Sau ăn) — Dùng trong 3 ngày"
      }
    ]
  },
  {
    "id": 13,
    "prescriptionDate": "2026-11-13T00:00:00.000Z",
    "prescriberName": "DS. Nguyễn Văn A",
    "patientName": "Danisa",
    "buyerName": "Danisa",
    "imageUrl": null,
    "reviewedByStaffId": 1,
    "reviewedAt": "2026-11-13T03:32:11.419Z",
    "items": [
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 3,
        "instruction": "Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Sau ăn) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 4,
        "medicineNameOnRx": "Nexium Mups 40mg",
        "dosageOnRx": "40mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Trước ăn 30 phút) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 7,
        "medicineNameOnRx": "Hoạt huyết nhất nhất",
        "dosageOnRx": null,
        "unitOnRx": "Hộp",
        "prescribedQuantity": 1,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày"
      }
    ]
  },
  {
    "id": 14,
    "prescriptionDate": "2026-11-13T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-13T04:06:47.562Z",
    "items": [
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 3,
        "medicineNameOnRx": "Panadol Extra Đỏ",
        "dosageOnRx": "500mg/65mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      }
    ]
  },
  {
    "id": 15,
    "prescriptionDate": "2026-11-13T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-13T08:47:27.970Z",
    "items": [
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 3,
        "medicineNameOnRx": "Panadol Extra Đỏ",
        "dosageOnRx": "500mg/65mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      }
    ]
  },
  {
    "id": 16,
    "prescriptionDate": "2026-11-13T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-13T09:16:15.600Z",
    "items": [
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 14,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 7 ngày"
      },
      {
        "medicineId": 3,
        "medicineNameOnRx": "Panadol Extra Đỏ",
        "dosageOnRx": "500mg/65mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 1,
        "medicineNameOnRx": "Hapacol 650 DHG",
        "dosageOnRx": "650mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      }
    ]
  },
  {
    "id": 17,
    "prescriptionDate": "2026-11-13T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-13T09:17:05.338Z",
    "items": [
      {
        "medicineId": 3,
        "medicineNameOnRx": "Panadol Extra Đỏ",
        "dosageOnRx": "500mg/65mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 4,
        "medicineNameOnRx": "Nexium Mups 40mg",
        "dosageOnRx": "40mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 3,
        "instruction": "Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Trước ăn 30 phút) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 2,
        "medicineNameOnRx": "Augmentin 1g GSK",
        "dosageOnRx": "875mg/125mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 7,
        "instruction": "Mua lẻ: 1 Vỉ (Quy đổi 7 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần"
      }
    ]
  },
  {
    "id": 18,
    "prescriptionDate": "2026-11-13T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-13T09:18:07.272Z",
    "items": [
      {
        "medicineId": 4,
        "medicineNameOnRx": "Nexium Mups 40mg",
        "dosageOnRx": "40mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Trước ăn 30 phút) — Dùng trong 6 ngày"
      }
    ]
  },
  {
    "id": 19,
    "prescriptionDate": "2026-11-13T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-13T09:39:47.646Z",
    "items": [
      {
        "medicineId": 4,
        "medicineNameOnRx": "Nexium Mups 40mg",
        "dosageOnRx": "40mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 7,
        "instruction": "Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Trước ăn 30 phút) — Dùng trong 7 ngày"
      }
    ]
  },
  {
    "id": 20,
    "prescriptionDate": "2026-11-14T00:00:00.000Z",
    "prescriberName": "DS. Lê Thị Mai",
    "patientName": "Khách mua tại quầy",
    "buyerName": "Khách mua tại quầy",
    "imageUrl": null,
    "reviewedByStaffId": 2,
    "reviewedAt": "2026-11-14T01:35:48.937Z",
    "items": [
      {
        "medicineId": 6,
        "medicineNameOnRx": "Oresol 245 DHG (Cam)",
        "dosageOnRx": "4.1g",
        "unitOnRx": "Gói",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 gói (2 gói/ngày • Sau ăn) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 12,
        "medicineNameOnRx": "Omeprazol 20mg DHG",
        "dosageOnRx": "20mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày"
      },
      {
        "medicineId": 14,
        "medicineNameOnRx": "Efferalgan 500mg UPSA",
        "dosageOnRx": "500mg",
        "unitOnRx": "Viên",
        "prescribedQuantity": 6,
        "instruction": "Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày"
      }
    ]
  }
];

export const SEED_GOODS_RECEIPTS = [
  {
    "id": 1,
    "supplierId": 1,
    "staffId": 1,
    "createdAt": "2026-11-05T04:46:12.144Z",
    "completedAt": "2026-11-05T04:46:13.981Z",
    "totalAmount": 1400000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "expectedBatchNumber": "LO-281231-1",
        "expectedExpiryDate": "2028-12-31T00:00:00.000Z",
        "batchId": 8,
        "quantity": 1000,
        "unitPrice": 1400
      }
    ]
  },
  {
    "id": 2,
    "supplierId": 1,
    "staffId": 1,
    "createdAt": "2026-11-06T02:42:12.846Z",
    "completedAt": "2026-11-06T02:42:14.083Z",
    "totalAmount": 620000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 7,
        "expectedBatchNumber": "LO-281231-7",
        "expectedExpiryDate": "2028-12-31T00:00:00.000Z",
        "batchId": 9,
        "quantity": 200,
        "unitPrice": 3100
      }
    ]
  },
  {
    "id": 3,
    "supplierId": 2,
    "staffId": 3,
    "createdAt": "2026-11-06T04:28:32.760Z",
    "completedAt": "2026-11-06T04:28:34.141Z",
    "totalAmount": 1550000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 7,
        "expectedBatchNumber": "LO-290630-7",
        "expectedExpiryDate": "2029-06-30T00:00:00.000Z",
        "batchId": 10,
        "quantity": 500,
        "unitPrice": 3100
      }
    ]
  }
];

export const SEED_STOCKTAKES = [
  {
    "id": 1,
    "createdById": 3,
    "approvedById": 1,
    "createdAt": "2026-11-05T05:09:37.439Z",
    "completedAt": "2026-11-12T14:51:05.181Z",
    "status": "DA_DUYET",
    "items": [
      {
        "batchId": 6,
        "systemQuantity": 12,
        "recordedVersion": 2,
        "recordedAt": "2026-11-12T14:51:04.038Z",
        "actualQuantity": 12,
        "reason": null
      },
      {
        "batchId": 2,
        "systemQuantity": 0,
        "recordedVersion": 5,
        "recordedAt": "2026-11-12T14:51:04.086Z",
        "actualQuantity": 0,
        "reason": null
      },
      {
        "batchId": 5,
        "systemQuantity": 17,
        "recordedVersion": 3,
        "recordedAt": "2026-11-12T14:51:04.133Z",
        "actualQuantity": 17,
        "reason": null
      },
      {
        "batchId": 1,
        "systemQuantity": 174,
        "recordedVersion": 5,
        "recordedAt": "2026-11-12T14:51:04.183Z",
        "actualQuantity": 174,
        "reason": null
      },
      {
        "batchId": 3,
        "systemQuantity": 71,
        "recordedVersion": 4,
        "recordedAt": "2026-11-12T14:51:04.232Z",
        "actualQuantity": 75,
        "reason": "Hư hỏng / Rách vỉ"
      },
      {
        "batchId": 4,
        "systemQuantity": 220,
        "recordedVersion": 4,
        "recordedAt": "2026-11-12T14:51:04.280Z",
        "actualQuantity": 220,
        "reason": null
      },
      {
        "batchId": 7,
        "systemQuantity": 144,
        "recordedVersion": 3,
        "recordedAt": "2026-11-12T14:51:04.328Z",
        "actualQuantity": 144,
        "reason": null
      },
      {
        "batchId": 8,
        "systemQuantity": 1000,
        "recordedVersion": 2,
        "recordedAt": "2026-11-12T14:51:04.379Z",
        "actualQuantity": 1000,
        "reason": null
      },
      {
        "batchId": 9,
        "systemQuantity": 20,
        "recordedVersion": 2,
        "recordedAt": "2026-11-12T14:51:04.427Z",
        "actualQuantity": 20,
        "reason": null
      },
      {
        "batchId": 10,
        "systemQuantity": 50,
        "recordedVersion": 2,
        "recordedAt": "2026-11-12T14:51:04.474Z",
        "actualQuantity": 50,
        "reason": null
      }
    ]
  },
  {
    "id": 2,
    "createdById": 3,
    "approvedById": 1,
    "createdAt": "2026-11-12T14:39:00.203Z",
    "completedAt": "2026-11-12T14:39:16.480Z",
    "status": "DA_DUYET",
    "items": [
      {
        "batchId": 6,
        "systemQuantity": 12,
        "recordedVersion": 1,
        "recordedAt": "2026-11-12T14:38:59.746Z",
        "actualQuantity": 12,
        "reason": null
      },
      {
        "batchId": 2,
        "systemQuantity": 0,
        "recordedVersion": 4,
        "recordedAt": "2026-11-12T14:38:59.796Z",
        "actualQuantity": 0,
        "reason": null
      },
      {
        "batchId": 5,
        "systemQuantity": 17,
        "recordedVersion": 2,
        "recordedAt": "2026-11-12T14:38:59.847Z",
        "actualQuantity": 17,
        "reason": null
      },
      {
        "batchId": 1,
        "systemQuantity": 174,
        "recordedVersion": 4,
        "recordedAt": "2026-11-12T14:38:59.898Z",
        "actualQuantity": 174,
        "reason": null
      },
      {
        "batchId": 3,
        "systemQuantity": 71,
        "recordedVersion": 3,
        "recordedAt": "2026-11-12T14:38:59.948Z",
        "actualQuantity": 71,
        "reason": null
      },
      {
        "batchId": 4,
        "systemQuantity": 222,
        "recordedVersion": 3,
        "recordedAt": "2026-11-12T14:38:59.996Z",
        "actualQuantity": 220,
        "reason": "Hư hỏng / Rách vỉ"
      },
      {
        "batchId": 7,
        "systemQuantity": 144,
        "recordedVersion": 2,
        "recordedAt": "2026-11-12T14:39:00.049Z",
        "actualQuantity": 144,
        "reason": null
      },
      {
        "batchId": 8,
        "systemQuantity": 1000,
        "recordedVersion": 1,
        "recordedAt": "2026-11-12T14:39:00.097Z",
        "actualQuantity": 1000,
        "reason": null
      },
      {
        "batchId": 9,
        "systemQuantity": 20,
        "recordedVersion": 1,
        "recordedAt": "2026-11-12T14:39:00.146Z",
        "actualQuantity": 20,
        "reason": null
      },
      {
        "batchId": 10,
        "systemQuantity": 50,
        "recordedVersion": 1,
        "recordedAt": "2026-11-12T14:39:00.195Z",
        "actualQuantity": 50,
        "reason": null
      }
    ]
  }
];

export const SEED_INVOICES = [
  {
    "id": 1,
    "staffId": 2,
    "customerId": 1,
    "prescriptionId": 1,
    "createdAt": "2026-10-14T08:32:00.000Z",
    "completedAt": "2026-10-14T08:35:00.000Z",
    "consultationNote": "Uống đủ liều kháng sinh 7 ngày sau ăn, kết hợp hạ sốt khi sốt > 38.5°C.",
    "totalAmount": 328000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 2,
        "quantity": 14,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 2,
            "quantity": 14
          }
        ]
      },
      {
        "medicineId": 1,
        "quantity": 10,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 10
          }
        ]
      }
    ]
  },
  {
    "id": 2,
    "staffId": 2,
    "customerId": 2,
    "prescriptionId": 2,
    "createdAt": "2026-10-15T07:48:00.000Z",
    "completedAt": "2026-10-15T07:50:00.000Z",
    "consultationNote": "Uống trước bữa ăn sáng 30 phút, kiêng đồ chua cay.",
    "totalAmount": 392000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 4,
        "quantity": 14,
        "unitPrice": 28000,
        "allocations": [
          {
            "batchId": 5,
            "quantity": 14
          }
        ]
      }
    ]
  },
  {
    "id": 3,
    "staffId": 2,
    "customerId": 3,
    "prescriptionId": null,
    "createdAt": "2026-10-16T09:16:00.000Z",
    "completedAt": "2026-10-16T09:18:00.000Z",
    "consultationNote": "Bù nước Oresol từng ngụm nhỏ, uống Berberin sáng chiều.",
    "totalAmount": 47000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 5,
        "quantity": 1,
        "unitPrice": 32000,
        "allocations": [
          {
            "batchId": 6,
            "quantity": 1
          }
        ]
      },
      {
        "medicineId": 6,
        "quantity": 5,
        "unitPrice": 3000,
        "allocations": [
          {
            "batchId": 7,
            "quantity": 5
          }
        ]
      }
    ]
  },
  {
    "id": 4,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 4,
    "createdAt": "2026-10-27T00:59:51.859Z",
    "completedAt": "2026-10-27T00:59:54.582Z",
    "consultationNote": "Hapacol 650 DHG: Mua lẻ: 1 Vỉ (Quy đổi 10 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 20000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 10,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 10
          }
        ]
      }
    ]
  },
  {
    "id": 5,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 5,
    "createdAt": "2026-10-27T07:53:08.389Z",
    "completedAt": "2026-10-27T07:53:10.681Z",
    "consultationNote": "Hapacol 650 DHG: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày | Augmentin 1g GSK: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày | Panadol Extra Đỏ: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày",
    "totalAmount": 159000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 6,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 2,
        "quantity": 6,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 2,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 3,
        "quantity": 6,
        "unitPrice": 2500,
        "allocations": [
          {
            "batchId": 4,
            "quantity": 6
          }
        ]
      }
    ]
  },
  {
    "id": 6,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 6,
    "createdAt": "2026-11-05T03:20:46.467Z",
    "completedAt": "2026-11-05T03:20:49.055Z",
    "consultationNote": "Nexium Mups 40mg: Mua lẻ: 1 Viên — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 28000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 4,
        "quantity": 1,
        "unitPrice": 28000,
        "allocations": [
          {
            "batchId": 5,
            "quantity": 1
          }
        ]
      }
    ]
  },
  {
    "id": 7,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 7,
    "createdAt": "2026-11-11T15:24:45.028Z",
    "completedAt": "2026-11-11T15:24:47.593Z",
    "consultationNote": "Hapacol 650 DHG: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày | Augmentin 1g GSK: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 7 ngày",
    "totalAmount": 320000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 6,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 2,
        "quantity": 14,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 2,
            "quantity": 8
          },
          {
            "batchId": 3,
            "quantity": 6
          }
        ]
      }
    ]
  },
  {
    "id": 8,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": null,
    "createdAt": "2026-11-12T02:23:34.971Z",
    "completedAt": "2026-11-12T02:25:28.451Z",
    "consultationNote": "Panadol Extra Đỏ: Mua lẻ: 6 Viên — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 15000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 3,
        "quantity": 6,
        "unitPrice": 2500,
        "allocations": [
          {
            "batchId": 4,
            "quantity": 6
          }
        ]
      }
    ]
  },
  {
    "id": 9,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 8,
    "createdAt": "2026-11-12T02:29:27.519Z",
    "completedAt": "2026-11-12T02:29:29.559Z",
    "consultationNote": "Augmentin 1g GSK: Mua lẻ: 2 Viên — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 44000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 2,
        "quantity": 2,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 2,
            "quantity": 2
          }
        ]
      }
    ]
  },
  {
    "id": 10,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 9,
    "createdAt": "2026-11-12T13:12:33.066Z",
    "completedAt": "2026-11-12T13:12:35.750Z",
    "consultationNote": "Augmentin 1g GSK: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 7 ngày",
    "totalAmount": 308000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 2,
        "quantity": 14,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 2,
            "quantity": 12
          },
          {
            "batchId": 3,
            "quantity": 2
          }
        ]
      }
    ]
  },
  {
    "id": 12,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": null,
    "createdAt": "2026-11-12T13:48:43.753Z",
    "completedAt": "2026-11-12T13:50:58.525Z",
    "consultationNote": "Hapacol 650 DHG: Mua lẻ: 1 Vỉ (Quy đổi 10 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 20000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 10,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 10
          }
        ]
      }
    ]
  },
  {
    "id": 13,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": null,
    "createdAt": "2026-11-12T13:49:40.567Z",
    "completedAt": "2026-11-12T13:49:42.309Z",
    "consultationNote": "Panadol Extra Đỏ: Mua lẻ: 1 Vỉ (Quy đổi 12 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 30000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 3,
        "quantity": 12,
        "unitPrice": 2500,
        "allocations": [
          {
            "batchId": 4,
            "quantity": 12
          }
        ]
      }
    ]
  },
  {
    "id": 15,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 12,
    "createdAt": "2026-11-12T13:59:50.549Z",
    "completedAt": "2026-11-12T13:59:53.748Z",
    "consultationNote": "Augmentin 1g GSK: Mua lẻ: 1 Vỉ (Quy đổi 7 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần | Hapacol 650 DHG: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày | Nexium Mups 40mg: Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Trước ăn 30 phút) — Dùng trong 3 ngày | Oresol 245 DHG (Cam): Ngày uống 2 lần, mỗi lần 1 gói (2 gói/ngày • Sau ăn) — Dùng trong 3 ngày",
    "totalAmount": 268000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 2,
        "quantity": 7,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 3,
            "quantity": 7
          }
        ]
      },
      {
        "medicineId": 1,
        "quantity": 6,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 4,
        "quantity": 3,
        "unitPrice": 28000,
        "allocations": [
          {
            "batchId": 5,
            "quantity": 3
          }
        ]
      },
      {
        "medicineId": 6,
        "quantity": 6,
        "unitPrice": 3000,
        "allocations": [
          {
            "batchId": 7,
            "quantity": 6
          }
        ]
      }
    ]
  },
  {
    "id": 16,
    "staffId": 2,
    "customerId": 4,
    "prescriptionId": 13,
    "createdAt": "2026-11-13T03:32:11.745Z",
    "completedAt": "2026-11-13T03:32:15.308Z",
    "consultationNote": "Augmentin 1g GSK: Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Sau ăn) — Dùng trong 3 ngày | Nexium Mups 40mg: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Trước ăn 30 phút) — Dùng trong 3 ngày | Hoạt huyết nhất nhất: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày",
    "totalAmount": 283990,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 2,
        "quantity": 3,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 3,
            "quantity": 3
          }
        ]
      },
      {
        "medicineId": 4,
        "quantity": 6,
        "unitPrice": 28000,
        "allocations": [
          {
            "batchId": 5,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 7,
        "quantity": 1,
        "unitPrice": 49990,
        "allocations": [
          {
            "batchId": 9,
            "quantity": 1
          }
        ]
      }
    ]
  },
  {
    "id": 17,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 14,
    "createdAt": "2026-11-13T04:06:47.895Z",
    "completedAt": "2026-11-13T04:06:53.502Z",
    "consultationNote": "Hapacol 650 DHG: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày | Augmentin 1g GSK: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày | Panadol Extra Đỏ: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày",
    "totalAmount": 159000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 6,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 2,
        "quantity": 6,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 3,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 3,
        "quantity": 6,
        "unitPrice": 2500,
        "allocations": [
          {
            "batchId": 4,
            "quantity": 6
          }
        ]
      }
    ]
  },
  {
    "id": 18,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 15,
    "createdAt": "2026-11-13T08:47:28.301Z",
    "completedAt": "2026-11-13T08:47:31.533Z",
    "consultationNote": "Hapacol 650 DHG: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày | Panadol Extra Đỏ: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày",
    "totalAmount": 27000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 6,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 3,
        "quantity": 6,
        "unitPrice": 2500,
        "allocations": [
          {
            "batchId": 4,
            "quantity": 6
          }
        ]
      }
    ]
  },
  {
    "id": 19,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": null,
    "createdAt": "2026-11-13T08:58:09.116Z",
    "completedAt": "2026-11-13T08:58:10.582Z",
    "consultationNote": "Hapacol 650 DHG: Mua lẻ: 1 Vỉ (Quy đổi 10 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 20000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 10,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 10
          }
        ]
      }
    ]
  },
  {
    "id": 21,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 17,
    "createdAt": "2026-11-13T09:17:05.657Z",
    "completedAt": "2026-11-13T09:17:05.655Z",
    "consultationNote": "Panadol Extra Đỏ: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn / Khi sốt) — Dùng trong 3 ngày | Nexium Mups 40mg: Ngày uống 1 lần, mỗi lần 1 viên (1 viên/ngày • Trước ăn 30 phút) — Dùng trong 3 ngày | Augmentin 1g GSK: Mua lẻ: 1 Vỉ (Quy đổi 7 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần | Hapacol 650 DHG: Mua lẻ: 1 Vỉ (Quy đổi 10 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 273000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 3,
        "quantity": 6,
        "unitPrice": 2500,
        "allocations": [
          {
            "batchId": 4,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 4,
        "quantity": 3,
        "unitPrice": 28000,
        "allocations": [
          {
            "batchId": 5,
            "quantity": 3
          }
        ]
      },
      {
        "medicineId": 2,
        "quantity": 7,
        "unitPrice": 22000,
        "allocations": [
          {
            "batchId": 3,
            "quantity": 7
          }
        ]
      },
      {
        "medicineId": 1,
        "quantity": 10,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 10
          }
        ]
      }
    ]
  },
  {
    "id": 24,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": 20,
    "createdAt": "2026-11-14T01:35:49.283Z",
    "completedAt": "2026-11-14T01:35:49.279Z",
    "consultationNote": "Oresol 245 DHG (Cam): Ngày uống 2 lần, mỗi lần 1 gói (2 gói/ngày • Sau ăn) — Dùng trong 3 ngày | Hoạt huyết Nhất Nhất: Mua lẻ: 1 Hộp (Quy đổi 30 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần | Omeprazol 20mg DHG: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày | Efferalgan 500mg UPSA: Ngày uống 2 lần, mỗi lần 1 viên (2 viên/ngày • Sau ăn) — Dùng trong 3 ngày",
    "totalAmount": 171600,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 6,
        "quantity": 6,
        "unitPrice": 3000,
        "allocations": [
          {
            "batchId": 7,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 7,
        "quantity": 30,
        "unitPrice": 4000,
        "allocations": [
          {
            "batchId": 9,
            "quantity": 19
          },
          {
            "batchId": 10,
            "quantity": 11
          }
        ]
      },
      {
        "medicineId": 12,
        "quantity": 6,
        "unitPrice": 1800,
        "allocations": [
          {
            "batchId": 15,
            "quantity": 6
          }
        ]
      },
      {
        "medicineId": 14,
        "quantity": 6,
        "unitPrice": 3800,
        "allocations": [
          {
            "batchId": 17,
            "quantity": 6
          }
        ]
      }
    ]
  },
  {
    "id": 25,
    "staffId": 2,
    "customerId": null,
    "prescriptionId": null,
    "createdAt": "2026-11-14T01:38:21.108Z",
    "completedAt": "2026-11-14T01:38:21.106Z",
    "consultationNote": "Hapacol 650 DHG: Mua lẻ: 1 Vỉ (Quy đổi 10 Viên) — Dùng theo hướng dẫn trên bao bì hoặc khi cần",
    "totalAmount": 20000,
    "status": "HOAN_TAT",
    "items": [
      {
        "medicineId": 1,
        "quantity": 10,
        "unitPrice": 2000,
        "allocations": [
          {
            "batchId": 1,
            "quantity": 10
          }
        ]
      }
    ]
  }
];

export async function seedDatabaseSnapshot(prisma: PrismaClient) {
  // 1. Khởi tạo 3 vai trò chuẩn (VAI_TRO)
  const roleNames = ['QUAN_LY', 'QUAN_LY_KHO', 'BAN_THUOC'];
  const roles: Record<string, { id: number; name: string }> = {};

  for (const name of roleNames) {
    const role = await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    roles[name] = role;
  }

  const defaultPasswordHash = bcrypt.hashSync('Password@123', 10);

  // 2. Nhân viên & Tài khoản (NHAN_VIEN, TAI_KHOAN, TAI_KHOAN_VAI_TRO)
  const staffSeeds = [
    {
      id: 1,
      fullName: 'DS. Nguyễn Văn A',
      phone: '0988888888',
      username: 'quanly',
      assignedRoles: ['QUAN_LY'],
    },
    {
      id: 2,
      fullName: 'DS. Lê Thị Mai',
      phone: '0912345678',
      username: 'banthuoc',
      assignedRoles: ['BAN_THUOC'],
    },
    {
      id: 3,
      fullName: 'Trần Minh Quân',
      phone: '0923456789',
      username: 'thukho',
      assignedRoles: ['QUAN_LY_KHO'],
    },
  ];

  for (const s of staffSeeds) {
    const staff = await prisma.staff.upsert({
      where: { id: s.id },
      update: { fullName: s.fullName, phone: s.phone, isActive: true },
      create: {
        id: s.id,
        fullName: s.fullName,
        phone: s.phone,
        isActive: true,
      },
    });

    const acc = await prisma.account.upsert({
      where: { username: s.username },
      update: { passwordHash: defaultPasswordHash, isActive: true },
      create: {
        staffId: staff.id,
        username: s.username,
        passwordHash: defaultPasswordHash,
        isActive: true,
      },
    });

    for (const rName of s.assignedRoles) {
      await prisma.accountRole.upsert({
        where: {
          accountId_roleId: {
            accountId: acc.id,
            roleId: roles[rName].id,
          },
        },
        update: {},
        create: {
          accountId: acc.id,
          roleId: roles[rName].id,
        },
      });
    }
  }

  // 3. Nhà cung cấp (NHA_CUNG_CAP)
  for (const sup of SEED_SUPPLIERS) {
    await prisma.supplier.upsert({
      where: { id: sup.id },
      update: sup,
      create: sup,
    });
  }

  // 4. Danh mục 28 thuốc đầy đủ 15 nhóm (THUOC)
  for (const med of SEED_MEDICINES) {
    await prisma.medicine.upsert({
      where: { id: med.id },
      update: {
        name: med.name,
        activeIngredient: med.activeIngredient,
        dosage: med.dosage,
        dosageForm: med.dosageForm,
        unit: med.unit,
        price: med.price,
        costPrice: med.costPrice,
        manufacturer: med.manufacturer,
        packagingSpec: med.packagingSpec,
        defaultSupplierId: med.defaultSupplierId,
        requiresPrescription: med.requiresPrescription,
        warningThreshold: med.warningThreshold,
        isActive: med.isActive,
      },
      create: med,
    });
  }

  // 5. 35 lô thuốc (LO_THUOC)
  for (const b of SEED_BATCHES) {
    await prisma.medicineBatch.upsert({
      where: { id: b.id },
      update: {},
      create: {
        id: b.id,
        medicineId: b.medicineId,
        batchNumber: b.batchNumber,
        expiryDate: new Date(b.expiryDate),
        stockQuantity: b.stockQuantity,
        version: BigInt(b.version),
      },
    });
  }

  // 6. Khách hàng (KHACH_HANG)
  for (const c of SEED_CUSTOMERS) {
    await prisma.customer.upsert({
      where: { id: c.id },
      update: c,
      create: c,
    });
  }

  // 7. Đơn thuốc / Kê liều tại quầy (DON_THUOC & CT_DON_THUOC)
  for (const p of SEED_PRESCRIPTIONS) {
    await prisma.prescription.upsert({
      where: { id: p.id },
      update: {},
      create: {
        id: p.id,
        prescriptionDate: new Date(p.prescriptionDate),
        prescriberName: p.prescriberName,
        patientName: p.patientName,
        buyerName: p.buyerName,
        imageUrl: p.imageUrl,
        reviewedByStaffId: p.reviewedByStaffId,
        reviewedAt: p.reviewedAt ? new Date(p.reviewedAt) : null,
        items: {
          create: p.items.map((it) => ({
            medicineId: it.medicineId,
            medicineNameOnRx: it.medicineNameOnRx,
            dosageOnRx: it.dosageOnRx,
            unitOnRx: it.unitOnRx,
            prescribedQuantity: it.prescribedQuantity,
            instruction: it.instruction,
          })),
        },
      },
    });
  }

  // 8. Phiếu nhập kho (PHIEU_NHAP & CT_PHIEU_NHAP)
  for (const gr of SEED_GOODS_RECEIPTS) {
    await prisma.goodsReceipt.upsert({
      where: { id: gr.id },
      update: { totalAmount: gr.totalAmount },
      create: {
        id: gr.id,
        supplierId: gr.supplierId,
        staffId: gr.staffId,
        createdAt: new Date(gr.createdAt),
        completedAt: gr.completedAt ? new Date(gr.completedAt) : null,
        totalAmount: gr.totalAmount,
        status: gr.status,
        items: {
          create: gr.items.map((it) => ({
            medicineId: it.medicineId,
            expectedBatchNumber: it.expectedBatchNumber,
            expectedExpiryDate: new Date(it.expectedExpiryDate),
            batchId: it.batchId,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
          })),
        },
      },
    });
    for (const it of gr.items) {
      await prisma.goodsReceiptItem.updateMany({
        where: { receiptId: gr.id, medicineId: it.medicineId },
        data: { quantity: it.quantity, unitPrice: it.unitPrice },
      });
    }
  }

  // 9. Phiếu kiểm kê (PHIEU_KIEM_KE & CT_KIEM_KE)
  for (const st of SEED_STOCKTAKES) {
    await prisma.stocktake.upsert({
      where: { id: st.id },
      update: {},
      create: {
        id: st.id,
        createdById: st.createdById,
        approvedById: st.approvedById,
        createdAt: new Date(st.createdAt),
        completedAt: st.completedAt ? new Date(st.completedAt) : null,
        status: st.status,
        items: {
          create: st.items.map((it) => ({
            batchId: it.batchId,
            systemQuantity: it.systemQuantity,
            recordedVersion: BigInt(it.recordedVersion),
            recordedAt: new Date(it.recordedAt),
            actualQuantity: it.actualQuantity,
            reason: it.reason,
          })),
        },
      },
    });
  }

  // 10. Lịch sử 20 hóa đơn bán hàng hoàn tất (HOA_DON, CT_HOA_DON, CT_XUAT_LO)
  for (const inv of SEED_INVOICES) {
    await prisma.invoice.upsert({
      where: { id: inv.id },
      update: {},
      create: {
        id: inv.id,
        staffId: inv.staffId,
        customerId: inv.customerId,
        prescriptionId: inv.prescriptionId,
        createdAt: new Date(inv.createdAt),
        completedAt: inv.completedAt ? new Date(inv.completedAt) : null,
        consultationNote: inv.consultationNote,
        totalAmount: inv.totalAmount,
        status: inv.status,
        items: {
          create: inv.items.map((it) => ({
            medicineId: it.medicineId,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            allocations: {
              create: it.allocations.map((al) => ({
                batchId: al.batchId,
                quantity: al.quantity,
              })),
            },
          })),
        },
      },
    });
  }

  // 11. Đồng bộ PostgreSQL sequences cho toàn bộ 16 bảng có khóa tự tăng
  const sequenceTables = [
    ['nhan_vien', 'ma_nv'],
    ['tai_khoan', 'ma_tk'],
    ['vai_tro', 'ma_vai_tro'],
    ['thuoc', 'ma_thuoc'],
    ['lo_thuoc', 'ma_lo'],
    ['nha_cung_cap', 'ma_ncc'],
    ['phieu_nhap', 'ma_pn'],
    ['ct_phieu_nhap', 'ma_ct_nhap'],
    ['khach_hang', 'ma_kh'],
    ['don_thuoc', 'ma_don'],
    ['ct_don_thuoc', 'ma_ct_don'],
    ['hoa_don', 'ma_hd'],
    ['ct_hoa_don', 'ma_ct_ban'],
    ['ct_xuat_lo', 'ma_ct_xuat'],
    ['phieu_kiem_ke', 'ma_kk'],
    ['ct_kiem_ke', 'ma_ct_kk'],
  ];

  for (const [table, column] of sequenceTables) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${table}', '${column}'), COALESCE((SELECT MAX(${column}) FROM ${table}), 1), (SELECT COUNT(*) > 0 FROM ${table}));`,
    );
  }
}
