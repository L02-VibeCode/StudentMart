# TASK-149 — Home theo thiết kế

Nhánh `feat/149-home-ui` từ `origin/main` tại `3e03ecde`. Nguồn thiết kế là ảnh “03 - Home” người dùng cung cấp trong hội thoại. Phạm vi Home; không triển khai thay #48 (API feed), #49/#54 (chi tiết), #150/#151 (Search/Filter), chat hoặc push.

## Kết quả và giới hạn

Đã thay shell Home bằng header StudentMart màu cam, chuông, search, ba tab loại tin (mặc định SELL), danh mục ba cột, vùng tin mới với card dùng chung và thanh điều hướng năm mục. Grid tin hai cột chuyển một cột trên màn hình hẹp/chữ lớn để hỗ trợ đọc. Icon được dựng bằng React Native primitives, không thêm thư viện/router hoặc thay native dependency.

Runtime dùng API catalog đã có. Public feed vẫn trả trạng thái “Tin đăng mới chưa sẵn sàng” vì #48 chưa có API. Không đưa các tin Java/tai nghe, số tiền, tên người đăng trong ảnh vào production để giả feed chạy thật. `HomeRepository.feed` là port nội bộ, không phải một hợp đồng HTTP tự tạo.

## Ma trận nghiệm thu

| AC | Bằng chứng | Đánh giá |
|---|---|---|
| Header cam, chuông, search, tab mặc định Tin bán | `HomeScreen` render thật trong nhánh browse của App; model mặc định SELL | Đạt phần source/model; chưa đối chiếu thiết bị |
| Danh mục ba cột, tin hai cột, ảnh bìa/title/amount, mở đúng id | `HomeScreen` + `PublicListingCard`, onListing nối navigation.openListing; fallback ảnh lỗi/thiếu | Đạt component/port; chưa có live feed hoặc detail #49/#54 |
| Card chung cho ba loại, không giả null thành0đ | `listingAmount`: SELL price, BUY budget hoặc Chưa nêu ngân sách, EXCHANGE wanted | Unit PASS; Search #150 sẽ tái sử dụng component sau |
| Feed mới nhất/pagination/refresh/type filter | Generation guard, dedupe id, giữ card khi refresh lỗi, retry/load-more và test fixture port | Đạt model; API/live newest/cursor/visibility còn pending #48 |
| Search/category giữ query/type/categoryId | HomeSearchIntent, route home-search, query lưu trong model, App render màn handoff thông báo chưa sẵn sàng | Đạt handoff; chưa có Search Results thật #150 |
| Không thay catalog16danh mục/10khuvực | Repository GET catalog hiện có; sáu shortcut theo code hiện hữu + Xem tất cả; không sửa seed/schema | Đạt source/fixture; không gọi API thật trong QA này |
| Bottom bar giữ create/profile/auth/draft/camera | App nối onCreate/onProfile vào navigation.request hiện có; category/Home scroll về đầu | Review source + unit nav PASS; native chưa chạy |
| Bell/inbox không nút im lặng hoặc badge giả | Alert thông báo chức năng chưa sẵn sàng, không tạo unread/chat/push giả | Đạt phần unavailable UI; module thật còn dependency |
| Loading/empty/error/retry/ảnh fallback | Catalog/error/retry, unavailable feed, refresh lỗi giữ card, paging retry, image onError | Review source + model tests PASS; native chưa chạy |
| Safe area/keyboard/font scaling/screen reader | SafeAreaView/KeyboardAvoidingView, vùng chạm, label/selected state, column thích ứng | Review source; chưa nghiệm thu TalkBack/VoiceOver hoặc pixel parity |

Sáu shortcut đang chọn các danh mục riêng theo code `PHONES_TABLETS`, `BOOKS`, `HOME_APPLIANCES`, `ROOM_FURNITURE`, `CLOTHING_ACCESSORIES`, `OTHER_STUDENT_GOODS`. Đây là lựa chọn trình bày cần review trong PR, không gộp hoặc đổi tên dữ liệu catalog. Danh mục thiếu không được tự tạo; danh sách đầy đủ vẫn lấy từ server.

## Review nguồn và kiểm thử độc lập

QA đã kiểm tra actual render trong `App.tsx`, không chỉ import component:
- Route mặc định render `HomeScreen`; create/profile vẫn gọi auth boundary cũ, không tự cấp quyền.
- Route `home-search` nhận ngữ cảnh đã whitelist; màn handoff không giả kết quả tìm kiếm. Cancel login quay lại ngữ cảnh Search, login rồi đăng tin dùng return intent hiện có.
- `PublicListingCard` là component dùng lại được, nhưng chưa tuyên bố Search chưa triển khai đã dùng component.
- Public detail và chat vẫn đi qua boundary chưa sẵn sàng; không dùng endpoint riêng `/me/listings` làm public feed.

`mobile/tests/unit/home-acceptance.test.ts` có bảy ca nghiệm thu:
1. Response tab cũ trả trễ không ghi đè loại tin mới.
2. Pagination không trùng, không gửi load-more song song, không trộn trang cũ sau refresh.
3. Lỗi trang tiếp theo giữ card/cursor đã có và hỗ trợ retry.
4. Giữ đủ16danhmục; sáu shortcut chỉ tham chiếu danh mục hiện hữu.
5. SELL/BUY null/EXCHANGE hiển thị đúng nghĩa.
6. Repository chỉ gọi route catalog đã triển khai; feed unavailable không phát request đến API chưa tồn tại.
7. Catalog malformed/UUID sai/code rỗng/name rỗng/ID trùng/code trùng bị từ chối thay vì render shortcut mơ hồ.

`home-navigation.test.ts` bổ sung ba ca: cancel/login return intent, từ chối semantic intent sai và bỏ callback/token ngoài whitelist, refresh giữ card/query và retry sau lỗi.

Các ca trên dùng fixture/transport `Response` giả lập và auth/storage adapter. Đây là unit/port evidence; không phải HTTP/PostgreSQL hoặc dữ liệu thiết bị thật.

## Lệnh và kết quả thực thi

Từ root worktree, PowerShell:

```powershell
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd --filter studentmart-backend build
pnpm.cmd --filter studentmart-mobile exec vitest run tests/unit/home-acceptance.test.ts
```

| Kiểm tra | Kết quả |
|---|---|
| Frozen-lockfile install | Root xác nhận PASS |
| Typecheck backend/mobile sau source cuối | PASS |
| Contract tests | 119 PASS |
| Backend unit | 31 PASS |
| Mobile unit, gồm Home acceptance/navigation và các regression auth/draft cũ | 137 PASS, 17 files |
| Tổng contract/unit | **287 PASS** |
| Focused Home acceptance | **7/7 PASS**, nằm trong tổng137mobile |
| Backend build | PASS |
| HTTP/PostgreSQL mới cho Home | Không chạy: #48/#49 chưa có API, ticket không đổi backend/schema |
| Export Android/iOS | FE xác nhận PASS: Android697/iOS699modules |
| Expo Doctor | FE xác nhận19/20; chưa PASS toàn bộ |
| Expo dependency check | FE xác nhận FAIL do ba lệch patch nền |
| Thiết bị/emulator Android/iOS | Chưa chạy; không có adb trong môi trường QA |

Ba lệch phiên bản nền: Expo58.0.25 so với khuyến nghị~58.1.1; expo-crypto58.0.8/~58.0.9; expo-file-system58.0.13/~58.0.16. Không thêm/nâng dependency trong ticket. Export không thay bằng chứng UI hoặc thiết bị. Không có GitHub Actions được track theo quy định repository; đây là kiểm tra local.

Không apply/reset/revert migration, không thay schema, không gọi provider ảnh hoặc tạo dữ liệu production trong QA này.

## Checklist thiết bị và tích hợp còn pending

- [ ] Android/iOS: đối chiếu ảnh Home, header/category/grid/bottom bar, ảnh fallback.
- [ ] Search submit/Back giữ query và loại tin; category giữ đúng id; Search/Filter kết quả thật sau #150/#151.
- [ ] Đăng tin → login nếu cần → composer thật; hồ sơ/Tin của tôi; kiểm tra draft và camera/autoupload không hồi quy trên thiết bị.
- [ ] Keyboard/safe area, font scaling, TalkBack/VoiceOver, vùng chạm, contrast.
- [ ] Feed mới nhất/pagination/refresh/type/category filtering/live detail với API #48/#49; không dùng fixture làm bằng chứng này.
- [ ] Bell/inbox thực tế sau module chat/push, không badge hoặc kết quả thành công giả.

## Đánh giá bàn giao

Phần Home độc lập và các guard/model/route đã có source và unit evidence để review. **Chưa đủ điều kiện nghiệm thu toàn bộ #149** vì live feed, Search Results/Detail và thiết bị thật còn dependency/bằng chứng thiếu. PR chờ người dùng review/approve; không tự merge, chuyển Done hoặc đóng issue. Review code không đồng nghĩa toàn bộ AC đã đạt.
