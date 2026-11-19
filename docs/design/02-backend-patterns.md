# Backend: mẫu thiết kế và quy ước

Mục tiêu: để agent thêm tính năng bằng cách **điền vào khuôn có sẵn**, ít chỗ để sáng tạo sai.

## 1. Cấu trúc mỗi module (hexagonal + CQRS nhẹ)

```
src/modules/<module>/
  index.ts              ← cổng công khai duy nhất (giao diện + kiểu + sự kiện)
  domain/               ← entity, value object, máy trạng thái, sự kiện miền. KHÔNG import NestJS, pg.
  application/          ← use case (command/query handler), gọi domain và các port
  ports/                ← interface: Repository, các cổng ra ngoài
  infrastructure/       ← cài đặt port: SQL repository, adapter nhà cung cấp
  http/                 ← controller + DTO (chỉ dịch HTTP ⇄ use case)
  internal/             ← mọi thứ khác; cấm import từ module khác
```

Quy tắc phụ thuộc: `http → application → domain`, `infrastructure → ports`. Domain không biết DB hay HTTP. Kiểm bằng `dependency-cruiser`/`eslint-plugin-boundaries` trong CI.

> Code hiện có đặt SQL trong service cùng controller. Đó là bản dựng thô; cần tách theo cấu trúc này khi chuyển module sang "chuẩn".

## 2. Các mẫu bắt buộc

| Mẫu | Dùng ở đâu | Vì sao |
|---|---|---|
| **Use case / Command handler** | mọi thao tác ghi: `SubmitProposal`, `FundMilestone` | một lớp, một việc; dễ test, dễ agent tìm |
| **Query handler (đọc tách ghi)** | danh sách, tìm kiếm, dashboard | đọc có thể dùng SQL tối ưu riêng, không đi qua domain |
| **Repository** | truy cập dữ liệu của aggregate | domain không phụ thuộc SQL |
| **Aggregate + invariant** | Contract/Milestone, Proposal | luật nghiệp vụ ở một chỗ, không rải trong controller |
| **State machine tường minh** | milestone, job, dispute, proposal | bảng chuyển trạng thái hợp lệ là dữ liệu, có test thuộc tính |
| **Unit of Work (giao dịch)** | mỗi use case ghi = một giao dịch | thay đổi dữ liệu + outbox cùng nguyên tử |
| **Transactional Outbox** | mọi sự kiện miền | không mất sự kiện, không phát sự kiện của giao dịch bị rollback |
| **Idempotency key** | API ghi nhạy cảm, webhook, giải ngân | thử lại an toàn |
| **Port & Adapter (Strategy)** | `PaymentProvider`, `Storage`, `Mailer`, `KycProvider` | đổi nhà cung cấp không sửa miền |
| **Policy (Specification)** | phân quyền, điều kiện nghiệp vụ | một chỗ trả lời "ai được làm gì" |
| **Anti-corruption layer** | adapter của từng cổng thanh toán | không để mô hình của nhà cung cấp rò vào miền |
| **Saga/Process manager** | quy trình nhiều bước: nạp → giữ → giải ngân; xử lý tranh chấp | bước lỗi có bù trừ rõ ràng |
| **Optimistic concurrency** | cột `version` trên aggregate | hai agent/người sửa cùng lúc không đè nhau |

Không dùng: event sourcing đầy đủ (chỉ sổ cái là dạng chỉ-thêm), microservices, ORM che SQL (dùng query builder có kiểu như Kysely, SQL tường minh, kiểu sinh từ schema).

## 3. Hợp đồng API
- REST + JSON, tài nguyên rõ ràng, phiên bản trong đường dẫn (`/v1`). OpenAPI **sinh từ code**; client TypeScript cho frontend **sinh từ OpenAPI**; CI fail nếu hai bên lệch.
- Phân trang theo con trỏ (cursor), không dùng offset cho danh sách lớn.
- Lỗi chuẩn RFC 9457 (`application/problem+json`) với mã lỗi ổn định, thông báo cho người dùng tách khỏi thông tin kỹ thuật.
- Mọi endpoint ghi nhạy cảm nhận header `Idempotency-Key`.
- Thời gian ISO 8601 UTC; tiền là `{ amount: integer, currency: "VND" }`.
- Realtime (chat, thông báo): WebSocket/SSE qua gateway mỏng, nguồn sự thật vẫn là DB.

## 4. Xử lý lỗi và tính toán
- Lỗi miền là kiểu có tên (`MilestoneNotFundable`), ánh xạ sang mã HTTP một chỗ. Không ném chuỗi.
- Không nuốt lỗi; lỗi không lường trước → 500 + `request_id`, không lộ chi tiết.
- Tiền: chỉ số nguyên; không dùng float ở bất kỳ đâu trong đường đi của tiền.
- Thời gian lấy từ `Clock` inject được, để test được.

## 5. Chiến lược kiểm thử (cổng chất lượng để agent tự merge)

| Tầng | Công cụ | Ghi chú |
|---|---|---|
| Đơn vị miền | Jest | thuần, nhanh, không DB |
| **Thuộc tính** (property-based) | fast-check | máy trạng thái, sổ cái: tổng luôn bằng 0, không số dư âm vô lý, thử lại không nhân đôi |
| Tích hợp | Postgres thật (container) | repository, migration, giao dịch, outbox |
| Hợp đồng | OpenAPI diff + Pact | phát hiện thay đổi phá vỡ |
| E2E | Playwright | các hành trình chính, chạy trên staging |
| Phân quyền | bộ test ma trận vai trò × endpoint | sinh tự động từ danh sách route |
| Bảo mật | SAST, quét phụ thuộc, quét bí mật | chặn merge |
| Đột biến | Stryker trên module `payments`, `contracts` | đo chất lượng test, không chỉ độ phủ |

Ngưỡng tối thiểu để một PR đủ điều kiện tự merge: tất cả tầng trên xanh, độ phủ không giảm, đột biến module tiền ≥ ngưỡng đặt trước.

## 6. Quy ước để agent làm việc ổn định
- Mỗi module có `README.md` ngắn: mục đích, cổng công khai, sự kiện phát/nghe, bất biến. Agent đọc file này trước khi sửa.
- Mỗi quyết định kiến trúc mới thêm một ADR (ngắn) trong `docs/design/adr/`.
- Đặt tên theo nghiệp vụ tiếng Anh nhất quán (`Milestone`, `Proposal`), chuỗi hiển thị cho người dùng nằm ở i18n, không hard-code.
- Một PR = một thay đổi có thể hoàn tác độc lập, mục tiêu dưới ~300 dòng thay đổi.
