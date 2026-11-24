# Freelance Platform (Việt Nam)

Nền tảng freelance marketplace kiểu Upwork cho thị trường Việt Nam. Backend và web đã chạy được toàn luồng với thanh toán và email giả lập; xem `docs/NGHIEM-THU.md` để nghiệm thu bản thử nghiệm.

## Trạng thái

- Ngách mục tiêu: **IT / phần mềm**.
- Backend: **NestJS 11** (TypeScript, SQL thuần qua `pg`).
- PostgreSQL: **Supabase** (schema chưa áp dụng lên dự án Supabase nào; chạy cục bộ để phát triển).
- Cổng thanh toán: **chưa chốt**. Không tự giữ tiền; phần thanh toán sẽ nằm sau interface `PaymentProvider` để đổi nhà cung cấp.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `docs/report.html` | Báo cáo khảo sát đầy đủ (thị trường, phí, kiến trúc, thanh toán, pháp lý, lộ trình) |
| `docs/KHAO-SAT.md` | Bản tóm tắt khảo sát dạng văn bản |
| `backend/` | NestJS: auth JWT, hồ sơ freelancer, job (tìm kiếm full-text), báo giá, chat theo job, sổ cái + interface `PaymentProvider` |
| `docs/NGHIEM-THU.md` | Hướng dẫn chạy, 20 kịch bản nghiệm thu, tiêu chí đạt/không đạt, giới hạn đã biết |
| `docs/backlog-giai-doan-cuoi.md` | Việc để giai đoạn cuối (thanh toán/email thật, Supabase, luật sư, deploy) |
| `docs/design/` | Thiết kế nền móng: ADR (`00`), system design (`01`), mẫu backend (`02`), UI/UX (`03`), mô hình đội agent tự hành (`04`), đặc tả giao diện web nền sáng (`05`) |
| `web/` | Next.js 16 + Tailwind 4: đăng ký/đăng nhập, việc làm, báo giá, chat, hợp đồng/milestone, tranh chấp, đánh giá, hồ sơ freelancer, thông báo |
| `ops/`, `scripts/policy/` | Bậc rủi ro theo đường dẫn, kill switch, script phân loại PR (có test) |
| `db/schema.sql` | Schema PostgreSQL 15+ cho MVP (15 bảng), đã chạy thử trên PostgreSQL 16 |

## Lưu ý

Số liệu trong khảo sát lấy từ nguồn bên thứ ba và chưa kiểm chứng độc lập. Phần pháp lý chỉ là danh sách điểm cần kiểm tra, cần luật sư đối chiếu trước khi nhận tiền thật. Các mục ghi "chưa xác nhận" được giữ nguyên.

## Chạy thử schema

```bash
createdb freelance
psql -v ON_ERROR_STOP=1 -d freelance -f db/schema.sql
```

## Chạy backend

```bash
cd backend && cp .env.example .env   # sửa DATABASE_URL, JWT_SECRET
npm install && npm run build && npm start
# test (cần Postgres đã nạp db/schema.sql; test sẽ TRUNCATE dữ liệu, chỉ dùng DB thử)
DATABASE_URL=... JWT_SECRET=x npm test
```

Hợp đồng và milestone chạy với nhà cung cấp thanh toán GIẢ LẬP (không chuyển tiền thật). Cờ `PAYMENTS_LIVE` mặc định tắt; bật khi chưa có nhà cung cấp thật thì ứng dụng không khởi động.

## Chạy cục bộ (Docker, tương thích Supabase)
```
docker compose up -d                      # Postgres (ảnh supabase/postgres), tự áp db/schema.sql lần đầu
cp .env.example backend/.env              # DATABASE_URL trỏ cổng 54322
cd backend && npm ci && npm run start:dev
```
Chuyển lên Supabase thật: áp `db/schema.sql` và đổi `DATABASE_URL`. Pháp lý: xem `docs/legal/PHAP-LY.md`.

## Dữ liệu mẫu và kiểm thử toàn luồng

```bash
cd backend && npm run build && npm start       # một terminal
cd backend && npm run seed                      # terminal khác: tạo tài khoản và dữ liệu mẫu (xem docs/NGHIEM-THU.md)
cd web && npm run e2e:full                      # Playwright toàn luồng với backend thật
```

## Biến môi trường vận hành

Xem `.env.example`: worker outbox (`OUTBOX_WORKER_INTERVAL_MS`), job dọn dữ liệu (`CLEANUP_INTERVAL_MINUTES`, `RETENTION_*_DAYS`). `docs/openapi.json` sinh từ code (`UPDATE_OPENAPI=1 npx jest test/openapi` trong `backend/` để cập nhật); web sinh danh sách endpoint từ tệp này.

## Chạy CI ở local (không tốn phút GitHub Actions)

```bash
scripts/ci-local.sh                      # policy + backend + web (mặc định)
scripts/ci-local.sh e2e e2e-full         # thêm Playwright (cần Chromium)
DATABASE_URL=postgres://... scripts/ci-local.sh backend   # dùng CSDL THỬ có sẵn (bị xoá sạch rồi nạp lại schema)
SKIP_PW_INSTALL=1 CHROMIUM_PATH=/đường/dẫn/chromium scripts/ci-local.sh e2e   # dùng Chromium đã cài
```

Không đặt `DATABASE_URL` thì script dựng Postgres bằng `docker compose up -d` (cổng 54322). Repo hiện không còn CI trên GitHub; script này là cách duy nhất để kiểm tra cục bộ trước khi merge.
