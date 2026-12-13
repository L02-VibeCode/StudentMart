# StudentMart Mobile

## Seed demo, tin nhắn và email trường

Chạy `.\scripts\seed-data.ps1` từ repository root để thêm 100 user, 500 tin,
200 hội thoại và 1.200 tin nhắn. Thông tin đăng nhập local nằm trong
`.seed-data/credentials.json` (Git ignore). 001–050 đã xác thực demo, 051–100 chưa
xác thực; email dạng `student001@seed.studentmart.test`.

Khám phá dùng API tin công khai thật, có tìm kiếm. Mở tin → Liên hệ người đăng để
chat; nút Tin nhắn mở hộp thư. Hội thoại poll mỗi 5 giây khi app active, hỗ trợ tải
lịch sử, unread và retry gửi cùng clientId. Logout/đổi phiên rời màn hình chat.
Cá nhân → Xác thực email trường nhận OTP qua SMTP; cấu hình SMTP và allowlist domain
trong backend/.env, khởi động lại backend trước khi thử. Nhãn demo không chứng minh
đã gửi email thật. Xem [hướng dẫn và giới hạn](../docs/implementation/seed-chat-verification.md).

## Đăng tin ba loại — #127/#129

Nút **Đăng tin** trên màn hình khám phá hiện đi qua xác minh phiên tới form **Bán / Tìm mua / Trao đổi**, dùng API catalog thật và component ảnh của #124. Bán/Trao đổi cần ảnh đã upload; Tìm mua có thể không có ảnh hoặc ngân sách. Danh mục/khu vực chưa có dữ liệu được duyệt sẽ hiện thông báo và không cho gửi, không dùng danh sách mẫu. Có thể giữ nội dung trong bộ nhớ khi rời form/quay lại trong phiên; persistence sau kill/restart app thuộc TASK-23 #24, chưa triển khai ở đây.

Sau khi server xác nhận lưu, app chuyển tới **Tin đã lưu của bạn**, tải lại bằng API riêng của chủ tin. Trang này không thay thế tìm kiếm, Tin của tôi, chỉnh sửa hay chat của các task sau. Lỗi lưu giữ dữ liệu; kết quả chưa rõ sẽ khóa nội dung và đối chiếu cùng `Idempotency-Key`, không tạo key mới tự động. `expo-crypto` sinh UUID; không lưu token trong draft. Logout/đổi phiên xóa draft và bỏ phản hồi cũ.

Kiểm tra trên thiết bị: login (kể cả chưa verify) → Đăng tin → chọn loại/danh mục/khu vực → nhập dữ liệu/tải ảnh nếu cần → Đăng tin → chỉ sau xác nhận server mới thấy trang tin đã lưu. Thử mất mạng sau gửi rồi đối chiếu/thử lại; kiểm tra Back, quay lại từ picker, font scaling/keyboard và chuyển A → B. Typecheck/unit/export không thay nghiệm thu trên điện thoại. Development build cần build lại sau thêm native dependency `expo-crypto`; Expo Go cần bản tương thích SDK58 và reload Metro.

**Kiến trúc:** Three-Layer theo feature, MVVM nhẹ cho UI React Native + Expo.

Ứng dụng dùng Expo SDK 58, React 19.3, React Native 0.88.1 và TypeScript 6. Yêu cầu Node.js 22.13+ (nhánh 22.x), 24.3+ (nhánh 24.x), hoặc 26+.

## Chạy cục bộ

Trên Windows, chạy `.\scripts\run.ps1 --frontend` từ repository root. Nếu Node trên PATH quá cũ, script tự dùng Node tương thích tại `C:\Program Files\nodejs`; PATH ban đầu được khôi phục khi dừng script. Các lệnh `pnpm` chạy trực tiếp vẫn dùng Node của terminal; kiểm tra `node --version` hoặc chọn Node 24.3+ bằng trình quản lý Node trước khi chạy.

Từ repository root: `pnpm run setup`, sau đó `pnpm run dev`. Hoặc chạy riêng trong `mobile/`: `pnpm install --frozen-lockfile` và `pnpm start`.

Khi chạy dev qua LAN và không đặt `EXPO_PUBLIC_API_URL`, app lấy host từ `expo-constants` (`Constants.expoConfig.hostUri`) rồi dùng cổng 3000. Vì vậy điện thoại quét QR của Metro trên `192.168.1.53:8081` sẽ gọi `http://192.168.1.53:3000`, thay vì localhost của điện thoại. IP thay đổi theo mạng; không hardcode IP máy vào source.

Nếu backend ở máy/cổng khác, dùng Expo tunnel hoặc build release, copy `.env.example` thành `.env` và đặt `EXPO_PUBLIC_API_URL` là origin API không có `/api/v1`. Ví dụ trên điện thoại: `http://192.168.1.53:3000` (thay bằng IPv4 hiện tại của máy chạy backend); release dùng origin HTTPS thật. Giá trị env không rỗng được ưu tiên hơn auto-detect. Android Emulator dùng `http://10.0.2.2:3000`; iOS Simulator dùng `http://localhost:3000`. Expo tunnel chỉ chuyển tiếp Metro, không chuyển tiếp backend. Khởi động lại Expo/reload app sau khi đổi env. Chỉ đặt cấu hình public trong biến `EXPO_PUBLIC_*`.

App khởi động xác nhận credential đã lưu bằng `GET /api/v1/accounts/me`, hiển thị trạng thái kiểm tra và không nhấp nháy login. Sau đó mở khu vực khám phá công khai. Các nút Cá nhân/Đăng tin/Liên hệ yêu cầu phiên đã xác minh; khách được đưa tới login với intent ngữ nghĩa, có thể Hủy để về đúng ngữ cảnh. Đăng ký vẫn chỉ gửi `{email,password,displayName}`, thành công chuyển login, không cấp phiên hoặc verify. Đăng nhập lưu credential rồi nạp đúng danh tính; sai thông tin/lỗi mạng giữ form, chặn submit đồng thời và có cooldown Retry-After.

**Giới hạn domain hiện tại:** API tin đăng/tìm kiếm/chi tiết/chat của #5/#7/#23 chưa được triển khai. Màn hình khám phá có trạng thái chưa tải được tin; gateway mặc định fail closed, không có dữ liệu demo hoặc endpoint giả. Các port nội bộ ListingGateway/return-to intent và test fixture không phải bằng chứng đã tích hợp API domain. Chi tiết AC đã đạt/chưa đạt: [TASK-16.04 #92/#93/#94](../docs/implementation/task-16-04-session-guards.md).

Giao diện dùng React Native primitives và system font, `react-native-safe-area-context` xử lý safe area; `expo-constants` lấy Metro host. Credential dùng `expo-secure-store` ~58.0.3 với plugin trong app.json; Android/iOS dùng `WHEN_UNLOCKED_THIS_DEVICE_ONLY` khi nền tảng hỗ trợ. Các dependency được chọn theo SDK qua `pnpm --filter studentmart-mobile exec expo install expo-constants react-native-safe-area-context expo-secure-store --pnpm`, đã nằm trong manifest/lockfile. Không cần cài riêng khi clone, chỉ `pnpm install --frozen-lockfile`. Với development build cũ, build lại native sau khi thêm SecureStore; Expo Go phải tương thích SDK58. Chưa thêm router/UI kit.

SecureStore lưu một record ở key `studentmart.auth.session.v1`, chỉ gồm `{token,expiresAt,accountId}`. Không dùng AsyncStorage cho credential hoặc lưu password/toàn bộ hồ sơ. Chỉ mở Cá nhân khi `/me` trả đúng ID của phiên, không tin dữ liệu local. Khi ghi SecureStore lỗi, app không công bố đã đăng nhập, thử xóa record và thu hồi token mới. Nếu đọc/xóa record lỗi, app khóa dữ liệu cá nhân và cho thử lại. Lỗi mạng/5xx giữ credential để xác nhận lại, 401/hết hạn xóa phiên; 403 hiển thị bị hạn chế, không tự cấp quyền.

Khi app có phiên trở về foreground, `AppState` buộc xác minh lại; form khách không bị reset chỉ vì autofill/background. `runPrivate` chụp epoch/account, đọc lại me và truyền AbortSignal; thay phiên sẽ abort request cũ và bỏ response đến muộn. 401 loại credential, 403 từ me chuyển trạng thái restricted nhưng giữ credential, 403 của riêng tài nguyên chỉ chặn hành động đó. Policy thực sự vẫn do backend quyết định. Trạng thái kiểm tra/quyền của listing không được mang sang epoch hoặc người dùng mới.

Return intent chỉ cho phép contactListing + UUID, createListing và openPrivateProfile; không nhận URL, token, role, accountId hoặc callback từ input. Sau login phải đọc lại tài nguyên và kiểm tra quyền server trước khi điều hướng. Hủy/Back xóa intent, không tự gửi tin hoặc đăng bài. Trên Android dùng [BackHandler](https://reactnative.dev/docs/backhandler); foreground dùng [AppState](https://reactnative.dev/docs/appstate). Việc nối cổng quyền vào API tin/chat thật còn pending các task domain.

Màn hình **Cá nhân** tải mới hồ sơ từ `GET /api/v1/accounts/me` qua repository → profile model → ViewModel hook. Hiển thị tên, email, avatar, trường tự khai, khu vực, giới thiệu và trạng thái xác thực theo response; trường trống dùng nội dung thay thế, avatar thiếu/tải lỗi dùng chữ viết tắt. Có loading, lỗi, Thử lại và Tải lại hồ sơ. Chưa xác thực dùng nhãn trung tính và giải thích xác thực là tùy chọn. Không hiển thị số liệu tin đăng khi chưa có nguồn thật.

Profile model chỉ giữ dữ liệu trong bộ nhớ cho tài khoản/epoch hiện tại, xóa khi rời màn hình hoặc thay phiên và không nhận kết quả trễ của tài khoản trước. Repository tận dụng lần xác nhận danh tính mới của `auth.runPrivate`, không đọc credential trực tiếp và không phát hai request `/me` giống nhau. Hai điểm điều hướng **Chỉnh sửa hồ sơ** và **Xác thực email trường** hiện dẫn tới thông báo chức năng chưa sẵn sàng, có nút quay về hồ sơ; không giả lập lưu hồ sơ hoặc gửi OTP. Avatar/media, danh mục trường/khu vực và verify thật chờ module cung cấp nguồn, nên API hiện trả null/UNVERIFIED đúng contract.

**Đăng xuất** yêu cầu xác nhận, dọn danh tính và credential trước khi đăng nhập tài khoản khác. Nếu máy chủ chưa xác nhận thu hồi, app thông báo đúng giới hạn này. Epoch và hàng đợi ghi SecureStore ngăn response/ghi phiên cũ làm xuất hiện dữ liệu tài khoản trước.

`pnpm run typecheck` kiểm tra TypeScript; `pnpm test` trong mobile chạy Vitest cho validation, state đăng ký, HTTP adapter và API origin. Từ root, `pnpm test` chạy cả contract/BE/FE; `pnpm --filter studentmart-backend test:integration` kiểm tra client mobile qua HTTP thật tới PostgreSQL (dùng email UUID và cleanup). Xem [ma trận nghiệm thu #86/#87/#88](../docs/implementation/task-16-02-audit.md).

`pnpm run android` mở Android; `pnpm run ios` yêu cầu macOS cho simulator. Dùng Expo Go tương thích SDK 58 từ [expo.dev/go](https://expo.dev/go) hoặc development build; development build cũ cần build lại sau khi nâng SDK. Web chưa được cấu hình trong starter mobile.

### Kiểm tra điện thoại sau khi quét QR

Nếu Expo Go trên iPhone báo chưa đăng nhập Expo CLI hoặc hai tài khoản khác nhau,
xem [cách đồng bộ đăng nhập Expo Go/CLI](../README.md#sự-cố-expo-go-trên-iphone-yêu-cầu-đăng-nhập).
Đăng nhập cùng tài khoản Expo trên điện thoại và máy tính, kiểm tra bằng
`pnpm --filter studentmart-mobile exec expo whoami` từ repository root rồi bấm
**Try Again**. Tài khoản Expo khác với tài khoản StudentMart trong bộ seed.

1. Máy tính và điện thoại cùng mạng LAN/Wi-Fi (máy tính có thể dùng Ethernet cùng router). Chạy cả backend và Expo bằng `.\scripts\run.ps1` từ root.
2. Trên trình duyệt điện thoại mở `http://<IPv4-máy-tính>:3000/health`. Phải thấy `{"status":"ok"}`. Có thể mở `/api/docs` để thử API. Nếu không mở được: kiểm tra backend đang chạy và bind `0.0.0.0`, quyền Windows Firewall cho Node/cổng 3000 trên mạng Private, quyền Local Network của Expo Go trên iOS, guest Wi-Fi/AP isolation/VPN. Backend CORS không khắc phục được IP sai hoặc mạng bị chặn trong app native.
3. Reload Expo Go. Nếu vẫn thấy màn hình cũ, dừng Metro rồi chạy `pnpm --filter studentmart-mobile exec expo start --lan --clear` và quét QR mới. Nếu có env cũ `localhost:3000`, xóa giá trị để auto-detect LAN hoặc thay bằng IP máy.
4. Sau bước kiểm tra phiên, app mở **Khám phá StudentMart**; chọn **Đăng nhập/Cá nhân** hoặc **Đăng ký ngay** trong login để tạo tài khoản. Nếu có credential nhưng chưa xác minh, không mở dữ liệu Cá nhân; có thể tiếp tục khám phá công khai mà không tự được cấp quyền. Trong bản dev, mở **Kiểm tra kết nối (dev)** ở cuối form login/register để xem API origin đang dùng và kiểm tra `/health`.
5. Thử email mới, mật khẩu khớp → tạo thành công rồi chuyển đăng nhập; thử email cũ → lỗi email; sai confirm → không gửi; bấm nhanh hai lần khi đang tạo → một request. Không nhập mật khẩu dùng cho dịch vụ khác khi thử local.
6. Đăng nhập với email/mật khẩu đã tạo → màn hình Cá nhân phải hiện đúng tên/email; tài khoản chưa verify vẫn đăng nhập. Sai mật khẩu → lỗi chung, không vào Cá nhân. Bấm nhanh nhiều lần → một request khi đang xử lý. Dùng Đăng xuất để thử B và xác nhận không còn danh tính A. Đóng/mở app để kiểm tra SecureStore và `/me` trên hệ điều hành thực tế.

Ma trận nghiệm thu đăng nhập và giới hạn kiểm thử native: [TASK-16.03 #89/#90/#91](../docs/implementation/task-16-03-login.md). Typecheck/export và adapter giả không thay thế kiểm tra đọc/ghi SecureStore, keyboard, safe area trên thiết bị thật.

Với #92: thử mở lại app, foreground sau khi phiên bị revoke/expire hoặc tài khoản bị hạn chế; không thấy dữ liệu riêng trước khi xác minh. Kiểm tra Cá nhân → login → đúng tài khoản, Hủy login → về công khai, Back Android và chuyển A → B. Contact/đăng tin thật chưa thể nghiệm thu đến khi có API domain, không coi test fixture là dữ liệu thật.

Từ root, chạy `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run.ps1 --frontend` để mở Expo. Nếu Metro còn cache của SDK cũ, chạy `pnpm --filter studentmart-mobile exec expo start --clear`.

## Đặt code ở đâu?

| Vị trí | Trách nhiệm |
|---|---|
| src/features/<feature>/presentation/ | Screen, component và hook useXxxViewModel; state/action giao diện |
| src/features/<feature>/business/ | Model, service và rule client; điều phối dữ liệu, không import JSX/navigation |
| src/features/<feature>/data/ | API, repository, DTO mapping và persistence riêng của feature |
| src/business/workflows/ | Phối hợp nhiều feature: logout/đổi account, mở notification |
| src/shared/presentation/ | UI dùng chung và theme |
| src/shared/data/ | HTTP, storage theo account, media và catalog adapter |
| src/shared/config/ | Cấu hình public của app |
| src/bootstrap/ | Ghép dependency/provider |
| src/navigation/ | Điều hướng và wrapper route theo router sẽ chọn |
| tests/unit/, tests/integration/ | Kiểm tra rule/ViewModel và luồng client khi có mã |

Feature hiện có: auth, listings, chat, notifications, profile, moderation.

Luồng gọi: **Screen → hook ViewModel → business service → data repository → API/local storage**. Data không import Screen/ViewModel; Screen không gọi HTTP hoặc đọc storage trực tiếp.

Hook là cách tổ chức state UI, không tự giữ dữ liệu qua app bị kill. Nháp và pending message cần persistence phân vùng theo tài khoản. Verify tùy chọn; từ chối push vẫn dùng inbox; backend mới quyết định quyền cuối cùng.

Mỗi thư mục lá có .gitkeep để giữ khung trong Git; bỏ khi đã có code thật. Các .ts/.tsx trong tài liệu mẫu là tên file sẽ viết sau, không phải implementation sẵn có. Mobile dùng pnpm workspace với lockfile chung ở repository root; router chưa được chọn. Không dùng khóa server trong cấu hình public.

Logout #95/#96/#97: see [acceptance evidence and device checklist](../docs/implementation/task-16-05-logout.md). Local cleanup completes without waiting for server revocation; the app returns to public browsing. Private cache/realtime/push consumers must register account-scoped cleanup resources. Provider and native-device checks remain pending as documented.

## Profile editing and avatar (#101/#104)

The edit screen prefills the real current profile. Save sends only changed whitelisted fields; Unicode length limits match the contract. Lookup choices come from server catalog endpoints (an empty approved catalog stays empty). Failed saves retain the draft; unchanged/invalid/busy forms cannot save. Back asks before discarding unsaved text or a selected image. Foreground identity revalidation preserves a same-account draft while rejecting invalid sessions.

Avatar selection uses `expo-image-picker ~58.0.10`, installed with `pnpm --filter studentmart-mobile exec expo install expo-image-picker`. Avatar uses only the system photo library. Listing photos additionally support camera capture; the config plugin enables camera permission and keeps microphone permission disabled. Native builds must be rebuilt after plugin/dependency changes. Cancel keeps the existing avatar. A selected JPEG/PNG/WebP up to 5 MiB is uploaded as multipart `file` only after explicit confirmation; loading is indeterminate, not a fabricated percentage. Failed upload/delete preserves the existing avatar and supports retry. The server owns final content validation and Cloudinary credentials; none are shipped in the mobile app.

Tests use injected picker/repository adapters and do not replace native permission/cancel/file/upload/Back checks on Android/iOS. Expo Doctor and bundle export validate configuration/buildability only. Provider end-to-end requires the backend Cloudinary configuration.

Avatar troubleshooting: after picking a new photo, use the dedicated upload button; Save changes only saves profile text. The screen previews the pending selection. Safe errors distinguish the 5 MiB limit, unsupported/invalid image, unavailable storage service, and network timeout without displaying provider internals. Missing picker MIME metadata can be inferred from a supported JPEG/PNG/WebP file extension; HEIC is not relabeled as JPEG. The backend remains authoritative for actual image content.

### SDK 58 avatar transport fix

Expo SDK 58 installs `expo/fetch` as the default global fetch unless explicitly configured otherwise. Its multipart encoder rejects the legacy plain `{uri,name,type}` object, even if TypeScript casts it to Blob. Avatar production wiring now explicitly pairs `expo/fetch` with an actual `File` from `expo-file-system ~58.0.13`, matching [Expo FileSystem upload guidance](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/#uploading-files-using-expofetch). It validates local file existence/size before upload, sends the file bytes without base64, and lets Expo generate the multipart boundary.

Errors now distinguish a missing local image (choose again), an immediate transport failure, and a real 30-second deadline. A deadline does not prove server-side rollback; reopen the profile before deciding whether retry is needed. After updating dependencies, rebuild existing custom development clients; Expo Go must support SDK 58. Native phone verification is still required.

## Ảnh tin đăng — TASK-04.02 (#124/#126)

Sau đăng nhập: **Cá nhân → Chuẩn bị ảnh tin đăng**. Đây là điểm dùng thật cho component ảnh; chưa tạo hoặc đăng tin (#127) và chưa sửa tin (#130). Chọn tối đa 8 ảnh từ thư viện hoặc chụp từng ảnh bằng camera, JPEG/PNG/WebP, tối đa 10 MiB/ảnh, 24 megapixel và mỗi chiều không quá 12000px. Xem preview, đổi thứ tự (ảnh đầu là ảnh bìa), tải từng ảnh, xóa hoặc thử lại. Ảnh lỗi được giữ trên thiết bị; ảnh đã tải chỉ được xóa khỏi danh sách sau khi server xác nhận. Có loading thực, không giả tiến độ phần trăm.

`ListingMediaPicker` là component tái sử dụng cho composer/editor sau này. `createListingMediaModel` quản lý `local/uploading/confirmed/error`; `confirmedIds()` chỉ cung cấp ID media được server xác nhận và chưa hết hạn. Cả hai loại tin Bán/Trao đổi sẽ kiểm tra tối thiểu 1 ảnh ở ticket tạo tin, không áp dụng điều kiện đó cho trình chuẩn bị ảnh độc lập. Repository gọi POST `/api/v1/listing-media` và DELETE `/api/v1/listing-media/{id}` qua auth boundary. Native upload dùng `expo-file-system File` + `expo/fetch`, không object URI giả Blob.

Chưa gắn tin: media server hết hạn sau 24 giờ; retry upload chưa rõ kết quả có thể tạo media mới, bản bỏ dở do server cleanup theo policy. Client không báo đã đăng tin hay đã gắn ảnh. Thứ tự và file đang chọn hiện chỉ nằm trong memory; persistence bản nháp thuộc TASK-23. Logout/đổi tài khoản xóa trạng thái riêng và bỏ qua phản hồi cũ; không xóa hàng loạt ảnh cloud hoặc ảnh đã gắn tin. Các mutation gắn/thay ảnh nguyên tử với Listing thuộc #127/#130, không giả đã tích hợp ở component này.

Kiểm tra local: `pnpm.cmd --filter studentmart-mobile typecheck`, `pnpm.cmd --filter studentmart-mobile test`, `pnpm.cmd --filter studentmart-mobile exec expo install --check`, export Android/iOS. Chưa xác minh trực tiếp picker/quyền/safe area/screen reader trên thiết bị. Thiết kế tham chiếu: `design/Pasted 2026-11-13 at 12.51.05 PM.png` (phần ảnh trong composer/editor); ngôn ngữ màu cam, card và khoảng cách giữ theo app hiện tại. Màn hình chuẩn bị ảnh bổ sung các trạng thái lỗi/loading/expiry chưa có trong ảnh thiết kế.

## Category and area selection

The listing composer uses server-provided categories and supported areas. Each field shows the selected name and opens a searchable native modal. Search accepts Vietnamese text with or without accents, preserves API IDs/order, and never adds client-only choices. Loading, empty catalog, API failure and retry are visible; retry does not clear the listing draft. An uncertain submission locks these selectors along with the payload. Closing the modal without choosing leaves the prior selection intact. Areas are broad meeting landmarks chosen manually; GPS and private addresses are not required. Initial approved data is installed by the backend catalog migration. School choices remain a separate dataset.

Validation: mobile typecheck/unit tests and Android/iOS bundle export. Native modal keyboard, VoiceOver/TalkBack and safe-area behavior still require device review; export is not a phone acceptance claim.

### Camera tin đăng — #142

Trong trình chọn ảnh của form đăng tin hoặc trang chuẩn bị ảnh, chọn **Chụp ảnh** hoặc **Chọn ảnh từ thư viện**. Camera chỉ xin quyền khi người dùng chọn chụp; không xin microphone. Từ chối quyền vẫn có thể chọn thư viện; từ chối vĩnh viễn có nút mở cài đặt. Hủy picker/camera giữ nội dung và ảnh trước đó. System photo picker không xin quyền truy cập toàn bộ thư viện; quyền ảnh giới hạn được xử lý bởi hệ điều hành.

Development/production build phải build lại để áp dụng `cameraPermission` trong app.json; reload Metro không cập nhật quyền native. Expo Go dùng quyền của ứng dụng Expo Go; camera cần thiết bị có camera thật. Chưa có bằng chứng chạy camera/picker trên Android/iPhone trong #142. Editor #130 chưa nằm trên main khi triển khai; component ảnh dùng chung đã sẵn sàng nhưng chưa nghiệm thu editor.

Bằng chứng local #142: mobile typecheck và 108 unit tests PASS; export Android/iOS PASS. `expo install --check` FAIL và Expo Doctor 19/20 vì dependency nền cũ: expo 58.0.25 (expected ~58.1.1), expo-crypto 58.0.8 (expected ~58.0.9), expo-file-system 58.0.13 (expected ~58.0.16). Ticket không nâng phiên bản thư viện. Mock native adapter không chứng minh quyền/camera/safe area/VoiceOver/TalkBack trên thiết bị thật.
## Bản nháp tin đăng (#143/#144)

Tin của tôi có danh sách phân trang/lọc trạng thái, sửa tin và xác nhận hoàn tất/đóng/gỡ; dữ liệu lấy từ API thật. Phần feed/tìm kiếm/chi tiết công khai/chat vẫn cần các ticket sở hữu, không có dữ liệu demo để thay thế.

Màn hình tạo/sửa tin tự lưu bản nháp riêng theo tài khoản vào vùng `Paths.document/listing-drafts-v1/<account>/<draft>` bằng Expo FileSystem hiện có. Mỗi bản nháp có schema version 1, draftId `create` hoặc `edit-<listingId>`, nội dung, ảnh và checkpoint key/payload bất biến nếu đã bắt đầu gửi. Không lưu password hoặc token trong bản nháp. Đóng app rồi mở lại bằng đúng tài khoản, vào lại màn hình tạo/sửa tin để chọn **Phục hồi bản nháp** hoặc **Bỏ bản nháp**. Không tự đăng tin khi mở lại.

- Ảnh local được copy vào thư mục bền vững riêng trước khi báo đã lưu; ảnh staged hết hạn 24 giờ hoặc mất file cần tải/chọn lại. Khôi phục không tự upload ảnh.
- Checkpoint dùng manifest revision mới; không xóa bản được xác nhận trước khi hoàn tất ghi bản tiếp theo. File lỗi/copy lỗi/dung lượng thiếu được báo rõ, không coi là lưu thành công. Manifest mới nhất bị hỏng không được fallback về key cũ để gửi lại.
- Trước POST/PUT, key và payload phải được ghi thành công; lỗi storage chặn request. Kết quả chưa rõ phải được đối chiếu với server trước khi retry cùng key; không được bỏ draft khi còn mutation đang chạy/chưa rõ kết quả.
- Draft sửa được đọc lại tin thật khi phục hồi; phiên bản khác, trạng thái đã kết thúc/gỡ hoặc mất quyền sẽ chặn ghi đè. Nội dung còn được giữ để tham khảo; cần tải lại tin mới trước khi sửa tiếp.
- Thành công đã được server xác nhận mới xóa draft/reset form; đăng xuất dọn riêng thư mục của tài khoản theo hàng đợi, tránh write trễ tạo lại dữ liệu. Không sync nhiều thiết bị.
- Chỉ thông báo **Đã lưu bản nháp trên thiết bị** mới là ACK local; khi báo lỗi cần thử lưu lại trước khi tắt app.

Kiểm tra FE: 127 unit tests PASS (bao gồm FileSystem mock repeated-save/copy failure/last-valid/corrupt/expiry/logout queue, checkpoint/discard/reopen); mobile typecheck PASS. Export Android/iOS PASS. `expo install --check` FAIL và Doctor 19/20 do ba phiên bản nền: expo58.0.25 so với~58.1.1; crypto58.0.8/~58.0.9; file-system58.0.13/~58.0.16. Không thêm hoặc nâng dependency trong ticket này. Các unit/memory/HTTP tests và export không chứng minh thao tác app-kill, filesystem native, quyền ảnh, camera, bàn phím/safe-area hoặc accessibility trên iOS/Android thật.

Tài liệu API đã đối chiếu: Expo SDK58 FileSystem https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/ (installed expo-file-system~58.0.13): `Directory`, `File`, `Paths.document`, `copy`, `list`, `write`, `move`. Typecheck và adapter mock xác minh usage; rename/persistence vật lý khi kill/power-loss vẫn cần thiết bị. Bản nháp lưu trên thiết bị, không phải tính năng sync/server draft.

## Home theo thiết kế (#149)

Trang chủ có header StudentMart/Thông báo, tìm kiếm, ba loại tin (mặc định Tin bán), danh mục 3 cột, khung tin mới 2 cột và thanh Trang chủ/Danh mục/Đăng tin/Tin nhắn/Cá nhân. Khi màn hình hẹp hoặc font lớn, thẻ tin chuyển một cột. Danh mục lấy thật từ API; sáu shortcut là sáu danh mục riêng theo code PHONES_TABLETS, BOOKS, HOME_APPLIANCES, ROOM_FURNITURE, CLOTHING_ACCESSORIES, OTHER_STUDENT_GOODS. “Xem tất cả”/tab Danh mục mở đủ catalog hiện có, không thay seed 16 danh mục hoặc 10 khu vực.

Public feed #48 chưa triển khai: Home hiện thông báo chưa sẵn sàng, không có tin/ảnh/giá demo. HomeRepository chỉ gọi endpoint catalog đã có; feed dùng port nội bộ và từ chối rõ ràng cho tới khi contract/API #48 được triển khai. Shared PublicListingCard đã phân biệt SELL giá, BUY ngân sách null và EXCHANGE; pagination/dedupe/refresh/race có test adapter, chưa là bằng chứng live feed.

Search từ ô nhập hoặc danh mục giữ query/type/categoryId trong public semantic route. Search Results và bộ lọc đã có trong #150/#151; API tìm kiếm #48 vẫn chưa có nên hiển thị trạng thái chưa sẵn sàng, không giả đã lọc ra kết quả. Back giữ query Home. Chuông/Tin nhắn có thông báo chưa sẵn sàng, không badge giả. Đăng tin/Cá nhân vẫn đi qua auth/return intent hiện có; Tin của tôi vẫn mở từ Cá nhân, không thay composer/camera/autoupload/draft persistence.

Kiểm tra local trên source #149: mobile typecheck PASS, 137 mobile unit PASS; export Android/iOS PASS. Expo Doctor 19/20 và dependency check FAIL do ba lệch phiên bản nền: expo58.0.25/~58.1.1, expo-crypto58.0.8/~58.0.9, expo-file-system58.0.13/~58.0.16. Không nâng/thêm dependency trong ticket. Thiết bị/emulator, VoiceOver/TalkBack, keyboard/safe-area/font scaling và so sánh screenshot native chưa chạy.

Ghi chú thư viện: Expo58.0.25, React Native0.88.1. Tham khảo tài liệu [FlatList](https://reactnative.dev/docs/flatlist) và [Accessibility](https://reactnative.dev/docs/accessibility) bản0.88; dùng numColumns cho grid, refreshing có state điều khiển, scrollToOffset cho tab danh mục/trang chủ và accessibilityLabel/State. Context7 không có tool trong phiên; dùng tài liệu chính thức và xác minh types/bundle. Export không chứng minh tương tác native.

## Search, Filter và Detail (#150, #151, #54)

Từ Home, nhập từ khóa hoặc chọn danh mục để mở Search Results. Có submit/clear query, chip loại tin, tóm tắt filter và card hai cột dùng chung Home. Mở Bộ lọc để chỉnh tạm; Back không Apply giữ filter cũ, Đặt lại chỉ reset form, Áp dụng mới cập nhật Search và reset trang. Query/filter/vị trí cuộn được giữ khi mở Detail rồi quay lại. Android Back có nhánh riêng cho Filter và Detail.

Danh mục/khu vực lấy từ hai endpoint catalog hiện có; giữ nguyên 16 danh mục và 10 khu vực. Min/max rỗng là không giới hạn, chỉ nhận số nguyên VND không âm trong giới hạn an toàn, min không vượt max. Trao đổi bỏ khoảng giá; khi có khoảng giá, policy dự kiến chỉ áp giá bán hoặc ngân sách đã khai báo, không coi budget null là 0.

Detail có gallery thứ tự/swipe/chỉ báo, trạng thái và amount đúng loại tin, mô tả, thông tin người đăng và CTA dưới safe area. Chủ tin mở Quản lý tin qua route auth hiện có. Liên hệ phải đọc lại trạng thái và qua auth/policy server; không tự gửi tin hoặc công bố contactReady giả. Đổi ID/rời màn hình/đổi tài khoản loại phản hồi muộn. Hồ sơ công khai chưa sẵn sàng được báo rõ, không dùng hồ sơ riêng thay thế.

Public API tìm kiếm #48/chi tiết #49, hồ sơ #107 và chat/policy #61–#63/#146 chưa triển khai: production repositories chưa gọi endpoint đoán và không có tin mẫu. Các màn hình vẫn có UI/model/route và trạng thái unavailable; test port/fixture không chứng minh HTTP thật.

Kiểm tra source cuối: typecheck PASS, 308 contract/unit PASS (119 contract + 31 BE + 158 mobile). Export Android/iOS PASS (703/705 modules, agent ghi trước khi gián đoạn; không có source thay đổi sau export). Doctor 19/20 và dependency check FAIL do lệch patch nền expo58.0.25/~58.1.1, crypto58.0.8/~58.0.9, file-system58.0.13/~58.0.16; không thêm/nâng dependency. Chưa có test thiết bị/emulator, gallery/keyboard/gesture/accessibility và HTTP public API thật.

Tài liệu đối chiếu React Native 0.88: https://reactnative.dev/docs/flatlist và https://reactnative.dev/docs/scrollview (grid, paging gallery, bounded scrolling); types/export kiểm tra usage, không thay bằng chứng native. Chi tiết AC/evidence trong docs/implementation/task-150-151-54.md.