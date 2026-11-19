# Backlog cho agent

Quy tắc: agent lấy **một** việc `todo` trên cùng, làm xong thì đổi thành `done` trong cùng PR. Việc 🔴 (tiền, xác thực, schema, `.github`, `ops`): chủ dự án đã cho phép agent tự merge khi CI xanh, nhưng vẫn phải ghi rõ trong PR. Việc `blocked` cần quyết định của con người, agent không tự làm.

Định dạng: `- [trạng thái] (bậc) Tiêu đề — tiêu chí nghiệm thu`

## Web

- [done] (🟢) Khung trang PublicShell + AppShell: header, điều hướng, vùng nội dung, dùng token nền sáng — typecheck, test, build xanh; không có giá trị màu thô
- [done] (🟢) Khung trang FlowShell + AdminShell — như trên
- [done] (🟢) Component còn thiếu: Modal, Toast, Tabs, Table, Pagination, EmptyState, Skeleton — mỗi cái có test và dùng token
- [done] (🟢) Trang chủ công khai và danh sách job (dữ liệu giả, chưa gọi API) — responsive, có trạng thái rỗng và đang tải
- [done] (🟢) Thêm axe (kiểm tra a11y) vào CI web — CI fail khi có vi phạm nghiêm trọng
- [done] (🔴) Thêm bước Playwright vào CI (sửa `.github/workflows/ci.yml`, bậc đỏ) — smoke test trang chủ và danh sách job

- [done] (🟡) Client TypeScript cho web sinh từ `/openapi.json`; CI fail nếu lệch — có test
- [done] (🟡) Trang đăng ký và đăng nhập gọi API thật, lưu token an toàn, trạng thái lỗi rõ — có test và smoke e2e
- [done] (🟡) Trang chi tiết job và form gửi proposal (AppShell/FlowShell) — có test và axe
- [done] (🟡) Trang tổng quan client và freelancer: hợp đồng, milestone cần xử lý — có test và axe
- [done] (🟡) Trang hợp đồng: nạp, nộp, duyệt milestone qua API (thanh toán giả lập, ghi rõ trên giao diện) — có test và e2e

## Backend

- [done] (🔴) Tách module theo `docs/design/02`: ranh giới module, không import chéo trực tiếp — test hiện có vẫn xanh
- [done] (🔴) Thêm bảng/outbox giao dịch cho sự kiện miền (migration cộng thêm) — có test
- [done] (🔴) Đổi băm mật khẩu sang Argon2id và phiên đăng nhập thu hồi được — chủ dự án duyệt
- [done] (🟡) OpenAPI cho các endpoint hiện có — sinh tài liệu trong CI
- [done] (🔴) API hợp đồng và milestone dùng PaymentProvider giả lập (flag `payments.live` tắt) — test trạng thái và sổ cái
- [done] (🔴) Tranh chấp và hoàn tiền: máy trạng thái dispute, admin phân xử (hoàn/trả/chia), ghi sổ cái, audit log — test thuộc tính: sổ cái luôn cân bằng
- [done] (🔴) Đánh giá hai chiều sau khi hợp đồng hoàn tất — chỉ các bên hợp đồng, mỗi bên một lần
- [done] (🔴) Giới hạn tốc độ đăng nhập, đổi mật khẩu, quên mật khẩu (chưa gửi email thật, dùng cổng Mailer giả) — có test
- [done] (🟡) Worker phát outbox ra log có cấu trúc và cổng Mailer giả cho thông báo — có test idempotent
- [done] (🟡) Lỗi chuẩn RFC 9457 (`application/problem+json`) và phân trang cursor cho danh sách job — cập nhật OpenAPI

## Tồn đọng đợt 3

- [done] (🟡) Backend: `npm audit` — phụ thuộc production sạch (0 lỗ hổng); 19 cảnh báo moderate còn lại chỉ nằm trong chuỗi jest (devDependencies), vá cần nâng jest bản lớn
- [done] (🟡) Backend: sự kiện outbox cho proposal được nhận, hợp đồng, milestone, tranh chấp (+ thư giả lập cho các bên); lịch chạy job dọn dữ liệu qua biến môi trường — có test
- [done] (🟡) Web: danh sách job gọi API thật (cursor, nút "Tải thêm"), bỏ dữ liệu mẫu — có test và e2e
- [done] (🟡) Web: client đăng job, xem proposal của job và nhận proposal (tạo hợp đồng + milestone) — có test và axe
- [done] (🟡) Web: quên/đặt lại/đổi mật khẩu, đăng xuất, nhãn người dùng và điều hướng theo vai trò — có test và axe
- [done] (🟡) Web: đánh giá sau hợp đồng hoàn tất; trang admin xem và phân xử tranh chấp — có test và axe
- [done] (🟢) Docs: cập nhật PHAP-LY, README, `.env.example` cho các biến và chức năng mới

## Cần làm trước nghiệm thu (đợt 4)

Phạm vi: nghiệm thu **bản thử nghiệm** chạy cục bộ với thanh toán và email giả lập. Các việc `blocked` (Supabase thật, thanh toán thật, email thật, luật sư, deploy staging) để làm sau.

- [todo] (🟡) Web: trang hồ sơ freelancer (xem `GET /freelancers/{id}`, sửa `PUT /freelancers/me`) — có test, axe và e2e
- [todo] (🟡) Web: chat theo job (`/jobs/{id}/messages`: danh sách, gửi tin) trong trang job/hợp đồng — có test, axe và e2e
- [todo] (🟡) Web: rà và bổ sung thao tác còn thiếu — đóng job (`POST /jobs/{id}/close`), "proposal của tôi" cho freelancer (`GET /proposals/mine`), xác nhận shortlist/reject hoạt động trên giao diện — có test
- [todo] (🟡) Web: xem hồ sơ và đánh giá của người dùng (`GET /users/{id}/reviews`) từ proposal, job và hợp đồng — có test
- [todo] (🟡) Kiểm thử đầu-cuối toàn luồng bằng Playwright: đăng ký → đăng job → proposal → nhận → nạp/nộp/duyệt milestone → tranh chấp → đánh giá — chạy xanh trong CI
- [todo] (🟡) Tìm kiếm/lọc freelancer hoặc job nâng cao (kỹ năng, ngân sách) — chốt phạm vi MVP trước khi làm
- [todo] (🟡) Thông báo trong ứng dụng cho sự kiện outbox (proposal, hợp đồng, milestone, tranh chấp) — hiện chỉ có Mailer giả
- [todo] (🟡) Kịch bản dữ liệu mẫu (seed) cho demo nghiệm thu: client, freelancer, admin, job, hợp đồng
- [todo] (🟢) Tài liệu nghiệm thu: phạm vi MVP, danh sách kịch bản kiểm thử thủ công, tiêu chí đạt/không đạt
- [todo] (🟡) Backend: nâng jest để loại 19 cảnh báo moderate trong devDependencies


- [blocked] Áp schema lên Supabase thật (hoãn; hiện chạy Docker cục bộ tương thích, xem README)
- [blocked] Nhà cung cấp thanh toán (hoãn tới giai đoạn sau; hiện mô phỏng, `payments.live` tắt)
- [blocked] Deploy staging (web + backend + Postgres) kèm hướng dẫn biến môi trường — cần chọn hạ tầng; bản thử nghiệm chạy cục bộ
- [blocked] Email thật cho quên mật khẩu và thông báo (chọn nhà cung cấp email; hiện dùng Mailer giả)
- [blocked] Luật sư xác nhận văn bản và 9 mục trong `docs/legal/PHAP-LY.md` (cơ chế kỹ thuật đã có)
- [done] 🟡 Web: form đăng ký có 3 ô đồng ý bắt buộc + ô tiếp thị riêng; trang Điều khoản/Bảo mật hiển thị bản nháp kèm banner "chưa xác nhận"; trang cài đặt (xuất dữ liệu, xoá tài khoản, rút đồng ý tiếp thị)
- [done] 🔴 Backend: sửa/hạn chế xử lý dữ liệu, thông báo vi phạm dữ liệu, thời hạn lưu trữ cấu hình được và job dọn dữ liệu
