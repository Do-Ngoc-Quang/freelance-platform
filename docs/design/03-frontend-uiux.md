# Frontend: UI/UX

> **Cập nhật:** giai đoạn 1 chỉ làm web, có giao diện sáng và tối (mặc định theo hệ thống, người dùng đổi được). Chi tiết token, khung trang, component: xem [05-web-ui-spec.md](05-web-ui-spec.md). Nếu có mâu thuẫn, `05` thắng.

## 1. Nguyên tắc sản phẩm
1. **Tin cậy trước, đẹp sau.** Nền tảng giữ tiền và uy tín: mọi màn hình phải trả lời "việc gì đang xảy ra với tiền và hợp đồng của tôi?".
2. **Một việc tiếp theo rõ ràng** trên mỗi màn hình (một nút chính).
3. **Trạng thái luôn nhìn thấy**: milestone đang ở đâu, ai cần làm gì tiếp, hạn là khi nào.
4. **Tiếng Việt là ngôn ngữ chính**, sẵn sàng i18n (vi, en). Số tiền định dạng `1.500.000 ₫`, ngày `dd/mm/yyyy`.
5. **Mobile-first**: đa số freelancer Việt dùng điện thoại; thiết kế từ 360px lên.
6. Dành cho ngách IT: hồ sơ nhấn mạnh kỹ năng, stack, repo/portfolio, mô tả job có cấu trúc (stack, deliverable, tiêu chí nghiệm thu).

### Bảng thuật ngữ hiển thị (bắt buộc dùng trên giao diện, thông báo và lỗi)

Mã nguồn, đường dẫn API và khóa trạng thái giữ tên tiếng Anh; chỉ chữ người dùng nhìn thấy mới dịch.

| Mã/tiếng Anh | Hiển thị | Ghi chú |
|---|---|---|
| proposal | **báo giá** | "Gửi báo giá", "Báo giá của tôi" |
| job | **việc** / **việc làm** | "Đăng việc", "Hủy việc" |
| client | **khách hàng** | không dùng "client" trên giao diện |
| milestone | **giai đoạn** | "Nạp tiền cho giai đoạn"; bảng số liệu có thể ghi "mốc" khi đã rõ ngữ cảnh |
| escrow | **ký quỹ** | "tiền ký quỹ", "đang giữ an toàn" |
| freelancer | **freelancer** | giữ nguyên vì người dùng Việt quen dùng; chủ dự án có thể đổi thành "người làm tự do" |
| dispute | **tranh chấp** | |
| KYC | **xác minh danh tính** | |

## 2. Người dùng và việc cần làm (JTBD)

| Vai trò | Việc chính | Chỉ số thành công |
|---|---|---|
| Client | đăng job rõ ràng → chọn người → theo dõi milestone → duyệt/nạp tiền | thời gian đến hợp đồng đầu tiên |
| Freelancer | có hồ sơ đáng tin → tìm job hợp → gửi proposal → nộp việc → nhận tiền | thời gian đến job đầu tiên, tỷ lệ proposal được xem |
| Admin | duyệt hồ sơ, xử lý tranh chấp, theo dõi tiền | thời gian xử lý tranh chấp |

## 3. Cấu trúc thông tin (sitemap)

```
Công khai (SSR, SEO)        Đã đăng nhập
  /                           /app                      (tổng quan theo vai trò)
  /jobs, /jobs/[slug]         /app/jobs/new, /app/jobs/[id]/proposals
  /freelancers/[id]           /app/proposals, /app/contracts/[id]   (milestone + chat + tệp)
  /ve-chung-toi, /phi         /app/messages, /app/wallet (số dư, lịch sử, rút tiền)
  /dang-nhap, /dang-ky        /app/settings (hồ sơ, KYC, bảo mật)
                              /admin/* (hồ sơ chờ duyệt, tranh chấp, đối soát, audit)
```

## 4. Hành trình then chốt (mỗi hành trình có test E2E)
1. **Client đăng job**: form 3 bước (mô tả → kỹ năng/ngân sách → xem lại), lưu nháp tự động.
2. **Freelancer gửi proposal**: xem job → gợi ý mức giá → thư giới thiệu → xác nhận.
3. **Chọn người và lập hợp đồng**: so sánh proposal cạnh nhau → tạo milestone → xem trước phí minh bạch → nạp tiền.
4. **Làm việc trong hợp đồng**: thanh tiến trình milestone, chat, tệp bàn giao, nộp việc → duyệt hoặc yêu cầu sửa.
5. **Tranh chấp**: mở từ milestone, chọn lý do, đính kèm bằng chứng, xem trạng thái xử lý.
6. **Rút tiền**: số dư khả dụng vs đang giữ, thời gian dự kiến, trạng thái từng khoản.

## 5. Mẫu UX bắt buộc
- **Phí minh bạch**: trước khi xác nhận bất kỳ khoản tiền nào, hiện bảng "Bạn trả / Freelancer nhận / Phí nền tảng". Không có phí ẩn.
- **Trạng thái tiền bằng ngôn ngữ thường**: "Đã nạp, đang giữ an toàn", "Chờ bạn duyệt", "Đã chuyển cho freelancer". Không lộ thuật ngữ nội bộ (`escrow`, `ledger`).
- **Hành động nguy hiểm cần xác nhận rõ** (duyệt/giải ngân, hủy hợp đồng): nêu hậu quả, nút xác nhận mô tả đúng việc ("Giải ngân 1.000.000 ₫").
- **Lạc quan có kiểm soát**: giao diện cập nhật ngay cho thao tác không liên quan tiền; thao tác tiền chờ xác nhận từ server.
- **Trạng thái rỗng, đang tải, lỗi** được thiết kế cho từng danh sách (có hướng dẫn việc tiếp theo, không chỉ "không có dữ liệu").
- **Lỗi nói tiếng người**: nêu chuyện gì xảy ra và làm gì tiếp; kèm mã tham chiếu (`request_id`) để hỗ trợ.
- **Chống gian lận hiển thị**: huy hiệu "đã xác minh", số hợp đồng hoàn thành, đánh giá chỉ từ hợp đồng có thật; cảnh báo khi người dùng cố đưa liên lạc ra ngoài nền tảng trong chat (giảm giao dịch né phí) bằng giải thích giá trị bảo vệ, không chặn thô bạo.

## 6. Hệ thống thiết kế
- **Token thiết kế** là nguồn sự thật (JSON): màu, khoảng cách (thang 4px), bán kính, bóng, kiểu chữ, chuyển động. Sinh ra biến CSS/Tailwind. Agent chỉ dùng token, không dùng giá trị thô (lint chặn).
- Màu: một màu chủ đạo, màu ngữ nghĩa (thành công/cảnh báo/lỗi/thông tin), chỉ nền sáng. Đạt tương phản WCAG AA.
- Chữ: Inter (hỗ trợ tiếng Việt đầy đủ dấu), thang cỡ chữ cố định.
- Bộ component cơ sở (Radix/shadcn làm nền, bọc lại thành bộ riêng): Button, Input, Select, Dialog, Table, Tabs, Toast, Stepper, StatusBadge, MoneyAmount, FeeBreakdown, MilestoneTimeline, EmptyState.
- **Storybook** là danh mục sống; mỗi component có story cho mọi trạng thái (mặc định, tải, lỗi, rỗng, dài).

## 7. Khả năng tiếp cận và hiệu năng
- WCAG 2.2 AA: điều hướng bàn phím, focus rõ, nhãn cho đọc màn hình, không chỉ dùng màu để truyền nghĩa. `axe` chạy trong CI và chặn merge.
- Hiệu năng: ngân sách Core Web Vitals (LCP < 2,5s trên 4G giả lập), kiểm bằng Lighthouse CI; ảnh tối ưu, chia mã theo route.

## 8. Kiến trúc frontend
- Next.js App Router: trang công khai SSR/ISR; vùng đăng nhập chủ yếu Server Components + client islands.
- Dữ liệu: client API **sinh từ OpenAPI**; TanStack Query cho trạng thái server; form bằng React Hook Form + schema Zod sinh từ cùng hợp đồng.
- Cấu trúc theo tính năng (`features/jobs`, `features/contracts`…), cùng ranh giới như backend; UI dùng chung ở `ui/`.
- Realtime chat/thông báo qua WebSocket/SSE, có phương án dự phòng polling.
- Theo dõi hành vi tối thiểu, đồng ý rõ ràng, không thu thập dữ liệu thừa.

## 9. Kiểm chứng UX tự động (agent tự làm)
- Ảnh chụp so sánh trực quan (Playwright/Chromatic) cho mọi story: PR đổi giao diện phải đính kèm ảnh trước/sau.
- E2E cho 6 hành trình ở mục 4 trên thiết bị di động và máy tính.
- Một agent "UX reviewer" duyệt PR giao diện theo checklist ở mục 5 và 7.
- **Giới hạn cần nói thật**: agent kiểm được nhất quán, tiếp cận, hiệu năng, hành trình chạy được; **không thay được người dùng thật** để biết giao diện có dễ hiểu không. Cần phỏng vấn 20–30 người dùng IT (đã có trong lộ trình) và đo chỉ số sản phẩm sau khi mở beta.
