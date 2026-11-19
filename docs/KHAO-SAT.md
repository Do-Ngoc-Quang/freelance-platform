# Khảo sát nền tảng freelance kiểu Upwork (thị trường Việt Nam)

Cập nhật 19/11/2026. Bản đầy đủ có nguồn và bảng: [report.html](report.html).
Mọi số liệu lấy từ nguồn bên thứ ba, chưa kiểm chứng độc lập.

## 1. Thị trường

**Upwork năm 2025** (qua tổng hợp báo cáo Q4/FY2025): doanh thu $787,8 triệu (+2%), GSV trên $4 tỷ, khách hàng hoạt động 785.000 (giảm từ 832.000, -6%), GSV/khách quý 4 là $5.129 (+7%). Thị trường chung bão hòa, nên chọn ngách.

Nguồn: https://investors.upwork.com/static-files/30673492-032c-4fea-b707-94969a5942f0 ; https://stockanalysis.com/stocks/upwk/metrics/

**Đối thủ Việt Nam:** Vlance (thành lập 2013, theo CB Insights), Fastlance (ra mắt 2024, dựa trên Fastwork Thái Lan, thông tin do chính doanh nghiệp quảng bá), Freelancer Việt (chưa xác minh hoạt động). Chưa có số liệu quy mô.

## 2. Mô hình thu phí

Phí Upwork (nguồn mâu thuẫn, cần đối chiếu trang chính thức): phí freelancer 0–15%, biến đổi từ 5/2025; phí client khoảng 3–8% tùy gói; phí mở hợp đồng $0,99–$14,99; Freelancer Plus khoảng $19,99/tháng.

Đề xuất MVP: phí freelancer 8–10% cố định, phí client 0–3%, chưa thu phí mở hợp đồng hay thuê bao.

## 3. Ngách (chưa chốt)

- Theo ngành: IT, thiết kế, dịch thuật, kế toán.
- Theo thị trường: freelancer Việt làm cho client Nhật, Hàn, ASEAN hoặc nước ngoài.
- Theo mức chọn lọc: chỉ nhận freelancer đã qua bài test.

## 4. Phạm vi MVP

- **Client:** đăng job, xem proposal, chat, tạo hợp đồng, nạp tiền theo milestone, duyệt, đánh giá.
- **Freelancer:** hồ sơ, portfolio, tìm job, proposal, nộp milestone, rút tiền.
- **Admin:** duyệt hồ sơ, xử lý tranh chấp, quản lý phí, audit log.
- Chỉ làm milestone cố định.
- Để sau: theo giờ có chụp màn hình, bài test kỹ năng, agency, AI matching, mobile.

## 5. Kiến trúc đề xuất

Next.js (frontend); monolith module hóa NestJS hoặc Django (backend); PostgreSQL; full-text search Postgres rồi Meilisearch/OpenSearch; chat bằng WebSocket + Redis; object storage + quét virus cho file; job nền Redis (BullMQ hoặc Celery). Không dùng microservices giai đoạn đầu.

### Luồng tiền

```
Client nạp tiền  → milestone: funded   (ledger: client -X, escrow +X)
Freelancer nộp   → milestone: submitted
Client duyệt     → milestone: approved → released
                   ledger: escrow -X, freelancer +X*(1-phí), platform_fee +X*phí
Tranh chấp       → milestone: disputed → admin quyết định hoàn, trả hoặc chia
```

Nguyên tắc: tiền lưu bằng số nguyên đơn vị nhỏ nhất; sổ cái chỉ thêm bản ghi, không sửa; mỗi sự kiện thanh toán có `idempotency_key`.

## 6. Thanh toán tại Việt Nam (chưa chốt)

- Quyết định: **không tự giữ tiền**. Dùng đối tác thanh toán có giấy phép trung gian thanh toán làm bên giữ và giải ngân. Không thiết kế quanh Stripe: chưa xác nhận được Stripe Connect phục vụ nền tảng đặt tại Việt Nam.
- Chưa tìm được thông tin VNPay, MoMo, PayOS có hỗ trợ chia tiền (split) hoặc chi hộ (payout) hay không, và chưa có biểu phí. Cần xin tài liệu API và báo giá trực tiếp từ ít nhất hai bên.
- Nghị định 52/2024/NĐ-CP (hiệu lực 1/7/2024) thay Nghị định 101/2012; Thông tư 40/2024/TT-NHNN và 41/2025/TT-NHNN hướng dẫn trung gian thanh toán. Chưa xác nhận điều khoản cụ thể về giữ tiền hộ.
- Đặt phần thanh toán sau interface `PaymentProvider` để đổi nhà cung cấp được.

## 7. Pháp lý (chưa đọc văn bản gốc, cần luật sư đối chiếu)

Nhiều văn bản mới có hiệu lực từ 1/7/2026.

- Đăng ký sàn TMĐT với Bộ Công Thương theo Nghị định 52/2013 và 85/2021. Một trang tra cứu ghi Nghị định 85/2021 được thay bằng 248/2026/NĐ-CP, chưa kiểm chứng. Luật Thương mại điện tử 122/2025/QH15 hiệu lực 1/7/2026.
- Thuế nền tảng: nền tảng có chức năng đặt hàng trực tuyến có thể phải khấu trừ và nộp thay thuế cho cá nhân, hộ kinh doanh (Nghị định 252/2026/NĐ-CP, Thông tư 89/2026/TT-BTC). Chưa biết nền tảng freelance có thuộc diện này không và tỷ lệ áp dụng.
- Bảo vệ dữ liệu cá nhân: Nghị định 13/2023 (chưa kiểm tra văn bản thay thế). Chú ý lưu CCCD khi KYC.
- Điều khoản sở hữu trí tuệ: chuyển quyền sản phẩm sau khi thanh toán (chưa tra cứu).

Nguồn: https://moit.gov.vn/tin-tuc/bao-chi-voi-nguoi-dan/nghia-vu-dang-ky-san-giao-dich-thuong-mai-dien-tu-cua-thuong-nhan-to-chuc-nuoc-ngoai.html ; https://thuvienphapluat.vn/phap-luat/chu-de/dich-vu-trung-gian-thanh-toan ; https://luatvietnam.vn/thue-phi-le-phi/tong-hop-van-ban-huong-dan-thue-hoa-don-tren-san-thuong-mai-dien-tu-565-111128-article.html

## 8. Rủi ro chính

Bài toán gà và trứng (làm phía freelancer trước, tự mang job thật vào); giao dịch ngoài nền tảng để né phí (cần escrow, uy tín, hỗ trợ tranh chấp); tin cậy (KYC, đánh giá hai chiều, chống đánh giá giả); tranh chấp, chargeback, rửa tiền.

## 9. Lộ trình ước lượng (ước lượng của tác giả, chưa có báo giá)

| Giai đoạn | Thời gian |
|---|---|
| Khảo sát | 2–4 tuần |
| MVP (3–5 người) | 3–5 tháng |
| Beta | 2–3 tháng |
| Mở rộng | 6+ tháng |

Chi phí MVP: vài trăm triệu đến 1–2 tỷ đồng.
