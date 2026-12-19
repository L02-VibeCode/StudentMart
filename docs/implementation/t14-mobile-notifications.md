# T14 — Mobile Notification

## Đã triển khai

- Màn hình thông báo trong vùng cần đăng nhập, dùng màu sắc và component của mobile hiện tại; có loading, empty, lỗi, retry, pull-to-refresh và tải thêm theo cursor.
- Repository gọi `GET /api/v1/notifications?limit=20&cursor=...` và `POST /api/v1/notifications/{id}/read` qua `auth.runPrivate`, không lưu cache qua tài khoản/epoch. UI chỉ đổi trạng thái đã đọc theo response xác nhận của server; lỗi giữ trạng thái cũ và cho retry.
- Hiển thị người gửi, tiêu đề tin đăng nếu contract có, ảnh an toàn HTTPS, thời gian và trạng thái đọc. Reference thiếu/sai định dạng không tạo điều hướng; thông báo vẫn có thể được đánh dấu đã đọc.
- Nút chuông trên trang khám phá mở màn hình notification. Đăng nhập tiếp tục intent sau xác thực và Back quay về nguồn đã mở màn hình. Logout/đổi account xóa model và dữ liệu notification trong bộ nhớ.
- Contract được đối chiếu theo T13 PR #167: danh sách cursor, unread count, đánh dấu một tin đã đọc và `NEW_MESSAGE`. PR T13 hiện chưa nằm trên `main`; chưa có backend integration/DB evidence từ nhánh này.

## Dependency và nghiệm thu còn chờ

- T11 PR #171 chưa nằm trên `main` và màn hình Conversation chưa có trong nhánh gốc. Reference conversation hợp lệ hiện được đánh dấu đã đọc rồi thông báo rằng hộp thư sẽ mở sau khi tích hợp T11. Cần nối callback với route Conversation và xác minh membership ở backend sau khi T11 sẵn sàng.
- Không sửa backend hoặc OpenAPI trong T14 vì API và migration đang được cung cấp bởi T13. Cần rebase/merge dependency theo quy trình sau khi T13 được review/merge, rồi kiểm tra API/PostgreSQL thật: quyền sở hữu thông báo, cursor, mark-read, session expiry và retry.
- Chưa xác nhận bố cục trên emulator/thiết bị trong thay đổi này. Unit tests/typecheck không thay thế kiểm tra vùng an toàn, cuộn, font scaling, Back và khả năng đọc trên điện thoại.
- Mobile chưa có lint script; không ghi nhận lint là đã chạy.

## Kiểm tra local

Các lệnh và kết quả thực tế cho commit này được ghi trong PR. Mobile hiện chưa có lint script.
