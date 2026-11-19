# Sổ quyết định kiến trúc (ADR)

Trạng thái: **đề xuất, chờ chủ dự án xem**. Người theo dõi chỉ cần đọc file này; các file còn lại là chi tiết.

| # | Quyết định | Lý do ngắn | Đổi khi nào |
|---|---|---|---|
| 1 | Monolith module hóa (modular monolith), một deploy, một DB | Đội là AI agent: một codebase, một bộ test, ít bề mặt lỗi | Một module cần scale riêng và có số liệu chứng minh |
| 2 | NestJS + TypeScript toàn bộ (backend, frontend, hợp đồng API) | Một ngôn ngữ, kiểu dữ liệu dùng chung, agent ít sai | Không dự kiến |
| 3 | Kiến trúc lục giác trong từng module, ranh giới module do công cụ kiểm tra | Agent không được "đi tắt" qua module khác | Không |
| 4 | PostgreSQL là nguồn sự thật duy nhất; hàng đợi và outbox cũng nằm trong Postgres ở giai đoạn đầu | Bớt một hệ thống phải vận hành; giao dịch nguyên tử với dữ liệu | Khi hàng đợi > vài trăm sự kiện/giây thì thêm Redis |
| 5 | Tiền: sổ cái kép chỉ thêm, máy trạng thái milestone, provider sau cổng `PaymentProvider` | Chưa chốt cổng thanh toán; sai tiền là rủi ro lớn nhất | Khi chốt đối tác thanh toán |
| 6 | Hợp đồng API đi trước (OpenAPI sinh từ code, client sinh từ OpenAPI) | Frontend và backend không lệch nhau | Không |
| 7 | Frontend Next.js (App Router) + Tailwind + bộ component riêng + token thiết kế | SEO cho job/hồ sơ, agent dựng UI từ token ổn định hơn | Không |
| 8 | Vận hành bằng đội agent có phân vai, PR nhỏ, tự merge theo **bậc rủi ro** | Tự hành nhưng không đặt tiền và dữ liệu cá nhân vào tay một agent đơn lẻ | Nới bậc khi có đủ số liệu tin cậy |
| 9 | Vùng **đỏ** (tiền, xác thực, schema, pháp lý, bí mật) cần người duyệt | Duy nhất chỗ con người can thiệp; còn lại tự hành | Chủ dự án quyết |
| 10 | Triển khai: container, Supabase Postgres, môi trường staging tự động, canary + tự rollback | Merge tự động chỉ an toàn khi rollback tự động | Khi chọn hạ tầng cụ thể |

## Điều chưa biết, không được bịa
- Cổng thanh toán và khả năng giữ tiền hộ/chia tiền/chi hộ. Thiết kế chỉ giả định có interface, không giả định tính năng.
- Nghĩa vụ pháp lý cụ thể (đăng ký sàn, khấu trừ thuế, lưu CCCD). Chạy "đóng" (chưa nhận tiền thật) cho đến khi luật sư xác nhận.
- Quy mô tải. Mục tiêu thiết kế ban đầu là dưới 100.000 người dùng; con số này là giả định, không phải dữ liệu.
