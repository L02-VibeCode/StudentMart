# Tiến độ UI StudentMart

Cập nhật: **2026-12-07**. Mốc rà soát: main `c4871ea9`, đối chiếu source, các PR đã merge và ảnh thiết kế người dùng cung cấp.

Đây là trạng thái source và route, chưa phải nghiệm thu giao diện trên điện thoại hoặc xác nhận khớp ảnh từng pixel. Các ảnh lặp lại được tính một lần. Danh sách task bên dưới là kế hoạch trong file, **chưa tạo thêm GitHub issue**.

## 0. Trạng thái triển khai thực tế

- **Hoàn thành (code):** phần được mô tả đã có trên main, không có nghĩa toàn bộ tính năng end-to-end hoặc UI thiết bị đã nghiệm thu.
- **Đang làm / hoàn thiện dở:** đã có một phần, còn yêu cầu trong scope chưa đạt. Đây không phải xác nhận đang có agent chạy hoặc PR mở.
- **Chưa triển khai:** chưa có phần thực hiện đúng scope task; một nút hoặc màn unavailable không được tính là đã triển khai.

### Hoàn thành phần code đã giao

| Nội dung đã triển khai | Bằng chứng | Giới hạn cần giữ rõ |
|---|---|---|
| Home: layout, danh mục, card và bottom navigation | #149, PR #152 đã merge | Feed public vẫn unavailable; native/pixel parity chưa nghiệm thu. |
| Search Results: UI/model, query/chip, paging/race và giữ ngữ cảnh | #150, PR #153 đã merge | Chưa có API tìm kiếm thật; không tính là hoàn thành UI-07. |
| Filters: UI, catalog, chỉnh tạm/Reset/Back/Apply và validation VND | #151, PR #153 đã merge | Tích hợp lọc server và thao tác thiết bị còn pending. |
| Detail: UI/gallery/status/CTA và bảo vệ response cũ | #54, PR #153 đã merge | Chưa có public detail/profile/chat thật; không tính là hoàn thành UI-08/UI-09. |
| Chụp/chọn ảnh, tự upload, retry và xử lý quyền | #142, PR #147 đã merge | Nghiệm thu native đầy đủ vẫn cần bằng chứng; không phải task chỉnh layout Create/Edit. |
| Tạo/sửa/quản lý tin và bản nháp bền vững | #143/#144, PR #148 đã merge | Nghiệp vụ đã có code/test; layout Create/Edit/My Listings chưa đạt ảnh. |
| Làm mới UI Profile/Edit Profile nền | #154, PR #155 đã merge | Còn tinh chỉnh theo ảnh trong UI-05/UI-06. |
| Dropdown trường/khu vực và dữ liệu trường | #156, PR #157; #145, PR #158 đã merge | Không có nghĩa luồng xác thực email/OTP đã triển khai. |

### Đang làm / hoàn thiện dở

| Phần | Đã có | Còn lại |
|---|---|---|
| Profile — UI-05 | Giao diện mới, avatar, badge, settings, bottom bar. | Chỉnh bố cục identity/menu và các khối thông tin theo ảnh. |
| Edit Profile — UI-06 | Form/avatar/bottom bar và dropdown đã merge. | Đồng bộ bố cục, spacing, avatar và cách trình bày field với ảnh. |
| Bàn giao/kiểm thử — UI-24 | Có test, export, tài liệu và PR cho các phần đã merge. | Nghiệm thu phần live/API và thiết bị; tổng hợp lại khi các đợt mới hoàn thành. |

### Chưa triển khai trong phạm vi kế hoạch mới

- **UI-01–UI-04:** chỉnh lại bố cục My Listings/Create/Edit và thao tác ngay trên card theo ảnh. Nghiệp vụ nền đã có, phần redesign này chưa làm.
- **UI-07–UI-09:** nối public feed/search/detail/profile và liên hệ với API/policy thật.
- **UI-10–UI-13:** form email, OTP, thành công, lỗi và retry.
- **UI-14–UI-16:** Inbox, Conversation và tích hợp unread/push/account lifecycle.
- **UI-17–UI-19:** báo cáo, thông tin/chặn người dùng và danh sách bỏ chặn.
- **UI-20–UI-22:** trung tâm thông báo, tab/read state, empty state và mở tài nguyên.
- **UI-23:** chưa có bằng chứng nghiệm thu thiết bị cho bộ thiết kế này; không suy ra đạt từ unit/export.

Tại lần kiểm tra này **không có PR đang mở**. Các item #149/#150/#151/#54/#154/#156/#145 trên Project vẫn là **Review**; không tự đổi Done chỉ vì PR đã merge. Không có bằng chứng để ghi nhận đang phát triển API #48/#49 hoặc OTP/chat/report/notification center.

## 1. Đã có UI theo cấu trúc thiết kế

| Trang | UI đã có | Giới hạn hiện tại |
|---|---|---|
| **Home** | Header, tìm kiếm, tab loại tin, danh mục, card hai cột, thanh điều hướng dưới. | Feed công khai chưa có API nên chưa hiện tin thật như ảnh. Danh mục dùng dữ liệu thật, không cố định sáu tên mẫu. |
| **Search Results** | Ô tìm kiếm, bộ lọc, chip loại tin, tóm tắt filter, card hai cột và thanh điều hướng. | API tìm kiếm chưa triển khai; hiện thông báo chưa sẵn sàng. |
| **Filters** | Loại tin, danh mục, chọn khu vực, min/max, Đặt lại và Apply; tách thay đổi tạm với filter đã áp dụng. | Chưa nghiệm thu bàn phím/bố cục trên thiết bị thật. |
| **Listing Detail** | Header, gallery vuốt/chỉ báo ảnh, trạng thái, giá, mô tả, người đăng và CTA dưới màn hình. | API chi tiết công khai chưa có nên chưa hiển thị tin thật. Liên hệ/profile công khai còn phụ thuộc. |

**Home, Search và Detail không phải chưa có UI.** Chúng đã có component và được nối vào App, nhưng nguồn dữ liệu công khai vẫn đang trả trạng thái `unavailable`.

## 2. Đã có UI nhưng chưa đạt thiết kế, cần cải thiện

| Trang | Khác hoặc thiếu so với ảnh |
|---|---|
| **Create Listing — Đăng tin mới** | Đã có form, chọn/chụp ảnh và tự upload. Vẫn dùng layout form chung; header, tab loại tin, khoảng cách và bố cục chưa giống ảnh. **Nút Đăng tin nằm trong nội dung cuộn, chưa cố định dưới màn hình.** |
| **My Listings — Tin đăng của tôi** | Đã có danh sách và lọc trạng thái. Card đang xếp dọc; chưa có bố cục ảnh trái/thông tin phải và hàng nút **Chỉnh sửa / Đóng tin / Xóa tin** ngay trên mỗi card. Header và bottom navigation chưa như ảnh. |
| **Edit Listing — Chỉnh sửa tin** | Đã có form prefill, sửa ảnh và lưu. Layout vẫn giống form chung; **nút Lưu chưa cố định dưới màn hình**, header/spacing/chip chưa đồng nhất thiết kế. |
| **Profile — Cá nhân** | Đã có giao diện mới, avatar, trạng thái xác thực, các mục cài đặt và bottom bar. Các khối giới thiệu/email, thứ tự và cách bố trí chưa khớp ảnh trước đó. |
| **Edit Profile — Chỉnh sửa hồ sơ** | Đã có avatar, form và bottom bar. **Trường/khu vực đã được sửa thành dropdown qua PR #157.** Bố cục card, phần avatar và các trường bổ sung vẫn khác ảnh. |

Đang có **một màn xác thực email dạng thông báo “Tính năng đang được hoàn thiện”**. Đây chỉ là màn tạm, chưa phải luồng xác thực trong thiết kế.

## 3. Chưa có UI tương ứng với thiết kế

| Trang/trạng thái | Phần chưa có |
|---|---|
| **Nhập email trường** | Form email, bước 1/2, nút gửi mã và đổi email. |
| **Nhập OTP** | Ô mã sáu số, email che bớt, thời hạn mã, đếm ngược gửi lại và nút xác thực. |
| **Xác thực thành công** | Chưa có trang thành công riêng như ảnh. Chỉ có badge/trạng thái verified tối giản trong màn tạm. |
| **Các trạng thái lỗi xác thực** | UI email sai định dạng, miền chưa hỗ trợ, OTP sai, OTP hết hạn và retry tương ứng. |
| **Inbox — Tin nhắn** | Danh sách hội thoại, tìm kiếm, preview và badge chưa đọc. Nút Tin nhắn hiện chỉ báo chưa sẵn sàng. |
| **Conversation — Hội thoại** | Header người chat, thẻ tin liên quan, bubble tin nhắn, timestamp và thanh nhập/gửi. |
| **Báo cáo vi phạm** | Form chọn tin/tài khoản, lý do, mô tả và gửi báo cáo. |
| **Thông tin người dùng / Xác nhận chặn** | Trang người dùng và modal xác nhận chặn như ảnh. |
| **Thông báo — Tất cả** | Danh sách, nhóm thời gian, chưa đọc và đánh dấu tất cả đã đọc. |
| **Thông báo — Tin nhắn / Tin đăng / Tài khoản** | Các tab và danh sách lọc tương ứng. |
| **Thông báo — Trống** | Empty state chuông, nội dung và nút Khám phá ngay như ảnh. |

**Ưu tiên chỉnh UI đang có:** My Listings → Create/Edit Listing → Profile/Edit Profile. Email/OTP, chat, report/block và trung tâm thông báo cần xây UI mới; nút hoặc màn “chưa sẵn sàng” chưa được tính là đã có giao diện theo thiết kế.

## 4. Task nhỏ để triển khai

Mỗi task có trạng thái theo đúng phạm vi công việc, không theo trạng thái nghiệp vụ nền. Mã `UI-*` là mã nội bộ của file, không phải GitHub issue. Issue liên quan là nơi đối chiếu scope, không phải bằng chứng hoàn tất. Kiểm tra lại source trước khi thực hiện để tránh làm trùng. Các phần code đã hoàn thành trước kế hoạch được ghi tại mục 0, không tạo thêm task trùng.

### Đợt A — Chỉnh UI đã có

| Mã | Công việc / phạm vi | Tiêu chí hoàn thành chính | Phụ thuộc / liên quan | Trạng thái hiện tại |
|---|---|---|---|---|
| UI-01 | **My Listings:** header có nút +, card ảnh trái/thông tin phải, giá cam, badge, tab và bottom bar. | Đúng bố cục ảnh; dữ liệu/phân trang/loading/empty/error thật vẫn hoạt động. Giữ đủ trạng thái nghiệp vụ, kể cả Đã gỡ. | #130, #132; dùng API hiện có. | Chưa triển khai scope task này |
| UI-02 | **Thao tác trên card:** Chỉnh sửa, Đóng, Gỡ/Xóa và Hoàn tất theo quyền. | Confirm/hủy/lỗi rõ; refresh đúng card; đóng/gỡ không thành hoàn tất. “Xóa” theo ảnh phải dùng nghiệp vụ gỡ hiện có, không tự hard-delete. | UI-01; #131/#132. | Chưa triển khai scope task này |
| UI-03 | **Create Listing:** chỉnh header/tab/field/spacing, footer Đăng tin cố định. | Scroll/keyboard không che field hoặc nút; ba loại tin, camera, tự upload, draft và chống gửi trùng được giữ. | #127/#129; tái sử dụng form/model hiện có. | Chưa triển khai scope task này |
| UI-04 | **Edit Listing:** đồng bộ form với Create, footer Lưu cố định. | Prefill đúng; giữ validation, version conflict, draft và cảnh báo rời form; không tự mở quyền đổi loại tin. | UI-03; #130/#132. | Chưa triển khai scope task này |
| UI-05 | **Profile:** chỉnh identity, badge, vị trí, thứ tự menu và khoảng cách. | Gần ảnh tham chiếu; thông tin thật, không count/verify giả; mục chưa có chức năng có trạng thái rõ. | #154/#155; profile API hiện có. | Đang làm — UI nền đã merge, còn tinh chỉnh |
| UI-06 | **Edit Profile:** tinh chỉnh avatar, field/dropdown, privacy note và nút lưu. | Giữ dropdown #157, danh sách trường thật, bio và sửa avatar; lưu/lỗi/hủy không mất dữ liệu. | UI-05; #145/#157/#158. | Đang làm — dropdown xong, còn tinh chỉnh layout |

### Đợt B — Nối dữ liệu cho UI công khai đã có

| Mã | Công việc / phạm vi | Tiêu chí hoàn thành chính | Phụ thuộc / liên quan | Trạng thái hiện tại |
|---|---|---|---|---|
| UI-07 | **Nối Home/Search/Filter với API public thật.** | Đúng keyword/type/category/area/min/max; paging/refresh/race; BUY null và EXCHANGE không bị coi là giá 0. Không dùng tin mẫu. | API #48; UI #149/#150/#151. | Chưa triển khai scope task này |
| UI-08 | **Nối Detail và hồ sơ chủ tin công khai.** | Gallery/nội dung/trạng thái thật, private fields không lộ; not-found/removed an toàn; Back giữ ngữ cảnh. | API #49, public profile #107–#109; #54. | Chưa triển khai scope task này |
| UI-09 | **Liên hệ từ Detail qua login/return-to.** | Đọc lại tin và quyền trước khi mở hội thoại; không tự gửi tin; owner không tự chat với mình; xử lý chặn/hạn chế. | UI-08, UI-15; #61/#146. | Chưa triển khai scope task này |

### Đợt C — Xác thực email trường

| Mã | Công việc / phạm vi | Tiêu chí hoàn thành chính | Phụ thuộc / liên quan | Trạng thái hiện tại |
|---|---|---|---|---|
| UI-10 | **Form email trường:** bước 1/2, privacy note, Gửi mã/Để sau. | Validation field; chưa verify vẫn dùng được app; email xác thực không bị lộ công khai. | Contract/provider #41; UI #42. | Chưa triển khai scope task này |
| UI-11 | **Form OTP:** bước 2/2, sáu số, email mask, expiry/resend/change email. | Timer theo dữ liệu server, chặn gửi lặp, xử lý background; không hardcode OTP demo `123456` trong production. | UI-10; API challenge/verify/resend thật. | Chưa triển khai scope task này |
| UI-12 | **Thành công và đổi email.** | Chỉ hiện success/nhãn sau server ACK; hồ sơ cập nhật đúng; đổi email theo contract, không tự giữ verify cũ sai nguồn. | UI-11; #41/#42. | Chưa triển khai scope task này |
| UI-13 | **Lỗi và thử lại:** email sai/unsupported, OTP sai/hết hạn, mạng/rate limit. | Lỗi đúng field, giữ input phù hợp, retry/resend có cooldown và không xác thực giả. | UI-10–UI-12. | Chưa triển khai scope task này |

### Đợt D — Chat

| Mã | Công việc / phạm vi | Tiêu chí hoàn thành chính | Phụ thuộc / liên quan | Trạng thái hiện tại |
|---|---|---|---|---|
| UI-14 | **Inbox:** search, avatar/initials, tin liên quan, preview/time/unread. | Danh sách đúng account, paging/loading/empty/error; mở đúng hội thoại, không badge giả. | API #61/#62; mobile #63. | Chưa triển khai scope task này |
| UI-15 | **Conversation:** header, listing card, bubble/time, composer/send. | Lịch sử đúng thứ tự; chỉ xác nhận gửi sau ACK; pending/retry không trùng; block/quyền/trạng thái tin được kiểm tra. | UI-14; #61/#62/#63/#146. | Chưa triển khai scope task này |
| UI-16 | **Vòng đời chat:** unread, back/inbox refresh, logout/A→B, resume từ push. | Không lẫn message/cache tài khoản; mở từ push kiểm tra phiên và membership trước khi hiện nội dung. | UI-14/UI-15; #64–#67/#141. | Chưa triển khai scope task này |

### Đợt E — Báo cáo và chặn

| Mã | Công việc / phạm vi | Tiêu chí hoàn thành chính | Phụ thuộc / liên quan | Trạng thái hiện tại |
|---|---|---|---|---|
| UI-17 | **Báo cáo:** loại đối tượng, thông tin mục tiêu, lý do, mô tả/counter, Gửi. | ID mục tiêu thật, validation/loading/error; không báo gửi thành công trước ACK; không tự chặn khi report. | API #57; UI #59. | Chưa triển khai scope task này |
| UI-18 | **Thông tin người dùng và xác nhận chặn.** | Dùng public profile; modal đúng đối tượng, confirm/hủy, lỗi giữ trạng thái; backend xác nhận mới báo chặn. | #107/#109, #57/#59/#146. | Chưa triển khai scope task này |
| UI-19 | **Danh sách đã chặn / bỏ chặn.** | List đúng account; confirm/unblock/retry an toàn, cập nhật chat theo policy; không chỉ ẩn nút trên client. | UI-18 và API list/unblock cần có contract. | Chưa triển khai scope task này |

### Đợt F — Trung tâm thông báo

| Mã | Công việc / phạm vi | Tiêu chí hoàn thành chính | Phụ thuộc / liên quan | Trạng thái hiện tại |
|---|---|---|---|---|
| UI-20 | **Danh sách Tất cả:** nhóm thời gian, icon, nội dung, read/unread và count. | Paging/refresh/account scope; có nguồn dữ liệu thật, không suy count từ trang đầu hoặc tạo thông báo mẫu. | Cần chốt contract/API notification center; #64–#67 chỉ là các phần push liên quan. | Chưa triển khai scope task này |
| UI-21 | **Các tab Tin nhắn/Tin đăng/Tài khoản và đánh dấu đã đọc.** | Lọc/count/read-all theo scope contract; lỗi không báo đã lưu; không tạo event duyệt tin/đổi mật khẩu nếu nghiệp vụ chưa có. | UI-20; API filter/read/read-all. | Chưa triển khai scope task này |
| UI-22 | **Empty/loading/error và mở thông báo.** | Empty state đúng ảnh, Khám phá về Home; tap mở đúng tài nguyên sau kiểm tra quyền, xử lý tài nguyên mất/hết quyền. | UI-20/UI-21; #67 và route tài nguyên thật. | Chưa triển khai scope task này |

### Đợt G — Nghiệm thu chung

| Mã | Công việc / phạm vi | Tiêu chí hoàn thành chính | Phụ thuộc / liên quan | Trạng thái hiện tại |
|---|---|---|---|---|
| UI-23 | **Rà UI trên Android/iOS.** | So sánh screenshot từng trang; safe area, bàn phím, CTA, chữ lớn, contrast, VoiceOver/TalkBack, Back/gesture; ghi device/OS/build. | Chạy sau từng đợt, không đợi cuối toàn bộ. | Chưa triển khai nghiệm thu thiết bị |
| UI-24 | **Kiểm thử luồng và bàn giao.** | Typecheck/test/build phù hợp; có AC matrix, evidence và PR review. Phân biệt mock, HTTP/PostgreSQL, provider và native; dependency chưa có ghi pending. | #72/#73, kết quả từng đợt. | Đang làm — có evidence từng phần, chưa nghiệm thu đủ |

## 5. Quy tắc thực hiện và cập nhật

- Thứ tự ưu tiên UI: **UI-01 → UI-02 → UI-03 → UI-04 → UI-05 → UI-06**. API #48/#49 có thể làm song song để mở khóa đợt B. Các đợt C–F triển khai theo contract/dependency thật.
- Phân công FE làm screen/model/route; BE làm API/quyền/provider; QA đối chiếu thiết kế và chạy ca lỗi. Giao ownership shared component/navigation rõ để tránh ghi đè.
- Không đổi nghiệp vụ chỉ để giống ảnh: giữ ba loại tin, phân biệt đóng/gỡ/hoàn tất, khu vực chọn thủ công, verify tùy chọn và quyền backend.
- Không dùng dữ liệu mẫu, OTP demo, badge/count hoặc ACK giả để đánh dấu hoàn tất. Notification center không mặc nhiên đã có chỉ vì triển khai push.
- Sau mỗi task, cập nhật trạng thái, commit/PR, evidence và phần còn thiếu vào file này. Có code hoặc PR chưa đủ để tự chuyển Done; chờ người dùng review/approve, không tự merge.
- Với native dependency/config thay đổi: chạy Expo dependency check/Doctor/export. Không coi export hoặc unit test là bằng chứng thao tác trên thiết bị thật.
