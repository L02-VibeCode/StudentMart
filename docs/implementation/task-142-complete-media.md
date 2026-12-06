# Ticket #142 — Hoàn thiện ảnh, camera và avatar

## Phạm vi bàn giao

Nhánh `feat/142-complete-media` bắt đầu từ `origin/main` tại `dcca5cc2`. Worktree riêng giữ nguyên thay đổi chưa commit của #130 ở checkout gốc. Không đưa code quản lý tin hoặc migration #130 vào PR này. Sub-issue của #124, phối hợp avatar #104, composer #127 và editor #130.

Mobile bổ sung nút Chụp ảnh và Chọn từ thư viện vào component ảnh dùng chung. Camera xin quyền khi sử dụng; từ chối tạm thời/vĩnh viễn có thông báo, trường hợp bị khóa có điểm mở cài đặt. Microphone vẫn tắt. Giữ giới hạn và validation ảnh, generation/account guard khi picker hoặc upload trả về muộn. Native binary phải được build lại để nhận camera permission; Expo Go/export không chứng minh cấu hình binary phát hành.

Backend không đổi API/schema. Thêm integration test cleanup avatar và smoke opt-in Cloudinary thật, tái sử dụng service/provider hiện có.

## Ma trận nghiệm thu

| AC #142 | Bằng chứng | Đánh giá |
|---|---|---|
| Camera/thư viện, xin quyền, từ chối/hủy, không microphone | Source config/UI/native adapter; test mock camera denied/blocked/cancel/capture và library không xin quyền rộng | Đạt source/unit; native chưa nghiệm thu |
| Quyền ảnh giới hạn, foreground, preview/reorder/remove, giữ nội dung | System picker; model tests và HTTP media tests; nút camera dùng cùng component composer | Đạt tự động trong phạm vi model/HTTP; Android/iOS thật còn chờ |
| Validation, quota, lỗi giữ ảnh/retry | Bộ integration mobile-listing-media và avatar hiện có pass; test permission/model bổ sung pass | Đạt tự động; không thay bằng chứng File/picker native |
| Avatar Cloudinary upload → đọc → thay → đọc → xóa | `avatar-cleanup-smoke.test.ts`, chạy `RUN_CLOUDINARY_SMOKE=1`, 2/2 pass do BE thực hiện | Đạt provider API thật và PostgreSQL/HTTP |
| Cleanup intent khi provider lỗi, retry scoped | Inject destroy failure sau upload thật, kiểm tra intent còn sau 204 rồi retry theo account fixture; không global cleanup | Đạt; 204 chỉ xác nhận unlink, không bảo đảm CDN hết cache |
| Composer/editor chỉ dùng media đã xác nhận; A→B | confirmedIds gate, model race tests, HTTP media integration; composer main dùng shared picker | Composer/model đạt; editor #130 chưa có trên main nên tích hợp editor pending |
| Native avatar/thư viện/camera, keyboard/safe area/a11y | Không có thao tác thiết bị thật trong phiên này | Chưa đạt; export/Doctor không thay thế native |

Trong smoke Cloudinary, bio và Account được kiểm tra giữ nguyên. Ảnh tin được bảo vệ bằng **ListingMedia metadata fixture**, không có ảnh tin cloud thật trong ca này. Destroy được xác nhận qua provider API không lỗi; không tuyên bố URL CDN lập tức hết truy cập. Account/session/media/cleanup intent/asset thử đều được dọn theo ID fixture riêng; không reset/truncate hay migrate database.

## Kiểm tra thực tế ngày 2026-12-06

| Kiểm tra | Kết quả và giới hạn |
|---|---|
| `pnpm.cmd install --frozen-lockfile` | PASS — root thực hiện |
| `pnpm.cmd typecheck` | PASS backend/mobile — QA thực hiện |
| `pnpm.cmd test` | PASS **255**: 119 contract + 28 backend unit + 108 mobile unit — QA thực hiện |
| `pnpm.cmd --filter studentmart-backend build` | PASS — QA thực hiện |
| `pnpm.cmd --filter studentmart-backend test:integration` | **FAIL toàn bộ suite**: 38 pass, 1 fail, 1 skip trên 19 files — QA thực hiện; chi tiết bên dưới |
| `RUN_CLOUDINARY_SMOKE=1` focused avatar cleanup smoke | PASS **2/2**, lần cuối 10.58 giây — BE thực hiện; mock cycle và provider thật tách biệt |
| `expo install --check` | FAIL: version drift hiện hữu; không tự nâng Expo ngoài scope |
| Expo Doctor chạy trong mobile | **19/20**, fail dependency version check như trên — FE thực hiện |
| Expo export Android/iOS | PASS, 681/683 modules — FE thực hiện; không phải APK/IPA hoặc device test |

Integration đọc cấu hình bằng `DOTENV_CONFIG_PATH` trỏ tới backend/.env local của checkout gốc; không đưa secret vào repository/log. Lệnh tái lập từ root worktree (đặt đường dẫn env theo môi trường của reviewer):

```powershell
$env:DOTENV_CONFIG_PATH = '<đường dẫn tuyệt đối tới backend/.env>'
pnpm.cmd --filter studentmart-backend test:integration
$env:RUN_CLOUDINARY_SMOKE = '1'
pnpm.cmd --filter studentmart-backend exec vitest run tests/integration/avatar-cleanup-smoke.test.ts
Remove-Item Env:RUN_CLOUDINARY_SMOKE
```

Ca provider thật mặc định **skip** khi chưa opt-in; thiếu cấu hình Cloudinary khi đã opt-in phải fail, không fallback sang mock. Chỉ chạy với quyền tạo/xóa asset và fixture tạm trong môi trường kiểm thử.

### Lỗi integration và giới hạn môi trường

`backend/tests/integration/account.test.ts` fail ở assertion schema khớp entity. Database local dùng chung đã có ba cột lifecycle từ #130: `Listing.completion`, `removalActor`, `priorStatus`, trong khi entity của nhánh main-based #142 chưa có. Schema builder đề xuất DROP COLUMN nhưng **chỉ được đọc/log, không thực thi**. Không apply/revert/reset database để ép test pass. 38 ca chức năng khác pass; smoke Cloudinary opt-in được chạy riêng. Cần database test khớp main hoặc tích hợp #130 qua PR riêng rồi chạy lại schema check; không coi suite hiện tại là xanh.

Expo dependency check báo `expo 58.0.25` mong đợi `~58.1.1`, `expo-crypto 58.0.8` mong đợi `~58.0.9`, `expo-file-system 58.0.13` mong đợi `~58.0.16`. Không thêm native dependency trong #142; drift vẫn cần xử lý theo scope nâng dependency và kiểm tra lại.

## Checklist người dùng trên Android/iOS

- [ ] Build binary mới; kiểm tra không có quyền microphone.
- [ ] Cho phép/từ chối/khóa camera; mở cài đặt rồi quay lại, hủy camera không mất ảnh/input.
- [ ] Thư viện quyền ảnh giới hạn, chọn nhiều ảnh; preview, reorder, remove, lỗi mạng và retry.
- [ ] Avatar chọn/upload/thay/xóa rồi mở lại hồ sơ; lỗi giữ ảnh cũ.
- [ ] Foreground/picker return giữ nội dung; logout A/login B khi picker/upload đang chạy không lộ A.
- [ ] Keyboard, safe area, font scaling, VoiceOver/TalkBack và vùng chạm.
- [ ] Tích hợp editor thật sau khi #130 vào main, không suy từ shared component đã có.

## Đánh giá bàn giao

Code và smoke provider sẵn sàng review. **Chưa nghiệm thu đầy đủ #142**: native còn chờ, editor phụ thuộc #130, full integration fail do schema môi trường và Expo check còn version drift. PR phải ghi rõ các điểm này, giữ issue ở Review khi PR sẵn sàng, không tự Done/đóng issue hoặc merge.
## Ghi chú tài liệu theo phiên bản

Dependency cài đặt là `expo-image-picker ~58.0.10` trong Expo SDK 58. Tham chiếu chính thức: https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/ (camera permission, system photo picker và config plugin). Camera dùng `requestCameraPermissionsAsync` trước `launchCameraAsync`; library dùng system picker và không yêu cầu quyền đọc toàn bộ thư viện trong luồng này. `microphonePermission: false` giữ Android `RECORD_AUDIO` ngoài cấu hình plugin cho luồng ảnh; cần kiểm chứng binary phát hành cuối. Đổi permission plugin yêu cầu build lại native; export JS không cập nhật quyền của binary đã cài.
## Bổ sung: tự tải ảnh sau khi chọn (2026-12-06)
- Chọn thư viện hoặc chụp ảnh sẽ hiện preview rồi tự tải tuần tự; không cần bấm tải từng ảnh.
- Một ảnh lỗi không chặn ảnh sau; giữ ảnh và nút Thử tải lại. Chỉ media server xác nhận mới được dùng đăng tin.
- Dừng hàng đợi khi reset/logout/đổi tài khoản; giữ cơ chế camera và quyền của #142.
- Evidence trên nhánh PR: 109 mobile tests PASS (gồm regression camera và batch auto-upload), typecheck PASS; focused mobile-listing-media HTTP/PostgreSQL 4/4 PASS với provider adapter. Khác số 114 trên workspace #130 vì nhánh PR không chứa thay đổi #130.
- Chưa thử thao tác tự upload trên thiết bị thật. Các giới hạn schema/Expo/native trước đó vẫn giữ nguyên.
