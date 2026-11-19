# Đặc tả giao diện web (giai đoạn 1: chỉ web; giao diện sáng và tối)

Phạm vi: **web responsive** (điện thoại → máy tính). Chưa làm app mobile. **Hai giao diện sáng và tối**; người dùng chọn *Theo hệ thống* (mặc định), *Sáng* hoặc *Tối* bằng `ThemeToggle` (thanh trên và chân trang). Lựa chọn lưu trong trình duyệt (`localStorage`, khoá `ft_theme`); một đoạn script nhỏ trong `<head>` áp dụng trước khi vẽ trang để không nháy màu. Tài liệu này thay thế các mục về chế độ sáng/tối trong `03-frontend-uiux.md`.

## 1. Nguyên tắc thống nhất (luật, không phải gợi ý)
1. **Một nguồn sự thật**: toàn bộ màu, cỡ chữ, khoảng cách, bo góc, bóng, chuyển động nằm trong `tokens` (JSON → biến CSS + cấu hình Tailwind). Mã giao diện **không được** chứa giá trị thô (`#fff`, `13px`, `margin: 7px`).
2. **Một bộ component**: mọi màn hình ghép từ bộ component chung. Không tự dựng nút, ô nhập, bảng, hộp thoại riêng trong trang.
3. **Một bộ khung trang**: chỉ có 4 khung (mục 5). Trang mới phải chọn một trong bốn.
4. **Một giọng nói**: cùng thuật ngữ, cùng cách viết nhãn nút/lỗi (mục 7).
5. Máy kiểm tra, không dựa vào trí nhớ của agent: lint chặn giá trị thô và import component ngoài bộ chung; ảnh chụp so sánh trực quan chặn thay đổi ngoài ý muốn; `axe` chặn lỗi tiếp cận.

## 2. Màu (bộ sáng và bộ tối)

Giá trị chính xác nằm trong `web/tokens/tokens.json`: `color` (sáng) và `colorDark` (tối) phải có cùng danh sách khoá; `npm run tokens` đo tương phản WCAG 2.x cho mọi cặp khai báo **ở cả hai bộ** và dừng nếu không đạt. Component chỉ dùng tên token (`bg-bg-surface`, `text-text-primary`…), không bao giờ viết riêng cho chế độ tối (`dark:`), nên một component đúng ở chế độ sáng sẽ tự đúng ở chế độ tối.

Nguyên tắc giảm độ đậm (11/2026): không dùng khối nền đen lớn (chân trang, khối kêu gọi, cột giới thiệu dùng nền trắng hoặc `primary-soft`); chữ chính là xám than `#1F2637` thay vì gần đen; tiêu đề dùng độ đậm 600, chỉ tiêu đề trang chủ dùng 700. Chế độ tối dùng nền xám xanh (`#141A26` / `#1B2232`), không dùng đen tuyền.

**Trung tính**

| Token | Giá trị | Dùng cho |
|---|---|---|
| `bg.page` | `#F7F8FB` | nền trang |
| `bg.surface` | `#FFFFFF` | thẻ, bảng, hộp thoại, ô nhập |
| `bg.subtle` | `#F1F3F8` | vùng phụ, hover nhẹ, nhóm tab |
| `overlay` | `#1F263766` | nền phủ sau hộp thoại |
| `border.default` | `#E3E7EF` | viền thẻ, đường kẻ (trang trí, không dùng cho ranh giới điều khiển) |
| `border.control` | `#687286` | viền ô nhập, checkbox, radio (≥ 3:1 trên trắng) |
| `text.primary` / `text.secondary` / `text.placeholder` | `#1F2637` / `#525C70` / `#687286` | nội dung / mô tả / gợi ý |

**Thương hiệu và ngữ nghĩa**

| Token | Nền | Chữ/biểu tượng |
|---|---|---|
| `primary` (hover `#4338CA`) | `#4F46E5` | `#FFFFFF` |
| `primary-soft` | `#EEF0FF` | `#3730A3` |
| `accent` / `accent-soft` | `#0D9488` / `#E6F7F5` | `#115E59` |
| `success` (chấm, đường tiến độ) | `#16A34A` | — |
| `success.soft` | `#DCFCE7` | `#166534` |
| `warning.soft` | `#FEF3C7` | `#92400E` |
| `danger.soft` | `#FEE2E2` | `#991B1B` |
| `info.soft` | `#DBEAFE` | `#1E40AF` |
| `danger` (nút nguy hiểm) | `#DC2626` | `#FFFFFF` |
| `rating` (sao, trang trí kèm chữ) | `#F59E0B` | — |

Quy tắc dùng màu:
- **Không dùng gradient** (chuyển màu, quầng mờ, chữ chuyển màu): mọi bề mặt dùng màu phẳng từ token. Lint `npm run lint:raw` chặn `bg-linear-*`, `bg-radial-*`, `*-gradient(`.
- Màu chủ đạo `primary` chỉ cho **một hành động chính mỗi màn hình** và liên kết.
- Màu ngữ nghĩa luôn đi kèm **biểu tượng hoặc chữ**, không chỉ dùng màu để truyền nghĩa.
- Vòng focus: viền 2px `primary` + khoảng cách 2px, thấy rõ trên mọi nền.
- Màu là giá trị đề xuất; chủ dự án có thể đổi `primary` (và nhận diện thương hiệu) mà không đổi cấu trúc — sau khi đổi phải chạy lại phép đo tương phản.

## 3. Chữ, khoảng cách, hình khối

- **Phông**: Inter (đủ dấu tiếng Việt), dự phòng `system-ui`. Số dùng `tabular-nums` cho tiền và bảng.
- **Thang chữ cố định** (px / dòng): `xs 12/16`, `sm 14/20`, `base 16/24`, `lg 18/28`, `xl 20/28`, `2xl 24/32`, `3xl 30/36`. Nội dung chính tối thiểu 16px trên điện thoại.
- **Độ đậm**: 400 thường, 500 nhãn, 600 tiêu đề (700 chỉ cho tiêu đề trang chủ).
- **Khoảng cách**: thang 4px (`1=4, 2=8, 3=12, 4=16, 6=24, 8=32, 12=48`). Không giá trị ngoài thang.
- **Bo góc**: `sm 6`, `md 8`, `lg 12` (nút, ô nhập), `xl 16` (thẻ), `2xl 24` (hộp thoại, khối lớn), `full` (huy hiệu, avatar).
- **Bóng**: bốn mức (`none`, `sm` thẻ, `md` menu/khung nổi, `lg` thẻ đang rê chuột/hộp thoại). Ưu tiên viền hơn bóng.
- **Chuyển động**: 150ms cho tương tác nhỏ, 250ms cho hộp thoại/ngăn kéo; tôn trọng `prefers-reduced-motion`.
- **Mục tiêu chạm**: tối thiểu 44×44px trên điện thoại.
- **Biểu tượng**: một bộ duy nhất (Lucide, qua `web/src/ui/icons.ts`), nét 1,5–2px, cỡ 16/20/24; luôn `aria-hidden` khi đi kèm chữ.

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
