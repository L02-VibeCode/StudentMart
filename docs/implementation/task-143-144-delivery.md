# Nghiệm thu #143 / #144 — Bàn giao tin và bản nháp bền vững

Nhánh `feat/143-144-listing-delivery-drafts` bắt đầu từ `origin/main` tại `8e186545`, đã có PR #147 camera/tự upload ảnh. Phần quản lý tin #130 đang có ở workspace gốc được review và đưa vào nhánh mới để bàn giao; workspace gốc không bị thay đổi bởi việc port này. Không coi issue đóng là bằng chứng đã chạy.

## Phạm vi đã triển khai

- API và màn hình Tin của tôi: phân trang/lọc trạng thái, đọc để sửa, sửa nội dung/ảnh, hoàn tất/đóng/gỡ; owner/phiên/version/idempotency được kiểm tra tại server.
- Nháp tạo/sửa tại thiết bị: schema version 1 theo accountId/draftId; edit giữ listing/version; lưu nội dung, ảnh và key/payload của lần gửi chưa rõ.
- Lưu checkpoint trước khi gửi mutation; khởi tạo runtime mới có lựa chọn phục hồi, không tự publish. Lần gửi chưa rõ kết quả không được bỏ nháp để đổi key.
- Store native dùng ảnh copy trong document directory và manifest checkpoint bất biến. Checkpoint lỗi giữ bản cũ; manifest mới nhất hỏng bị từ chối, không tự quay lại key cũ có thể gây trùng.
- Logout cleanup dùng cùng queue serialized; không để ghi cũ xuất hiện lại sau khi xóa tài khoản.
- Không triển khai thay các module duyệt/tìm kiếm công khai, chi tiết công khai hoặc chat. Các phần đồng bộ liên module của #143 còn dependency thật.

## Ma trận AC #143

| AC | Bằng chứng | Đánh giá |
|---|---|---|
| Commit quản lý tin, source/API/contract/migration/setup khớp | Source #130 được review, typed validation; path parameter hợp đồng; migration lifecycle giữ nguyên; kiểm tra schema thật | Đạt phần source và local automated; PR chờ review |
| Tạo/đọc lại ba loại, Tin của tôi/sửa/hoàn tất/đóng/gỡ | HTTP/PostgreSQL create/manage; model/screen nối App | Đạt tự động; thao tác Android/iOS thật pending |
| Offline/mất ACK/double submit/conflict, Back có draft | Unit/model và HTTP/PostgreSQL; Alert/BackHandler source | Đạt tự động; Back/gesture native pending |
| Feed/tìm kiếm/chi tiết nhận tin mới và cập nhật | Module công khai chưa có nguồn thật | Pending #48/#49/#53/#54 |
| Trạng thái nhất quán tìm kiếm/chi tiết/chat | Backend lifecycle có nguồn, consumer chưa tồn tại | Pending dependency; không fake gateway |
| Hội thoại mới chỉ từ OPEN; hội thoại cũ theo quyền/block | Chưa có chat/block domain | Pending #61–#63/#57 và policy liên quan |
| Phiên/A/B/phản hồi trễ không lộ dữ liệu | Unit, create/manage HTTP/PostgreSQL, draft logout test | Đạt automated; native pending |

## Ma trận AC #144

| AC | Bằng chứng | Đánh giá |
|---|---|---|
| Storage versioned accountId/draftId, edit listing/version, không token/password | Production parser/store/binding, App registry; nội dung snapshot whitelist | Đạt source/model; không đưa credential vào draft |
| Phục hồi/bỏ nháp sau app kill, không tự publish | Runtime mới với auth/media/model/binding mới trên JSON adapter; UI banner thực sự được render ở compose/edit | Đạt mô phỏng restart; native kill pending |
| Ảnh local bền vững/mất file/media hết hạn | Production File/Directory adapter, unit mock copy/manifest/missing/expired | Đạt source/unit; native filesystem/picker pending |
| Key/payload immutable qua mất ACK rồi khởi tạo model mới | Create và edit HTTP/PostgreSQL, không có POST/PUT thứ hai, version không tăng lại | Đạt automated |
| Edit re-read quyền/trạng thái/version, giữ nội dung conflict | Restore đọc lại server, stale version giữ input và canEdit=false; B bị HTTP404 | Đạt automated; native pending |
| Logout/bỏ draft dọn scope, A/B/late write | Serialized store, AccountLogoutResources; hold write → logout → release → A/B đều không nhận draft A | Đạt automated |
| Lỗi đọc/ghi/corrupt/schema cũ/thiếu dung lượng | Parser từ chối schema không hỗ trợ; file mock hỏng/copy/write failure; checkpoint failure chặn network | Đạt source/unit và fault injection; chưa tạo tình huống thiếu dung lượng trên máy thật |
| Unit/storage, HTTP/PostgreSQL và native tách biệt | Kết quả và giới hạn dưới đây | Đạt phân loại evidence; native chưa chạy |

## Kết quả kiểm tra local

Ngày 2026-12-06, PowerShell, Node/pnpm theo workspace. PostgreSQL dùng cấu hình local của người dùng, không in secret. Test tạo account/catalog/listing UUID riêng và chỉ cleanup fixture của mình; không truncate/reset, không apply/revert migration.

| Lệnh/kiểm tra | Kết quả |
|---|---|
| Frozen-lockfile install | Root xác nhận PASS |
| `pnpm.cmd typecheck` | QA PASS backend/mobile sau ghép draft và guard |
| `pnpm.cmd test` | Contract 119 PASS, backend unit 31 PASS; mobile ở lần tổng đầu 119 PASS |
| `pnpm.cmd --filter studentmart-mobile test` cuối | 126 PASS / 15 files, gồm 5 native File/Directory mock và 2 binding regression |
| Tổng contract/unit tại source cuối | 119 + 31 + 127 = **277 PASS**; tổng hợp các lần chạy phù hợp, không ghi là một lệnh duy nhất chạy 276 |
| `pnpm.cmd --filter studentmart-backend build` | QA/BE PASS |
| `pnpm.cmd --filter studentmart-backend test:integration` | **49 PASS, 1 SKIP / 21 files** ở lần tổng trước khi thêm ca logout draft thứ năm |
| `pnpm.cmd --filter studentmart-backend exec vitest run tests/integration/mobile-listing-drafts.test.ts` cuối | **5/5 PASS**, gồm ca logout mới và guard không bỏ key chưa rõ |
| BE create/manage focused | **11/11 PASS** |
| Schema check chỉ đọc | BE xác nhận **10 migration applied, none pending, entities match**; không apply migration trong ticket này |
| Expo dependency/Doctor/export | FE/root ghi kết quả cuối riêng bên dưới |
| Android/iOS thiết bị thật | Chưa chạy |

Integration tổng có một ca Cloudinary thật bị skip do gated `RUN_CLOUDINARY_SMOKE`; không diễn giải skip là pass. Ticket này không chạy lại provider thật; smoke trước của #142 là evidence lịch sử, không thay native/draft acceptance mới.

### Năm ca draft HTTP/PostgreSQL

File: `backend/tests/integration/mobile-listing-drafts.test.ts`.

1. Create đã commit trên PostgreSQL nhưng mất ACK: lưu checkpoint, dispose runtime cũ, tạo auth/coordinator/model/media/binding mới; đọc pending rồi explicit restore; reconcile bằng key cũ, không POST thêm, chỉ có một Listing. Discard ở live uncertain hoặc pending sau restart không được xóa key.
2. Write checkpoint bị lỗi: giữ input, không gửi network mutation; storage hoạt động trở lại thì retry đúng lần gửi.
3. Edit draft v1, server thành v2 trước restore: đọc lại quyền/version, giữ input tham khảo và chặn ghi đè; người B nhận HTTP404.
4. Edit đã commit v2 nhưng mất ACK: runtime mới reconcile, không PUT thêm và version vẫn 2; thành công mới xóa nháp.
5. Hold write A, logout và queue clearAccount, release write: không tái tạo draft A; login B không có candidate/dữ liệu A.

JSON persistence, network fault và credential storage trong các ca trên là adapter. HTTP/NestJS/PostgreSQL và production business/binding/repository là thật. Đây **không phải** OS process kill, native File/Directory hoặc SecureStore trên điện thoại.

### Unit native adapter và review UI

`mobile/tests/unit/native-listing-draft-store.test.ts` dùng mock File/Directory: repeated saves không overwrite/copy trùng; copy/write lỗi giữ checkpoint trước; hỏng manifest mới bị từ chối; delete theo account; file local mất/media hết hạn; queue cleanup theo thứ tự. Mock không xác nhận hành vi OS thật.

QA/root rà source độc lập: banner phải render ở cả compose/edit; idle/pending/error khóa input và media; discard chỉ reload form sau khi xóa thành công; discard khi mutation đang chạy hoặc còn attempt chưa rõ bị chặn cả binding lẫn UI. Model-only tests không được dùng để suy ra nút UI đã nối.

## Tái lập kiểm tra

Từ repository root mới:

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd --filter studentmart-backend build
# Chỉ trỏ đến file cấu hình hợp lệ; không in nội dung env.
$env:DOTENV_CONFIG_PATH = '<absolute-path-to-backend-env>'
pnpm.cmd --filter studentmart-backend test:integration
pnpm.cmd --filter studentmart-backend exec vitest run tests/integration/mobile-listing-drafts.test.ts
```

Môi trường mới cần apply migration theo quy trình được cho phép trước khi chạy API. Migration `AddListingLifecycle1794796181266` đã tồn tại ở database dùng cho QA, được copy giữ nguyên SQL/history; down làm mất các cột lifecycle mới, không được chạy tự động. `synchronize`/`migrationsRun` vẫn false.

## Checklist thiết bị và dependency chưa nghiệm thu

- [ ] Android/iOS: soạn tạo/sửa, chụp/chọn ảnh, background, kill app, mở lại đúng account, chọn phục hồi hoặc bỏ nháp.
- [ ] Kill sau server commit trước ACK rồi mở lại: đối chiếu, không nhân bản tin.
- [ ] File ảnh bị xóa khỏi cache/thư viện, media hết hạn, mất mạng, thiếu dung lượng, storage lỗi trên native.
- [ ] Logout A → login B; Back/gesture/foreground/phản hồi trễ không mở dữ liệu A.
- [ ] Keyboard, safe area, font scaling, VoiceOver/TalkBack.
- [ ] Consumer public/search/detail/chat thật sau khi dependency được triển khai.
- [ ] Không coi Expo export là APK/AAB/IPA, thiết bị thật hoặc pilot đã đạt.

## Đánh giá

**Có thể review code và bằng chứng local; chưa đủ điều kiện nghiệm thu toàn bộ #143/#144 hoặc phát hành MVP.** Phần độc lập đã có source/test/commit; còn dependency công khai/chat và native thực như trên. PR chờ người dùng review/approve, không tự merge/auto-merge/đóng issue hay chuyển Done. `.github/` giữ local/untracked theo quy định nên không có GitHub Actions source để coi là CI pass.
