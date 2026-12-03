import { PrismaClient } from '@prisma/client';
import { seedDatabaseSnapshot } from '../src/prisma/seed-snapshot.js';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Bắt đầu khởi tạo dữ liệu mẫu toàn diện (28 thuốc, 35 lô, 20 hóa đơn, 17 bảng CSDL) ---');
  await seedDatabaseSnapshot(prisma);
  console.log('--- Hoàn tất Seeding thành công! ---');
}

main()
  .catch((e) => {
    console.error('Lỗi khi seed dữ liệu:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
