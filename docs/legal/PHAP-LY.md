# Pháp lý Việt Nam: yêu cầu và trạng thái

> Tài liệu kỹ thuật, **không phải tư vấn pháp lý**. Mọi mục "cần xác nhận" phải được luật sư/đơn vị có thẩm quyền xác nhận trước khi mở cho người dùng thật. Tên văn bản nêu theo hiểu biết hiện có, cần đối chiếu bản còn hiệu lực.

## Đã xây trong hệ thống
| Yêu cầu | Cơ chế | Trạng thái |
|---|---|---|
| Đồng ý rõ ràng, theo từng mục đích, có bằng chứng (dữ liệu cá nhân) | Bảng `consents` chỉ-thêm (mục đích, phiên bản, thời điểm, IP, user-agent). Điều khoản, bảo mật bắt buộc; tiếp thị tách riêng, mặc định tắt, rút được | Đã có. Nội dung văn bản: nháp |
| Xác nhận đủ 18 tuổi | `confirmAge18` bắt buộc khi đăng ký, lưu `age_confirmed_at` | Đã có. Mức tuổi tối thiểu: cần xác nhận |
| Quyền truy cập/sao chép dữ liệu | `GET /me/data-export` | Đã có. Thời hạn trả lời theo luật: cần xác nhận |
| Quyền xoá dữ liệu | `POST /me/delete-account` ẩn danh tài khoản, thu hồi phiên; từ chối nếu còn hợp đồng đang chạy/tranh chấp | Đã có |
| Lưu vết yêu cầu của chủ thể dữ liệu | Bảng `data_requests` | Đã có |
| Giữ chứng từ tài chính | Sổ cái, hợp đồng, nhật ký kiểm toán không sửa/xoá (trigger `forbid_mutation`), giữ lại khi ẩn danh | Đã có. Thời hạn lưu: cần xác nhận |
| Mã số thuế freelancer | `tax_code` tuỳ chọn, kiểm định dạng 10 hoặc 13 số | Đã có. Nghĩa vụ khấu trừ/kê khai: cần xác nhận |
| Minh bạch trạng thái pháp lý | `GET /legal/status` trả `confirmed:false` (bản nháp) và `paymentsLive:false` | Đã có |
| Dữ liệu không lộ qua API công khai | Bật RLS trên mọi bảng (tương thích Supabase) | Đã có |

## Cần con người/luật sư xác nhận (chưa xác nhận)
1. **Pháp nhân và ngành nghề**: loại hình, ngành đăng ký phù hợp hoạt động sàn.
2. **Bảo vệ dữ liệu cá nhân**: Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân (hiệu lực 2026, cần đối chiếu): hồ sơ đánh giá tác động, thông báo cho cơ quan, thời hạn xử lý yêu cầu, chuyển dữ liệu ra nước ngoài (nếu dùng hạ tầng ngoài VN).
3. **Thương mại điện tử**: thông báo/đăng ký website với Bộ Công Thương, nghĩa vụ công bố thông tin, quy chế hoạt động sàn (Nghị định 52/2013, 85/2021 và văn bản thay thế).
4. **Giữ tiền hộ (escrow)**: có thuộc hoạt động trung gian thanh toán cần giấy phép không; nếu có phải đi qua đối tác được cấp phép. **Cho tới khi xác nhận: chỉ mô phỏng, `payments.live` tắt.**
5. **Thuế**: khấu trừ thuế cho freelancer, VAT trên phí nền tảng, hoá đơn điện tử, thu nhập từ nước ngoài.
6. **Định danh/KYC**: giấy tờ nào được thu, lưu bao lâu, yêu cầu xác thực tài khoản theo quy định quản lý Internet.
7. **Quan hệ lao động**: tránh cấu trúc hợp đồng bị coi là quan hệ lao động.
8. **Bảo vệ người tiêu dùng**: điều khoản hợp đồng mẫu, giải quyết khiếu nại.
9. **Văn bản**: `TERMS.draft.md`, `PRIVACY.draft.md` được luật sư duyệt; sau đó đổi `LEGAL_VERSIONS`, đặt `LEGAL_CONFIRMED=true`.

## Điều kiện mở cho người dùng thật
Mục 1 đến 9 đều "đã xác nhận" bằng văn bản, thanh toán thật chỉ bật sau mục 4, 5.
