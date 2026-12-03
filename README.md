# Pharmacy System – Hệ thống quản lý nhà thuốc

Ứng dụng web hỗ trợ vận hành một nhà thuốc bán lẻ, với giao diện tiếng Việt dành cho Quản lý, Thủ kho và Nhân viên bán thuốc. Hệ thống sử dụng Next.js cho giao diện, NestJS cho API và PostgreSQL để lưu trữ dữ liệu.

Dự án bao gồm quản lý thuốc, nhà cung cấp, phiếu nhập, tồn kho theo lô, bán hàng tại quầy, kiểm kê, thông báo và báo cáo. Các nghiệp vụ có kiểm tra hạn dùng và xuất kho theo nguyên tắc FEFO (ưu tiên lô hết hạn trước). Việc có các chức năng này không đồng nghĩa hệ thống đã được chứng nhận tuân thủ quy định hoặc sẵn sàng triển khai thực tế.

## Mục lục

- [Chức năng và phạm vi](#chức-năng-và-phạm-vi)
- [Công nghệ và kiến trúc](#công-nghệ-và-kiến-trúc)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Yêu cầu môi trường](#yêu-cầu-môi-trường)
- [Cài đặt](#cài-đặt)
- [Cấu hình môi trường](#cấu-hình-môi-trường)
- [Thiết lập cơ sở dữ liệu](#thiết-lập-cơ-sở-dữ-liệu)
- [Chạy trên máy phát triển](#chạy-trên-máy-phát-triển)
- [Vai trò và luồng nghiệp vụ](#vai-trò-và-luồng-nghiệp-vụ)
- [Các lệnh có sẵn](#các-lệnh-có-sẵn)
- [Kiểm thử và kiểm tra chất lượng](#kiểm-thử-và-kiểm-tra-chất-lượng)
- [Build và triển khai](#build-và-triển-khai)
- [Xử lý sự cố](#xử-lý-sự-cố)
- [Giới hạn hiện tại](#giới-hạn-hiện-tại)
- [Đóng góp](#đóng-góp)
- [Giấy phép](#giấy-phép)

## Chức năng và phạm vi

- **Xác thực và phân quyền:** xác thực JWT, cookie HTTP-only và bearer token; hỗ trợ nhiều vai trò trên một tài khoản; kiểm tra trạng thái hoạt động của tài khoản và nhân viên ở server.
- **Danh mục:** quản lý thuốc, nhà cung cấp, khách hàng, nhân viên, quy cách đóng gói, đơn vị cơ sở và quy đổi đơn vị nhập/bán.
- **Nhập kho:** lập phiếu nháp, giới hạn chỉnh sửa cho người lập, Quản lý xác nhận, hủy phiếu và kiểm tra lô/hạn dùng trước khi cộng tồn.
- **Tồn kho:** theo dõi số lượng theo lô, cảnh báo hết hạn/cận hạn/tồn thấp và phân bổ lô xuất theo FEFO.
- **Bán hàng tại quầy:** lập và tạm giữ đơn, xác nhận thanh toán, hóa đơn, ghi nhận nhân viên bán và người phụ trách hướng dẫn sử dụng thuốc.
- **Kiểm kê:** ghi số lượng thực tế, gửi duyệt, phê duyệt hoặc yêu cầu kiểm tra lại; đối chiếu phiên bản lô khi tồn kho thay đổi trong thời gian chờ duyệt.
- **Thông báo:** lọc công việc và kết quả theo người nhận, cập nhật qua Server-Sent Events (SSE), lưu trạng thái đã đọc riêng theo tài khoản.
- **Báo cáo:** doanh thu, giá vốn hàng bán, lợi nhuận gộp và biến động xuất nhập tồn.

Phạm vi hiện tại là **một nhà thuốc**. Dự án không bao gồm nhiều chi nhánh, công nợ phải thu/phải trả hoặc hoàn trả giao dịch đã hoàn tất. Ứng dụng không phải hệ thống tự động kê đơn hay đưa ra quyết định lâm sàng.

## Công nghệ và kiến trúc

| Thành phần | Công nghệ chính |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 3 |
| Backend | NestJS 12, TypeScript, Passport JWT |
| Lưu trữ | PostgreSQL, Prisma ORM 6, migrations SQL được quản lý phiên bản |
| Kiểm tra chất lượng | Vitest, Supertest, TypeScript, ESLint, Oxlint, GitHub Actions |

```text
Trình duyệt / Frontend Next.js
        | Yêu cầu REST và kết nối SSE có xác thực
        v
API NestJS (/api/v1)
        | Truy vấn và giao dịch qua Prisma
        v
PostgreSQL
```

Backend chịu trách nhiệm kiểm tra quyền và quy tắc nghiệp vụ; việc ẩn/hiện nút trên frontend không thay thế kiểm soát quyền ở server. Xác nhận nhập kho, xác nhận bán hàng và duyệt kiểm kê sử dụng transaction `Serializable`, có giới hạn số lần thử lại khi xung đột. Một phần trạng thái phê duyệt và thông báo còn được lưu bằng file cục bộ; xem [Giới hạn hiện tại](#giới-hạn-hiện-tại).

## Cấu trúc thư mục

```text
.
├── .github/
│   ├── pull_request_template.md
│   └── workflows/ci.yml
├── .nvmrc
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src/
│   │   ├── common/
│   │   ├── config/
│   │   ├── modules/
│   │   └── prisma/
│   ├── test/
│   └── package.json
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   └── lib/
│   └── package.json
└── README.md
```

Backend và frontend có `package.json` cùng lockfile riêng. Chạy lệnh npm trong đúng thư mục ứng dụng. Các endpoint và guard phân quyền nằm trong [backend/src/modules](backend/src/modules); mô hình dữ liệu được định nghĩa tại [schema.prisma](backend/prisma/schema.prisma).

## Yêu cầu môi trường

- **Node.js 22.22.3**, theo [.nvmrc](.nvmrc), là phiên bản chuẩn của môi trường phát triển và CI. Hai ứng dụng khai báo dải phiên bản hỗ trợ là `^22.22.3 || >=24.15.0`.
- **npm từ 11.9.0 trở lên.** Kiểm tra phiên bản npm riêng với Node.js.
- **PostgreSQL** và một database dành riêng cho phát triển, với quyền áp dụng migrations trong repository. Các file Compose hiện dùng PostgreSQL 16 và 17; repository chưa xác định một phiên bản server tối thiểu đã được kiểm chứng thống nhất.
- **Git** và trình duyệt web.
- **Docker là tùy chọn** nếu đã có PostgreSQL theo cách khác. Các file Compose không hoàn toàn tương đương; cần xem phiên bản, cổng, volume và cấu hình truy cập trước khi chọn sử dụng.

Kiểm tra công cụ:

```sh
node --version
npm --version
git --version
```

## Cài đặt

Tải mã nguồn:

```sh
git clone https://github.com/Lht09112005/pharmacy-system.git
cd pharmacy-system
```

Cài thư viện theo lockfile của từng ứng dụng:

```sh
cd backend
npm ci
cd ../frontend
npm ci
cd ..
```

Giữ nguyên lockfile đã được đưa vào Git. Không xóa lockfile hoặc dùng cờ ép buộc để bỏ qua lỗi phiên bản/thư viện. Quá trình cài đặt và tải Prisma engine có thể cần kết nối mạng.

## Cấu hình môi trường

Tạo file cấu hình cục bộ từ các template được theo dõi trong Git. Chạy tại thư mục gốc, theo shell đang sử dụng.

**PowerShell:**

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
```

**Bash:**

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Chỉ sao chép khi file đích chưa tồn tại để tránh ghi đè cấu hình riêng. Đọc template và thay cấu hình truy cập trước khi dùng; không coi giá trị mẫu là cấu hình triển khai dùng chung. Mỗi ứng dụng đọc file cấu hình của mình khi được chạy từ thư mục tương ứng.

### Biến môi trường backend

| Biến | Yêu cầu và hành vi | Hướng dẫn cấu hình |
| --- | --- | --- |
| `DATABASE_URL` | Bắt buộc đối với kiểm tra môi trường và Prisma. | Thay `<DATABASE_CONNECTION_STRING>` bằng chuỗi kết nối được cung cấp riêng. |
| `FRONTEND_ORIGIN` | Bắt buộc; được thêm vào danh sách origin cho phép của CORS. | Dùng `http://localhost:3002` cho các lệnh chạy frontend bên dưới. |
| `PORT` | Tùy chọn, mặc định `3001`; phải là số cổng hợp lệ. | Nếu đổi cổng, cập nhật API URL của frontend tương ứng. |
| `APP_TIMEZONE` | Tùy chọn, mặc định `Asia/Ho_Chi_Minh`; hiện từ chối giá trị khác. | Giữ giá trị này để thống nhất ngày nghiệp vụ. |
| `JWT_SECRET` | Mã nguồn có giá trị dự phòng phục vụ phát triển. Cần đặt secret riêng cho từng môi trường. | Thay `<GENERATE_A_RANDOM_SECRET_LOCALLY>` bằng secret được tạo riêng; không dùng giá trị dự phòng ngoài môi trường phát triển cô lập. |
| `JWT_EXPIRES_IN` | Tùy chọn, mặc định `1d`. | Đặt thời hạn JWT phù hợp, ví dụ `8h`. |
| `NODE_ENV` | Chi phối hành vi runtime, bao gồm cookie bảo mật ở production và kiểm tra seed ở chế độ test. | Khi triển khai dùng `production`; giá trị này **không** tắt cơ chế tự seed. |

Các placeholder chỉ có tính minh họa và phải được thay trước khi chạy. CORS hiện cũng cho phép các origin phát triển cục bộ ở cổng 3000, 3001 và 3002; `FRONTEND_ORIGIN` bổ sung origin, không loại bỏ các mục này.

### Biến môi trường frontend

| Biến | Yêu cầu và hành vi | Giá trị dùng trên máy phát triển |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Tùy chọn; mặc định trỏ đến API backend cục bộ. Đường dẫn phải gồm `/api/v1`. | `http://localhost:3001/api/v1` |

Biến `NEXT_PUBLIC_*` được đưa vào mã chạy trên trình duyệt và có thể được nhúng khi build frontend. Không lưu secrets trong các biến này. Cần build lại khi thay API URL của bản triển khai.

Nhận quyền truy cập ứng dụng và cấu hình database qua kênh riêng từ người quản lý dự án. Không đưa thông tin đăng nhập, token, chuỗi kết nối, file môi trường hoặc dữ liệu khách hàng/người bệnh thật vào commit, issue hay pull request.

## Thiết lập cơ sở dữ liệu

### Database phát triển mới

Sử dụng database dành riêng cho dự án. Sau khi cấu hình `backend/.env`, chạy tại `backend/`:

```sh
npm run prisma:generate
npm run prisma:validate
npx prisma migrate deploy
```

Lệnh generate tạo Prisma Client trên máy; lệnh migrate áp dụng thay đổi vào database. Lệnh migration sử dụng Prisma CLI đã cài trong dự án, dù chưa có npm script riêng cho thao tác này.

### Database đã có dữ liệu

Đọc migrations mới và sao lưu dữ liệu quan trọng trước khi áp dụng. Dùng `npx prisma migrate deploy` để áp dụng migrations chưa chạy, sau đó tạo lại Prisma Client nếu schema thay đổi. Không reset database, sửa migrations đã dùng chung hoặc seed trong quy trình cập nhật thông thường.

### Tự seed và ghi dữ liệu khi khởi động

**Cần đọc phần này trước khi khởi động backend với database đã có dữ liệu.**

[Prisma service](backend/src/prisma/prisma.service.ts) hiện đồng bộ sequence của database khi khởi tạo. Ngoài chế độ test, hệ thống còn gọi seed dữ liệu mẫu nếu bất kỳ số lượng nào dưới ngưỡng sau:

- 28 thuốc;
- 35 lô thuốc;
- 20 hóa đơn hoàn tất.

Seed sử dụng upsert, bao gồm cập nhật bản ghi có mã định danh trùng. Cơ chế này không chỉ áp dụng cho database trống; nó có thể bổ sung dữ liệu mẫu hoặc ghi đè một phần thông tin danh mục/khách hàng đang có.

Lệnh `npm run prisma:seed` dùng khi chủ động nạp dữ liệu mẫu vào database phát triển/kiểm thử có thể bỏ đi. Lệnh này không nằm trong chuỗi cài đặt hoặc cập nhật thông thường ở trên. Việc cấp quyền truy cập ban đầu cần được trao đổi riêng với người quản lý dự án.

Kiểm tra tự seed được bỏ qua khi `NODE_ENV=test` hoặc có biến `VITEST`, nhưng đồng bộ sequence vẫn chạy. Hiện chưa có tùy chọn chuyên biệt để tắt seed trong production. Không dùng chế độ test như một cách khắc phục cho production; cần xử lý hành vi khởi động này trước khi sử dụng dữ liệu vận hành thật.

## Chạy trên máy phát triển

Với cơ chế tự seed hiện tại, sử dụng database phát triển có thể bỏ đi. Mở hai terminal riêng tại thư mục gốc dự án.

**Terminal 1 — backend:**

```sh
cd backend
npm run start:dev
```

**Terminal 2 — frontend:**

```sh
cd frontend
npm run dev -- --port 3002
```

| Thành phần | Địa chỉ cục bộ |
| --- | --- |
| Giao diện web | `http://localhost:3002` |
| Đường dẫn gốc REST API | `http://localhost:3001/api/v1` |
| Kiểm tra API còn hoạt động | `http://localhost:3001/api/v1/health` |
| Kiểm tra kết nối database | `http://localhost:3001/api/v1/health/ready` |

Script phát triển của frontend không cố định cổng 3002; tham số cổng ở trên giúp URL trình duyệt khớp với cấu hình môi trường. Kiểm tra terminal để biết cổng thực tế mà ứng dụng sử dụng.

Endpoint liveness (`/health`) chỉ cho biết API có thể phản hồi, không chứng minh database đã kết nối. Endpoint readiness (`/health/ready`) truy vấn PostgreSQL và trả lỗi dịch vụ không sẵn sàng khi không kết nối được. Cả hai đều không thay thế kiểm thử nghiệp vụ.

## Vai trò và luồng nghiệp vụ

Quyền được kiểm tra bằng guard của API và logic trong service. Nhân viên có thể giữ nhiều vai trò, nhưng vẫn phải tuân thủ điều kiện người lập phiếu.

| Vai trò | Tóm tắt quyền liên quan |
| --- | --- |
| `QUAN_LY` — Quản lý | Quản lý nhân viên và nhà cung cấp, duyệt nhập kho/kiểm kê, xem báo cáo quản lý. Muốn thực hiện thao tác ghi dữ liệu bán hàng cần có thêm vai trò bán thuốc. |
| `QUAN_LY_KHO` — Thủ kho | Làm việc với thuốc và tồn kho, tra cứu nhà cung cấp, lập phiếu nhập, sửa phiếu nháp của mình, lập và gửi kiểm kê. Không được tạo nhà cung cấp hoặc xác nhận nhập kho. |
| `BAN_THUOC` — Nhân viên bán thuốc | Làm việc với bán hàng, khách hàng và đơn thuốc; tra cứu thuốc và tồn khả dụng. Không được tạo nhà cung cấp hoặc duyệt nhập kho. |

Bảng trên tóm tắt các luồng chính; guard của từng endpoint trong backend xác định tập quyền đầy đủ.

### Nhà cung cấp

Chỉ Quản lý được tạo hoặc cập nhật nhà cung cấp. Thủ kho có thể chọn nhà cung cấp hiện có khi lập phiếu nhập. Thao tác tạo nhanh nhà cung cấp cũng áp dụng cùng giới hạn quyền.

### Phiếu nhập kho

1. Quản lý hoặc Thủ kho lập phiếu ở trạng thái `NHAP` (nháp). Lập nháp chưa làm tăng tồn kho.
2. Chỉ người lập được sửa nhà cung cấp, thuốc, lô, hạn dùng, số lượng và đơn giá. Backend so sánh `staffId` từ phiên xác thực với người lập phiếu; mã tài khoản và vai trò bổ sung không bỏ qua kiểm tra này.
3. Quản lý xem phiếu của nhân viên khác ở chế độ chỉ đọc, vẫn được xác nhận hoặc hủy theo quyền API hiện có. Khi xác nhận, hệ thống sử dụng nội dung đã lưu, không tự lưu thay đổi từ màn hình đó trước.
4. Quản lý được sửa phiếu nháp do chính mình lập. Xác nhận chuyển phiếu sang `HOAN_TAT` và cập nhật tồn kho qua luồng transaction hiện có.
5. Hủy phiếu nháp chuyển trạng thái sang `DA_HUY`. Endpoint hủy vẫn cho phép cả Quản lý và Thủ kho; giới hạn người lập áp dụng cho chỉnh sửa, không áp dụng cho hủy.
6. Không được chỉnh sửa phiếu hoàn tất hoặc đã hủy. Luồng xử lý tuần tự không cho hủy phiếu hoàn tất; xem giới hạn về thao tác đồng thời ở phần dưới.

### Kiểm kê và thông báo

Phiếu kiểm kê được chuyển từ ghi số đếm sang chờ Quản lý duyệt; khi phiên bản lô thay đổi, hệ thống có thể yêu cầu kiểm tra lại. Thông báo chờ xử lý được lọc theo vai trò và người nhận. Yêu cầu duyệt phiếu nhập gửi đến Quản lý phù hợp, loại trừ người lập; kết quả phiếu gửi về người lập khi nhân viên khác thực hiện thao tác.

Chuông thông báo dùng danh sách đã xác thực và cập nhật SSE. Trạng thái đã đọc được lưu riêng theo tài khoản trên trình duyệt; chưa đồng bộ trạng thái đọc giữa các thiết bị và không bảo đảm mọi thông báo được lưu/giao bền vững.

## Các lệnh có sẵn

Chạy lệnh trong đúng thư mục. Định nghĩa đầy đủ nằm tại [package.json của backend](backend/package.json) và [package.json của frontend](frontend/package.json).

### Backend (`backend/`)

| Lệnh | Mục đích |
| --- | --- |
| `npm run start` | Khởi động qua Nest CLI. |
| `npm run start:dev` | Khởi động và theo dõi thay đổi file. |
| `npm run start:debug` | Khởi động ở chế độ debug và theo dõi file. |
| `npm run build` | Biên dịch backend vào `dist/`. |
| `npm run start:prod` | Chạy backend đã biên dịch; cần build và cấu hình môi trường runtime. |
| `npm run typecheck` | Kiểm tra TypeScript, không xuất mã ứng dụng. |
| `npm run lint` | Chạy Oxlint cho mã nguồn và test. |
| `npm run format` | Định dạng lại mã nguồn/test bằng Prettier; cần kiểm tra diff sau khi chạy. |
| `npm test` | Chạy các bộ kiểm thử đơn vị và nghiệp vụ bằng Vitest. |
| `npm run test:watch` | Chạy Vitest ở chế độ tương tác. |
| `npm run test:cov` | Chạy test và thu thập độ bao phủ. |
| `npm run test:debug` | Chạy test với debugger, tắt chạy song song theo file. |
| `npm run test:e2e` | Chạy bộ kiểm thử HTTP cơ bản riêng. |
| `npm run prisma:generate` | Tạo Prisma Client từ schema. |
| `npm run prisma:validate` | Kiểm tra tính hợp lệ của Prisma schema. |
| `npm run prisma:seed` | Nạp dữ liệu mẫu; có thể thay đổi bản ghi hiện có. |
| `npm run deploy` | Gọi `nest deploy`; chưa phải quy trình triển khai đã được cấu hình và xác minh cho repository này. |

### Frontend (`frontend/`)

| Lệnh | Mục đích |
| --- | --- |
| `npm run dev -- --port 3002` | Chạy server phát triển trên cổng được sử dụng trong hướng dẫn. |
| `npm run build` | Tạo bản build production. |
| `npm run start -- --port 3002` | Chạy ứng dụng đã build. |
| `npm run typecheck` | Kiểm tra TypeScript, không xuất mã ứng dụng. |
| `npm run lint` | Chạy ESLint. |

Frontend hiện chưa có script chạy test trong `package.json`.

## Kiểm thử và kiểm tra chất lượng

Sau khi cài thư viện, tạo Prisma Client và cung cấp cấu hình môi trường backend, chạy các lệnh sau.

**Tại `backend/`:**

```sh
npm run prisma:validate
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
```

**Tại `frontend/`:**

```sh
npm run typecheck
npm run lint
npm run build
```

Bộ kiểm thử chấp nhận nghiệp vụ dùng mô phỏng Prisma trong bộ nhớ để kiểm tra transaction, tồn kho, FEFO và các quy tắc liên quan. Test phân quyền/thông báo sử dụng mock, đồng thời có kiểm tra bổ sung qua HTTP/SSE. Việc các test này đạt không chứng minh xử lý đồng thời trên PostgreSQL thực tế đã được kiểm chứng đầy đủ.

Bộ E2E riêng hiện kiểm tra liveness của API thông qua ứng dụng Nest đã khởi tạo. Cần `DATABASE_URL` và `FRONTEND_ORIGIN` để vượt qua kiểm tra cấu hình. Test không yêu cầu readiness database thành công, nhưng khởi tạo ứng dụng vẫn có thể thực hiện đồng bộ sequence; sử dụng cấu hình thử nghiệm riêng, không trỏ đến database vận hành.

Dùng PostgreSQL thử nghiệm tách biệt và các phiên trình duyệt để kiểm tra đầy đủ đăng nhập, nhập kho, bán hàng, kiểm kê và thông báo. Build thành công không thay thế các kiểm tra này.

[GitHub Actions CI](.github/workflows/ci.yml) cài thư viện theo lockfile, kiểm tra schema, typecheck, lint, test và build backend; đồng thời typecheck, lint và build frontend. CI dùng phiên bản Node trong `.nvmrc`, chưa khởi tạo PostgreSQL service để chạy bộ kiểm thử tích hợp database đầy đủ.

## Build và triển khai

Repository hỗ trợ tạo bản build production trên máy, nhưng chưa cung cấp quy trình triển khai production hoàn chỉnh đã được xác minh. Đặc biệt, cần xử lý cơ chế seed khi khởi động trước khi kết nối dữ liệu vận hành thật.

Build từng ứng dụng, bắt đầu từ thư mục gốc:

```sh
cd backend
npm run prisma:generate
npm run build
cd ../frontend
npm run build
cd ..
```

Sau khi hành vi ghi dữ liệu lúc khởi động đã được rà soát và xử lý, có thể chạy hai ứng dụng đã build trong các terminal riêng. Ví dụ với **PowerShell**, bắt đầu tại thư mục gốc:

```powershell
cd backend
$env:NODE_ENV = 'production'
npm run start:prod
```

```powershell
cd frontend
npm run start -- --port 3002
```

Các lệnh trên không phải hướng dẫn triển khai hoàn chỉnh. Cần cấu hình riêng cho môi trường, database phù hợp, sao lưu, migrations đã rà soát, HTTPS và origin frontend. Cookie xác thực ở production có thuộc tính bảo mật; kiểm tra hành vi cookie theo cách bố trí domain thực tế. Nếu có reverse proxy, cấu hình hỗ trợ kết nối SSE kéo dài.

Đặt `NEXT_PUBLIC_API_BASE_URL` trước khi build frontend. Bảo toàn trạng thái cục bộ cần thiết của backend hoặc xử lý thiết kế lưu file trước khi dùng lưu trữ tạm thời hay nhiều API instance. Không mặc định rằng các file Compose phát triển hoặc script `deploy` đã đáp ứng các yêu cầu này.

## Xử lý sự cố

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| `EBADENGINE` hoặc runtime không được hỗ trợ | Đối chiếu `node --version`, `npm --version` với `.nvmrc` và hai `package.json`. Dùng phiên bản phù hợp rồi chạy lại `npm ci`. |
| Thiếu biến môi trường bắt buộc | Kiểm tra thư mục chạy và file cấu hình cục bộ. Backend cần `DATABASE_URL` và `FRONTEND_ORIGIN`; không đưa giá trị riêng tư vào log hoặc issue. |
| Thiếu Prisma Client hoặc client chưa cập nhật | Chạy `npm run prisma:generate` tại `backend/`. Nếu lỗi tải engine, kiểm tra kết nối đến dịch vụ tải Prisma engine. |
| Endpoint readiness báo lỗi | Kiểm tra PostgreSQL, cấu hình kết nối riêng, quyền truy cập mạng và migrations. Liveness thành công chưa đủ để kết luận database hoạt động. |
| Lỗi API hoặc CORS trên trình duyệt | Đối chiếu origin trình duyệt, `FRONTEND_ORIGIN`, cổng API và `NEXT_PUBLIC_API_BASE_URL`, bao gồm `/api/v1`. Khởi động lại server phát triển sau khi đổi cấu hình; build lại khi đổi biến public của bản triển khai. |
| Cổng đã được sử dụng | Xác định tiến trình đang giữ cổng hoặc chọn cổng khác, rồi cập nhật origin/API URL tương ứng. |
| Công cụ test không tạo được tiến trình | Kiểm tra quyền của hệ điều hành, sandbox và công cụ bảo mật. Không tắt xác thực hay sửa nghiệp vụ để né giới hạn công cụ. |

Không reset database, xóa migrations hoặc xóa dữ liệu thật để xử lý nhanh lỗi môi trường.

## Giới hạn hiện tại

- **Hủy và xác nhận nhập kho đồng thời:** luồng hủy đọc trạng thái rồi cập nhật ở bước riêng. Nếu hủy và xác nhận chạy đồng thời, có nguy cơ phiếu bị chuyển thành đã hủy dù tồn kho đã được cộng.
- **Đề xuất thuốc và rollback:** xác nhận nhập kho xóa trạng thái chờ duyệt thuốc bên trong callback transaction, nhưng trạng thái đó nằm ngoài transaction database. Nếu bước sau lỗi hoặc phải thử lại, trạng thái đề xuất có thể không khớp với dữ liệu đã rollback.
- **Trạng thái lưu bằng file:** đề xuất thuốc và lịch sử thông báo phụ thuộc một phần vào file cục bộ. Transaction PostgreSQL không bảo đảm lưu bền vững hoặc phối hợp trạng thái này giữa nhiều tiến trình backend.
- **Thay đổi dữ liệu khi khởi động:** tự seed không chỉ áp dụng cho database trống và có thể chạy ở production. Đọc [Thiết lập cơ sở dữ liệu](#thiết-lập-cơ-sở-dữ-liệu) trước khi dùng database có sẵn.
- **Phạm vi kiểm chứng:** test dùng mock và kiểm tra HTTP cơ bản chưa bao phủ mọi luồng trình duyệt hoặc tình huống đồng thời trên PostgreSQL.

Hai mục đầu là rủi ro phát hiện qua rà soát mã, chưa phải kết luận đã tái hiện bằng kiểm thử đồng thời trên PostgreSQL thật. Chúng vẫn tồn tại trong service phiếu nhập hiện tại; README này không hàm ý các vấn đề đã được sửa.

## Đóng góp

Giữ thay đổi tập trung vào nhiệm vụ cụ thể. Đọc mã hiện tại, bảo toàn migrations đã dùng chung và trao đổi với nhóm khi thay đổi schema, thư viện hoặc nhiều module.

Viết commit message bằng tiếng Anh theo Conventional Commits, mô tả đúng thay đổi thực tế. Ví dụ:

```text
fix(goods-receipts): enforce creator ownership on draft updates
test(notifications): cover recipient routing
docs(readme): clarify local setup
```

Chạy kiểm tra phù hợp, nêu rõ kết quả, phần chưa chạy và giới hạn còn lại. Sử dụng [mẫu pull request](.github/pull_request_template.md) khi chuẩn bị PR. Không đưa secrets, báo cáo riêng hoặc dữ liệu khách hàng/người bệnh thật vào thay đổi.

## Giấy phép

Repository hiện không theo dõi file giấy phép ở cấp dự án. Package backend được đánh dấu `UNLICENSED`. Không mặc định rằng repository công khai đồng nghĩa có giấy phép mã nguồn mở hoặc quyền phân phối lại; cần được chủ dự án cho phép trước khi tái sử dụng hay phân phối.
