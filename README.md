# StudentMart

**Ứng dụng di động kết nối sinh viên mua, bán, tìm mua và trao đổi đồ cũ tin cậy trong Làng Đại học ĐHQG TP.HCM.**

StudentMart là nền tảng trung gian **C2C** giúp sinh viên đăng tin theo cấu trúc rõ ràng, lọc nhanh theo khu vực ký túc xá/trường học, nhắn tin 1-1 gắn ngữ cảnh sản phẩm và xác thực sinh viên qua email `.edu.vn`. Hai bên tự thỏa thuận, gặp mặt trực tiếp, kiểm tra hàng và thanh toán hoặc trao đổi ngoài ứng dụng.

[Landing Page](https://studentmart.tungnt89.ggff.net) · [Tải APK v1.0.0](https://github.com/L02-VibeCode/StudentMart/releases/tag/v1.0.0) · [GitHub Wiki](https://github.com/L02-VibeCode/StudentMart/wiki) · [GitHub Project #1](https://github.com/orgs/L02-VibeCode/projects/1) · [Swagger API](https://studentmart-api.tungnt89.ggff.net/docs)

---

## 1. Phát hành & Triển khai Production (`v1.0.0`)

- **Trang giới thiệu sản phẩm (Landing Page):** [https://studentmart.tungnt89.ggff.net](https://studentmart.tungnt89.ggff.net)
- **Tải ứng dụng Android APK (`v1.0.0` — 69,06 MB, tương thích Android 13+):**
  - Trang phát hành (GitHub Releases): [https://github.com/L02-VibeCode/StudentMart/releases/tag/v1.0.0](https://github.com/L02-VibeCode/StudentMart/releases/tag/v1.0.0)
  - Đường dẫn tải trực tiếp: [StudentMart-v1.0.0.apk](https://github.com/L02-VibeCode/StudentMart/releases/download/v1.0.0/StudentMart-v1.0.0.apk)
- **Máy chủ Backend công khai (vận hành 24/7):** `https://studentmart-api.tungnt89.ggff.net`
  - Kiểm tra trạng thái hoạt động: `https://studentmart-api.tungnt89.ggff.net/health`
  - Tài liệu API trực tuyến (Swagger UI): `https://studentmart-api.tungnt89.ggff.net/docs`
  - Tổng hợp giám sát & chỉ số sử dụng 7 ngày: `https://studentmart-api.tungnt89.ggff.net/api/v1/analytics/summary?days=7`
- **Hướng dẫn tự triển khai Backend (Synology NAS + Docker + Cloudflare Tunnel):** [infra/DEPLOY_NAS.md](infra/DEPLOY_NAS.md) & [infra/compose.nas.yml](infra/compose.nas.yml)
- **Cấu hình đóng gói Android APK (EAS Build):** [mobile/app.json](mobile/app.json) & [mobile/eas.json](mobile/eas.json)
- **Tài liệu công bố sử dụng AI:** [AI_ASSISTANCE.md](AI_ASSISTANCE.md)

---

## 2. Hướng dẫn tải và cài đặt file APK trên điện thoại Android

Ứng dụng **StudentMart `v1.0.0`** hoạt động độc lập hoàn toàn với máy tính lập trình, kết nối trực tiếp tới máy chủ công khai qua HTTPS (chạy ổn định trên cả Wi-Fi và mạng di động 4G/5G).

### Yêu cầu thiết bị
- Điện thoại chạy **Android 13 (API Level 33)** trở lên.
- Dung lượng bộ nhớ trống tối thiểu **150 MB** (tệp cài đặt `StudentMart-v1.0.0.apk` nặng **69,06 MB**).
- Có kết nối Internet (Wi-Fi hoặc 4G/5G).

### Các bước cài đặt nhanh
1. **Bước 1 — Tải tệp APK về điện thoại:**
   - Mở trình duyệt trên điện thoại Android (Chrome / Edge / Samsung Internet).
   - Truy cập [Landing Page StudentMart](https://studentmart.tungnt89.ggff.net) và bấm **Tải APK v1.0.0**, hoặc tải trực tiếp tại [StudentMart-v1.0.0.apk](https://github.com/L02-VibeCode/StudentMart/releases/download/v1.0.0/StudentMart-v1.0.0.apk).
   - Nếu trình duyệt hỏi xác nhận *"Tệp có thể gây hại"*, chọn **Vẫn tải xuống (Download anyway)**.
2. **Bước 2 — Cấp quyền cài đặt từ nguồn ngoài (chỉ làm 1 lần):**
   - Mở tệp `StudentMart-v1.0.0.apk` vừa tải trong thanh thông báo hoặc ứng dụng **Tệp của bạn (Files / My Files)**.
   - Nếu Android yêu cầu quyền bảo mật, bấm **Cài đặt (Settings)** → bật **Cho phép từ nguồn này (Allow from this source)** cho trình duyệt/trình quản lý tệp đang dùng → quay lại.
   - *(Thủ công trên Android 13+: vào **Cài đặt → Ứng dụng → Quyền truy cập đặc biệt → Cài đặt ứng dụng không xác định** và bật cho Chrome/Files).*
3. **Bước 3 — Cài đặt và mở ứng dụng:**
   - Bấm **Cài đặt (Install)** và chờ khoảng 10–15 giây.
   - Nếu **Google Play Protect** hiện cảnh báo ứng dụng chưa phát hành trên CH Play, chọn **Xem thêm chi tiết (More details)** → **Vẫn cài đặt (Install anyway)**.
   - Sau khi hoàn tất, bấm **Mở (Open)** để khởi chạy **StudentMart**.
4. **Bước 4 — Trải nghiệm ứng dụng:**
   - **Xem ngay không cần đăng nhập (Guest):** Lướt toàn bộ **503+ tin đăng có ảnh thật**, tìm kiếm, lọc theo loại tin (*Tin bán / Tìm mua / Trao đổi*), danh mục, khu vực Làng Đại học và khoảng giá.
   - **Đăng ký & trải nghiệm đầy đủ tính năng:** Chọn **Cá nhân → Đăng ký**, nhập email thật để nhận **mã OTP 6 chữ số qua Gmail**. Nếu đăng ký bằng email sinh viên `.edu.vn` thuộc **27 trường đại học hỗ trợ**, tài khoản sẽ tự động được cấp huy hiệu **Đã xác thực email trường** ngay lập tức.

### Xử lý sự cố thường gặp
- **Lỗi "Ứng dụng chưa được cài đặt / Xung đột gói":** Nếu máy đã từng cài bản APK thử nghiệm cũ hơn trước đó, hãy gỡ bản cũ rồi cài lại `StudentMart-v1.0.0.apk`.
- **Kiểm tra kết nối máy chủ:** Mở `https://studentmart-api.tungnt89.ggff.net/health` trên trình duyệt điện thoại — nếu trả về `{"status":"ok"}` nghĩa là máy chủ đang hoạt động bình thường.

---

## 3. Tính năng chính đã triển khai (`v1.0.0` — 100% API thật, 0 Mock)

Chuỗi giá trị cốt lõi: **Đăng tin → Tìm kiếm/Lọc → Xem chi tiết & Hồ sơ → Nhắn tin 1-1 → Tự giao dịch trực tiếp → Cập nhật trạng thái tin.**

| Nhóm chức năng | Mô tả triển khai thực tế |
|---|---|
| **Tài khoản & Bảo mật** | Đăng ký xác thực OTP 2 bước qua Gmail SMTP, tự động nhận diện và xác thực 27 trường ĐH `.edu.vn`, Đăng nhập/Đăng xuất, Quên mật khẩu (OTP), Đổi mật khẩu, lưu phiên an toàn bằng `SecureStore`. |
| **Hồ sơ cá nhân & Công khai** | Cập nhật tên, giới thiệu, SĐT, địa chỉ nơi ở, khu vực, tải ảnh đại diện trực tiếp lên Cloudinary; xem hồ sơ công khai người bán (`GET /api/v1/users/:id`) kèm huy hiệu xác thực và danh sách tin bán (không lộ email/SĐT riêng tư). |
| **Xác thực email trường** | Xác thực OTP tùy chọn cho 27 trường đại học (50 tên miền `.edu.vn` & subdomain), hiển thị huy hiệu xanh trên hồ sơ và khung chat. |
| **Khám phá, Tìm kiếm & Bộ lọc** | 3 loại tin (*Tin bán*, *Tìm mua*, *Trao đổi*), xếp hạng danh mục động từ Backend, bộ lọc đa tiêu chí (loại tin, danh mục, khu vực Làng ĐH, khoảng giá), phân trang cursor mượt mà. |
| **Đăng tin & Quản lý vòng đời tin** | Tải nhiều ảnh lên Cloudinary, xem trước định dạng giá màu xanh `vnđ`, tự động lưu bản nháp cục bộ khi có thay đổi, chuyển trạng thái *Đang hiển thị / Đã bán / Đã đóng / Xóa* ngay trên tab **Quản lý tin**. |
| **Chat 1-1 & An toàn** | Hội thoại gắn trực tiếp với tin đăng, badge số tin chưa đọc, cảnh báo khi đối phương chưa xác thực email trường, Báo cáo vi phạm và Chặn người dùng hai chiều tức thì. |
| **Trung tâm Thông báo & Push** | Thông báo 3 nhóm (*Tin nhắn*, *Tin đăng*, *Tài khoản*), đánh dấu đã đọc toàn bộ, Cài đặt bật/tắt thông báo lưu bền vững trên PostgreSQL và gửi đẩy qua Expo Push. |
| **Giám sát & Analytics** | Thu thập sự kiện tương tác, phễu đăng tin, lỗi API và báo cáo crash (`AppErrorBoundary` + Sentry Envelope) kèm lọc bỏ tự động dữ liệu nhạy cảm (PII). |

---

## 4. Công nghệ sử dụng & Kiến trúc mã nguồn

| Thành phần | Công nghệ chính | Vai trò |
|---|---|---|
| **Ứng dụng di động** | React Native 0.88.2, Expo SDK 58, TypeScript | Giao diện, quản lý trạng thái, lưu nháp, chọn ảnh, thông báo đẩy và đóng gói Android APK. |
| **Máy chủ Backend** | NestJS 11, Fastify, TypeORM, TypeScript | REST API v1, xác thực phiên/OTP, phân quyền, nghiệp vụ tin đăng, chat, thông báo, an toàn và analytics. |
| **Cơ sở dữ liệu** | PostgreSQL 18 (23 TypeORM Migrations) | Lưu trữ toàn bộ dữ liệu nghiệp vụ bền vững, ràng buộc khóa ngoại và chỉ mục tìm kiếm. |
| **Dịch vụ tích hợp** | Gmail SMTP, Cloudinary, Expo Push, Sentry | Gửi mã OTP thật, lưu trữ/tối ưu ảnh, gửi thông báo đẩy và giám sát ngoại lệ. |
| **Hạ tầng triển khai** | Synology NAS DS220+, Docker Compose, Cloudflare Tunnel & Pages | Vận hành Backend + DB 24/7 qua HTTPS và phân phối Landing Page tĩnh công khai. |

### Cấu trúc thư mục chính
StudentMart áp dụng kiến trúc 3 tầng (**Three-Layer Architecture**: `presentation / business / data`) tổ chức theo từng tính năng:

```text
StudentMart/
├── mobile/                 # Ứng dụng React Native + Expo (SDK 58)
│   ├── src/features/       # auth, profile, listings, chat, notifications, moderation, safety
│   ├── src/shared/         # theme, http, storage, media, analytics, ui
│   └── tests/              # 27 bộ unit tests (190 ca kiểm thử)
├── backend/                # Máy chủ NestJS 11 + Fastify + TypeORM
│   ├── src/modules/        # accounts, auth, users, listings, chat, notifications, moderation, verification, analytics
│   ├── src/shared/database/# 23 TypeORM migrations & cấu hình PostgreSQL
│   └── tests/              # 16 bộ unit tests (59 ca kiểm thử)
├── landing/                # Trang giới thiệu sản phẩm (React + Vite, triển khai Cloudflare Pages)
├── infra/                  # Cấu hình Docker Compose, mẫu biến môi trường và hướng dẫn deploy NAS
├── scripts/                # Script PowerShell tự động chạy dev, migration và deploy lên NAS
├── AI_ASSISTANCE.md        # Tài liệu công bố minh bạch việc sử dụng AI
└── README.md               # Tài liệu hướng dẫn tổng quan
```

---

## 5. Hướng dẫn cài đặt và chạy cục bộ (Local Development)

### Yêu cầu môi trường
- **Node.js** 22.13+ (hoặc 24.3+ / 26+) và **pnpm** 10.34.3.
- **PostgreSQL** 16+ (cài trực tiếp hoặc chạy qua Docker).

### Cài đặt nhanh
1. Sao chép tệp cấu hình mẫu và điền thông tin PostgreSQL, Gmail SMTP, Cloudinary:
   ```sh
   cp backend/.env.example backend/.env
   ```
   *(Đảm bảo đặt `DATABASE_URL` hợp lệ và `AUTH_RATE_LIMIT_SECRET` ngẫu nhiên tối thiểu 32 ký tự. Xem chi tiết tại [backend/README.md](backend/README.md)).*
2. Cài đặt phụ thuộc, khởi tạo cơ sở dữ liệu và chạy song song Backend + Mobile:
   ```sh
   pnpm run setup
   pnpm --filter studentmart-backend db:init
   pnpm run dev
   ```
   *(Trên Windows PowerShell, dùng `pnpm.cmd` nếu chính sách thực thi chặn `pnpm`.)*

### Các lệnh PowerShell hỗ trợ nhanh trên Windows
```powershell
.\scripts\run.ps1               # Chạy đồng thời Expo (Mobile) và NestJS (Backend)
.\scripts\run.ps1 --frontend    # Chỉ chạy Expo
.\scripts\run.ps1 --backend     # Chỉ chạy NestJS
.\scripts\add.ps1 TenMigration  # Sinh migration mới từ thay đổi entity
.\scripts\up.ps1                # Tạo database nếu thiếu và chạy các migration đang chờ
.\scripts\check.ps1             # Kiểm tra kết nối DB, bảng và độ khớp schema
```
*(Nếu Windows chặn chạy file `.ps1`, chạy kèm tiền tố: `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run.ps1`.)*

### Kết nối điện thoại thật trong mạng LAN (khi phát triển)
- Khi để trống `EXPO_PUBLIC_API_URL`, ứng dụng tự dùng địa chỉ IP mạng LAN của Metro ở cổng `3000`.
- Nếu muốn trỏ riêng tới địa chỉ khác hoặc máy chủ Production, khai báo biến `EXPO_PUBLIC_API_URL` trong `mobile/.env` rồi khởi động lại Expo. Xem thêm hướng dẫn tại [mobile/README.md](mobile/README.md).

### Chạy kiểm thử và kiểm tra đóng gói
```sh
pnpm --filter studentmart-backend exec vitest run tests/unit   # 16 suites — 59/59 PASS
pnpm --filter studentmart-mobile run typecheck                 # TypeScript — 0 lỗi
pnpm --filter studentmart-mobile exec vitest run tests/unit    # 27 suites — 190/190 PASS
pnpm --filter studentmart-mobile exec expo export --platform android  # Xuất bundle Hermes 795 modules
pnpm run build                                                 # Biên dịch Backend production
```

---

## 6. Quy trình cộng tác & Tài liệu Wiki

Nhóm quản lý công việc theo luồng **Backlog → To Do → In Progress → Review → Done** trên [GitHub Project #1](https://github.com/orgs/L02-VibeCode/projects/1). Mọi thay đổi đều đi qua nhánh tính năng (`feat/...`, `fix/...`, `chore/...`), kiểm tra kiểm thử tự động và review qua Pull Request trước khi hợp nhất vào `main`. Tuyệt đối không đưa tệp `.env`, mật khẩu, khóa bí mật hay dữ liệu cá nhân lên kho mã nguồn.

Toàn bộ tài liệu nghiên cứu người dùng, khảo sát, phân tích đối thủ, giả định (`A1–A5`), quyết định sản phẩm (`D01–D07`), User Stories (`US01–US13`), User Flows (`UF01–UF05`) và ma trận truy vết được lưu đầy đủ tại **[StudentMart GitHub Wiki](https://github.com/L02-VibeCode/StudentMart/wiki)**.

---

## 7. Nhóm thực hiện (`L02-VibeCode`)

| Họ và tên | Mã số sinh viên | Vai trò |
|---|---|---|
| Nguyễn Gia Khiêm | 2211572 | Nhóm trưởng |
| Phạm Trương Quân Bằng | 2210300 | Thành viên |
| Lưu Việt Đức | 2310779 | Thành viên |
| Nguyễn Minh Thái | 2313101 | Thành viên |
| Nguyễn Thanh Tùng | 2449106 | Thành viên |

- **Môn học:** CO3043 — Phát triển Ứng dụng Di động (HK261, Trường ĐH Bách khoa — ĐHQG TP.HCM).
- **Giảng viên hướng dẫn:** Hoàng Lê Hải Thanh.
- **GitHub Organization:** [L02-VibeCode](https://github.com/L02-VibeCode).
