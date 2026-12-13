# Seed, chat và xác thực email trường

## Dữ liệu và cách chạy

Chạy `.\scripts\seed-data.ps1` từ root. Script dùng `backend/.env`, build và apply
migration TypeORM đang chờ rồi seed trong một transaction có advisory lock.
Không truncate, reset database hoặc ghi đè dữ liệu có sẵn. Chạy lại giữ ID, nội dung,
password hash, thời điểm tạo và trạng thái đọc hiện có. Chỉ chấp nhận database local,
NODE_ENV development/test. Không seed khi khởi động API.

| Loại | Số lượng | Ghi chú |
|---|---:|---|
| Tài khoản | 100 | Tất cả MEMBER, tên Việt Nam, trường và khu vực khác nhau |
| Xác thực trường | 50/100 | Dữ liệu tổng hợp được đánh dấu demo, không gửi OTP |
| Tin đăng | 500 | 350 SELL, 100 BUY, 50 EXCHANGE; 31–32 mỗi danh mục mặc định |
| Ảnh | 400 | Placeholder HTTPS từ placehold.co, không upload Cloudinary |
| Hội thoại | 200 | Hai thành viên khác nhau, liên kết tin và chủ tin thật |
| Tin nhắn | 1.200 | 6 tin/hội thoại, có hội thoại chưa đọc |

Email đăng nhập `student001@seed.studentmart.test` … `student100@seed.studentmart.test`.
001–050 đã xác thực demo, 051–100 chưa xác thực. Password ngẫu nhiên nằm trong
`.seed-data/credentials.json`, được Git ignore và không in vào log. Nếu mất file hoặc
đã đổi mật khẩu/email demo, seed dừng thay vì reset tài khoản. Không dùng bộ seed
trên production. Tài khoản, tin và ảnh có prefix ID `5eed`; nội dung/bio ghi dữ liệu mẫu.

Migration `1796697813811-AddSchoolEmailVerification.ts` chỉ thêm
SchoolEmailChallenge và cột xác thực Account. Chat dùng schema/migration đã có trên
main (`ConversationParticipant`, sequence và cursor); migration này không tạo lại
bảng chat. `up` không xóa dữ liệu; `down` có xóa bảng/cột xác thực, không dùng để reset seed.
Không sửa migration đã apply. `synchronize` và `migrationsRun` vẫn false.

## API hiện có

Prefix `/api/v1`. Các endpoint chat/xác thực yêu cầu Bearer session còn hiệu lực;
không yêu cầu nhãn xác thực trường để chat/đăng tin. Swagger `/api/docs` hiển thị
request body của endpoint mới. Không trả password hash, OTP/hash OTP hay email
trường đã xác thực trong DTO hồ sơ.

| Method/path | Input | Kết quả |
|---|---|---|
| GET `/listings` | `q`, `limit`, `cursor`, `type`, `categoryId`, `areaId`, `minPrice`, `maxPrice` tùy chọn | `items`, `nextCursor`; cursor có chữ ký gắn bộ lọc |
| GET `/listings/:id` | UUID | `listing` công khai của tin OPEN |
| POST `/conversations` | `{listingId}` | Mở hoặc dùng lại hội thoại; thành viên được lưu theo role |
| GET `/conversations` | `limit`, `cursor` tùy chọn | `items`, counterpart, tin cuối, unreadCount, nextCursor có chữ ký |
| GET `/conversations/:id/messages` | `limit`, `before` hoặc `after` sequence | Tin có sequence tăng dần, `nextCursor` |
| POST `/conversations/:id/messages` | `{text}` và header `Idempotency-Key` UUID | `message`; text 1–2000 ký tự |
| POST `/conversations/:id/read` | `{seq}` | `{ok:true}`; mốc đọc chỉ tiến tới sequence hợp lệ |
| GET `/accounts/me/school-verification/schools` | — | `items` chứa id/name/domains đã được allowlist |
| POST `/accounts/me/school-verification/request` | `{schoolId, email}` | expiresAt, retryAfter; không trả mã |
| POST `/accounts/me/school-verification/confirm` | `{code}` | `{ok:true}`; GET accounts/me để lấy nhãn mới |

GET trả 200, POST thành công trả 201. Lỗi dùng envelope hiện có. Chat ngoài thành
viên trả 404, gửi cùng clientId khác body trả 409, tối đa 30 tin/phút/người gửi trả
429. Không tự nhắn tin cho chính mình. Tin không OPEN không mở hội thoại mới.

OTP: domain so khớp chính xác theo JSON `SCHOOL_EMAIL_DOMAINS` trong env, không tin
cậy hậu tố `.edu.vn` hoặc subdomain tự động. Mã 6 chữ số ngẫu nhiên, HMAC bằng secret
server, 10 phút, tối đa 5 lần thử; resend >=60 giây, tối đa 5 lần/giờ/tài khoản.
Gửi lại thành công thay mã trước; SMTP lỗi rollback challenge mới. Một mã chỉ dùng
một lần; email trường được unique trong database. OTP sai/hết hạn/dùng lại trả
400 INVALID_OTP, email đã gắn tài khoản khác trả 409 EMAIL_ALREADY_VERIFIED.
Thiếu/lỗi SMTP trả 503; production bắt buộc TLS/STARTTLS. Không gửi/log OTP trong
seed. Không xác nhận quyền email bằng domain đăng nhập hoặc declaredSchool.

## Mobile và giới hạn

Khám phá có tìm kiếm; chi tiết tin có giá/ngân sách, danh mục, khu vực và ảnh.
Liên hệ sau login mở/reuse hội thoại. Nút Tin nhắn mở inbox, pull-to-refresh và
phân trang. Trong hội thoại, poll 5 giây khi app active, tải lịch sử cũ hơn, gửi
với clientId giữ nguyên khi lỗi mạng. Phiên thay đổi unmount màn hình và abort
request qua auth coordinator. Không lưu chat/token vào file hoặc log.

Cá nhân → Xác thực email trường có lựa chọn trường, email, gửi lại có đếm ngược,
nhập OTP và nhãn cập nhật từ server. Nhãn không bảo đảm danh tính, uy tín hay hàng.
Người dùng cung cấp SMTP qua backend/.env; không có Mailpit hoặc dịch vụ gửi demo
được tự bật. Chưa nghiệm thu gửi mail SMTP thật nếu chưa cấu hình và thử hộp thư.
Giao diện trang chủ/tìm kiếm/chi tiết mới từ remote dùng live adapters cho API
hiện có; lọc loại tin, danh mục, khu vực và khoảng giá/ngân sách trên server.
Thanh điều hướng mới mở hộp thư qua navigation context. Form OTP được gắn trong
giao diện xác thực mới, giữ các luồng quản lý tin/bản nháp và catalog admin của remote.
Chưa có WebSocket/push, attachment chat hoặc moderation.

## Kiểm chứng

`backend/tests/integration/school-verification.test.ts` dùng HTTP thật qua
Fastify/Nest và PostgreSQL local, mailer capture trong test. Test này kiểm tra
search/detail công khai và OTP allowlist, sai/hết hạn/quá số lần/dùng lại, SMTP lỗi
và trùng email trường. Bộ chat HTTP/PostgreSQL riêng trên main kiểm tra membership,
idempotency, unread, phân trang và rate limit. Test integration chưa chạy trong lần
ghép hiện tại. Các lệnh không thay thế test thao tác điện thoại hay delivery SMTP.

Bằng chứng kiểm tra local ngày 2026-12-13:

| Kiểm tra | Kết quả đã chạy |
|---|---|
| Backend typecheck/build | Pass |
| Backend unit | 11 files, 39 tests pass |
| Mobile typecheck | Pass |
| Mobile unit | 21 files, 167 tests pass (Node 24.15.0) |
| Expo Doctor | 20/20 checks pass |
| Expo export | Android and iOS bundles pass |
| PostgreSQL integration, migrations, seed | Chưa chạy |

Node hiện tại là 22.12.0, thấp hơn mức tối thiểu 22.13.0 trong manifest và bị Expo
cảnh báo; Doctor/export vẫn hoàn thành. Bản ghép lấy code từ `origin/main` và giữ
snapshot local ở nhánh `backup/local-snapshot-before-integration`. Chat dùng schema/API
remote; migration local chỉ dành cho xác thực trường. Chưa push hoặc merge.

SMTP thật chưa cấu hình/kiểm chứng; chưa thao tác trên điện thoại. Bộ kiểm thử OTP
dùng mailer capture, không chứng minh delivery tới hộp thư trường. Cấu hình transport
theo [Nodemailer SMTP](https://nodemailer.com/smtp/).
