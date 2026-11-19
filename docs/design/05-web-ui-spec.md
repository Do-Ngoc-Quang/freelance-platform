# Đặc tả giao diện web (giai đoạn 1: chỉ web, chỉ nền sáng)

Phạm vi: **web responsive** (điện thoại → máy tính). Chưa làm app mobile. **Chỉ một giao diện nền sáng**, không có chế độ tối. Tài liệu này thay thế các mục về chế độ tối/sáng-tối trong `03-frontend-uiux.md`.

## 1. Nguyên tắc thống nhất (luật, không phải gợi ý)
1. **Một nguồn sự thật**: toàn bộ màu, cỡ chữ, khoảng cách, bo góc, bóng, chuyển động nằm trong `tokens` (JSON → biến CSS + cấu hình Tailwind). Mã giao diện **không được** chứa giá trị thô (`#fff`, `13px`, `margin: 7px`).
2. **Một bộ component**: mọi màn hình ghép từ bộ component chung. Không tự dựng nút, ô nhập, bảng, hộp thoại riêng trong trang.
3. **Một bộ khung trang**: chỉ có 4 khung (mục 5). Trang mới phải chọn một trong bốn.
4. **Một giọng nói**: cùng thuật ngữ, cùng cách viết nhãn nút/lỗi (mục 7).
5. Máy kiểm tra, không dựa vào trí nhớ của agent: lint chặn giá trị thô và import component ngoài bộ chung; ảnh chụp so sánh trực quan chặn thay đổi ngoài ý muốn; `axe` chặn lỗi tiếp cận.

## 2. Màu (nền sáng duy nhất)

Tỷ lệ tương phản đã đo bằng công thức WCAG 2.x.

**Trung tính (slate)**

| Token | Giá trị | Dùng cho | Tương phản |
|---|---|---|---|
| `bg.page` | `#F8FAFC` | nền trang | — |
| `bg.surface` | `#FFFFFF` | thẻ, bảng, hộp thoại, ô nhập | — |
| `bg.subtle` | `#F1F5F9` | vùng phụ, hàng xen kẽ, hover nhẹ | — |
| `border.default` | `#CBD5E1` | viền thẻ, đường kẻ (trang trí) | 1,48 trên trắng (không dùng cho ranh giới điều khiển) |
| `border.control` | `#64748B` | viền ô nhập, checkbox, radio | 4,76 trên trắng |
| `text.primary` | `#0F172A` | nội dung chính | 17,85 trên trắng |
| `text.secondary` | `#475569` | mô tả, nhãn phụ | 7,58 trên trắng |
| `text.placeholder` | `#64748B` | gợi ý trong ô nhập | 4,76 trên trắng |

**Thương hiệu và ngữ nghĩa**

| Token | Nền | Chữ/biểu tượng | Tương phản chữ |
|---|---|---|---|
| `primary` | `#2563EB` (hover `#1D4ED8`) | `#FFFFFF` | 5,17 / 6,70 |
| `success.soft` | `#DCFCE7` | `#166534` | 6,49 |
| `warning.soft` | `#FEF3C7` | `#92400E` | 6,37 |
| `danger.soft` | `#FEE2E2` | `#991B1B` | 6,80 |
| `info.soft` | `#DBEAFE` | `#1E40AF` | 7,15 |
| `danger` (nút nguy hiểm) | `#DC2626` | `#FFFFFF` | 4,83 |

Quy tắc dùng màu:
- Màu chủ đạo `primary` chỉ cho **một hành động chính mỗi màn hình** và liên kết.
- Màu ngữ nghĩa luôn đi kèm **biểu tượng hoặc chữ**, không chỉ dùng màu để truyền nghĩa.
- Vòng focus: viền 2px `primary` + khoảng cách 2px, thấy rõ trên mọi nền.
- Màu là giá trị đề xuất; chủ dự án có thể đổi `primary` (và nhận diện thương hiệu) mà không đổi cấu trúc — sau khi đổi phải chạy lại phép đo tương phản.

## 3. Chữ, khoảng cách, hình khối

- **Phông**: Inter (đủ dấu tiếng Việt), dự phòng `system-ui`. Số dùng `tabular-nums` cho tiền và bảng.
- **Thang chữ cố định** (px / dòng): `xs 12/16`, `sm 14/20`, `base 16/24`, `lg 18/28`, `xl 20/28`, `2xl 24/32`, `3xl 30/36`. Nội dung chính tối thiểu 16px trên điện thoại.
- **Độ đậm**: 400 thường, 500 nhãn, 600 tiêu đề.
- **Khoảng cách**: thang 4px (`1=4, 2=8, 3=12, 4=16, 6=24, 8=32, 12=48`). Không giá trị ngoài thang.
- **Bo góc**: `sm 6`, `md 8` (mặc định), `lg 12` (thẻ lớn, hộp thoại), `full` (huy hiệu, avatar).
- **Bóng**: chỉ ba mức (`none`, `sm` cho thẻ nổi nhẹ, `md` cho menu/hộp thoại). Ưu tiên viền hơn bóng.
- **Chuyển động**: 150ms cho tương tác nhỏ, 250ms cho hộp thoại/ngăn kéo; tôn trọng `prefers-reduced-motion`.
- **Mục tiêu chạm**: tối thiểu 44×44px trên điện thoại.
- **Biểu tượng**: một bộ duy nhất (Lucide), nét 1,5–2px, cỡ 16/20/24.

## 4. Bố cục đáp ứng

| Điểm gãy | Rộng | Bố cục |
|---|---|---|
| Điện thoại | < 640px | một cột, thanh điều hướng dưới (tối đa 4–5 mục), bảng chuyển thành danh sách thẻ |
| Máy tính bảng | 640–1023px | một–hai cột, điều hướng gập |
| Máy tính | ≥ 1024px | thanh bên trái cố định + vùng nội dung |

Vùng nội dung tối đa 1200px, đoạn văn tối đa ~70 ký tự mỗi dòng. Thiết kế từ 360px lên.

## 5. Bốn khung trang

1. **Khung công khai** (`PublicShell`): thanh trên (logo, Việc làm, Freelancer, Đăng nhập/Đăng ký), chân trang. Dùng cho trang chủ, danh sách job, hồ sơ công khai.
2. **Khung ứng dụng** (`AppShell`): thanh bên (máy tính) / thanh dưới (điện thoại), thanh trên có tìm kiếm, thông báo, tài khoản. Dùng cho mọi trang sau đăng nhập.
3. **Khung quy trình** (`FlowShell`): một cột hẹp, thanh bước (Stepper), nút Quay lại / Tiếp tục cố định đáy. Dùng cho đăng job, gửi proposal, nạp tiền, mở tranh chấp.
4. **Khung quản trị** (`AdminShell`): như `AppShell` nhưng mật độ cao hơn (bảng dày, bộ lọc), có dải cảnh báo hệ thống.

Mẫu nội dung bên trong khung: **Danh sách + bộ lọc**, **Chi tiết** (tiêu đề + hành động chính góc phải + tab), **Biểu mẫu** (một cột, nhãn trên ô), **Tổng quan** (lưới thẻ thống kê + danh sách việc cần làm).

## 6. Bộ component (danh mục tối thiểu của giai đoạn 1)

| Nhóm | Component |
|---|---|
| Hành động | `Button` (primary, secondary, ghost, danger; cỡ sm/md/lg; trạng thái tải), `IconButton`, `Link` |
| Biểu mẫu | `Field` (nhãn + gợi ý + lỗi), `TextInput`, `Textarea`, `Select`, `Combobox` (kỹ năng), `Checkbox`, `Radio`, `Switch`, `MoneyInput`, `FileUpload` |
| Hiển thị dữ liệu | `Card`, `Table` (tự thành thẻ trên điện thoại), `Badge`, `StatusBadge`, `Avatar`, `RatingStars`, `Tag` (kỹ năng), `Pagination` (con trỏ), `MoneyAmount` |
| Phản hồi | `Toast`, `Banner`, `InlineError`, `EmptyState`, `Skeleton`, `Spinner` |
| Lớp phủ | `Dialog`, `Drawer`, `Menu`, `Tooltip`, `Popover` |
| Điều hướng | `Tabs`, `Breadcrumb`, `Stepper`, `SideNav`, `BottomNav` |
| Nghiệp vụ | `FeeBreakdown`, `MilestoneTimeline`, `ProposalCard`, `JobCard`, `FreelancerCard`, `ChatThread`, `DisputeTimeline`, `VerifiedBadge` |

Mỗi component có: kiểu props có kiểu chặt, đủ trạng thái (mặc định, hover, focus, nhấn, vô hiệu, tải, lỗi), story trong Storybook, và test tiếp cận. Component nghiệp vụ chỉ ghép từ component cơ sở.

**Bảng `StatusBadge` (một nguồn duy nhất cho trạng thái)**

| Trạng thái miền | Nhãn tiếng Việt | Màu |
|---|---|---|
| job: `open` | Đang mở | info |
| job: `in_progress` | Đang thực hiện | info |
| job: `closed` | Đã đóng | trung tính |
| proposal: `submitted` | Đã gửi | trung tính |
| proposal: `shortlisted` | Được chọn vào danh sách | info |
| proposal: `accepted` | Được nhận | success |
| proposal: `rejected` | Không được chọn | trung tính |
| milestone: `pending` | Chưa nạp tiền | warning |
| milestone: `funded` | Đã nạp, đang giữ an toàn | info |
| milestone: `submitted` | Chờ bạn duyệt / Chờ client duyệt | warning |
| milestone: `released` | Đã chuyển cho freelancer | success |
| milestone: `refunded` | Đã hoàn tiền | trung tính |
| milestone / hợp đồng: `disputed` | Đang tranh chấp | danger |

## 7. Giọng nói và nội dung
- Xưng hô: "bạn". Câu ngắn, chủ động, không thuật ngữ nội bộ (`escrow`, `ledger`, `payout` không xuất hiện).
- Nhãn nút là động từ + đối tượng: "Gửi proposal", "Nạp 1.000.000 ₫", "Giải ngân 900.000 ₫". Không "OK", "Xác nhận" trần.
- Lỗi theo công thức: *chuyện gì xảy ra → làm gì tiếp*, kèm mã tham chiếu cho lỗi hệ thống.
- Số tiền: `1.500.000 ₫`; ngày `19/11/2026`; thời gian tương đối chỉ trong 7 ngày gần nhất.
- Chuỗi hiển thị nằm trong tệp i18n (`vi` là chính, `en` dự phòng); không viết cứng trong component.

## 8. Tiếp cận (mức tối thiểu để merge)
- WCAG 2.2 AA: tương phản như mục 2, điều hướng bằng bàn phím mọi nơi, thứ tự focus hợp lý, nhãn cho trình đọc màn hình, không bẫy bàn phím trong hộp thoại.
- Hộp thoại/menu dùng thư viện đã kiểm chứng về tiếp cận (Radix), không tự viết.
- `axe` trong CI và trong từng story; vi phạm chặn merge.

## 9. Ngăn xếp web
Next.js (App Router) + TypeScript + Tailwind (đọc từ tokens) + Radix làm nền component + TanStack Query + React Hook Form + Zod + Storybook + Playwright. Client API sinh từ OpenAPI. Phông Inter tự lưu trữ (không phụ thuộc CDN).

## 10. Thứ tự dựng (khi bạn cho phép bắt đầu code)
1. `tokens` + cấu hình Tailwind + Storybook + lint chặn giá trị thô.
2. Bốn khung trang + component cơ sở (hành động, biểu mẫu, phản hồi).
3. Màn hình công khai: trang chủ, danh sách job, chi tiết job, hồ sơ freelancer.
4. Đăng ký/đăng nhập, `AppShell`, tổng quan theo vai trò.
5. Quy trình đăng job, gửi proposal, danh sách proposal.
6. Hợp đồng/milestone/chat (dữ liệu mô phỏng, thanh toán giả lập).
7. Màn hình quản trị.

Mỗi bước là một epic của Planner, chia PR nhỏ theo `04-agent-operating-model.md`. Bước 1–2 chạm hạ tầng giao diện chung nên xếp bậc 🟡 (tự merge nhưng Reviewer + UX reviewer cùng duyệt).

## 11. Chưa biết, cần bạn quyết
- **Tên và logo thương hiệu**: chưa có; màu `primary` hiện là xanh dương trung tính, dùng tạm.
- **Có cần tiếng Anh ngay từ đầu không** (freelancer làm cho client nước ngoài là một ngách bạn đã loại; mặc định `vi` trước, `en` sau).
- Phần "thân thiện, dễ hiểu với người dùng thật" chỉ xác nhận được khi thử với 20–30 người dùng IT.
