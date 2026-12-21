# AI Assistance & Contribution Disclosure (`AI_ASSISTANCE.md`)

Tài liệu này công bố minh bạch việc sử dụng công cụ AI trong quá trình phát triển mã nguồn, kiểm thử và tài liệu cho dự án **StudentMart** (`L02-VibeCode/StudentMart`), tuân thủ **Mục 5 — AI Usage, Authorship, and Student Contributions** của Bài tập lớn 3 môn `CO3043`.

## 1. Quy ước mức độ đóng góp của AI

| Mức độ | Ý nghĩa |
|---|---|
| **L0 — Independent Work** | Sinh viên tự thực hiện hoàn toàn không có AI hỗ trợ. |
| **L1 — AI-Assisted Work** | AI gợi ý, giải thích, review hoặc hỗ trợ debug; sinh viên thực hiện phần chính. |
| **L2 — AI-Generated with Substantial Student Contributions** | AI sinh một phần mã/nội dung ban đầu; sinh viên định nghĩa yêu cầu, chỉnh sửa, tích hợp, kiểm thử và xác nhận trên thiết bị thật. |
| **L3 — Predominantly AI-Generated Work** | AI sinh phần lớn, sinh viên chỉnh sửa hạn chế *(nhóm không nộp sản phẩm ở mức L3 cho phần nghiệp vụ cốt lõi)*. |

---

## 2. Bảng công bố chi tiết theo Module & Hoạt động

| Module / Thành phần | Tệp / Thư mục chính | Công cụ AI & Mức độ | Đóng góp của AI | Đóng góp & Kiểm chứng của Sinh viên | Thành viên phụ trách | Bằng chứng (PR / Test) |
|---|---|---|---|---|---|---|
| **Định nghĩa sản phẩm, MVP & Thiết kế Figma (A1/A2)** | Figma Design System, `README.md`, `docs/contracts/` | None — **L0** | Không | Tự khảo sát sinh viên Làng ĐH, định nghĩa MVP, thiết kế toàn bộ màn hình & UI Kit trên Figma, xác định hợp đồng API OpenAPI. | Nhóm L02-VibeCode | Assignment 1 & 2 deliverables |
| **Kiến trúc hệ thống & Quy trình GitHub** | `backend/src/app.module.ts`, `backend/src/shared/database/`, `AGENTS.md` | Antigravity (Gemini), Codex — **L1** | Gợi ý cấu trúc phân tầng `presentation/business/data`, review migration TypeORM và hợp đồng OpenAPI. | Đánh giá phương án, quyết định kiến trúc NestJS + Fastify + PostgreSQL + React Native/Expo, quản lý GitHub Project #1 và review toàn bộ PR. | Stephen Nguyen, quangphan, Nguyễn Minh Thái, Tung Nguyen | GitHub Project #1, `pnpm test:contracts` (214/214 PASS) |
| **Xác thực, Đăng ký OTP, Quên/Đổi mật khẩu** | `backend/src/modules/auth/`, `backend/src/modules/accounts/`, `mobile/src/features/auth/` | Antigravity (Gemini), Codex — **L2** | Hỗ trợ sinh boilerplate controller/service OTP, màn hình 2 bước OTP & Quên/Đổi mật khẩu. | Cấu hình Gmail SMTP thật, kiểm duyệt luồng bảo mật (`scrypt`, thu hồi session, giới hạn thử OTP), bổ sung danh mục 27 trường ĐH `.edu.vn`, test trực tiếp qua Gmail & điện thoại thật. | Tung Nguyen, quangphan, Stephen Nguyen | PR `#176`, `#188`; `auth.test.ts`, `registration.test.ts` |
| **Khám phá công khai, Tìm kiếm, Bộ lọc, Đăng & Quản lý tin** | `backend/src/modules/listings/`, `mobile/src/features/listings/` | Antigravity (Gemini), Codex — **L2** | Hỗ trợ refactor UI theo Figma, tối ưu xếp hạng danh mục động, sửa lỗi nháy form đăng tin và redesign Quản lý tin. | Đối chiếu từng màn hình với Figma, phát hiện lỗi nháy phím ảo & thiếu ảnh seed trên điện thoại thật, yêu cầu chỉnh sửa UX, kiểm chứng 503 tin đăng có ảnh thật & nghiệm thu toàn bộ luồng. | Tung Nguyen, Nguyễn Minh Thái, xuanthu-git | PR `#176`, `#179`, `#180`, `#188`; `listing-*.test.ts` |
| **Hồ sơ cá nhân, Ảnh đại diện, Hồ sơ công khai & Xác thực trường** | `backend/src/modules/users/`, `backend/src/modules/verification/`, `mobile/src/features/profile/` | Antigravity (Gemini), Codex — **L2** | Hỗ trợ tạo `UsersModule` (`GET /api/v1/users/:id`), nối Cloudinary upload ảnh đại diện trực tiếp và API xác thực email trường. | Cấu hình Cloudinary & Gmail SMTP, kiểm tra phân quyền dữ liệu công khai/riêng tư (không lộ email/SĐT), test trực tiếp upload ảnh & xác thực OTP trên điện thoại. | Tung Nguyen, Stephen Nguyen | PR `#176`, `#184`; `users.service.test.ts`, `public-user-profile.test.ts` |
| **Chat 1-1, Thông báo, Cài đặt thông báo, Báo cáo & Chặn** | `backend/src/modules/chat/`, `notifications/`, `moderation/`, `mobile/src/features/chat/`, `notifications/`, `moderation/`, `safety/` | Antigravity (Gemini), Codex — **L2** | Hỗ trợ nối API thật thay thế toàn bộ file mock cũ, bổ sung `NotificationPreference`, `DevicePushToken` và sửa lỗi render loop Cài đặt thông báo. | Phát hiện lỗi chặn 2 chiều, cảnh báo chưa xác thực trong chat, lỗi `Maximum update depth exceeded` trên máy thật; nghiệm thu tương tác 2 tài khoản thật và xóa 100% file mock. | quangphan, Tung Nguyen, Stephen Nguyen | PR `#171`, `#182`, `#186`, `#188`; `notifications.test.ts`, `chat-repository.test.ts` |
| **Giám sát ứng dụng & Usage Analytics (Mục 4.3)** | `backend/src/modules/analytics/`, `mobile/src/shared/analytics/` | Antigravity (Gemini) — **L2** | Hỗ trợ xây dựng `AnalyticsModule`, migration `AnalyticsEvent`, `analytics-client.ts`, `AppErrorBoundary` và tích hợp Sentry Envelope. | Lựa chọn bộ chỉ số tương tác & độ tin cậy phù hợp đề bài, xác minh lọc bỏ PII/secret, kiểm thử live `/api/v1/analytics/events` & `/summary` trên NAS thật. | Tung Nguyen | PR `#190`; `analytics.service.test.ts`, `analytics-client.test.ts` |
| **Triển khai Backend trên Synology NAS & Build Android APK** | `infra/compose.nas.yml`, `infra/DEPLOY_NAS.md`, `mobile/app.json`, `mobile/eas.json` | Antigravity (Gemini) — **L1** | Gợi ý kiến trúc Docker Compose + Cloudflare Tunnel, cấu hình `eas.json` và hỗ trợ debug lỗi env production / chậm build trên NAS. | Cung cấp hạ tầng Synology DS220+ & domain `tungnt89.ggff.net`, cấu hình Cloudflare Tunnel, vận hành Container Manager, nạp database và xác minh HTTPS 4G/5G + cài đặt APK thật. | Tung Nguyen | Live `https://studentmart-api.tungnt89.ggff.net/health`, EAS Build APK `v1.0.0` |
| **Kiểm thử người dùng (≥ 5 người ngoài nhóm) & Phân tích phản hồi** | `script-test.md`, `report/` | None — **L0** | Không | Nhóm trực tiếp tổ chức cho sinh viên ngoài nhóm cài APK và sử dụng thật, quan sát, thu thập khảo sát và phân tích kết quả. | Toàn nhóm L02-VibeCode | Biên bản test & khảo sát trong báo cáo |
| **Báo cáo cuối kỳ & Tài liệu** | `report/`, `README.md`, `landing/` | Antigravity (Gemini), ChatGPT — **L1** | Hỗ trợ rà soát cấu trúc, chính tả, đối chiếu checklist Assignment 3. | Tự tổng hợp số liệu thực tế, ảnh chụp thật, phân tích đánh giá và chịu trách nhiệm toàn bộ nội dung nộp. | Toàn nhóm L02-VibeCode | `GROUP_NAME_report.pdf` |

---

## 3. Quy trình kiểm chứng mã nguồn có AI hỗ trợ

Mọi thay đổi có sự hỗ trợ của AI đều đi qua quy trình kiểm soát của nhóm trước khi merge vào `main`:
1. **Review theo Pull Request**: Tách nhánh riêng theo GitHub Issue, không push trực tiếp lên `main`, thành viên review diff trước khi approve/merge.
2. **Kiểm thử tự động bắt buộc**:
   - Backend unit tests: `pnpm --filter studentmart-backend exec vitest run tests/unit` (**59/59 PASS**)
   - Mobile typecheck & unit tests: `pnpm --filter studentmart-mobile run typecheck && pnpm --filter studentmart-mobile test` (**190/190 PASS**)
   - OpenAPI contract tests: `pnpm run test:contracts` (**214/214 PASS**)
   - Android bundle export: `pnpm --filter studentmart-mobile exec expo export --platform android` (**PASS — 795 modules**)
3. **Kiểm thử thực tế trên thiết bị di động & máy chủ thật**: Xác minh bằng chứng thực tế trên điện thoại Android/iOS và backend triển khai công khai tại `https://studentmart-api.tungnt89.ggff.net`.
