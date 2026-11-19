# Nghiệm thu bản thử nghiệm

Phạm vi: nền tảng chạy **cục bộ**, thanh toán **giả lập** (không có tiền thật), email **giả lập** (chỉ ghi log), văn bản pháp lý là **bản nháp**. Các việc để giai đoạn cuối (Supabase thật, thanh toán thật, email thật, luật sư, deploy) nằm ở `docs/backlog-giai-doan-cuoi.md`.

## 1. Chuẩn bị môi trường

Cần Docker, Node 22. Từ thư mục gốc repo:

```bash
docker compose up -d                        # Postgres (cổng 54322), tự nạp db/schema.sql lần đầu
cp .env.example backend/.env                # đặt thêm OUTBOX_WORKER_INTERVAL_MS=2000 để thông báo xuất hiện sau vài giây
cd backend && npm ci && npm run build && npm start
```

Terminal khác:

```bash
cd backend && npm run seed                  # tạo dữ liệu mẫu qua API thật (chạy lại được)
cd web && npm ci && NEXT_PUBLIC_API_URL=http://localhost:3000 npm run dev -- -p 3001
```

Mở <http://localhost:3001>. Tài khoản mẫu (mật khẩu chung `Demo@12345`):

| Vai trò | Email |
|---|---|
| Khách hàng | `client@demo.vn` |
| Freelancer | `freelancer@demo.vn`, `freelancer2@demo.vn` |
| Quản trị | `admin@demo.vn` |

Dữ liệu mẫu gồm: 3 việc (một việc mở có 2 proposal và một cuộc trò chuyện; một việc đã có hợp đồng với milestone 1 đã trả, milestone 2 đã nộp chờ duyệt; một việc mở chưa có proposal).

## 2. Kịch bản kiểm thử thủ công

Mỗi kịch bản ghi: thao tác → kết quả mong đợi. Đạt khi **mọi** kết quả đúng.

| # | Kịch bản | Thao tác | Kết quả mong đợi |
|---|---|---|---|
| 1 | Đăng ký | `/register`, bỏ trống rồi gửi | Báo lỗi từng ô, có lỗi ô đồng ý. Điền đủ → "Đăng ký thành công." |
| 2 | Đăng nhập / đăng xuất | Đăng nhập sai rồi đúng; bấm Đăng xuất | Sai → thông báo lỗi; đúng → vào Tổng quan; đăng xuất → về trang đăng nhập, token cũ không dùng được |
| 3 | Đổi / quên mật khẩu | `/settings/password` đổi mật khẩu; `/forgot-password` nhập email | Đổi xong đăng nhập được bằng mật khẩu mới, mật khẩu cũ bị từ chối. Quên mật khẩu luôn báo chung chung (không lộ email có tồn tại); thư là giả lập nên chỉ kiểm tra log `mail.simulated` |
| 4 | Hồ sơ freelancer | Freelancer vào **Hồ sơ của tôi**, nhập tiêu đề, giá, kỹ năng, lưu | "Đã lưu hồ sơ."; `/freelancers/<id>` hiện đúng nội dung |
| 5 | Danh bạ freelancer | Khách hàng vào **Tìm freelancer**, lọc theo kỹ năng, từ khoá, giá tối đa | Danh sách thay đổi theo bộ lọc; không kết quả → trạng thái rỗng |
| 6 | Đăng việc | Khách hàng **Đăng việc** với ngân sách và kỹ năng | Chuyển sang trang việc vừa tạo; trạng thái "Đang mở" |
| 7 | Tìm việc | `/jobs`: lọc theo từ khoá, kỹ năng, ngân sách; ô tìm trên thanh trên | Kết quả đúng bộ lọc; "Tải thêm" khi nhiều hơn 10 việc |
| 8 | Gửi proposal | Freelancer mở việc, gửi proposal | "Đã gửi proposal."; tải lại thấy khối "Proposal của bạn"; gửi lần hai bị từ chối; **Proposal của tôi** liệt kê |
| 9 | Chat theo việc | Freelancer nhắn từ trang việc; khách hàng bấm "Trò chuyện với …" trong proposal | Hai bên thấy tin của nhau; freelancer **khác** không đọc được luồng này |
| 10 | Thông báo | Sau bước 8–9, khách hàng vào **Thông báo** | Có "Có proposal mới…", "Bạn có tin nhắn mới"; bấm vào mở đúng trang và đánh dấu đã đọc; số "(n mới)" trên thanh trên giảm |
| 11 | Chọn / từ chối proposal | Khách hàng "Chọn vào danh sách", "Từ chối" | Trạng thái proposal đổi tương ứng |
| 12 | Nhận proposal | "Nhận proposal", chia milestone (tổng = giá chào) | Tạo hợp đồng; tổng sai → báo lỗi; việc chuyển "Đang thực hiện" |
| 13 | Đóng việc | Khách hàng đóng một việc đang mở | "Đã đóng việc."; việc biến khỏi danh sách `/jobs` |
| 14 | Milestone | Khách hàng nạp → freelancer nộp → khách hàng duyệt | Trạng thái lần lượt: Đã nạp → Chờ duyệt → Đã chuyển cho freelancer; luôn có nhãn "giả lập" |
| 15 | Tranh chấp | Một bên mở tranh chấp trên milestone đã nạp; admin vào `/admin/disputes` phân xử (hoàn / trả / chia) | Milestone "Đã hoàn tiền" hoặc đã trả; sổ cái cân bằng; bên kia nhận thông báo |
| 16 | Đánh giá | Khi hợp đồng hoàn tất, mỗi bên đánh giá một lần | Gửi lần hai bị từ chối; đánh giá hiện ở `/freelancers/<id>` và `/users/<id>` |
| 17 | Dữ liệu cá nhân | `/settings/data`: xuất dữ liệu, rút đồng ý tiếp thị, xoá tài khoản | Tệp xuất đúng; tài khoản xoá được ẩn danh |
| 18 | Điều khoản / bảo mật | `/terms`, `/privacy` | Có banner "chưa được luật sư xác nhận" |
| 19 | Điện thoại | Thu hẹp cửa sổ 360px, mở các trang chính | Không cuộn ngang; điều hướng dưới cùng dùng được |
| 20 | Phân quyền | Freelancer mở `/jobs/new`; client mở `/profile`; mở `/admin/disputes` bằng tài khoản không phải admin | Không thao tác được (backend từ chối), không lộ dữ liệu |

## 3. Kiểm thử tự động (chạy trước khi nghiệm thu)

| Lệnh | Nội dung |
|---|---|
| `cd backend && npm test` | 67 test: API, quyền, sổ cái cân bằng, outbox, thông báo, chat theo luồng, tranh chấp, đánh giá, pháp lý (cần Postgres đã nạp `db/schema.sql`) |
| `cd web && npm test` | Test thành phần, axe (khả năng truy cập), hàm tiện ích |
| `cd web && npm run e2e` | Smoke test giao diện với API giả |
| `cd web && npm run e2e:full` | **Toàn luồng với backend thật**: đăng ký → đăng việc → hồ sơ → tìm việc → proposal → chat → nhận → nạp/nộp/duyệt → đánh giá → thông báo; đóng việc; tranh chấp do admin phân xử (cần backend đang chạy và đã `npm run seed`) |

CI chạy tất cả các lệnh trên (job `e2e-full` dựng Postgres, backend và seed).

## 4. Tiêu chí đạt / không đạt

**Đạt** khi: (a) 20 kịch bản ở mục 2 đều cho kết quả mong đợi; (b) các lệnh ở mục 3 đều xanh; (c) không có dòng nào chuyển tiền thật hay gửi email thật (kiểm tra log backend: chỉ có `mail.simulated`).

**Không đạt** nếu có một trong: mất dữ liệu; một người đọc/ghi được dữ liệu của người khác; sổ cái lệch; thao tác sai vai trò vẫn thành công; lỗi máy chủ 500 trong luồng chính.

## 5. Giới hạn đã biết của bản thử nghiệm

- Thanh toán và email là giả lập; không có nhà cung cấp thật.
- Chat không tự cập nhật theo thời gian thực: dùng nút "Làm mới". Thông báo cập nhật khi tải trang.
- Một việc chỉ nhận một proposal (một hợp đồng).
- Chưa có kênh nhắn tin theo hợp đồng riêng; trò chuyện nằm ở trang việc.
- 19 cảnh báo `npm audit` mức vừa chỉ nằm trong công cụ phát triển (chuỗi `minimatch` của jest và Nest CLI), phụ thuộc production sạch; không sửa được nếu không nâng Nest CLI lên bản lớn mới.
- Văn bản Điều khoản/Bảo mật là bản nháp chưa được luật sư xác nhận.
