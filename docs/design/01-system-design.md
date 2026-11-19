# System design

## 1. Mục tiêu chất lượng (xếp theo ưu tiên)
1. **Đúng tiền**: không mất, không nhân đôi, luôn đối soát được.
2. **An toàn dữ liệu**: tối thiểu hóa dữ liệu cá nhân, mã hóa, có nhật ký truy cập.
3. **Dễ thay đổi bởi agent**: module nhỏ, hợp đồng rõ, test tự động đủ tin cậy để merge không cần người.
4. **Quan sát được**: mọi lỗi và mọi quyết định của agent đều truy vết được.
5. Hiệu năng: đủ dùng. Không tối ưu sớm.

## 2. Bối cảnh hệ thống

```
 Client / Freelancer / Admin (trình duyệt)
            │ HTTPS
   ┌────────▼─────────┐        ┌───────────────────────┐
   │ Next.js (web)    │──API──▶│ Backend (NestJS)      │
   │ SSR cho SEO      │        │ modular monolith      │
   └──────────────────┘        │  + worker (cùng code) │
                               └───┬──────────┬────────┘
                                   │          │
                         ┌─────────▼──┐   ┌───▼─────────────┐
                         │ PostgreSQL │   │ Object storage  │
                         │ (Supabase) │   │ + quét virus    │
                         └─────▲──────┘   └─────────────────┘
                               │ outbox
                         ┌─────┴──────────┐   ┌──────────────────────┐
                         │ Worker/Scheduler│──▶│ Email, PaymentProvider│
                         └────────────────┘   └──────────────────────┘
```

Một image, hai chế độ chạy: `web-api` và `worker`. Worker đọc outbox và job nền từ Postgres (`SELECT ... FOR UPDATE SKIP LOCKED`).

## 3. Các module (bounded context)

| Module | Trách nhiệm | Sở hữu bảng |
|---|---|---|
| identity | tài khoản, đăng nhập, phiên, vai trò, KYC | users, sessions, kyc_* |
| profiles | hồ sơ freelancer, kỹ năng, portfolio | freelancer_profiles, skills, portfolio_items |
| marketplace | job, proposal, tìm kiếm | jobs, job_skills, proposals |
| contracts | hợp đồng, milestone, máy trạng thái | contracts, milestones |
| payments | sổ cái, PaymentProvider, đối soát, giải ngân | ledger_entries, payment_events |
| disputes | tranh chấp, quyết định admin | disputes |
| messaging | chat theo job/hợp đồng | messages |
| reputation | đánh giá hai chiều, điểm uy tín, chống gian lận | reviews |
| notifications | email/in-app từ sự kiện | notifications |
| admin-audit | audit log, công cụ admin | audit_log |

**Luật ranh giới (kiểm bằng công cụ, vi phạm là CI đỏ):**
- Module chỉ đọc/ghi **bảng của mình**. Muốn dữ liệu module khác: gọi cổng công khai (`index.ts` của module) hoặc nghe sự kiện.
- Không import chéo vào thư mục `internal/` của module khác.
- `payments` là module duy nhất được ghi `ledger_entries`.

> Đối chiếu code hiện có: các service hiện tại truy vấn thẳng bảng của nhau (ví dụ messages đọc proposals, proposals đọc jobs). Cần tách lại theo luật này.

## 4. Giao tiếp giữa module
- **Đồng bộ** (cùng giao dịch): gọi cổng công khai của module, chỉ khi cần kết quả ngay.
- **Bất đồng bộ**: sự kiện miền ghi vào bảng `outbox` **trong cùng giao dịch** với thay đổi dữ liệu; worker phát cho các subscriber. Giao hàng *ít nhất một lần*, subscriber phải idempotent.
- Tên sự kiện ở thì quá khứ: `ProposalAccepted`, `MilestoneFunded`, `MilestoneReleased`, `DisputeOpened`.

## 5. Luồng tiền (nguồn sự thật: sổ cái)

Máy trạng thái milestone (chỉ các chuyển trạng thái sau là hợp lệ, mọi chuyển khác bị từ chối ở tầng miền):

```
pending ─fund→ funded ─submit→ submitted ─approve→ approved ─release→ released
                  │                │
                  └──dispute───────┴──→ disputed ─resolve→ released | refunded | (chia)
funded ─cancel→ refunded
```

Quy tắc bất biến:
1. Mọi biến động tiền là một **nhóm bút toán cân bằng** (tổng = 0) trong một giao dịch DB, mỗi nhóm có `idempotency_key`.
2. Sổ cái chỉ thêm. Sửa sai bằng bút toán đảo, không UPDATE/DELETE. Cấp quyền DB cho role ứng dụng chỉ `INSERT, SELECT` trên `ledger_entries`.
3. Trạng thái milestone là **hệ quả** của sổ cái + sự kiện, không tự ý đặt. Có job **đối soát** hằng giờ: so số dư sổ cái với trạng thái milestone và với báo cáo từ nhà cung cấp; lệch là cảnh báo cấp cao và đóng băng giải ngân.
4. Giải ngân luôn qua hàng đợi với idempotency key; nhà cung cấp lỗi thì thử lại có backoff, không tự đổi sang đường khác.
5. Tiền là số nguyên đơn vị nhỏ nhất, phí làm tròn xuống, phần dư về freelancer (đã có test).
6. Cờ `payments.live` mặc định **tắt**: hệ thống chạy ở chế độ mô phỏng cho đến khi con người bật sau khi có đối tác và luật sư xác nhận.

## 6. Dữ liệu
- Postgres, khóa chính uuid, `timestamptz`, ràng buộc CHECK/FK đầy đủ (đã có trong `db/schema.sql`).
- **Migration**: thêm-trước-xóa-sau (expand/contract), mỗi migration chạy được khi phiên bản code cũ vẫn đang chạy. Công cụ migration có phiên bản, có kiểm tra tự động trên bản sao dữ liệu.
- Phân quyền hàng (Row Level Security) bật cho dữ liệu nhạy cảm như một lớp phòng thủ thứ hai, bên cạnh kiểm tra ở ứng dụng.
- Dữ liệu cá nhân nhạy cảm (ảnh CCCD): lưu ở bucket riêng, mã hóa, truy cập có nhật ký, có thời hạn lưu. Chỉ giữ khi pháp lý yêu cầu; **mặc định không lưu** cho đến khi luật sư xác nhận.
- Tìm kiếm: Postgres full-text. Tách sang Meilisearch/OpenSearch khi có số liệu.
- Bảng `audit_log` chỉ thêm, ghi mọi hành động admin và mọi hành động của agent trên dữ liệu thật.

## 7. Bảo mật
- Mật khẩu bằng Argon2id (thay cho bcrypt hiện dùng). Phiên: access token ngắn hạn + refresh token xoay vòng, lưu băm, thu hồi được. Hiện tại là JWT 7 ngày, không thu hồi được: **cần làm lại**.
- Phân quyền theo chính sách (policy) tập trung: `can(user, action, resource)`, không rải kiểm tra rời rạc.
- Giới hạn tốc độ theo IP và theo tài khoản; chống brute force; xác thực email.
- Tệp tải lên: kiểm tra loại, kích thước, quét virus, phục vụ qua URL ký có hạn.
- Bí mật chỉ nằm trong kho bí mật của hạ tầng; agent không bao giờ đọc được giá trị bí mật production.
- Chống đánh giá giả và gian lận: chỉ cho đánh giá sau hợp đồng hoàn tất có tiền giải ngân; theo dõi tín hiệu bất thường (cùng thiết bị, vòng tròn khen nhau).

## 8. Quan sát và độ tin cậy
- Log có cấu trúc, mã tương quan (`request_id`) xuyên API → outbox → worker.
- Chỉ số: tỷ lệ lỗi, độ trễ p95, độ sâu hàng đợi, **độ lệch đối soát tiền** (SLO: luôn 0).
- Cảnh báo chỉ gửi cho người khi: lệch đối soát, tỷ lệ lỗi vượt ngưỡng sau khi tự rollback không đỡ, agent bị chặn quá thời hạn.
- Sao lưu Postgres tự động, diễn tập khôi phục định kỳ do agent chạy và báo cáo.
- Health check, readiness, graceful shutdown; worker idempotent nên chạy lại an toàn.

## 9. Triển khai
- Mọi môi trường dựng bằng mã (IaC). Staging dựng tự động từ `main`.
- Cờ tính năng (feature flag) cho mọi tính năng mới: merge ≠ phát hành.
- Phát hành canary (một phần lưu lượng) rồi tăng dần; tự rollback nếu tỷ lệ lỗi hoặc độ lệch đối soát vượt ngưỡng.
