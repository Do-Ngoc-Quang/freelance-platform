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

## Mở rộng đề xuất (đợt 5)

Nguồn: rà soát khoảng trống giữa schema/enum và API hiện có. Làm theo thứ tự từ trên xuống, mỗi việc một PR nhỏ.

- [done] (🟡) Portfolio freelancer: CRUD `/freelancers/me/portfolio` dùng bảng `portfolio_items` có sẵn, trả kèm trong `GET /freelancers/{id}`, form quản lý ở trang hồ sơ và danh sách ở trang công khai — có test backend, web, axe; cập nhật OpenAPI; không cần migration
- [done] (🟡) Rút báo giá: `POST /proposals/{id}/withdraw` (chỉ khi `submitted` hoặc `shortlisted`, chỉ chủ proposal), nút trên "Proposal của tôi", client được thông báo — có test trạng thái và phân quyền
- [done] (🟡) Sửa và hủy job: `PUT /jobs/{id}`, `POST /jobs/{id}/cancel` khi chưa nhận proposal nào; dùng trạng thái `draft`/`cancelled` có sẵn — có test và axe
- [done] (🔴) Yêu cầu chỉnh sửa milestone: thêm `submitted → funded` kèm ghi chú của client, giới hạn số lần, thông báo cho freelancer; giảm tranh chấp không cần thiết — test máy trạng thái và sổ cái luôn cân bằng; chủ dự án duyệt
- [done] (🔴) Hủy hợp đồng: `contract_status = cancelled`, hoàn milestone đã nạp chưa giải ngân qua sổ cái, audit log — test thuộc tính: sổ cái cân bằng; chủ dự án duyệt
- [done] (🔴) Báo cáo vi phạm (job, người dùng, tin nhắn) và hàng đợi xử lý cho admin: bảng `reports` mới (migration cộng thêm), `POST /reports`, `GET /admin/reports` — test phân quyền; chủ dự án duyệt

## Mở rộng đề xuất (đợt 6: vận hành, an toàn, trải nghiệm)

Nguồn: rà soát tiếp mã nguồn. Các khoảng trống dưới đây đều đã kiểm chứng bằng grep (không có helmet/health/request-id trong `backend/src`; cột `messages.contract_id` và `users.kyc_status` chưa được dùng).

- [done] (🟡) Backend: endpoint `GET /health` (sống) và `GET /ready` (kiểm tra kết nối Postgres), dùng làm healthcheck cho `docker-compose.yml` và deploy — có test
- [done] (🟡) Backend: tiêu đề bảo mật HTTP (helmet), giới hạn kích thước body, cấu hình CORS chặt hơn ở môi trường production — có test kiểm tra header
- [done] (🟡) Backend: mã yêu cầu (`X-Request-Id`) ghi vào log có cấu trúc và trả trong lỗi `problem+json` để truy vết — có test
- [done] (🟡) Backend: chat theo hợp đồng (dùng cột `messages.contract_id` có sẵn) và trạng thái đã đọc/chưa đọc, phân trang cursor cho tin nhắn — có test phân quyền (người ngoài hợp đồng không đọc được)
- [done] (🟡) Backend: phân trang cursor cho `GET /freelancers` (hiện chỉ có `limit` tối đa 50) và sắp xếp theo đánh giá — cập nhật OpenAPI, có test
- [done] (🟡) Web: nhắc milestone sắp đến hạn (`due_date`) bằng thông báo trong ứng dụng cho cả hai bên — có test
- [done] (🟡) Web: bộ lọc trạng thái và tìm kiếm trong "Proposal của tôi", danh sách hợp đồng và tranh chấp — có test và axe
- [done] (🔴) Backend: admin tạm khóa/mở khóa người dùng (dùng `users.is_active`, thu hồi phiên ngay), ghi `audit_log` — test thuộc tính: người bị khóa không đăng nhập và không dùng được token cũ; chủ dự án duyệt
- [done] (🔴) Backend + web: tải tệp đính kèm (PNG/JPEG/PDF ≤ 5 MB, kiểm tra chữ ký tệp) cho portfolio và bài nộp giai đoạn, lưu qua cổng `FileStorage` giả lập (CSDL); xóa theo yêu cầu xóa dữ liệu — còn lại: chọn nhà cung cấp lưu trữ thật và quét mã độc ở giai đoạn cuối
- [done] (🔴) Backend + web: xác minh danh tính (KYC) giả lập: none→pending→verified/rejected do admin quyết định, không thu giấy tờ thật — còn lại: nhà cung cấp KYC thật, phụ thuộc quyết định pháp lý về dữ liệu CCCD

## Cần quyết định của con người (ghi nhận, không tự làm)

- Chọn nhà cung cấp lưu trữ tệp, KYC và email thật: nên gộp vào `docs/backlog-giai-doan-cuoi.md` khi đến giai đoạn cuối.

## Mở rộng đề xuất (đợt 8: tăng chuyển đổi, tin cậy, minh bạch tiền)

Nguồn: rà soát schema (26 bảng) và module hiện có; các khoảng trống dưới đây đã kiểm chứng: không có bảng yêu thích/lưu việc, lời mời, mẫu báo giá, phiếu thu/hóa đơn, hay email. Làm theo thứ tự từ trên xuống, gộp cả giai đoạn thành một PR (chạy `scripts/ci-local.sh` trước).

- [done] (🟡) Lưu việc / lưu freelancer (yêu thích): bảng `saved_items` (cộng thêm), `PUT/DELETE /saved/{kind}/{id}`, `GET /saved`, nút "Lưu" ở danh sách và trang chi tiết — test phân quyền (chỉ thấy mục của mình), axe
- [done] (🟡) Mời freelancer báo giá cho việc: `POST /jobs/{id}/invites` (chỉ chủ việc, việc đang mở), thông báo cho freelancer, danh sách "Lời mời" ở trang freelancer; không cho mời trùng — test trạng thái và phân quyền
- [done] (🟡) Việc gợi ý cho freelancer theo kỹ năng và mức giá (`GET /jobs/recommended`), xếp theo số kỹ năng trùng, phân trang cursor — test thứ tự và loại việc đã báo giá
- [done] (🟡) Mẫu báo giá lưu sẵn (`proposal_templates`), điền nhanh vào form báo giá — test giới hạn số mẫu và quyền sở hữu
- [done] (🟡) Đánh giá hai chiều có thời hạn (đồng thời sửa lỗi `rating_avg` chưa từng được cập nhật): người kia chỉ thấy đánh giá sau khi cả hai đã gửi hoặc hết 14 ngày (chống đánh giá trả đũa), thêm trả lời công khai một lần cho người được đánh giá — test thời điểm hiển thị
- [done] (🟡) Thanh tiến độ hợp đồng và dòng thời gian hoạt động (nạp tiền, nộp, duyệt, chỉnh sửa) lấy từ `audit_log`/sổ cái ở trang hợp đồng — test quyền xem (chỉ hai bên và admin)
- [done] (🟡) Phiếu thu/biên nhận cho mỗi lần nạp và giải ngân milestone (xem và in/tải PDF/HTML), hiển thị rõ phí nền tảng theo `platform_fee_bps` — test tổng tiền khớp sổ cái
- [done] (🟡) Tùy chọn thông báo theo loại (bật/tắt trong ứng dụng) — còn lại: chế độ gom thông báo (cần email thật); "đánh dấu đã đọc tất cả" đã có từ trước — test mặc định và quyền
- [done] (🟡) Tìm kiếm việc nâng cao: lọc theo ngân sách tối thiểu/tối đa, loại hợp đồng, kỹ năng nhiều lựa chọn, sắp xếp mới nhất/ngân sách — cursor, cập nhật OpenAPI, test
- [done] (🔴) Phí nền tảng cấu hình theo hạng mục/khuyến mãi (mã giảm phí lần đầu), áp dụng khi tạo hợp đồng và ghi vào sổ cái — test thuộc tính: sổ cái luôn cân bằng; chủ dự án duyệt
- [done] (🔴) Tranh chấp chia tỷ lệ hoàn/giải ngân: đã có từ trước (`outcome: split`, test thuộc tính cân bằng trong `disputes.spec.ts`), không làm lại; chủ dự án đã duyệt cơ chế

## Cần quyết định của con người (bổ sung đợt 8)

- Mức phí nền tảng, chính sách mã giảm phí và thời hạn 14 ngày của đánh giá hai chiều.
- Có cho phép freelancer mời lại khách hàng cũ (hợp đồng lặp lại) và cách tính phí cho khách quen hay không.

## Mở rộng đề xuất (đợt 9: báo cáo tiền, vận hành, tiện ích)

Nguồn: rà soát khoảng trống sau đợt 8: người dùng chưa xem được thu chi cá nhân, admin chưa có số liệu tổng quan, `availability` đã có trong hồ sơ nhưng chưa lọc được, chưa đăng lại được việc. Gộp cả giai đoạn thành một PR (chạy `scripts/ci-local.sh` trước). Không đụng schema/sổ cái (chỉ đọc).

- [done] (🟡) Thu chi cá nhân: `GET /me/finance?from&to` (khách hàng: nạp/hoàn/chi thực tế; freelancer: nhận sau phí/phí đã trả; kèm tiền đang ký quỹ và theo tháng) và `GET /me/finance/export` (CSV có BOM, chống chèn công thức), trang `/finance` — test số liệu khớp sổ cái, hoàn tiền khi hủy, lọc ngày, phân quyền, axe
- [done] (🟡) Đăng lại việc: `POST /jobs/{id}/duplicate` (chỉ chủ việc, mọi trạng thái), nút trên trang việc — test quyền, giữ kỹ năng/ngân sách
- [done] (🟡) Lọc freelancer theo tình trạng sẵn sàng (`availability`) ở danh bạ — test lọc và giá trị sai
- [done] (🟡) Thống kê quản trị `GET /admin/stats` (hàng đợi tranh chấp/báo cáo/KYC, người dùng, việc, hợp đồng, dòng tiền từ sổ cái) và trang `/admin/stats` — test quyền và số tiền khớp sổ cái

## Mở rộng đề xuất (đợt 10: uy tín công khai, minh bạch vận hành)

Nguồn: rà soát sau đợt 9. Chỉ đọc, không đổi schema/sổ cái. Gộp một PR (chạy `scripts/ci-local.sh` trước).

- [done] (🟡) Thành tích công khai của freelancer (`stats` trong `GET /freelancers/{id}`: hợp đồng hoàn thành, đang làm, khách quen) — test số đếm
- [done] (🟡) Số báo giá (`proposal_count`) ở danh sách và chi tiết việc, hồ sơ khách hàng dạng số đếm (`client_stats`: việc đã đăng, lần thuê, hoàn thành) ở chi tiết việc — test
- [done] (🟡) Nhật ký kiểm toán cho admin `GET /admin/audit` (lọc hành động/đối tượng, cursor) và trang `/admin/audit`; sửa thống kê tranh chấp tính cả `under_review` — test quyền, lọc, phân trang, axe

## Mở rộng đề xuất (đợt 11: khám phá, công cụ cá nhân, quản trị nâng cao)

Nguồn: yêu cầu mở rộng ít nhất 30 tính năng. Không đổi schema và không đụng sổ cái (chỉ đọc; các thao tác ghi chỉ trên bảng sẵn có: phiên, thông báo, lời mời, mẫu báo giá, báo giá, việc). Gộp một PR (chạy `scripts/ci-local.sh` trước).

Khám phá và tìm kiếm
- [done] (🟡) `GET /skills?q&limit` kỹ năng kèm số việc mở và số freelancer
- [done] (🟡) `GET /market/overview` tổng quan thị trường công khai
- [done] (🟡) `GET /market/top-freelancers` freelancer đánh giá cao, lọc theo kỹ năng
- [done] (🟡) `GET /jobs/{id}/similar` việc tương tự (hiện ở trang việc)
- [done] (🟡) `GET /freelancers/{id}/similar` freelancer tương tự
- [done] (🟡) Lọc việc theo thời gian đăng (`postedWithin`) và số báo giá tối đa (`maxProposals`)
- [done] (🟡) Lọc danh bạ freelancer theo điểm đánh giá tối thiểu (`minRating`)

Freelancer
- [done] (🟡) `GET /me/profile-completeness` độ hoàn thiện hồ sơ (hiện ở `/profile`)
- [done] (🟡) `PUT /proposals/{id}` sửa báo giá khi còn hiệu lực
- [done] (🟡) `GET /proposals/mine?status=` lọc báo giá theo trạng thái
- [done] (🟡) `DELETE /invites/{id}` từ chối lời mời
- [done] (🟡) `PUT /proposal-templates/{id}` sửa mẫu báo giá

Khách hàng
- [done] (🟡) `GET /jobs/{id}/proposals/stats` thống kê giá chào (min/max/trung bình/trung vị)
- [done] (🟡) `GET /jobs/{id}/proposals?sort=` sắp xếp báo giá theo giá/thời gian
- [done] (🟡) `POST /jobs/{id}/reopen` mở lại việc đã đóng
- [done] (🟡) `GET /jobs/mine?status=` lọc việc của tôi, kèm số báo giá
- [done] (🟡) `GET /jobs/{id}/invites` lời mời đã gửi cho việc
- [done] (🟡) `GET /me/hired` freelancer đã từng thuê

Hợp đồng, tin nhắn, thông báo
- [done] (🟡) `GET /contracts?status=` lọc hợp đồng
- [done] (🟡) `GET /contracts/{id}/export` xuất CSV giai đoạn
- [done] (🟡) `GET /contracts/{id}/messages?q=` tìm tin nhắn
- [done] (🟡) `GET /messages/unread` tin chưa đọc theo hợp đồng
- [done] (🟡) `GET /notifications/unread-count`, lọc `type`/`unread`
- [done] (🟡) `DELETE /notifications/{id}` và `POST /notifications/clear-read`

Tài khoản
- [done] (🟡) `GET /me` hồ sơ tài khoản
- [done] (🟡) `GET /me/summary` số huy hiệu theo vai trò
- [done] (🟡) `GET /me/sessions`, `DELETE /me/sessions/{id}` quản lý phiên (trang `/settings/sessions`)
- [done] (🟡) `GET /me/activity` hoạt động của chính mình

Quản trị
- [done] (🟡) `GET /admin/users`, `GET /admin/users/{id}` danh sách và chi tiết người dùng (trang `/admin/users`)
- [done] (🟡) `GET /admin/users/export` xuất CSV người dùng
- [done] (🟡) `GET /admin/jobs` và `POST /admin/jobs/{id}/remove` kiểm duyệt việc (ghi nhật ký, từ chối báo giá)
- [done] (🟡) `GET /admin/stats/timeseries` chuỗi thời gian theo ngày
- [done] (🟡) `GET /admin/ledger/reconcile` đối soát sổ cái, chỉ đọc (hiện ở `/admin/stats`)
- [done] (🟡) `GET /admin/audit/export` xuất nhật ký kiểm toán CSV
- [done] (🟡) `GET /admin/kyc` hàng đợi xác minh danh tính

## Mở rộng đề xuất (đợt 12: số liệu cá nhân, thị trường công khai, vận hành quản trị)

Nguồn: yêu cầu "làm thêm đợt 12" (giữ mức ít nhất 30 tính năng). Không đổi schema, không đụng sổ cái (mọi API mới chỉ đọc, trừ thu hồi phiên của quản trị có ghi nhật ký). Gộp một PR.

Số liệu cá nhân
- [done] (🟡) `GET /me/deadlines` (+ `/export` CSV) giai đoạn sắp/quá hạn (trang `/deadlines`)
- [done] (🟡) `GET /me/transactions` (+ `/export` CSV) bút toán của tôi, phân trang
- [done] (🟡) `GET /me/reviews/pending` hợp đồng đã xong chưa đánh giá (thẻ trên tổng quan)
- [done] (🟡) `GET /me/contracts/summary` số hợp đồng theo trạng thái
- [done] (🟡) `GET /me/proposal-stats` tỷ lệ trúng, giá chào trung bình (freelancer)
- [done] (🟡) `GET /me/job-stats` việc theo trạng thái, báo giá/việc, số người đã thuê (khách hàng)
- [done] (🟡) `GET /me/disputes/summary` tranh chấp của tôi theo trạng thái
- [done] (🟡) `GET /me/notifications/summary` thông báo theo loại
- [done] (🟡) `GET /me/files` tệp đã tải lên và tổng dung lượng
- [done] (🟡) `GET /jobs/{id}/proposals/export` xuất CSV báo giá (chỉ chủ việc)

Thị trường công khai
- [done] (🟡) `GET /users/{id}/rating-summary` phân bố số sao (hiện ở hồ sơ freelancer)
- [done] (🟡) `GET /freelancers/{id}/stats` thành tích công khai
- [done] (🟡) `GET /market/rates` mức giá giờ nhỏ nhất/trung vị/lớn nhất theo kỹ năng
- [done] (🟡) `GET /market/skill-trends` kỹ năng đang lên (7 ngày so với 7 ngày trước)
- [done] (🟡) `GET /skills/{name}/insights` ngân sách và giá giờ theo kỹ năng
- [done] (🟡) `GET /jobs/{id}/competition` mức cạnh tranh của việc (hiện ở chi tiết việc)

Quản trị
- [done] (🟡) `GET /admin/disputes/stats`, `GET /admin/reports/stats` (thẻ vận hành ở `/admin/stats`)
- [done] (🟡) `GET /admin/fees/summary` phí nền tảng theo tháng (đọc sổ cái)
- [done] (🟡) `GET /admin/contracts` danh sách hợp đồng toàn hệ thống (trang `/admin/contracts`)
- [done] (🟡) `GET /admin/top/clients`, `GET /admin/top/freelancers` xếp hạng theo giải ngân
- [done] (🟡) `GET /admin/outbox/health` sức khỏe hàng đợi sự kiện
- [done] (🟡) `GET /admin/search` tìm nhanh người dùng và việc
- [done] (🟡) `GET /admin/users/{id}/sessions`, `DELETE /admin/users/{id}/sessions` xem và thu hồi mọi phiên (ghi nhật ký)

Giao diện
- [done] (🟡) Trang `/deadlines`, `/admin/contracts`; thẻ đánh giá chờ, phân bố sao, mức cạnh tranh, chỉ số vận hành

## Mở rộng đề xuất (đợt 13: hồ sơ công khai, hộp thư, công cụ tài khoản, ghi chú quản trị)

Nguồn: yêu cầu "làm thêm đợt 13" (giữ mức ít nhất 30 tính năng). Không đổi schema, không đụng sổ cái. Thao tác ghi chỉ trên bảng sẵn có (người dùng, phiên, mục đã lưu, hồ sơ freelancer, tệp, nhật ký kiểm toán). Gộp một PR.

Công khai
- [done] (🟡) `GET /clients/{id}` hồ sơ khách hàng công khai, không lộ email (trang `/clients/{id}`)
- [done] (🟡) `GET /clients/{id}/jobs` việc đang mở của khách hàng
- [done] (🟡) `GET /freelancers/{id}/portfolio` danh mục đầu tư công khai
- [done] (🟡) `GET /stats/public` số liệu trang chủ
- [done] (🟡) `GET /market/budget-histogram` phân bố ngân sách việc đang mở

Khách hàng
- [done] (🟡) `GET /jobs/{id}/matches` freelancer rảnh phù hợp, chưa báo giá
- [done] (🟡) `GET /jobs/{id}/summary` tóm tắt báo giá/lời mời/hợp đồng của việc
- [done] (🟡) `GET /jobs/{id}/history` lịch sử thao tác trên việc

Hợp đồng, tin nhắn, đánh giá
- [done] (🟡) `GET /me/conversations` hộp thư theo hợp đồng (trang `/conversations`)
- [done] (🟡) `GET /contracts/{id}/messages/export` xuất CSV tin nhắn
- [done] (🟡) `GET /contracts/{id}/summary` tiến độ hợp đồng (thẻ trong chi tiết hợp đồng)
- [done] (🟡) `GET /contracts/{id}/files` tệp bài nộp
- [done] (🟡) `GET /milestones/{id}` chi tiết giai đoạn
- [done] (🟡) `GET /proposals/{id}` chi tiết báo giá (freelancer gửi hoặc chủ việc)
- [done] (🟡) `GET /reviews/received`, `GET /reviews/given` đánh giá nhận/đã viết, phân trang

Tài khoản
- [done] (🟡) `PUT /me/account` sửa tên và quốc gia (trang `/settings/account`, có nhật ký)
- [done] (🟡) `POST /me/sessions/revoke-others` đăng xuất thiết bị khác
- [done] (🟡) `GET /me/saved/summary`, `DELETE /me/saved` đếm và xóa mục đã lưu
- [done] (🟡) `PUT /freelancers/me/availability` đổi tình trạng rảnh
- [done] (🟡) `DELETE /files/{key}` xóa tệp của mình (từ chối khi đang dùng)

Quản trị
- [done] (🟡) `POST/GET /admin/users/{id}/notes` ghi chú nội bộ (lưu trong nhật ký kiểm toán; trang `/admin/users/{id}`)
- [done] (🟡) `GET /admin/users/{id}/contracts` hợp đồng của người dùng
- [done] (🟡) `GET /admin/reviews?maxRating=` rà đánh giá thấp
- [done] (🟡) `GET /admin/files/stats` thống kê tệp
- [done] (🟡) `GET /admin/contracts/export` xuất CSV hợp đồng toàn hệ thống

Giao diện
- [done] (🟡) Trang `/clients/{id}`, `/conversations`, `/settings/account`, `/admin/users/{id}`; số liệu ở trang chủ, gợi ý freelancer và liên kết hồ sơ chủ việc ở chi tiết việc, thẻ tiến độ ở hợp đồng

## Mở rộng đề xuất (đợt 14: kỹ năng, thu chi, việc cần làm, vận hành)

Nguồn: yêu cầu "làm thêm đợt 14" (giữ mức ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc, trừ không có thao tác ghi mới. Gộp một PR.

Công khai
- [done] (🟡) `GET /skills/popular` kỹ năng phổ biến (trang chủ)
- [done] (🟡) `GET /skills/{name}/freelancers`, `GET /skills/{name}/jobs` (trang `/skills/{name}`)
- [done] (🟡) `GET /market/countries`, `/market/recent-jobs`, `/market/activity` phân bố quốc gia, việc mới, hoạt động theo ngày
- [done] (🟡) `GET /freelancers/{id}/work-history` hợp đồng đã hoàn thành kèm điểm
- [done] (🟡) `GET /compare/freelancers?ids=` so sánh 2–3 freelancer

Freelancer
- [done] (🟡) `GET /me/earnings/monthly`, `/me/earnings/by-client` thu nhập theo tháng và theo khách hàng
- [done] (🟡) `GET /me/payments/expected` tiền dự kiến nhận sau phí
- [done] (🟡) `GET /me/proposals/aging`, `/me/invites/summary` báo giá treo, lời mời đang chờ
- [done] (🟡) `GET /me/skills/gaps`, `/me/rate-benchmark` kỹ năng thiếu, so giá theo giờ

Khách hàng
- [done] (🟡) `GET /me/spending/by-freelancer`, `/me/budget-summary` chi theo freelancer, ngân sách (chờ nạp, ký quỹ, giải ngân)
- [done] (🟡) `GET /me/milestones/awaiting-approval`, `/me/milestones/awaiting-funding` giai đoạn chờ duyệt/nạp tiền
- [done] (🟡) `GET /me/jobs/stale` việc chưa có báo giá
- [done] (🟡) `GET /jobs/{id}/proposals/compare?ids=` so sánh 2–4 báo giá

Chung
- [done] (🟡) `GET /me/tax-summary?year=` tổng hợp năm cho kê khai thuế (freelancer: gộp/phí/thực nhận; khách hàng: nạp/hoàn/chi thực)
- [done] (🟡) `GET /me/tasks` số việc cần làm theo vai trò (trang `/tasks`, `/insights`)
- [done] (🟡) `GET /me/messages/search`, `/me/notifications/search`, `/me/notifications/by-type` tìm kiếm và đếm theo loại
- [done] (🟡) `GET /me/security`, `GET /me/activity/export` danh sách kiểm tra bảo mật, xuất nhật ký thao tác (trang `/settings/security`)
- [done] (🟡) `GET /contracts/{id}/participants` hai bên của hợp đồng, không lộ email

Quản trị
- [done] (🟡) `GET /admin/stats/signups` đăng ký theo ngày
- [done] (🟡) `GET /admin/inactive-users`, `/admin/stale-jobs` người dùng lâu không đăng nhập, việc ế
- [done] (🟡) `GET /admin/ledger/summary` số dư sổ cái theo tài khoản, kiểm tra cân bằng (chỉ đọc)
- [done] (🟡) `GET /admin/milestones/stuck` giai đoạn quá hạn
- [done] (🟡) `GET /admin/audit/actions`, `/admin/countries`, `/admin/users/{id}/timeline` thống kê nhật ký, quốc gia, dòng thời gian người dùng

Giao diện
- [done] (🟡) Trang `/tasks`, `/insights`, `/skills/{name}`, `/settings/security`, `/admin/insights`; kỹ năng phổ biến ở trang chủ, ô tìm tin nhắn ở `/conversations`

## Mở rộng đề xuất (đợt 15: nhịp thị trường, triển vọng cá nhân, nhịp vận hành)

Nguồn: yêu cầu "mở rộng đợt 15" (giữ mức ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc (module `pulse`). Gộp một PR.

Công khai
- [done] (🟡) `GET /market/job-summary`, `/market/proposal-load`, `/market/win-rate` việc theo trạng thái và ngân sách trung vị, báo giá trung bình mỗi việc, tỉ lệ báo giá được chọn
- [done] (🟡) `GET /market/contract-stats`, `/market/new-freelancers`, `/market/availability`, `/market/rating-distribution` hợp đồng theo trạng thái, freelancer mới, tình trạng sẵn sàng, phân bố sao
- [done] (🟡) `GET /skills/trending`, `GET /skills/{name}/related` kỹ năng thịnh hành, kỹ năng thường đi cùng
- [done] (🟡) `GET /clients/{id}/hiring-stats` thống kê tuyển dụng công khai của khách hàng

Cả hai vai trò
- [done] (🟡) `GET /me/contracts/value`, `/me/milestones/by-status` giá trị hợp đồng và giai đoạn theo trạng thái
- [done] (🟡) `GET /me/reviews/breakdown`, `/me/reviews/trend` đánh giá nhận được theo sao và theo tháng
- [done] (🟡) `GET /me/messages/unanswered`, `/me/messages/stats` tin chưa trả lời, số tin gửi/nhận
- [done] (🟡) `GET /me/notifications/unread-by-type`, `/me/disputes/open`, `/me/contracts/ending-soon`, `/me/activity/weekly`

Freelancer
- [done] (🟡) `GET /me/proposals/by-status`, `/me/proposals/outcomes` báo giá theo trạng thái và kết quả theo tháng
- [done] (🟡) `GET /me/clients/repeat` khách hàng thuê từ 2 hợp đồng
- [done] (🟡) `GET /me/earnings/forecast` dự báo thực nhận sau phí theo hạn 30/60/90 ngày
- [done] (🟡) `GET /me/opportunities` việc khớp kỹ năng, mới trong tuần, lời mời chờ

Khách hàng
- [done] (🟡) `GET /me/hiring/funnel`, `/me/hiring/time-to-hire` phễu tuyển dụng, số ngày chốt hợp đồng
- [done] (🟡) `GET /me/spending/monthly`, `/me/contracts/cost-overview` nạp tiền theo tháng, tiến độ giải ngân từng hợp đồng

Quản trị
- [done] (🟡) `GET /admin/kyc/summary`, `/admin/disputes/aging`, `/admin/fees/monthly` (đọc sổ cái), `/admin/contracts/health`
- [done] (🟡) `GET /admin/retention`, `/admin/messages/volume`, `/admin/notifications/volume`, `/admin/jobs/funnel`
- [done] (🟡) `GET /admin/locked-users`, `/admin/security/failed-logins`, `/admin/contracts/quiet`

Giao diện
- [done] (🟡) Trang `/outlook`, `/admin/pulse`; khối "Nhịp thị trường" ở trang chủ

## Mở rộng đề xuất (đợt 16: soi chất lượng, độ tin cậy, mặt bằng thị trường)

Nguồn: yêu cầu "làm thêm đợt 16" (ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc (module `lens`). Gộp một PR.

Công khai
- [done] (🟡) `GET /market/budget-bands`, `/market/rate-bands` việc mở theo dải ngân sách, freelancer theo dải giá giờ
- [done] (🟡) `GET /market/first-response`, `/market/completion-rate`, `/market/milestone-sizes` thời gian có báo giá đầu, tỉ lệ hoàn thành, cỡ giai đoạn
- [done] (🟡) `GET /market/verified-share`, `/market/posting-days` tỉ lệ đã xác minh theo vai trò, việc đăng theo thứ trong tuần
- [done] (🟡) `GET /skills/{name}/rates` giá giờ theo kỹ năng
- [done] (🟡) `GET /freelancers/{id}/reliability`, `/clients/{id}/payment-record` độ tin cậy của freelancer, hồ sơ thanh toán của khách hàng

Cả hai vai trò
- [done] (🟡) `GET /me/reviews/awaiting-reply`, `/me/revisions/summary`, `/me/counterparts` đánh giá chờ trả lời, tỉ lệ chỉnh sửa, đối tác
- [done] (🟡) `GET /me/contracts/monthly`, `/me/messages/busiest`, `/me/milestones/overdue` hợp đồng theo tháng, luồng chat sôi nổi, giai đoạn quá hạn
- [done] (🟡) `GET /me/activity/hours`, `/me/notifications/weekly`, `/me/files/by-type` giờ hoạt động, thông báo theo tuần, tệp theo loại

Freelancer
- [done] (🟡) `GET /me/proposals/bid-ratio`, `/me/proposals/speed` giá chào so với ngân sách, tốc độ báo giá
- [done] (🟡) `GET /me/earnings/by-skill`, `/me/reviews/by-client` thu nhập gộp theo kỹ năng, đánh giá theo khách hàng

Khách hàng
- [done] (🟡) `GET /me/jobs/proposal-counts`, `/me/hires/by-skill` báo giá từng việc mở, kỹ năng đã thuê
- [done] (🟡) `GET /me/freelancers/repeat`, `/me/budget/accuracy` freelancer thuê lại, chi so với ngân sách

Quản trị
- [done] (🟡) `GET /admin/countries/users`, `/admin/proposals/burst`, `/admin/reports/aging` người dùng theo quốc gia, báo giá dồn dập, báo cáo theo tuổi
- [done] (🟡) `GET /admin/contracts/by-fee`, `/admin/promos/usage`, `/admin/ledger/accounts` (đọc sổ cái) mức phí, mã giảm phí, số dư sổ cái
- [done] (🟡) `GET /admin/files/top-uploaders`, `/admin/reviews/low`, `/admin/audit/top-actors` tải tệp nhiều, đánh giá 1–2 sao, người thao tác nhiều

Giao diện
- [done] (🟡) Trang `/quality`, `/admin/lens`; khối "Mặt bằng thị trường" ở trang chủ

## Mở rộng đề xuất (đợt 17: bản đồ thị trường, hành trình cá nhân, bản đồ vận hành)

Nguồn: yêu cầu "làm thêm đợt 17" (ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc (module `atlas`). Gộp một PR.

Công khai
- [done] (🟡) `GET /market/job-ages`, `/market/bid-bands` việc mở theo tuổi, báo giá theo mức chào
- [done] (🟡) `GET /market/jobs-monthly`, `/market/contracts-monthly`, `/market/signups-monthly` việc, hợp đồng, đăng ký theo tháng
- [done] (🟡) `GET /market/supply-demand`, `/market/freelancers-by-country` cung cầu theo kỹ năng, freelancer theo quốc gia
- [done] (🟡) `GET /skills/{name}/demand` nhu cầu theo kỹ năng
- [done] (🟡) `GET /freelancers/{id}/activity`, `/clients/{id}/jobs-summary` hoạt động hợp đồng theo tháng của freelancer, việc theo trạng thái của khách hàng

Cả hai vai trò
- [done] (🟡) `GET /me/contracts/ages`, `/me/contracts/longest` hợp đồng đang chạy theo tuổi, lâu nhất
- [done] (🟡) `GET /me/milestones/upcoming`, `/me/milestones/amounts-by-month` giai đoạn sắp đến hạn, tiền đến hạn theo tháng
- [done] (🟡) `GET /me/reviews/given-summary`, `/me/reviews/recent`, `/me/disputes/history` đánh giá đã cho, nhận gần đây, lịch sử tranh chấp
- [done] (🟡) `GET /me/messages/daily`, `/me/saved/recent`, `/me/notifications/oldest-unread`, `/me/audit/recent` tin gửi theo ngày, mục lưu gần đây, thông báo chưa đọc lâu nhất, thao tác gần đây

Freelancer
- [done] (🟡) `GET /me/proposals/stale`, `/me/proposals/bids-monthly` báo giá chưa phản hồi, giá chào trung bình theo tháng
- [done] (🟡) `GET /me/jobs/open-by-skill`, `/me/earnings/by-quarter`, `/me/rate/position` việc mở theo kỹ năng, thực nhận theo quý, vị trí giá giờ

Khách hàng
- [done] (🟡) `GET /me/jobs/ages`, `/me/proposals/unreviewed` việc mở theo tuổi, báo giá chờ xử lý
- [done] (🟡) `GET /me/spending/by-quarter`, `/me/contracts/milestone-profile`, `/me/jobs/conversion` nạp tiền theo quý, cỡ giai đoạn, tỉ lệ từ việc đến hợp đồng

Quản trị
- [done] (🟡) `GET /admin/signups/by-role`, `/admin/jobs/by-age`, `/admin/disputes/outcomes`, `/admin/contracts/value-bands`
- [done] (🟡) `GET /admin/dormant-freelancers`, `/admin/notifications/unread-backlog`, `/admin/messages/busiest`, `/admin/kyc/by-country`

Giao diện
- [done] (🟡) Trang `/market` (công khai), `/journey`, `/admin/atlas`

## Mở rộng đề xuất (đợt 18: radar thị trường, nhịp làm việc, radar vận hành)

Nguồn: yêu cầu "làm thêm đợt 18" (ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc (module `radar`). Gộp một PR.

Công khai
- [done] (🟡) `GET /market/job-skill-counts`, `/market/proposal-counts`, `/market/new-rates-monthly`, `/market/budget-spread`, `/market/signup-weekdays`, `/market/contract-status`, `/market/milestone-status`
- [done] (🟡) `GET /skills/:name/availability` (404 nếu kỹ năng không tồn tại), `GET /freelancers/:id/rating-history` (404 nếu không phải freelancer)

Cả hai vai trò
- [done] (🟡) `GET /me/contracts/status-mix`, `/me/messages/hourly`, `/me/messages/weekday`, `/me/messages/balance`, `/me/notifications/by-day`, `/me/files/recent`, `/me/files/monthly`, `/me/contracts/by-year`, `/me/reviews/comment-rate`, `/me/disputes/open-age`, `/me/invites/monthly`

Freelancer
- [done] (🟡) `GET /me/proposals/by-weekday`, `/me/proposals/win-by-band`, `/me/templates/summary`, `/me/jobs/skill-match`, `/me/clients/new-vs-returning`

Khách hàng
- [done] (🟡) `GET /me/jobs/budget-bands`, `/me/proposals/bid-vs-budget`, `/me/jobs/skills-used`, `/me/contracts/fee-summary` (chỉ đọc phí đã áp dụng), `/me/freelancers/rating-mix`

Quản trị
- [done] (🟡) `GET /admin/accounts/status`, `/admin/accounts/age-bands`, `/admin/proposals/status-mix`, `/admin/contracts/status-mix`, `/admin/jobs/budget-bands`, `/admin/messages/hourly`, `/admin/files/storage`, `/admin/reviews/ratings`, `/admin/outbox/lag`

Giao diện
- [done] (🟡) Trang `/market/radar` (công khai), `/rhythm`, `/admin/radar`

## Mở rộng đề xuất (đợt 19: nhịp xử lý — thời gian chờ, tuổi hàng đợi, thời lượng giữa các bước)

Nguồn: yêu cầu "làm thêm đợt 19" (ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc (module `tempo`, 42 route). Gộp một PR.

- [x] Công khai (10): `market/timing/*` — báo giá đầu tiên, từ báo giá đến được nhận, tuổi việc mở, tuổi hợp đồng đang chạy, độ trễ đánh giá, thời gian xử lý tranh chấp, báo giá theo tháng, điểm đánh giá theo tháng, hợp đồng theo tháng; `skills/:name/pace` (404 nếu không có kỹ năng). Dải luôn đủ 4, chuỗi tháng đủ 12.
- [x] Cả hai vai trò (12): `me/pace/*` — ngày hoạt động và chuỗi, thông báo chưa đọc theo tuổi, tuổi hợp đồng, hạn các mốc (5 dải), mốc theo trạng thái (7), giá trị mốc, đánh giá đã viết/đã nhận, độ trễ đánh giá, thời gian xử lý tranh chấp, loại tệp, ngày đến hợp đồng đầu, số lần chỉnh sửa (4 mức).
- [x] Freelancer (5): báo giá đang chờ theo tuổi, từ báo giá đến được nhận, giá theo giờ so với trung vị thị trường, lời mời đã phản hồi, việc đang mở theo kỹ năng của tôi.
- [x] Client (5): tuổi việc mở, từ đăng việc đến báo giá đầu, từ báo giá đến lúc thuê, việc theo trạng thái (5), báo giá đang chờ tôi và số quá 3 ngày.
- [x] Quản trị (10): `admin/timing/*` — việc theo trạng thái, KYC, tuổi việc/báo giá/tranh chấp, phiên đăng nhập, yêu cầu dữ liệu cá nhân, báo cáo vi phạm theo trạng thái và thời gian xử lý, đăng ký theo tuần.
- [x] Web: `/market/tempo` (công khai), `/pace` (client + freelancer), `/admin/tempo`; liên kết ở trang chủ và thanh điều hướng.

## Mở rộng đề xuất (đợt 20: bức tranh phân bổ — giờ, thứ, dải kích cỡ, cơ cấu)

Nguồn: yêu cầu "làm thêm đợt 20" (ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc (module `mosaic`, 43 route, tiền tố `mix`). Gộp một PR.

- [x] Công khai (12): `market/mix/*` — việc/báo giá/tin nhắn theo giờ (24, giờ Việt Nam), việc/hợp đồng/đánh giá theo thứ (7), phí nền tảng, giá trị hợp đồng, số mốc mỗi hợp đồng, độ dài tiêu đề việc, độ dài thư xin việc; `skills/:name/mix` (cơ cấu sẵn sàng và giá trung bình, 404 nếu không có kỹ năng).
- [x] Cả hai vai trò (10): `me/mix/*` — giờ và thứ nhắn tin, tin nhắn theo tháng (12), giá trị hợp đồng, số mốc mỗi hợp đồng, đối tác và đối tác quay lại, loại thông báo, kích cỡ tệp, sao đã viết, sao nhận được.
- [x] Freelancer (6): giá báo so với ngân sách, độ dài thư và số lần được nhận, báo giá theo trạng thái (5), báo giá theo giờ và theo thứ, lời mời theo tháng.
- [x] Client (6): ngân sách việc, số báo giá mỗi việc, việc theo tháng và theo thứ, hợp đồng theo tháng, kỹ năng đăng nhiều nhất.
- [x] Quản trị (9): `admin/mix/*` — đăng ký theo giờ, thứ, quốc gia; vai trò, phí, hành động nhật ký, độ trễ outbox, kích cỡ tệp, thông báo đã đọc theo tháng.
- [x] Web: `/market/mosaic` (công khai), `/mosaic` (client + freelancer), `/admin/mosaic`; liên kết ở trang chủ và thanh điều hướng.

## Mở rộng đề xuất (đợt 21: tỷ lệ chuyển đổi — rate, tử số, mẫu số)

Nguồn: yêu cầu "làm thêm đợt 21" (ít nhất 30 tính năng). Không đổi schema, không ghi sổ cái (chỉ đọc). Toàn bộ là API chỉ đọc (module `ratio`, 45 route, tiền tố `ratio`); mỗi chỉ số trả `{rate (%), numerator, denominator}`, mẫu số 0 thì rate 0. Gộp một PR.

- [x] Công khai (16): `market/ratio/*` — việc có báo giá, việc chốt hợp đồng, báo giá được nhận/bị từ chối/được rút, hợp đồng hoàn thành/huỷ/tranh chấp, mốc giải ngân, mốc đã nạp tiền, hợp đồng có đánh giá, đánh giá 5 sao, mốc phải sửa, khách thuê lại, lời mời được hồi đáp; `skills/:name/ratio` (404 nếu không có kỹ năng).
- [x] Cả hai vai trò (8): `me/ratio/*` — thông báo đã đọc, hợp đồng đã đánh giá, đánh giá đã phản hồi, hoàn thành, huỷ, mốc tranh chấp, mốc phải sửa, đối tác hợp tác lại.
- [x] Freelancer (5): báo giá được nhận, lọt danh sách chọn, đã rút, lời mời được hồi đáp, báo giá trong ngân sách.
- [x] Client (5): việc có báo giá, việc chốt hợp đồng, việc đã huỷ, báo giá nhận được tôi chấp nhận, mốc giải ngân.
- [x] Quản trị (11): `admin/ratio/*` — xác minh, từ chối xác minh, hoạt động, ẩn danh hoá, khách đã đăng việc, freelancer đã báo giá, mốc tranh chấp, tranh chấp đã xử lý, báo cáo đã xử lý, thông báo đã đọc, outbox đã phát.
- [x] Web: `/market/ratio` (công khai), `/ratio` (client + freelancer), `/admin/ratio`; liên kết ở trang chủ và thanh điều hướng.

## Việt hóa giao diện (đợt 7)

Quy ước: "proposal" hiển thị là **báo giá** (đã làm; mã nguồn, đường dẫn API và khóa trạng thái giữ nguyên `proposal`). Nền tảng dành cho người Việt nên mọi chữ hiển thị phải là tiếng Việt tự nhiên.

- [done] (🟡) Đổi "proposal" → "báo giá" trong giao diện web, thông báo/lỗi backend, tài liệu nghiệm thu và e2e
- [done] (🟡) Rà các từ tiếng Anh còn lại trên giao diện: "milestone" (đề xuất: "giai đoạn"/"mốc thanh toán"), "client" (→ "khách hàng"), "freelancer" (→ "freelancer" vẫn quen dùng ở VN, cần chủ dự án chốt), "job" (→ "việc"), "escrow" (→ "tiền ký quỹ") — thống nhất bảng thuật ngữ trong `docs/design/03-frontend-uiux.md`, cập nhật test và e2e
- [done] (🟡) Thông báo lỗi từ backend (validation `class-validator`, RFC 9457 `title`) hiển thị tiếng Việt thay vì tiếng Anh mặc định — có test
