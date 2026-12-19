# T12 — Kiểm thử tích hợp API chat

Ngày 13/12/2026, cả 4 kịch bản trong [chat-flow.test.ts](../../backend/tests/integration/chat-flow.test.ts) đều đạt trên nền T10 `40c3daa`. Các client mô phỏng gọi HTTP thật qua `authApp` với NestJS, Fastify và PostgreSQL. Kịch bản đổi tài khoản dùng lại mã quản lý phiên của mobile.

## Kết quả theo kịch bản

| Kịch bản | Bằng chứng từ lần chạy local | Kết quả |
| --- | --- | --- |
| 1. Hai chiều và mất phản hồi | Mở lần đầu trả 201, mở lại trả 200 cùng ID. Cả hai xem được chi tiết khi inbox còn trống. A polling từ 0, số chưa đọc ở inbox và tổng cùng giảm từ 1 về 0 sau khi đọc. B nhận riêng tin trả lời, bỏ qua phản hồi lần gửi tiếp theo và gộp tin qua `clientMessageId` khi polling. Gửi lại cùng khóa trả 201 với `Idempotency-Replayed: true`, đổi nội dung trả 409. Hai bên thấy cùng 3 tin theo thứ tự, chỉ người gửi thấy khóa của mình. | Đạt |
| 2. Lịch sử và inbox | Với 11 tin xen kẽ, tải lùi bằng `before` và polling từ `after=0` đều cho 3 trang có 4, 4 và 3 tin. Ghép lại khớp từng tin đã gửi. Inbox của A có 3 hội thoại trên 2 trang với `limit=2`. Tin mới đưa hội thoại cuối lên đầu. Tổng chưa đọc bằng tổng hai trang, tăng từ 3 lên 4. | Đạt |
| 3. Vòng đời và quyền | B, C cùng liên hệ một tin. Truy cập chéo và admin ngoài hội thoại nhận 403 khi xem chi tiết, đọc lịch sử, gửi hoặc đánh dấu đọc. Khi tin chuyển sang `CLOSED`, hai bên vẫn nhắn được, D mở mới nhận 409. Khi tin chuyển sang `REMOVED`, chi tiết và inbox của cả hai có `canSend=false`. Gửi trả 409 `CONVERSATION_READ_ONLY`, lịch sử và đánh dấu đọc vẫn dùng được. | Đạt |
| 4. Đổi tài khoản | B đăng xuất, kho phiên cục bộ trống. Sau khi PostgreSQL ghi nhận thu hồi phiên, cả 7 thao tác chat với phiên cũ trả 401. C chỉ thấy hội thoại của C. Khi kết quả inbox của B được chuyển tới muộn, `runPrivate` trả lỗi `STALE_SESSION`. B đăng nhập lại trên cùng coordinator và thấy đúng hội thoại cũ. | Đạt |

## Đối chiếu hợp đồng

Mỗi phản hồi chat trong 4 kịch bản đi qua Ajv và `ajv-formats`. Test tra [OpenAPI chat](../contracts/chat.openapi.yaml) bằng đường dẫn mẫu, phương thức và mã HTTP cụ thể. Phạm vi gồm mở hội thoại, inbox, tổng chưa đọc, chi tiết, lịch sử, gửi và đánh dấu đọc. Các mã dưới đây là những mã đã nhận trong T12.

| Đường dẫn sau `/api/v1` | GET | POST |
| --- | --- | --- |
| `/conversations` | 200, 401 | 200, 201, 401, 409 |
| `/conversations/unread-count` | 200, 401 | — |
| `/conversations/{conversationId}` | 200, 401, 403 | — |
| `/conversations/{conversationId}/messages` | 200, 401, 403 | 201, 401, 403, 409 |
| `/conversations/{conversationId}/read` | — | 200, 401, 403 |

Test kiểm JSON và `Cache-Control: no-store` cả khi có lỗi. Riêng lần gửi thành công, test kiểm `Idempotency-Replayed` bằng `false` khi gửi mới và `true` khi gửi lại. Phản hồi bị bỏ qua ở kịch bản 1 vẫn được kiểm tại lớp HTTP. Client lấy ID tin từ polling. Mốc đánh dấu đã đọc lấy từ trang đã nhận. Khi `nextCursor` là `null`, lần polling sau dùng `seq` lớn nhất đã thấy.

## Môi trường và lệnh chạy

Windows, Node.js 24.11.1, pnpm 10.34.3, PostgreSQL 16.16, database local `student-mart` trên cổng 5444. Đã có 12 migration tới `AddChat1796930659840`. T12 không thêm migration. Mỗi ca tạo dữ liệu bằng UUID riêng và dọn theo ID sau khi chạy. Kiểm tra sau cả bộ test ghi nhận 0 tài khoản, tin đăng, danh mục và khu vực mang dấu hiệu dữ liệu thử T12.

Chạy từ gốc repo với database tích hợp đã chuẩn bị.

| Lệnh | Kết quả local |
| --- | --- |
| `pnpm --filter studentmart-backend exec vitest run tests/integration/chat-flow.test.ts` | 4/4 đạt |
| `pnpm --filter studentmart-backend typecheck` | Đạt |
| `pnpm --filter studentmart-backend build` | Đạt |
| `pnpm --filter studentmart-backend test` | 39 đạt trong 11 file |
| `pnpm --filter studentmart-backend test:integration` | 75 đạt, 1 bỏ qua trong 25 file. So với nền T10 tăng 4 ca đạt. Ca bỏ qua vẫn là kiểm thử Cloudinary thật trong `avatar-cleanup-smoke.test.ts`. |
| `pnpm run test:contracts` | 175/175 đạt |

## Giới hạn và phần chờ nghiệm thu

- Các kết quả trên xác nhận những phản hồi đã quan sát và luồng client mô phỏng. Không bao phủ mọi tổ hợp lỗi mà OpenAPI định nghĩa.
- Kịch bản 4 dùng `createAuthApi`, `createAuthCoordinator` và `createCredentialStore` với bộ nhớ tạm. Chưa kiểm client chat T11 phân tích dữ liệu, cập nhật trạng thái, hiển thị hay thao tác trên thiết bị thật.
- Bản `origin/main` có sẵn tại máy khi chạy là `69070c0`, chưa có T16 và T13. Trước khi mở PR vào `main`, cần kiểm lại `origin/main`. Nếu đã có T16, bổ sung luồng chặn và bỏ chặn. Nếu đã có T13, kiểm thông báo khi gửi và gửi lại. Cả hai phần hiện chờ nghiệm thu.
