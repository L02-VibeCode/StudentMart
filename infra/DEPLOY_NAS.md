# Hướng dẫn Deploy StudentMart lên Synology NAS DS220+ (dùng sẵn `postgresql_nas`)

## Bước 1: Tạo database `studentmart` & nạp dữ liệu vào `postgresql_nas`
Bạn có thể dùng **DBeaver / pgAdmin** trên máy tính kết nối vào `192.168.1.200` (port của `postgresql_nas`):
1. Tạo database mới tên **`studentmart`**.
2. Chạy / Restore file **`studentmart-db.sql`** (ở root dự án) vào database `studentmart` (chứa đủ 23 migrations + 501 tin đăng có ảnh + 27 trường ĐH).

*(Hoặc nếu dùng SSH trên NAS):*
```bash
docker exec -i postgresql_nas psql -U postgres -c "CREATE DATABASE studentmart;"
docker exec -i postgresql_nas psql -U postgres -d studentmart < /volume1/docker/studentmart/studentmart-db.sql
```

## Bước 2: Copy mã nguồn lên `\\192.168.1.200\docker\studentmart`
1. Tạo thư mục `\\192.168.1.200\docker\studentmart`.
2. Copy vào đó các thư mục/file: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `backend/`, `mobile/package.json`, `docs/contracts/`, `infra/` (KHÔNG cần copy `node_modules/`).
3. Copy `infra\nas.env.example` thành **`infra\nas.env`** và điền đủ:
   - `DATABASE_URL=postgres://<user>:<pass>@192.168.1.200:<port_postgresql_nas>/studentmart`
   - `CLOUDFLARE_TUNNEL_TOKEN=eyJhIjoi...`
   - `AUTH_RATE_LIMIT_SECRET`, `CLOUDINARY_*`, `SMTP_*`, `MAIL_FROM` (copy từ `backend/.env` trên máy tính).

## Bước 3: Chạy Project trên NAS (chỉ 2 container: `api` + `tunnel`)
- **Cách 1 (SSH vào NAS — nhanh nhất)**:
  ```bash
  cd /volume1/docker/studentmart/infra
  docker compose --env-file nas.env -f compose.nas.yml up -d --build
  ```
- **Cách 2 (Giao diện Container Manager trên DSM)**:
  - Mở **Container Manager → Project → Create** → đặt tên `studentmart-nas`, chọn Path `/docker/studentmart/infra`, chọn file `compose.nas.yml` → Next → Build & Start.
  *(Lưu ý: với giao diện Container Manager, copy nội dung `infra/nas.env` sang thêm 1 bản tên `infra/.env` để Container Manager tự đọc biến `${CLOUDFLARE_TUNNEL_TOKEN}`).*

## Bước 4: Gắn Public Hostname trên Cloudflare
1. Quay lại trang **Cloudflare Zero Trust → Networks → Tunnels → `studentmart-nas`** → thấy **Connected** màu xanh → bấm **Continue** (hoặc **Configure → Public Hostname → Add a public hostname**):
   - **Subdomain**: `studentmart-api` · **Domain**: `tungnt89.ggff.net`
   - **Service Type**: `HTTP` · **URL**: `api:3000` → **Save**.
2. Kiểm tra trên điện thoại bằng **4G/5G**:
   - `https://studentmart-api.tungnt89.ggff.net/health` → trả `{"status":"ok"}`.
