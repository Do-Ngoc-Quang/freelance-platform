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

Dữ liệu mẫu gồm: 3 việc (một việc mở có 2 báo giá và một cuộc trò chuyện; một việc đã có hợp đồng với milestone 1 đã trả, milestone 2 đã nộp chờ duyệt; một việc mở chưa có báo giá).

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
| 8 | Gửi báo giá | Freelancer mở việc, gửi báo giá | "Đã gửi báo giá."; tải lại thấy khối "Báo giá của bạn"; gửi lần hai bị từ chối; **Báo giá của tôi** liệt kê |
| 9 | Chat theo việc | Freelancer nhắn từ trang việc; khách hàng bấm "Trò chuyện với …" trong báo giá | Hai bên thấy tin của nhau; freelancer **khác** không đọc được luồng này |
| 10 | Thông báo | Sau bước 8–9, khách hàng vào **Thông báo** | Có "Có báo giá mới…", "Bạn có tin nhắn mới"; bấm vào mở đúng trang và đánh dấu đã đọc; số "(n mới)" trên thanh trên giảm |
| 11 | Chọn / từ chối báo giá | Khách hàng "Chọn vào danh sách", "Từ chối" | Trạng thái báo giá đổi tương ứng |
| 12 | Nhận báo giá | "Nhận báo giá", chia milestone (tổng = giá chào) | Tạo hợp đồng; tổng sai → báo lỗi; việc chuyển "Đang thực hiện" |
| 13 | Đóng việc | Khách hàng đóng một việc đang mở | "Đã đóng việc."; việc biến khỏi danh sách `/jobs` |
| 14 | Milestone | Khách hàng nạp → freelancer nộp → khách hàng duyệt | Trạng thái lần lượt: Đã nạp → Chờ duyệt → Đã chuyển cho freelancer; luôn có nhãn "giả lập" |
| 15 | Tranh chấp | Một bên mở tranh chấp trên milestone đã nạp; admin vào `/admin/disputes` phân xử (hoàn / trả / chia) | Milestone "Đã hoàn tiền" hoặc đã trả; sổ cái cân bằng; bên kia nhận thông báo |
| 16 | Đánh giá | Khi hợp đồng hoàn tất, mỗi bên đánh giá một lần | Gửi lần hai bị từ chối; đánh giá hiện ở `/freelancers/<id>` và `/users/<id>` |
| 17 | Dữ liệu cá nhân | `/settings/data`: xuất dữ liệu, rút đồng ý tiếp thị, xoá tài khoản | Tệp xuất đúng; tài khoản xoá được ẩn danh |
| 18 | Điều khoản / bảo mật | `/terms`, `/privacy` | Có banner "chưa được luật sư xác nhận" |
| 19 | Điện thoại | Thu hẹp cửa sổ 360px, mở các trang chính | Không cuộn ngang; điều hướng dưới cùng dùng được |
| 21 | Rút báo giá, sửa/hủy việc | Freelancer "Rút báo giá" ở **Báo giá của tôi**; khách hàng "Sửa việc" / "Hủy việc" khi chưa nhận báo giá | Trạng thái "Đã rút"/"Đã hủy"; bên kia nhận thông báo; rút xong gửi lại được |
| 22 | Sản phẩm đã làm | Freelancer thêm sản phẩm kèm tệp PNG/JPEG/PDF ≤ 5 MB ở **Hồ sơ của tôi** | Hiện ở hồ sơ công khai; tệp sai loại hoặc quá lớn bị từ chối ngay |
| 23 | Nộp bài kèm tệp | Freelancer "Nộp bài" với lời nhắn và tệp; khách hàng mở tệp | Chỉ hai bên hợp đồng mở được tệp; người ngoài nhận 404 |
| 24 | Yêu cầu chỉnh sửa | Khách hàng "Yêu cầu chỉnh sửa" bài đã nộp (tối đa 3 lần/giai đoạn) | Giai đoạn về "Đã nạp, đang giữ an toàn", freelancer nhận ghi chú và thông báo; lần thứ 4 bị từ chối |
| 25 | Hủy hợp đồng | Một bên "Hủy hợp đồng" khi không có giai đoạn chờ duyệt/tranh chấp | Giai đoạn đã nạp chưa giải ngân được hoàn lại; sổ cái cân bằng; không nạp/nộp thêm được |
| 26 | Trò chuyện theo hợp đồng | Hai bên nhắn trong trang hợp đồng, "Xem tin cũ hơn", đọc tin mới | Có đếm "n tin mới", mở xem thì về 0; người ngoài hợp đồng bị từ chối |
| 27 | Báo cáo vi phạm | Bấm "Báo cáo" trên việc, hồ sơ, tin nhắn; admin vào `/admin/reports` xử lý, khóa tài khoản | Mỗi người báo một lần mỗi đối tượng; người bị khóa bị đăng xuất ngay và không đăng nhập lại được |
| 28 | Xác minh danh tính | Freelancer "Bắt đầu xác minh"; admin quyết định (qua API) | Trạng thái chờ → đã xác minh/từ chối; hồ sơ công khai hiện dấu "Đã xác minh danh tính" (bản giả lập, không thu giấy tờ thật) |
| 29 | Lọc danh sách | Lọc theo trạng thái và từ khóa ở **Báo giá của tôi**, hợp đồng ở Tổng quan, tranh chấp | Tìm không phân biệt dấu |
| 30 | Lưu và mời | Bấm "Lưu lại" ở việc/freelancer, xem `/saved`; client bấm "Mời báo giá" ở hồ sơ freelancer; freelancer xem `/invites` | Chỉ thấy mục của mình; không mời trùng, không mời người đã báo giá; freelancer nhận thông báo |
| 31 | Gợi ý và tìm nâng cao | Freelancer vào `/jobs`: mục "Gợi ý cho bạn"; chọn nhiều kỹ năng, sắp xếp theo ngân sách | Gợi ý xếp theo số kỹ năng trùng, bỏ việc đã báo giá; phân trang không lặp/sót |
| 32 | Mẫu báo giá | Ở form báo giá: lưu thư làm mẫu, chọn lại, xóa | Tối đa 10 mẫu mỗi người; không thấy mẫu của người khác |
| 33 | Đánh giá công bằng | Một bên đánh giá trước | Đánh giá ẩn đến khi bên kia đánh giá hoặc sau 14 ngày; người được đánh giá trả lời công khai đúng một lần |
| 34 | Tiến độ và biên nhận | Ở trang hợp đồng: xem "Tiến độ và hoạt động", bấm "Biên nhận" ở giai đoạn | Tiến độ theo tiền; biên nhận khớp sổ cái (phí + phần freelancer = tổng); chỉ hai bên xem được |
| 35 | Thông báo theo loại | Ở `/notifications` mở "Tùy chọn thông báo", tắt một loại | Loại bị tắt không tạo thông báo trong ứng dụng mới |
| 36 | Mã giảm phí | Admin tạo mã ở `/admin/promos`; client nhập mã khi nhận báo giá | Phí hợp đồng giảm đúng mức; mã sai/hết hạn/hết lượt/không phải hợp đồng đầu bị từ chối; sổ cái cân bằng |
| 37 | Thu chi cá nhân | Mở `/finance`, chọn khoảng ngày, bấm "Tải CSV" | Tổng đã nạp/hoàn/nhận/phí khớp biên nhận; CSV mở được bằng bảng tính, ô bắt đầu bằng `=`/`+`/`-`/`@` được thêm dấu nháy |
| 38 | Đăng lại việc | Ở việc của mình bấm "Đăng lại việc này" (kể cả việc đã hủy/đóng) | Tạo việc mới đang mở với cùng nội dung, ngân sách, kỹ năng; người khác không đăng lại được việc của bạn |
| 39 | Lọc freelancer theo tình trạng; thống kê admin | Client lọc "Tình trạng" ở `/freelancers`; admin mở `/admin/stats` | Chỉ hiện đúng tình trạng; số liệu thống kê khớp sổ cái; tài khoản không phải admin bị từ chối |
| 40 | Uy tín công khai và số báo giá | Mở hồ sơ freelancer có hợp đồng; mở một việc và danh sách việc | Hồ sơ hiện số hợp đồng hoàn thành/đang làm/khách quen; việc hiện số báo giá và số việc đã đăng/lần thuê/hoàn thành của chủ việc |
| 41 | Nhật ký kiểm toán | Admin mở `/admin/audit`, lọc theo hành động, bấm "Xem thêm" | Bản ghi mới nhất trước, lọc đúng, phân trang đủ; không phải admin bị từ chối |
| 42 | Khám phá thị trường | Gọi `/skills?q=`, `/market/overview`, `/market/top-freelancers`; mở một việc và một hồ sơ | Kỹ năng kèm số việc/freelancer; số liệu tổng quan đúng; việc tương tự hiện ở trang việc, loại chính nó |
| 43 | Tìm kiếm sâu hơn | Lọc việc theo `postedWithin`, `maxProposals`; lọc danh bạ theo `minRating`; xem thống kê giá chào và sắp xếp báo giá | Kết quả lọc đúng; giá trị sai trả 400; thống kê min/max/trung bình/trung vị khớp |
| 44 | Quản lý báo giá và lời mời | Freelancer sửa báo giá, lọc theo trạng thái, từ chối lời mời, sửa mẫu; khách xem lời mời đã gửi, mở lại việc đã đóng | Chỉ sửa khi còn hiệu lực; người khác nhận 403/404; việc đã hủy hoặc đã có hợp đồng không mở lại được |
| 45 | Tài khoản và phiên | Mở `/settings/sessions`, thu hồi một phiên; gọi `/me`, `/me/summary`, `/me/activity`, `/me/hired`; mở `/profile` | Phiên bị thu hồi mất hiệu lực ngay; số huy hiệu đúng theo vai; điểm hoàn thiện hồ sơ khớp tiêu chí |
| 46 | Thông báo và tin nhắn | Đếm chưa đọc, lọc theo loại, xóa từng cái/đã đọc; tìm tin trong hợp đồng; xem tổng tin chưa đọc; tải CSV giai đoạn hợp đồng | Không xóa được thông báo của người khác; tìm không dùng ký tự đại diện; CSV có BOM và chống công thức |
| 47 | Quản trị nâng cao | Admin mở `/admin/users` (lọc, khóa, CSV), gỡ việc vi phạm, xem đối soát sổ cái ở `/admin/stats`, chuỗi thời gian, xuất nhật ký, hàng đợi KYC | Gỡ việc ghi nhật ký và từ chối báo giá; việc có hợp đồng không gỡ được; đối soát báo "cân bằng" hoặc chỉ đúng giai đoạn lệch |
| 48 | Số liệu cá nhân và thị trường | Mở `/deadlines` (hạn giai đoạn, CSV); tổng quan hiện thẻ chờ đánh giá; hồ sơ freelancer có phân bố số sao; chi tiết việc hiện mức cạnh tranh; API `/me/transactions`, `/me/proposal-stats`, `/me/job-stats`, `/market/rates`, `/market/skill-trends` trả đúng số liệu | Số khớp dữ liệu thật, người khác không thấy số của bạn |
| 49 | Vận hành quản trị | Admin mở `/admin/contracts` (lọc, tải thêm), `/admin/stats` có thẻ vận hành (tranh chấp, báo cáo, phí theo tháng, hàng đợi sự kiện); tìm nhanh, xếp hạng, thu hồi mọi phiên của một người dùng | Không phải admin nhận 403; thu hồi phiên ghi nhật ký |
| 50 | Hồ sơ công khai và hộp thư | Mở `/clients/{id}` (không lộ email), `/conversations` (số tin mới), trang chủ hiện số liệu; chi tiết việc có liên kết hồ sơ chủ việc, chủ việc thấy freelancer phù hợp; chi tiết hợp đồng có thẻ tiến độ | Người ngoài hợp đồng nhận 403 ở tóm tắt, tệp, xuất tin nhắn |
| 51 | Tài khoản và ghi chú quản trị | Sửa tên ở `/settings/account`, đăng xuất thiết bị khác, xóa tệp (bị từ chối khi đang dùng); admin mở `/admin/users/{id}` thêm ghi chú, xem hợp đồng, thu hồi phiên | Không phải admin nhận 403; ghi chú nằm trong nhật ký kiểm toán |
| 52 | Việc cần làm và thu chi | Khách hàng mở `/tasks` (chờ duyệt, chờ nạp tiền, việc chưa có báo giá) và `/insights` (chi theo freelancer, ngân sách, thuế năm); freelancer thấy báo giá treo, lời mời, thu theo tháng/khách, tiền dự kiến, so giá, kỹ năng thiếu | Sai vai trò nhận 403; số khớp `/finance`; sổ cái không đổi |
| 53 | Kỹ năng, tìm kiếm, bảo mật, vận hành | Trang chủ hiện kỹ năng phổ biến → `/skills/{tên}`; `/conversations` tìm trong tin nhắn; `/settings/security` có gợi ý và tải nhật ký; admin mở `/admin/insights` (đăng ký, sổ cái cân bằng, giai đoạn quá hạn, việc ế, người dùng lâu không đăng nhập) | Người ngoài hợp đồng không tìm thấy tin; không phải admin nhận 403 |
| 54 | Triển vọng và nhịp thị trường | Trang chủ hiện "Nhịp thị trường" (việc mở, báo giá trung bình, ngân sách trung vị, kỹ năng thịnh hành); `/outlook`: freelancer thấy dự báo thu nhập 30/60/90 ngày, cơ hội, khách quay lại; khách hàng thấy phễu tuyển dụng, thời gian chốt, chi phí theo hợp đồng; cả hai thấy đánh giá nhận được và tin nhắn chưa trả lời |
| 55 | Nhịp vận hành quản trị | Quản trị viên mở `/admin/pulse`: người dùng hoạt động 7/30 ngày, phễu việc, sức khỏe hợp đồng, tranh chấp theo tuổi, phí theo tháng, KYC, hợp đồng im lặng, tài khoản khóa; tài khoản thường gọi `/admin/*` nhận 403 |
| 56 | Soi chất lượng làm việc | Trang chủ có "Mặt bằng thị trường" (dải ngân sách, dải giá giờ, tỉ lệ hoàn thành); `/quality`: giai đoạn quá hạn, đánh giá chờ trả lời, chỉnh sửa, đối tác; freelancer thấy giá chào so ngân sách, tốc độ báo giá, thu nhập theo kỹ năng; khách hàng thấy báo giá từng việc, chi so ngân sách, kỹ năng đã thuê |
| 57 | Soi chất lượng quản trị | Quản trị viên mở `/admin/lens`: người dùng theo quốc gia, báo cáo theo tuổi, mức phí, mã giảm phí, số dư sổ cái (chỉ đọc), đánh giá thấp, hoạt động nhiều nhất, báo giá dồn dập; tài khoản thường nhận 403 |
| 58 | Bản đồ thị trường công khai | Mở `/market` (không cần đăng nhập): cung cầu theo kỹ năng, việc theo tuổi, báo giá theo mức chào, việc và hợp đồng theo tháng, freelancer theo quốc gia; trang chủ có liên kết tới trang này |
| 59 | Hành trình cá nhân | `/journey`: giai đoạn sắp đến hạn, tiền đến hạn theo tháng, hợp đồng chạy lâu nhất, đánh giá đã cho và nhận, lịch sử tranh chấp; freelancer thấy báo giá chưa phản hồi, vị trí giá giờ, việc mở theo kỹ năng, thực nhận theo quý; khách hàng thấy báo giá đang chờ, tỉ lệ từ việc đến hợp đồng, nạp tiền theo quý |
| 60 | Bản đồ vận hành quản trị | Quản trị viên mở `/admin/atlas`: đăng ký theo vai trò, việc theo tuổi, hợp đồng theo giá trị, kết cục tranh chấp, freelancer không hoạt động, thông báo chưa đọc, xác minh theo quốc gia; tài khoản thường nhận 403 |
| 61 | Radar thị trường công khai | Mở `/market/radar` (không cần đăng nhập): số kỹ năng mỗi việc, số báo giá trên việc đang mở, độ rộng ngân sách, đăng ký theo thứ, hợp đồng theo trạng thái; luôn đủ các dải kể cả khi bằng 0 |
| 62 | Nhịp làm việc cá nhân | Đăng nhập, mở `/rhythm`: hợp đồng theo trạng thái, giờ/ngày nhắn nhiều nhất, cân bằng gửi–nhận; freelancer thấy tỷ lệ được nhận theo mức chào, khách hàng thấy giá chào so với ngân sách; vai trò khác nhận 403 |
| 63 | Radar vận hành quản trị | Quản trị viên mở `/admin/radar`: tài khoản theo vai trò, tuổi tài khoản, báo giá theo trạng thái, điểm đánh giá, dung lượng tệp, độ trễ hàng đợi sự kiện; tài khoản thường nhận 403 |
| 64 | Nhịp xử lý thị trường công khai | Mở `/market/tempo` (không cần đăng nhập): báo giá đầu tiên đến sau bao lâu, bao lâu được nhận, tuổi việc và hợp đồng, thời gian xử lý tranh chấp, báo giá và điểm đánh giá theo tháng; luôn đủ các dải kể cả khi bằng 0 |
| 65 | Nhịp xử lý cá nhân | Đăng nhập, mở `/pace`: hạn các mốc, tuổi hợp đồng, thông báo chưa đọc, hoạt động; freelancer thêm giá so với thị trường và lời mời; client thêm tuổi việc mở và báo giá đang chờ; API của vai trò khác trả 403 |
| 66 | Nhịp xử lý quản trị | Quản trị viên mở `/admin/tempo`: tuổi hàng đợi việc/báo giá/tranh chấp/báo cáo, KYC, phiên đăng nhập, yêu cầu dữ liệu, đăng ký theo tuần; tài khoản thường nhận 403 |
| 67 | Phân bổ thị trường công khai | Mở `/market/mosaic` không cần đăng nhập: giờ và thứ hoạt động, phí, giá trị hợp đồng, độ dài tiêu đề/thư xin việc; kỹ năng không tồn tại trả 404 |
| 68 | Phân bổ hoạt động cá nhân | Client và freelancer mở `/mosaic`: giờ/thứ nhắn tin, kích cỡ hợp đồng và tệp, sao đánh giá, số liệu riêng từng vai trò; gọi API của vai trò kia nhận 403 |
| 69 | Phân bổ vận hành quản trị | Quản trị viên mở `/admin/mosaic`: đăng ký theo giờ/thứ/quốc gia, vai trò, phí, nhật ký, độ trễ outbox; tài khoản thường nhận 403 |
| 70 | Tỷ lệ chuyển đổi công khai | Mở `/market/ratio`: các tỷ lệ việc→báo giá→hợp đồng, mốc giải ngân, đánh giá hiển thị dạng "x% (a/b)"; chỉ chỉ số có dữ liệu mới hiện |
| 71 | Tỷ lệ chuyển đổi cá nhân | Đăng nhập, mở `/ratio`: freelancer thấy tỷ lệ báo giá được nhận; client thấy tỷ lệ việc chốt hợp đồng; gọi API sai vai trò nhận 403 |
| 72 | Tỷ lệ vận hành quản trị | Quản trị viên mở `/admin/ratio`: xác minh, tranh chấp, báo cáo, outbox; tài khoản thường nhận 403 |
| 20 | Phân quyền | Freelancer mở `/jobs/new`; client mở `/profile`; mở `/admin/disputes` bằng tài khoản không phải admin | Không thao tác được (backend từ chối), không lộ dữ liệu |

## 3. Kiểm thử tự động (chạy trước khi nghiệm thu)

| Lệnh | Nội dung |
|---|---|
| `cd backend && npm test` | ~195 test: API, quyền, sổ cái cân bằng, outbox, thông báo, chat theo luồng, tranh chấp, đánh giá, pháp lý (cần Postgres đã nạp `db/schema.sql`) |
| `cd web && npm test` | Test thành phần, axe (khả năng truy cập), hàm tiện ích |
| `cd web && npm run e2e` | Smoke test giao diện với API giả |
| `cd web && npm run e2e:full` | **Toàn luồng với backend thật**: đăng ký → đăng việc → hồ sơ → tìm việc → báo giá → chat → nhận → nạp/nộp/duyệt → đánh giá → thông báo; đóng việc; tranh chấp do admin phân xử (cần backend đang chạy và đã `npm run seed`) |

CI chạy tất cả các lệnh trên (job `e2e-full` dựng Postgres, backend và seed).

## 4. Tiêu chí đạt / không đạt

**Đạt** khi: (a) 72 kịch bản ở mục 2 đều cho kết quả mong đợi; (b) các lệnh ở mục 3 đều xanh; (c) không có dòng nào chuyển tiền thật hay gửi email thật (kiểm tra log backend: chỉ có `mail.simulated`).

**Không đạt** nếu có một trong: mất dữ liệu; một người đọc/ghi được dữ liệu của người khác; sổ cái lệch; thao tác sai vai trò vẫn thành công; lỗi máy chủ 500 trong luồng chính.

## 5. Giới hạn đã biết của bản thử nghiệm

- Thanh toán và email là giả lập; không có nhà cung cấp thật.
- Chat không tự cập nhật theo thời gian thực: dùng nút "Làm mới". Thông báo cập nhật khi tải trang.
- Một việc chỉ nhận một báo giá (một hợp đồng).
- Tệp tải lên lưu trong CSDL (giả lập); chưa có quét mã độc và nhà cung cấp lưu trữ thật. KYC chưa thu giấy tờ thật (chờ quyết định pháp lý về dữ liệu CCCD).
- Nhắc milestone sắp đến hạn chạy khi đặt `DUE_REMINDER_INTERVAL_MINUTES` hoặc admin gọi `POST /admin/maintenance/due-reminders`.
- 19 cảnh báo `npm audit` mức vừa chỉ nằm trong công cụ phát triển (chuỗi `minimatch` của jest và Nest CLI), phụ thuộc production sạch; không sửa được nếu không nâng Nest CLI lên bản lớn mới.
- Văn bản Điều khoản/Bảo mật là bản nháp chưa được luật sư xác nhận.
