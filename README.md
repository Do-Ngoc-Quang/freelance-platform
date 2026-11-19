# Freelance Platform (Việt Nam)

Nền tảng freelance marketplace kiểu Upwork cho thị trường Việt Nam. Dự án đang ở giai đoạn khảo sát và thiết kế, **chưa có code ứng dụng**.

## Trạng thái

- Ngách mục tiêu: **chưa chốt** (ứng viên: IT, thiết kế, dịch thuật, hoặc freelancer Việt làm cho client nước ngoài).
- Stack backend: **chưa chốt** (NestJS hoặc Django).
- Nơi chạy PostgreSQL: **chưa chốt**.
- Cổng thanh toán: **chưa chốt**. Không tự giữ tiền; phần thanh toán sẽ nằm sau interface `PaymentProvider` để đổi nhà cung cấp.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `docs/report.html` | Báo cáo khảo sát đầy đủ (thị trường, phí, kiến trúc, thanh toán, pháp lý, lộ trình) |
| `docs/KHAO-SAT.md` | Bản tóm tắt khảo sát dạng văn bản |
| `db/schema.sql` | Schema PostgreSQL 15+ cho MVP (15 bảng), đã chạy thử trên PostgreSQL 16 |

## Lưu ý

Số liệu trong khảo sát lấy từ nguồn bên thứ ba và chưa kiểm chứng độc lập. Phần pháp lý chỉ là danh sách điểm cần kiểm tra, cần luật sư đối chiếu trước khi nhận tiền thật. Các mục ghi "chưa xác nhận" được giữ nguyên.

## Chạy thử schema

```bash
createdb freelance
psql -v ON_ERROR_STOP=1 -d freelance -f db/schema.sql
```
