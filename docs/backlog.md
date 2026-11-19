# Backlog cho agent

Quy tắc: agent lấy **một** việc `todo` trên cùng, làm xong thì đổi thành `done` trong cùng PR. Việc 🔴 (tiền, xác thực, schema, `.github`, `ops`): chủ dự án đã cho phép agent tự merge khi CI xanh, nhưng vẫn phải ghi rõ trong PR. Việc cần quyết định của con người (`blocked`) nằm riêng ở `docs/backlog-giai-doan-cuoi.md`; agent không tự làm.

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

Phạm vi: nghiệm thu **bản thử nghiệm** chạy cục bộ với thanh toán và email giả lập. Các việc `blocked` nằm ở `docs/backlog-giai-doan-cuoi.md` (giai đoạn cuối, nghiệm thu thực tế).

- [done] (🟡) Web: trang hồ sơ freelancer (xem `GET /freelancers/{id}`, sửa `PUT /freelancers/me`) — có test, axe và e2e
- [done] (🟡) Web: chat theo job (`/jobs/{id}/messages`: danh sách, gửi tin) trong trang job/hợp đồng — có test, axe và e2e
- [done] (🟡) Web: rà và bổ sung thao tác còn thiếu — đóng job (`POST /jobs/{id}/close`), "proposal của tôi" cho freelancer (`GET /proposals/mine`), xác nhận shortlist/reject hoạt động trên giao diện — có test
- [done] (🟡) Web: xem hồ sơ và đánh giá của người dùng (`GET /users/{id}/reviews`) từ proposal, job và hợp đồng — có test
- [done] (🟡) Kiểm thử đầu-cuối toàn luồng bằng Playwright: đăng ký → đăng job → proposal → nhận → nạp/nộp/duyệt milestone → tranh chấp → đánh giá — chạy xanh trong CI
- [done] (🟡) Tìm kiếm/lọc nâng cao: job theo kỹ năng và ngân sách (`budgetMin`/`budgetMax`), danh bạ freelancer `GET /freelancers` (từ khoá, kỹ năng, giá giờ tối đa) — phạm vi MVP: lọc cơ bản, chưa có xếp hạng nâng cao
- [done] (🟡) Thông báo trong ứng dụng cho sự kiện outbox (proposal mới, hợp đồng, milestone, tranh chấp, tin nhắn): bảng `notifications`, `GET /notifications`, đánh dấu đã đọc — có test; thêm sửa lỗi chat: luồng riêng theo từng freelancer
- [done] (🟡) Kịch bản dữ liệu mẫu (seed) cho demo nghiệm thu: client, freelancer, admin, job, hợp đồng
- [done] (🟢) Tài liệu nghiệm thu: phạm vi MVP, danh sách kịch bản kiểm thử thủ công, tiêu chí đạt/không đạt
- [done] (🟡) Backend: điều tra 19 cảnh báo moderate trong devDependencies — jest đã ở bản mới nhất (30.5.2); gốc là `minimatch` trong `glob` của @nestjs/cli và test-exclude, `overrides` không xoá được cảnh báo; chỉ sửa được bằng cách nâng @nestjs/cli lên bản lớn 12. Chấp nhận rủi ro (chỉ dev, production 0 lỗ hổng), ghi ở `docs/NGHIEM-THU.md`


- [done] 🟡 Web: form đăng ký có 3 ô đồng ý bắt buộc + ô tiếp thị riêng; trang Điều khoản/Bảo mật hiển thị bản nháp kèm banner "chưa xác nhận"; trang cài đặt (xuất dữ liệu, xoá tài khoản, rút đồng ý tiếp thị)
- [done] 🔴 Backend: sửa/hạn chế xử lý dữ liệu, thông báo vi phạm dữ liệu, thời hạn lưu trữ cấu hình được và job dọn dữ liệu

## Đề xuất từ rà soát main (85c3113 — thiết kế lại giao diện, dark mode)

- [todo] (🟡) Web: kiểm tra tương phản màu cho cả giao diện sáng và tối — `web/scripts/contrast.mjs` chưa được gọi ở đâu (không có trong `package.json` hay CI), axe trên jsdom không đo được tương phản; thêm script duyệt cặp token (chữ/nền) cho hai chế độ và chạy trong CI, fail khi dưới 4.5:1
- [todo] (🟡) Web: chạy axe trên trình duyệt thật (Playwright) cho các trang chính ở chế độ tối — CI fail khi có vi phạm nghiêm trọng
- [todo] (🟢) Web: `themeColor` trong `web/src/app/layout.tsx` dùng giá trị thô (`white`/`black`), lấy từ token nền cho khớp thiết kế mới
- [todo] (🟢) Web: thêm test đơn vị cho `web/src/lib/theme.ts` (đọc/áp dụng/lưu, localStorage bị chặn) — hiện chỉ có e2e
- [todo] (🟡) Web: thêm header bảo mật (CSP, X-Content-Type-Options, Referrer-Policy) trong `next.config.mjs`; script khởi tạo theme là inline nên cần nonce hoặc hash — kiểm tra bằng e2e
