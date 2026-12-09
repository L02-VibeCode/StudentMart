# T01 — Chốt API Contract và Backlog

> **Dự án:** StudentMart  
> **Ngày rà soát:** 09/12/2026
> **Cơ sở rà soát:** `StudentMart-main(1).zip`, commit marker `dfa4cc9cd95ad243c51c65d30885b162c1bc149e`  
> **Phạm vi:** Chốt baseline giao tiếp Mobile–Backend và backlog triển khai ASM3.  
> **Trạng thái:** Contract là baseline source; phần runtime bên dưới được đối chiếu với code ngày 09/12/2026, không phải xác nhận production.

---

## 1. Kết quả rà soát mã nguồn mới nhất

### 1.1. Những phần đã có trong source

| Hạng mục | Bằng chứng trong source | Nhận định |
|---|---|---|
| API contract tài khoản | `docs/contracts/accounts.openapi.yaml` | Đã có OpenAPI |
| API contract tin đăng | `docs/contracts/listings.openapi.yaml` | OpenAPI mô tả API cá nhân, public list/search/detail, media và catalog |
| Listing entity/service | `backend/src/modules/listings/business/` | Có logic tạo/quản lý tin và truy vấn công khai |
| ListingsModule | `backend/src/modules/listings/listings.module.ts` | Module riêng được đăng ký qua AppModule; không còn đặt controller trong AuthModule |
| Listing controller | `backend/src/modules/listings/presentation/listing.controller.ts` | Có API cá nhân và public feed/search/detail |
| Listing media | `listing-media.controller.ts`, `listing-media.service.ts` | Có upload/xóa media |
| Mobile Home/Search/Detail | `mobile/src/features/listings/` | Có UI, model và repository |
| Draft recovery | `listing-draft-store.ts`, `native-listing-draft-store.ts` | Có phần lưu/khôi phục draft |
| Listing tests | `backend/tests/integration/mobile-listing-*.test.ts`, `mobile/tests/unit/listing-*.test.ts` | Có test files; chưa khẳng định test đã chạy thành công trong lần rà soát này |

### 1.2. Các điểm chưa khớp cần xử lý

1. `backend/src/app.module.ts` đăng ký `ListingsModule` cùng `AccountsModule` và `AuthModule`.
2. Controller/provider Listings được sở hữu bởi module riêng; test harness dùng cùng ranh giới module để kiểm tra DI.
3. `listings.openapi.yaml` hiện có:
   - `POST /listings`
   - `GET /me/listings`
   - `GET /me/listings/{listingId}`
   - `PUT /me/listings/{listingId}`
   - `POST /me/listings/{listingId}/transitions`
   - `GET /me/listing-submissions/{key}`
   - `POST /listing-media`
   - `DELETE /listing-media/{mediaId}`
   - `GET /catalog/listing-categories`
   - `GET /catalog/areas`
4. OpenAPI và backend có `GET /listings` cho public feed/search/filter và `GET /listings/{listingId}` cho public detail.
5. Mobile repository vẫn chủ động báo chưa khả dụng cho các chức năng công khai cho tới khi task nối Mobile triển khai:
   - `home-repository.ts`: `feed()` ném `Public feed is not implemented`.
   - `search-repository.ts`: `search()` ném `Public search is pending #48`.
   - `listing-detail-repository.ts`: `get()` ném `Public detail is not implemented`.
   - `listing-gateway.ts`: gateway public listing đang dùng `unavailableListings`.
6. Chưa thấy backend module/controller triển khai Chat, Notifications, Moderation (Report/Block) và Email OTP trong source snapshot này. Các thư mục hiện chủ yếu là `.gitkeep`.

**Kết luận:** API quản lý tin cá nhân và public listing đã có backend implementation cùng contract. Mobile Home/Search/Detail vẫn cần task tích hợp repository; Chat/Notification/OTP/Moderation nằm ngoài các task này.

---

## 2. Quy ước API chung

| Quy ước | Baseline |
|---|---|
| API prefix | `/api/v1` |
| Payload | JSON cho request/response thông thường |
| Authentication | `Authorization: Bearer <session-token>` cho endpoint yêu cầu đăng nhập |
| Content type | `application/json`; upload ảnh dùng `multipart/form-data` |
| ID | UUID |
| Pagination | Cursor-based; response danh sách gồm `items` và `nextCursor` |
| Mutation | Dùng `Idempotency-Key` cho thao tác tạo/cập nhật/chuyển trạng thái có hỗ trợ idempotency |
| Versioning dữ liệu | Listing update/transition phải gửi `expectedVersion` |
| Private response | Dùng `Cache-Control: no-store` |
| Error | Dùng chung error envelope; Mobile xử lý theo HTTP status và `error.code` |
| Authorization | Backend tự xác minh actor, quyền sở hữu và quyền thực hiện; không tin `accountId` do Mobile gửi |
| Privacy | Public listing chỉ trả trường được phép công khai; không trả thông tin nhạy cảm của chủ tin |

### Error envelope

Giữ theo schema đang được định nghĩa trong OpenAPI hiện tại. Mobile tối thiểu phải phân biệt các nhóm lỗi:

- `400`: dữ liệu/định dạng/validation không hợp lệ.
- `401`: chưa xác thực hoặc session hết hạn.
- `403`: đã xác thực nhưng không được phép thực hiện.
- `404`: không tìm thấy tài nguyên hoặc không được phép tiết lộ tài nguyên riêng tư.
- `409`: xung đột trạng thái/version/idempotency.
- `410`: idempotency key đã hết hạn; không tự ý gửi lại bằng key mới khi chưa đối chiếu.
- `413` / `415`: payload quá lớn / media type không hỗ trợ.
- `429`: rate limit; tôn trọng `Retry-After`.
- `5xx`: lỗi hệ thống; không hiển thị stack trace/provider detail cho người dùng.

---

## 3. Contract Listings

### 3.1. Contract hiện có — giữ làm chuẩn

| Method | Endpoint | Mục đích | Auth | Trạng thái theo source |
|---|---|---|---|---|
| `POST` | `/api/v1/listings` | Tạo tin | Required | Controller/service có; module chưa được đăng ký trong `AppModule` |
| `GET` | `/api/v1/me/listings` | Danh sách tin của tôi | Required | Controller/service có; module chưa được đăng ký |
| `GET` | `/api/v1/me/listings/{listingId}` | Chi tiết tin của chủ tin | Required | Controller/service có; module chưa được đăng ký |
| `PUT` | `/api/v1/me/listings/{listingId}` | Cập nhật tin đang OPEN | Required | Controller/service có; module chưa được đăng ký |
| `POST` | `/api/v1/me/listings/{listingId}/transitions` | COMPLETE/CLOSE/REMOVE | Required | Controller/service có; module chưa được đăng ký |
| `GET` | `/api/v1/me/listing-submissions/{key}` | Đối chiếu kết quả mutation | Required | Controller/service có; module chưa được đăng ký |
| `POST` | `/api/v1/listing-media` | Upload ảnh tin đăng | Required | Controller/service có; module chưa được đăng ký |
| `DELETE` | `/api/v1/listing-media/{mediaId}` | Xóa media chưa gắn tin | Required | Controller/service có; module chưa được đăng ký |
| `GET` | `/api/v1/catalog/listing-categories` | Danh mục tin đăng | Public | Controller có; module chưa được đăng ký |
| `GET` | `/api/v1/catalog/areas` | Khu vực | Public | Có trong contract; controller catalog khu vực nằm ở Accounts/Profile |

**Lưu ý:** Với `GET /catalog/areas`, cần thống nhất một nguồn route/controller duy nhất giữa Accounts và Listings để tránh duplicate route hoặc hai contract khác nhau.

### 3.2. Contract public listing cần bổ sung — đề xuất để nhóm chốt

Các endpoint public dưới đây được đưa vào OpenAPI và triển khai backend; `GET /listings` dùng chung cho feed/search/filter.

| Method | Endpoint đề xuất | Mục đích | Auth |
|---|---|---|---|
| `GET` | `/api/v1/listings` | Lấy feed tin công khai cho Home | Public |
| `GET` | `/api/v1/listings` với query filters | Tìm kiếm/lọc tin | Public |
| `GET` | `/api/v1/listings/{listingId}` | Xem chi tiết tin công khai | Public |

#### Query parameters đề xuất cho feed/search

| Parameter | Type | Ý nghĩa | Quy tắc |
|---|---|---|---|
| `q` | string | Từ khóa tìm trong tiêu đề/nội dung | Trim; giới hạn độ dài ở validation |
| `type` | enum | `SELL`, `BUY`, `EXCHANGE` | Optional |
| `categoryId` | UUID | Lọc danh mục | Optional |
| `areaId` | UUID | Lọc khu vực | Optional |
| `minPrice` | integer | Giá tối thiểu | Chỉ áp dụng cho tin `SELL` |
| `maxPrice` | integer | Giá tối đa | Chỉ áp dụng cho tin `SELL` |
| `cursor` | string | Cursor trang tiếp theo | Optional |
| `limit` | integer | Số bản ghi | Mặc định 20, tối đa 50 |

Quy tắc public feed:
- Chỉ trả tin có trạng thái `OPEN`.
- Không nhận `ownerId`/`accountId` để truy cập tin riêng của người khác.
- Không trả tin `CLOSED`, `COMPLETED`, `REMOVED` trong feed công khai.
- Chi tiết tin phải kiểm tra trạng thái public trước khi trả dữ liệu.
- Chủ tin và các trường hồ sơ chỉ trả theo public projection; không trả email, session, dữ liệu nội bộ.
- Nếu không có kết quả, trả `200` với `items: []`, không dùng dữ liệu demo.
- Danh sách dùng cursor pagination và thứ tự ổn định.

#### Response shape đề xuất cho public list

```json
{
  "items": [
    {
      "id": "uuid",
      "type": "SELL",
      "title": "Giáo trình ...",
      "price": 50000,
      "category": { "id": "uuid", "name": "Sách" },
      "area": { "id": "uuid", "name": "Khu vực ..." },
      "thumbnailUrl": "https://...",
      "owner": { "id": "uuid", "displayName": "Tên hiển thị", "avatarUrl": null },
      "createdAt": "2026-12-08T08:00:00.000Z"
    }
  ],
  "nextCursor": null
}
```

Response contract đầy đủ (bao gồm projection owner công khai và các nhánh SELL/BUY/EXCHANGE) được khóa trong `listings.openapi.yaml`; ví dụ trên chỉ minh họa nhánh SELL.

#### Response shape cho public detail

```json
{
  "listing": {
    "id": "uuid",
    "type": "SELL",
    "title": "Giáo trình ...",
    "description": "...",
    "price": 50000,
    "category": { "id": "uuid", "name": "Sách" },
    "area": { "id": "uuid", "name": "Khu vực ..." },
    "images": [
      { "id": "uuid", "url": "https://...", "width": 1200, "height": 900 }
    ],
    "owner": {
      "id": "uuid",
      "displayName": "Tên hiển thị",
      "avatarUrl": null
    },
    "lifecycle": { "status": "OPEN" },
    "createdAt": "2026-12-08T08:00:00.000Z"
  }
}
```

Các trường `price`, `budget`, `condition`, `exchangeWanted` phải tuân theo `type` và schema Listing hiện có. Không trả trường không áp dụng.

---

## 4. Contract backlog cho các domain còn lại

Các endpoint dưới đây là phạm vi cần đặc tả ở task tương ứng; chưa phải API đã có trong source.

| Domain | Contract cần chốt | Owner task |
|---|---|---|
| Chat | Danh sách conversation; tạo conversation từ listing OPEN; đọc message theo cursor; gửi message; quy tắc tiếp tục hội thoại sau khi tin đóng | T10–T12 |
| Notification | Danh sách thông báo; unread count; đánh dấu đã đọc; pagination | T13–T14 |
| Email OTP | Yêu cầu gửi OTP; xác minh OTP; trạng thái verification; rate limit và hết hạn mã | T15 |
| Report/Block | Tạo report; danh sách/kiểm tra block; block/unblock; chặn quyền liên hệ theo chính sách | T16 |
| Draft | Lưu/khôi phục/xóa draft; quy tắc local persistence và dữ liệu nào được đồng bộ | T17 |
| Analytics | Event schema tối thiểu và technical reliability metric; không thu thập dữ liệu nhạy cảm không cần thiết | T20 |

### Quy tắc nghiệp vụ cần giữ

- Chỉ bắt đầu conversation mới từ một listing đang `OPEN`.
- Conversation đã tồn tại có thể tiếp tục sau khi listing đóng/hoàn tất nếu các bên vẫn có quyền và không bị block.
- Người đăng tin quyết định trạng thái `COMPLETED`; đóng/xóa tin không tự động có nghĩa là giao dịch đã hoàn tất.
- Không đưa thanh toán online, giỏ hàng, escrow, giao hàng hoặc GPS tracking vào MVP.
- Khu vực được người dùng chọn thủ công; không bắt buộc GPS.
- Từ chối quyền push notification không được làm hỏng Inbox/Chat.

---

## 5. Backlog triển khai đã chuẩn hóa

| Task | Công việc | Đầu ra/tiêu chí hoàn thành | Phụ thuộc |
|---|---|---|---|
| T01 | Chốt API contract và backlog | Tài liệu contract, quy ước chung, gap list, dependency và quyết định được nhóm xác nhận | — |
| T02 | Tích hợp ListingsModule | Module riêng trong AppModule; test composition/DI và route | Implemented in source; runtime checks listed below |
| T03 | API tạo, quản lý và cập nhật tin | Create/list-own/read-own/update/transition/submission; auth, ownership, idempotency, version và validation | Implemented; existing integration tests |
| T04 | API danh sách tin công khai | `GET /api/v1/listings`; chỉ trả OPEN; cursor pagination; public projection | Implemented |
| T05 | API tìm kiếm và bộ lọc | Hỗ trợ `q`, type, category, area, min/max price và cursor; validation thống nhất | Implemented on T04 endpoint |
| T06 | API chi tiết tin | `GET /api/v1/listings/{listingId}`; chỉ public listing; privacy projection; 404 phù hợp | Implemented |
| T07 | Home và Search Results kết nối API | Xóa feed unavailable khi API sẵn sàng; loading/empty/error/retry; không demo data | T04 |
| T08 | Filters và Listing Detail | Ánh xạ query/filter và public detail đúng contract; xử lý lỗi/không tìm thấy | T05, T06 |
| T09 | My Listings và Edit Listing | Kết nối list-own/update/transition; xử lý version conflict và mutation reconciliation | T03 |
| T10 | Backend Chat và Conversation | Module, schema, authorization và conversation/message APIs | T01 |
| T11 | Mobile Inbox và Conversation | UI, repository, loading/empty/error và pagination | T10, T01 |
| T12 | Tích hợp gửi/nhận tin nhắn | Gửi/nhận, thứ tự, retry, trạng thái và quy tắc listing đóng/block | T10, T11 |
| T13 | Backend Notification | Notification persistence, list/read/unread contract | T01 |
| T14 | Mobile Notification | Kết nối API, permission handling; Inbox không phụ thuộc push permission | T13 |
| T15 | Email OTP | Send/verify/status, expiry, rate limit và UI state | T01 |
| T16 | Report và Block | Report/block/unblock, authorization và ngăn liên hệ theo policy | T01 |
| T17 | Draft và Recovery | Lưu draft an toàn, khôi phục sau khi app đóng/mở; kiểm tra dữ liệu cục bộ | T01 |
| T18 | Tích hợp toàn bộ hệ thống | Build end-to-end các flow chính trên môi trường tích hợp | T03–T17 |
| T19 | Deploy Backend production | Backend reachable từ thiết bị ngoài máy dev; DB/env/secrets/health check | T18 |
| T20 | Analytics/Monitoring | Có ít nhất một interaction metric và một reliability metric; privacy-aware | T18 |
| T21 | Build và phát hành APK | APK cài được trên Android 13/API 33; cấu hình API production; hướng dẫn cài | T19 |
| T22 | User Testing tối thiểu 5 người | Tối thiểu 5 người ngoài nhóm trực tiếp thao tác APK; ghi nhận task, vấn đề và feedback | T21 |
| T23 | Cải thiện từ kết quả testing | Có ít nhất một cải tiến có ý nghĩa, kiểm thử lại và ghi nhận trước/sau | T22 |
| T24 | Landing Page và Poster A0 | Landing cập nhật APK, ảnh thật, hướng dẫn, feedback; poster PDF A0 | T21 |
| T25 | Báo cáo và AI_ASSISTANCE.md | Báo cáo có evidence; AI disclosure theo module/file, mức hỗ trợ và xác minh | T18–T24 |
| T26 | GitHub Release và chuẩn bị nộp | Tag/release, APK, report, poster, links và checklist nộp | T24, T25 |
| T27 | Kiểm thử nghiệm thu cuối | Chạy checklist chính trên APK production; ghi lại kết quả và lỗi | T26 |
| T28 | Sửa lỗi nghiệm thu và xác nhận bản cuối | Fix lỗi ưu tiên, build lại, smoke test và xác nhận release nộp | T27 |

---

## 6. Quyết định cần nhóm xác nhận trong T01

| # | Quyết định | Đề xuất |
|---|---|---|
| D01 | Public feed và search dùng chung endpoint hay tách endpoint? | Dùng `GET /api/v1/listings` chung; search/filter là query parameters |
| D02 | Public listing detail | `GET /api/v1/listings/{listingId}` |
| D03 | Public visibility | Chỉ `OPEN` |
| D04 | Pagination | Cursor-based, default 20, max 50 |
| D05 | Giá | `minPrice/maxPrice` áp dụng cho `SELL`; `BUY` dùng `budget` theo UI nếu nhóm quyết định hỗ trợ lọc ngân sách |
| D06 | Khu vực | Dùng `areaId`, lựa chọn thủ công; không dùng GPS |
| D07 | API prefix | Giữ `/api/v1` như source hiện tại |
| D08 | Module registration | T02 tạo và đăng ký ListingsModule; không coi controller chưa đăng ký là endpoint đã chạy |

**Điều kiện đóng T01:**
- [ ] Nhóm xác nhận D01–D08 hoặc ghi rõ thay đổi.
- [ ] Chốt schema public listing card và public detail giữa Mobile/Backend.
- [ ] Chốt error/pagination/auth conventions.
- [ ] Backlog và dependencies được cập nhật trên GitHub Project.
- [ ] Tài liệu này được commit vào `docs/contracts/`.

---

## 7. File source cần đối chiếu khi triển khai

- `docs/contracts/accounts.openapi.yaml`
- `docs/contracts/listings.openapi.yaml`
- `docs/contracts/listing-model.md`
- `docs/contracts/listing-mobile.md`
- `docs/contracts/listing-verification.md`
- `backend/src/app.module.ts`
- `backend/src/modules/listings/presentation/listing.controller.ts`
- `backend/src/modules/listings/presentation/listing-media.controller.ts`
- `backend/src/modules/listings/business/listing.service.ts`
- `mobile/src/features/listings/business/listing-gateway.ts`
- `mobile/src/features/listings/data/home-repository.ts`
- `mobile/src/features/listings/data/search-repository.ts`
- `mobile/src/features/listings/data/listing-detail-repository.ts`
- `mobile/src/features/listings/data/listing-manage-repository.ts`

---

## 8. Giới hạn xác minh

Tài liệu này được lập bằng cách đọc source code và contract trong ZIP. Chưa chạy backend, chưa kết nối database, chưa chạy test suite và chưa gọi API trên môi trường deploy. Vì vậy, các trạng thái “có controller/service/test file” chỉ xác nhận sự hiện diện của mã nguồn, không xác nhận endpoint đang hoạt động hoặc test đang pass.
