# Backlog cho agent

Quy tắc: agent lấy **một** việc `todo` trên cùng, làm xong thì đổi thành `done` trong cùng PR. Việc có nhãn 🔴 cần chủ dự án merge. Việc `blocked` cần quyết định của con người, agent không tự làm.

Định dạng: `- [trạng thái] (bậc) Tiêu đề — tiêu chí nghiệm thu`

## Web

- [done] (🟢) Khung trang PublicShell + AppShell: header, điều hướng, vùng nội dung, dùng token nền sáng — typecheck, test, build xanh; không có giá trị màu thô
- [done] (🟢) Khung trang FlowShell + AdminShell — như trên
- [done] (🟢) Component còn thiếu: Modal, Toast, Tabs, Table, Pagination, EmptyState, Skeleton — mỗi cái có test và dùng token
- [done] (🟢) Trang chủ công khai và danh sách job (dữ liệu giả, chưa gọi API) — responsive, có trạng thái rỗng và đang tải
- [done] (🟢) Thêm axe (kiểm tra a11y) vào CI web — CI fail khi có vi phạm nghiêm trọng
- [todo] (🔴) Thêm bước Playwright vào CI (sửa `.github/workflows/ci.yml`, bậc đỏ) — smoke test trang chủ và danh sách job

## Backend

- [done] (🔴) Tách module theo `docs/design/02`: ranh giới module, không import chéo trực tiếp — test hiện có vẫn xanh
- [done] (🔴) Thêm bảng/outbox giao dịch cho sự kiện miền (migration cộng thêm) — có test
- [done] (🔴) Đổi băm mật khẩu sang Argon2id và phiên đăng nhập thu hồi được — chủ dự án duyệt
- [done] (🟡) OpenAPI cho các endpoint hiện có — sinh tài liệu trong CI
- [done] (🔴) API hợp đồng và milestone dùng PaymentProvider giả lập (flag `payments.live` tắt) — test trạng thái và sổ cái

## Cần con người quyết định (agent không tự làm)

- [blocked] Chọn dự án Supabase và áp schema lên đó
- [blocked] Chọn nhà cung cấp thanh toán thật và bật `payments.live`
- [blocked] Xác nhận pháp lý (đăng ký sàn TMĐT, thuế, dữ liệu cá nhân/CCCD)
- [blocked] Tài khoản hoặc GitHub App riêng cho agent
