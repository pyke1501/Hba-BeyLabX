# HBA BeyLab X

Ứng dụng web offline-first dành cho người chơi **Beyblade X**: quản lý kho linh kiện đầy đủ (`BX / UX / CX / CX Expand`), lắp ráp combo & deck 3on3, lưu lịch sử đấu thực chiến, tra cứu & đồng bộ Meta mới nhất và benchmark tự động để tìm ra combo có tỉ lệ thắng ổn định nhất.

## Tính năng chính

- **Trang chủ & Benchmark (`DashboardView` & `ComparisonView`)**
  - Xếp hạng combo cá nhân theo **Điểm Tin Cậy (Wilson Score Lower Bound, z = 1.645)** kết hợp hiệu số điểm mỗi ván (`netPointDiff`), tránh sai lệch khi số ván test còn ít.
  - Tự động đề xuất **Đội hình 3on3 tối ưu** đạt chuẩn không trùng Blade / Ratchet / Bit (kèm kiểm tra số lượng module CX trong Kho khi bật lọc sở hữu).
  - Phân tích đối đầu theo hệ (`Attack`, `Defense`, `Stamina`, `Balance`), theo Blade đối thủ, hiệu suất từng linh kiện riêng lẻ và so sánh trực tiếp biến thể **A/B** trên cùng tập đối thủ (`ComparisonView`).
- **Ghi trận sân đấu & Lịch sử (`FieldLogger` & `MatchTrackerView`)**
  - Giao diện chấm điểm 2 bên trực quan cho sân đấu (`Xtreme +3`, `Burst +2`, `Over +2`, `Spin +1`, `Hòa 0`), hoàn tác ván vừa ghi và tự động lưu trận nháp (`fieldDraft`) nếu lỡ đóng trang.
  - Hỗ trợ thể thức `FirstTo4`, `FirstTo7`, `Deck3on3`, `Sparring` cùng nút chọn nhanh đối thủ Meta và bộ lọc lịch sử.
  - Cả form ghi trận thường và ghi nhanh theo deck đều lưu nháp khi đổi tab hoặc tải lại. Nháp có trong bản sao lưu JSON.
- **Xưởng Build Combo & Deck 3on3 (`BuilderView`)**
  - Hỗ trợ chọn rõ cấu hình:
    - **BX / UX (3 món)**: `Blade + Ratchet + Bit` (hỗ trợ cả Blade tích hợp Ratchet như `Bullet Griffon` và Fusion Ratchet tích hợp Bit như `Operate`).
    - **CX (5 món)**: `Lock Chip + Main Blade + Assist Blade + Ratchet + Bit`.
    - **CX Expand (6 món)**: `Lock Chip + Metal Blade + Over Blade + Assist Blade + Ratchet + Bit`, tách riêng ô chọn **Over Blade** và **Assist Blade**.
  - Đổi cấu hình giữ nguyên các part còn tương thích, tự xóa part không hợp lệ (`Over Blade` khi rời `Metal Blade`), báo lỗi trực tiếp tại ô thiếu/sai, đánh dấu combo cũ thiếu Over Blade là `Chưa xác định`, và vẫn cho lưu cấu hình hợp lệ khi thiếu số đo cân nặng cộng đồng (`Chưa đầy đủ`).
  - Kiểm tra tự động luật giải đấu **Deck 3on3** (0 trùng Blade / Ratchet / Bit).
  - Combo thiếu part hoặc không tương thích không thể vào deck mới. Kiểm tra tồn kho là tùy chọn riêng khi đề xuất deck.
- **Meta Beyblade X mới nhất (`MetaView`)**
  - Snapshot Meta BX / UX / CX / CX Expand mới nhất (`2026.12.2`) kèm 3on3 Blueprint Deck và trạng thái đủ linh kiện theo Kho.
  - Thẻ gọn hiển thị nhãn `CX` / `CX Expand`, ghi chú ảnh đại diện (`Ảnh: Main Blade` / `Ảnh: Metal Blade`) và phần mở rộng `Xem đủ linh kiện`.
  - Hỗ trợ 3 cách tự cập nhật Meta: **Nhập nhanh dạng chữ**, **Import file/dán JSON**, hoặc **Fetch từ JSON URL / `/meta-latest.json`**.
- **Kho linh kiện & Sao lưu dữ liệu (`InventoryDataView`)**
  - Hiển thị toàn bộ **289 linh kiện** từ catalogue với **7 bộ lọc**: `Tất cả`, `Blades`, `Assist Blade (19)`, `Over Blade (8)`, `Lock Chip (30)`, `Ratchets`, `Bits`.
  - Tìm kiếm theo tên, bí danh hoặc ký hiệu (`shortCode`, vd: `H`, `B`, `W`, `I`), xem khối lượng (`Chưa có số đo` khi thiếu), độ tương thích, combo Meta dùng linh kiện và ngày cập nhật của từng combo, đánh dấu sở hữu 1 chạm hoặc nhập số lượng CX, thêm Blade tùy chỉnh và Export/Import JSON sao lưu offline qua **IndexedDB** (`localStorage` fallback).

## Công nghệ & Giao diện

Họa tiết trống đồng hiển thị ở cả chế độ sáng và tối trên nền trang, khối **Hồ sơ thi đấu Beyblade X** và khung xem trước combo. Lớp chuyển màu trong từng khung hòa vào màu nền để chữ dễ đọc.

- **React 18** + **TypeScript 5.6** (`strict: true`) + **Vite 6**
- **Tailwind CSS v4** với giao diện **HBA Lookbook 2026** (đen than, vàng đồng và kem giấy, có chế độ sáng/tối). Tiêu đề và lời dẫn dùng [Be Vietnam Pro](https://fontsource.org/fonts/be-vietnam-pro) đóng gói cục bộ, gồm cả bộ ký tự tiếng Việt. Nút, biểu mẫu và bảng điểm dùng Segoe UI hoặc font sans của hệ thống. Thanh điều hướng nằm dưới trên điện thoại và trên ở desktop.
- Nút **VI / EN** cạnh nút sáng/tối đổi ngôn ngữ giao diện và phần hướng dẫn Meta tích hợp. Ứng dụng nhớ lựa chọn trên thiết bị và giữ nguyên nội dung bạn tự nhập.
- **Lucide React** + khung ảnh dùng chung [`PartImage`](src/components/PartImage.tsx) căn giữa giữ đúng tỉ lệ (`object-contain`).
- **Vitest 5** cho kiểm tra luồng dữ liệu, giới hạn dữ liệu nhập và ảnh catalogue.

## Cài đặt & Chạy local

```bash
npm ci
npm run dev
```

Các lệnh kiểm tra:

```bash
npm test      # Chạy toàn bộ unit & asset tests (Vitest)
npm run build # Kiểm tra TypeScript (tsc -b) và build production vào dist/
npm run preview
```

Bản production chuẩn bị trang, ảnh catalogue, font và Meta tích hợp để mở lại khi mất mạng. Hãy mở ứng dụng khi có mạng và để trình duyệt tải xong tài nguyên trước khi dùng tại sân. Service worker chạy trên HTTPS hoặc localhost. Feed Meta bên ngoài cần kết nối mạng.

## Chạy backend Node.js và SQL Server (MSSQL)

Dùng Node.js 24 và Microsoft SQL Server (2019+/Azure SQL). Sao chép `.env.example` thành `.env`, tạo database `BeyLabX` (có thể chạy `scripts/sqlserver-setup.sql` trong SSMS/Azure Data Studio hoặc tạo DB trống rồi để migration tự tạo bảng) và điền thông tin kết nối (`MSSQL_CONNECTION_STRING` hoặc `DB_SERVER`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`). Sau đó chạy:

```bash
npm install
npm test
npm run build
npm run db:migrate
npm start
```

Mở **http://localhost:3000**. Backend phục vụ giao diện và API cùng địa chỉ. Migration T-SQL trong `migrations/` tự chạy khi server khởi động (bỏ qua các file đã ghi trong `dbo.schema_migrations`), và có thể chạy riêng bằng `npm run db:migrate`. `npm run dev` chỉ chạy giao diện Vite. Muốn thử đăng nhập và API, dùng `npm start` sau khi build.

Khi chạy trên máy chủ, đặt backend sau reverse proxy HTTPS. Đặt `APP_ORIGIN` bằng origin công khai, rồi tạo OAuth client loại Web application với URI chuyển hướng `<APP_ORIGIN>/api/auth/callback`. Điền `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` vào môi trường máy chủ. [Thiết lập đăng nhập Google](https://developers.google.com/identity/openid-connect/openid-connect#appsetup)

Chọn **Đăng nhập** trên thanh đầu trang. Ở máy giữ dữ liệu cũ, chọn **Chép dữ liệu từ hồ sơ khách** rồi **Lưu lên cloud**. Ở thiết bị khác, tải bản cloud lần đầu. Sau đó, thay đổi trong giao diện đồng bộ qua API hồ sơ khi có mạng. Hồ sơ đã mở vẫn lưu được nháp trong IndexedDB khi mất mạng. Khi chưa cấu hình Google OAuth, app vẫn chạy với hồ sơ khách.

Mỗi tài khoản có phiên bản đồng bộ (`revision`) trong `dbo.users`, và dữ liệu của từng chức năng được lưu tách riêng theo bảng quan hệ trên SQL Server (`dbo.sessions`, `dbo.combos`, `dbo.decks`, `dbo.matches`, `dbo.match_rounds`, `dbo.inventory_items`, `dbo.custom_parts`, `dbo.meta_settings`, `dbo.meta_combos`, `dbo.meta_decks`, `dbo.user_drafts`). Cách lưu theo transaction này cho phép đồng bộ nhiều mục cùng lúc, ví dụ lưu trận và xóa nháp trong một lần ghi. Máy cũ không thể ghi đè bản mới hơn. Giới hạn nhập và đồng bộ bản sao lưu là **25 MiB**. Nếu đổi domain, hãy xuất JSON ở domain cũ và nhập ở domain mới vì trình duyệt lưu dữ liệu theo origin.

### API

| Đường dẫn | Phương thức | Dữ liệu |
|---|---|---|
| `/api/health`, `/api/catalogue` | GET | Trạng thái database và catalogue công khai |
| `/api/auth/login`, `/api/auth/callback`, `/api/session` | GET | Luồng Google và phiên hiện tại |
| `/api/auth/logout` | POST | Kết thúc phiên |
| `/api/profile`, `/api/backup` | GET, PUT | Đồng bộ hồ sơ và sao lưu JSON |
| `/api/matches`, `/api/combos`, `/api/decks` | GET, POST | Danh sách và tạo bản ghi |
| `/api/{matches,combos,decks}/:id` | GET, PUT, DELETE | Đọc, thay thế hoặc xóa bản ghi |
| `/api/inventory`, `/api/custom-parts`, `/api/drafts`, `/api/meta` | GET, PUT | Kho, part tự tạo, nháp, thiết lập Meta |
| `/api/benchmark` | GET | Thống kê combo và linh kiện |

API dữ liệu yêu cầu cookie phiên và header `X-BeyLab-Account` bằng ID trả về từ `GET /api/session`. API lấy tài khoản từ phiên và đối chiếu header trước khi truy cập SQL Server. Ghi dữ liệu cần `If-Match` chứa phiên bản ở dạng `"0"`, `"1"`, v.v. và cùng origin. GET trả `{ revision, data }` cho hồ sơ và tài nguyên. Ghi thành công trả phiên bản mới. Khi nhận `409`, tải phiên bản mới trước khi gửi lại. `/api/profile` nhận toàn bộ state hoặc JSON backup. `/api/backup` dùng cấu trúc backup với `app`, `schemaVersion` và `data`.

PUT cho kho nhận trực tiếp đối tượng inventory. Custom parts nhận `customBlades`, `customRatchets`, `customBits`. Drafts nhận `matchDraft` và `fieldDraft` với giá trị `null` để xóa nháp. Meta nhận `metaSnapshot` và `metaFeedUrl`. Feed Meta vẫn giới hạn 2 MiB, timeout 10 giây và URL HTTPS cùng site hoặc từ `raw.githubusercontent.com`.

## Cấu trúc thư mục

- `src/types/beyblade.ts` — Kiểu dữ liệu cốt lõi cho linh kiện, combo, trận đấu, meta và benchmark.
- [Catalogue linh kiện](src/data/catalogue.json) — Dữ liệu chuẩn gồm 289 mẫu (ID, ký hiệu, bí danh, bản phát hành, ảnh, số đo, tương thích và nguồn). Builder, Kho và Meta dùng chung qua `src/data/parts.ts` và `src/data/partImages.ts`.
- [Báo cáo đối chiếu catalogue](docs/catalogue/README.md) — Số liệu theo loại, danh sách còn thiếu số đo và ảnh đối chiếu.
- `public/part-images/` & `public/part-image-credits.md` — Ảnh `.webp` cục bộ và nguồn ảnh cho từng ID trong catalogue.
- `src/data/meta.ts` & `public/meta-latest.json` — Snapshot Meta mới nhất (`LATEST_META_SNAPSHOT`) & JSON đồng bộ tĩnh.
- `src/db/storage.ts` — Lưu trữ IndexedDB/localStorage, di trú dữ liệu cũ, Export/Import JSON và `parseQuickMetaText`.
- `src/engine/`:
  - `assembly.ts` — Kiểm tra lắp ráp, tính khối lượng dùng chung (`inspectAssembly`), kiểm tra tồn kho CX (`enoughModules`) và mô tả chi tiết thứ tự linh kiện (`describeComboAssembly`).
  - `benchmark.ts` — Bộ máy tính toán Wilson score, thống kê matchup và gợi ý Deck 3on3.
  - `comparison.ts` — So sánh biến thể A/B theo đối thủ chung từng ván.
- `src/components/` — Các màn hình & component dùng chung (`DashboardView`, `ComparisonView`, `FieldLogger`, `MatchTrackerView`, `MetaView`, `BuilderView`, `InventoryDataView`, `ComboAssemblyBreakdown`, `PartImage`, `Badges`).
- `src/components/MatchCard.tsx` — Hiển thị và chỉnh thông tin đối thủ trong lịch sử trận.
- `scripts/build-offline.mjs` và `scripts/offline-worker.js` — Sinh service worker và danh sách tài nguyên theo từng bản build.
- `scripts/sqlserver-setup.sql` — Script T-SQL tạo database `BeyLabX` và các bảng ban đầu trên SQL Server (SSMS/sqlcmd).
- `server/` và `migrations/` — Backend Node.js, các API và migration T-SQL cho SQL Server.
- `tests/partImages.test.ts` — Kiểm tra 100% ID catalogue có ảnh cục bộ hợp lệ.
- `AGENTS.md` — Tài liệu kiến trúc, luồng end-to-end, quy ước code và quy trình bắt buộc cập nhật doc sau mỗi lần nâng cấp.

## Quy trình cập nhật sau mỗi lần nâng cấp

Mỗi lần nâng cấp tính năng, catalogue, meta hoặc giao diện, cần thực hiện đủ 3 bước:
1. **Kiểm tra nối thông luồng liên quan**: `catalogue.json` / `storage.ts` (giữ tương thích dữ liệu & backup cũ) -> `Kho` (lọc, tìm theo tên & ký hiệu, đánh dấu sở hữu) -> `Builder` (chọn cấu hình `BX/UX`, `CX`, `CX Expand`, kiểm tra tương thích, xử lý thiếu số đo) -> `Meta` & `Deck 3on3` & `Dashboard` (hiển thị qua `ComboAssemblyBreakdown`).
2. **Cập nhật đồng bộ tài liệu**: cập nhật `AGENTS.md`, `README.md` và `docs/catalogue/README.md` (nếu đổi dữ liệu catalogue).
3. **Xác nhận kiểm thử**: thêm/cập nhật test tương ứng, chạy `npm test`, `npm run build` và kiểm tra giao diện thực tế ở cả desktop lẫn mobile (`390px`).
