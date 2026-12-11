# Lịch sử rà soát & sửa lỗi — Enterprise Collaboration & Analytics Platform for SMEs

File này gộp lại **toàn bộ các đợt rà soát/sửa lỗi** của dự án (backend, frontend, hạ tầng, và
`ecap-mobile`) thành 1 dòng thời gian duy nhất, dễ tra cứu. Đây là bản **tóm tắt điều hướng** —
chi tiết kỹ thuật đầy đủ (file:line, kịch bản tái hiện, đoạn code trước/sau) vẫn nằm ở:
- `Doc/Technical_Spec.md` → mục "Lịch sử thay đổi tài liệu" (backend/frontend/hạ tầng), và
- `Doc/ECAP_Mobile.md` → mục "Lịch sử thay đổi tài liệu" (riêng `ecap-mobile`).

Mỗi mục dưới đây có dòng "Chi tiết:" trỏ tới đúng vị trí trong 2 file trên khi cần đào sâu.

---

## 18/07/2026 — Khởi tạo tài liệu kỹ thuật

Tạo `Technical_Spec.md`: kiến trúc tổng thể, tech stack, 6 service MVP, thiết kế event-driven
(Outbox + Kafka), schema DB, AuthN/AuthZ, quy ước API, hạ tầng Docker, bảo mật, kiểm thử, CI/CD,
NFR, cấu trúc repo.

## 21/07/2026 — Review toàn diện lần 1 (vai trò giảng viên phản biện)

- Bổ sung `TaskStatusHistory`, event `task.deleted`/`project.deleted`.
- Bucket MinIO chuyển sang **private**; làm rõ `FileShare` khi đó chỉ mang tính hiển thị.
- Xác thực nội bộ Gateway→Service qua `x-internal-secret`; thu hồi access token qua Redis khi
  deactivate; refresh token chuyển sang cookie httpOnly; RBAC guard áp dụng cho cả GET.
- Quy tắc mạng: chỉ `web`/`gateway` expose port ra host.
- **Bổ sung sau rebuild (cùng ngày):** 2 lỗi chỉ lộ ra khi chạy thật — Document Service dùng
  chung 1 endpoint MinIO cho cả nội bộ lẫn presigned URL (tách `MINIO_PUBLIC_ENDPOINT`); healthcheck
  `web` phân giải nhầm `::1` (IPv6) thay vì `127.0.0.1`.

*Chi tiết: Technical_Spec.md, mục "21/07/2026".*

## 22/07/2026 — 4 lỗi từ kiểm thử thật của người dùng

`PaginationQueryDto.limit` trần quá thấp (100→500); `GET /roles` thiếu `permissionKeys` (sập
trang Vai trò & Phân quyền); Notification Service thiếu field `id` (đánh dấu đã đọc luôn gọi
`id=undefined`); `fetchFolders()` giả định sai hình dạng response.

## 22/07/2026 (bổ sung) — Lệch hợp đồng field name Document Service ↔ Frontend

`parentFolderId` (BE) vs `parentId` (FE) cho thư mục; `fileName`/`sizeBytes`/`currentVersion` (BE)
vs `name`/`size`/`version` (FE) cho tệp — sửa bằng lớp chuẩn hoá `mapFolder`/`mapFile` ở frontend,
không đổi field backend. Phát hiện thêm: 4/5 service gọi `enableCors()` không tham số → wildcard
CORS kết hợp `credentials: true` vi phạm spec — gỡ khỏi 4 service, chỉ Gateway xử lý CORS.

## 22/07/2026 (bổ sung lần 2) — Dropdown bị cắt, xem/tải file, nút Back, tìm kiếm, hồ sơ cá nhân

Menu tệp không hiện (Dropdown bị `overflow` của bảng cha cắt mất) — chuyển sang React Portal;
thêm `disposition=inline|attachment` cho tải file; `currentFolderId` chuyển sang query param để
nút Back hoạt động đúng; xây `useGlobalSearch()` (tìm kiếm client-side); thêm trang Hồ sơ cá nhân
mới (`/profile`).

## 22/07/2026 (review toàn dự án) — 194/194 test qua

**Nghiêm trọng:** đăng xuất không thực sự thu hồi phiên (đọc token sai nguồn sau khi chuyển sang
cookie httpOnly); `GET /tasks` không bao giờ trả `assignees`; tên người viết bình luận không hiện
(field `authorUserId` vs `authorId`).

**Nghiêm trọng vừa:** race condition rotate refresh token; timing side-channel ở đăng nhập; thiếu
guard trên `GET /roles`; không có rào chắn tự-vô-hiệu-hoá; race condition đọc-ghi không khoá ở
`ProjectsService`/`TasksService`; race condition `uploadNewVersion`; MIME chỉ tin client khai báo;
KPI đếm cả entity đã xoá cứng; Kafka consumer chưa phân biệt lỗi tạm thời/vĩnh viễn;
`INTERNAL_SHARED_SECRET` fail-open về giá trị hardcode; `seed.js` không idempotent; validation
tiếng Anh trên toàn bộ 5 service; và một loạt lỗi UI/UX (popup blocker, Dropdown tự đóng khi
cuộn, múi giờ GMT+7, thông báo lỗi tải dữ liệu).

*Chi tiết: Technical_Spec.md, mục "22/07/2026 (review toàn dự án)".*

## 25/07/2026 — Review vòng 2 (298/298 test qua)

**Nghiêm trọng:** leo thang đặc quyền qua `POST /users/invite` (Manager tự đọc UUID vai trò Org
Admin qua `GET /users` rồi mời tài khoản mới với vai trò đó); Gateway có thể sập toàn tiến trình
do unhandled promise rejection trong `jwt-auth.middleware.ts` (nhánh sau verify JWT nằm ngoài
`try/catch`).

**Nghiêm trọng vừa:** rate-limit bị bypass qua giả mạo `X-Forwarded-For`; rủi ro sniff-XSS qua
`text/plain`/`text/csv`; KPI "tỷ lệ hoàn thành" có thể vượt 100% (không dùng phương pháp cohort);
WebSocket real-time Analytics phát trùng; thiếu `depends_on` cho Redis; `seed.js` tạo tổ chức
demo mới mỗi lần chạy; validation tiếng Anh.

*Chi tiết: Technical_Spec.md, mục "25/07/2026 (review vòng 2)".*

## 28/07/2026 — Nâng cấp chất lượng Frontend

Code splitting theo route (bundle chính 954KB → 347KB + chunk riêng); bộ E2E Playwright đầu tiên
(`e2e/`, 7 kịch bản) — **phát hiện ngay 1 lỗi thật đang chạy production**: `window.open()` kèm
`noopener/noreferrer` luôn trả `null` theo đặc tả WHATWG, khiến bản sửa popup-blocker ngày
22/07/2026 vô hiệu từ lúc viết ra. Đợt rà soát a11y: focus trap cho `Modal`, `aria-describedby`
cho form, skip-to-content, và 10 điểm nhỏ khác.

## 28/07/2026 — Dead Letter Queue

Kafka producer mới cho Analytics/Notification Service; giới hạn 5 lần retry; module
`failed-events` (MongoDB, `GET /api/v1/failed-events`, quyền `system:manage`). Phát hiện quan
trọng: subscribe theo `Object.values(KAFKA_TOPICS)` sẽ khiến consumer tự đọc lại DLQ của chính nó
— sửa bằng khai báo tường minh danh sách topic.

## 28/07/2026 — Access-control tài liệu theo thư mục/phòng ban

`Folder.visibility` (`organization`/`restricted`), entity `FolderShare`, `FileShare` bổ sung
`sharedWithDepartmentId`. Sửa lệch hợp đồng: `name` trong `PATCH /folders/:id` từ bắt buộc sang
optional (đúng ngữ nghĩa PATCH).

## 28/07/2026 — KPI theo phòng ban

Event `USER_DEPARTMENT_CHANGED`; bảng `dim_user` (Analytics); 3/4 endpoint KPI nhận `departmentId`
optional. Backfill lịch sử 1 lần cho dữ liệu demo hiện có.

## 28/07/2026 — Kiểm tra tổng thể ("ultimate check")

Sửa: JWT test payload thiếu `departmentId` (typecheck fail); **`GET /api/v1/failed-events` khiến
bản ghi `organizationId=null` vĩnh viễn vô hình** với mọi Org Admin (lỗ hổng thiết kế nghiêm trọng
nhất của tính năng DLQ). Dọn dữ liệu demo lộn xộn, seed lại sạch. Kết quả: 14 container healthy,
375/375 test qua, E2E 7/7.

## 28/07/2026 (xác minh sống 04/08/2026) — Nhận xét AI (Gemini)

Model mặc định `gemini-2.5-flash` bị Google khai tử cho project mới (404) → chuyển
`gemini-flash-latest`; phản hồi bị cắt cụt do "thinking token" chiếm hết ngân sách → nâng
`maxOutputTokens` lên 2048. 385/385 test qua.

## 04/08/2026 — Observability hạ tầng

`packages/common-metrics` (bọc `prom-client`) cho toàn bộ service; thêm Prometheus/Grafana/
kafka-exporter. Xác minh sống: 8/8 target Prometheus `up`, không đếm trùng traffic giữa Gateway
và service đích.

## 05/08/2026 — CRM-lite & HRM-lite (2 service mới, cùng ngày)

`apps/crm-service` (Customer + Deal pipeline, Kanban 6 giai đoạn); `apps/hrm-service` (chấm công
photo-proof — cố ý KHÔNG nhận diện khuôn mặt, nghỉ phép có duyệt). Cả hai gặp và tự sửa cùng 1
lỗi khởi động (thiếu `type` tường minh trên cột nullable string).

## 06/08/2026 — Rà soát toàn diện sau CRM/HRM/Observability

388/388 test qua, 20 container healthy, 10/10 target Prometheus `up`. Phát hiện sai lệch tài
liệu (không phải lỗi code): README.md/§7 mô tả route `/api/docs` **chưa từng tồn tại** — sửa lại
mô tả cho khớp thực tế.

## 10/08/2026 — Dữ liệu RBAC lệch pha của tổ chức demo cố định

Phát hiện khi thử `ecap-mobile`: Manager/Employee của tổ chức demo (đăng ký trước CRM/HRM-lite)
thiếu toàn bộ permission CRM/HRM-lite — đúng hành vi RBAC theo thiết kế (không tự ghi đè), sửa
bằng `PATCH /roles/:id/permissions` đúng API có sẵn, không đụng DB trực tiếp.

## 10/08/2026 — Dữ liệu thật cho trang Tài liệu + sửa sơ đồ §1

Thay dữ liệu minh hoạ bằng tài liệu THẬT của dự án (Markdown → PDF, tải qua API có sẵn). Sửa sơ
đồ Mermaid §1 còn nhắc tới "Swagger aggregation" đã bị gỡ mô tả ngày 06/08.

## 12/08/2026 — CNA mở rộng phạm vi: Công việc & Tài liệu

Đối chiếu trực tiếp `DEFAULT_ROLE_PERMISSIONS` của Employee thay vì suy đoán — phát hiện phạm vi
CNA ban đầu hẹp hơn quyền Employee thực có trên web. Thêm `TasksPage`/`DocumentsPage`; cố ý loại
CRM (Deal) khỏi mobile. Sự cố công cụ: `file_picker` 11.x build lỗi → ghim `10.3.10`.

## 12/08/2026 — Đưa `ecap-mobile/` và `Doc/` vào Git; rà soát mã nguồn mobile

Sửa 1 lỗi thật (`.files.single` không bọc `try/catch`, có thể ném `StateError`); di chuyển
`ecap-mobile/`/`Doc/` vào làm thư mục con của repo chính rồi commit (trừ `ClaudeRule.md`).

## 13/08/2026 — Địa chỉ Gateway động + cờ vị trí chấm công

`GatewayConfig.resolveBaseUrl()` đọc URL Gateway từ 1 Gist công khai — APK không cần build lại
khi tunnel Cloudflare đổi URL. Chấm công (web + mobile) gửi kèm toạ độ GPS tuỳ chọn, gắn cờ
"on-site"/"off-site" (soft flag, không chặn check-in/out).

## 20/08/2026 — 5 báo cáo lỗi thủ công

Lỗi gốc chung "thấy dữ liệu tổ chức cũ sau khi đổi tài khoản" — không phải lỗ hổng tenant, mà
`QueryClient` singleton không bị xoá cache khi đổi phiên (sửa bằng `queryClient.clear()`). Modal
mất focus liên tục khi gõ (dependency array không ổn định). Nút "hiện mật khẩu" của trình duyệt
mất đồng bộ với React state — tự vẽ `PasswordInput` riêng. Thêm cảnh báo (không chặn) khi mật
khẩu có dấu tiếng Việt.

## 20/08/2026 → 21 — Đa ngôn ngữ Việt/Anh/Nhật (i18n)

Rollout toàn bộ giao diện + thông báo lỗi backend: ~101 file frontend, 82 mã lỗi backend, 12
namespace × 3 ngôn ngữ. Phát hiện qua xác minh trực tiếp (không chỉ đọc code): container Docker
là build tĩnh, phải rebuild+up lại mới xác minh đúng; `getByLabel('Mật khẩu')` trở nên mơ hồ sau
khi có nút "hiện mật khẩu" (khớp cả 2 phần tử) — sửa bằng lọc theo role; nút chọn ngôn ngữ ở màn
đăng nhập lệch vị trí do CSS `absolute` áp lên phần tử sai.

*Chi tiết: Technical_Spec.md §18.*

## 22/08/2026 — Tier 1 (4 hạng mục chi phí thấp, ảnh hưởng rõ)

`npm audit fix` (13→7 lỗ hổng); xác minh `infra/.env` chưa từng lộ lên Git; phân trang thật cho
Dự án/Khách hàng; quản lý focus bàn phím cho `Dropdown.tsx`.

## 22/08/2026 — Tier 2 (testing, cứng hoá backend, hạ tầng)

Unit test mới cho `crm-service`/`hrm-service`; 3 e2e spec mới (CRM/HRM/Analytics); `coverageThreshold`
trên 8 service + 3 package. `/health` chuyển sang `@nestjs/terminus` cho cả 8 service; chặn
brute-force đăng nhập theo tài khoản; correlation ID xuyên suốt request. Alertmanager + 4 luật
cảnh báo (xác minh sống); ghim 6 image `:latest` sang digest; `scripts/backup.js`/`restore.js`
cho cả 8 nguồn dữ liệu. **Bonus fix phát hiện giữa chừng:** `ioredis` mặc định xếp hàng lệnh khi
mất kết nối thay vì từ chối ngay — vá cho `rate-limit.middleware.ts` (lỗi có từ trước, không phải
mới).

## 22/08/2026 — Tier 3 (ghi nhận, cố ý chưa triển khai)

Audit trail/soft-delete, các giới hạn `ecap-mobile` đã biết, nâng cấp TypeORM 0.3→1.0 (không làm
trước bảo vệ đồ án), lệch phiên bản React/Vite/ESLint. Xem `Doc/Upgrade.md` để theo dõi trạng
thái đầy đủ 3 Tier.

## 24/08/2026 — Rà soát toàn dự án lần 2 (7 lỗi Nghiêm trọng + ~13 lỗi Nghiêm trọng vừa)

Đợt rà soát độc lập với Tier 1/2/3 ở trên — 8 hướng rà soát song song (IAM+Gateway, Project&Task,
Document, Notification+Analytics, CRM+HRM, gói dùng chung+hạ tầng, Frontend, Mobile), tập trung
riêng vào lỗi có thể **treo hoặc sập hệ thống**, không phải lỗi phong cách. Phát hiện: bản vá
"bọc timeout quanh lệnh Redis" của Tier 2 (22/08) chỉ áp dụng ở 2/9 điểm cần — đây là nguồn gốc
phần lớn lỗi Nghiêm trọng dưới đây.

**Nghiêm trọng (Critical):**
- Kafka consumer (`notification-service`/`analytics-service`) không có `consumer.on(CRASH,...)` —
  Kafka mất kết nối kéo dài khiến consumer dừng VĨNH VIỄN, âm thầm, `/health` vẫn báo khoẻ. Sửa:
  bắt sự kiện CRASH, tự khởi động lại với backoff mũ (tối đa 30s).
- `AuthService.login()` (iam-service) gọi thẳng Redis không timeout — Redis lỗi khiến MỌI lần
  đăng nhập (kể cả đúng mật khẩu) bị treo/khoá cả tổ chức. Sửa: bọc timeout + fail-open.
- `jwt-auth.middleware.ts` (Gateway) kiểm tra blacklist không timeout — Redis lỗi khiến MỌI
  request đã xác thực qua Gateway bị treo hàng chục giây. Sửa tương tự.
- `MinioService.checkConnection()` (document-service) không timeout — SDK `minio` tự nó không
  đặt timeout trên bất kỳ HTTP call nào.
- `MinioService.putObject()` (document-service, hrm-service) không timeout — nghiêm trọng hơn ở
  document-service vì lệnh này chạy TRONG LÚC giữ khoá `pessimistic_write` trên Postgres, nên 1
  lần MinIO "treo" giữ luôn 1 connection Postgres vô thời hạn.
- `RedisService.getJson()`/`setJson()` (analytics-service) không timeout — đúng đường dẫn NÓNG
  (`/analytics/summary` được Dashboard polling, và AI insight).
- `ecap-mobile`: `tryAutoLogin()`/`_refresh()` ép kiểu cứng không có `try/catch` bao quát — 1
  response 200 sai hình dạng (captive Wi-Fi portal, proxy doanh nghiệp) khiến app kẹt VĨNH VIỄN ở
  màn hình khởi động. Sửa: bắt mọi lỗi, coi như "chưa đăng nhập".

**Nghiêm trọng vừa (Major):**
- `OutboxPublisherJob` (project-task-service) không cô lập lỗi từng bản ghi — 1 bản ghi lỗi vĩnh
  viễn chặn TOÀN BỘ hàng đợi sự kiện cho MỌI tổ chức. Sửa: `try/catch` từng bản ghi.
- `AttendanceService.checkOut()` (hrm-service) thiếu khoá `pessimistic_write` mà `checkIn()` đã
  có — 2 lần "Chấm công ra về" gần như đồng thời có thể ghi đè nhau. Sửa: mirror pattern đã dùng
  ở `LeaveRequestsService.decide()`.
- `FilesService.remove()` (document-service) đọc `FileVersion` NGOÀI transaction — cùng lớp lỗi
  đã sửa ở `FoldersService.remove()` (25/07/2026) nhưng chưa áp dụng lại ở đây, có thể làm mồ côi
  vĩnh viễn 1 object MinIO không dấu vết.
- `scripts/backup.js`/`restore.js`: 1 container down làm mất backup của bucket KHÔNG liên quan
  (vi phạm nguyên tắc cô lập lỗi từng nguồn); rủi ro shell-injection khi nội suy thẳng
  `MINIO_ROOT_PASSWORD`/tên bucket vào chuỗi lệnh `sh -c`. Sửa: cô lập theo bucket, truyền giá trị
  qua biến môi trường thay vì nội suy chuỗi.
- Gateway proxy REST không có `proxyTimeout` — downstream deadlock khiến request treo vô hạn.
- `UsersService.deactivate()` gọi `blacklistUser()` không có `try/catch` NGAY SAU KHI DB đã commit
  thành công — Redis lỗi khiến 1 thao tác ĐÃ THÀNH CÔNG báo lỗi 500 cho admin.
- Frontend: `extractErrorMessage()` kiểm tra `details` "truthy" thay vì `Array.isArray` — có thể
  crash ngay trong chính hàm xử lý lỗi; trang Dự án/Khách hàng hiện "không có kết quả" giả sau khi
  xoá hết mục ở trang cuối (không tự lùi trang); `TaskDetailModal` xoay vòng loading vô hạn nếu
  task bị xoá bởi người khác trong lúc đang xem.
- `Deal.value` (crm-service, cột Postgres `numeric`) trả về dạng chuỗi thay vì số — thiếu
  transformer, sai hợp đồng kiểu với DTO/frontend.
- `iam-service` `/health` chưa kiểm tra Redis dù `login()`/`deactivate()` đều phụ thuộc Redis.

**Cố ý KHÔNG sửa (không treo/sập hệ thống, ghi nhận lại):** nguy cơ cache-stampede ở Analytics
(quy mô SME thấp rủi ro); `failed-events-consumer.service.ts` chưa giới hạn số lần retry; thiếu
`ParseUUIDPipe` nhất quán trên toàn bộ path param dạng UUID; vài trang `ecap-mobile` chỉ bắt
`ApiException` (chưa từng bị kích hoạt với backend thật hiện tại); KHÔNG thêm `proxyTimeout` cho
WebSocket proxy (rủi ro cắt kết nối real-time hợp lệ lớn hơn lợi ích).

**Xác minh:** mỗi lỗi có 1 test hồi quy riêng (mô phỏng "treo" bằng fake timer, race condition
bằng mock tuần tự) — không chỉ sửa code suông. `typecheck`/`lint` (bằng baseline, không thêm
warning) sạch; `test:coverage` toàn workspace (503 test backend/package) sạch, mọi ngưỡng coverage
giữ vững (3 service tụt ngưỡng do code mới thêm test bù lại thay vì hạ ngưỡng); `build` production
sạch. Rebuild lại cả 9 image Docker liên quan — 22 container healthy; curl trực tiếp xác nhận
`iam-service` `/health` trả cả `database`/`redis`. Playwright e2e **11/11 qua, không cần thử lại
lần nào**.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 24/08/2026 (không tạo file
file:line riêng để tránh trùng lặp nội dung, theo đúng quy ước Technical_Spec.md đã áp dụng từ
21/07/2026); riêng phần `ecap-mobile` xem thêm `Doc/ECAP_Mobile.md` §15.*

## 25/08/2026 — Rà soát toàn dự án lần 3 (6 hướng song song, không giới hạn ở lỗi treo/sập)

Khác 2 đợt rà soát trước (Tier 1/2/3 ngày 22/08, lỗi treo/sập ngày 24/08) — đợt này mở rộng phạm
vi sang **mọi lỗi logic/đúng-sai**, không chỉ lỗi treo/sập hệ thống. 6 hướng song song: mã lỗi
i18n + Gateway, Frontend, Project-Task + CRM, IAM + Document, HRM + Notification + Analytics, và
hạ tầng + `ecap-mobile` + e2e (hướng cuối tự chia thêm 3 nhánh con: audit biến môi trường, review
sâu `ecap-mobile`, đối chiếu e2e với UI hiện tại).

**Nghiêm trọng (Critical):**
- `OutboxPublisherJob` của **4/5 service** (iam-service, document-service, hrm-service,
  crm-service) vẫn là bản CHƯA sửa lỗi cô lập từng bản ghi — bản vá 22/08/2026 (`try/catch` từng
  record, không để 1 bản ghi lỗi chặn cả hàng đợi) chỉ từng được áp dụng cho project-task-service,
  dù chính file đó tự nhận là "MẪU THAM CHIẾU" cho các service kia. Sửa: áp dụng lại đúng bản vá
  cho cả 4 service.
- `FilesService.remove()` (document-service) — bản sửa 22/08 (đọc `FileVersion` TRONG transaction)
  vẫn thiếu khoá `pessimistic_write` trên `FileMeta`, nên vẫn có thể đua với `uploadNewVersion()`
  đang chạy song song: phiên bản file mới được upload lọt vào khoảng hở giữa lúc đọc và lúc xoá,
  bị xoá CASCADE theo `FileMeta` nhưng object MinIO của nó không nằm trong danh sách dọn — mồ côi
  vĩnh viễn, không còn dấu vết DB nào để đối chiếu lại. Sửa: khoá `FileMeta` trước khi đọc
  `FileVersion`, mirror đúng pattern `uploadNewVersion()` đã dùng.

**Nghiêm trọng vừa (Major):**
- `MinioService.removeObject()` (document-service) — chưa được bọc timeout như `putObject()`/
  `checkConnection()`, dù cùng 1 rủi ro "SDK không tự đặt timeout".
- Sidebar bị bỏ sót hoàn toàn khỏi đợt rollout i18n — nút thu gọn/mở rộng thanh bên luôn hiện
  tiếng Việt (`title`/`aria-label`) dù đang xem giao diện Anh/Nhật.
- Continuous aggregate TimescaleDB (`daily_task_summary`/`weekly_project_progress`/
  `daily_document_activity`) gộp nhóm theo **ngày UTC**, không phải GMT+7 như quy ước xuyên suốt dự
  án — hoạt động 00:00–06:59 giờ VN bị gán nhầm sang ngày hôm trước trên biểu đồ xu hướng Dashboard.
  Sửa: thêm tham số timezone `'Asia/Ho_Chi_Minh'` vào `time_bucket()`. Chỉ áp dụng cho lần cài đặt
  MỚI (dự án không có migration runner; môi trường đang chạy sẵn cần drop + tạo lại 3 view thủ công).
- `ecap-mobile`: bản vá 22/08 (bắt mọi lỗi thay vì chỉ `DioException`) chỉ áp dụng cho
  `_refresh()`/`tryAutoLogin()`, chưa đồng bộ cho `login()` và 6 hàm gọi API còn lại
  (`get`/`getList`/`postJson`/`patch`/`postPhoto`/`postFile`) dù cùng 1 kiểu ép kiểu response — 1
  response 200 sai hình dạng khi đăng nhập/gọi API nem `TypeError` CHƯA ĐƯỢC BẮT, thất bại âm thầm
  không rõ lý do thay vì hiện thông báo lỗi.
- `ecap-mobile`: `GatewayConfig.resolveBaseUrl()` ghi cache (`cacheFile.writeAsString`) không có
  `try/catch`, trong khi 2 bước còn lại của hàm này đều có — lỗi ghi đĩa (hết dung lượng, quyền bị
  thu hồi) khiến app kẹt VĨNH VIỄN ở màn hình khởi động, cùng 1 lớp lỗi vừa được sửa ở
  `api_client.dart` nhưng tái diễn ở file khác.

**Nhẹ (Minor), đã sửa:**
- `AllExceptionsFilter` (dùng chung 8 service) không gán `errorCode` cho lỗi 500 KHÔNG PHẢI
  `HttpException` (lỗi thật sự không lường trước) — người dùng Anh/Nhật vẫn thấy message tiếng
  Việt thay vì bản dịch `ERROR_CODES.INTERNAL_ERROR` đã có sẵn.
- `restartWithBackoff()` (Kafka consumer, notification-service + analytics-service) không huỷ
  timer backoff đang chờ khi `onModuleDestroy()` — service bị tắt (redeploy container) đúng lúc
  đang "ngủ" giữa 1 lần backoff sẽ tự kết nối lại "ma" sau khi coi như đã tắt xong.
- `ecap-mobile`: `_refresh()`/`tryAutoLogin()` bắt lỗi nhưng không ghi log gì — không thể debug từ
  xa khi gặp lỗi phân tích response. Thêm `debugPrint` (không ảnh hưởng bản release).
- `ecap-mobile`: 3 trang (`notifications_page`, `leave_requests_page`, `tasks_page`) gọi lại
  `_load()` sau 1 `await` mà không kiểm tra `mounted` trước — có thể `setState()` sau khi widget đã
  dispose (vd người dùng đăng xuất giữa lúc đang chờ).

**Cố ý KHÔNG sửa (ghi nhận lại, không phải lỗi mới):**
- `withTimeout()` (mọi service dùng Redis) chỉ đua ở phía gọi — lệnh Redis bên dưới vẫn nằm trong
  hàng đợi nội bộ của ioredis (`enableOfflineQueue: true` mặc định) và có thể vẫn thực thi/ghi dữ
  liệu sau khi phía gọi đã "bỏ cuộc". Hướng cải thiện khả dĩ: đặt `commandTimeout` thẳng trên client
  ioredis — CHƯA áp dụng vì cần kiểm thử sống (thay đổi hành vi reconnect của ioredis), không phải
  sửa an toàn có thể xác minh chỉ bằng test giả lập.
- Cơ chế fail-open của chặn brute-force đăng nhập (iam-service, quyết định có chủ đích từ 22/08)
  không có cảnh báo/metric khi Redis lỗi kéo dài — là đề xuất tính năng quan sát mới, ngoài phạm vi
  "sửa lỗi" của đợt rà soát này.
- `coordinate.util.ts` (hrm-service): tên field lỗi (`latitude`/`longitude`) không được dịch sang
  nhãn thân thiện ở Anh/Nhật trong thông báo lỗi — nhất quán với quyết định đã chốt từ đợt i18n
  (giữ nguyên tên property thô, không dịch), chỉ là góc nhỏ chưa hoàn thiện.
- Last-admin lockout (`UsersService.deactivate()`) — hạn chế đã biết và đã ghi chú trong code từ
  trước, vẫn còn mở.
- Outbox chưa có giới hạn số lần retry/dead-letter cho 1 bản ghi lỗi VĨNH VIỄN (khác lỗi tạm thời)
  — sẽ retry mỗi 2.5s mãi mãi, chiếm 1 trong 50 slot mỗi lượt; hạn chế vận hành, không phải lỗi
  đúng-sai.
- Toàn bộ e2e Playwright, RBAC/guard của IAM + Document Service, transaction/khoá của
  Project-Task + CRM, và env var toàn hạ tầng: rà soát kỹ, KHÔNG phát hiện lỗi mới.

**Xác minh:** `typecheck` (root, cả 8 service backend + web) sạch; `test` toàn bộ workspace pass
(document-service 106/106, crm-service 37/37, analytics-service 103/103, gateway 50/50, hrm-service
39/39, iam-service 52/52, notification-service 28/28, common-guard 32/32, web 18/18 — không service
nào tụt test); `flutter analyze` sạch (1 cảnh báo info-level có sẵn từ trước, không liên quan tới
sửa đổi lần này).

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 25/08/2026 (không tạo file
file:line riêng, theo đúng quy ước đã áp dụng từ đợt 24/08/2026).*

## 25/08/2026 (bổ sung) — Review bảo mật chuyên biệt (OWASP-style, 6 hướng song song)

Khác các đợt trên (lỗi treo/sập, lỗi logic đúng-sai) — đợt này dùng riêng lăng kính **bảo mật**:
authN/session/token, authorization/IDOR (4 service chưa từng rà theo góc này), injection/XSS/
deserialization, secrets + cấu hình hạ tầng, file/object storage, và realtime + rate-limit + bề
mặt DoS. Kỹ năng `security-review` (yêu cầu `git diff`) không dùng được do môi trường không cài
`git` — thay bằng 6 agent song song đọc trực tiếp mã nguồn.

**Đã sửa:**
- Rate-limit của Gateway **không bao giờ được áp dụng** cho request thiếu/sai token — middleware
  xác thực JWT trả 401 ngay, không gọi `next()`, nên không bao giờ tới được middleware rate-limit
  đăng ký sau nó; kẻ tấn công flood 1 route bất kỳ với token rỗng/giả ở tốc độ tuỳ ý mà không bao
  giờ bị 429. Sửa: tách logic kiểm tra rate-limit thành `checkRateLimit()` dùng chung, gọi trực
  tiếp từ nhánh 401 trước khi phản hồi.
- WebSocket (`AnalyticsGateway`, `NotificationsGateway`) chỉ verify JWT, **không kiểm tra
  blacklist** — 1 tài khoản vừa bị deactivate vẫn mở được kết nối WS mới và tiếp tục nhận dữ liệu
  hoạt động real-time tới khi access token hết hạn tự nhiên (tối đa 15 phút), khác hẳn REST (đã
  chặn ngay từ 21/07/2026). Sửa: cả 2 gateway tự kiểm tra `blacklist:user:<id>` qua Redis trước
  khi cho `join()` phòng (fail-open nếu Redis lỗi) — bổ sung `RedisService` mới cho
  notification-service (trước đây hoàn toàn không dùng Redis).
- `AnalyticsGateway` chỉ xác thực (verify JWT), **không uỷ quyền** (không kiểm tra quyền
  `analytics:view` như REST đã làm) — 1 nhân viên không có quyền xem báo cáo vẫn thụ động nhận
  được feed hoạt động real-time của cả tổ chức qua WS. Sửa: thêm kiểm tra quyền tại
  `handleConnection()`.
- **`GET /analytics/ai-insights?departmentId=<uuid>`**: `departmentId` chỉ được validate LÀ UUID,
  không kiểm tra có thực sự thuộc tổ chức gọi hay không — vì tham số này nằm trong khoá cache, 1
  người dùng có quyền `analytics:view` (Manager/Admin mặc định) có thể gửi 1 UUID ngẫu nhiên MỖI
  LẦN để luôn cache-miss, ép hệ thống luôn gọi API Gemini/Groq thật — 2 khoá API này dùng CHUNG
  TOÀN NỀN TẢNG (không tách theo tổ chức), nên 1 tổ chức có thể đơn phương làm cạn hạn ngạch miễn
  phí của MỌI tổ chức khác. Sửa: thêm `AnalyticsService.departmentExists()` (tra `dim_user`), từ
  chối 400 trước khi chạm tới cache/LLM nếu `departmentId` không khớp tổ chức.
- Email đăng ký tổ chức mới (`registerOrganization()`) và mời thành viên (`invite()`) không được
  chuẩn hoá (trim + chữ thường) trước khi lưu/so khớp trùng lặp — cột `email` là Postgres thường
  (phân biệt hoa/thường), nên `"Alice@Example.com"` không khớp được với `"alice@example.com"` đã
  đăng ký trước đó, tạo được 1 tài khoản/tổ chức THỨ HAI nhìn-giống-hệt email thật của người khác.
  Phát hiện thêm khi sửa: chính `login()` cũng dùng `dto.email` THÔ (chưa chuẩn hoá) để tra cứu tài
  khoản dù bộ đếm throttle đã chuẩn hoá đúng — một người dùng gõ hoa đầu email (trình duyệt tự viết
  hoa) sẽ không tìm thấy được chính tài khoản của họ dù gõ đúng mật khẩu. Sửa cả 3 điểm.
- Log lỗi Kafka (`analytics-service`, `notification-service`) nhúng nguyên văn nội dung event/
  message vào dòng log dạng văn bản thuần khi gặp envelope không hợp lệ/lỗi dữ liệu vĩnh viễn — 1
  số payload (vd `USER_REGISTERED`) mang email người dùng, bị ghi lặp thừa vào log server trong khi
  bản sao bền vững thật sự cần giữ (để replay) đã có sẵn trong `rawPayload` của bản ghi DLQ. Bỏ
  phần nhúng nội dung, chỉ log `eventId`/`eventType`.
- `Object.assign(department, dto)` (iam-service) — không phải lỗ hổng đang khai thác được
  (`class-transformer` 0.5.1 + `whitelist:true` đã chặn `__proto__`/`constructor` từ trước) nhưng
  đổi sang gán từng field rõ ràng, bỏ hẳn phụ thuộc vào whitelist của thư viện — phòng khi DTO này
  mở rộng thêm field trong tương lai.
- Hạ tầng (`infra/docker-compose.yml`): cổng console quản trị MinIO (9011) và toàn bộ tầng dữ
  liệu/quan sát (5 Postgres + TimescaleDB + MongoDB + Redis + Kafka + Prometheus + Alertmanager +
  Grafana, ~13 điểm) trước đây mở ra TOÀN BỘ mạng (cú pháp cổng trần, Docker mặc định bind
  `0.0.0.0`) dù comment sẵn có từ lâu đã nói rõ ý định chỉ debug từ máy host — giới hạn về
  `127.0.0.1`. Mật khẩu Grafana mặc định fail-open về đúng `"admin"` (mật khẩu mặc định CHUẨN của
  chính Grafana, mục tiêu dò quét đầu tiên) khi biến môi trường chưa được đặt — đổi sang giá trị
  yếu-nhưng-không-phải-mặc-định, đồng bộ quy ước với các mật khẩu dev khác trong `.env.example`.
  `MINIO_PUBLIC_USE_SSL` bị hardcode `"false"` (không đọc được từ `.env`) dù code ứng dụng đã hỗ
  trợ bật TLS qua biến này — đổi sang có thể ghi đè (mặc định vẫn `false`, không đổi hành vi hiện
  tại).

**Cố ý CHƯA sửa (ghi nhận, cần việc riêng có xác minh sống):**
- **Nghiêm trọng nhất chưa xử lý**: `getClientIp()` (Gateway) tin tưởng header `X-Real-IP` vô điều
  kiện, đúng khi Nginx là cổng vào DUY NHẤT — nhưng `docker-compose.yml` cũng expose thẳng cổng
  3000 của Gateway ra host (cố ý, phục vụ `ecap-mobile` kết nối trực tiếp qua LAN/Cloudflare
  Tunnel, không qua Nginx). Kết nối thẳng tới cổng 3000 kèm `X-Real-IP` tự đặt sẽ vô hiệu hoá hoàn
  toàn rate-limit theo IP của Gateway (kể cả chặn brute-force đăng nhập theo IP), vì mỗi request
  tạo 1 khoá Redis mới. Chưa sửa vì cách khắc phục đúng (chỉ tin header khi kết nối THỰC SỰ đến từ
  Nginx — qua IP tĩnh trên `internal-net` hoặc secret header do Nginx tự chèn qua envsubst
  template) đòi hỏi thay đổi cấu hình mạng Docker hoặc pipeline build Nginx, cần kiểm thử sống
  (curl giả mạo thật) trên stack đang chạy trước khi áp dụng — không phải thứ sửa "mù" an toàn.
- Email enumeration qua `POST /auth/register-organization` (409 phân biệt được "email đã dùng" —
  khác `login()` đã cố tình làm phẳng) — không có hạ tầng xác minh email để "đăng ký âm thầm" đúng
  cách; giảm nhẹ một phần khi phát hiện trên được sửa (rate-limit theo IP lúc đó mới thực sự chặn
  được tốc độ dò).
- `x-internal-secret` là 1 secret tĩnh, dùng chung toàn nền tảng, không xoay vòng, không ràng buộc
  mật mã với danh tính claim trong header đi kèm — nếu rò rỉ, kẻ có secret mạo danh được BẤT KỲ ai
  ở BẤT KỲ tổ chức nào với BẤT KỲ quyền nào. Đã có fail-closed lúc khởi động (không mới); nâng cấp
  thật (secret riêng từng service, token ký ngắn hạn) là thay đổi kiến trúc, không phải 1 lần sửa.
- Toàn bộ CORS, header bảo mật HTTP (`helmet`, security header của Nginx), logging hygiene (không
  log password/token/body đầy đủ), non-root Docker, và toàn bộ SQL/NoSQL injection/XSS/eval: rà
  soát kỹ, KHÔNG phát hiện lỗ hổng — codebase đã qua ít nhất 1 đợt bảo mật trước đó.

**Xác minh:** `typecheck` (root) sạch; `npm audit` baseline không đổi (3 lỗ hổng moderate,
`react-router`/`uuid`, chỉ vá được bằng breaking change, đã ghi nhận từ Tier 1); quét toàn bộ
workspace (`npm test --workspaces` + `apps/web` riêng, do `e2e` thiếu script `test` từ trước) —
tất cả pass, không service nào tụt test/ngưỡng coverage: analytics-service 121/121, crm-service
39/39, document-service 111/111, gateway 52/52, hrm-service 41/41, iam-service 55/55,
notification-service 50/50, project-task-service 28/28, common-dto 10/10, common-guard 35/35,
common-metrics 5/5, web 18/18. `docker compose config` xác nhận cú pháp `docker-compose.yml` sau
sửa hạ tầng vẫn hợp lệ (chưa `docker compose up` sống lại toàn stack trong lượt này).

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 25/08/2026 (phần review bảo mật,
tiếp sau phần rà soát lỗi logic cùng ngày ở trên).*

## 25/08/2026 (bổ sung — merge nhánh frontend của Nguyễn Lê Tiến)

Merge nhánh `frontend` của Tiến vào nhánh đang làm việc, phát sinh xung đột ở 2 file:

- **`Sidebar.tsx`:** xung đột với chính nút thu gọn/mở rộng thanh bên (đã qua rà soát khả năng
  tiếp cận 28/07/2026) — phía nhánh Tiến không sửa đoạn này (rỗng), giữ nguyên bản có nút.
- **`ProjectsListPage.tsx`:** xung đột với bản vá "tự lùi về trang cuối hợp lệ sau khi xoá dự án"
  (22/08/2026, xem mục "Rà soát toàn dự án lần 3" ở trên). Đây không phải trường hợp chọn 1 trong
  2 — cả hai đều cần thiết và không loại trừ nhau: JSX render (phần không xung đột, nằm sau đoạn
  conflict) đã sẵn tham chiếu `orderedProjects`/`draggedId`/`handleDragStart` do nhánh Tiến định
  nghĩa, nên phải giữ nguyên state + `useEffect` sắp xếp của Tiến; đồng thời giữ nguyên `useEffect`
  tự lùi trang của bản vá 22/08 — 2 đoạn logic độc lập, không chồng lấn hành vi. Gộp cả hai.

**Đóng góp của Nguyễn Lê Tiến (nhánh `frontend`):** tính năng kéo-thả sắp xếp tuỳ chỉnh thứ tự thẻ
dự án (lưu `localStorage`), lọc theo độ ưu tiên, và gom nhóm dự án đã hoàn thành xuống cuối danh
sách — chi tiết ở Technical_Spec.md §3.3.

**Nhóm thực hiện đồ án (3 thành viên):** Dương Minh Quang, Nguyễn Lê Tiến, Thiều Quang Thành —
điền vào trang bìa `Doc/GraduationReport.tex`.

*Chi tiết: Technical_Spec.md, mục "25/08/2026 (merge nhánh frontend của Nguyễn Lê Tiến)".*

## 26/08/2026 — Rà soát toàn dự án lần 4 (~30 phát hiện, đã sửa toàn bộ)

Đợt rà soát chủ động thứ 4 (sau lần 1 kiến trúc/bảo mật/testing 21/07, lần 2 lỗi treo/sập 24/08,
lần 3 mọi lỗi logic 25/08, cộng đợt bảo mật OWASP riêng 25/08) — 6 hướng song song (Gateway+IAM;
Project-Task+CRM+rà lại 2 file vừa merge; Document+HRM; Notification+Analytics; toàn bộ Frontend
web; Hạ tầng+gói dùng chung+`ecap-mobile`). Phát hiện ~30 lỗi mới — nhiều hơn hẳn 3 đợt trước cộng
lại, tập trung ở khu vực vừa thay đổi gần đây nhất (tính năng Projects mới merge, các modal Admin).
Toàn bộ đã được sửa (người dùng chủ động yêu cầu sửa hết, kể cả mức Nhẹ).

**2 lỗi mức Nghiêm trọng:**
- `apps/web/src/features/projects/api.ts`: `completeProject()`/`reopenProject()` nuốt mọi lỗi và
  luôn fabricate 1 object `Project` giả coi như thành công — 1 request thất bại (403, mất mạng) vẫn
  hiện toast thành công VÀ ghi đè trạng thái vào cache/localStorage vĩnh viễn, không bao giờ báo lỗi
  thật. Sửa: ném lại lỗi thật; chỉ ghi localStorage SAU khi có phản hồi thành công thật sự. Trong
  lúc sửa phát hiện thêm: nhánh fallback `PATCH {status:'ACTIVE'}` của `reopenProject()` (giữ lại
  "phòng khi /reopen lỗi") tái tạo đúng lỗi vừa sửa — vì `status` đã bị bỏ khỏi `UpdateProjectDto`
  (xem bên dưới) và `ValidationPipe` chỉ bật `whitelist: true` (không `forbidNonWhitelisted`), PATCH
  này chỉ ÂM THẦM loại bỏ field lạ rồi trả về 200 với project KHÔNG ĐỔI trạng thái — hàm coi như
  thành công, ghi đè localStorage sang ACTIVE dù server vẫn ARCHIVED. Bỏ hẳn fallback này.
- `apps/document-service/src/folders/folders.service.ts`: `FoldersService.remove()` xoá file xuyên
  thư mục mà không khoá `pessimistic_write` trước — cùng lỗi đã sửa ở `FilesService.remove()`
  (25/08) nhưng bỏ sót ở đây, có thể mồ côi đối tượng MinIO khi đua với `uploadNewVersion()`.

**~20 lỗi mức Nghiêm trọng vừa, đáng chú ý:**
- Gateway: nhánh 401 tài khoản bị blacklist bỏ qua kiểm tra rate-limit (2 nhánh 401 khác đã được
  sửa 25/08 nhưng nhánh này thì chưa).
- Gateway + IAM: `INCR`/`EXPIRE` không nguyên tử — mất kết nối giữa 2 lệnh có thể để lại counter
  không bao giờ hết hạn (khoá vĩnh viễn). Sửa bằng Lua script nguyên tử (`incrWithExpire`).
- IAM `UsersService.update()`: không khoá — 2 admin sửa cùng 1 user đồng thời có thể âm thầm ghi đè
  đổi role/phòng ban của nhau. Áp dụng `pessimistic_write` giống các service khác.
- Project-Task: `PATCH /projects/:id` cho phép đổi `status` trực tiếp, bỏ qua khoá/state-machine/
  Outbox event của `complete()`/`reopen()`/`archive()`. Bỏ field `status` khỏi `UpdateProjectDto`.
  Phát hiện thêm khi sửa: `ProjectsService.complete()` có sẵn 1 test (viết 22/07/2026) mong đợi ném
  `BadRequestException` khi request "thua cuộc" trong race condition, nhưng implementation lại âm
  thầm `return` — 1 error code `PROJECT_ALREADY_COMPLETED` đã khai báo sẵn trong `common-dto` nhưng
  chưa bao giờ được dùng (bằng chứng rõ đây là hồi quy, không phải thiết kế có chủ đích). Sửa cả 2
  nhánh (pre-check + re-check trong transaction) của `complete()` để ném lỗi, đồng bộ với pattern đã
  đúng sẵn ở `archive()`.
- Document: `RESTRICTED` không kế thừa xuống thư mục con — thư mục con mới tạo luôn mặc định mở cho
  cả tổ chức, bỏ qua hạn chế của thư mục cha.
- HRM: `checkOut()` tính lại "hôm nay" độc lập với `checkIn()` — ca làm việc qua nửa đêm (GMT+7)
  không thể check-out.
- Notification: consumer DLQ riêng (`failed-events-consumer.service.ts`) chưa có cơ chế tự khởi
  động lại sau CRASH như consumer chính (đã sửa 22/08).
- Analytics: `dim_user` upsert không có bảo vệ thứ tự — 1 sự kiện resync khởi động lại (từ
  `onApplicationBootstrap`) đến muộn có thể ghi đè 1 thay đổi phòng ban thật gần đây hơn, làm sai
  KPI theo phòng ban.
- Hạ tầng: mật khẩu Mongo không được encode trong `MONGO_URI` — mật khẩu chứa ký tự đặc biệt (đúng
  theo khuyến cáo của chính `.env.example`) làm sập kết nối. Chuyển sang truyền field rời + mã hoá
  qua `encodeURIComponent()`, giống pattern Postgres/Redis.
- Frontend: `Sidebar.tsx` có 2 nút thu gọn/mở rộng trùng lặp (1 trong `SidebarHeader`, 1 riêng của
  `Sidebar()`) — chỉ 1 nút được dịch đầy đủ qua các đợt i18n trước, nút còn lại luôn hiện tiếng
  Việt. Gộp lại còn 1 nút duy nhất (giữ vị trí ở `SidebarHeader`).
- Frontend: giá trị Priority/Lead của dự án CHỈ lưu localStorage từng trình duyệt, không bao giờ
  gửi lên backend — vô hình với mọi thành viên khác dù đây là nền tảng cộng tác. Bổ sung cột thật
  (`priority`, `leadUserId`) vào `Project` entity + DTO (project-task-service, `synchronize: true`
  nên không cần migration thủ công), frontend gửi thẳng qua API thay vì localStorage.
- `CustomFilterSelect.tsx`: resize listener add/remove dùng 2 function reference khác nhau — không
  bao giờ gỡ đăng ký được, rò bộ nhớ khi mở/đóng bộ lọc nhiều lần.
- `DatePicker.tsx`: hoàn toàn chưa được dịch (sót lại từ đợt rollout i18n), chấp nhận ngày không
  hợp lệ (31/02 tự động lệch sang tháng 3), không có Escape/focus-trap/`aria-expanded`.
- `CheckInCamera.tsx`: rò object URL mỗi lần check-in/out thành công; camera có thể "treo" không
  tắt được nếu đóng modal đúng lúc đang xin quyền truy cập.
- `LeaveRequestsPage.tsx`: 1 mutation object dùng chung cả danh sách — duyệt 1 đơn làm "đông cứng"
  nút của mọi đơn khác.
- `RecentActivityFeed.tsx`: câu mô tả hoạt động ("X đã tạo công việc mới") vẫn hardcode tiếng Việt
  dù toàn bộ widget còn lại đã dịch.
- `AnalyticsPage.tsx`: đổi bộ lọc sau khi đã có Nhận xét AI có thể để lại nội dung cũ hiển thị dưới
  caption mới.
- Các modal Admin (DepartmentModal/EditMemberModal/InviteMemberModal): closure `onSuccess` cũ có
  thể đóng nhầm modal vừa mở lại/xoá dữ liệu đang nhập dở nếu request "đã huỷ" trước đó phản hồi
  trễ. Sửa bằng cách chặn mọi đường đóng modal (kể cả Escape/backdrop, không chỉ nút Cancel) trong
  lúc mutation đang chờ.
- `NewProjectModal.tsx` (thực chất phát hiện lại ở `api.ts`, xem lỗi Nghiêm trọng #1) — ghi "ghim
  dự án mới lên đầu" vào sai localStorage key, dead code, không bao giờ hoạt động.
- `ecap-mobile`: 2 file còn sót (`attendance_page.dart`, `documents_page.dart`) chưa được áp dụng
  guard `if (mounted)` sau `await`, cùng lỗi đã sửa ở 3 file khác 25/08.

**Vài lỗi Nhẹ:** thiếu `depends_on: redis` cho notification-service trong docker-compose;
`UploadModal`/`VersionHistoryModal` thiếu abort/validate khi upload; `LoginPage` bỏ qua lỗi
clipboard; chuỗi "Đang tìm kiếm..." hardcode ở `Topbar`; hook `useAllDealsQuery` chết (không nơi
nào gọi — tính năng đã được thay bằng aggregation phía backend, `customer.openDealCount`/
`openDealValue`, từ trước) — xoá hẳn; JSX validate "priority required" không bao giờ render được
(vì `priority` luôn có giá trị mặc định) — xoá.

**Cố ý CHƯA sửa (ghi nhận):**
- Bộ lọc độ ưu tiên trên danh sách Dự án chỉ lọc trong phạm vi 1 trang server-paginated (~20 mục)
  — có thể khiến danh sách trông trống dù có kết quả khớp ở trang khác; sửa đúng cần chuyển bộ lọc
  lên server (thêm tham số `priority` cho `GET /projects`), ngoài phạm vi đợt sửa lỗi frontend này.
- Kéo-thả sắp xếp có thể xen lẫn nhóm "đang hoạt động"/"đã hoàn thành" cho tới lần tính lại kế tiếp
  — hạn chế nhỏ, chỉ ảnh hưởng thứ tự hiển thị cục bộ, không ảnh hưởng dữ liệu thật.

**Xác minh:** `npm run typecheck` (root, rebuild `packages/common-*` trước) sạch trên toàn bộ 8
service + web; `npm run test --workspaces` toàn bộ pass — analytics-service 123/123, crm-service
39/39, document-service 111/111, gateway 53/53, hrm-service 41/41, iam-service 55/55,
notification-service 55/55, project-task-service 28/28 (bao gồm sửa lại đúng test `complete()` đã
fail trước khi vá xong), web 18/18, common-dto 10/10, common-guard 35/35, common-metrics 5/5 —
tổng 573 test, không còn thất bại nào ngoài workspace `e2e` (thiếu script `test`, giới hạn đã biết
từ trước, không phải hồi quy). `flutter analyze` (`ecap-mobile`) sạch, 1 cảnh báo info-level có sẵn
không liên quan tới các sửa đổi này.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 26/08/2026.*

## 26/08/2026 (bổ sung) — 5 đề xuất cải thiện sau lần rà soát 4, triển khai toàn bộ

Sau khi tổng kết đợt rà soát lần 4 ở trên, tôi tự đưa ra 5 đề xuất cải thiện dựa trên các mẫu lỗi
lặp lại quan sát được — và triển khai toàn bộ ngay (không chỉ dừng ở đề xuất), theo đúng tinh thần
"phòng ngừa lỗi tái diễn" thay vì chỉ vá từng lỗi đơn lẻ khi bị phát hiện.

**1. Rà lại toàn bộ `features/projects/` xem còn field nào khác kiểu "chỉ lưu localStorage" như
priority/lead không.** Kết quả: KHÔNG có thêm — đã kiểm tra kỹ `ec_projects_metadata` (chỉ còn lại
1 override "status" tạm thời SAU khi API thành công, đúng thiết kế, và 1 đường đọc fallback dữ
liệu cũ trước khi có cột backend) và `ec_projects_custom_order` (thứ tự kéo-thả, cố ý chỉ lưu cục
bộ, đã ghi nhận từ trước) — cả hai đều đúng thiết kế, không sửa gì.

**2. Rà toàn bộ `features/*/api.ts` tìm mẫu lỗi "nuốt lỗi, tra ve gia tri gia" giống
`completeProject()`/`reopenProject()` đã sửa.** Kết quả: KHÔNG tìm thấy thêm — toàn bộ 9 file
`api.ts` còn lại không có khối `try/catch` nào (lỗi tự trôi thẳng lên React Query như thiết kế
đúng); lỗi này có vẻ là điểm lỗi đơn lẻ, không phải mẫu lặp lại trong codebase.

**3. Gộp toàn bộ điểm rời `jwt-auth.middleware.ts` (Gateway) về 1 checkpoint rate-limit duy nhất.**
Lý do: 3 đợt rà soát riêng biệt (25/08, và 2 lần trong 26/08) đã lần lượt tìm ra 3 nhánh early-
return khác nhau bị bỏ sót kiểm tra rate-limit — dấu hiệu cấu trúc file (mỗi nhánh phải TỰ nhớ gọi
kiểm tra) dễ tái phát lỗi này. Khi rà lại lần này phát hiện thêm **nhánh thứ 4** (lỗi nội bộ 500
sau khi xác thực thành công) cũng bỏ sót. Tái cấu trúc: mọi nhánh từ chối giờ đi qua đúng 1 hàm
`sendGatedResponse()` luôn gọi `checkRateLimit()` trước khi phản hồi — về mặt cấu trúc, không còn
cách nào thêm nhánh từ chối mới mà quên rate-limit được nữa (không chỉ đúng do soi kỹ tại thời điểm
này). Không đổi ngưỡng/TTL/logic tăng nguyên tử đã sửa 26/08.

**4. Tự động hoá việc phát hiện chuỗi tiếng Việt sót lại ngoài i18n.** Ba đợt review riêng biệt
(DatePicker.tsx, RecentActivityFeed.tsx, Topbar.tsx) đều phải tìm lỗi này BẰNG TAY, SAU KHI đợt
rollout i18n đã được coi là "hoàn tất" — dấu hiệu cần một công cụ tự động thay vì tiếp tục dựa vào
rà soát thủ công mỗi lần. Viết `scripts/check-hardcoded-vietnamese.js` (quét `apps/web/src/**/*.
{ts,tsx}`, bỏ comment, phát hiện ký tự có dấu tiếng Việt còn sót ngoài `t()`), thêm script
`lint:i18n-strings` và 1 bước mới trong `.github/workflows/ci.yml` (chạy ngay sau ESLint). Chạy
lần đầu phát hiện 26 dòng bị gắn cờ: 2 báo động giả từ pattern regex dò dấu tiếng Việt trong mật
khẩu/tên vai trò (`lib/utils.ts` — đã ghi `i18n-lint-ignore` cho 2 dòng đó) và 24 vi phạm thật. Tự
sửa 1 trong số đó (`extractErrorMessage()` trong `lib/api-client.ts` có tham số `fallback` mặc
định là chuỗi tiếng Việt cứng — chuyển sang `i18n.t('common:genericError')`, key mới thêm cả 3
ngôn ngữ) rồi giao 23 vi phạm còn lại (trải trên 7 file component) cho 1 đợt dịch riêng, đáng chú ý:
`Sidebar.tsx` (2 chuỗi sót từ đợt fix i18n 25/08), `LoginPage.tsx` (5 chuỗi trong khối "Tài khoản
Demo"), `TaskStatusDonut.tsx` (1), và **`ProjectCard.tsx`/`ProjectDetailPage.tsx`/
`EditProjectModal.tsx`/`NewProjectModal.tsx` (13 chuỗi)** — phần lớn phát sinh MỚI từ chính tính
năng priority/lead vừa chuyển sang backend hôm nay (mục 2 của đợt rà soát lần 4), xác nhận đúng lo
ngại ban đầu: tính năng mới thường "quên" i18n trước khi có công cụ tự động bắt lỗi này. Đã dịch
toàn bộ 23 chuỗi sang vi/en/ja; nhân tiện gộp 2 bản sao y hệt nhau của object nhãn priority (
`ProjectCard.tsx`/`ProjectDetailPage.tsx`) thành 1 hàm `projectPriorityMeta()` dùng chung trong
`features/projects/utils.ts`, mirror đúng `projectStatusMeta()` đã có sẵn cùng file.

**5. Gộp guard "không cho đóng modal khi mutation đang chờ" vào `Modal.tsx` dùng chung.** 4 modal
Admin/Upload đã tự viết guard riêng hôm 26/08 (đợt rà soát lần 4) — nếu modal mới nào sau này cũng
cần guard này, người viết code dễ quên. Thêm prop `preventCloseWhilePending?: boolean` vào
`Modal.tsx` (chặn Escape/backdrop/nút X khi bật), 4 modal cũ chuyển sang dùng prop này thay vì guard
viết tay. Rà toàn bộ `<Modal` trong codebase tìm thêm chỗ có cùng rủi ro (mutation gọi `onSuccess:
onClose` nhưng KHÔNG có guard nào) — tìm thấy **8 modal khác** cùng lỗ hổng y hệt
(`NewTaskModal`, `NewLeaveRequestModal`, `ShareModal`, `NewCustomerModal`, `NewDealModal`,
`NewFolderModal`, `EditProjectModal`, `NewProjectModal`) — áp dụng prop mới cho cả 8, cộng thêm
`disabled` cho nút Cancel của từng modal (trước đó hoàn toàn không có, khác 4 modal gốc).

**Xác minh cuối cùng (toàn bộ 5 mục cộng dồn):** `npm run typecheck` (root) sạch; `npm run test
--workspaces` toàn bộ pass, vẫn đúng 573/573 test như đợt rà soát lần 4 (không hồi quy); `node
scripts/check-hardcoded-vietnamese.js` thoát mã 0 ("Sạch — không còn chuỗi tiếng Việt có dấu nào
ngoài comment trong 119 file đã quét"); toàn bộ file JSON locale đã sửa xác minh hợp lệ.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 26/08/2026 (phần 5 đề xuất cải
thiện, tiếp sau phần rà soát lần 4 cùng ngày ở trên).*

## 27/08/2026 — Rà soát riêng phần vừa triển khai (lần 4 + 5 đề xuất) + kiểm tra bảo mật

Theo yêu cầu chủ động: rà soát lại CHỈ những phần vừa thay đổi ở 2 mục trên (không lặp lại toàn bộ
dự án — đã qua 4 lần rà soát tổng thể, không còn nhiều giá trị lặp lại lần 5), tách riêng 1 hướng
tập trung vào bảo mật cho khu vực rủi ro cao nhất (Gateway rate-limit vừa tái cấu trúc, script Lua
nguyên tử, xử lý mật khẩu Mongo).

**Tự kiểm tra trước (không qua agent):** viết 1 script Node đối chiếu key + placeholder giữa
vi/en/ja cho toàn bộ 12 namespace i18n (loại `errors.json` khỏi so sánh — file này CỐ TÌNH lệch
theo thiết kế đã ghi nhận từ trước). Phát hiện **25 key sót từ trước** (không phải do đợt sửa hôm
qua) chỉ có ở `vi` mà thiếu ở cả `en` lẫn `ja`: 5 key trong `dashboard:recentActivityFeed`
(`viewAll`, `collapse`, `groups.today/yesterday/earlier`) và 20 key trong `projects.json`
(`list.viewAll`, `list.priorityFilter.*`, `detail.reopenProject`, `newProjectModal.priorityLabel/
leadLabel/searchMemberPlaceholder/priorities.*`, `editProjectModal` cả khối, `projectCard.edit/
reopen`, `toast.project.reopened/reopenError`) — đã được 1 agent hôm qua tự phát hiện và chủ động
ghi chú "out of scope, để đó" trong báo cáo, nhưng tôi đọc lướt báo cáo tổng hợp và bỏ sót không
theo dõi tiếp. Đã dịch bổ sung toàn bộ 25 key vào en/ja (giữ đúng nghĩa/văn phong đã dùng cho các
key lân cận). Bài học: từ nay đối chiếu key bằng script thay vì chỉ tin báo cáo tóm tắt của agent.

**5 hướng rà soát song song, chỉ nhắm đúng các file vừa đổi:**

1. **Bảo mật** (Gateway `jwt-auth.middleware.ts`/`redis.service.ts`, IAM `redis.service.ts`/
   `users.service.ts`, `infra/docker-compose.yml`, Mongo URI, field `leadUserId` mới) — sạch, chỉ 1
   ghi nhận Nhẹ: `leadUserId` không xác minh thuộc đúng tổ chức trước khi lưu — cùng hạn chế (cùng
   lý do: chưa có HTTP client nội bộ giữa các service) đã ghi nhận từ 25/07/2026 tại
   `TasksService.assign()`. Bổ sung chú thích tương tự tại `ProjectsService.create()`/`update()`
   để nhất quán, không sửa hành vi (mức độ nghiêm trọng thấp, đã có lý do kỹ thuật rõ ràng).
2. **Backend logic** (`ProjectsService.complete()`/`update()`, `FoldersService.remove()`,
   `AttendanceService.checkOut()`, `failed-events-consumer.service.ts`, `fact-writer.service.ts`)
   — sạch, 1 lỗi Nhẹ còn sót: `checkOut()` (sửa 26/08 để tìm đúng bản ghi check-in đang mở) vẫn giữ
   riêng 1 biến `workDate` tính lại tại thời điểm checkout (thay vì lấy từ bản ghi thật) để đặt tên
   object key ảnh + outbox payload — cùng lỗi "sai ngày qua nửa đêm" như bản gốc, chỉ là không còn
   ảnh hưởng tới việc TÌM bản ghi nữa nên không lộ ra khi test. Sửa: dùng thẳng `workDate` của bản
   ghi Attendance đã tìm/khoá được (`preCheck.workDate` cho object key, `attendance.workDate` cho
   outbox payload), bỏ hẳn biến tính riêng.
3. **Frontend Projects** (`api.ts`, `utils.ts`, `ProjectCard`/`EditProjectModal`/`NewProjectModal`/
   `ProjectDetailPage`, `Sidebar.tsx`) — sạch, không phát hiện gì mới.
4. **`Modal.tsx` + 12 modal dùng `preventCloseWhilePending`** — triển khai đúng và đầy đủ theo
   phạm vi đã định. 2 ghi nhận Nhẹ không sửa: `ConfirmDialog` (cùng file) chưa có prop này nhưng
   hiện vô hại (mọi nơi gọi đều đóng đồng bộ trong `onConfirm`, không qua `onSuccess` trễ); và một
   đánh đổi có chủ đích chưa từng được ghi chú — nếu request treo vô thời hạn (`apiClient` không
   đặt `timeout`, mutation cấu hình `retry: 0`), người dùng không có cách nào đóng modal từ trong
   app cho tới khi request thật sự trả về. Bổ sung chú thích ghi nhận đánh đổi này ngay tại khai báo
   prop trong `Modal.tsx`, không sửa hành vi (lợi ích tránh mất dữ liệu/đóng nhầm modal lớn hơn rủi
   ro request treo thật sự hiếm gặp).
5. **`scripts/check-hardcoded-vietnamese.js` (công cụ mới hôm qua) + các sửa đổi liên quan** — phát
   hiện 1 lỗi Nghiêm trọng vừa trong chính công cụ: bộ xoá comment không nhận biết regex literal, 1
   pattern như `/^https?:\/\//` (dấu `/` thoát trong regex) bị hiểu nhầm là bắt đầu comment `//`
   ngay giữa chừng, làm MẤT toàn bộ phần còn lại của dòng đó — kể cả chuỗi tiếng Việt thật sự nằm
   sau nó — mà không báo lỗi gì (sai lệch theo hướng "bỏ sót", nguy hiểm hơn báo động giả). Chưa
   từng bị kích hoạt (chưa có regex nào dạng này trong `apps/web/src` tại thời điểm viết), nhưng sẽ
   âm thầm vô hiệu hoá công cụ ngay khi ai đó thêm 1 pattern kiểm tra URL kiểu này. Sửa: thêm nhận
   diện regex literal dựa theo ký tự/từ khoá ngay trước dấu `/` (heuristic phổ biến của tokenizer
   JS đơn giản — sau `)]}`/identifier/số là phép chia, sau toán tử/dấu câu/từ khoá như `return` là
   regex), "ẩn" nguyên nội dung regex y hệt cách đã làm với string/template literal. Đã viết test
   riêng xác nhận đúng ca lỗi gốc (`urlRe = /^https?:\/\//` không còn nuốt chuỗi tiếng Việt phía
   sau) mà không phá vỡ hành vi cũ (comment `//`/`/* */` vẫn bị xoá đúng, 2 dòng regex đã đánh dấu
   `i18n-lint-ignore` trong `lib/utils.ts` vẫn được bỏ qua đúng). Các mục còn lại (CI YAML,
   `extractErrorMessage()` fallback, 2 marker `i18n-lint-ignore`, JSON locale mới) đều sạch.

**Xác minh cuối cùng:** `npm run typecheck` (root) sạch; `npm run test --workspaces` vẫn 573/573
(không hồi quy từ các sửa đổi trên); `node scripts/check-hardcoded-vietnamese.js` thoát mã 0; script
đối chiếu key/placeholder i18n riêng (viết hôm nay) xác nhận sạch tuyệt đối trên cả 11 namespace
UI (loại `errors.json` theo thiết kế).

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 27/08/2026.*

## 27/08/2026 (bổ sung) — Push GitHub thất bại: `npm run lint` có lỗi thật, không chỉ warning

Push lên GitHub thất bại — nguyên nhân là `npm run lint` (bước bắt buộc trong CI, `.github/
workflows/ci.yml`) thực sự có **5 lỗi (error)**, không phải chỉ warning. Bài học quan trọng: suốt
2 đợt sửa lỗi gần đây (26-27/08), gate xác minh chỉ chạy `typecheck` + `test --workspaces`, CHƯA
BAO GIỜ chạy `npm run lint` — TypeScript type-check và ESLint là 2 công cụ khác nhau, qua cái này
không đảm bảo qua cái kia. Từ nay gate cuối phải luôn gồm cả 3: `typecheck` + `test` + `lint`.

**3 lỗi thật, cả 3 đều do chính các đợt sửa gần đây gây ra:**
- `apps/web/src/features/projects/api.ts` (`no-useless-catch`) — `completeProject()`/
  `reopenProject()` (sửa 26/08, Fix CRITICAL 1) còn giữ khối `try { ... } catch (err) { throw err;
  }` chỉ để đính kèm bình luận giải thích — ESLint đúng khi coi đây là catch vô nghĩa (async
  function tự động ném lại lỗi qua Promise rejection, không cần bắt rồi ném lại). Sửa: bỏ hẳn
  try/catch, chuyển toàn bộ bình luận lên trước hàm.
- `apps/web/src/features/projects/ProjectsListPage.tsx` (`prefer-const`) — `let finalSorted = ...`
  (code gốc từ nhánh merge của Tiến, 25/08) không bao giờ được gán lại (chỉ `.sort()` tại chỗ) —
  đổi sang `const`.
- `apps/web/src/features/dashboard/components/RecentActivityFeed.tsx`
  (`react/no-unescaped-entities`) — dấu `"` thẳng đặt trực tiếp trong JSX text (bọc quanh
  `{target}`) phải escape thành `&quot;`.

**Xác minh:** `npm run lint` (root) từ 5 lỗi + nhiều warning → 0 lỗi (chỉ còn warning, không chặn
build — xác nhận qua exit code 0 dù ESLint vẫn in ra danh sách warning). `npm run typecheck -w
apps/web` và `npm run test -w apps/web` (18/18) vẫn sạch sau khi sửa.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 27/08/2026 (phần kiểm tra lint sau
khi push GitHub thất bại).*

---

## 29/08/2026 — Unit test thất bại sau khi lint đã sạch: `coverageThreshold` "branches" của
`notification-service` không đạt (không phải lỗi assertion)

Sau khi lỗi lint ngày 27/08 đã sửa xong, lượt push tiếp theo báo "unit test thất bại" dù `npm run
lint` đã sạch. Chạy trực tiếp đúng lệnh CI dùng (`npm run test:coverage` = `jest --coverage` từng
workspace) cho kết quả: **toàn bộ 573 assertion cũ vẫn pass 100%** — lỗi thật là Jest tự thoát mã 1
vì ngưỡng `coverageThreshold.global.branches` (55%, khai ở `apps/notification-service/
package.json`) không đạt, thực đo chỉ 49.57%. Đây là kiểu lỗi dễ gây hiểu lầm "test bị hỏng" trong
khi đúng ra là "test pass nhưng coverage tụt dưới sàn đã đặt" — 2 khái niệm khác nhau nhưng cùng
làm `jest` thoát mã khác 0.

**Nguyên nhân gốc:** đợt bổ sung cơ chế tự khởi động lại Kafka consumer sau CRASH (26/08/2026, mục
"5 đề xuất cải thiện") thêm code mới vào `failed-events-consumer.service.ts` — file này vốn nhỏ
(ít nhánh rẽ sẵn có) nên phần logic mới (dù đã có test khá đầy đủ cho `registerCrashHandler`/
`restartWithBackoff`) vẫn kéo tỷ lệ nhánh của riêng file xuống 57%, cộng dồn với 2 khoảng trống
nhánh rẽ **có từ trước, không liên quan đợt sửa gần đây**, kéo tổng thể toàn service xuống dưới
ngưỡng:
- `event-notification-builder.ts` (30.76% nhánh) — 3 case switch thêm từ CRM-lite/HRM-lite
  (04-05/08/2026: `deal.stage_changed`, `leave_request.approved`, `leave_request.rejected`) **chưa
  từng có bất kỳ test nào** kể từ khi thêm.
- `notifications.service.ts` (73.33% nhánh) — `markAsRead()`/`markAllAsRead()` (endpoint đánh dấu
  đã đọc) **chưa từng có test nào** dù đã tồn tại từ lâu.
- `redis.service.ts` (0% nhánh) — nhánh reject thật của `withTimeout()` (khi Redis tự trả lỗi
  trước khi kịp hết hạn timeout) chưa được test, chỉ mới test nhánh "treo" (timeout) và nhánh
  thành công.

**Đã sửa bằng cách bổ sung 14 test mới** (không đổi bất kỳ dòng code sản phẩm nào — đây thuần tuý
là lấp khoảng trống test có sẵn, không phải vá lỗi hành vi):
- `event-notification-builder.spec.ts`: +7 test (3 case CRM/HRM còn thiếu × nhánh sinh thông báo
  thành công + nhánh trả `null` khi thiếu field bắt buộc/không đúng điều kiện).
- `notifications.service.spec.ts`: +5 test cho `markAsRead` (id không hợp lệ, không tìm thấy, đã
  đọc sẵn thì no-op, chưa đọc thì đánh dấu+lưu+phát WebSocket) và `markAllAsRead`.
- `redis.service.spec.ts` (notification-service): +2 test cho nhánh reject thật của `withTimeout`
  (Error thật được ném nguyên vẹn; giá trị reject không phải Error được bọc thành 1 Error mới).

**Xác minh:** `jest --coverage` riêng `notification-service` — nhánh từ 49.57% → 60.68% (qua
ngưỡng 55%), 69/69 test pass (55 cũ + 14 mới). `npm run test:coverage` (root, đúng lệnh CI dùng) —
cả 12 workspace pass, không còn lỗi ngưỡng coverage nào. `npm run lint` và `npm run typecheck`
(root) chạy lại sau khi thêm test — sạch, không phát sinh lỗi/warning mới.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 29/08/2026 (phần "recheck sau khi
unit test thất bại dù lint đã sạch").*

---

## 29/08/2026 (bổ sung) — Merge nhánh `frontend` của Nguyễn Lê Tiến (lần 2) — 7 file conflict +
4 hồi quy ngữ nghĩa "im lặng" (không có dấu conflict nhưng vẫn sai)

Người dùng merge lại nhánh `frontend` của Tiến vào nhánh chính, phát sinh conflict Git thật (đánh
dấu `<<<<<<< HEAD` / `=======` / `>>>>>>> origin/frontend`) ở **7 file**: `components/ui/Modal.tsx`,
`features/projects/ProjectsListPage.tsx`, `features/dashboard/components/RecentActivityFeed.tsx`,
và 4 file JSON i18n (`en/dashboard.json`, `ja/dashboard.json`, `en/projects.json`, `ja/projects.json`).
Git không có sẵn trong môi trường CLI này nên xử lý trực tiếp trên nội dung file (grep dấu
conflict, đọc/so sánh 2 phía, không dùng `git merge`/`git status`).

**Quyết định thiết kế đáng chú ý nhất**: `RecentActivityFeed.tsx` — 2 bên có 2 cách hiện thực
KHÁC NHAU cho cùng 1 tính năng (dịch dòng hoạt động gần đây), độc lập nhau, cùng lúc: bản của tôi
(`parseActionDetails` + key `verbs.*`/`targets.*`, tách riêng động từ/đối tượng) và bản của Tiến
(`getActionDisplay` + key `actions.*`/`performedAction`, gộp thành 1 câu + hiển thị dạng "badge"
màu theo loại hành động - tạo/sửa/xoá). Chọn giữ bản của Tiến (UI trực quan hơn, đã dịch đầy đủ cả
3 ngôn ngữ), xoá hẳn `verbs`/`targets`/`activityCount` (key chết, không còn nơi nào dùng) khỏi cả
3 file `dashboard.json`. Nhân tiện dọn 1 lỗi trùng key JSON có từ trước (`projectCard.noDescription`
khai báo 2 lần trong `projects.json` cả 3 ngôn ngữ - JSON không báo lỗi nhưng giá trị đầu bị đè âm
thầm) và 4 cặp chuỗi lệch nhau giữa 2 bên (`priorityFilter`/`editProjectModal.title`/`leadLabel`/
`reopenProject`...) — đối chiếu với bản `vi/*.json` (đã tự merge sạch, dùng làm "trọng tài") để
chọn cách diễn đạt nhất quán, bỏ hẳn `priorityRequired` (key Tiến thêm nhưng không nơi nào gọi tới,
`vi` cũng không có).

**4 hồi quy ngữ nghĩa nghiêm trọng hơn — KHÔNG có dấu conflict nào** (Git 3-way merge không phát
hiện vì 2 bên sửa dòng khác nhau, không chồng lấn dòng-với-dòng, nhưng SAI về mặt logic khi đứng
cạnh nhau) — phát hiện qua `npm run lint`/`npm run typecheck`/`npm run lint:i18n-strings` báo lỗi
thật, không phải tự rà thủ công hết 101 file:
1. **`EditProjectModal.tsx`** — merge tự động (không đánh dấu) đã LẶP ĐÔI y hệt 2 đoạn JSX (nút
   "Đổi" hiển thị 2 lần; đoạn "Không tìm thấy thành viên" lặp 2 lần trong cùng 1 nhánh ternary) —
   lỗi thứ 2 phá cú pháp JSX thật sự (`error TS2657: JSX expressions must have one parent element`),
   chặn cả `lint` lẫn `typecheck`. Xoá bản lặp.
2. **`ProjectCard.tsx`/`ProjectDetailPage.tsx`** — bị merge "lùi" về đúng logic ĐÃ TỪNG SỬA ở lỗi
   MAJOR Fix 3 (26/08/2026): đọc `priority`/`leadUserId` từ `localStorage['ec_projects_metadata']`
   (hệ thống CŨ) thay vì trực tiếp từ `project.priority`/`project.leadUserId` (trường thật từ
   server) — chú thích 26/08 vẫn còn nguyên trong code (nói đúng là "giờ đọc thẳng từ server") NHƯNG
   đoạn code bên dưới lại làm ngược lại chú thích đó. Đồng thời cả 2 file tự khai báo lại 1 object
   `priorityMeta` y hệt nhau thay vì gọi `projectPriorityMeta()` dùng chung (`utils.ts`) — về đúng
   lỗi trùng lặp mà hàm này được tạo ra để xoá bỏ. Phát hiện qua ESLint cảnh báo
   `'projectPriorityMeta' is defined but never used` (dấu hiệu hàm dùng chung bị bỏ rơi).
3. **`EditProjectModal.tsx` `handleSubmit()`** — hồi quy CÙNG LỚP LỖI nghiêm trọng hơn: `mutate()`
   chỉ gửi `name`/`description`/`dueDate` lên server, còn `priority`/`leadUserId` NGƯỜI DÙNG VỪA
   CHỌN chỉ được ghi vào `localStorage` (hệ thống CŨ, đã bỏ) — sửa dự án qua modal này trước khi vá
   sẽ báo "Lưu thay đổi" thành công nhưng KHÔNG BAO GIỜ thực sự đổi độ ưu tiên/người phụ trách trên
   server. Sửa bằng cách gửi thẳng `priority`/`leadUserId: leadId || undefined` trong payload
   `mutate()` (đúng mẫu đã dùng ở `NewProjectModal.tsx`), bỏ hẳn nhánh ghi localStorage/tự phát sự
   kiện (`useUpdateProject()` đã tự `invalidateQueries(['projects'])`/`['project', id]` khi thành
   công, không cần cơ chế đồng bộ thủ công riêng nữa).
4. **4 chuỗi tiếng Việt có dấu hardcode sót lại** (`lint:i18n-strings` bắt được): `Sidebar.tsx`
   ("Doanh nghiệp / Tổ chức" — key `common:sidebar.subtitle` đã có sẵn, chỉ chưa gọi `t()`),
   `TaskCard.tsx` ("Quá hạn" trong tooltip chấm ưu tiên — tính năng mới của Tiến, thêm key
   `projects:taskCard.overdue`), `TaskDetailModal.tsx` ("Nhấp để đổi tên công việc" — tính năng đổi
   tên tại chỗ mới của Tiến, thêm key `projects:taskDetail.renameHint`), `TaskStatusDonut.tsx`
   (`defaultValue` hardcode tiếng Việt cho nhánh DOING dù key thật `projects:enums.taskStatus.DOING`
   luôn tồn tại nên nhánh đó không bao giờ chạy tới — đơn giản hoá về `defaultValue: status`).
5. **`DashboardPage.tsx`** (phát hiện qua `typecheck`, không phải `lint:i18n-strings`) — `daysMap`
   dùng khoá `'90d'`/`'1y'` trong khi `DateRangeOption` (type dùng chung, `types/index.ts`) đã đổi
   thành `'7d' | '30d' | 'quarter'` từ trước (khớp đúng bộ giá trị backend chấp nhận —
   `analytics-service` từ chối `'1y'` bằng `BadRequestException`, xác nhận qua
   `range.util.spec.ts`) — 2 bên sửa 2 nơi khác nhau (type ở 1 file, object dùng type ở file khác)
   nên Git không phát hiện được. Sửa `daysMap` về đúng `{'7d': 7, '30d': 30, quarter: 90}`.

**Xác minh:** `npm run lint` (root) sạch (0 lỗi, chỉ còn warning nền cũ không đổi). `npm run
lint:i18n-strings` sạch (0 vi phạm, từ 4 xuống 0). `npm run typecheck` (root) sạch (từ 2 lỗi biên
dịch xuống 0). `npm run test --workspace=apps/web` 18/18 pass. `npm run test:coverage` (root, đúng
lệnh CI) — cả 12 workspace pass, không lỗi ngưỡng coverage. Toàn bộ 4 file JSON hợp lệ cú pháp
(`ConvertFrom-Json` xác nhận).

**Bài học quy trình**: chỉ tìm dấu `<<<<<<<`/`=======`/`>>>>>>>` là KHÔNG ĐỦ để merge an toàn — Git
tự động gộp (không báo conflict) những vùng 2 bên sửa mà không chồng dòng, kể cả khi kết quả sai về
logic (đọc sai nguồn dữ liệu, gọi nhầm namespace i18n, dùng type/enum đã đổi ở nơi khác). Bắt buộc
chạy đủ `lint` + `lint:i18n-strings` + `typecheck` + `test` NGAY sau khi resolve conflict, không chỉ
xoá dấu conflict rồi coi là xong — 3/4 lỗi ở trên (Fix 2, 3, 5) không hề có dấu conflict nào.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 29/08/2026 (phần "merge nhánh
frontend của Tiến lần 2").*

---

## 15/09/2026 — Rà soát lại sau khoảng nghỉ 2 tuần: 102 chuỗi tiếng Việt hardcode + 5 lỗi thật từ
một đợt code mới của Tiến chưa từng qua kiểm tra

Quay lại dự án sau ~2 tuần không có phiên làm việc nào (tài liệu dừng đúng ở mục 29/08 phía trên).
Đọc lại toàn bộ `Doc/*.md` (trừ `GraduationReport.tex`) để nắm lại bối cảnh, sau đó chạy đủ gate
`lint` + `lint:i18n-strings` + `typecheck` + `test:coverage` để xác nhận "mọi thứ vẫn ổn" theo yêu
cầu của người dùng. `lint:i18n-strings` thất bại: **102 chuỗi tiếng Việt có dấu hardcode ngoài
i18n, trải trên 16 file** (Documents: `FileTable.tsx`/`FolderGrid.tsx`/`FolderShareModal.tsx`/
`ShareModal.tsx`/`DocumentsPage.tsx`; HRM: `AttendancePage.tsx`/`NewLeaveRequestModal.tsx`/
`LeaveRequestsPage.tsx`; CRM: `CustomerCard.tsx`/`DealKanbanBoard.tsx`/`EditCustomerModal.tsx`;
Notifications: `NotificationBell.tsx`/`NotificationsPage.tsx`/`utils.tsx`; Projects:
`KanbanBoard.tsx`). Đối chiếu timestamp file (toàn bộ ~35 file `apps/web` đổi cùng 1 giây, kể cả
nhiều file bản thân tôi đã tự sửa xong ở đợt 29/08 và nội dung không hề đổi) xác nhận đây là dấu
hiệu checkout lại repo, KHÔNG phải chỉnh sửa thật mới toàn bộ — nội dung thật sự mới chỉ nằm ở 16
file bị gắn cờ (một đợt code mới của Tiến, thuần frontend, không đụng backend, merge sạch không có
dấu conflict Git nào — khác hẳn 2 lần merge có conflict trước đó 25/08 và 29/08).

**Dịch toàn bộ 102 chuỗi** bằng 3 agent chạy song song theo khu vực tính năng (Documents; HRM;
CRM+Notifications+Projects gộp chung 1 agent vì mỗi khu vực nhỏ) — mỗi agent tự đọc quy ước namespace
`i18n` hiện có, thêm khoá mới vào cả `vi`/`en`/`ja`, tái sử dụng khoá khi 2 nơi dùng chung UI (vd
`documents:shareTargetPicker.*` dùng chung giữa `FolderShareModal.tsx`/`ShareModal.tsx` — 2 modal
này cố ý thiết kế song song từ 28/07/2026, không phải trùng lặp do merge lỗi). `lib/utils.ts` có 2
dòng báo động giả (`removeVietnameseTones()`, hàm chuẩn hoá tìm kiếm mới — pattern regex `/đ/g`/`/Đ/g`
chứa ký tự có dấu làm PATTERN, không phải chuỗi hiển thị) — gắn `i18n-lint-ignore`, cùng quy ước 2
điểm đã có sẵn trong file này từ trước.

**5 lỗi thật phát hiện qua chính quá trình dịch (đọc kỹ từng file để thêm `t()`), đã sửa:**
1. **`DealCard.tsx`** (CRM) — tính năng mới "cảnh báo deal sắp/đã quá hạn chốt" (tô đỏ ngày dự kiến
   chốt nếu ≤ 3 ngày hoặc đã qua) không loại trừ deal đã ở trạng thái cuối (`WON`/`LOST`) — 1 deal
   đã chốt xong từ lâu, có `expectedCloseDate` trong quá khứ, vẫn hiện màu đỏ cảnh báo dù không còn
   gì "sắp quá hạn" nữa. Sửa: bỏ qua nhánh tô màu khi `deal.stage` là `WON`/`LOST`.
2. **`DashboardPage.tsx`** — phát hiện 1 khối tính toán KPI/2 biểu đồ lại HOÀN TOÀN phía client (từ
   `allTasksQuery`/`allProjectsQuery`/`allUsersQuery`) đè lên kết quả từ Analytics Service, không có
   bất kỳ chú thích ngày tháng nào giải thích lý do (vi phạm ClaudeRule.md mục 7) — đã bổ sung chú
   thích ghi lại lý do khả dĩ nhất (số liệu "đúng tuyệt đối ngay lúc xem" đổi lấy chi phí tải toàn bộ
   task/project/user mỗi lần vào trang, thay vì 1 lệnh gọi tổng hợp sẵn) để lần sau không phải đoán
   lại. Trong lúc đọc kỹ khối này phát hiện thêm 2 vấn đề nhỏ: `allProjectsQuery` cứng `limit: 100`
   (đúng lớp lỗi "trần 100 làm mất dữ liệu" đã sửa ở Tier 1 22/08/2026 cho trang danh sách Dự án —
   tái diễn ở đây cho tổ chức có > 100 dự án) — nâng lên `limit: 500` khớp trần `PaginationQueryDto`;
   và 1 dòng chú thích cũ (28/07/2026) khẳng định bộ lọc phòng ban "KHÔNG ảnh hưởng biểu đồ Xu hướng"
   nay đã SAI (khối tính lại phía client khiến biểu đồ Xu hướng thực sự có lọc theo phòng ban) — sửa
   lại nội dung chú thích cho đúng thực tế hiện tại.
3. **`FileTable.tsx`** (Documents, tính năng chọn nhiều tệp/thao tác hàng loạt mới) — `selectedFileIds`
   không được xoá khi đổi thư mục (component không unmount lại khi đổi `folderId`) — chọn tệp ở thư
   mục A rồi chuyển sang thư mục B vẫn giữ "đã chọn" các id không còn thuộc `files` hiện tại, khiến
   thanh hành động hàng loạt (tải về/xoá) có thể âm thầm thao tác trên tệp không còn hiển thị trên
   màn hình. Sửa: `useEffect` xoá `selectedFileIds` mỗi khi `folderId` đổi.
4. **`DocumentsPage.tsx`** (tính năng kéo-thả tải lên toàn màn hình mới) — kéo nhiều tệp cùng lúc
   vào vùng thả chỉ âm thầm lấy `droppedFiles[0]`, các tệp còn lại mất không dấu vết, không thông
   báo gì (đúng thiết kế `UploadModal` chỉ nhận 1 tệp/lần, nhưng người dùng không biết vì sao các
   tệp kia "biến mất"). Sửa: thêm toast thông báo khi thả > 1 tệp cùng lúc.
5. **`AttendancePage.tsx`** (HRM, badge "Đi muộn"/"Đúng giờ" mới) — tính giờ check-in bằng
   `Date.getHours()/getMinutes()` (đọc theo timezone TRÌNH DUYỆT người xem), dù dòng chú thích ngay
   cạnh khẳng định "tính theo GMT+7" — đúng lớp lỗi đã được rà soát và sửa TOÀN DỰ ÁN ngày 22/07/2026
   (xem `formatDate`/`formatTime`, `lib/utils.ts`) nhưng tái diễn ở component mới này: người xem đặt
   múi giờ máy khác GMT+7 sẽ bị tính sai "đi muộn"/"đúng giờ" dù dữ liệu server đúng. Sửa bằng
   `Intl.DateTimeFormat` với `timeZone: 'Asia/Ho_Chi_Minh'`, cùng cách `formatDate` đã làm.

**Vài phát hiện khác, cố ý ghi nhận KHÔNG sửa** (mức Nhẹ, rủi ro thấp hoặc không phải lỗi thật):
- `FileTable.tsx` xoá hàng loạt gọi `deleteFile.mutate(id)` cho từng id mà không đợi/gộp kết quả rồi
  đóng hộp thoại xác nhận ngay — nhưng `useDeleteFile()` đã có sẵn `onError` báo toast riêng cho MỖI
  lần gọi thất bại (không phải thất bại hoàn toàn im lặng như báo cáo ban đầu), chỉ là hộp thoại xác
  nhận đóng lạc quan trước khi biết kết quả thật — đánh đổi UX chấp nhận được, không sửa.
- `notifications/utils.tsx` (`getNotificationVisualConfig`) so khớp chuỗi con tiếng Việt
  ("từ chối"/"duyệt"/"nghỉ phép"...) trực tiếp trên `title`/`message` do BACKEND sinh sẵn (không phải
  chuỗi UI tĩnh) để suy ra icon/màu hiển thị — đúng hành vi hiện tại (backend luôn sinh tiếng Việt,
  xem giới hạn đã ghi nhận ở `Technical_Spec.md` §18.2), nhưng sẽ âm thầm sai nếu sau này backend
  dịch nội dung thông báo sang Anh/Nhật — ghi nhận, không thuộc phạm vi sửa lỗi hiện tại.
- `AttendancePage.tsx`: giờ tổng công (`formatTotalHours`) không giới hạn/cảnh báo khi quên
  check-out qua đêm (khoảng cách giờ lớn bất thường); bộ lọc tháng chỉ liệt kê 6 tháng gần nhất
  (không có cách chọn tháng cũ hơn ngoài "Tất cả thời gian") — cả 2 là hạn chế nhỏ, không phải lỗi
  đúng-sai, để dành cho đợt sau nếu cần.
- `FolderShareModal.tsx` thiếu prop `preventCloseWhilePending` mà `ShareModal.tsx` (thiết kế song
  song, cùng khối UI) đã có — nhưng khác `ShareModal.tsx`, mutation của `FolderShareModal.tsx` KHÔNG
  tự gọi `onClose` khi thành công (chỉ `setTargetId('')`), nên đúng lớp lỗi "đóng nhầm modal vừa mở
  lại cho đối tượng khác" mà prop này chặn KHÔNG áp dụng được ở đây — chỉ là 1 điểm thiếu nhất quán
  vô hại, không sửa.

**Xác minh cuối:** `npm run lint:i18n-strings` từ 102 vi phạm → 0 (sạch trên cả 121 file quét, xác
nhận bởi cả 3 agent lẫn lượt chạy lại cuối cùng của tôi sau khi tự sửa `lib/utils.ts` và 5 lỗi thật
ở trên). `npm run lint` (root) sạch. `npm run typecheck` (root) sạch. `npm run test:coverage` (root,
đúng lệnh CI dùng) — cả 12 workspace pass, không lỗi ngưỡng coverage nào, không hồi quy số lượng test
so với lần chạy cuối 29/08/2026.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 15/09/2026.*

---

## 15/09/2026 (phản hồi GVHD) — 4 góp ý của giảng viên hướng dẫn sau khi xem báo cáo/demo

Người dùng chuyển tiếp 4 góp ý từ GVHD kèm phê duyệt triển khai cả 4 trong cùng 1 lượt làm việc,
độc lập hoàn toàn với đợt "rà soát lại sau khoảng nghỉ 2 tuần" ngay phía trên (đợt đó là tự rà soát
chủ động, đợt này là phản hồi bên ngoài từ giảng viên).

### 1. Lỗi logic "Nghỉ phép" — vẫn tạo được yêu cầu cho ngày đã qua

**Nguyên nhân gốc:** `apps/web/src/components/ui/DatePicker.tsx` đã khai báo prop `minDate` trong
kiểu (interface) từ trước, và `NewLeaveRequestModal.tsx` đã TRUYỀN prop này vào — nhưng thân
component `DatePicker` chưa từng đọc/dùng tới `minDate` ở bất kỳ đâu (dead prop, "trông như đã cài
đặt" nhưng thực chất không làm gì). Không ô ngày nào bị khoá trên lưới chọn ngày; gõ tay ngày quá
khứ vào ô input cũng không bị chặn. Backend (`LeaveRequestsService.create()`, hrm-service) trước đó
chỉ kiểm tra `startDate <= endDate`, không kiểm tra so với ngày hiện tại — nên kể cả khi vá riêng
frontend, gọi thẳng API (Postman, hoặc `ecap-mobile`) vẫn tạo được yêu cầu nghỉ phép cho ngày quá
khứ.

**Sửa ở cả 2 tầng** (đúng nguyên tắc đã áp dụng xuyên suốt dự án — validate ở UI chỉ là tiện ích,
backend luôn là "chốt" quyết định cuối cùng vì không thể tin dữ liệu từ client):
- `DatePicker.tsx`: nối `minDate` vào 3 nơi — (a) vòng lặp render lưới ngày, tính `isDisabled =
  Boolean(minDate) && dayStr < minDate!` rồi áp `disabled`+CSS làm mờ; (b) `handleSelectDay()` —
  thêm `if (minDate && dateStr < minDate) return;` chặn click trực tiếp (phòng trường hợp lưới chưa
  kịp re-render disable); (c) `handleManualInput()` — thêm điều kiện `(!minDate || formatted >=
  minDate)` vào nhánh chấp nhận giá trị gõ tay, để gõ thẳng 1 ngày quá khứ vào ô input cũng bị từ
  chối giống hệt click chuột.
- `apps/web/src/lib/utils.ts`: thêm hàm mới `getTodayGmt7DateString()` — dùng
  `new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Ho_Chi_Minh'}).format(new Date())` để lấy ngày
  hôm nay THEO ĐÚNG múi giờ GMT+7 của hệ thống (định dạng `en-CA` cho ra thẳng chuỗi `YYYY-MM-DD`),
  mirror đúng hàm `toGmt7DateString()` đã có sẵn ở backend (`attendance-date.util.ts`, dùng từ đợt
  sửa lỗi múi giờ toàn dự án 22/07/2026) — **cố ý không dùng `new Date().getFullYear()`/`.getMonth()`
  /`.getDate()` của trình duyệt**, vì các hàm đó trả về theo múi giờ CỤC BỘ của máy người dùng, có
  thể lệch hẳn với GMT+7 (ví dụ máy đặt UTC hoặc múi giờ khác) — đúng lớp lỗi đã bị cấm dùng từ đợt
  rà soát 22/07/2026.
- `NewLeaveRequestModal.tsx`: tính `todayGmt7 = getTodayGmt7DateString()` 1 lần khi mount, truyền
  `minDate={todayGmt7}` cho `DatePicker` ngày bắt đầu và `minDate={startDate || todayGmt7}` cho
  ngày kết thúc (không cho chọn ngày kết thúc trước ngày bắt đầu VỪA chọn, không chỉ trước hôm nay);
  thêm 2 kiểm tra đầu `handleSubmit()`: `startDate < todayGmt7` và `endDate < startDate`, có thông
  báo lỗi riêng (`hrm:newLeaveRequestModal.errors.startDateInPast`/`.endDateBeforeStart`, đã dịch cả
  3 ngôn ngữ).
- `LeaveRequestsService.create()` (hrm-service): thêm sau kiểm tra khoảng ngày hiện có —
  `const todayGmt7 = toGmt7DateString(new Date()); if (dto.startDate.slice(0,10) < todayGmt7) throw
  new BadRequestException({..., errorCode: ERROR_CODES.LEAVE_START_DATE_IN_PAST})` — so sánh CHUỖI
  ISO trực tiếp (`'YYYY-MM-DD' < 'YYYY-MM-DD'`), không parse sang `Date` object, đúng quy ước so
  sánh ngày-tháng đã dùng nhất quán trong toàn dự án (thứ tự lexicographic của chuỗi zero-pad trùng
  khớp thứ tự thời gian thật, tránh mọi rắc rối múi giờ khi parse). Mã lỗi mới
  `LEAVE_START_DATE_IN_PAST` thêm vào `packages/common-dto/src/constants/error-codes.constant.ts`
  (đã dịch `en`/`ja` trong `errors.json`, `vi` để trống theo đúng quy ước hiện có — xem đợt i18n
  20-21/08/2026).

**Phát hiện phụ khi viết test:** test thành công có sẵn của `leave-requests.service.spec.ts` hardcode
`startDate: '2026-09-01'` — do đồng hồ hệ thống thật của môi trường làm việc đã tiến tới khoảng
09/2026 (xác nhận qua `LastWriteTime` của file), giá trị này đã ÂM THẦM trở thành 1 ngày QUÁ KHỨ
thật tính đến lúc viết bản vá này, và sẽ bị chính kiểm tra mới thêm vào chặn nhầm ngay khi merge —
không phải lỗi của bản vá, mà là 1 test vốn đã "mục ruỗng" theo thời gian chờ sẵn để lộ ra. Sửa bằng
helper `futureDateStr(daysFromNow: number)` tính ngày tương lai tương đối lúc TEST CHẠY (không phải
lúc code được viết), áp dụng cho mọi test cần 1 ngày "chắc chắn còn ở tương lai"; giữ nguyên
`'2020-01-01'` (hardcode, nhưng là ngày quá khứ VĨNH VIỄN an toàn) cho test mới kiểm tra đúng nhánh
từ chối.

**Xác minh:** `npx jest leave-requests.service.spec.ts` (hrm-service) — 10/10 pass (8 test cũ + 2
test mới: tạo thành công khi `startDate` là HÔM NAY, từ chối khi `startDate` ở quá khứ với đúng
`errorCode`).

### 2. Nhầm lẫn RBAC — "Admin" so với "Org Admin"

GVHD hiểu rằng có "admin" và "employee", nhưng báo cáo lại nhắc tới 1 vai trò khác tên "org-admin"
mà GVHD đoán là lớn hơn "admin" — dấu hiệu cho thấy tài liệu (không phải code) đang mô tả không rõ
ràng. Rà soát trực tiếp mã nguồn (không suy đoán từ tài liệu cũ) để xác nhận sự thật:
- `packages/common-dto/src/enums/permission.enum.ts` (`DefaultRoleName`) — chỉ khai báo 3 giá trị:
  `ORG_ADMIN`, `MANAGER`, `EMPLOYEE`. Không có `ADMIN` độc lập.
- `apps/iam-service/src/roles/roles.service.ts` (`seedDefaultRoles()`) — hàm được gọi tự động cho
  MỌI tổ chức mới đăng ký (`AuthService.registerOrganization()`), chỉ tạo đúng 3 bản ghi `Role` ứng
  với 3 giá trị trên. Không có đường nào trong toàn bộ mã nguồn tạo ra 1 vai trò tên "Admin" khác.
- Nhãn "Quản trị" xuất hiện trên giao diện (mục menu Topbar dẫn tới `/admin/*`) là tên của KHU VỰC
  TRANG (route group `AdminPage.tsx` và các trang con), không phải tên 1 vai trò — đây chính là
  nguồn gốc thực sự của nhầm lẫn: người đọc báo cáo thấy chữ "Quản trị"/"Admin" ở menu và tự nhiên
  liên tưởng nó là 1 vai trò riêng, tách biệt với "Org Admin" đang thấy ở nơi khác (ma trận Vai trò
  & Phân quyền), trong khi thực ra là cùng 1 khái niệm.
- "Super Admin" — có mặt trong bảng vai trò gốc của `General_idea.md` §4 từ lúc khởi tạo tài liệu
  (18/07/2026) như 1 khái niệm ĐỊNH HƯỚNG (quản trị nhiều tổ chức, dành cho đội phát triển nền
  tảng) — nhưng CHƯA TỪNG được lập trình ở bất kỳ đợt triển khai nào sau đó. Xác nhận qua rà soát
  trực tiếp: không có bảng `super_admins`, không có `DefaultRoleName.SUPER_ADMIN`, không có logic
  phân quyền nào tham chiếu khái niệm này trong toàn bộ `apps/*`/`packages/*`.

**Kết luận: không phải lỗi code, mà là bảng vai trò ban đầu trong tài liệu không phân biệt rõ "đã
lập trình" và "định hướng tương lai/chưa triển khai", khiến người đọc báo cáo (GVHD) hiểu nhầm có 4
vai trò đang hoạt động thay vì 3.** Sửa bằng cách làm rõ tài liệu, không sửa mã nguồn:
- `Doc/General_idea.md` §4 — thêm đoạn giải thích ngay đầu mục (dẫn chiếu rõ "làm rõ 15/09/2026, sau
  phản hồi của GVHD"), thêm cột "Trạng thái" (✅ Đã lập trình / ⏳ Chưa lập trình) vào bảng vai trò,
  thêm ghi chú tách bạch 2 khái niệm dễ nhầm: "đa tổ chức" (nhiều SME dùng chung 1 lần triển khai —
  ĐÃ có, qua `organizationId` trên mọi bảng nghiệp vụ) khác với "Super Admin nhìn xuyên nhiều tổ
  chức" (CHƯA có — mọi guard/middleware hiện tại đều lọc cứng theo `organizationId` của chính người
  gọi, kể cả Org Admin).
- Thêm bullet mới vào chính mục "Lịch sử thay đổi tài liệu" của `General_idea.md`, trỏ ngược lại
  đúng mục này.

### 3. Lịch công ty (ngày lễ + sự kiện) cho Org Admin

Yêu cầu gốc khá mở ("1 cái lịch để đặt chỗ, thiết lập ngày lễ..."), thu hẹp phạm vi thành 1 MVP cụ
thể trước khi triển khai (đã nêu quyết định thiết kế trực tiếp trong hội thoại thay vì hỏi lại,
theo đúng tinh thần "cứ làm, người dùng đã phê duyệt trước"): 1 tính năng "Lịch công ty" với 2 loại
mục — `HOLIDAY` (ngày lễ) và `EVENT` (sự kiện/đặt chỗ nội bộ), chỉ Org Admin quản lý được (đúng với
văn cảnh câu hỏi gốc "org-admin's and admin's function" — thực chất là 1 vai trò duy nhất, xem §2
ở trên).

**Thiết kế:**
- 1 permission DUY NHẤT `PERMISSIONS.CALENDAR_MANAGE` (`calendar:manage`) — cố ý KHÔNG tách riêng
  quyền VIEW/MANAGE (mọi CRUD/xem đều yêu cầu permission này) vì chỉ Org Admin cần dùng tính năng
  này trong MVP hiện tại; Org Admin kế thừa quyền này TỰ ĐỘNG qua cơ chế có sẵn
  (`Object.values(PERMISSIONS)` — vai trò Org Admin luôn có TOÀN BỘ permission hệ thống, không cần
  liệt kê thủ công), còn Manager/Employee không được thêm permission này vào mảng quyền mặc định
  của họ (`DEFAULT_ROLE_PERMISSIONS`).
- Entity mới `CalendarEvent` (`apps/hrm-service/src/entities/calendar-event.entity.ts`) — đặt
  trong `hrm-service` thay vì tạo 1 service hoàn toàn mới: tính năng này cùng nhóm "HRM-lite" với
  chấm công/nghỉ phép đã có (quản lý thời gian/lịch trình con người), tái dùng hạ tầng Outbox +
  module NestJS sẵn có thay vì nhân bản hạ tầng cho 1 tính năng nhỏ. Field: `organizationId` (index),
  `title` (varchar 200), `description?` (text, optional), `type: CalendarEventType` (enum mới
  `HOLIDAY | EVENT`, mặc định `EVENT`), `startDate`/`endDate` (kiểu `date`, `startDate` có index),
  `createdByUserId`.
- CRUD đầy đủ theo đúng khuôn mẫu 7 lớp đã dùng nhất quán cho mọi module trong dự án: entity → DTO
  (`create-calendar-event.dto.ts`/`update-...`/`calendar-event-query.dto.ts`, mirror validation của
  `leave-requests`) → service (`calendar-events.service.ts` — `findAll()` lọc chồng lấn khoảng ngày
  bằng `LessThanOrEqual`/`MoreThanOrEqual` của TypeORM, `create()`/`delete()` theo transaction Outbox
  pattern) → controller (4 route, tất cả gate bằng `@RequirePermissions(PERMISSIONS.CALENDAR_MANAGE)`)
  → module → event Kafka (`CALENDAR_EVENT_CREATED`/`CALENDAR_EVENT_DELETED`, topic `KAFKA_TOPICS.HRM`
  — chỉ PHÁT, chưa có consumer nào tiêu thụ; để ngỏ cho 1 tính năng thông báo tương lai, không phải
  thiếu sót) → route Gateway (`/api/v1/calendar-events` thêm vào nhóm proxy `hrm-service` có sẵn) →
  frontend (`api.ts`/`hooks.ts` trong `features/admin/`, `CalendarEventModal.tsx` mới,
  `CalendarPage.tsx` mới — lưới tháng, route `/admin/calendar`, tab mới trong `AdminPage.tsx`).
- 2 mã lỗi mới: `CALENDAR_EVENT_NOT_FOUND`, `CALENDAR_EVENT_DATE_RANGE_INVALID` (đã dịch en/ja).

**Giới hạn đã biết (ghi nhận, không phải thiếu sót):** tổ chức đã tồn tại TRƯỚC khi tính năng này
triển khai (kể cả tổ chức demo tạo qua `npm run seed`) sẽ KHÔNG tự động có `calendar:manage` trên
vai trò Org Admin của họ — đúng tiền lệ đã có từ các đợt bổ sung permission mới cho CRM-lite/HRM-lite
trước đây (05/08/2026): permission mới không tự "vá ngược" vào role đã seed sẵn trong DB, chỉ áp
dụng cho tổ chức đăng ký MỚI sau thời điểm triển khai. Cần gọi `PATCH /roles/:id/permissions` thủ
công 1 lần (qua giao diện Quản trị > Vai trò & Phân quyền) nếu muốn bật tính năng này cho tổ chức
demo cũ.

**Xác minh:** `calendar-events.service.spec.ts` mới — 10/10 test (create/findAll/update/delete +
validate biên). `npx tsc --noEmit` sạch cho `hrm-service`/`gateway`/`apps/web`. Toàn bộ `hrm-service`
(`npx jest`) — 9 suite/53 test pass, `--coverage` không rớt ngưỡng.

### 4. "Quên mật khẩu" — trang + logic hoàn chỉnh

Tính năng hoàn toàn chưa tồn tại trước đó — kể cả hạ tầng gửi email cũng chưa có trong dự án. Thiết
kế theo đúng 2 tiền lệ bảo mật đã thiết lập từ trước, nêu rõ trong hội thoại trước khi triển khai:

**Chống dò email (anti-enumeration)** — mirror `DUMMY_PASSWORD_HASH`/chuẩn hoá email đã áp dụng cho
`login()` từ đợt review 22/07-25/08/2026: `AuthController.forgotPassword()` LUÔN trả về `{success:
true}` bất kể email có tồn tại trong hệ thống hay không, không phân biệt được qua response hay thời
gian phản hồi (nhánh "không tìm thấy user"/"user đã bị vô hiệu hoá" không làm gì thêm, trả cùng 1
response như nhánh thành công thật).

**Cấu hình ngoài tuỳ chọn, rỗng là trạng thái hợp lệ** — mirror `GEMINI_API_KEY`/`GROQ_API_KEY`
(analytics-service): `EmailService` (`apps/iam-service/src/email/email.service.ts`, dùng
`nodemailer`) chỉ dựng transporter SMTP thật khi `SMTP_HOST` khác rỗng; khi rỗng (mặc định dev nếu
chưa cấu hình), `sendPasswordResetEmail()` chỉ GHI LOG link reset thẳng ra log server thay vì gửi
thật — vẫn demo được TRỌN VẸN luồng "Quên mật khẩu" (bấm link thật, đặt lại mật khẩu thật) mà không
cần tài khoản Gmail/SendGrid thật. **Khác với Gemini/Groq** ở 1 điểm quan trọng: SMTP chưa cấu hình
hoặc gửi thất bại KHÔNG được phép làm `forgotPassword()` thất bại (sẽ phá vỡ đúng nguyên tắc chống
dò email ở trên) — `sendPasswordResetEmail()` bọc try/catch nuốt mọi lỗi gửi mail, chỉ log lại.

**Thiết kế token:** entity mới `PasswordResetToken` (`apps/iam-service/src/entities/password-reset-
token.entity.ts`) mirror gần như y hệt `RefreshToken` đã có (id của bản ghi CHÍNH LÀ `tokenId` nhúng
trong JWT, xác minh bằng cách tra cứu bản ghi Postgres theo id đó) — khác 2 điểm: (a) ký bằng
secret RIÊNG `jwt.resetSecret`/`JWT_RESET_SECRET` (khác hẳn access secret VÀ refresh secret — nếu 1
trong 2 secret kia từng bị lộ, kẻ tấn công vẫn không giả mạo được token reset mật khẩu, và ngược
lại); (b) dùng ĐƯỢC ĐÚNG 1 LẦN qua cột `usedAt` (không xoay vòng như refresh token), không cần Redis
blacklist vì token sống rất ngắn (mặc định 30 phút, `JWT_RESET_EXPIRES_IN`) và không có khái niệm
"thu hồi sớm" như logout().

**`AuthService.forgotPassword(dto)`:** chuẩn hoá email (`.trim().toLowerCase()`, đúng pattern đã
dùng ở `login()`/`registerOrganization()`) → tra user → nếu tìm thấy VÀ đang active: lưu 1
`PasswordResetToken` (lấy id sinh ra), ký JWT nhúng `tokenId` đó, dựng `resetLink =
${frontendUrl}/reset-password?token=${jwt}`, gọi `emailService.sendPasswordResetEmail()` — nhưng dù
nhánh nào cũng LUÔN return `{success: true}` giống hệt nhau.

**`AuthService.resetPassword(dto)`:** verify JWT bằng `jwt.resetSecret` → tra `PasswordResetToken`
theo `tokenId` trong payload → từ chối nếu KHÔNG tìm thấy / đã `usedAt` / đã hết hạn / user gắn với
token không còn active — dùng 1 MÃ LỖI CHUNG DUY NHẤT `PASSWORD_RESET_TOKEN_INVALID` cho TẤT CẢ các
nhánh từ chối này (không tách riêng "sai chữ ký"/"hết hạn"/"đã dùng rồi" như đã tách `REFRESH_TOKEN_
INVALID` vs `REFRESH_TOKEN_REVOKED`) — cố ý, vì đây là 1 endpoint CÔNG KHAI (không đăng nhập), tiết
lộ chính xác lý do thất bại giúp kẻ tấn công đoán được trạng thái token/tài khoản. Khi thành công:
hash mật khẩu mới (`bcrypt.hash(..., 10)`, khớp `login()`), đánh dấu `usedAt`, và **xoá TOÀN BỘ
`RefreshToken` hiện có của user** trong cùng 1 transaction — đăng xuất khỏi MỌI thiết bị sau khi đặt
lại mật khẩu (phòng trường hợp kẻ tấn công đã chiếm được 1 phiên đăng nhập từ trước) — chỉ cần xoá
bản ghi Postgres (nguồn sự thật chính của `RefreshToken`, không cần ghi thêm Redis blacklist từng
token, đúng thiết kế `revokeRefreshToken()` có sẵn).

**Hạ tầng:** thêm service `mailhog` mới vào `infra/docker-compose.yml` — SMTP giả lập
(`mailhog/mailhog:v1.0.1`), cổng SMTP (1025) chỉ nội bộ `internal-net`, cổng Web UI (8025) map ra
`127.0.0.1` để xem lại email đã "gửi" (không gửi ra ngoài thật, an toàn tuyệt đối cho demo/dev,
cùng quy ước giới hạn `127.0.0.1` đã áp dụng cho Prometheus/Grafana/Alertmanager). `iam-service`
trong compose trỏ sẵn `SMTP_HOST=mailhog` — không cần cấu hình gì thêm để demo được luồng đầy đủ.
Thêm `JWT_RESET_SECRET`/`JWT_RESET_EXPIRES_IN`/`SMTP_FROM`/`FRONTEND_URL` vào `infra/.env.example`
và `apps/iam-service/.env.example`.

**Frontend:** `ForgotPasswordPage.tsx` (route `/forgot-password`) — form 1 trường email, sau khi
submit LUÔN chuyển sang màn xác nhận "đã gửi (nếu email tồn tại)" bất kể thực tế thế nào (đúng thiết
kế backend, không có cách nào phân biệt được từ frontend); `ResetPasswordPage.tsx` (route `/reset-
password?token=...`) — đọc `token` từ query string qua `useSearchParams`, thiếu token thì hiện
hướng dẫn "yêu cầu liên kết mới" thay vì 1 form chắc chắn sẽ lỗi khi submit; liên kết "Quên mật
khẩu?" mới thêm vào `LoginPage.tsx` ngay dưới ô mật khẩu. Cả 2 trang dùng lại `AuthLayout.tsx`/
`FormField`/`PasswordInput` có sẵn, không tạo layout mới. i18n đầy đủ vi/en/ja (`auth.json`, thêm
namespace `forgotPasswordPage`/`resetPasswordPage` + 2 mục `hooks.forgotPassword`/`hooks.
resetPassword`).

**Xác minh:** `auth.service.spec.ts` — bổ sung 19 test mới cho `forgotPassword`/`resetPassword` (3
case forgotPassword: user active/không tồn tại/đã vô hiệu hoá — cả 3 đều assert response ra ngoài
GIỐNG HỆT nhau; 6 case resetPassword: thành công + 5 nhánh từ chối) — tổng `auth.service.spec.ts`
19/19 pass. Toàn bộ `iam-service` (`npx jest --coverage`) — 11 suite/64 test pass, không rớt ngưỡng
coverage (`coverageThreshold.global` 45%/35%/15%/45%, thực đo cao hơn nhiều ở mọi chỉ số). Khởi động
Vite dev server thật, xác nhận cả 3 route `/login`/`/forgot-password`/`/reset-password?token=abc`
đều trả `200` (không xác nhận được bằng mắt do môi trường CLI không có trình duyệt tương tác được —
ghi nhận rõ giới hạn này thay vì khẳng định đã "xem qua trình duyệt").

### Gate cuối cho cả 4 mục

`npm run build:libs` (root) sạch. `npm run typecheck` (root, cả 9 service backend + `apps/web`)
sạch. `npm run lint` (root) — 0 lỗi (32 warning còn lại đều là nền cũ, không liên quan 4 file/module
mới thêm — đã đối chiếu từng file trong output lint, không có file nào của đợt này xuất hiện).
`npm run lint:i18n-strings` — sạch, 125 file quét (không hồi quy so với 121 file của đợt 15/09 phía
trên — 4 file `apps/web` mới thêm đều tuân thủ i18n ngay từ đầu, không phát sinh vi phạm mới).
`npm run test` (root, dùng `--if-present` nên tự bỏ qua workspace `e2e` — không có script `test`
riêng từ trước, xem ghi chú 26/08/2026) — toàn bộ 12 workspace pass, không hồi quy số lượng test so
với lần chạy cuối 15/09/2026 (rà soát lại sau khoảng nghỉ). `npm run build -w apps/web` (production)
thành công — 2 chunk mới `ForgotPasswordPage`/`ResetPasswordPage` được Vite tự tách riêng đúng theo
`React.lazy()` đã khai báo ở `App.tsx`, không gộp chung vào bundle chính.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 15/09/2026 (phần "phản hồi GVHD").*

---

## 16/09/2026 — Merge nhánh `frontend` của Nguyễn Lê Tiến (lần 3) — 23 file conflict Git thật + 1 hồi quy ngữ nghĩa "im lặng"

Người dùng tự merge nhánh `frontend` của Tiến vào nhánh chính bằng công cụ Git riêng (môi trường
CLI này không có `git`), để lại dấu conflict (`<<<<<<< HEAD` / `=======` / `>>>>>>> origin/frontend`)
trong **23 file**, toàn bộ đều trong `apps/web` — 69 khối conflict: `i18n/locales/{vi,en,ja}/
{hrm,documents,crm,admin}.json` (12 file, 1-3 khối/file), `components/ui/DatePicker.tsx` (3),
`features/hrm/{AttendancePage.tsx (23!), LeaveRequestsPage.tsx (1), components/
NewLeaveRequestModal.tsx (2)}`, `features/documents/{DocumentsPage.tsx (2), components/
FileTable.tsx (1), components/FolderGrid.tsx (2)}`, `features/crm/components/CustomerCard.tsx (2)`,
`features/notifications/{utils.tsx (9), NotificationsPage.tsx (2), components/
NotificationBell.tsx (1)}`.

**Cách xử lý**: `admin.json` (3 file, 1 khối/file) + `DatePicker.tsx`/`NewLeaveRequestModal.tsx` (5
khối, gắn trực tiếp với bản vá "Nghỉ phép chọn được ngày quá khứ" 15/09/2026 của chính tôi) tự giải
quyết trực tiếp; 4 nhóm còn lại (HRM, Documents, CRM, Notifications — 61 khối) giao cho 4 agent chạy
song song, mỗi agent 1 khu vực tính năng, cùng bộ hướng dẫn: đọc CẢ HAI phía đầy đủ (không chỉ vài
dòng đánh dấu), phân biệt "cả 2 phía cùng sửa 1 bug độc lập" (chọn 1 bản, xoá bản trùng) với "cả 2
phía cùng thêm tính năng khác nhau" (gộp cả 2), và đặc biệt canh chừng hiện tượng đã biết từ 2 lần
merge Tiến trước (29/08, đợt "rà soát lại" 15/09): Git 3-way merge có thể gộp SẠCH (không báo
conflict) 2 đoạn thêm khác dòng nhưng cùng ý — để lại `const` trùng tên trong cùng scope hoặc key
JSON trùng trong cùng object (giá trị đầu bị đè âm thầm).

**Phát hiện qua chính tôi** (`DatePicker.tsx`, ngoài vùng conflict được đánh dấu): cả 2 phía độc lập
thêm cơ chế disable ô ngày `< minDate` (đúng bản vá 15/09/2026 của tôi, và Tiến làm y hệt) — merge
gộp sạch phần tính `isDisabled`, để lại **2 lần khai báo `const isDisabled`** trong cùng 1 vòng lặp
render (`dateStr`/`formattedMonth`/`formattedDay` của Tiến VÀ `dayStr` của tôi, tính ra CÙNG 1 giá
trị) — lỗi biên dịch thật nếu không gộp lại. Giữ 1 bản tính duy nhất (dùng tên `dateStr` của Tiến,
giữ chú thích lý do so sánh chuỗi của tôi), giữ kiểu tô màu ô bị khoá đẹp hơn của Tiến
(`line-through`/nền mờ) thay vì bản đơn giản của tôi.

**Phát hiện qua 4 agent** (đầy đủ trong báo cáo từng agent, tóm tắt):
- **HRM** (33 khối — lớn nhất): `AttendancePage.tsx` 23 khối hoá ra CHỈ 1 nguyên nhân lặp lại nhiều
  lần — cả 2 phía độc lập đặt tên khác nhau cho CÙNG khái niệm (`statusBadge`/`statuses`,
  `monthFilter`/`filter`, `photoModal`/`photoProofModal`, `viewProofIn`/`viewCheckInProofTitle`...)
  — agent giữ bản khớp đúng quy ước đặt tên sẵn có của file, xoá bản trùng khỏi cả 3 locale.
  **Bug thật tìm thấy** ở `LeaveRequestsPage.tsx` (1 khối): bản merge của tôi gọi
  `parseLeaveReason(request.reason)` THIẾU tham số bắt buộc thứ 2 (`t`) — sẽ ném lỗi runtime
  "t is not a function" ngay khi có 1 đơn nghỉ phép nào đó có `reason` đúng định dạng
  `[ANNUAL] ...`; bản của Tiến gọi đúng đủ tham số nhưng lại hardcode fallback tên nhân viên
  `'Nhân viên'` thay vì dùng key i18n có sẵn. Gộp đúng nửa tốt của mỗi bên.
- **Documents** (8 khối): cùng lớp "2 tên cho 1 khái niệm" (`viewMode.*`/`viewGrid*`,
  `updatedLabel`/`updatedAt`, `loadingFileCount`/`loading`) + phát hiện phụ 2 cặp key JSON trùng
  lặp cơ học thật (`documentsPage.searchPlaceholder`, `fileTable.selectFileAria`/`selectAllAria`
  mỗi key khai báo 2 lần, cùng giá trị — vô hại nhưng dọn cho sạch).
- **CRM** (8 khối): cùng lớp đặt tên trùng (`editCustomer`/`edit`, `lastInteraction`/`interaction`)
  + xác nhận `DealKanbanBoard.tsx` cần đúng section `kanban` từ phía tôi (Tiến bỏ sót khi merge thủ
  công đoạn đó), giữ lại đúng.
- **Notifications** (12 khối): gộp 2 cách viết `getNotificationVisualConfig` (giữ điều kiện match
  cả 2 phía cộng lại), gộp `targetName`/`targetKey` theo cấu trúc bắt buộc của Tiến (HEAD thiếu hẳn
  field `targetKey` — sẽ lỗi kiểu TypeScript nếu giữ nguyên). **Bug thật tìm thấy** (ngoài vùng
  conflict): `cleanNotificationMessage()` gọi `.toUpperCase()` lên CHÍNH CHUỖI PATTERN thay vì lên
  kết quả khớp được (`'(#$1)'.toUpperCase()` là no-op vì không ký tự nào trong `(#$1)` có
  hoa/thường) — mã hash UUID được "dọn" khỏi thông báo đáng lẽ phải viết hoa nhưng vẫn giữ nguyên
  chữ thường; sửa bằng callback `.replace(pattern, (_m, hex) => `(#${hex.toUpperCase()})`)`.

**Hồi quy phát hiện SAU khi gộp xong (chạy lại toàn bộ gate, không phải trong vùng conflict nào)**:
1. `NotificationBell.tsx` — `<Dropdown align="end" contentClassName="...">`: cả 2 prop đều SAI so
   với API thật của `Dropdown.tsx` (`align?: 'left'|'right'` — không có `'end'`; tên prop đúng là
   `panelClassName`, không phải `contentClassName`) — lỗi biên dịch thật, phát hiện qua
   `npm run typecheck`. Đây là code của Tiến, chưa từng qua conflict nên chưa ai đọc lại — sửa
   thành `align="right"` (khớp mặc định), `panelClassName`.
2. `apps/notification-service/src/notifications/notifications.service.spec.ts` — 2 test kỳ vọng
   `filter.type` là chuỗi tuyệt đối (`'task.assigned'`), nhưng `NotificationsService.findForUser()`
   thực tế đã xây `filter.type` thành 1 `RegExp` khớp TIỀN TỐ (cho phép lọc `'leave_request'` khớp
   cả `'leave_request.approved'`/`'leave_request.rejected'`) — tính năng có chủ đích (có chú thích
   giải thích rõ trong service), test chỉ đơn giản chưa được cập nhật theo. Không phải file
   `apps/web` nên KHÔNG nằm trong 23 file có dấu conflict — merge sạch, chỉ lộ ra khi chạy lại toàn
   bộ `npm run test`. Sửa lại test để so khớp bằng `RegExp`/`.test(...)` thay vì so sánh chuỗi.
3. Gate `lint:i18n-strings` phát hiện thêm **83 chuỗi tiếng Việt hardcode mới** (đúng lớp phát hiện
   như đợt "rà soát lại sau khoảng nghỉ 2 tuần" 15/09/2026 — code của Tiến merge sạch nhưng chưa
   từng qua bộ kiểm tra này) trên 10 file KHÔNG nằm trong 23 file conflict (`Topbar.tsx`,
   `RoleCheckboxList.tsx`, `DepartmentsPage.tsx`, `MembersPage.tsx`, `RolesPermissionsPage.tsx`,
   `ProfilePage.tsx`, `AnalyticsPage.tsx`, `LeaveRequestsPage.tsx`, `NotificationsPage.tsx`,
   `notifications/utils.tsx`). Giao lại cho 4 agent song song khác (theo khu vực): 1 agent xác nhận
   và XOÁ hẳn (không chỉ `i18n-lint-ignore`) các nhánh `.includes('quản trị'/'quản lý'/'nhân viên')`
   so khớp tên vai trò — xác nhận qua rà soát toàn bộ mã nguồn rằng `Role.name` KHÔNG BAO GIỜ có thể
   là tiếng Việt (chỉ được seed bằng 3 giá trị tiếng Anh cố định, không có endpoint đổi tên vai
   trò) nên các nhánh đó là code chết thật sự, không phải ngoại lệ hợp lệ; 1 agent dịch đầy đủ 32
   nhãn quyền hạn trong `RolesPermissionsPage.tsx` (tái sử dụng key `admin:rolesPermissionsPage.
   permissions.*` đã có sẵn, khớp 100% với văn bản hardcode — không cần dịch lại); 1 agent xử lý
   `AnalyticsPage.tsx` (tách đúng 2 loại: pattern-matching lên văn bản AI (Gemini/Groq) tiếng Việt
   do backend sinh ra → `i18n-lint-ignore`, còn 3 tên dự án demo + 3 câu fallback + 3 nhãn
   Điểm sáng/Rủi ro/Khuyến nghị là văn bản UI thật → dịch đầy đủ vi/en/ja); 1 agent gắn
   `i18n-lint-ignore` cho các điểm so khớp còn lại (`LeaveRequestsPage.tsx`'s `parseLeaveReason()` -
   so khớp dữ liệu ĐÃ LƯU từ trước khi có quy ước `[ANNUAL]`-prefix; `NotificationsPage.tsx`/
   `notifications/utils.tsx` - so khớp `title` do backend sinh sẵn, cùng loại đã có tiền lệ).
4. Gói `packages/common-dto`: `coverageThreshold.functions` (30%) tụt xuống 28.57% — KHÔNG do đợt
   merge này (không đổi code sản phẩm nào của gói) mà do cấu trúc: mỗi `export enum` biên dịch
   thành 1 hàm IIFE runtime, và gói này có 5 file enum chưa từng có test nào import tới chúng (file
   test duy nhất từ trước, `pagination.dto.spec.ts`, chỉ đụng tới `dto/pagination.dto.ts`) — thêm 1
   enum mới bất kỳ (kể cả không đổi code) đều kéo % xuống dần theo thời gian. Lấp bằng 1 file test
   mới (`enums/enums.spec.ts`, 22 test) xác nhận giá trị của cả 6 enum/hằng số dùng chung
   (`TaskStatus`, `ProjectStatus`, `DealStage`, `LeaveRequestStatus`, `CalendarEventType`,
   `DefaultRoleName`/`PERMISSIONS`/`DEFAULT_ROLE_PERMISSIONS`) — vừa lấp ngưỡng vừa là lưới an toàn
   thật chống đổi tên/xoá nhầm 1 giá trị enum (hợp đồng dữ liệu lưu thẳng vào DB, dùng xuyên nhiều
   service).

**Xác minh cuối cùng**: `node scripts/check-hardcoded-vietnamese.js` sạch (129 file, 0 vi phạm).
`npm run typecheck` (root, cả 9 service + `apps/web`) sạch. `npm run lint` (root) 0 lỗi (chỉ còn
warning nền cũ, không tăng). `npm run test` (root) — 12/12 workspace pass, không hồi quy số lượng
test. `npm run test:coverage` (root) — sạch, không rớt ngưỡng ở bất kỳ workspace nào (kể cả
`common-dto` sau khi vá). `npm run build -w apps/web` (production) thành công.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 16/09/2026 (phần "merge nhánh
frontend lần 3 + Super Admin").*

---

## 16/09/2026 — Tính năng mới: "Super Admin" (quản trị nền tảng, xuyên nhiều tổ chức)

Người dùng yêu cầu triển khai "Super Admin" — vai trò được `General_idea.md` §4 ghi nhận từ
18/07/2026 như 1 khái niệm ĐỊNH HƯỚNG, CHƯA từng lập trình (làm rõ lại 15/09/2026 sau phản hồi
GVHD, xem mục "phản hồi GVHD" phía trên). Đây là lần ĐẦU TIÊN hệ thống có 1 tài khoản nhìn xuyên
được NHIỀU tổ chức — quyết định kiến trúc quan trọng nhất là **giới hạn phạm vi nhìn-xuyên-tổ-chức
đó ở ĐÚNG 1 nơi duy nhất: quản lý vòng đời entity `Organization` trong `iam-service`**, KHÔNG mở
rộng sang bất kỳ dữ liệu nghiệp vụ nào của 6 service còn lại (dự án, tài liệu, khách hàng, chấm
công, báo cáo...) — giữ nguyên bất biến "đa tổ chức, không tổ chức nào nhìn xuyên tổ chức khác"
(`General_idea.md` §4) cho MỌI dữ liệu nghiệp vụ, chỉ phá lệ đúng 1 chỗ có kiểm soát.

**Thiết kế chống đổ vỡ kiến trúc hiện có**: `InternalAuthGuard` (`packages/common-guard`) bắt buộc
mọi request phải mang `x-org-id` KHÔNG RỖNG mới qua được (từ chối cứng nếu thiếu) — nếu cho
`User.organizationId` là `null`/nullable cho Super Admin sẽ phải sửa lại guard này VÀ mọi câu
truy vấn `WHERE organizationId = ...` ở 7 service, rủi ro rất lớn cho 1 tính năng phụ. Thay vào đó:
tạo 1 Organization "hệ thống" DUY NHẤT (`Organization.isSystem: boolean`, cột mới) chỉ để "an cư"
tài khoản Super Admin (thoả FK `organizationId NOT NULL` mà không phải sửa gì ở 7 service khác),
và 1 cột `User.isSuperAdmin: boolean` (mặc định `false`) đánh dấu quyền hạn thật sự — hoàn toàn
tách biệt khỏi hệ thống Role/Permission theo tổ chức hiện có (Super Admin không có `Role` nào,
`permissions[]` luôn rỗng).

**Luồng xác thực**: `AuthContext`/`JwtAccessPayload` (`packages/common-dto`) thêm field
`isSuperAdmin: boolean`; Gateway forward qua header nội bộ mới `x-is-super-admin`
(`inject-auth-headers.ts`); `InternalAuthGuard` đọc lại thành `AuthContext.isSuperAdmin`. Guard mới
`SuperAdminGuard` + decorator `@RequireSuperAdmin()` (`packages/common-guard`, mirror đúng mẫu
`PermissionsGuard`/`@RequirePermissions()` nhưng tách guard riêng vì đây là 1 cấp độ quyền hạn khác
hẳn RBAC theo tổ chức) — chỉ đăng ký làm `APP_GUARD` thứ 3 trong `iam-service` (không phải cả 7
service), giữ phạm vi ảnh hưởng nhỏ nhất có thể.

**Khoá/mở khoá 1 tổ chức**: `Organization.isActive: boolean` (cột mới, mặc định `true`) — mirror
đúng ý tưởng `User.isActive` nhưng ở cấp tổ chức. `AuthService.login()`/`refresh()` gộp kiểm tra
`!user.organization.isActive` vào CHUNG nhánh chống đoán tài khoản đã có sẵn (cùng "Email hoặc mật
khẩu không đúng"/`INVALID_CREDENTIALS` cho `login()`, cùng `USER_INACTIVE_OR_MISSING` cho
`refresh()`) — không tạo mã lỗi riêng để không lộ "tổ chức bạn đã bị khoá" khác với "sai mật khẩu"
cho kẻ tấn công đang dò tài khoản. Khoá 1 tổ chức còn chủ động blacklist Redis access token của
TOÀN BỘ user thuộc tổ chức đó ngay lập tức (mirror `UsersService.deactivate()` cho 1 user, nay lặp
cho cả danh sách, fail-open giống hệt nếu Redis lỗi).

**Bootstrap**: không có luồng đăng ký Super Admin qua API (sẽ là lỗ hổng bảo mật nghiêm trọng nếu
bất kỳ ai tự đăng ký được quyền quản trị toàn nền tảng) — `SuperAdminBootstrapService`
(`OnModuleInit`) tự tạo tài khoản Super Admin ĐẦU TIÊN lúc `iam-service` khởi động, CHỈ khi 2 biến
môi trường `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD` được cấu hình (để trống = tắt hoàn toàn tính
năng, mirror triết lý "cấu hình ngoài tuỳ chọn" đã áp dụng cho SMTP/Gemini/Groq) VÀ chưa có user
nào dùng đúng email đó (idempotent tuyệt đối — không bao giờ ghi đè tài khoản đã tồn tại, kể cả sau
khi Super Admin tự đổi mật khẩu, an toàn qua vô số lần restart service).

**API mới** (`apps/iam-service/src/platform-admin/`, route `/api/v1/platform-admin/*`, Gateway
thêm prefix vào nhóm proxy `iam-service` sẵn có): `GET organizations` (danh sách phân trang, loại
trừ tổ chức hệ thống qua `isSystem: false`, kèm `userCount` đếm riêng từng tổ chức — quy mô đồ án
tốt nghiệp không cần tối ưu 1 subquery gộp), `GET organizations/:id`, `PATCH organizations/:id/
{de,re}activate`, `GET stats` (tổng số tổ chức/tổ chức đang hoạt động/tổng người dùng, không tính
Super Admin vào tổng người dùng).

**Frontend**: Super Admin có 1 khu vực HOÀN TOÀN RIÊNG (`/platform-admin`, `PlatformAdminPage.tsx`)
— KHÔNG dùng `AppShell`/`Sidebar`/`Topbar` hiện có (những thành phần đó giả định người dùng thuộc 1
tổ chức nghiệp vụ thật, vô nghĩa với Super Admin). `ProtectedRoute.tsx` bổ sung prop
`requireSuperAdmin` VÀ tự động điều hướng 2 CHIỀU: Super Admin cố vào bất kỳ trang nào khác đều bị
đẩy về `/platform-admin` (tránh họ thấy 1 dashboard trống trơn của tổ chức "hệ thống"), người dùng
thường cố vào `/platform-admin` bị đẩy về `/dashboard`. `useLogin()` kiểm tra `data.user.isSuperAdmin`
để điều hướng đúng ngay sau đăng nhập. Thêm 1 thẻ tài khoản demo thứ 4 (Super Admin) vào widget có
sẵn trên `LoginPage.tsx`, khớp đúng giá trị mặc định của `SUPER_ADMIN_EMAIL`/`PASSWORD` trong
`infra/.env.example` — demo được ngay không cần biết thông tin đăng nhập ẩn.

**Xác minh**: `platform-admin.service.spec.ts` (8 test), `super-admin-bootstrap.service.spec.ts`
(4 test, gồm cả trường hợp tính năng tắt + idempotent), `super-admin.guard.spec.ts` (4 test),
bổ sung test cho `InternalAuthGuard`/`inject-auth-headers.ts` (header `x-is-super-admin` cả 2
chiều true/false), bổ sung 1 test `login()` cho nhánh tổ chức bị khoá. `iam-service`: 13 suite/77
test pass. Gate cuối cùng (chạy CHUNG với đợt merge ở mục ngay trên, cùng 1 lượt xác minh):
typecheck/lint/lint:i18n-strings/test/test:coverage toàn bộ 12 workspace sạch, `build -w apps/web`
production thành công (chunk `PlatformAdminPage` được tách riêng đúng theo `React.lazy()`).

**Giới hạn đã biết (ghi nhận, không phải thiếu sót)**: Super Admin CHỈ quản lý được vòng đời tổ
chức (xem/khoá/mở khoá), KHÔNG xem được danh sách người dùng bên trong từng tổ chức (chỉ có số
đếm) — quyết định có chủ đích để không phải đụng tới logic lọc theo tổ chức sẵn có của
`UsersService`, giữ đúng bất biến "không xem xuyên dữ liệu nghiệp vụ". Có thể mở rộng sau nếu cần.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 16/09/2026 (phần "merge nhánh
frontend lần 3 + Super Admin").*

---

## 16/09/2026 (bổ sung lần 3) — Container Docker cũ 3 tuần + lỗi mojibake tên file + thay dữ liệu E2E bằng dữ liệu CRM thật

Người dùng báo cáo không thấy các thay đổi vừa merge/Super Admin ở đâu cả, kèm 1 ảnh chụp tên file
tải lên bị lỗi hiển thị kiểu `Biá»u máº«u...`. Rà soát trực tiếp `.git` (không có git CLI trong
sandbox, đọc thẳng object) xác nhận mã nguồn đã đúng, đủ — nguyên nhân thật: **toàn bộ 9 container
ứng dụng đang chạy image build từ 24/08/2026**, cũ hơn 3 tuần so với đợt merge/Super Admin vừa xong.
Rebuild + `up -d` lại cả 9 service phát hiện thêm 1 lỗi thật tiềm ẩn: `notification-service` (image
cũ) dùng quy ước `MONGO_URI` ghép sẵn, trong khi `docker-compose.yml` (đã cập nhật từ 26/08) chỉ còn
truyền 5 biến `MONGO_HOST/PORT/...` — image cũ không đọc được, rơi về `localhost` mặc định, service
CRASH lúc khởi động lại; tự khỏi sau khi rebuild với code hiện tại.

**Lỗi mojibake**: Busboy (thư viện Multer dùng bên trong `FileInterceptor`) mặc định giải mã tham số
`filename` của header multipart theo Latin-1 (quy ước cũ RFC 2388), trong khi trình duyệt hiện đại
gửi thẳng byte UTF-8 không kèm khai báo charset — 1 tên file tiếng Việt có dấu bị hiểu nhầm byte.
Thêm `decodeMulterFilename()` (`apps/document-service/src/files/utils/decode-multer-filename.util.ts`)
chạy TRƯỚC `sanitizeFileName()` ở cả `upload()`/`uploadNewVersion()` — có 1 lớp bảo vệ (giữ nguyên
chuỗi gốc nếu kết quả sau khi đổi sinh ký tự thay thế U+FFFD) để không phá hỏng 1 tên file vốn đã
đúng. Chỉ ảnh hưởng tải file mới — dữ liệu cũ đã lưu sai không tự sửa lại.

**Thay dữ liệu**: xoá 22 dự án + 12 khách hàng + cascade con do Playwright e2e sinh ra (đã xác nhận
cô lập hoàn toàn trong tổ chức demo, không giao thoa dữ liệu thật), qua API thật (không SQL thô, giữ
đúng cascade/outbox); 13 tài khoản e2e giả hoá ra đã tự bị vô hiệu hoá sẵn (tự dọn dẹp của chính bộ
test). Thêm 12 khách hàng + 24 deal CRM **thật, có tên công ty/ngành nghề Việt Nam đa dạng** (không
phải placeholder) — lý do: người dùng cần dữ liệu "chân thực" khi demo tính năng AI Insight (rà soát
lại phát hiện tính năng này thực chất dùng **Gemini + Groq**, không phải Grok/xAI như người dùng
tưởng — không có tích hợp xAI nào trong dự án; chỉ phân tích số liệu tổng hợp task/dự án từ
TimescaleDB, không đọc dữ liệu CRM, nhưng xoá bớt 22 dự án rác vẫn giúp "top 5 dự án" trong prompt AI
sạch hơn). Đồng thời vá dấu tiếng Việt còn thiếu (phòng ban, tên 5 dự án thật, tên 8 nhân viên) sót
lại từ trước khi Tiến sửa dấu ở nhánh `frontend`. `scripts/seed.js` được cập nhật cùng lúc (mảng
`CUSTOMERS`/`DEAL_TEMPLATES` mới + dấu tiếng Việt) để lần seed sau (nếu DB bị reset) vẫn ra dữ liệu
phong phú, không cần lặp lại thao tác thủ công này.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 16/09/2026 (phần cuối, sau mục
Super Admin).*

## 17/09/2026 — Phân quyền 3 cấp Org Admin/Admin/Employee + 15 nhân viên mới + lịch sử làm việc thật

Người dùng đưa ra 7 yêu cầu 1 lúc; mục 6 (nhắn tin nội bộ) và mục 7 (ý tưởng tăng tính thuyết phục
đồ án) là tư vấn — trả lời bằng lời, không code đợt này (xem trao đổi trực tiếp). 5 mục còn lại:

**Phát hiện kiến trúc quan trọng nhất**: vai trò "admin" người dùng mô tả ("thấy/thao tác mọi thứ
trừ phần thuộc Org Admin") khớp gần như tuyệt đối với `DEFAULT_ROLE_PERMISSIONS.MANAGER` sẵn có
(`packages/common-dto`) — không cần vai trò mới. Vấn đề thật: gate khu vực "Quản trị" (`hasAdminRole()`,
`apps/web/src/lib/utils.ts`) so khớp theo TÊN vai trò bằng regex thay vì theo QUYỀN, nên "Manager"
(dù đã có `USER_INVITE`) bị chặn hoàn toàn — đúng loại lỗi "tên vai trò không phải quyền" đã cảnh
báo ở nhiều đợt review trước. Đổi thành `canAccessAdminArea(permissions)`, đọc quyền thật qua
`usePermissions()` (`stores/auth.store.ts`, giải mã trường `permissions[]` vốn đã có sẵn trong JWT
access token do IAM Service ký lúc đăng nhập — chỉ chưa từng được đọc ở frontend) — không cần đổi
hợp đồng backend. Từng tab trong `/admin/*` tự ẩn/hiện đúng quyền cụ thể của nó (Members/Departments
cho cả 2, Roles & Permissions/Lịch công ty/DLQ vẫn độc quyền Org Admin).

**Giới hạn hiển thị theo "được giao"**: Project/Task/Customer trước đây hiển thị toàn bộ tổ chức cho
mọi vai trò có quyền xem tương ứng, kể cả Employee. Sửa `ProjectsService`/`TasksService`/
`CustomersService` dùng lại chính quyền đã phân biệt Employee/Manager (`PROJECT_CREATE`/`TASK_DELETE`/
`CUSTOMER_CREATE` — Employee không có, Manager+ có) làm tín hiệu "xem toàn bộ hay xem giới hạn", suy
ra "thành viên dự án" qua `TaskAssignee` (join có sẵn, trước đây chỉ dùng đếm `memberCount`) — không
phát minh permission mới. Áp dụng cả cho tra cứu 1 bản ghi (không chỉ danh sách) để chặn dò UUID trực
tiếp. `Customer.ownerUserId` (đã có sẵn, trước đây chỉ gán lúc tạo, không đổi được/không hiển thị/
không dùng để giới hạn xem) nay đổi được qua `PATCH /customers/:id`, hiển thị "Phụ trách" ở
`CustomerDetailPage.tsx`. `Department` thêm cột thật `managerId` (mirror `Project.leadUserId`), thay
cho suy đoán sai trước đây ở `DepartmentsPage.tsx` (quét tên vai trò chứa "lead/manager/admin", có
thể nhận nhầm 1 Org Admin không thuộc phòng ban).

**Lỗi thật phát hiện qua thực thi** (không phải suy luận): `PATCH /users/:id` (sửa vai trò/phòng ban
1 nhân viên) crash 500 với MỌI user — `User.roles` là quan hệ `eager: true`, kết hợp
`lock: 'pessimistic_write'` sinh lỗi Postgres "FOR UPDATE cannot be applied to the nullable side of
an outer join". Sửa bằng `loadEagerRelations: false` cho đúng truy vấn này (an toàn vì logic không
bao giờ đọc `roles` cũ, chỉ ghi đè toàn bộ khi có `roleIds` mới). Riêng phía frontend: import
`PERMISSIONS` từ `@app/common-dto` (lần đầu `apps/web` thực sự dùng gói này) kéo theo
`class-transformer`'s `@Type()` gọi `Reflect.getMetadata` không có polyfill trên trình duyệt — sửa
bằng import sâu vào đúng file enum (`@app/common-dto/dist/enums/permission.enum`) dạng namespace
import (Rollup không nhận diện được named export từ deep-import CJS); `apps/web/Dockerfile` phải bổ
sung bước tự build `packages/common-dto` (trước đây chưa từng cần vì `apps/web` chưa từng import gói
này — `dist/` nằm trong `.dockerignore`).

**15 nhân viên mới (8 → 23) + lịch sử làm việc thật**: mời qua API thật, tên tiếng Việt đầy đủ dấu,
4 người trong 8 nhân viên "sáng lập" được thăng vai trò Manager kiêm trưởng phòng (trước đó KHÔNG ai
trong tổ chức mang vai trò Manager — tính năng phân quyền vừa xong không có gì để kiểm chứng nếu
không sửa luôn). Lịch sử chấm công 6 tuần (chỉ ngày làm việc, rải trễ/vắng để chân thực) buộc phải
chèn thẳng vào `hrm_db` — API check-in luôn dùng thời điểm request thật (ảnh chụp), không có cách
hợp lệ lùi ngày, giống lý do `seedHistoricalAnalyticsData()` (`scripts/seed.js`) đã bơm thẳng vào
TimescaleDB. Đơn nghỉ phép tạo qua API thật nhưng phát hiện luật nghiệp vụ chặn ngày bắt đầu trong
quá khứ (`LEAVE_START_DATE_IN_PAST`) — chỉ tạo được đơn cho tương lai, khớp đúng thực tế "xin nghỉ
phải xin trước". 12 khách hàng CRM (đợt trước đều do Org Admin sở hữu) được gán lại cho đội Kinh
doanh để tính năng "khách hàng được giao" có dữ liệu chứng minh. Dọn nốt dữ liệu e2e còn sót trong
Leave Requests (18 đơn, toàn bộ do tài khoản Org Admin tạo khi chạy e2e)/Documents (1 thư mục + 13
ảnh test) qua API thật, riêng leave-requests không có endpoint xoá nên xoá trực tiếp theo đúng danh
sách ID đã xác minh cô lập.

**Xác minh**: gate `typecheck/lint/lint:i18n-strings/test` sạch toàn 12 workspace ở MỌI bước (backend
3 service song song, frontend 2 mảng song song, rồi gộp lại xác minh lần cuối). Kiểm thử sống qua
API thật (không chỉ đọc code) bằng tài khoản Employee/Manager/Org Admin thật: Employee chỉ thấy đúng
1/5 dự án được giao + đúng số khách hàng sở hữu, bị chặn 403 khi gọi API quản trị; Manager thấy đủ cả
5 dự án (không đổi) nhưng vẫn bị chặn `ROLE_MANAGE`/`DEPARTMENT_MANAGE`, mời thành viên được. Rebuild
+ redeploy `iam-service`/`project-task-service`/`crm-service`/`web`.

*Chi tiết: xem lịch sử làm việc giữa sinh viên và trợ lý AI ngày 17/09/2026.*

## 24/09/2026 — Nhập Excel hàng loạt + Analytics nâng cao (Diagnostic drill-down, Anomaly Detection, Recommendation Engine)

Hai hạng mục độc lập triển khai cùng đợt: (1) tính năng "quick add employees" — nhập hàng loạt qua
Excel cho trang Quản trị > Thành viên; (2) nâng cấp trang Báo cáo & Phân tích thêm 3 tầng phân tích
mới trên nền tảng "Nhận xét AI" đã có (kiến trúc AI/dữ liệu 5 tầng — mô tả/chẩn đoán/bất
thường/dự đoán/khuyến nghị — đã bắt đầu triển khai thêm 3 tầng, 2 tầng dự đoán/mô phỏng còn lại cố ý
chưa làm).

**Nhập Excel hàng loạt**: không đổi backend — tái dùng nguyên vẹn `POST /users/invite` đã có, modal
mới `ImportEmployeesModal.tsx` gọi tuần tự (không `Promise.all`, tránh vượt rate-limit Gateway) từng
dòng hợp lệ sau khi xem trước (phân biệt rõ dòng hợp lệ/lỗi kèm lý do). Thư viện đọc Excel `xlsx`
(SheetJS) bản npm registry có 2 lỗ hổng HIGH chưa vá (Prototype Pollution, ReDoS, "No fix
available") — chuyển sang cài bản đã vá trực tiếp từ CDN của chính SheetJS thay vì bản registry.

**Layer 2 Diagnostic — drill-down**: `fact_task_events` (TimescaleDB) bổ sung cột `due_date` (chỉ có
giá trị ở event tạo task, phản ánh hạn hoàn thành TẠI THỜI ĐIỂM TẠO — chưa đồng bộ nếu đổi hạn sau
đó qua `PATCH /tasks/:id`, ghi rõ như giới hạn đã biết). `AnalyticsService.getDrillDown()` tái dùng
đúng pattern CTE của `computeSummary()`, tính thêm số công việc quá hạn và người đang tập trung nhiều
việc chưa xong nhất — bấm vào 1 thanh trong biểu đồ so sánh của "Nhận xét AI" (đã thiết kế lại thành
thẻ có cấu trúc từ 22/09) sẽ mở panel hiển thị kết quả này. Phạm vi drill-down theo dự án cố ý giới
hạn chỉ Org Admin — Analytics Service không có bảng thành viên dự án riêng (database-per-service) nên
không xác định được Manager có thuộc dự án đó hay không mà không phá vỡ quy ước Kafka-only.

**Layer 3 Anomaly Detection**: service Python/FastAPI đầu tiên của dự án (`apps/ml-service`, Postgres
riêng `postgres-ml`) — tự xây read-model qua Kafka (3 topic có sẵn `iam.events`/`project-task.events`/
`hrm.events`, KHÔNG đọc DB service khác), chạy `IsolationForest` (scikit-learn) thật khi người dùng
bấm "Chạy phát hiện bất thường" trên trang Báo cáo & Phân tích, tính theo từng nhân viên tỷ lệ hoàn
thành/số việc quá hạn/tỷ lệ chấm công (xấp xỉ, không loại trừ cuối tuần vì chưa có dữ liệu Lịch công
ty riêng). Permission mới `ml:view` cấp cho Org Admin + Manager (Manager chỉ xem được nhân viên thuộc
phòng ban mình phụ trách). 2 lỗi thật phát hiện khi viết `pytest` (lần đầu có trong repo, cả unit lẫn
tích hợp chạy trên `postgres-ml` thật): thiếu ép kiểu `::uuid[]` tường minh khi bind 1 mảng Python vào
mệnh đề `ANY()` của Postgres (psycopg2 suy luận sai kiểu phần tử, lỗi thật lúc chạy chứ không phải lúc
viết code); và phát hiện quan trọng hơn — `contamination='auto'` mặc định của `IsolationForest` (một
ngưỡng CỐ ĐỊNH trên điểm bất thường, không phải "chọn top N%") khi xác minh bằng dữ liệu nhiễu gaussian
thuần (không có bất thường thật nào) lại gắn cờ tới 25-44% nhân viên — quá ồn ào cho 1 tính năng "làm
nổi bật vài trường hợp đáng chú ý"; đổi sang tỷ lệ cố định 10% cho kết quả dự đoán được.

**Layer 5 Recommendation Engine**: mở rộng nguyên vẹn pipeline "Nhận xét AI" có sẵn (không xây lại) —
thêm 1 route mới `POST /analytics/ai-insights` (route `GET` cũ giữ nguyên 100%, không đổi hành vi/cache)
nhận kèm kết quả Anomaly Detection (frontend tự gọi `POST /ml/anomalies` trước, rồi truyền kết quả vào
đây — Analytics Service không tự gọi HTTP sang ml-service) để AI đề xuất thêm "Kế hoạch hành động"
(hành động/mức ưu tiên/lý do/tác động kỳ vọng/công sức ước tính) cho các insight có liên hệ hợp lý. Cố
ý bỏ danh tính nhân viên (`userId`) khỏi dữ liệu gửi cho AI — chỉ gửi bối cảnh tổng quan (bao nhiêu
trường hợp, lệch chỉ số gì), giữ đúng nguyên tắc AI không tiếp xúc dữ liệu cá nhân chi tiết ngoài mức
cần thiết.

**Giới hạn đã biết cần thao tác thủ công**: tổ chức demo được tạo trước khi permission `ml:view` tồn
tại nên vai trò Org Admin của tổ chức đó không tự có quyền này — khác các lần bổ sung permission trước
(CRM-lite/HRM-lite), lần này KHÔNG cấp được qua `PATCH /roles/:id/permissions` như thường lệ vì 1 guard
bảo mật bổ sung sau đó (chặn tự nâng quyền, so sánh theo tên vai trò) chặn chính người đang giữ vai trò
Org Admin tự sửa quyền của vai trò đó — kể cả tạo thêm 1 tài khoản Org Admin khác cũng không giúp được
gì vì vẫn cùng 1 vai trò, cùng bị chặn, và tổ chức demo không có endpoint tạo vai trò mới. Việc cấp
quyền qua database trực tiếp bị từ chối thực hiện (đúng đắn) vì đây chính là hành vi guard đó cố tình
ngăn chặn — Org Admin của tổ chức demo cần tự bật quyền qua trang Vai trò & Phân quyền (thao tác 1
lần, ~10 giây); quyền Manager đã cấp và xác minh sống thành công.

**Xác minh**: gate `typecheck/lint/lint:i18n-strings` sạch toàn workspace, `npm run test` (root) 11/11
test suite Node pass không hồi quy, `pytest` mới cho `ml-service` 18/18 pass (chạy trong container,
kết nối `postgres-ml` thật). Rebuild + redeploy toàn bộ service liên quan (`analytics-service`/
`project-task-service`/`gateway`/`iam-service`/`web`/`ml-service` mới/`postgres-ml` mới) — tất cả
container healthy. Kiểm thử sống qua Gateway thật (không chỉ đọc code): nhập 1 file Excel mẫu → xem
trước đúng số dòng hợp lệ/lỗi → nhập thành công, nhân viên mới xuất hiện thật trong danh sách; tạo
"Nhận xét AI" thật (gọi Gemini thật) → bấm vào 1 thanh biểu đồ → panel drill-down hiện đúng số liệu
thật; gọi phát hiện bất thường với dữ liệu demo thật trả về đúng cấu trúc, không lỗi/timeout; gọi kèm
1 trường hợp bất thường tự tạo trả về đúng hợp đồng "Kế hoạch hành động"; tài khoản Employee bị từ
chối rõ ràng (403) khi gọi phát hiện bất thường thay vì bị hiểu nhầm thành "quét xong, không thấy gì".

*Chi tiết: Technical_Spec.md §19.*

## 25/09/2026 — Khắc phục sau phản hồi trực tiếp trên hệ thống thật (dữ liệu rác E2E + không thấy tính năng Anomaly Detection)

Sau đợt 24/09, người dùng xem trực tiếp tổ chức demo và phản hồi 2 vấn đề: (1) vẫn thấy dữ liệu rác
kiểu "Thanh viên E2E ...", "NV Excel ..." trong Quản trị > Thành viên, Chấm công, và cả dòng "Hoạt
động gần đây" trông như chính tài khoản Admin bị vô hiệu hoá; (2) hoàn toàn không thấy tính năng
Anomaly Detection/Recommendation Engine ở đâu trên giao diện, dù đã báo cáo là hoàn tất ở đợt trước.
Điều tra ra 4 nguyên nhân độc lập, không cái nào là "code chưa build" như nghi ngờ ban đầu.

**Đọc ngược nghĩa "Hoạt động gần đây"**: `RecentActivityFeed.tsx` luôn hiển thị tên theo `actorId`
(người THỰC HIỆN hành động) cho MỌI loại sự kiện, nhưng 4/29 khoá dịch trong `dashboard.json`
(`iam_user_deactivated`/`task_assigned`/`leave_request_approved`/`leave_request_rejected`) lại được
viết ở thể bị động ("đã bị vô hiệu hoá tài khoản", "đã được giao một công việc"...) thay vì chủ động
như 25 khoá còn lại. Kết quả: khi Admin vô hiệu hoá 1 tài khoản test rác, dòng hoạt động hiển thị y
hệt như chính Admin bị vô hiệu hoá — khiến người dùng tưởng nhầm tài khoản của mình gặp sự cố. Sửa cả
4 khoá sang thể chủ động ở cả 3 ngôn ngữ (vi/en/ja), không đổi field backend nào.

**Gốc rễ dữ liệu rác — E2E chạy thẳng vào tổ chức demo**: `e2e/tests/helpers.ts` đăng nhập bằng CHÍNH
tài khoản Org Admin demo (`admin@demo-sme.vn`) cho MỌI lần chạy Playwright — README cũ từng mô tả đây
là "giới hạn cố ý chấp nhận được" (dữ liệu tích luỹ dần, không dọn dẹp), nhưng thực tế dữ liệu đó ghi
thẳng vào tổ chức người dùng đang xem/trình bày làm đồ án, không phải 1 tổ chức test tách biệt — sau
rất nhiều lần chạy trong 1 phiên làm việc dài, tổ chức demo có hơn một nửa số nhân viên là rác. Fix
triệt để: `scripts/seed.js` đọc `SEED_ORG_NAME`/`SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` từ biến môi
trường (mặc định giữ nguyên hành vi cũ); `scripts/seed-e2e.js` (mới) seed 1 tổ chức "E2E Test Org"
hoàn toàn tách biệt bằng cách spawn `seed.js` với 3 biến trên đã ghi đè (dùng spawn thay vì đặt biến
môi trường ngay trong `package.json` để tránh khác cú pháp giữa PowerShell/bash, không cần thêm
dependency); `e2e/tests/helpers.ts` đổi sang tài khoản của tổ chức này. Xác minh: chạy `auth.spec.ts` +
`analytics.spec.ts` (bao gồm luồng bấm-vào-biểu-đồ-mở-drill-down) — cả 6 test pass trên tổ chức mới,
không hồi quy hành vi test.

**Không có lối thoát cấp quyền `ml:view` — nguyên nhân thật khiến Anomaly Detection "biến mất"**: đợt
24/09 từng ghi nhận đây là giới hạn cần "Org Admin tự bật quyền qua UI, ~10 giây". Khi thực sự thử,
phát hiện điều đó SAI — guard chặn tự nâng quyền (thêm 22/09, so sánh theo TÊN vai trò) chặn đúng như
mô tả, và tổ chức demo chỉ có 1 Org Admin, không có cách nào lách qua bằng UI (tạo thêm tài khoản Org
Admin thứ 2 vẫn cùng vai trò, vẫn bị chặn y hệt). `AnomalySection.tsx` ẩn hẳn (`return null`) khi thiếu
`ml:view` — nên với tài khoản Org Admin demo, toàn bộ khối "Phát hiện bất thường" và "Kế hoạch hành
động" đi kèm chưa bao giờ hiển thị trên giao diện, đúng như người dùng phản ánh. Giải pháp: tận dụng
tài khoản Super Admin có sẵn (`superadmin@ecap-platform.local`, bootstrap tự động lúc iam-service khởi
động, KHÔNG giữ vai trò nào trong bất kỳ tổ chức nghiệp vụ nào) — thêm route mới
`PATCH /platform-admin/organizations/:id/roles/:roleId/permissions` (`@RequireSuperAdmin()`), gọi lại
NGUYÊN VẸN `RolesService.updateRolePermissions()` với `callerRoleNames=[]` (đúng bản chất thật của Super
Admin, không phải giá trị giả để lách guard) — vì Super Admin không giữ vai trò nào để so khớp, guard tự
nâng quyền tự nhiên không kích hoạt, không cần nhân bản hay bỏ qua logic đã có. Đã dùng route này cấp
`ml:view` cho Org Admin của tổ chức demo thành công, xác minh qua gọi API thật.

**`User` là entity duy nhất chưa có API xoá cứng**: `Quan tri > Thanh vien`/`Cham cong` đọc danh sách
người dùng trực tiếp, không lọc `isActive` — 17 tài khoản rác dù đã vô hiệu hoá vẫn hiển thị vĩnh viễn,
khác Customer/Deal/Task/Project/Document đều đã hỗ trợ xoá cứng từ trước. Bổ sung `DELETE /users/:id`
(`UsersService.remove()`) — CHỈ cho phép khi tài khoản đã bị vô hiệu hoá trước (rào an toàn tầng
service cho 1 thao tác không thể hoàn tác). Trước khi viết, xác minh trực tiếp trên schema Postgres
đang chạy: `refresh_tokens`/`password_reset_tokens`/`user_roles` đều có `ON DELETE CASCADE` theo
`user_id` nên xoá an toàn, không vướng ràng buộc khoá ngoại. Các service khác (hrm/document/
project-task/analytics/ml-service) không giữ bản sao `User` nào (chỉ lưu `userId` dạng UUID thô, đúng
database-per-service) nên xoá ở iam-service không làm gãy dữ liệu service khác — các màn hình đó đơn
giản không resolve được tên nữa thay vì hiện tên rác. Frontend: `MembersPage.tsx` thêm mục "Xoá vĩnh
viễn" (chỉ hiện khi tài khoản đã vô hiệu hoá) kèm `ConfirmDialog` riêng cảnh báo rõ không thể hoàn tác,
khác nút "Vô hiệu hoá" hiện có.

**Tham khảo `Data/Models`/`Data samples`** (thư mục ngoài repo chứa mã nguồn LightGBM/neuralforecast/
SDV và 3 bộ dữ liệu mẫu, dùng làm tham khảo khi thiết kế đặc tả gốc): bộ dữ liệu
`End-to-End-HR-Analytics-with-PostgreSQL` (1.000 nhân viên tổng hợp, tỷ lệ nghỉ việc thực tế 11.4%)
xác nhận lựa chọn `contamination=0.1` của `ml-service` (đợt 24/09) đặt ở mức hợp lý so với tỷ lệ "bất
thường/rủi ro" thường gặp trong dữ liệu HR thật — không cần điều chỉnh. Không phát sinh thay đổi kiến
trúc mới từ `Data/Models` (LightGBM/neuralforecast/SDV) — hướng "thống kê nhẹ, không dùng deep learning
cho dữ liệu demo nhỏ" đã chốt ở Tier 4 (`Upgrade.md`) vẫn là lựa chọn đúng.

**Dọn dữ liệu rác thực tế**: xoá 5 khách hàng CRM và 17 tài khoản nhân viên do E2E test tạo ra tích luỹ
trong tổ chức demo trước khi có fix cách ly ở trên (qua chính `DELETE /customers/:id`/`DELETE
/users/:id` vừa xác minh) — tổ chức demo hiện chỉ còn đúng roster nhân viên thật do `scripts/seed.js`
tạo (tên tiếng Việt thật, không phải placeholder theo timestamp).

**Xác minh**: `npx tsc --noEmit` sạch cho `iam-service`/`web`; `npm run lint`/`lint:i18n-strings` sạch
(0 lỗi, chỉ cảnh báo có từ trước không liên quan); `npm run test -w apps/iam-service` 14/14 test suite
(90/90 test) pass, bao gồm test mới cho `updateOrgRolePermissions()`. Rebuild + redeploy
`iam-service`/`web`, cả 2 container healthy. Kiểm thử sống qua API thật (không chỉ đọc code): cấp
`ml:view` qua route Super Admin mới → xác nhận vai trò Org Admin có quyền; xoá vĩnh viễn 17 tài khoản
rác → xác nhận roster còn lại đúng 17 nhân viên thật + tài khoản Admin + 1 tài khoản test riêng của
người dùng (cố ý không đụng tới).

*Chi tiết: Technical_Spec.md §19.6.*

## Lịch sử thay đổi tài liệu này

- **24/08/2026** — Khởi tạo file, gộp lại toàn bộ lịch sử rà soát/sửa lỗi từ 18/07/2026 (khởi tạo
  `Technical_Spec.md`) tới đợt rà soát cùng ngày — nguồn dữ liệu là mục "Lịch sử thay đổi tài
  liệu" của `Technical_Spec.md` và `ECAP_Mobile.md`, cô đọng lại thành 1 dòng thời gian duy nhất.
- **25/08/2026** — Bổ sung mục "Rà soát toàn dự án lần 3" (6 hướng song song, mở rộng phạm vi
  sang mọi lỗi logic thay vì chỉ lỗi treo/sập như đợt 24/08).
- **25/08/2026 (bổ sung)** — Bổ sung mục "Review bảo mật chuyên biệt" (6 hướng OWASP-style song
  song) — phát hiện 1 lỗ hổng Nghiêm trọng chưa xử lý (rate-limit Gateway có thể bị vô hiệu hoá
  qua gia mạo IP khi kết nối thẳng cổng 3000) cần việc riêng có kiểm thử sống.
- **25/08/2026 (bổ sung lần 2)** — Bổ sung mục "Merge nhánh frontend của Nguyễn Lê Tiến" — ghi
  nhận đóng góp của Tiến (sắp xếp tuỳ chỉnh danh sách Dự án) và cách giải quyết 2 xung đột merge
  với `Sidebar.tsx`/`ProjectsListPage.tsx`; lần đầu ghi nhận đủ tên 3 thành viên nhóm.
- **26/08/2026** — Bổ sung mục "Rà soát toàn dự án lần 4" — ~30 phát hiện mới (2 Nghiêm trọng),
  toàn bộ đã sửa theo yêu cầu chủ động của người dùng, gate cuối 573 test pass trên toàn workspace.
- **26/08/2026 (bổ sung)** — Bổ sung mục "5 đề xuất cải thiện sau lần rà soát 4" — triển khai toàn
  bộ 5 đề xuất (2 đợt rà soát không tìm thêm lỗi, 1 tái cấu trúc Gateway, 1 công cụ CI mới +
  23 chuỗi i18n còn sót, 1 prop dùng chung cho Modal áp dụng cho 12 modal), gate cuối vẫn 573/573.
- **27/08/2026** — Bổ sung mục "Rà soát riêng phần vừa triển khai + kiểm tra bảo mật" — tự phát
  hiện 25 key i18n sót từ trước (dashboard/projects), 1 hướng bảo mật riêng (sạch, 1 ghi nhận Nhẹ),
  sửa 1 lỗi Nghiêm trọng vừa trong chính công cụ CI mới hôm qua (regex literal làm mất nội dung
  dòng), sửa lại đúng `AttendanceService.checkOut()`, gate cuối vẫn 573/573.
- **27/08/2026 (bổ sung)** — Bổ sung mục "Push GitHub thất bại" — `npm run lint` thực sự có 5 lỗi
  (không chỉ warning) do 2 đợt sửa gần đây chưa từng chạy lint làm gate xác minh, chỉ chạy
  typecheck+test. Đã sửa cả 3 nguồn lỗi, cập nhật quy trình: gate cuối từ nay luôn gồm cả lint.
- **29/08/2026** — Bổ sung mục "Unit test thất bại sau khi lint đã sạch" — hoá ra không phải test
  hỏng mà là `coverageThreshold.branches` của `notification-service` tụt dưới ngưỡng (55%, thực đo
  49.57%); lấp bằng 14 test mới cho 3 khoảng trống coverage có sẵn (2 từ trước, 1 từ đợt CRASH-
  recovery 26/08), không đổi code sản phẩm nào.
- **29/08/2026 (bổ sung)** — Bổ sung mục "Merge nhánh frontend của Tiến (lần 2)" — 7 file conflict
  Git thật + 5 hồi quy ngữ nghĩa "im lặng" không có dấu conflict (2 lỗi cùng lớp MAJOR Fix 3 26/08
  tái xuất hiện ở `ProjectCard.tsx`/`ProjectDetailPage.tsx`/`EditProjectModal.tsx`, 1 lỗi cú pháp
  JSX do merge tự lặp đôi nội dung, 4 chuỗi tiếng Việt hardcode mới, 1 lỗi type `DateRangeOption`
  lệch giữa 2 nhánh) — bài học: chỉ tìm dấu conflict là không đủ, phải chạy đủ lint+typecheck+test.
- **15/09/2026** — Bổ sung mục "Rà soát lại sau khoảng nghỉ 2 tuần" — quay lại dự án phát hiện 1 đợt
  code mới của Tiến (thuần frontend, merge sạch không conflict) chưa từng qua `lint:i18n-strings`:
  102 chuỗi tiếng Việt hardcode trên 16 file, dịch toàn bộ bằng 3 agent song song; 5 lỗi thật phát
  hiện qua chính quá trình đọc để dịch (deal đã chốt vẫn tô đỏ "sắp quá hạn", Dashboard cứng
  `limit: 100` cho danh sách dự án + khối tính KPI phía client hoàn toàn không có chú thích, chọn tệp
  hàng loạt không reset khi đổi thư mục, kéo-thả nhiều tệp âm thầm mất hết trừ tệp đầu, badge chấm
  công tính giờ theo timezone trình duyệt thay vì GMT+7 — lỗi cuối tái diễn đúng lớp lỗi đã sửa toàn
  dự án 22/07/2026), toàn bộ đã sửa. Gate cuối sạch, không hồi quy so với 29/08.
- **15/09/2026 (phản hồi GVHD)** — Bổ sung mục "4 góp ý của giảng viên hướng dẫn" — sửa lỗi thật
  (dead prop `minDate` ở `DatePicker.tsx` khiến "Nghỉ phép" chọn được ngày quá khứ, vá cả frontend
  lẫn backend); làm rõ tài liệu RBAC (không phải lỗi code — chỉ 3/4 vai trò trong bảng gốc đã lập
  trình, "Super Admin" chưa từng triển khai); 2 tính năng mới hoàn toàn (Lịch công ty cho Org Admin —
  `hrm-service`, permission `calendar:manage` riêng; "Quên mật khẩu" — entity `PasswordResetToken`
  mirror `RefreshToken` với secret ký riêng, `EmailService`/`nodemailer` + service `mailhog` mới
  trong Docker Compose cho demo không cần SMTP thật, thiết kế chống dò email mirror `login()`).
  Gate cuối sạch (typecheck/lint/lint:i18n-strings/test toàn 12 workspace), không hồi quy.
- **16/09/2026** — Bổ sung mục "Merge nhánh frontend của Tiến (lần 3)" — 23 file conflict Git thật
  (69 khối, `AttendancePage.tsx` riêng 23 khối) + 1 hồi quy "im lặng" (`DatePicker.tsx`, `const`
  trùng tên) + 3 phát hiện chỉ lộ ra khi chạy lại toàn bộ gate sau khi gộp xong (`NotificationBell.tsx`
  dùng sai API `Dropdown`, 1 test `notification-service` lỗi thời so với tính năng lọc-theo-tiền-tố
  đã có, 83 chuỗi tiếng Việt hardcode mới trên 10 file ngoài vùng conflict) + 1 ngưỡng coverage
  `common-dto` tụt do cấu trúc (enum chưa từng có test). Dùng 4+4 agent song song (giải quyết
  conflict theo khu vực, rồi dịch/gắn i18n-lint-ignore theo khu vực). Gate cuối sạch toàn bộ.
- **16/09/2026 (bổ sung)** — Bổ sung mục "Tính năng mới: Super Admin" — vai trò quản trị nền tảng
  đầu tiên nhìn xuyên được nhiều tổ chức, phạm vi cố ý giới hạn ở quản lý vòng đời `Organization`
  trong `iam-service` (không đụng dữ liệu nghiệp vụ 6 service còn lại). Cột mới `User.isSuperAdmin`/
  `Organization.{isActive,isSystem}`, guard/decorator mới `SuperAdminGuard`/`@RequireSuperAdmin()`,
  bootstrap tự động qua biến môi trường (không có luồng đăng ký qua API), khu vực frontend riêng
  `/platform-admin` tách biệt hoàn toàn AppShell hiện có.
- **16/09/2026 (bổ sung lần 3)** — Bổ sung mục "Container Docker cũ 3 tuần + lỗi mojibake tên file +
  thay dữ liệu E2E bằng dữ liệu CRM thật" — nguyên nhân "không thấy thay đổi" là container 3 tuần
  tuổi (không phải lỗi merge), phát hiện thêm 1 lỗi thật khi rebuild (`notification-service` dùng
  quy ước Mongo URI cũ); sửa lỗi mojibake tên file tải lên (Busboy giải mã Latin-1 nhầm UTF-8); thay
  34 bản ghi CRM/dự án rác do e2e sinh ra bằng 12 khách hàng + 24 deal thật.
- **17/09/2026** — Bổ sung mục "Phân quyền 3 cấp Org Admin/Admin/Employee + 15 nhân viên mới" —
  "admin" hoá ra chính là vai trò Manager sẵn có, chỉ cần sửa gate theo quyền thay vì theo tên vai
  trò; giới hạn Project/Task/Customer theo "được giao" cho Employee; phát hiện + sửa 1 lỗi 500 thật
  ở `PATCH /users/:id` (Postgres từ chối khoá dòng qua outer join); mở rộng 8 → 23 nhân viên kèm
  lịch sử chấm công/nghỉ phép thật, kiểm thử sống bằng tài khoản thật cho cả 3 cấp vai trò.
- **24/09/2026** — Bổ sung mục "Nhập Excel hàng loạt + Analytics nâng cao" — nhập nhân viên hàng
  loạt qua Excel (tái dùng nguyên vẹn API mời thành viên có sẵn); Diagnostic drill-down (cột
  `due_date` mới cho `fact_task_events`, panel phễu Tổng → Chưa xong → Quá hạn → Tập trung ở 1
  người); Anomaly Detection — service Python/FastAPI đầu tiên của dự án (`apps/ml-service`,
  scikit-learn `IsolationForest` thật, phát hiện + sửa 2 lỗi thật qua viết `pytest` lần đầu trong
  repo); Recommendation Engine mở rộng "Nhận xét AI" có sẵn thêm "Kế hoạch hành động". Ghi nhận 1
  giới hạn cần Org Admin tổ chức demo tự thao tác thủ công 1 lần (bật quyền mới cho chính vai trò
  mình đang giữ — bị 1 guard chống tự-nâng-quyền chặn cấp qua API như thường lệ).
- **25/09/2026** — Bổ sung mục "Khắc phục sau phản hồi trực tiếp trên hệ thống thật" — 4 nguyên nhân
  độc lập đứng sau 2 phản hồi của người dùng (dữ liệu rác E2E vẫn thấy, không thấy tính năng Anomaly
  Detection): 4 khoá dịch "Hoạt động gần đây" viết ngược thể (chủ động/bị động); E2E test tách sang
  1 tổ chức riêng thay vì chạy thẳng vào tổ chức demo; endpoint Super Admin mới giải quyết triệt để
  giới hạn "không tự cấp được `ml:view`" ghi nhận ngày 24/09 (hoá ra không tự làm được qua UI như
  từng nghĩ); `DELETE /users/:id` mới (chỉ tài khoản đã vô hiệu hoá) — entity `User` cuối cùng có
  API xoá cứng. Đã dọn 5 khách hàng + 17 tài khoản rác thực tế trong tổ chức demo.

## 28/09/2026 — Chuẩn hoá văn phong trình bày toàn bộ tài liệu dự án

Tự rà soát và chuẩn hoá lại cách trình bày (không đổi nội dung nghiệp vụ nào) của toàn bộ `Doc/*.md`
(trừ `Analytics_Upgrade.md` và `ClaudeRule.md`, theo đúng quy ước 2 file này không thuộc phạm vi
chỉnh sửa tự động): thống nhất mọi ngày tháng về định dạng dd/mm/yyyy (bao gồm 44 tiêu đề mục của
chính file này, trước đó ở dạng yyyy-mm-dd), thêm khối trạng thái ngay dưới tiêu đề H1 của mỗi tài
liệu còn lại, chuẩn hoá cách trích dẫn mục bằng ký hiệu `§` thay cho chữ "mục N" rời rạc trước đây,
và soát lại một số đoạn cảnh báo/ghi chú cho rõ ràng hơn bằng blockquote. Không xoá, rút gọn hay đổi
bất kỳ sự kiện/quyết định lịch sử nào — đây thuần tuý là một đợt định dạng lại.

## 28/09/2026 (tiếp — Nhắn tin nội bộ)

Triển khai tính năng nhắn tin nội bộ 1:1 + nhóm/kênh giữa thành viên cùng tổ chức — mục còn treo
lại từ 17/09/2026 (khi đó là 1 trong 7 yêu cầu cùng lúc, riêng mục này chỉ tư vấn bằng lời, chưa
đặc tả hay lập trình gì, xem mục "17/09/2026" ở trên).

**Kiến trúc:** service mới `apps/messaging-service` (NestJS, Postgres riêng `postgres-messaging`),
mirror đúng scaffold `apps/crm-service`. 3 entity `Conversation`/`ConversationParticipant`/`Message`.
Cố ý khác mọi service khác ở 2 điểm: (1) không dùng Kafka/Outbox — không service nào khác cần tiêu
thụ sự kiện nhắn tin; (2) không xây bảng `dim_user` cục bộ — chỉ lưu `userId` thô, tên hiển thị tra
cứu phía client, rút kinh nghiệm trực tiếp từ đợt dọn dữ liệu ma `USER_DELETED` vừa xong (mục
"25/09/2026" ở trên). 6 endpoint REST (tạo hội thoại có dedup cho 1:1, danh sách kèm số chưa đọc,
lịch sử tin nhắn phân trang, gửi tin, đánh dấu đã đọc, quản lý thành viên nhóm) cộng 1 endpoint thu
hồi tin nhắn bổ sung ngoài đặc tả gốc. WebSocket riêng `/ws/messaging` mirror y hệt
`notifications.gateway.ts`. 3 permission mới `message:view`/`message:send`/`message:manage_group`
(2 quyền đầu cho cả 3 vai trò, quyền thứ 3 chỉ Org Admin/Manager).

**Frontend:** cả `apps/web` (trang 2 cột hội thoại + khung chat, mục điều hướng mới có badge số tin
chưa đọc) lẫn `ecap-mobile` (tab thứ 7 "Nhắn tin" — lần đầu ứng dụng này dùng real-time
`socket_io_client` thay vì polling như mọi tính năng trước đó). Nhân tiện bổ sung 2 mục nhỏ còn
thiếu ở `ecap-mobile` theo đúng phạm vi hẹp đã thống nhất: màn hình Quên/Đặt lại mật khẩu (tái dùng
API đã có từ 15/09/2026). Kiểm tra riêng khả năng tự sửa hồ sơ cá nhân — xác nhận `apps/iam-service`
CHƯA có endpoint tự-cập-nhật-hồ-sơ nào (`PATCH /users/:id` yêu cầu quyền `user:manage`, không có
lối tắt `id === callerId`) nên **không** thêm route backend mới ngoài phạm vi, giữ nguyên màn hình
chỉ-đọc và ghi lại đây như một giới hạn đã biết.

**Xác minh sống qua Gateway thật (2 tài khoản thật, không chỉ đọc code):** tạo hội thoại 1:1 → gọi
lại lần 2 giữa đúng 2 người đó xác nhận dedup đúng (không tạo trùng) → gửi tin → người nhận thấy
đúng số chưa đọc + tin nhắn cuối → đánh dấu đã đọc → số chưa đọc về 0; tạo nhóm 3 người → gửi tin
nhóm → thành viên không phải người tạo và không giữ `message:manage_group` bị từ chối `403` khi cố
sửa danh sách thành viên.

**2 phát hiện thật khi xác minh, đã xử lý:**
- Response `GET /conversations` thiếu trường `createdBy` (cần để frontend biết ai được quản lý 1
  nhóm mà không phải gọi thêm request) — bổ sung vào `ConversationsService.findAllForUser()`.
- Permission mới không tự "vá ngược" vào vai trò của tổ chức demo đã đăng ký từ trước — đúng lớp
  giới hạn đã gặp nhiều lần (`ml:view`, CRM-lite/HRM-lite). Lần này phát hiện thêm 1 bước dễ bỏ sót:
  phải REBUILD `iam-service` (nơi seed bảng `permissions` toàn cục) trước khi
  `PATCH /roles/:id/permissions` chấp nhận key mới — chỉ rebuild service sở hữu tính năng
  (`messaging-service`) là chưa đủ. Đã cấp quyền cho cả 3 vai trò (Org Admin qua endpoint Super
  Admin, do guard chống tự-nâng-quyền).

**1 điều tra không phải lỗi hệ thống:** một số request `POST` gọi qua PowerShell
(`Invoke-RestMethod`) trong lúc kiểm thử báo nhầm "thiếu internal shared-secret" — xác nhận qua đối
chiếu trực tiếp (gọi thẳng service bỏ qua Gateway, và gọi lại bằng `curl.exe`) đây là hành vi
`Expect: 100-continue` mặc định của .NET HTTP client, không phải lỗi Gateway/service, không ảnh
hưởng trình duyệt thật hay `ecap-mobile` (Dio). Dọn sạch ngay 2 hội thoại thử nghiệm tạo ra trong
lúc kiểm thử khỏi tổ chức demo trước khi kết thúc. Gate cuối: `typecheck`/`lint`/`lint:i18n-strings`/
`test` sạch toàn workspace (`messaging-service` 43/43, `apps/web`/`ecap-mobile` không hồi quy),
`flutter analyze`/`test`/`build apk --debug` sạch. Chi tiết đầy đủ: `Doc/Technical_Spec.md` §20.

## 03/10/2026 — Tái cấu trúc điều hướng + gộp Lịch công ty + phát hiện nghỉ phép qua chat + khắc phục ERR_EMPTY_RESPONSE

6 yêu cầu lớn cùng lúc, bàn bạc kỹ trước khi code (không code ngay — đúng cách làm việc đã thống
nhất), sau đó triển khai song song bằng 6 agent độc lập cộng 1 việc nhỏ tự làm trực tiếp (Gateway).

**1. Điều hướng ("Trang chủ" gộp 3 mục):** Sidebar chính đổi hẳn sang icon-rail cố định
(`w-[68px]`), chỉ mở rộng (overlay, không đẩy nội dung) khi con trỏ chuột di vào — thay thế hoàn
toàn nút thu/phóng thủ công cũ và luôn cả logic tự thu gọn ở breakpoint tablet (nay dư thừa).
"Trang chủ" (route gốc `/dashboard`) hiện thêm 1 sidebar phụ cố định liệt kê Tổng quan/Dự án và
công việc/Tài liệu/Khách hàng khi đang ở trong nhóm route đó — các route giữ nguyên, chỉ đổi cách
trình bày điều hướng. Thứ tự mới: Trang chủ → Chấm công → Nghỉ phép → Nhắn tin → Báo cáo & Phân
tích → Quản trị.

**2. Xoá trang Thông báo riêng:** gộp hết vào dropdown chuông — hiện toàn bộ thông báo (không chỉ
chưa đọc), phân trang bằng nút "Tải thêm", bấm vào đánh dấu đã đọc + điều hướng bằng
`react-router-dom` (trước dùng `window.location.href`, gây tải lại cả trang không cần thiết) hoặc
mở rộng tại chỗ nếu không có link. Cố ý bỏ bộ lọc theo loại và nhãn phạm vi hiển thị để giữ
dropdown gọn.

**3. Lịch công ty gộp vào Nghỉ phép (60:40), đổi hẳn mô hình phân quyền:** rời khỏi Quản trị hoàn
toàn. Mô hình cũ (chỉ Org Admin CRUD) đổi thành: mọi người xem/tạo được sự kiện thường; ngày lễ
chính thức (ảnh hưởng thật tới chấm công) chỉ Org Admin/Manager tạo được; sửa/xoá dựa trên so
sánh cấp bậc snapshot lúc tạo (1=Employee/2=Manager/3=Org Admin, suy từ bộ quyền người gọi —
không so tên vai trò, đúng bài học 17/09/2026), riêng ngày lễ thì giữ quyền quản lý lịch là đủ
không cần so cấp bậc. Thêm 2 trang xem lịch sử theo từng nhân viên (chấm công + nghỉ phép) cho
Manager/Org Admin — hoá ra backend đã hỗ trợ sẵn tham số `userId` cho cả 2 endpoint liên quan từ
trước, chỉ chưa từng được gọi tới.

**4. Phát hiện nghỉ phép qua chat:** cả web lẫn `ecap-mobile` cùng triển khai 1 bộ quy tắc nhận
diện ngày/giờ tiếng Việt bằng regex thuần (ngày tuyệt đối, ngày tương đối, thứ trong tuần, mốc
tương đối, giờ/khoảng thời gian) — khớp trong tin nhắn của CHÍNH người đang đăng nhập (không bao
giờ hiện cho tin người khác, kể cả trong nhóm) thì hiện chip "Hẹn lịch nghỉ", bấm vào tạo đơn nghỉ
thật qua API sẵn có, đi đúng quy trình duyệt bình thường.

**5. Khắc phục `ERR_EMPTY_RESPONSE` sau khi chạy rảnh rỗi:** gốc rễ là Gateway/mọi service đều
dùng `keepAliveTimeout` mặc định ~5 giây của Node trong khi trình duyệt giữ kết nối lâu hơn nhiều
— sau một lúc rảnh rỗi, trình duyệt tái sử dụng 1 socket đã bị server âm thầm đóng. Khắc phục bằng
cách tắt hẳn HTTP keep-alive ở Gateway (ép `Connection: close` lên mọi response, cả route Nest
thật lẫn route proxy) thay vì cố tinh chỉnh timeout cho khớp nhau.

**Xác minh:** gate `typecheck`/`lint`/`lint:i18n-strings`/`test` sạch toàn bộ 6 nhánh gộp lại (34
test mới web, 14 test mới hrm-service, 14 test mới ecap-mobile). Rebuild + redeploy
`web`/`gateway`/`hrm-service`/`iam-service`. Kiểm thử sống qua Gateway thật: đúng ma trận phân
quyền lịch (Employee tạo EVENT được/HOLIDAY bị chặn, Manager tạo HOLIDAY được/xoá EVENT của
Employee được/bị chặn xoá HOLIDAY của người cấp cao hơn), tra cứu lịch sử nghỉ phép theo nhân
viên đúng quyền, header `Connection: close` xác nhận có trên cả route thật lẫn route proxy. Cấp
quyền `calendar:manage` cho Manager của tổ chức demo (đúng tiền lệ `ml:view`/`message:*`). Dọn
sạch toàn bộ dữ liệu thử nghiệm trước khi kết thúc. Chi tiết đầy đủ: `Doc/Technical_Spec.md` §21.

## 16/10/2026 — Danh mục sản phẩm + Kho hàng (service mới, tích hợp phân tích xu hướng thị trường)

Yêu cầu trực tiếp: hệ thống còn thiếu hẳn phần phân tích xu hướng thị trường, nên không chỉ thêm 1
danh mục sản phẩm/kho đơn lẻ mà phải gán mặt hàng cho từng khách hàng để có dữ liệu phục vụ phân
tích xu hướng về sau, cùng 1 chủ đề mặt hàng (máy tính/linh kiện laptop, PC), ảnh thật tải về nén
WebP, logic kho/danh mục phải chặt chẽ tuyệt đối, và viết tài liệu đầy đủ như mọi microservice
khác. Người dùng phê duyệt toàn bộ thay đổi cần thiết trước, không cần hỏi lại giữa chừng.

**1. Service mới `apps/inventory-service`:** mirror đúng scaffold `crm-service` (NestJS, Postgres
riêng `postgres-inventory`, `InternalAuthGuard`+`PermissionsGuard` toàn cục, Outbox+Kafka, MinIO
bucket riêng `inventory-products` cho ảnh sản phẩm). 6 entity: `ProductCategory`, `Product` (SKU
duy nhất, ảnh qua presigned URL mirror `document-service`, validator magic-byte giới hạn
`jpeg/png/webp`), `Warehouse`, `WarehouseStock` (khoá tổng hợp `warehouseId`+`productId`),
`StockMovement` (`StockMovementType` mới: `IN`/`OUT`/`ADJUSTMENT`, enum dùng chung đặt ở
`packages/common-dto`), `CustomerPurchase` (gán 1 mặt hàng cho 1 khách hàng CRM tại 1 thời điểm,
có thể gắn hoặc không gắn kho xuất).

**2. Logic kho chặt chẽ (yêu cầu cốt lõi của người dùng):** `StockService.recordMovementInTransaction()`
dùng đúng mẫu khoá bi quan + re-check-trong-transaction đã có tiền lệ ở
`DealsService.updateStage()`/`TasksService.updateStatus()`: `INSERT ... ON CONFLICT (warehouseId,
productId) DO NOTHING` để "upsert rồi khoá" 1 dòng tồn kho có thể chưa từng tồn tại (không thể
`SELECT ... FOR UPDATE` lên 1 dòng chưa có), sau đó `SELECT ... FOR UPDATE` khoá đúng dòng đó rồi
mới cộng/trừ số lượng trong cùng transaction — loại bỏ hoàn toàn race condition giữa 2 request ghi
nhận biến động đồng thời trên cùng 1 cặp kho/sản phẩm. `OUT`/`ADJUSTMENT` theo chiều giảm bị từ
chối ngay nếu số dư sau khi trừ sẽ âm (`STOCK_INSUFFICIENT`) — kiểm tra NGAY TRONG transaction sau
khi đã khoá dòng, không kiểm tra trước rồi mới khoá (tránh đúng lớp lỗi "đọc rồi mới khoá" có thể
bị vượt qua bởi request chen giữa). Xoá `Warehouse` bị chặn nếu còn bất kỳ dòng tồn kho > 0 nào
(`WAREHOUSE_HAS_STOCK`); xoá `ProductCategory` bị chặn nếu còn sản phẩm (`PRODUCT_CATEGORY_HAS_PRODUCTS`);
xoá `Product` bị chặn nếu còn lịch sử mua hàng tham chiếu (`PRODUCT_HAS_PURCHASE_HISTORY`) — cả 3
đều là lỗi nghiệp vụ 409, không phải lỗi 500 do vi phạm khoá ngoại. `CustomerPurchase` tạo mới trừ
tồn kho atomic (nếu có `warehouseId`) trong cùng transaction với việc ghi bản thân bản ghi mua
hàng; xoá mua hàng hoàn tác đúng số lượng đã trừ (cộng lại), cũng atomic.

**3. RBAC:** 8 permission mới (`product:view/manage`, `warehouse:view/manage`,
`customer_purchase:view/create/update/delete`) thêm vào `PERMISSIONS`/`DEFAULT_ROLE_PERMISSIONS`
(`packages/common-dto`) — Manager có đủ quyền quản lý (view+manage mọi thứ, CRUD mua hàng đầy
đủ), Employee chỉ xem danh mục/kho + tạo/sửa mua hàng (không xoá, không quản lý danh mục/kho) —
đúng mô hình phân quyền theo quyền hạn đã thống nhất từ 17/09/2026, không gán cứng theo tên vai
trò. Seed tự động qua cơ chế `DEFAULT_ROLE_PERMISSIONS` có sẵn, không cần sửa `RolesService`.

**4. Tích hợp phân tích xu hướng thị trường (mục đích chính của yêu cầu):** mỗi `CustomerPurchase`
tạo mới phát 1 event Kafka `customer_purchase.created` (topic mới `inventory.events`,
`KAFKA_TOPICS.INVENTORY`) qua Outbox Pattern sẵn có. `analytics-service` thêm consumer tiêu thụ
topic này, ghi vào hypertable TimescaleDB mới `fact_product_sales` (tự khởi tạo idempotent qua
`schema-bootstrap.ts` giống `fact_task_events`/`fact_document_events`/`fact_user_activity`, dùng
`ON CONFLICT (time, event_id) DO NOTHING RETURNING event_id` để chống ghi trùng khi Kafka gửi lại).
2 endpoint phân tích mới: `GET /analytics/product-sales-trend` (xu hướng doanh số theo thời gian,
chỉ hỗ trợ 7d/30d — không có mốc quý vì dữ liệu demo chưa đủ dài) và `GET /analytics/top-products`
(xếp hạng mặt hàng bán nhiều nhất, giới hạn kết quả có clamp min/max). Frontend: 2 biểu đồ mới
(`ProductSalesTrendChart`, `TopProductsChart`) thêm vào `AnalyticsPage.tsx`, và 1 khối lịch sử mua
hàng (`CustomerPurchaseHistory.tsx` + 2 modal tạo/sửa) thêm vào `CustomerDetailPage.tsx` (CRM) —
đúng yêu cầu "gán mặt hàng cho từng khách hàng để dễ phân tích xu hướng về sau".

**5. Hạ tầng:** `infra/docker-compose.yml` thêm `postgres-inventory` + `inventory-service` (port
3010) + bucket `inventory-products` vào `minio-init`; Gateway thêm `services.inventory` +
1 route proxy nhóm mới (xác nhận không trùng tiền tố với route nào khác qua `matchesPrefix()`);
Prometheus thêm scrape job. Root `package.json` thêm vào `build`/`typecheck`/`dev:inventory`.

**6. Frontend web — 2 trang mới, cố ý tái dùng layout có sẵn để KHÔNG tái diễn lỗi sidebar đè
nhau đã sửa ở §21.1:** `/products` (lưới thẻ sản phẩm, tìm kiếm debounce 300ms + lọc không dấu
tiếng Việt phía client, lọc danh mục phía server, phân trang tự clamp khi xoá/lọc vượt trang cuối
— mirror chính xác `CustomersListPage.tsx`) và `/warehouse` (2 tab: bảng tồn kho theo
kho/sản phẩm + bảng lịch sử biến động, modal "Ghi nhận biến động" cho người dùng nhập số lượng
luôn dương rồi tự tính dấu phía client trước khi gửi — `IN`→`+`, `OUT`→`-`, `ADJUSTMENT`→theo
chiều người dùng chọn riêng — chỉ là lớp tiện UI, backend vẫn là nơi thực thi quy tắc dấu thật như
mục 2). Cả 2 trang dùng đúng `AppShell`/`nav-items.ts`/`HOME_ROUTE_PREFIXES` có sẵn, không tự viết
cơ chế sidebar riêng.

**7. Ảnh sản phẩm:** 19 ảnh thật tải từ Wikimedia Commons (đều có giấy phép tái sử dụng tự do,
provenance ghi lại đầy đủ nguồn/giấy phép cho từng ảnh), chuyển sang WebP để giảm dung lượng —
tổng 944 KB cho 19 ảnh (thay vì giữ nguyên JPEG/PNG gốc). Script `scripts/seed-inventory.js` mới:
5 danh mục + 19 sản phẩm cùng 1 chủ đề máy tính/linh kiện laptop-PC (đúng yêu cầu "cho chung 1 chủ
đề"), giá VND thực tế, tải ảnh lên qua API `POST /products/:id/image` (FormData/Blob gốc của Node
20, không cần thư viện ngoài), 26 lượt mua hàng của khách hàng CRM có sẵn trải đều 30 ngày (có
trọng số ưu tiên vài SKU để biểu đồ xu hướng có hình dạng rõ rệt, ~50% lượt mua gắn kèm kho xuất
thật) — đủ dữ liệu để 2 biểu đồ xu hướng/mục mới không trống rỗng khi demo. Idempotent theo
tên/SKU, chạy lại nhiều lần không tạo trùng.

**Xác minh:** 41 test mới `inventory-service` (danh mục, sản phẩm, kho, biến động kho — bao gồm
test trực tiếp hành vi "upsert rồi khoá" + từ chối hướng giảm khi không đủ tồn, mua hàng khách
hàng), ~26 test mới/sửa `analytics-service` (151 tổng, gồm `fact_product_sales`, 2 endpoint xu
hướng/top sản phẩm, dispatch Kafka mới). Gate cuối sạch: `typecheck` toàn bộ 11 project TypeScript
(10 service + `apps/web`, kể cả service mới), `lint` 0 lỗi, `lint:i18n-strings` 0 vi phạm trên 180
file (bao gồm 3 file `inventory.json` vi/en/ja mới, 154 khoá mỗi file, xác nhận cấu trúc khớp
nhau), `docker compose config`/`docker compose config --services` xác nhận cú pháp YAML + đăng ký
service + thay biến môi trường đúng (29 service). **Giới hạn đã biết — chưa xác minh SỐNG qua
Gateway thật:** Docker Desktop không chạy được trong môi trường làm việc vào lúc hoàn thành tính
năng (`docker compose build` lỗi kết nối named pipe) — chưa rebuild/redeploy, chưa chạy
`npm run seed:inventory`, chưa kiểm thử qua trình duyệt thật (tạo danh mục/sản phẩm kèm ảnh, ghi
nhận biến động kho, tạo mua hàng có/không gắn kho, xác nhận biểu đồ xu hướng/top sản phẩm hiển thị
dữ liệu thật, xác nhận ma trận RBAC Employee/Manager đúng trên UI thật). Đây là hạn chế môi trường,
không phải lỗi mã nguồn — cần hoàn tất ngay khi Docker Desktop chạy lại được. Chi tiết đầy đủ:
`Doc/Technical_Spec.md` §22.

## 24/10/2026 — Nhận diện khuôn mặt cho Chấm công (verify 1:1, cảnh báo mềm)

Đảo ngược có chủ đích quyết định "KHÔNG nhận diện khuôn mặt" đã ghi nhận từ 05/08/2026 (§17) —
theo yêu cầu trực tiếp, bàn bạc kỹ hướng đi (verify 1:1 thay vì identify 1:N, cảnh báo mềm thay vì
chặn cứng) trước khi code. `apps/ml-service` bổ sung module nhận diện khuôn mặt dùng 2 model
pretrained có sẵn (không tự train — chỉ "huấn luyện" duy nhất là bước đăng ký 1 ảnh mẫu/người
dùng), bảng `face_enrollments` riêng, và 4 endpoint `/api/v1/ml/face/*` (dùng lại permission
`attendance:checkin`, không thêm permission mới). `hrm-service` thêm 4 cột vào `Attendance`
(điểm khớp + cờ `matched` thô/check-in và check-out), mirror đúng mô hình cờ mềm GPS on-site/
off-site đã có — server tự tính lại cờ `matched` từ ngưỡng riêng, không tin thẳng giá trị từ
client. Frontend: khối đăng ký khuôn mặt mới ở trang Hồ sơ cá nhân (bắt buộc tick đồng ý trước khi
đăng ký — dữ liệu sinh trắc học), tái dùng component camera chấm công có sẵn cho bước chụp ảnh
đăng ký, badge mới hiển thị % khớp ở mọi nơi trang Chấm công đã hiện cờ GPS.

**Lỗi thật phát hiện khi tự kiểm thử sống qua Gateway:** điểm tự-so-khớp-với-chính-mình (trường hợp
phổ biến nhất trong thực tế) trả về từ model lệch nhẹ ra ngoài khoảng `[-1, 1]` lý thuyết do sai số
làm tròn số thực dấu phẩy động (float32) — hoàn toàn bình thường về mặt toán học, nhưng bị bước
kiểm tra giá trị phía `hrm-service` từ chối thẳng bằng lỗi 400, **vô hiệu hoá hoàn toàn chức năng
check-in thật** mỗi khi khuôn mặt khớp gần như hoàn hảo — đi ngược chính thiết kế "không bao giờ
chặn chấm công" mà tính năng này đặt ra. Sửa bằng cách kẹp (clamp) giá trị lệch nhỏ về đúng biên
`[-1, 1]` thay vì từ chối, chỉ còn từ chối giá trị lệch lớn thật sự vô lý (vd gửi nhầm 50).

**Kiểm thử chéo bằng 2 agent độc lập (theo yêu cầu trực tiếp — sau khi code xong, 2 agent cùng
kiểm thử và soi lỗi lẫn nhau, rồi tổng hợp và sửa):** 1 agent hướng backend/bảo mật, 1 agent hướng
frontend/UX, chạy song song trên cùng tính năng, kết quả được đối chiếu chéo rồi tự xác minh lại
từng phát hiện trước khi sửa. Phát hiện quan trọng nhất là **1 lỗi NGHIÊM TRỌNG mà toàn bộ gate tự
động và kiểm thử sống trước đó đều KHÔNG bắt được**: `face.py` chuẩn hoá đầu vào `(x-127.5)/128`
theo README công khai của model, nhưng tự kiểm tra lại graph của CHÍNH file ONNX đã tải (qua
`onnx.load()`) cho thấy model đã TỰ chứa 2 node `Sub(127.5)` → `Mul(1/128)` ngay trước `conv0` —
nghĩa là chuẩn hoá bị áp 2 LẦN liên tiếp, nén mọi pixel gần thành 1 hằng số bất kể ảnh là gì, khiến
verify() báo "khớp" (~0.9+) với **BẤT KỲ ai** chứ không chỉ chủ nhân — tính năng mất hoàn toàn khả
năng phân biệt. Lý do mọi test trước đó pass: chỉ tự so khớp 1 khuôn mặt với chính nó (2 phía cùng
1 embedding, chuẩn hoá sai cỡ nào vẫn ra 1.0). Sửa bằng cách bỏ hẳn bước tự chuẩn hoá; xác minh
lại bằng ảnh mẫu 92 khuôn mặt thật: 2 người khác nhau cho điểm 0.02–0.22 (dưới xa ngưỡng 0.35),
tự-so-khớp vẫn ~1.0; thêm test hồi quy so 2 người khác nhau để lớp lỗi này không thể tái diễn âm
thầm. Các phát hiện khác đã sửa cùng đợt: JPEG bị cắt cụt (upload lỗi giữa đường) có thể được
`cv2.imdecode()` giải mã "thành công" trên vùng nhớ cũ còn sót (nguy cơ lẫn dữ liệu giữa các lượt
gọi) → tự kiểm tra marker SOI/EOI trước khi giải mã; không giới hạn dung lượng ảnh và không thu nhỏ
trước khi xử lý (ảnh 8000x4492 mất ~25s/lượt, RAM tăng hàng GB) → giới hạn 5MB + thu nhỏ về 640px,
đồng thời đổi 2 endpoint từ `async def` sang `def` thường để không chiếm event loop khi xử lý
ảnh/DB; frontend không có timeout riêng cho lượt verify (có thể chờ 120s theo timeout chung nhóm
`/ml/*` nếu `ml-service` treo) → thêm timeout 5s mirror `getCurrentLocationSoft()`; xoá tài khoản
vĩnh viễn không dọn `face_enrollments` (dữ liệu sinh trắc học) → bổ sung vào handler `USER_DELETED`
sẵn có; `extractErrorMessage()` dùng chung toàn `apps/web` không nhận diện dạng lỗi `{detail}` của
FastAPI nên mọi lỗi từ `ml-service` hiện chuỗi kỹ thuật tiếng Anh của axios → sửa tập trung 1 chỗ;
cùng vài lỗi UI nhỏ (checkbox đồng ý không reset sau xoá, trạng thái lỗi tải bị hiểu nhầm thành
"chưa đăng ký", alt text ảnh xem trước dùng nhầm chuỗi check-in). Ghim commit SHA + checksum SHA256
cho 2 model tải lúc build Docker (trước đó dùng nhánh `main` trôi), đúng tinh thần ghim digest đã
áp dụng 22/08/2026. **Cố ý không sửa, ghi nhận là giới hạn đã biết:** điểm khớp do client gửi lên
không có cơ chế ký chống giả mạo — cùng mức tin cậy (và cùng mức giả mạo được) như toạ độ GPS của
cờ on-site/off-site đã chấp nhận từ 13/08/2026; cân nhắc ký HMAC nhưng không làm vì không tương xứng
với bản chất "cảnh báo mềm" của tính năng.

**Xác minh cuối:** `pytest` `apps/ml-service` 36/36 pass (gồm pipeline thật với model/ảnh mẫu thật
kết nối Postgres thật, không mock model; có test phân biệt 2 người khác nhau và test ảnh cắt cụt/
trống); `jest` `apps/hrm-service` 115/115 pass (phát hiện thêm, sửa luôn 1 lỗi thật KHÔNG liên quan
tính năng này: 2 test ở `calendar-events`/`leave-requests` tính "hôm nay" bằng giờ UTC thô trong khi
logic nghiệp vụ so sánh theo giờ GMT+7, khiến test tự fail trong khung giờ 00:00–07:00 GMT+7 mỗi
ngày — sửa bằng cách dùng lại đúng hàm quy đổi GMT+7 chuẩn đã có sẵn); `vitest` `apps/web` 38/38
pass. `typecheck`/`lint`/`lint:i18n-strings`/`test`/`build` sạch toàn bộ workspace. Kiểm thử sống
qua Gateway thật (tài khoản demo thật + các tổ chức thử nghiệm riêng, tạo mới để không ảnh hưởng dữ
liệu chấm công thật của tổ chức demo trong ngày): đăng ký khuôn mặt → xem trạng thái → verify
tự-so-khớp (score ~1.0, matched=true) → verify bằng ảnh NGƯỜI KHÁC (score 0.02, matched=false) →
xoá đăng ký; ảnh cắt cụt/trống bị từ chối rõ ràng (400, không phải 500); check-in thật ghi đúng điểm
khớp vào cả 2 trường mới và vẫn thành công bình thường khi không có dữ liệu khuôn mặt nào. Chi tiết
kỹ thuật đầy đủ: `Doc/Technical_Spec.md` §24.

## 24/10/2026 (tiếp) — Giảm tải RAM Docker + Chat bot nội bộ RAG + rà soát cuối toàn hệ thống

Theo yêu cầu trực tiếp gồm 3 bước: (1) 2 agent đối chiếu trên vai trò người sử dụng và khách hàng để
tìm tính năng có thể xoá/tinh gọn nhằm giảm RAM, vì Docker Desktop tự tắt nhiều lần; (2) 1 agent lập
trình chatbot RAG, song song 2 agent kiểm thử và sửa lỗi; (3) 2 agent rà soát lần cuối toàn hệ thống,
tạo mock data dùng lại được (`Mock_data.md`), vá lỗi ngay khi phát hiện.

**Giảm tải RAM:** cả 2 agent cùng kết luận không xoá tính năng nghiệp vụ nào, chỉ tinh chỉnh hạ tầng.
Nguyên nhân gốc là máy ảo WSL2 không giới hạn RAM (đo 6,4GB) và MongoDB dùng bộ đệm mặc định ~3,3GB.
Đã áp dụng: `.wslconfig` giới hạn máy ảo 5GB, MongoDB `wiredTigerCacheSizeGB 0.25`, heap Kafka
256–384MB, `mem_limit` cho MongoDB/Kafka/ml-service, đưa Prometheus/Alertmanager/kafka-exporter/
Grafana vào profile `observability` (không chạy mặc định). Tổng RAM container còn ~1,8GB. Các phương
án đã loại và lý do: `Technical_Spec.md` §25.

**Chat bot RAG:** triển khai khác kế hoạch §23 ban đầu ở 3 điểm, đều để tiết kiệm RAM: không tạo
service mới (đặt trong `analytics-service`), không dùng `pgvector` (vector lưu dạng mảng số thực trong
`document-service`), lập chỉ mục bằng job quét định kỳ thay cho sự kiện Kafka. 5 tool tra dữ liệu
sống qua Gateway bằng JWT người hỏi (tài liệu, việc của tôi, tiến độ dự án, chấm công hôm nay, số dư
phép), giới hạn 30 câu/người/ngày theo GMT+7, nút chat nổi trên mọi trang web.

**Kiểm thử song song trong lúc lập trình:** 2 agent (phía tài liệu/RAG và phía chatbot) tìm và vá 9
lỗi, kèm unit test cho từng lỗi. Đáng chú ý nhất:
- **Lỗ hổng phân quyền có từ 28/07/2026, RAG làm lộ ra:** thư mục con thường nằm trong thư mục
  `restricted` mở cho mọi người vì mã chỉ xét thư mục trực tiếp chứa tệp — nhân viên tìm được đoạn
  "Bảng lương thưởng quý 4" qua chatbot. Nay kiểm tra quyền đi ngược lên mọi thư mục cha.
- Chia đoạn tệp 9MB chặn event loop ~38 giây (còn 0,7 giây); trích văn bản tốn +155MB RAM (còn +4MB).
- Tệp hỏng và lỗi Gemini gây vòng thử lại vô hạn; DOCX "zip bomb" có thể làm cạn RAM rồi lặp sập sau
  khởi động lại.
- Xoá hội thoại khi bot đang trả lời gây 500; 2 câu hỏi cùng lúc làm hỏng lịch sử hội thoại.
Bảng đầy đủ: `Technical_Spec.md` §23.8.

**2 lỗi cũ của "Quên mật khẩu" (có từ 15/09/2026), phát hiện khi kiểm tra cấu hình:**
`/api/v1/auth/forgot-password` và `/api/v1/auth/reset-password` chưa từng nằm trong danh sách route
công khai của Gateway, nên người chưa đăng nhập bị 401 và không bao giờ nhận được email. Đợt 15/09 chỉ
xác minh bằng unit test của iam-service và mở trang trên Vite dev server, chưa đi qua Gateway thật.
Đồng thời `JWT_RESET_SECRET` không có trong `infra/.env` (compose không có giá trị mặc định) nên khoá
ký token rỗng. Sửa cả 2, xác minh sống: yêu cầu → email trong MailHog → đặt lại → đăng nhập bằng mật
khẩu mới; dùng lại cùng link lần 2 bị từ chối 400.

**Sự cố vận hành:** máy treo và phải khởi động lại khi 3 agent cùng chạy build Docker và
`typecheck`/`test`/`build` toàn workspace. Từ đây mọi lệnh nặng dùng chung 1 khoá, `jest
--maxWorkers=2`. Ngoài ra đường chuyển tiếp IPv6 của Docker Desktop bị treo sau khi tạo lại container,
khiến `http://localhost` treo trong khi `127.0.0.1` vẫn chạy — đổi cổng gateway/web/minio sang chỉ
lắng nghe IPv4 (`0.0.0.0:<cổng>`, vẫn mở mạng LAN cho app di động).

**Rà soát cuối bằng 2 agent:** 1 agent nghiệm thu toàn hệ thống theo từng vai trò (9 kịch bản kiểm
thử sống phủ mọi module + giao diện, tạo bộ mock data), 1 agent rà soát mã nguồn mọi phần thay đổi
trong đợt. Lỗi phát hiện và vá ngay, mỗi lỗi kèm unit test:
- **Phân quyền tài liệu (3 lỗi mức Cao, 1 Trung bình):** nhân viên tải tệp được vào thư mục
  `restricted` mình không mở được (tệp đó rồi được RAG đưa vào ngữ cảnh chatbot của người có quyền —
  đường chèn lệnh độc hại); tạo được thư mục con trong thư mục `restricted`; xoá thư mục cha xoá luôn
  thư mục con `restricted` của người khác; người chỉ có quyền XEM qua chia sẻ tệp vẫn tải phiên bản
  mới, xoá tệp và tự nâng quyền lên SỬA.
- **Rate limit Gateway dùng chung cả tổ chức:** khoá đếm là tổ chức + IP, 100 request/phút — văn phòng
  thật đi chung 1 IP qua NAT nên cả tổ chức dùng chung 100 request, trong khi 1 trang SPA gọi 8–15
  request (kiểm thử giao diện 3 người dùng nhận 50 lần 429). Nay đếm theo người dùng, 300 request/phút;
  chưa đăng nhập vẫn theo IP, 100 request/phút. Xác minh sống: đúng request thứ 301 nhận 429.
- **Org Admin của tổ chức cũ thiếu quyền mới:** tổ chức đăng ký trước khi có quyền mới không bao giờ
  nhận quyền đó (tổ chức E2E có 40/52 quyền, 10 tổ chức thiếu `chatbot:use`) và không sửa được qua API
  hay giao diện. iam-service nay bổ sung quyền còn thiếu cho mọi vai trò Org Admin lúc khởi động (không
  đụng Manager/Employee).
- **Ma trận phân quyền (web)** thiếu 20 quyền ra đời sau (chatbot, Kho, Nhắn tin, `ml:view`...), rơi vào
  nhóm "Khác" với nhãn là key kỹ thuật — bổ sung nhóm và nhãn vi/en/ja.
- **Tìm kiếm tài liệu không giới hạn tần suất:** gọi thẳng được `search-chunks`, đốt được hạn ngạch
  Gemini dùng chung toàn nền tảng — giới hạn 40 lần/10 phút/người dùng.
- **Healthcheck Kafka** khởi động 1 JVM mỗi 10 giây (CPU vọt 140–220%) — giữ lệnh kiểm tra, đổi nhịp
  thành 5 giây lúc khởi động và 60 giây khi đã khoẻ.
- Nhỏ: thanh tiến độ ở bảng Tiến độ dự án thiếu thuộc tính trợ năng (làm 1 test e2e luôn thất bại);
  toast che panel chat trên điện thoại; câu trả lời chatbot lặp tên tệp.

**Đã kiểm tra, không phải lỗi:** cảnh báo `client.query() while already executing` của
document-service chỉ xuất hiện 1 lần lúc TypeORM khởi tạo kết nối (pg 8.22); cảnh báo
`MaxListenersExceededWarning` của Gateway chỉ xuất hiện 1 lần, do số proxy route vừa vượt 10 (mỗi
proxy gắn 1 listener ở lần dùng đầu), không tăng theo request. Gemini có lúc chậm (7–49 giây, có lúc
503 quá tải) — đo trực tiếp cho thấy kết nối mạng nhanh, độ trễ nằm phía máy chủ Google; chatbot vẫn
trả lời trong giới hạn 45 giây, Groq dự phòng truy cập được.

**Mock data:** `Doc/Mock_data.md` (tài khoản theo vai trò, file mẫu, 9 kịch bản kèm kết quả mong đợi,
cơ chế dọn dẹp) + `scripts/mock-data/` (kịch bản đọc URL/tài khoản từ biến môi trường, tự xoá mọi thứ
đã tạo).

**Còn tồn đọng:** 6/17 test Playwright `e2e/` thất bại do selector cũ so với giao diện hiện tại (vd nút
"Dự án mới" đã đổi thành "Tạo dự án") — thao tác thực tế vẫn thành công, cần cập nhật spec.

**Xác minh cuối:** bộ kịch bản `scripts/mock-data/run-all.js` chạy lại sau mọi lần rebuild: 186/186
PASS (01–07); 08–09 PASS ở lần chạy của agent nghiệm thu. Gate toàn workspace sau lần sửa cuối cùng: `typecheck`/`lint` (0 lỗi)/`lint:i18n-strings` (sạch, 188 file)/`test` (1.072 test qua)/`build` đều thành công; 26 container chạy thường trực đều healthy.
Chi tiết kỹ thuật: `Technical_Spec.md` §8, §23, §25.

## 25/10/2026 — Merge nhánh Frontend2 (Tiến) vào main + khắc phục CI

Merge 6 commit mới của nhánh `Frontend2`: tối ưu toàn bộ code frontend (tách trang lớn thành các
component nhỏ), cập nhật biểu đồ Dashboard, ngôn ngữ các module và giao diện mobile/tablet, giao diện
Danh mục sản phẩm & Kho, và tính năng nhân viên **tự hủy đơn nghỉ phép đang chờ duyệt** (endpoint mới
`PATCH /api/v1/leave-requests/:id/cancel` ở `hrm-service`).

**6 file conflict, cách xử lý:**
- `RolesPermissionsPage.tsx`: Frontend2 tách bảng quyền sang `roles-permissions.constants.ts` — chuyển
  phần bổ sung của main (8 quyền Sản phẩm & Kho, quyền `chatbot:use`) vào file mới; dùng khoá nhóm
  `message` của Frontend2 (nhãn đổi thành "Nhắn tin & Trợ lý AI") thay cho khoá `messaging` trùng ý.
- `ProfilePage.tsx` và `AttendancePage.tsx`: Frontend2 tách thành các card/bảng con — thẻ đăng ký
  khuôn mặt chuyển thành component riêng `ProfileFaceEnrollmentCard.tsx`; badge khớp khuôn mặt
  chuyển vào `attendance-shared.tsx` và gắn vào thẻ chấm công hôm nay, 2 bảng lịch sử, modal ảnh.
- `ProjectProgressTable.tsx`: lấy bản Frontend2 (đã tự có `role="progressbar"`).
- `LoginPage.tsx`: giữ màu badge mới của Frontend2, giữ email demo hậu tố `+227860` khớp DB hiện tại.
- `vi/errors.json`: lấy bản dịch đầy đủ của Frontend2, bổ sung mã lỗi chatbot/RAG/khuôn mặt.

**Lỗi do merge tự động gây ra, phát hiện và sửa:** Git gộp được 3 file `admin.json` (vi/en/ja) không báo
conflict nhưng để lại **11 khoá trùng** trong mỗi file (cả 2 nhánh cùng thêm nhãn cho các quyền giải
trình/tăng ca/lịch/nhắn tin/`ml:view`) — JSON hợp lệ về cú pháp nên không gate nào bắt được. Giữ nhãn
của Frontend2, bỏ bản trùng.

**Gate `lint:i18n-strings` đỏ sau merge — 102 chuỗi tiếng Việt viết thẳng trong code của Frontend2:**
74 chỗ `t('khoá', 'chuỗi dự phòng')` mà khoá đã có đủ vi/en/ja → bỏ chuỗi dự phòng; 5 khoá chưa có →
bổ sung vi/en/ja; ~10 chỗ chữ hiển thị viết thẳng → chuyển sang khoá (ưu tiên khoá sẵn có); 16 dòng so
khớp dữ liệu (tên vai trò, loại khách hàng, loại nghỉ phép) → đánh dấu `i18n-lint-ignore` theo quy
ước sẵn có. Cập nhật 1 test (`MonthlyTimesheetTable.test.tsx`) đang so chuỗi cứng.

**CI trên GitHub đỏ liên tục từ 11/10/2026 (3 lần push gần nhất):** bước `npm run test:coverage` thất
bại. Tái hiện ở máy với `TZ=UTC` như runner CI: `inventory-service` (thêm 16/10) chép nguyên ngưỡng
coverage của `crm-service` (45/55/45/45%) trong khi số đo thật chỉ 39/35/40/29% — đặt lại ngưỡng
bằng số đo thật làm sàn chặn thụt lùi, đúng quy ước đặt ngưỡng của dự án từ 22/08/2026. npm dừng ở
workspace lỗi đầu tiên nên chạy lần lượt từng workspace còn lại: tất cả qua.

**Ghi nhận cho tính năng hủy đơn của Frontend2 (chưa sửa):** đơn bị hủy chuyển sang `REJECTED` và phát
sự kiện `LEAVE_REQUEST_REJECTED`, nên chính người hủy nhận 1 thông báo "đơn bị từ chối" và số liệu
phân tích tính đơn đó là bị từ chối. Lỗi `403` khi hủy đơn của người khác chưa có `errorCode`.

**Xác minh:** `typecheck`/`lint` (0 lỗi)/`lint:i18n-strings` (sạch, 230 file)/`test`/`build` toàn
workspace; `test:coverage` ở `TZ=UTC` qua mọi workspace; `package-lock.json` khớp manifest. Rebuild
`hrm-service` + `web`: kịch bản `02-hrm` 28/28, `09-ui-smoke` 32/32 (3 vai trò × 26 trang, 0 lần 429);
hủy đơn sống: người khác hủy → 403, chủ đơn hủy → 200, hủy lần 2 → 400.

## 25/10/2026 (tiếp) — Merge nhánh test-cdc (Thành): CDC Debezium + rà soát chéo + lỗi Kafka không lưu dữ liệu

**Phần Thiều Quang Thành xây dựng** (nhánh `test-cdc`, 3 commit ngày 05/09 và 25/09/2026): connector
Debezium Postgres kèm Outbox Event Router đọc bảng `outbox_events` của `project-task-service`, định
tuyến sang `project-task.events` với key và envelope đúng định dạng `DomainEvent`; service
`debezium/connect:2.7.3.Final`, `wal_level=logical` cho `postgres-pt`, cờ `ENABLE_OUTBOX_POLLING`,
script đăng ký connector và hướng dẫn trong README. Kiến trúc và cách ánh xạ cột đúng, nhưng chưa sự
kiện nào đi trọn luồng tới consumer vì 2 chi tiết cấu hình: trường timestamp của SMT đòi INT64 trong
khi `occurred_at` là `timestamptz` (task `FAILED` ngay sự kiện đầu), và biến tắt schema của converter
không được image đọc nên mọi message bị bọc `{"schema", "payload"}` rồi bị consumer đẩy vào DLQ.

**Merge (commit `51dcf6b`):** conflict duy nhất ở `infra/docker-compose.yml` (chủ yếu do nhánh định
dạng lại) — giữ bản của `main`, thêm phần CDC bằng tay; `package-lock.json` giữ nguyên bản `main` (bản
của nhánh tạo bằng npm cũ, âm thầm làm mất 13 mục `"libc"`). Sửa 2 lỗi cấu hình trên; `debezium` đưa
vào profile tuỳ chọn `cdc` (tắt mặc định, giới hạn heap/RAM, cổng chỉ `127.0.0.1`);
`snapshot.mode=no_data`, slot/publication đặt tên cố định, mật khẩu DB qua config provider; trần WAL
cho slot `max_slot_wal_keep_size=512MB`; thay script đăng ký bằng `scripts/cdc-on.ps1`/`cdc-off.ps1`
có thứ tự bước bảo đảm không mất sự kiện (OFF đánh dấu `published` các dòng đã được xác nhận tới Kafka
qua `confirmed_flush_lsn` để polling không gửi lại hàng loạt); sửa README ghi sai tên biến
(`OUTBOX_POLLING_ENABLED`); thêm unit test cho cờ polling.

**Rà soát chéo:** 2 người rà soát độc lập — 1 kiểm thử sống dưới tải trên PowerShell 5.1, 1 rà soát
tĩnh + CI. 9 vấn đề được xác nhận, sửa rồi được 1 người xác minh độc lập kiểm lại (đều PASS), commit
`775c518`:
- **CAO, có từ trước, không do CDC gây ra — Kafka chưa từng lưu dữ liệu:** volume gắn ở
  `/var/lib/kafka/data` nhưng thiếu `KAFKA_LOG_DIRS` nên Kafka ghi vào `/tmp/kafka-logs`; mỗi lần tạo
  lại container là mất hết topic và offset consumer group (`notification-service` dùng
  `fromBeginning: false` nên có thể bỏ qua sự kiện); với CDC, topic `debezium_*` bị tạo lại sai
  `cleanup.policy` làm Debezium khởi động lỗi liên tục. Nay `KAFKA_LOG_DIRS=/var/lib/kafka/data`, sau
  `--force-recreate kafka` cả 12 topic và offset còn nguyên.
- Đường tắt của `cdc-on.ps1` đòi thêm slot `active`; phát hiện slot mất (`wal_status = 'lost'`) và báo
  "chạy cdc-off rồi cdc-on"; healthcheck `debezium` phản ánh trạng thái connector + task (connector
  chết hiện `unhealthy`); config provider chỉ cho đọc biến `PT_DB_*`;
  `null.behavior=optional_bytes` giữ trường `null` giống polling; cờ polling đọc qua
  `configuration.ts`/`ConfigService`; script so khớp cờ không phân biệt hoa thường; README bổ sung cách
  dừng cả stack (`cdc-off` rồi `docker compose --profile cdc down`) và nói rõ 512MB là trần WAL giữ cho
  slot, không phải tổng `pg_wal`.

**Số đo:** độ trễ tới Analytics qua CDC 0,40–0,62 giây (polling khoảng 2,0 giây); RAM `debezium`
410–577MiB trên giới hạn 768MiB; image 2,2GB. Người rà soát sống: 1.862 sự kiện, 0 mất, 0 trùng lặp lộ
ra với người dùng, khởi động lại Postgres/Kafka trong lúc CDC chạy đều tự phục hồi. Người xác minh:
416/416 sự kiện qua ON, OFF và 3 vòng phục hồi.

**Giới hạn đã biết:** `debezium` đã dừng sẵn thì `cdc-off.ps1` không xoá được connector/offset (phục
hồi vẫn đúng); mỗi lần chuyển chế độ tạo lại `project-task-service`, và trên máy Docker Desktop/WSL
`localhost` có thể treo khoảng 90 giây sau khi tạo lại container (`wslrelay.exe` giữ `127.0.0.1` ở cổng
3000/80/9010) — chuyển chế độ trước khi demo; topic nội bộ của Debezium vẫn còn sau khi tắt (nhỏ).

**Phân công cho Thành:** chốt vai trò và giao 5 gói việc — P1 phụ trách CDC (diễn tập, kịch bản demo,
trình bày khi bảo vệ, tuỳ chọn mở rộng sang service thứ 2), P1 kiểm thử hiệu năng (polling so với CDC,
độ trễ/thông lượng Gateway, đưa số đo vào phần NFR của báo cáo), P2 e2e Playwright (sửa 6/17 test lỗi
selector, thêm e2e chatbot/chấm công khuôn mặt/Kho), P3 tuỳ chọn dự báo xu hướng (Upgrade Tier 4
Layer 4) và việc backend nhỏ (trạng thái `CANCELLED` cho đơn nghỉ phép, bộ lọc "giao cho tôi" cho API
công việc), kèm quy tắc làm việc (1 nhánh/gói việc, Pull Request, đồng bộ `main` hằng tuần).

Chi tiết kỹ thuật: `Technical_Spec.md` §26 (và cuối §25); phân công: `Script.md` §3.3–§3.4.

## 26/10/2026 — Danh sách nhân viên & kho ảnh nhận diện (phân tích + kế hoạch, chưa code)

Phân tích để chuẩn bị tính năng "Danh sách nhân viên": xem thông tin cá nhân, email, số điện thoại, ảnh
nhận diện; Org Admin và Manager (trong phạm vi) cập nhật avatar + ảnh nhận diện, mọi người tự cập nhật
của mình; nhân viên chỉ xem hồ sơ của chính mình; nhập danh sách kèm ảnh nhận diện qua Excel. Hai luồng
phân tích độc lập: 1 luồng thiết kế, 1 luồng phản biện tìm lỗ hổng (42 mục), sau đó đối chiếu và chốt.
Chỉ sửa tài liệu, không đổi mã nguồn.

**3 câu hỏi hiện trạng (có bằng chứng file:line ở `Technical_Spec.md` §27.1):**
1. Kho khuôn mặt nằm ở `ml-service` (`ml_db`, bảng `face_enrollments`: `user_id`, `organization_id`,
   `embedding` 512 chiều, `enrolled_at`) — **chỉ lưu embedding, không lưu ảnh gốc**. Ảnh check-in/out ở
   bucket `hrm-attendance`, lưu vô thời hạn (không lifecycle, hrm-service không xử lý `USER_DELETED`).
2. Chỉ chính chủ sửa được (4 endpoint `/ml/face/*` luôn dùng `ctx.user_id`); không có đường nào cho Org
   Admin/Manager; ô đồng ý chỉ là state phía client.
3. Nhập Excel (§19.1) có cho nhân viên nhưng không có ảnh, không cập nhật được người đã có, mật khẩu mặc
   định dùng chung `Password123!`.

**Lỗ hổng chính tìm được:** hồ sơ cá nhân web còn giả lập (số điện thoại cố định `0912 345 678`, nút Lưu
chỉ `setTimeout`, avatar chỉ xem trước); `users` không có số điện thoại/avatar/mã NV; `GET /users` mở cho
mọi nhân viên nên không thể thêm trường riêng tư vào đó; truy vấn khuôn mặt ở ml-service chỉ lọc
`user_id` — sẽ thành lỗ hổng xuyên tenant ngay khi thêm "đăng ký hộ"; model nạp lười không khoá (2
request đầu có thể nạp 2 lần ArcFace 261 MB dưới giới hạn 1 GB) và detector dùng chung giữa các thread;
vô hiệu hoá tài khoản không xoá embedding; ảnh đăng ký nhiều mặt bị chọn bừa mặt tin cậy nhất; không kiểm
tra trùng khuôn mặt giữa các nhân viên (gian lận chấm công hộ); SheetJS bản cộng đồng không đọc được ảnh
nhúng trong Excel; Nginx web mặc định 1 MB (đã sửa sẵn thành 26 MB).

**Quyết định chốt:** lưu ảnh nhận diện gốc trong bucket private `ml-face-references` (mất EXIF/GPS), chỉ
đọc qua proxy ml-service có kiểm tra phạm vi + `no-store` + nhật ký từng lượt xem, không presigned URL;
avatar tách riêng ở `iam-avatars` (presigned TTL ngắn); đồng ý lưu phía server (`face_consents`), ảnh tải
hộ/nhập ở trạng thái `PENDING_CONSENT` không dùng để so khớp cho tới khi nhân viên xác nhận, tự huỷ sau
30 ngày; phạm vi Manager theo `departmentId` trong JWT, chỉ với Employee phòng mình; cho tự đăng ký lại
có nhật ký + kiểm tra trùng 1:N (≥ 0,5 chặn, 0,35–0,5 cảnh báo); nhập Excel + ZIP có xem trước, kiểm tra
phía server và báo cáo lỗi; cột mật khẩu tuỳ chọn + email kích hoạt; xoá dữ liệu khuôn mặt khi vô hiệu
hoá; không có công tắc theo tổ chức; `ecap-mobile` để đợt sau. Giai đoạn 0 sửa trước 2 lỗi ml-service.
Trong 42 mục phản biện: loại hẳn 4 mục (#7 công tắc mặc định tắt, #8 không lưu ảnh gốc, #26 phạm vi
theo `managerId`, #30 permission mới), hoãn 1 mục (#36 mobile), nhận một phần 7 mục (#4, #10, #11, #15,
#16, #22, #29 — vd bỏ quy trình duyệt khi tự đăng ký lại, chưa mã hoá embedding); còn lại nhận toàn bộ.
Lý do ở `Technical_Spec.md` §27.14–§27.15.

**Cập nhật pháp lý:** căn cứ hiện hành từ 01/01/2026 là Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và
Nghị định 356/2025/NĐ-CP (thay Nghị định 13/2023/NĐ-CP); dữ liệu sinh trắc là dữ liệu cá nhân nhạy cảm.
Bảng ánh xạ điều khoản → cơ chế lập theo bản tóm tắt, cần đối chiếu toàn văn trước khi trích vào báo cáo.

**Kế hoạch:** 6 giai đoạn bắt buộc (0–5, ≈ 14 người-ngày) + 1 giai đoạn tuỳ chọn (xoá ảnh chấm công sau
90 ngày, thông báo khi người khác đổi avatar, avatar trên mobile, mã hoá embedding).

Chi tiết kỹ thuật: `Technical_Spec.md` §27 (và ghi chú cuối §24); giao diện: `Wireframe.md` §16.

## 26/10/2026 (tiếp) — Tài liệu theo phạm vi dự án + phạm vi dữ liệu của Manager

Hai yêu cầu làm cùng đợt vì chạm cùng một câu hỏi "ai được thấy gì": (1) tài liệu đi theo dự án thay vì
mở cho cả tổ chức; (2) Manager phải cao hơn Employee nhưng thấp hơn Org Admin ở **mọi** module — trước đây
Manager xem dự án, khách hàng, đơn nghỉ phép, số liệu Analytics của cả tổ chức giống Org Admin, tự duyệt
được đơn của mình, còn Employee thấy mọi deal và hồ sơ đầy đủ của mọi người. Làm theo 4 vòng: 2 luồng
triển khai song song, 1 vòng rà soát và sửa, 1 vòng kiểm tra chéo cuối trước commit (`54ba030`).

**Chính sách chốt:** người thuộc dự án = người phụ trách/thành viên/người tạo (giao Task tự thêm thành
viên); dự án liên quan tới phòng ban = 1 trong 3 vai trò đó thuộc phòng ban. `resolveDataScope()` dùng
chung cho mọi service: Employee — của mình; Manager — của mình + phòng ban (`departmentId` trong JWT);
Org Admin — toàn tổ chức. Tài liệu: thư mục cấp gốc gắn dự án, chỉ người thuộc dự án (Manager: thêm dự án
liên quan phòng ban) xem được; cây toàn công ty ai cũng xem nhưng chỉ Org Admin ghi (trừ chia sẻ tường
minh); RAG dùng chung bộ lọc. Document Service lần đầu tiêu thụ Kafka: 3 read-model (`project_refs`,
`project_member_refs`, `user_department_refs`), 3 sự kiện mới (`project.member_added`,
`project.member_removed`, `project.lead_changed`), backfill qua endpoint nội bộ lúc khởi động và không chặn
consumer khi lỗi. Project-Task, CRM, HRM có bảng `dim_user` riêng để biết thành viên phòng ban.

**Lỗi tìm ra ở vòng rà soát (cả hai chỉ xuất hiện khi ghép 2 luồng):**
- **Cao — ghi theo id vượt phạm vi (IDOR):** phạm vi mới chỉ thu hẹp đường đọc. Manager phòng Kỹ thuật
  `GET /projects/:id` → 404 nhưng `PATCH` → 200 và tự thêm mình làm thành viên → 201, sau đó thấy cả dự án
  lẫn tài liệu dự án; Employee sửa Task, tự giao Task cho mình ở dự án không được xem. Sửa: mọi thao tác ghi
  theo id ở dự án/Task/CRM kiểm tra phạm vi, ngoài phạm vi trả 404 cùng mã "không tồn tại".
- **Trung bình — ghi đè tệp toàn công ty:** tệp ở thư mục gốc ai cũng ghi được (Employee tải phiên bản mới
  đè tệp của Org Admin → 201, Manager xoá → 200). Sửa thành "cây toàn công ty chỉ Org Admin ghi".
- Thấp: migration phụ thuộc 1 lần chờ 5 giây ở seed (thêm thử lại 10 × 3 giây).

**Vòng kiểm tra chéo:** đồng ý toàn bộ bản sửa; xác minh lại sống 92/92 đường ghi/đọc theo id. Thêm 2
quyết định của chủ dự án: gỡ thành viên còn Task chưa xong → 409 `PROJECT_MEMBER_HAS_OPEN_TASKS` (giao lại
Task trước); nút thao tác trên từng tệp theo quyền ghi của chính tệp (`canWrite`, tệp được chia sẻ EDIT
trong cây toàn công ty vẫn hiện nút). Bổ sung biến môi trường còn thiếu trong `.env.example`
(`PROJECT_TASK_SERVICE_URL`, `INTERNAL_SHARED_SECRET`).

**Nginx 1 MB:** container `web` dùng giới hạn mặc định 1 MB của Nginx nên tải tệp > 1 MB qua giao diện
nhận 413 dù Document Service cho tới 25 MB — nâng `client_max_body_size` lên 26 MB (commit `652f3ce`), đã
thử tải 5 MB qua `http://127.0.0.1/api/v1/files/upload` → 201.

**Bộ 20 tài liệu mẫu:** 4 tài liệu Word/PDF/Excel/PowerPoint cho mỗi dự án demo (đặc tả website, catalogue
sản phẩm, hướng dẫn CRM, mẫu báo giá, hướng dẫn Docker, đề xuất cấu hình máy chủ, hướng dẫn app di động,
từ điển KPI, báo cáo KPI quý…), tiếng Việt có dấu, số liệu ghi rõ "minh hoạ". `scripts/seed-project-docs.js`
tải vào thư mục của từng dự án (idempotent, tên tệp = tiêu đề); RAG lập chỉ mục 10 tài liệu PDF/DOCX (263
đoạn), Excel/PowerPoint chỉ lưu trữ. Lỗi nhỏ lúc viết script: tiêu đề chứa dấu `/` bị phần tải lên cắt
thành phần sau dấu `/` nên lần chạy thứ 2 tải trùng — đổi tiêu đề, xoá 2 bản trùng. Kiểm tra sống: mọi tài
khoản thấy tài liệu dự án ⇔ thấy dự án, chat bot trả đoạn "Từ điển chỉ số KPI" đúng người (28/28).

**Dữ liệu demo CRM:** seed tạo mọi khách hàng bằng Org Admin nên CRM của Manager demo trống sau đợt này —
`scripts/migrate-demo-ownership.js` giao 8 khách hàng cho phòng Kinh doanh (Manager thấy 8 khách hàng/16
deal, nhân viên demo 3/6).

**Sao lưu:** `npm run backup` bỏ sót 3 CSDL ra đời sau (ml, messaging, inventory) và bucket ảnh sản phẩm —
nay sao lưu 8 Postgres + TimescaleDB + MongoDB + mọi bucket MinIO đang có (11/11). Kiểm tra bằng cách phục
hồi từng dump vào CSDL tạm: số dòng khớp hoàn toàn; không chạy `restore.js` đè lên hệ thống đang chạy vì
dump dạng thường (không `--clean`) chỉ phục hồi đúng vào CSDL trống.

**Kết quả:** gate tương đương CI (typecheck, lint 0 lỗi, kiểm tra chuỗi i18n, test có coverage, build) đều
qua; 9/9 image Docker của CI build được; mock-data 01–08 PASS (04: 55/55, 08: 12/12).

Chi tiết kỹ thuật: `Technical_Spec.md` §28; giao diện: `Wireframe.md` §5.1; kịch bản: `Mock_data.md` §4.4,
§4.7, §9.

---

## 26/10/2026 (tiếp 2) — Danh sách nhân viên & kho ảnh nhận diện: triển khai giai đoạn 0–5

Triển khai kế hoạch `Technical_Spec.md` §27 (mục 26/10/2026 ở trên) theo 2 luồng: 1 luồng lập trình, 1 luồng
kiểm thử độc lập; lỗi do luồng kiểm thử tìm ra được sửa rồi xác minh lại trước commit. Giai đoạn 6 (tuỳ
chọn) chưa làm.

**Đã làm:**
- **ml-service:** nạp model 1 lần lúc khởi động, giới hạn 2 lượt phân tích đồng thời + khoá riêng cho
  detector, mọi truy vấn khuôn mặt lọc `organization_id`. Kho ảnh nhận diện trong bucket private
  `ml-face-references`, chỉ đọc qua proxy `no-store` có nhật ký `VIEW_REF`. Đồng ý lưu phía server; ảnh tải
  hộ/nhập ở trạng thái chờ, không dùng để so khớp tới khi nhân viên xác nhận, tự huỷ sau 30 ngày. Kiểm tra
  trùng 1:N trong tổ chức (≥ 0,5 chặn, 0,35–0,5 cảnh báo). Vô hiệu hoá/xoá tài khoản xoá sạch dữ liệu khuôn
  mặt và object MinIO.
- **iam-service:** số điện thoại, mã nhân viên, avatar thật (bucket `iam-avatars`, presigned); danh sách nhân
  viên theo phạm vi (Org Admin cả tổ chức, Manager chỉ Employee phòng mình, Employee không vào được);
  `GET /users` không bao giờ trả SĐT/mã NV; mời không cần mật khẩu, gửi email kích hoạt.
- **web:** tab "Danh sách nhân viên", cửa sổ Hồ sơ nhân viên, panel ảnh nhận diện 4 trạng thái, hộp đồng ý
  + banner chờ xác nhận, trình nhập Excel + ZIP 4 bước có báo cáo lỗi. Hồ sơ cá nhân bỏ hết phần giả lập.
- **CI:** job mới `ml-service-test` chạy pytest cho ml-service.

**Lỗi tìm ra ở vòng kiểm thử độc lập (8, đã sửa hết):**
- **Cao, toàn hệ thống — giả mạo header nội bộ qua Gateway:** Gateway chỉ ghi đè header nó đặt; khi JWT
  không có phòng ban, `x-department-id` do client tự gửi lọt xuống service, nên Manager chưa có phòng ban đọc
  được danh sách nhân viên/ảnh chờ của phòng khác. Lỗi có từ trước, lộ ra khi đợt này dựa vào header phòng
  ban. Sửa: Gateway xoá mọi header tin cậy do client gửi trước khi đặt lại từ JWT, cả với WebSocket.
- Tải ảnh hộ được cho tài khoản đã vô hiệu hoá → nay 409 `USER_INACTIVE` (event mới `iam.user.reactivated`).
- Avatar gửi thẳng API còn giữ EXIF/GPS → iam bỏ khối metadata của JPEG/PNG/WebP.
- Người do Manager mời không có vai trò nào → gán vai trò "Employee"; user cũ được gán bù lúc iam khởi động.
- Đổi mật khẩu ở Hồ sơ là giả lập → endpoint thật `PATCH /users/me/password`, thu hồi mọi refresh token.
- Kích hoạt lại tài khoản vẫn bị 401 → xoá khoá blacklist trong Redis khi kích hoạt lại.
- UX trình nhập: dòng trùng chỉ đánh lỗi từ dòng thứ 2, ô ảnh của dòng lỗi không treo "Đang kiểm tra…".
- Ảnh mẫu CI (opencv_zoo) là ảnh đã vẽ khung phát hiện → đổi sang ảnh tổ bay STS-130 của NASA (phạm vi công
  cộng), tải theo URL + SHA256 ghim.

**Kết quả:** pytest ml-service 64 test, jest Gateway 42 test; kịch bản sống `10-employee-directory.js`
45/45, hồi quy mock-data 01–07 195/195, 10/10 kiểu giả mạo header bị chặn; RAM ml-service 579–645 MiB
(giới hạn 1 GB). Gate tương đương CI: xem `Technical_Spec.md` §27.16.

**Giới hạn đã biết:** giai đoạn 6 chưa làm (ảnh chấm công vẫn lưu vô thời hạn); lọc trạng thái ảnh chỉ trên
trang đang xem; ngưỡng độ nét/1:N chưa tinh chỉnh bằng dữ liệu thật; rate limit route công khai tin
`X-Real-IP` khi gọi thẳng cổng 3000 (có từ trước); ml-service chưa nằm trong ma trận build Docker của CI.

Chi tiết kỹ thuật: `Technical_Spec.md` §27.16, §6; giao diện: `Wireframe.md` §16; kịch bản: `Mock_data.md`
§4.9, §10.

---

## 28/10/2026 — Xem trước tài liệu trong ứng dụng, dọn kho tài liệu demo, chụp ảnh nhận diện bằng camera

Làm theo 3 vòng: 4 luồng triển khai song song (dọn kho tài liệu demo; mọi lối "xem tệp" mở cửa sổ xem trước;
xem trước Word/Excel/PowerPoint trong trình duyệt; chụp ảnh nhận diện bằng camera), 4 vòng rà soát độc lập (mỗi
vòng 1 luồng, kiểm bằng cách chạy thật chứ không chỉ đọc code), 1 vòng tích hợp cuối. Chủ dự án chọn dựng tài
liệu Office ngay trong trình duyệt (không thêm container chuyển đổi), xoá thư mục rỗng `RA-repro-view-share`
và 85 object MinIO mồ côi, giữ nguyên Chấm công trên điện thoại (chưa thêm đường dự phòng camera).

**Lỗi tìm ra ở vòng rà soát:**
- **Cao — chèn CSS qua tệp Word:** `docx-preview` dựng thẻ `<style>` bằng cách nối chuỗi giá trị lấy từ tệp và
  chép nguyên `style` của hình VML. 1 tệp `.docx` độc hại (ai có quyền tải lên thư mục dùng chung đều tạo được)
  đổi giao diện cả ứng dụng, phủ lớp kín màn hình che cả nút đóng (giả mạo giao diện) và gọi `url(...)` ra máy
  chủ ngoài khi người khác mở xem. Bộ lọc liên kết/thẻ của luồng triển khai không chạm tới chỗ này. Sửa: tài liệu
  nằm trong iframe sandbox không cho chạy script, có CSP riêng chặn mọi tài nguyên ngoài; 27 tệp độc hại kiểm
  lại đều bị giam trong khung.
- Trung bình: đóng cửa sổ khi tệp Office đang tải làm tệp mở sau kẹt vòng xoay mãi (đặt lại cờ + huỷ lượt tải);
  1 lần Escape đóng mọi cửa sổ chồng nhau — camera, hộp tải ảnh và Hồ sơ nhân viên cùng lúc, mất ảnh vừa chụp và
  chỉnh sửa chưa lưu (`Modal` nay có ngăn xếp, chỉ lớp trên cùng nhận Escape — áp dụng toàn ứng dụng); 2 tài liệu
  công ty sai 7 điểm so với hệ thống mà chat bot lại trích làm "Nguồn" (sửa nội dung, sinh lại, tải lại); kịch
  bản E2E Tài liệu còn chờ tab mới (viết lại theo cửa sổ xem trước + kiểm tra tải xuống).
- Thấp (sửa ở vòng rà soát hoặc vòng tích hợp): tên tệp dài tràn ngang ở 390px; ô chọn ảnh bấm được khi ảnh trước
  còn đang kiểm tra; đóng/mở lại camera quá nhanh để camera cũ sáng mãi, URL ảnh xem trước không thu hồi; Esc lúc
  chip nguồn đang tải để cửa sổ bật lên sau khi panel đã đóng; `.docx` nhỏ chứa 100.000 đoạn văn treo tab 4–5
  giây (thêm trần 5 MB cho `word/document.xml`, 20 MB cho trang tính); `.xlsx` rỗng/đổi đuôi hiện bảng trống thay
  vì báo lỗi; dòng kết quả cũ hiện lại khi mở lại hộp tải ảnh; vòng xoay nằm nhầm nút; nút tải xuống không có tên
  ở màn hình hẹp.

**Dữ liệu demo:** bỏ 15 tệp mẫu `.txt/.csv` (cả trong `seed.js`), thay 2 tệp `.txt` công ty bằng "Nội quy làm
việc.pdf" và "Sổ tay nhân viên.docx" thật, xoá 85 object MinIO mồ côi (3,73 MiB) → 22 tệp, 22 object, 12 tệp lập
chỉ mục RAG / 286 đoạn.

**Hiệu năng tải trang:** cấu hình chia chunk cũ kéo `vendor-pdf` (~587 kB) vào mọi trang vì hàm preload của Vite
nằm trong chunk đó; đổi `manualChunks` sang dạng hàm → JS của trang đăng nhập 1.449 → 852 kB (gzip 435 → 256 kB).

**Kết quả:** gate tương đương CI qua (1.186 test jest + 170 test vitest); kiểm thử sống trên bản production 45/45
(4 vai trò, 390px, camera giả, tệp độc hại); E2E Tài liệu 1/1; mock-data 01–07 và 10 đều PASS.

**Giới hạn đã biết:** PowerPoint chỉ là bản giản lược chữ; chưa có CSP ở Nginx; kích thước khai báo trong ZIP có
thể bị làm giả (chặn bởi trần 15 MB); Chấm công trên điện thoại qua http chưa có dự phòng camera; URL presigned ký
cho `localhost:9010` nên máy khác trong LAN cần đặt `MINIO_PUBLIC_ENDPOINT`.

Chi tiết kỹ thuật: `Technical_Spec.md` §29; giao diện: `Wireframe.md` §5, §16.3, §16.5; kịch bản: `Mock_data.md`
§2, §11.

---

## 28/10/2026 (tiếp) — Merge 4 nhánh frontend của Tiến vào main

Merge `Frontend2`, `tien/review-ui-responsive`, `tien/fix-documents-grid`, `tien/add-unit-tests` (chỉ thay đổi
`apps/web`, không đụng backend):
- **Frontend2:** nút/panel chatbot màu accent, bảng chấm công tỉ lệ 4:8, form Đăng ký gọn hơn + cảnh báo mật khẩu
  có dấu tiếng Việt (dùng lại `containsVietnameseDiacritics`). Nhánh đổi email tài khoản demo ở trang Đăng nhập
  sang hậu tố `+246317` (seed trên máy khác) — Git gộp im lặng không báo xung đột; đã giữ lại `+227860` khớp DB
  demo và `Mock_data.md`. Bổ sung chú thích ngày cho các chỗ sửa (nhánh chưa ghi).
- **review-ui-responsive:** badge GPS/khớp khuôn mặt không vỡ dòng. 1 xung đột ở `ProfileFaceEnrollmentCard.tsx`:
  giữ `id` + `scroll-mt-20` của main (banner "Xem ngay" cuộn tới khối ảnh nhận diện) cùng chú thích của nhánh.
- **fix-documents-grid:** tên tệp ở chế độ Lưới tối đa 2 dòng + tooltip tên đầy đủ, gộp tự động với thay đổi
  "bấm thẻ mở cửa sổ xem trước". **Lỗi phát hiện khi kiểm tra trên bản build thật:** class `block` đứng cùng
  `line-clamp-2` — Tailwind sinh `display: block` sau nên đè `display: -webkit-box`, tên tệp vẫn hiện 3–6 dòng
  (đo trên trình duyệt). Bỏ `block`; đo lại: mọi tên ≤ 2 dòng ở 390px và 1366px.
- **add-unit-tests:** 24 unit test (MobileRolesView, CustomerCard, OrgAttendanceLogTable, PersonalAttendanceTable,
  leave-shared), chạy lại trên main hiện tại đều qua.

**Kết quả:** gate tương đương CI (TZ=UTC) — typecheck, lint 0 lỗi, `lint:i18n-strings`, `test:coverage` (13
workspace jest + web 35 file / 194 test), build — đều qua; build lại image `web`; kịch bản giao diện `09-ui-smoke.js`
32/32; kiểm tra riêng các phần vừa merge trên bản thật (Đăng ký 2 bước + cảnh báo dấu, Lưới tài liệu, nút chatbot,
bảng chấm công, 390px và 1366px, không lỗi console) 18/18.

---

## 28/10/2026 (tiếp 2) — Điểm khuôn mặt do máy chủ ký, hiển thị phần trăm, hướng dẫn Trợ lý ECAP

Rà soát trước buổi bảo vệ phát hiện 3 vấn đề trên bản đang chạy:
- **Giả mạo được điểm khuôn mặt:** web tự gọi ml-service rồi gửi `faceMatchScore` lên hrm-service, máy chủ tin con
  số đó (`scripts/mock-data/02-hrm.js` gửi thẳng 0.9 vẫn ra "Khớp").
- **Phần trăm gần như không bao giờ hiện:** chưa đăng ký, không thấy mặt, ml-service chậm quá 5 giây đều bị bỏ qua
  im lặng.
- **Trợ lý ECAP khó dùng:** lời chào không nói làm được gì; câu gợi ý "Quy định làm việc từ xa" không có tài
  liệu demo nào trả lời được.

Đã sửa:
- **Ký điểm:** ml-service trả token HMAC-SHA256 gồm tổ chức, người dùng, điểm, SHA-256 của ảnh, hạn 5 phút; khoá
  suy ra từ `INTERNAL_SHARED_SECRET` với nhãn riêng. hrm-service chỉ nhận điểm qua `faceMatchToken` khi chữ ký,
  người gọi, hạn và hash ảnh chấm công đều khớp; sai thì bỏ điểm, ghi log, chấm công vẫn thành công. Đổi quyết
  định "không ký" ghi ở `Technical_Spec.md` §24.
- **Hiển thị:** thông báo sau chấm công ghi ngay phần trăm và ngưỡng khớp, hoặc lý do không đối chiếu được;
  tooltip badge ghi phần trăm và ngưỡng; Hồ sơ cá nhân có nút "Thử nhận diện" (không tạo bản ghi chấm công).
- **Trợ lý ECAP:** lời chào chia "Mình có thể giúp" / "Chưa hỗ trợ" / mẹo, bám đúng 5 công cụ; câu gợi ý đổi sang
  "Làm thêm giờ tối đa bao nhiêu giờ một tháng?" và thêm "Quên chấm công thì tôi phải làm gì?"; khung trống không
  còn tự cuộn xuống cuối.

**Kết quả:**
- Kiểm thử đơn vị: hrm-service 130 test (10 ca mới cho token, có vector dùng chung với Python); ml-service 67 test;
  web 64 test ở hrm/chatbot/profile/face; typecheck, lint, `lint:i18n-strings` sạch.
- Kiểm tra sống qua Gateway sau khi build lại 3 image: `10-employee-directory.js` 47/47 (thêm D7a: chấm công đúng
  ảnh kèm token → khớp, điểm bằng điểm verify; D7b: dùng lại token cho ảnh khác → bỏ điểm), `02-hrm.js` 22/22
  (điểm thô 0.99 và token giả bị bỏ qua).
- Kiểm tra giao diện bằng trình duyệt: lời chào đủ 8 dòng phạm vi và 4 câu gợi ý; câu "làm thêm giờ" trả lời 40
  giờ/tháng kèm chip nguồn; check-in của tài khoản chưa đăng ký khuôn mặt báo đúng lý do (bản ghi thử đã xoá).

**Còn lại:** tệp demo `Hướng dẫn sử dụng web-app ECAP.pdf` vẫn liệt kê câu gợi ý cũ; lịch sử chấm công trong dữ
liệu seed không có điểm khuôn mặt; ngưỡng 0,35 chưa hiệu chỉnh trên dữ liệu thật.

Chi tiết kỹ thuật: `Technical_Spec.md` §23.9 và phần bổ sung cuối §24; giao diện: `Wireframe.md` §15; kịch bản:
`Mock_data.md` §4.2.

---

## 28/10/2026 (tiếp 3) — Tổ chức demo thứ hai: Nội thất An Gia

Để trả lời câu hỏi của giảng viên "ứng dụng có dùng cho loại doanh nghiệp khác được không" bằng minh chứng chạy
được: thêm bộ dữ liệu seed cho một công ty nội thất – xây dựng hư cấu, chạy trên cùng hệ thống, không sửa dòng code
ứng dụng nào.

- `scripts/seed-datasets/noi-that.js`: phòng ban, nhân viên, 5 công trình, khách hàng, cơ hội bán hàng, vật tư và
  kho, 2 tài liệu chính sách (viết bằng văn bản, sinh DOCX lúc seed — không thêm tệp nhị phân).
- `scripts/seed-datasets/index.js`: chọn bộ dữ liệu theo `SEED_DATASET`; `seed.js`, `seed-inventory.js`,
  `migrate-project-documents.js`, `seed-project-docs.js` lấy dữ liệu từ đó khi có, không đặt biến thì giữ nguyên
  dữ liệu công ty máy tính. `seed-inventory.js` bỏ qua tải ảnh cho sản phẩm không có ảnh.
- `npm run seed:noi-that` (`scripts/seed-noi-that.js`, cùng kiểu `seed-e2e.js`).

**Kết quả:** seed thành công (5 dự án, 42 công việc, 10 khách hàng, 12 vật tư, 2 kho, 2 tài liệu đã lập chỉ mục);
kiểm tra trên trình duyệt các trang chính của tổ chức mới không lỗi; Trợ lý ECAP trả lời từ sổ tay của công ty nội
thất. Chi tiết: `Mock_data.md` mục 12.

## 29/10/2026 — Thống nhất tên hệ thống trên giao diện là ECAP

Giao diện web trước đây ghi "EFS" ở logo thanh bên, trang đăng nhập/đăng ký và trang quản trị nền tảng, trong khi
báo cáo, tài liệu và Trợ lý ECAP đều dùng "ECAP". Đổi thống nhất sang ECAP:

- `Sidebar.tsx` (aria-label, title, chữ logo), `AuthShell.tsx`, `AuthLayout.tsx` (huy hiệu chữ), `PlatformAdminHeader.tsx`,
  `public/logo-lockup-dark.svg`, `public/logo-lockup-light.svg`, chú thích trong `tailwind.config.ts`.
- Không đổi API, khoá dịch hay dữ liệu. Phần số liệu minh hoạ trên trang đăng nhập (`MockDashboardPreview.tsx`) là
  hình trang trí viết cứng, không đọc API, không ảnh hưởng số liệu đo nào; giữ nguyên.

**Kiểm tra:** lint 0 lỗi, `tsc` sạch, dựng lại image `web`; ảnh chụp ngày 29/10/2026 cho thấy thanh bên và trang
đăng nhập hiển thị ECAP.

## 29/10/2026 (tiếp) — Dữ liệu demo viết có dấu

Một số dữ liệu demo hiện trên giao diện còn viết không dấu: tên quản trị viên của tổ chức Nội thất An Gia
("Quan Tri Vien Demo"), mô tả 5 danh mục và 19 sản phẩm, địa chỉ 2 kho của Demo SME, ghi chú giao dịch khách hàng
("Giao dich demo (seed)").

- `scripts/seed.js`, `scripts/seed-inventory.js`: đổi các chuỗi trên sang tiếng Việt có dấu cho các lần seed sau.
- Dữ liệu đang chạy: cập nhật qua API (PATCH người dùng, danh mục, sản phẩm, kho, giao dịch) trên 2 tổ chức demo —
  Demo SME 52 bản ghi (5 danh mục, 19 sản phẩm, 2 kho, 26 giao dịch), Nội thất An Gia 27 bản ghi (tên quản trị viên, 26
  giao dịch). Chạy kiểm tra lại: không còn chuỗi không dấu nào.

**Kiểm tra:** `node --check` 2 script; ảnh chụp trang Kho hàng và Danh mục sản phẩm hiển thị đúng chữ có dấu.

## 04/11/2026 — Đợt nâng cấp nhân sự: loại nghỉ, lịch làm việc, kỳ công, bảng công ở máy chủ, ngoại lệ

Trước đợt này, máy chủ chỉ xét tính hợp lệ của ngày trong đơn nghỉ, không đối chiếu số dư phép, còn bảng công tháng
được tổng hợp ở phía giao diện web và chưa có khoá kỳ. Đợt này đưa các phần đó về `hrm-service`:

- **Loại nghỉ và kiểm tra đơn:** cột `leave_type` (phép năm, nghỉ ốm, nghỉ không lương); `create()` kiểm tra ngày làm
  việc, trùng đơn, vượt số dư trong một giao dịch có khoá theo người; duyệt đơn kiểm tra lại số dư.
- **Số dư:** thực hưởng = phép cơ bản + thâm niên + điều chỉnh, do máy chủ tính; web, ứng dụng di động và Trợ lý ECAP
  dùng chung. Bảng `leave_balance_adjustments` chỉ thêm, ghi chú bắt buộc.
- **Lịch làm việc** (`work_schedules`) và loại lịch "Ngày làm bù"; số ngày của đơn nghỉ tính theo lịch này.
- **Kỳ công và bảng công ở máy chủ:** `computeMonth`, ký hiệu X/Q/LN/P/OM/KL/L/V, sửa công tay có ghi chú, khoá kỳ có
  snapshot và mở khoá bắt buộc lý do; tháng khoá chặn duyệt đơn nghỉ, làm thêm, giải trình và sửa tay.
- **Tab Ngoại lệ** trên trang chấm công; `dim_user.joined_at`, `dim_user.is_active`; `npm run seed:attendance`;
  kịch bản 11. Chi tiết thiết kế: `Technical_Spec.md` §30.

**Lỗi tìm thấy và đã sửa trong đợt này:**

1. **Nhân viên đã vô hiệu hoá bị tính vắng.** Bảng công tính cả những tài khoản đã vô hiệu hoá nên họ hiện ngày vắng ở
   kỳ đang mở. Sửa: chỉ tính họ nếu có chấm công trong tháng (`dim_user.is_active`). Còn lại một hạn chế: chưa có
   ngày nghỉ việc, người đã có chấm công rồi bị vô hiệu hoá giữa tháng vẫn bị tính vắng các ngày sau đó.
2. **Gợi ý tạo đơn nghỉ trong Nhắn tin ghép tiền tố vào lý do.** `LeaveRequestSuggestion.tsx` ghép `[LOẠI]` vào `reason`
   (ứng dụng di động cũng gửi theo kiểu tiền tố). Sửa: gửi `leaveType` riêng; máy chủ vẫn nhận tiền tố cũ để tương thích.
3. **CSV bảng công lộ khoá i18n.** Tệp xuất ra chứa khoá dịch thay vì nhãn. Đã sửa; sau đó đối chiếu tay CSV và MISA
   với dữ liệu gốc cho 3 người tháng 10, 2 người tháng 11 (bảng công 34/34 bước giao diện).
4. **Nhãn "đi muộn" và khung đăng ký làm thêm cố định 08:30–17:30.** Nay đọc từ lịch làm việc của tổ chức.
5. **Thứ tự dòng bảng công nhảy.** Đã sửa trong lần viết lại `MonthlyTimesheetTable.tsx`.
6. **Số liệu giả trên trang Phân tích** đã gỡ ở nhánh của Tiến (`543a087`, Việc 1b) và nay đã vào `main` qua hai lần
   merge `a7958e0` (gỡ số liệu giả trang Phân tích, Việc 1b) và `9314f9e` (mã nhân viên, số điện thoại trên thẻ thành
   viên, Việc 1c).

**Kiểm tra (04/11/2026):** Jest 126 tệp / 1.461 kiểm thử, Vitest web 40 tệp / 218, pytest 67 (đo 28/10), tổng 1.746;
typecheck, `tsc` web, `lint:i18n-strings` (259 tệp) sạch. Kịch bản trên hệ thống thật: 01–09 đạt toàn bộ, 10 phần không
dùng ảnh 17/17, 11 (mới) 156/156; kịch bản 08 hai lần trước đó 11/12 do Gemini và Groq timeout trả 503, lần cuối 12/12.
Playwright toàn bộ 18/18 trong một lần chạy (mốc cũ 11/17 ngày 24/10/2026): sáu test lỗi thời được sửa, test Phân tích
nay tạo dữ liệu thật trước khi chạy. Ứng dụng di động `flutter test` 27/27; **chưa chạy trên thiết bị thật**.

## 29/11/2026 — Rà soát trước bảo vệ: CI đủ image, người được giao việc phải thuộc tổ chức, Kho qua Gateway, số đo hiệu năng

Bốn điểm còn hở được kiểm tra lại trước buổi bảo vệ. Chi tiết: `Technical_Spec.md` §31, kết quả: `Mock_data.md` §14.

1. **CI thiếu build image cho 3 service.** Job `docker-build` của `.github/workflows/ci.yml` chỉ có 9 image; thêm
   `messaging-service`, `inventory-service`, `ml-service` (nay 12). Ba image build thử trên máy bằng đúng tham số CI.
2. **Giao việc không kiểm tra người được giao thuộc tổ chức.** Ghi nhận là hạn chế từ 25/07/2026 vì Project-Task Service
   không tra được IAM; từ 26/10/2026 service đã có `dim_user`. Thêm `assertOrganizationUser()` cho `assign()`,
   `addMember()`, `leadUserId` khi tạo/sửa dự án → 404 `USER_NOT_FOUND`. Đối chiếu 71/71 người dùng IAM có trong
   `dim_user` trước khi bật. Người vừa được mời giao việc được sau 1,8–2,4 giây; `seed.js` thử lại khi gặp 404.
   Còn lại cùng loại, chưa sửa: `FilesService.share()` của Document Service.
3. **Kho "chưa xác minh sống qua Gateway".** Ghi chú lỗi thời ở `Technical_Spec.md` §22.8 và khối trạng thái — kịch
   bản 05 đã gọi toàn bộ API Kho qua Gateway và đạt 27/27 từ 24/10/2026; chạy lại 29/11/2026 vẫn 27/27. Đã cập nhật.
4. **Chưa có số đo hiệu năng.** Kịch bản mới `scripts/mock-data/12-performance.js` (chỉ đọc): 13 API đọc qua Gateway p50
   8–22 ms, p95 14–35 ms; đăng nhập p50 85 ms; phát hiện bất thường p50 128 ms; dashboard tải xong dữ liệu trung vị
   171 ms (Org Admin) và 128 ms (Employee) — đạt yêu cầu dưới 2 giây. Không đo thông lượng.

**Lỗi ở kiểm thử tìm ra khi chạy lại, đã sửa (phụ thuộc ngày chạy hoặc môi trường, không phải lỗi hệ thống):**

- `11-timesheet.js`: kiểm tra `isNewMember` thiếu chặn cuối tháng; phần "người đã vô hiệu hoá nhưng có chấm công" chèn
  chấm công trước ngày vào làm; hai câu SQL ghi cứng ngày "-31" (sẽ hỏng khi chạy trong tháng 12). Lần đầu 114/116,
  sau khi sửa 156/156.
- `OvertimeRegistrationModal.test.tsx`: form lấy ngày hôm nay, cuối tuần không kiểm tra trùng giờ hành chính (đúng thiết
  kế) nên test FAIL khi chạy thứ 7/Chủ nhật — nay cố định ngày (chỉ giả lập `Date`).
- Playwright `e2e/` lần đầu 15/18; ba test phụ thuộc môi trường đã sửa: `admin-members` (bảng rộng hơn 1280 px, Playwright cuộn
  ngang lúc bấm làm Dropdown vừa mở tự đóng — nay cuộn trước rồi mới mở menu), `projects-and-tasks` (2 PATCH trạng thái gửi
  sát nhau tới máy chủ sai thứ tự — nay chờ máy chủ trả 200 từng bước), `hrm` (cả bộ dùng một Org Admin, chạy ~50 giây nên
  chạm giới hạn 300 request/phút — gặp 429 thì chờ hết cửa sổ). Sau khi sửa: 18/18.

**Lỗi thật tìm ra qua `analytics.spec.ts`, đã sửa:** bảng tổng hợp liên tục (TimescaleDB) chỉ được làm mới trong cửa sổ
3 ngày gần nhất, nên ngày rơi vào lúc stack tắt quá 3 ngày và sự kiện ghi lùi ngày không bao giờ được tổng hợp — trên máy
demo `daily_product_sales_summary` thiếu 22/40 ngày (26/52 giao dịch do `seed-inventory.js` ghi lùi ngày),
`daily_document_activity` thiếu ngày 04/11. Làm mới thủ công 4 aggregate (0 ngày thiếu), và Analytics Service nay làm mới
toàn bộ khi khởi động (`refreshContinuousAggregates()`, 2 unit test; kiểm chứng bằng 1 sự kiện ghi lùi 10 ngày). Theo quyết
định của chủ dự án: giữ nguyên 3 aggregate gom theo ngày UTC trên CSDL máy demo (tạo trước khi chuyển sang giờ Việt Nam
25/08/2026), chỉ ghi vào tài liệu (`Technical_Spec.md` §31.7).

**Kiểm tra (29/11/2026):** dựng lại toàn bộ image (26 container healthy); `lint` (0 lỗi, cảnh báo như cũ),
`lint:i18n-strings` (259 tệp), `typecheck` sạch; Jest 127 tệp / 1.469 (project-task-service 73 → 79, analytics-service 211 → 213, đạt ngưỡng
coverage), Vitest 40 tệp / 218, pytest 67 (đo 28/10, không đổi code), tổng 1.754. Kịch bản trên hệ thống thật: 01 31/31,
02 28/28, 03 23/23, 04 55/55, 05 27/27, 06 24/24 (chạy lại 24/24 sau khi dựng lại Analytics), 07 phần 1 12/12, 09 32/32,
11 156/156, 12 19/19. Playwright 18/18 (`--retries=0`).

## 08/12/2026 — Vai trò theo phạm vi dữ liệu, cây phòng ban, vai trò tự tạo, bản demo tách riêng

Chi tiết: `Technical_Spec.md` §32.

1. **Phạm vi dữ liệu gắn vào vai trò** thay vì suy ra từ quyền của từng module.
   - Vai trò có `data_scope` (`organization`/`department`/`self`). Thêm vai trò mặc định Giám đốc: thấy toàn
     doanh nghiệp nhưng không quản trị người dùng/vai trò/phòng ban.
   - JWT mang `dataScope` và `departmentIds`.
   - Các service chuyển sang phạm vi theo vai trò: CRM, HRM, Project-Task, Document, Notification, Analytics,
     ml-service.
2. **Cây phòng ban** Khối → Phòng → Tổ (`parent_id`).
   - Chặn tạo vòng, chặn xoá phòng còn phòng con.
   - Phạm vi phòng ban gồm cả phòng con.
3. **Vai trò tự tạo** (vd Kế toán, Thu kho) gồm tên, mô tả, phạm vi và tập quyền. Thêm chức danh cho nhân viên.
   - Web: danh sách và modal vai trò, cây phòng ban, bộ lọc phòng ban theo phạm vi.
   - Mobile: hiển thị chức danh và phạm vi.
4. **Hệ thống trống và bản demo tách riêng.**
   - `docker compose up` cho hệ thống trống.
   - Bản demo chạy bằng `--env-file .env --env-file .env.demo`: project `ecap-demo`, volume riêng, container
     `demo-seed` seed một lần.
   - Seed có cây phòng ban, Giám đốc, vai trò "Kế toán", chức danh và hậu tố email cố định.
   - Gỡ bộ Nội thất An Gia (`seed-noi-that.js`, `seed-datasets/`, `npm run seed:noi-that`).

5. **Lỗi tìm ra khi chạy thật bản demo, đã sửa.**
   - Tên vai trò có dấu ("Kế toán") trong header `x-roles` làm Gateway sập (`ERR_INVALID_CHAR`). Nay Gateway mã
     hoá từng tên bằng `encodeURIComponent`, `InternalAuthGuard` và ml-service giải mã lại.
   - Nhân viên demo vừa mời có ngày vào làm là hôm nay nên không có chấm công. `seed-attendance.js` nay lùi ngày
     vào làm của tổ chức demo về 01/09/2026, cả ở IAM lẫn HRM.
   - Spec gateway của messaging-service thiếu `dataScope`/`departmentIds`, nên build image thất bại.
   - 09/12/2026, rà cùng loại lỗi: email có ký tự ngoài ASCII trong header `x-user-email` cũng làm Gateway sập. Gateway nay mã hoá phần ngoài ASCII và cả dấu `%`, `InternalAuthGuard` giải mã lại. Header `Content-Disposition` của tài liệu đã đúng RFC 5987 từ trước. Typecheck sạch cả 12 workspace.

Kiểm thử đơn vị:

| Phần | Kết quả |
| --- | --- |
| iam | 162 |
| project-task | 79 |
| crm | 56 |
| hrm | 391 |
| document | 240 |
| notification | 107 |
| analytics | 213 |
| ml-service (unit) | 25 |
| web (tsc, eslint) | sạch |
| web (vitest) | 220/220 |
| mobile (flutter analyze) | sạch |

## 10/12/2026 — Lương, hợp đồng lao động và nghỉ việc

Chi tiết: `Technical_Spec.md` §33.

1. **Module lương trong `hrm-service`**, không thêm service hay cơ sở dữ liệu.
   - Thành phần lương là công thức kiểu Excel trên biến có sẵn; bộ phân tích tự viết, không `eval`, tính theo thứ tự
     phụ thuộc và chặn vòng lặp.
   - Tham số pháp lý (lương tối thiểu vùng, mức tham chiếu, tỷ lệ bảo hiểm, giảm trừ gia cảnh, biểu thuế 7 bậc và 5
     bậc) lưu theo mốc hiệu lực, kế toán sửa được.
   - Kỳ lương theo tháng cần kỳ công đã khoá; khoá kỳ lương gửi phiếu cho nhân viên. Kỳ công đã có kỳ lương thì không
     mở khoá được.
2. **Hợp đồng lao động**: bốn loại có ràng buộc thời hạn, phụ lục (gia hạn một lần), chấm dứt, bản PDF ở Tài liệu, nhắc
   hạn trước 30 ngày lúc 8:00 hằng ngày.
3. **Nghỉ việc**: nộp đơn có tính thời hạn báo trước, duyệt hoặc từ chối, danh mục bàn giao, chốt lương cuối có gợi ý
   trợ cấp thôi việc và tiền phép chưa nghỉ, hoàn tất thì chấm dứt hợp đồng.
4. **Quyền và thông báo**: 5 quyền mới; IAM tự gán quyền mới cho vai trò hệ thống của tổ chức đã có. Bốn sự kiện mới
   có thông báo. Gateway thêm `/payroll`, `/contracts`, `/offboarding`.
5. **Web**: ba trang dưới `/payroll`, nhóm quyền mới ở trang Vai trò & quyền, bản dịch vi/en/ja cho giao diện và mã lỗi.
6. **Seed demo**: vai trò Kế toán có quyền lương và hợp đồng (seed chạy lại trên DB cũ cũng cập nhật quyền), 13 nhân
   viên có hợp đồng, một hợp đồng hết hạn 31/12/2026 để minh hoạ nhắc hạn.

Kiểm thử:

| Phần | Kết quả |
| --- | --- |
| hrm (toàn bộ) | 424/424, gồm test mới cho công thức, bộ tính phiếu lương với số tính tay, ràng buộc hợp đồng, luồng kỳ lương và nghỉ việc |
| iam (`permissions-seeder.service.spec`) | 4/4 |
| notification (`event-notification-builder.spec`) | 28/28 |
| web (tsc, eslint, kiểm tra chuỗi tiếng Việt cứng) | sạch |
| web (vitest) | 220/220 |

Chưa chạy thử trên Docker; mobile chưa có màn phiếu lương.

## 10/12/2026 (tiếp) — Một hệ quản trị CSDL: gộp PostgreSQL, bỏ MongoDB và Redis

Chi tiết: `Technical_Spec.md` §34. Lý do: mục tiêu nay là để máy khách chạy ổn định, thống nhất, không còn là minh hoạ
nhiều loại CSDL.

1. **Một server PostgreSQL** (image TimescaleDB ghim digest) thay 8 container Postgres, TimescaleDB và MongoDB. Mỗi
   service vẫn có database và role riêng, tạo bằng `infra/postgres-init/10-create-databases.sh`; role này không kết
   nối được database của service khác. Biến mới `POSTGRES_SUPERUSER*`, `POSTGRES_NOTIFICATION_*`; bỏ `MONGO_*`,
   `REDIS_PASSWORD`.
2. **Bỏ Redis.**
   - Thu hồi tài khoản: bảng `revoked_users` của IAM, ghi cùng giao dịch. Gateway và 3 server WebSocket giữ bản sao,
     làm mới 5 giây một lần qua endpoint nội bộ.
   - Đếm đăng nhập sai: bảng `login_attempts`.
   - Rate-limit Gateway và bộ đệm analytics: trong bộ nhớ.
   - Blacklist refresh token: bỏ, vì bản ghi refresh token đã bị xoá khi thu hồi.
3. **Notification-service sang PostgreSQL** (TypeORM), giữ nguyên API; id thông báo nay là UUID.
4. **Script, CDC, CI:**
   - sao lưu/khôi phục qua một container, giữ tên tệp cũ;
   - `mock-data` ánh xạ tên container cũ;
   - CDC chỉ cấp quyền REPLICATION khi bật;
   - cổng 5433 cho ml-service và CI;
   - `seed.js` thử lại GET khi kết nối bị reset.
5. **Chạy thật trên Docker:**
   - 16 container healthy; lớp CSDL dùng 131–170 MiB RAM (trước khoảng 650 MiB);
   - 18/18 kiểm tra qua Gateway đạt: thông báo, thu hồi tài khoản sau 3,7 giây, khoá đăng nhập sai, analytics, kỳ lương
     11/2026 với 13 phiếu;
   - sao lưu đủ 10 database; bật/tắt CDC thành công.
6. Dữ liệu cũ không tự chuyển: hệ thống mới khởi tạo trống, bản demo cần seed lại. Volume cũ của 11 container CSDL vẫn
   còn trên máy.

Kiểm thử đơn vị:

| Phần | Kết quả |
| --- | --- |
| common-guard | 49 |
| iam | 160 |
| gateway | 58 |
| messaging | 39 |
| analytics | 207 |
| notification | 90 |
| project-task (dự án) | 34 |
| typecheck 6 service đã sửa, eslint | sạch, 0 lỗi |

## 10/12/2026 (tiếp) — Kế toán: sổ kép TT133, hoá đơn, ngân hàng, chứng từ tự sinh

Chi tiết: `Technical_Spec.md` §35. Phạm vi theo quyết định của chủ dự án: ghi sổ kép đầy đủ kèm báo cáo tài chính và
khoá sổ; hoá đơn chỉ cần PDF; chứng từ tự sinh từ CRM, Kho, Lương và đối chiếu sao kê, tách riêng khỏi số liệu nhập tay.

1. **Service mới `accounting-service`** (cổng 3011, database `accounting_db`), Gateway chuyển `/api/v1/accounting/*`.
   `postgres-provision` chạy lại script tạo database ở mỗi lần `up`, nên service mới có database ngay trên volume cũ.
2. **Sổ kép:** hệ thống tài khoản TT133 nạp sẵn và sửa được; chứng từ dạng định khoản Nợ/Có; số chứng từ cấp khi ghi
   sổ; khoá sổ theo tháng kết chuyển về 911 và 4212; số dư đầu kỳ.
3. **Sổ sách, báo cáo:** nhật ký chung, sổ cái, công nợ, cân đối tài khoản, B01a-DNN, B02-DNN (mẫu báo cáo là dữ liệu).
4. **Hoá đơn GTGT** nhiều thuế suất, phát hành tự ghi sổ, thu tiền, tuổi nợ, in PDF ở trình duyệt.
5. **Ngân hàng:** nhập sao kê CSV, chống trùng, tự đối chiếu, lập báo có/báo nợ từ dòng chưa khớp.
6. **Chứng từ tự sinh qua Kafka**, chỉ ở dạng nháp và nằm ở thẻ "Tự động" riêng: khách hàng CRM thành đối tượng công
   nợ, deal WON và giao dịch Kho thành hoá đơn nháp, khoá kỳ lương thành chứng từ hạch toán lương (sự kiện mới
   `payroll.run_locked`). Producer CRM và Kho bổ sung trường `title`, `value`, `productName`.
7. **Phân quyền:** `accounting:view`, `accounting:manage`, `accounting:close`; vai trò "Kế toán" trong seed được cấp cả
   ba, seed thêm thông tin doanh nghiệp, tài khoản ngân hàng và số dư đầu kỳ.
8. **Web:** 6 trang (Chứng từ, Hoá đơn, Ngân hàng, Sổ sách & Báo cáo, Kỳ kế toán, Danh mục), đủ 3 ngôn ngữ.
9. **Chạy thật trên Docker:** 30/30 kiểm tra qua Gateway đạt (số dư đầu kỳ, chứng từ, hoá đơn và thu tiền, sao kê,
   3 luồng tự sinh, báo cáo cân, khoá sổ đúng thứ tự và chặn ghi vào kỳ đã khoá); 6 trang web hiển thị không lỗi.

Kiểm thử đơn vị:

| Phần | Kết quả |
| --- | --- |
| accounting-service | 17 |
| gateway (proxy) | 43 |
| hrm, crm, inventory (producer đã sửa) | đạt |
| web vitest | 220 |
| typecheck, eslint, kiểm tra chuỗi tiếng Việt cứng | sạch |

## 10/12/2026 (tiếp) — Bỏ tiếng Nhật khỏi giao diện web

Khách hàng mục tiêu là doanh nghiệp trong nước, nên giao diện chỉ giữ Tiếng Việt (mặc định) và English.

1. Xoá `apps/web/src/i18n/locales/ja/` (18 tệp); `SUPPORTED_LANGUAGES` còn `vi`, `en`; bỏ nhãn "日本語" và locale
   `ja-JP` khi định dạng ngày giờ.
2. Người dùng từng chọn tiếng Nhật: ngôn ngữ lưu trong trình duyệt không còn hỗ trợ thì tự về tiếng Việt (đã thử trên
   image web mới).
3. Kiểm thử nhãn quyền chỉ còn chạy cho `vi`, `en`. Web vitest 219/219, typecheck sạch.
4. Cập nhật `Technical_Spec.md` §18, README, `General_idea.md`, `ECAP_Mobile.md`, `Tài liệu hệ thống ECAP.md`.

## 10/12/2026 (tiếp) — Chương 6, phần 1: ngày nghỉ việc, báo người duyệt, đơn đã huỷ, trần làm thêm

Chi tiết: `Technical_Spec.md` §36.1. Chủ dự án chọn làm đủ các hạn chế nghiệp vụ ở Chương 6 (1c), bật/tắt module qua
`.env` có tắt luôn container (2b).

1. Bảng công không đánh "Vắng" sau ngày làm việc cuối của đơn nghỉ việc đã duyệt.
2. Trưởng phòng gần nhất (theo cây phòng ban) nhận thông báo khi có đơn nghỉ, đăng ký làm thêm, giải trình công mới hoặc
   đơn nghỉ bị huỷ; IAM phát `parentId` của phòng ban.
3. Đơn nghỉ có trạng thái "Đã hủy" riêng; huỷ được cả đơn đã duyệt chưa tới ngày nghỉ (web, mobile).
4. Trần làm thêm theo tháng và năm do doanh nghiệp đặt, trong giới hạn luật.
5. Kiểm thử: hrm 431, notification 94, IAM 11, web 219, mobile 27; chạy thật trên Docker đều đạt.

## 11/12/2026 — Chương 6, phần 2–3: nghỉ nửa ngày; nhiều quy trình bán hàng

Chi tiết: `Technical_Spec.md` §36.2, §36.3. Chủ dự án chọn nghỉ nửa ngày kiểu b (sáng/chiều, và nửa ngày ở ngày đầu/cuối của
đơn nhiều ngày) và quy trình bán hàng kiểu c (nhiều quy trình bật/tắt được, xác suất chốt cho dự báo).

1. Nghỉ nửa ngày: đếm phép bước 0,5, xét trùng theo buổi, bảng công chia buổi, đi muộn/về sớm theo buổi đi làm; web và mobile.
2. Quy trình bán hàng tự cấu hình: bảng `sales_pipelines`, `pipeline_stages`; deal cũ tự gắn vào quy trình "Bán hàng"; quyền
   `pipeline:manage`; dự báo doanh thu theo xác suất; trang "Quy trình bán hàng" và Kanban theo quy trình.
3. Kiểm thử: hrm 445, notification 99, crm 66, web 219, mobile 27; chạy thật nghỉ nửa ngày 8/8, quy trình bán hàng 18/18.

## 11/12/2026 (tiếp) — Chương 6, phần 4–5: thùng rác; nhiều lịch làm việc và xếp ca

Chi tiết: `Technical_Spec.md` §36.4, §36.5. Chủ dự án chọn thùng rác kiểu c (mọi thứ xoá được đều vào thùng rác, phân loại và
khôi phục trước khi xoá hẳn) và lịch/ca kiểu b (nhiều lịch, ca, bảng xếp ca theo ngày; không xoay ca tự động).

1. Thùng rác dùng chung trong `@app/common-guard`, áp dụng cho 7 service; quyền mới `trash:manage`; tự xoá hẳn sau
   `TRASH_RETENTION_DAYS` ngày; trang "Thùng rác" trên web.
2. Nhiều lịch làm việc gán theo phòng ban (phòng con kế thừa) hoặc từng người; danh mục ca (có ca qua đêm); bảng xếp ca theo
   ngày; bảng công, bảng lương, nghỉ phép, nghỉ việc tính theo lịch của từng người; chấm công ngày lễ khi được xếp ca. Web có
   cửa sổ quản lý lịch/ca và tab "Xếp ca"; mobile hiện ca hôm nay.
3. Sửa kèm: hrm không khởi động được vì `PayrollModule` chưa xuất `PayrollSettingsService` (thùng rác lương cần); IAM phát lại
   cây phòng ban lúc khởi động (trước đây phòng ban tạo trước 10/12/2026 không có phòng cha ở các service khác).
4. Kiểm thử: hrm 458, IAM 162, crm 66, project-task 79, document 240, inventory 41, kế toán 17, analytics 207, gateway 43,
   web 221; chạy thật thùng rác 14/14, lịch/ca 18/18.

## 11/12/2026 (tiếp) — Phân tích chạy nền, nhiều nhà cung cấp AI, nhúng cục bộ, bật/tắt module

Chi tiết: `Technical_Spec.md` §36.6, §36.7, §14; `README.md` các mục "Phân tích dữ liệu và khoá AI", "Bật/tắt module",
"Hạn chế và cảnh báo". Chủ dự án chọn AI kiểu 1b (thống kê và mô hình tự huấn luyện, Ollama chỉ ghi ở README), 2b (nhiều
khoá, tự chuyển khi lỗi), 3a (model nhúng cục bộ, đặt trong `ml-service` vì đỡ tốn RAM nhất) và bật/tắt module kiểu 2b.

1. Trang Phân tích bỏ nút "Tạo nhận xét AI" và "Quét bất thường". `ml-service` đọc thêm sự kiện CRM và Kho, tự huấn
   luyện dự báo doanh thu, xác suất thắng deal, việc trễ hạn và nhân viên bất thường, phát qua topic `ml.events`;
   `analytics-service` dựng lại nhận xét theo phạm vi, phục vụ `GET /analytics/live-analysis` và báo trang đang mở qua
   WebSocket. `crm-service` phát thêm `deal.updated`.
2. Nhận xét và chat bot gọi Claude, Gemini, Groq, ChatGPT theo `LLM_PROVIDER_ORDER`, tự chuyển nhà kế tiếp khi lỗi. Dự án
   không kèm khoá AI; không có khoá thì nhận xét theo quy tắc vẫn chạy, chỉ chat bot tắt.
3. RAG dùng `multilingual-e5-small` (int8) chạy trong `ml-service` thay Gemini embedding; `document-service` gọi
   `POST /api/v1/internal/embeddings` (ngoại lệ duy nhất của quy ước chỉ dùng Kafka); ngưỡng liên quan 0,85; đổi model thì
   tự lập chỉ mục lại.
4. Bật/tắt module qua `ECAP_MODULES` và compose profiles: Gateway trả 503 `GATEWAY_MODULE_DISABLED` và có
   `GET /api/v1/modules`; web ẩn menu, trang (`ModuleGate`), nhóm quyền, thẻ Phân tích; chat bot bỏ tool HRM; seed demo bỏ
   qua module tắt.
5. Sửa kèm: nginx của web phân giải lại tên `gateway` (trước đây trả 502 sau khi Gateway được tạo lại); comment thời gian
   chờ của chat bot ghi sai mức.
6. Lỗi thật tìm ra khi dọn dữ liệu thử: xoá trực tiếp deal, khách hàng, dự án, công việc phát `deal.deleted`,
   `customer.deleted`, `project.deleted`, `task.deleted` thiếu id, vì payload dựng sau `manager.remove()` (TypeORM đặt khoá
   chính của entity về `undefined`). Hệ quả: ml-service vẫn tính deal đã xoá vào dự báo, Phân tích không biết dự án nào
   đã xoá. Sửa: dùng `id` của tham số hàm; test của 4 service giả lập đúng hành vi này. Đã sửa tay 3 deal trong `ml_db`
   và 2 dòng `project.deleted` trong `analytics_db` bị lệch do lỗi. Chạy thật: cả 6 sự kiện mang đúng id, ml-service đánh
   dấu deal đã xoá.
7. Tài liệu: dự án chuyển thành dự án cá nhân, không còn buổi bảo vệ. README thêm mục "Hạn chế và cảnh báo" gom mọi hạn chế
   còn đúng (kiểm lại với mã nguồn); `Technical_Spec.md` §14 viết lại theo hiện trạng, §4.7, §19.3, §19.4, §23 trỏ sang
   thiết kế mới; `Upgrade.md` đánh dấu Layer 4 đã làm.
8. Kiểm thử: gateway 60, common-dto 3, chat bot 49, web 223, CRM 43 và project-task 48 (các tệp có sửa); tsc sạch. Chạy thật: đủ 5 module mọi API 200; tắt `crm` và
   `inventory`, rồi tắt `hrm`, giao diện và API phản ứng đúng, không lỗi 5xx trên giao diện; Gateway tạo lại thì web nối lại
   sau khoảng 4 giây.

## 11/12/2026 (tiếp) — Sơ đồ ERD sinh lại từ schema; báo cáo đổi tên thành ECAP-System-Profile

1. Sơ đồ ERD (`Doc/Báo cáo tốt nghiệp/Sơ đồ ERD/`) sinh lại từ schema đang chạy và đối chiếu với 85 entity TypeORM cùng
   DDL viết tay của Phân tích và ml-service: 11 cơ sở dữ liệu, 115 bảng, 1.033 cột, 30 khoá ngoại. Thêm `11-accounting`;
   đủ 12 tệp Markdown và 12 PNG; README và sơ đồ tổng quan cập nhật theo.
2. Báo cáo LaTeX đổi tên `GraduationReport` thành `ECAP-System-Profile` (PDF 125 trang) và bỏ khung đồ án tốt nghiệp;
   phần đóng góp của nhóm chuyển thành đoạn "Quá trình phát triển" ở chương 1. Nội dung viết lại theo hiện trạng:
   - kiến trúc 10 service nghiệp vụ, 17 container, không còn MongoDB và Redis; Kế toán trong sơ đồ kiến trúc, sơ đồ gói,
     sơ đồ thực thể và bảng service; topic `ml.events`;
   - bảng cơ sở dữ liệu theo số đếm mục 1, thêm sơ đồ ERD tổng quan và sơ đồ IAM mới;
   - mục mới "Thiết kế lương và kế toán" (luồng kỳ lương, bảng chứng từ nháp tự sinh, bật/tắt module) và giải pháp
     "Chứng từ kế toán nháp tự sinh từ sự kiện nghiệp vụ" ở chương 5;
   - thuật toán: nhúng E5 với ngưỡng 0,85, hồi quy Ridge và logistic, thuế thu nhập cá nhân luỹ tiến từng phần, công
     thức ngày công có nửa ngày và xếp ca, giới hạn tốc độ trong bộ nhớ;
   - phạm vi dữ liệu theo vai trò, 62 quyền và 4 vai trò; tài khoản demo Giám đốc, Kế toán; bỏ dòng An Gia;
   - số liệu kiểm thử, bảng tiêu chí, so sánh sản phẩm (thêm dòng Kế toán), hạn chế và hướng phát triển ở chương 6.
3. Lệch tìm ra khi đối chiếu với mã nguồn và đã sửa trong báo cáo: nghỉ nửa ngày, nhiều lịch làm việc, ca và xếp ca,
   nhiều quy trình bán hàng, thùng rác đã có nhưng báo cáo còn ghi chưa làm; bộ dữ liệu Nội thất An Gia đã gỡ từ 08/12/2026.
4. Trình bày báo cáo: sửa chồng hình ở biểu đồ use case, BFD (ô 1.6 bị che), sơ đồ gói và sơ đồ thực thể; cột bảng căn
   trái; khoảng trống dồn về cuối trang thay vì giãn giữa trang.
5. Đồng bộ tài liệu khác: `Tài liệu hệ thống ECAP.md` và bản PDF (62 quyền, 4 vai trò, 1.891 kiểm thử, 19 tệp ngôn ngữ,
   219 mã lỗi, 286 đoạn từ 12 tệp, một doanh nghiệp demo, CI 13 image, dòng Kế toán khi so sánh sản phẩm);
   `Mock_data.md` (62 và 47 quyền, thêm tài khoản Giám đốc); `README.md` (di động chưa có màn hình lương).
6. Kiểm thử chạy lại ngày 11/12/2026: Jest 1.587 (143 tệp), Vitest 223 (43 tệp), pytest 81, tổng 1.891, đều đạt.

## 11/12/2026 (tiếp) — Sửa CI đỏ: bổ sung kiểm thử Kế toán, CRM, common-guard

CI trên `main` (commit a465d16) dừng ở bước kiểm thử vì ba workspace dưới ngưỡng độ phủ: accounting-service (18,7 % câu lệnh,
ngưỡng 45 %), crm-service (52,1 % nhánh, ngưỡng 55 %) và common-guard (thùng rác và PermissionsGuard chưa có kiểm thử). Không hạ
ngưỡng mà viết thêm kiểm thử:

1. accounting-service: 17 → 197 kiểm thử (14 tệp), độ phủ câu lệnh/nhánh/hàm/dòng 91/90/90/93 %. Kiểm thử service chứng từ,
   danh mục, hoá đơn, kỳ kế toán, ngân hàng, báo cáo, chứng từ tự động, consumer Kafka, thùng rác và mọi controller; CSDL giả
   lập trong `src/testing/fakes.ts` (không tính độ phủ, không vào bản build).
2. crm-service: 68 → 83 kiểm thử, quy trình bán hàng đủ nhánh; độ phủ 64/71/65/64 %.
3. common-guard: 49 → 69 kiểm thử (thùng rác, PermissionsGuard, decorator); độ phủ 91/82/94/92 %.
4. Script `typecheck` ở gốc thêm accounting-service (trước đây bị sót).
5. Tổng kiểm thử: Jest 1.802 (155 tệp), Vitest 223, pytest 81, tổng 2.106, đều đạt. Cập nhật số liệu trong báo cáo
   ECAP-System-Profile (tóm tắt, bảng 4.13, chương 5, chương 6) và `Tài liệu hệ thống ECAP.md`/PDF.

## Lịch sử cập nhật của từng tài liệu (gộp ngày 10/12/2026)

Từ 10/12/2026 mọi lịch sử cập nhật chỉ ghi ở file này. Các mục "Lịch sử thay đổi" từng nằm cuối mỗi tài liệu được
chuyển nguyên văn về đây.

### `Technical_Spec.md`

- **18/07/2026** — Khởi tạo tài liệu `Technical_Spec.md`: xác định kiến trúc tổng thể, tech stack, chi tiết 6 service MVP, event-driven design (Outbox + Kafka), schema DB tổng quan, AuthN/AuthZ, quy ước API, hạ tầng Docker, bảo mật, kiểm thử, CI/CD, NFR, cấu trúc repo và giới hạn/hướng phát triển.
- **21/07/2026** — Cập nhật sau đợt code review toàn diện (vai trò giảng viên phản biện) trên bản build MVP hoàn chỉnh:
  - §3.3: bổ sung entity `TaskStatusHistory`, event `task.deleted`/`project.deleted`.
  - §3.4: bucket MinIO chuyển sang **private** (bỏ anonymous download); làm rõ `FileShare` trong MVP chỉ mang tính hiển thị, không phải access-control.
  - §3.5: bổ sung trường `eventId` (unique) vào schema `notifications` để đảm bảo idempotency, khớp với yêu cầu ở §4.1.
  - §4.1: mở rộng yêu cầu idempotent-by-`eventId` cho mọi consumer (không chỉ Analytics).
  - §4.4: sửa mô tả rollup — dùng `add_continuous_aggregate_policy` nội tại của TimescaleDB thay vì cron job tầng ứng dụng (khớp với thiết kế thực tế, bền hơn qua restart).
  - §5: ghi chú `Project`/`Task` không có `departmentId` — KPI theo phòng ban ngoài phạm vi MVP.
  - §6: bổ sung xác thực nội bộ Gateway→Service bằng `x-internal-secret`, cơ chế thu hồi access token qua Redis khi deactivate, refresh token chuyển sang httpOnly cookie, và yêu cầu RBAC guard phải áp dụng cho cả endpoint GET.
  - §8: sửa quy tắc mạng — chỉ `web`/`gateway` expose port nghiệp vụ ra host; 5 service nghiệp vụ còn lại chỉ giao tiếp qua `internal-net`.
  - §14: bổ sung 4 giới hạn đã biết phát hiện qua review (KPI phòng ban, FileShare hiển thị-only, MinIO orphan cleanup, Kafka DLQ).
  - Chi tiết đầy đủ của đợt review (danh sách lỗi theo mức độ nghiêm trọng, file:line, kịch bản tái hiện) được lưu trong lịch sử làm việc giữa sinh viên và trợ lý AI ngày 21/07/2026; không tạo file riêng để tránh trùng lặp nội dung với tài liệu này.
  - **Bổ sung sau khi rebuild và kiểm thử toàn bộ stack (cùng ngày 21/07/2026):** phát hiện thêm 2 lỗi không nằm trong danh sách review ban đầu (do chỉ lộ ra khi chạy thật, không thấy được qua đọc code) — đã sửa luôn: (1) Document Service dùng chung một endpoint MinIO cho cả thao tác nội bộ (`minio:9000`) lẫn ký presigned download URL, khiến link tải file không thể phân giải được từ trình duyệt thật; tách riêng biến môi trường `MINIO_PUBLIC_ENDPOINT`/`MINIO_PUBLIC_PORT` (mặc định `localhost:9010`, khớp cổng host đã map) chỉ dùng để ký URL tải xuống. (2) Healthcheck của container `web` (`wget http://localhost:80/`) bị phân giải nhầm sang `::1` (IPv6) trong khi Nginx chỉ lắng nghe IPv4, gây báo "unhealthy" giả dù ứng dụng hoạt động bình thường; sửa bằng cách trỏ thẳng `127.0.0.1` thay vì `localhost`.
- **22/07/2026** — Sửa 4 lỗi phát hiện qua kiểm thử thật của người dùng trên bản build đã rebuild (không phải lỗi thiết kế, không đổi hành vi đã đặc tả — chỉ ghi nhận lại để có dấu vết sửa lỗi):
  - `packages/common-dto` `PaginationQueryDto.limit`: nâng trần `@Max(100)` → `@Max(500)` — nhiều màn hình frontend (danh sách dự án/nhân viên/công việc/thư mục/tệp, picker chọn người phụ trách) chủ động gọi `limit=200`/`500` để lấy toàn bộ dữ liệu 1 lần (quy mô SME ~10-200 nhân sự, xem General_idea.md §7); trần cũ khiến các request này bị từ chối ngay với `400 Bad Request` trước khi chạm tới tầng nghiệp vụ.
  - IAM `GET /roles`: bổ sung field `permissionKeys: string[]` (suy ra từ quan hệ `permissions`) vào response — trước đó chỉ trả về `permissions: Permission[]`, không khớp với field frontend đọc để vẽ ma trận Vai trò & Phân quyền (Wireframe.md §8), gây `TypeError` sập toàn bộ trang khi vào mục Quản trị > Vai trò.
  - Notification Service: bật `toJSON.virtuals` cho Mongoose schema để response có field `id` (không chỉ `_id`) — thiếu field này khiến "đánh dấu đã đọc" cho từng thông báo riêng lẻ luôn gọi API với `id=undefined` (trong khi "đánh dấu tất cả đã đọc" không cần id nên vẫn hoạt động bình thường).
  - Frontend `fetchFolders()`: sửa giả định sai về hình dạng response của `GET /folders` (endpoint này trả về mảng thô, không bọc trong `{data, meta}` như các endpoint có phân trang khác) — dùng lại tiện ích `unwrapList()` đã có sẵn trong codebase thay vì giả định cứng.
- **22/07/2026 (bổ sung)** — Sau khi rebuild với 4 bản sửa ở trên, trang Tài liệu vẫn không hiển thị thư mục/tệp. Kiểm thử trực tiếp qua API (curl qua Gateway, mô phỏng lại đúng logic frontend bằng script Node độc lập) xác nhận API trả dữ liệu đúng, nhưng lộ ra 2 lỗi *lệch hợp đồng field name* giữa Document Service và frontend — tồn tại từ trước, không liên quan tới 4 lỗi đã sửa cùng ngày, chỉ vô tình chưa bị phát hiện vì dữ liệu mẫu ban đầu toàn nằm ở cấp gốc (`parentFolderId: null`):
  - Thư mục: backend dùng field `parentFolderId`, frontend (kiểu `Folder`, `DocumentsPage.tsx`, `NewFolderModal.tsx`) đọc/ghi field `parentId` — khiến cây thư mục con và breadcrumb không bao giờ khớp (`f.parentId` luôn `undefined`), và tạo thư mục con bên trong một thư mục khác luôn bị đẩy nhầm ra cấp gốc do body `POST /folders` thiếu field `parentFolderId` mà DTO backend yêu cầu.
  - Tệp: backend dùng `fileName`/`sizeBytes`/`currentVersion`, frontend (kiểu `FileItem`) đọc `name`/`size`/`version` — khiến bảng tệp hiển thị tên rỗng, kích thước rỗng, luôn "v1".
  - Sửa bằng cách thêm lớp chuẩn hoá (`mapFolder`/`mapFile`/`mapFileVersion`) trong `apps/web/src/features/documents/api.ts` — quy ước response thô của backend về đúng model frontend đã dùng ở các component (`FolderGrid`, `FileTable`, `VersionHistoryModal`...), không đổi field name ở tầng backend (đã đúng theo entity `Folder.parentFolderId`/`FileMeta.fileName` từ đầu) để tránh phá vỡ các consumer nội bộ khác.
  - Phát hiện thêm (không phải nguyên nhân của lỗi trên, nhưng cùng đợt rà soát): 4/5 service nghiệp vụ nội bộ (Document, Notification, Project & Task, Analytics) gọi `app.enableCors()` không tham số → mặc định phát `Access-Control-Allow-Origin: *`; header này bị `http-proxy-middleware` của Gateway chuyển tiếp nguyên vẹn, kết hợp với `Access-Control-Allow-Credentials: true` của Gateway thành tổ hợp **vi phạm Fetch/CORS spec** (đã ghi chú ngay trong code `apps/web/src/lib/api-client.ts` rằng không được dùng wildcard cùng credentials) — vô hại với triển khai hiện tại (trình duyệt gọi qua Nginx cùng-origin nên trình duyệt không áp dụng kiểm tra CORS) nhưng sẽ phá vỡ CORS thật khi chạy chế độ dev (Vite, khác origin). Đã gỡ `enableCors()` khỏi 4 service này — chỉ Gateway (đã cấu hình đúng whitelist qua `CORS_ORIGIN`) mới xử lý CORS, đúng nguyên tắc "Gateway là origin duy nhất trình duyệt giao tiếp trực tiếp" đã nêu ở §9.
- **22/07/2026 (bổ sung lần 2)** — Kiểm thử tiếp trên bản build đã sửa, phát hiện 4 vấn đề mới (3 lỗi + 1 yêu cầu bổ sung tính năng, xem Wireframe.md §2/§5/§11 để biết mô tả UI đầy đủ):
  - **Menu tuỳ chọn tệp không hiện gì khi bấm:** nguyên nhân gốc là component dùng chung `Dropdown` (`apps/web/src/components/ui/Dropdown.tsx`) định vị panel bằng `position: absolute` bên trong DOM cha; khi cha là `Table` (component dùng chung ở nhiều trang: `FileTable`, `MembersPage`, `DepartmentsPage`...) có `md:overflow-x-auto`, theo CSS spec việc đặt `overflow-x` khác `visible` ép `overflow-y` tính toán thành `auto` — panel dropdown (nằm ngoài luồng bình thường nên không được tính vào chiều cao phần tử cha) bị chính khung bảng chứa nó cắt mất, dù state vẫn "mở". Sửa bằng cách đưa panel ra ngoài qua React Portal tới `document.body` (cùng kỹ thuật `createPortal` đã dùng ở `Modal.tsx`) và tự tính vị trí bằng `getBoundingClientRect()` của nút kích hoạt — áp dụng chung cho MỌI nơi dùng `Dropdown`, không chỉ riêng bảng tệp.
  - **Mở và đọc tệp trực tiếp trên web:** trước đó chỉ có 1 hành động "Tải xuống", hành vi mở-hay-tải phụ thuộc "tình cờ" vào `Content-Type` vì presigned URL của MinIO chưa từng đặt `Content-Disposition`. Bổ sung tham số `respHeaders` cho `MinioService.presignedGetObject()` (dùng tham số override chuẩn `response-content-disposition` của S3 GetObject — được đưa vào chữ ký nên không thể giả mạo phía client) và query `?disposition=inline|attachment` trên `GET /files/:id/download` (`files.controller.ts`/`files.service.ts`, hàm dựng header mới `files/utils/content-disposition.util.ts`, có `filename*` theo RFC 5987 cho tên tệp tiếng Việt). Frontend (`FileTable.tsx`) tách 2 hành động rõ ràng: click tên tệp hoặc mục "Xem tệp" → `disposition=inline` (mở tab mới, trình duyệt tự render PDF/ảnh/text); mục "Tải xuống" → `disposition=attachment` (luôn ép hộp thoại Lưu tệp).
  - **Nút Back trình duyệt thoát hẳn khỏi trang Tài liệu thay vì lùi 1 cấp thư mục:** `DocumentsPage.tsx` trước đó giữ `currentFolderId` bằng `useState` nội bộ — mỗi lần vào 1 thư mục chỉ đổi state React, KHÔNG tạo history entry nào, nên nút Back của trình duyệt bỏ qua toàn bộ quá trình "đi sâu vào thư mục" và thoát thẳng ra trang trước đó người dùng đã vào Documents. Sửa bằng cách chuyển `currentFolderId` sang query param `?folderId=` qua `useSearchParams` (react-router-dom v6, `setSearchParams` mặc định PUSH 1 history entry mới) — Back/Forward giờ lùi/tới đúng từng cấp thư mục, đồng thời cho phép chia sẻ link trực tiếp tới 1 thư mục.
  - **Thanh tìm kiếm không hoạt động:** ô tìm kiếm trên Topbar trước đó là `<input>` tĩnh, không `onChange`, có sẵn `title="Tính năng tìm kiếm tổng hợp sẽ sớm ra mắt"` — chưa từng được nối với bất kỳ nguồn dữ liệu nào (khác với ô tìm kiếm trong trang Dự án, vốn đã hoạt động thật qua tham số `search` lọc server-side bằng `ILike`). Xây `useGlobalSearch()` (`apps/web/src/features/search/useGlobalSearch.ts`) tái sử dụng các query "lấy toàn bộ 1 lần" đã có sẵn và đang được cache bởi các trang khác (danh sách dự án/công việc/thành viên, thư mục cấp gốc) — lọc so khớp chuỗi con không phân biệt hoa/thường hoàn toàn ở client, debounce 300ms, không thêm endpoint tìm kiếm mới ở service nào. Giới hạn đã biết: chỉ tìm theo tên thư mục cấp gốc, chưa tìm theo tên tệp/nội dung bên trong thư mục con (Document Service chưa có endpoint liệt kê toàn bộ tệp xuyên thư mục để phục vụ việc này).
  - **Trang Hồ sơ cá nhân (tính năng mới):** trước đó mục "Hồ sơ cá nhân" trong menu user ở Topbar bị khoá cứng (`disabled`) và không có route `/profile` nào tồn tại. Bổ sung `apps/web/src/features/profile/` (route `/profile`), lấy dữ liệu qua `GET /users/:id` (IAM Service — endpoint đã tồn tại sẵn, không yêu cầu quyền quản trị, mọi thành viên tự xem được chính mình) join với `GET /departments` để hiện tên phòng ban. Cố ý **không** thêm field mới ngoài entity `User` hiện có (`fullName`, `email`, `departmentId`, `roles`, `isActive`, `createdAt`) — chưa có avatar ảnh thật/số điện thoại/tiểu sử trong phạm vi MVP; dữ liệu hiển thị là dữ liệu thật của tổ chức demo đã tạo qua `npm run seed`, không phải field bịa đặt. Trang chỉ-đọc — đổi phòng ban/vai trò vẫn thực hiện ở Quản trị > Thành viên (yêu cầu quyền `user:manage`) để tránh trùng lặp logic phân quyền.
- **22/07/2026 (review toàn dự án)** — Thực hiện một đợt walkthrough toàn bộ dự án (vai trò giảng viên phản biện, đúng quy ước ClaudeRule.md mục 6), độc lập với các báo cáo lỗi cụ thể trước đó — 7 hướng rà soát song song (IAM, Project & Task, Document, Notification + Analytics, Gateway + gói dùng chung + hạ tầng, Frontend, và một hướng rà soát xuyên suốt kiến trúc/quy trình làm việc), đối chiếu trực tiếp với mã nguồn hiện tại và toàn bộ `Doc/`. Sau khi trình bày phát hiện, sửa theo đúng thứ tự mức độ nghiêm trọng rồi mới cập nhật tài liệu — mục này ghi lại toàn bộ các lỗi đã sửa (194/194 test qua trên toàn bộ workspace sau khi gộp, không có xung đột giữa các nhóm sửa lỗi chạy song song).

  **Lỗi mức Nghiêm trọng (Critical):**
  - **IAM — Đăng xuất không thực sự thu hồi phiên:** `AuthController.logout()` trước đó đọc refresh token từ `@Body()`, nhưng từ khi refresh token chuyển sang httpOnly cookie (21/07/2026) frontend không còn giữ token thật để gửi trong body — nó gửi 1 chuỗi placeholder không bí mật, khiến `verifyAsync()` luôn thất bại, bị bắt lỗi và coi như "đã đăng xuất" MÀ KHÔNG BAO GIỜ gọi tới `revokeRefreshToken()`. Kết quả: bấm "Đăng xuất" chỉ xoá cookie phía trình duyệt, phiên đăng nhập thật vẫn còn hiệu lực đủ 7 ngày. Sửa: đọc token từ cookie httpOnly giống hệt `refresh()`. Đồng thời sửa luôn 2 vấn đề liên quan lộ ra cùng lúc: cookie refresh token trước đó hardcode `secure: false` (nay suy ra từ `NODE_ENV`), và `/api/v1/auth/logout` chưa nằm trong `PUBLIC_GATEWAY_ROUTES` nên Gateway đòi access token còn hiệu lực trước khi cho qua — đúng lúc người dùng nhiều khả năng muốn đăng xuất nhất (access token 15 phút đã hết hạn) thì bị chặn ngay tại Gateway.
  - **Project & Task — `GET /tasks` không bao giờ trả về người phụ trách:** `TasksService.findAll()` không nạp quan hệ `assignees` (không `eager`), khiến bảng Kanban và modal chi tiết công việc luôn nhận `assignees === undefined`, hiển thị "Chưa có ai được phân công" dù dữ liệu thật đã có — một tính năng cốt lõi của Kanban coi như chưa từng hoạt động ở màn hình danh sách. Sửa bằng 1 truy vấn gộp `TaskAssignee WHERE taskId IN (...)` cho cả trang kết quả (kỹ thuật batch giống `ProjectsService.computeProjectStats()`), thống nhất shape `assignees: { userId }[]` giữa `findAll()` và `findById()` (trước đó 2 endpoint dùng 2 field khác nhau: `assignees`/`assigneeIds`).
  - **Project & Task — Tên người viết bình luận không bao giờ hiển thị:** entity trả về field `authorUserId`, frontend đọc `authorId` — cùng dạng lỗi lệch tên field đã gặp ở Document Service (`parentFolderId`/`fileName`) nhưng chưa được rà soát lại ở service khác sau lần sửa đầu tiên. Sửa bằng cách thêm field `authorId` (alias của `authorUserId`) vào response, giữ nguyên tên cột/entity nội bộ.

  **Lỗi mức Nghiêm trọng vừa (Major) — theo service:**
  - **IAM:** race condition khi rotate refresh token (2 request đồng thời cùng 1 token có thể cùng thành công) — sửa bằng `DELETE ... RETURNING`/kiểm tra `affected` nguyên tử; kênh timing side-channel ở đăng nhập (email không tồn tại phản hồi nhanh hơn sai mật khẩu) — sửa bằng `bcrypt.compare` giả định trên nhánh không tìm thấy user; thiếu guard `RequirePermissions` trên `GET /roles`/`GET /roles/permissions` — đã thêm `ROLE_MANAGE`; `departmentId` khi mời/sửa người dùng không được xác minh thuộc đúng `organizationId` (khác với `roleIds` đã kiểm) — đã thêm kiểm tra; không có rào chắn tự-vô-hiệu-hoá tài khoản của chính mình và không có đường quay lại (`reactivate`) cho tài khoản đã bị vô hiệu hoá — đã thêm cả hai, kèm nút "Kích hoạt lại" mới ở Quản trị > Thành viên (`MembersPage.tsx`) để tính năng backend thực sự dùng được từ giao diện; `RolesService.updateRolePermissions` trả 500 thay vì 404 khi `roleId` sai — sửa; đăng ký email trùng do race hiếm gặp trả 500 thay vì 409 — sửa bằng bắt mã lỗi Postgres `23505`. Riêng `GET /users` (danh sách) và `GET /departments` **cố ý** không gắn permission quản trị sau khi xác nhận qua rà soát frontend rằng cả hai đang phục vụ nhiều màn hình không-phải-quản-trị cho MỌI nhân viên (xem §6 để biết lý do đầy đủ) — đây là điểm lệch có ghi chú rõ so với đề xuất ban đầu của đợt review, không phải bỏ sót.
  - **Project & Task:** `ProjectsService.complete()`/`remove()` và `TasksService.remove()` có race condition đọc-rồi-ghi không khoá, có thể ghi trùng Outbox event khi 2 request đồng thời — sửa bằng khoá `pessimistic_write` + tái kiểm tra trạng thái sau khi khoá (đúng mẫu đã có sẵn ở `TasksService.updateStatus()`); xoá Project không phát `task.deleted` cho các Task bị xoá cascade theo (dù đây chính là lý do event này được thêm ngày 21/07/2026) — đã sửa, phát 1 event `task.deleted` cho mỗi Task bị cascade; `GET /projects/:id` thiếu `completionRate`/`memberCount` so với `GET /projects` — đã thống nhất. Bổ sung thêm (đánh giá là hoàn thiện tính năng dở dang, không phải lỗi độc lập): endpoint `POST /projects/:id/archive` (trạng thái `ARCHIVED` trước đó không route nào có thể đạt tới dù frontend đã có bộ lọc cho nó) và cột `dueDate` trên `Project` (trước đó bị `ValidationPipe({whitelist:true})` âm thầm loại bỏ dù frontend đã thu thập và hiển thị).
  - **Document Service:** tên file gốc từ client không được làm sạch trước khi ghép vào object key MinIO/header `Content-Disposition` — thêm `sanitize-filename.util.ts` (loại bỏ `/`, `\`, chuỗi `..`, ký tự điều khiển, giới hạn độ dài, áp dụng nhất quán cho cả object key lẫn `FileMeta.fileName` lưu DB); race condition ở `uploadNewVersion` (đọc `currentVersion` không khoá, 2 lần tải phiên bản mới đồng thời có thể ghi đè cùng 1 object MinIO và trùng `versionNumber`) — sửa bằng khoá `pessimistic_write` trong transaction + ràng buộc `UNIQUE(fileId, versionNumber)`; `GET /folders` thiếu guard `DOCUMENT_VIEW` — đã thêm; MIME-type chỉ tin `Content-Type` client khai báo — đã bổ sung đối chiếu magic-byte thật của nội dung (xem §9); `folderId`/`parentFolderId` query param chưa validate UUID (lỗi 500 thay vì 400 với giá trị rác) — đã bọc DTO; hoàn thiện RFC 5987 cho `filename*=UTF-8''...` (thiếu mã hoá `! * ' ( )`) và ASCII fallback (thiếu strip `\`).
  - **Analytics + Notification:** cả 2 event `task.deleted`/`project.deleted` (thêm 21/07/2026 với mục đích rõ ràng "để Analytics không đếm nhầm entity đã xoá cứng") **chưa từng được Analytics Service tiêu thụ** — task/project đã xoá vẫn bị đếm vĩnh viễn trong KPI; đã sửa ở tầng câu truy vấn (`NOT EXISTS` với event xoá) cho 3/4 endpoint KPI, còn 1 giới hạn đã biết ghi lại ở §14; cả 2 consumer (Kafka) trước đó không phân biệt được lỗi vĩnh viễn (payload sai định dạng) với lỗi tạm thời (DB down) — một message hỏng có thể làm kẹt cả partition mãi mãi, trái với hành vi §14 đã mô tả — đã thêm bước validate envelope + phân loại mã lỗi Mongo/Postgres cụ thể để log-và-bỏ-qua thay vì retry vô hạn; WebSocket real-time của Analytics phát trùng khi nhận event đã xử lý (Notification Service đã tránh được điều này, Analytics thì chưa) — sửa bằng `RETURNING` để biết chắc có dòng mới thật sự được ghi trước khi phát; cache Redis của `/analytics/summary` không có xử lý lỗi kết nối (biến 1 tối ưu cache thành phụ thuộc cứng) — đã bọc try/catch, lỗi thì tính lại từ TimescaleDB; `notification-service` thiếu đăng ký `PermissionsGuard` so với 4 service còn lại (vô hại hiện tại, chỉ là scaffolding lệch) — đã đồng bộ.
  - **Gateway + gói dùng chung + hạ tầng:** `INTERNAL_SHARED_SECRET` (bí mật nội bộ Gateway↔Service) trước đó fail-open về giá trị hardcode nếu biến môi trường bị thiếu — nay ném lỗi ngay lúc khởi động khi `NODE_ENV=production` mà thiếu biến (đã xác minh cả 6 service đặt `NODE_ENV: production` trong `docker-compose.yml` nên đường ném lỗi này thực sự có hiệu lực ở triển khai thật, không phải code chết); `PaginationQueryDto.page` không có trần trên — thêm `@Max(100000)` chặn `OFFSET` khổng lồ; proxy REST của Gateway thiếu `onError`, lỗi kết nối downstream trả về text thô thay vì đúng khuôn dạng lỗi chuẩn — đã thêm; Nginx phục vụ SPA (`apps/web/nginx.conf`) chưa có header bảo mật nào — thêm `X-Frame-Options`/`X-Content-Type-Options`/`Referrer-Policy`/`server_tokens off` (CSP hoãn lại, xem §14); `packages/common-dto` chưa có test nào dù được cả 6 service dùng chung — đã thêm bộ test cho `paginate()`/`PaginationQueryDto`; `.env.example` chưa cảnh báo "đổi trước khi dùng thật" cho mật khẩu Postgres/Mongo/Redis/MinIO như đã làm với JWT/internal secret — đã bổ sung.
  - **Frontend (tự rà soát lại chính các tính năng mới thêm cùng ngày 22/07/2026 — không phải lỗi tồn đọng lâu):** hành động "Xem tệp"/"Tải xuống" thêm buổi sáng cùng ngày gọi `window.open()` BÊN TRONG `onSuccess` của mutation (tức SAU 1 lệnh `await` mạng) — nằm ngoài phạm vi "user gesture" đồng bộ mà trình duyệt yêu cầu để cho phép mở tab mới, gần như chắc chắn bị popup blocker chặn âm thầm; sửa bằng cách mở sẵn 1 tab trống đồng bộ ngay trong `onClick`, gán lại `location` khi có URL thật (không gọi `window.open` lần 2 nên không còn bị chặn). `Dropdown` (vừa chuyển sang React Portal buổi sáng cùng ngày để sửa lỗi menu bị cắt) tự đóng khi cuộn ngay bên trong nội dung của chính nó (ví dụ danh sách thông báo dài trong `NotificationBell`) do listener `scroll` capture-phase không phân biệt được nguồn cuộn — đã thêm kiểm tra `panelRef.contains(target)`. `GlobalSearchBox` (tính năng tìm kiếm mới thêm buổi sáng cùng ngày) gọi 4 query "lấy toàn bộ tổ chức" ngay khi mount, mà `Topbar` (chứa nó) mount ở MỌI trang — mọi trang, kể cả không liên quan tìm kiếm, đều âm thầm trả thêm 4 request; đã gate 4 query này sau lần focus đầu tiên vào ô tìm kiếm. Ngoài ra: `ProfilePage` không xử lý lỗi riêng của `GET /departments`; sửa department/vai trò của chính mình qua Quản trị > Thành viên không làm mới cache trang Hồ sơ cá nhân; định dạng ngày/giờ (`lib/utils.ts`) chưa từng cố định múi giờ GMT+7 dù ClaudeRule.md mục 4 và Wireframe.md §0 đều yêu cầu rõ — đã thêm `timeZone: 'Asia/Ho_Chi_Minh'`; `ProjectDetailPage`/`DashboardPage` coi lỗi tải dữ liệu như "chưa có dữ liệu" thay vì hiện thông báo lỗi kèm nút thử lại — đã bổ sung nhất quán với các phần khác của 2 trang này.

  Chi tiết đầy đủ của đợt review (danh sách lỗi theo từng dòng file:line, kịch bản tái hiện cụ thể, và các đoạn code trước/sau khi sửa) được lưu trong lịch sử làm việc giữa sinh viên và trợ lý AI ngày 22/07/2026; không tạo file riêng để tránh trùng lặp nội dung với tài liệu này, theo đúng quy ước đã áp dụng cho đợt review 21/07/2026.
- **25/07/2026 (review vòng 2)** — Thực hiện lại đúng quy trình của đợt 22/07/2026 (vai trò giảng viên phản biện, ClaudeRule.md mục 6): 7 hướng rà soát song song, MỖI hướng vừa xác minh lại toàn bộ các sửa lỗi của đợt trước (đọc trực tiếp mã nguồn hiện tại, không chỉ tin báo cáo cũ) vừa rà soát mới hoàn toàn độc lập. Kết quả xác nhận: không có sửa lỗi nào của đợt 22/07/2026 bị revert/làm dở dang, nhưng phát hiện thêm 2 lỗi mức Nghiêm trọng mới và một loạt lỗi Major/nợ kiểm thử. Sửa theo đúng thứ tự mức độ nghiêm trọng rồi mới cập nhật tài liệu — mục này ghi lại toàn bộ các lỗi đã sửa.

  **Lỗi mức Nghiêm trọng (Critical):**
  - **IAM — Leo thang đặc quyền qua `POST /users/invite`:** xem chi tiết đầy đủ ở §6 (mục "Gán vai trò khi mời/sửa người dùng"). Tóm tắt: một Manager (chỉ có `user:invite`) có thể tự đọc UUID vai trò Org Admin qua `GET /users` (cố ý mở cho mọi người) rồi mời tài khoản mới với vai trò đó, không hề bị chặn ở tầng nào — bypass RBAC hoàn chỉnh. Đã sửa bằng cách yêu cầu `user:manage` cho bất kỳ `roleIds` non-empty nào trong `invite()`/`update()`, trả `403 Forbidden` rõ ràng thay vì âm thầm bỏ qua.
  - **Gateway — Một request có thể làm sập toàn bộ tiến trình:** `jwt-auth.middleware.ts` (đoạn xử lý SAU khi verify JWT thành công — kiểm tra blacklist Redis rồi gọi `next()`) trước đó nằm trong một promise chain lồng nhau nhưng KHÔNG được `return` ra ngoài, nên bị "rời" khỏi `.catch()` bao ngoài; bất kỳ lỗi đồng bộ nào ném ra trong nhánh đó (vd `next()` lan lỗi từ middleware/proxy phía sau) trở thành "unhandled promise rejection" — mặc định Node.js (từ bản 15) là LÀM SẬP TOÀN BỘ TIẾN TRÌNH, ảnh hưởng MỌI người dùng đang kết nối chỉ vì một request lỗi. Đây là lỗi mức Nghiêm trọng dù xác suất kích hoạt tự nhiên thấp, vì hậu quả (sập toàn Gateway) không tương xứng với một request đơn lẻ. Sửa bằng cách chuyển toàn bộ middleware sang `async`/`await` + `try/catch` bao trọn (mẫu đã áp dụng đúng sẵn ở `rate-limit.middleware.ts`), kèm test riêng mô phỏng lỗi đồng bộ trong nhánh này và xác nhận không còn unhandled rejection nào lọt ra ngoài.

  **Lỗi mức Nghiêm trọng vừa (Major) — theo khu vực:**
  - **Gateway:** rate-limit bị bypass qua giả mạo `X-Forwarded-For` (xem §9) — sửa bằng ưu tiên `X-Real-IP`; traffic nâng cấp WebSocket không qua rate-limit — ghi nhận là giới hạn đã biết (§14), không sửa trong đợt này.
  - **Document Service:** rủi ro sniff-XSS qua file `text/plain`/`text/csv` không kiểm chứng được magic-byte (xem §9) — sửa bằng ép `disposition=attachment`; `folderId` trong `POST /files/upload` (trích trực tiếp từ `@Body('folderId')`, không qua DTO nên `ValidationPipe` không kiểm) — một giá trị UUID sai dạng gây `500` thô thay vì `400` sạch như các endpoint GET cùng chức năng đã sửa ở đợt trước — đã thêm kiểm tra UUID tường minh; `FilesService.share()` không xác minh user mục tiêu cùng tổ chức — ghi nhận là giới hạn đã biết (§14).
  - **Analytics:** KPI "tỷ lệ hoàn thành" (`/analytics/summary`) có thể vượt quá 100% — `total_tasks_created`/`total_tasks_completed` trước đó lọc độc lập từ 2 loại event khác nhau trên cùng cửa sổ thời gian, một task hoàn thành TRONG cửa sổ nhưng tạo TRƯỚC cửa sổ (tính năng "mở lại công việc rồi hoàn thành lại" cho phép điều này) sẽ tính vào "đã hoàn thành" mà chưa từng tính vào "đã tạo" — khiến số liệu lệch khỏi 2 endpoint KPI còn lại (vốn đã dùng đúng phương pháp cohort). Sửa bằng cách viết lại SQL của `computeSummary()` theo đúng phương pháp cohort đã dùng ở `getTaskStatusBreakdown()`/`getProjectProgress()`. Đồng thời: WebSocket real-time có thể mất vĩnh viễn 1 lần phát nếu một event thất bại giữa chừng (ghi `fact_user_activity` thành công nhưng `fact_task_events`/`fact_document_events` thất bại) rồi Kafka gửi lại — lần gửi lại đó bị coi nhầm là "đã xử lý" (do `fact_user_activity` đã tồn tại từ lần trước) nên bỏ qua phát WS dù dữ liệu giờ mới thực sự đầy đủ — sửa bằng cách gộp toàn bộ các lệnh ghi của một event vào 1 transaction, chỉ phát WS sau khi transaction commit thành công.
  - **Hạ tầng:** `document-service` không chờ job `minio-init` hoàn tất trước khi khởi động (§8.1); `iam-service`/`gateway`/`analytics-service` dùng Redis nhưng không khai báo `depends_on` (§8.1); `scripts/seed.js` không idempotent — mỗi lần chạy tạo 1 tổ chức demo mới với tên gắn timestamp, chạy lỗi giữa chừng để lại tổ chức mồ côi vĩnh viễn, không có cách khôi phục. Sửa bằng cố định tên tổ chức/email admin demo (`Demo SME (Seed Script)` / `admin@demo-sme.vn`) — chạy lại sẽ đăng nhập vào tổ chức đã tồn tại thay vì tạo mới; dữ liệu lịch sử KPI backfill (trước đó tích luỹ trùng lặp vô hạn qua các lần chạy do khoá `ON CONFLICT` dùng `event_id` ngẫu nhiên mỗi lần) nay tự xoá dữ liệu backfill cũ trước khi chèn lại. Đã xác minh bằng cách chạy `npm run seed` 2 lần liên tiếp trên stack thật — lần 2 tái sử dụng đúng 1 tổ chức, không nhân đôi dữ liệu.
  - **Xuyên suốt (Validation tiếng Việt):** `ValidationPipe` của cả 5 service nghiệp vụ trả thông báo lỗi mặc định bằng tiếng Anh, vi phạm ClaudeRule.md mục 1 trên MỌI response `400` validate lỗi của toàn nền tảng — xem chi tiết ở §7.
  - **Frontend:** Sidebar không tự thu gọn ở độ rộng tablet (768–1023px) như Wireframe.md §10 yêu cầu — `ui.store.ts` đã có sẵn hạ tầng (`setSidebarCollapsed(collapsed, byUser)`, cờ `hasUserSidebarPreference`) nhưng chưa từng được gọi; đã thêm listener `matchMedia` tôn trọng lựa chọn thủ công của người dùng. `apps/web` trước đó KHÔNG có bất kỳ test tự động nào (không test runner, không dependency `@testing-library`) — đã thiết lập Vitest + Testing Library và viết bộ test ban đầu cho các hành vi vừa sửa ở đợt trước (định dạng giờ theo múi giờ, `Dropdown` không tự đóng khi cuộn bên trong, tìm kiếm chỉ kích hoạt sau khi tương tác, `KpiCard` báo lỗi + thử lại) cùng tính năng tự thu gọn sidebar mới thêm. Ngoài ra: dọn dẹp một số điểm không thể thao tác bằng bàn phím (`TaskCard`, vùng kéo-thả tải tệp) và code chết còn sót từ lần chuyển sang cookie httpOnly (21/07/2026).
  - **Nợ kiểm thử đóng lại từ đợt trước:** IAM (`users.service.spec.ts`/`roles.service.spec.ts` mới, test riêng cho nhánh `DUMMY_PASSWORD_HASH` với email không tồn tại), Project & Task (sửa assertion cũ còn dùng field `assigneeIds` đã đổi tên, thêm test cho `remove()`/`archive()`/`findById()`), Document (`files.service.spec.ts` mới xác nhận `upload()`/`uploadNewVersion()` thực sự gọi `sanitizeFileName`/kiểm tra magic-byte), Analytics (`fact-writer.service.spec.ts` mới), Gateway (test cho `inject-auth-headers.ts` và `on.error` của `rest-proxy.factory.ts`).

  **Xác minh:** build + test toàn bộ workspace sau khi gộp 8 nhóm sửa lỗi chạy song song — **298/298 test qua** (tăng từ 194 của đợt trước, không tính trùng), không có xung đột file giữa các nhóm. Rebuild lại toàn bộ 14 container Docker — tất cả healthy theo đúng thứ tự phụ thuộc mới (`document-service` chờ `minio-init`, 3 service chờ `redis`). Xác minh trực tiếp qua API thật (không chỉ tin unit test) cho 2 lỗi Nghiêm trọng: dựng lại đúng kịch bản khai thác ở IAM (tài khoản Manager thật cố gắng tự gán vai trò Org Admin) — nhận `403` với thông báo tiếng Việt rõ ràng thay vì tạo được tài khoản Admin giả; đồng thời xác nhận luồng mời hợp lệ (không gửi `roleIds`) vẫn hoạt động bình thường, và thông báo lỗi validate (vd sai định dạng email) nay đúng là tiếng Việt.

  Chi tiết đầy đủ của đợt review (danh sách lỗi theo từng dòng file:line, kịch bản tái hiện cụ thể) được lưu trong lịch sử làm việc giữa sinh viên và trợ lý AI ngày 25/07/2026; không tạo file riêng để tránh trùng lặp nội dung với tài liệu này.
- **28/07/2026 (nâng cấp chất lượng Frontend)** — Thực hiện đợt nâng cấp đầu tiên trong loạt nâng cấp đã lên kế hoạch (Frontend trước, sau đó tới Dead Letter Queue/ACL tài liệu/KPI theo phòng ban, tính năng AI để sau cùng). Ba hạng mục theo đúng thứ tự đã thống nhất:
  - **Chia nhỏ bundle theo route (code splitting):** toàn bộ 13 trang cấp route (`App.tsx`) chuyển sang `React.lazy()` + `Suspense` (2 lớp: 1 ở gốc `App.tsx` cho lần chuyển route đầu tiên trước khi `AppShell` mount, 1 lồng bên trong `AppShell.tsx` quanh `<Outlet/>` để Sidebar/Topbar không bị gỡ khi chuyển trang). Bundle chính giảm từ 1 chunk duy nhất ~954KB (vượt cảnh báo mặc định của Vite) xuống ~347KB + các chunk riêng theo từng trang (1-110KB) — xác minh qua build thật và kiểm tra trực tiếp các chunk được container `web` phục vụ đúng (HTTP 200, đúng `Content-Type`).
  - **Bộ kiểm thử E2E (Playwright) mới — `e2e/` (workspace riêng, xem §10/§13):** 7 kịch bản luồng vàng chạy trên trình duyệt Chromium thật, nhắm thẳng vào stack Docker đang chạy (không mock). **Phát hiện 1 lỗi thật đang tồn tại trong production ngay trong lần chạy đầu tiên** (không phải lỗi giả lập để test) — xem chi tiết ngay dưới. Không tích hợp vào CI (§11) do CI hiện không dựng stack Docker đầy đủ.
    - **Lỗi tìm thấy — "Xem tệp"/"Tải xuống" (fix 22/07/2026) thực chất chưa từng hoạt động đúng:** `useDownloadFile().openFile()` gọi `window.open('', '_blank', 'noopener,noreferrer')` để mở sẵn 1 tab trống TRƯỚC khi biết URL thật (đúng kỹ thuật để tránh popup blocker). Nhưng theo đúng đặc tả WHATWG HTML, khi có `noopener` (hoặc `noreferrer`, vốn kéo theo `noopener`), trình duyệt **LUÔN LUÔN trả về `null`** cho lệnh gọi đó — không có ngoại lệ, đây là hành vi đúng đặc tả của mọi trình duyệt hiện đại, không phải lỗi môi trường kiểm thử. Hệ quả: biến `tab` luôn là `null`, nhánh dự phòng (`window.open(url,...)` gọi LẦN 2 sau khi mutation bất đồng bộ hoàn tất) luôn được kích hoạt — đúng là tình huống "mở tab ngoài phạm vi user gesture" mà bản sửa 22/07/2026 định loại bỏ từ đầu, khiến bản sửa đó vô hiệu từ lúc viết ra cho tới khi bị E2E test thật phát hiện (unit test dùng jsdom không mô phỏng được hành vi popup blocker/`window.open` thật của trình duyệt nên không thể bắt được lỗi này). Sửa: mở tab KHÔNG kèm `noopener/noreferrer` để giữ được tham chiếu thật, rồi tự gán `tab.opener = null` ngay sau đó — đạt cùng mục tiêu chống "reverse tabnabbing" mà không mất khả năng điều hướng tab sau này (`apps/web/src/features/documents/hooks.ts`).
    - Trong lúc viết test cũng xác nhận lại (không phải lỗi) rằng backend **chặn đúng** việc chuyển trạng thái công việc thẳng từ `TODO` sang `DONE` (bắt buộc qua `DOING`) — ban đầu tưởng là lỗi ứng dụng khi Kanban không cập nhật, debug bằng cách log trực tiếp response mạng mới xác định được đây là state machine đã định nghĩa từ trước hoạt động đúng, chỉ có giả định sai trong chính kịch bản test.
  - **Đợt rà soát khả năng tiếp cận (a11y):** `Modal.tsx` (dùng chung cho toàn bộ modal/dialog trong ứng dụng) bổ sung quản lý focus đầy đủ — focus vào phần tử có thể nhận focus đầu tiên khi mở, "nhốt" Tab/Shift+Tab trong phạm vi dialog (focus trap), trả focus về phần tử đã mở dialog khi đóng. `FormField` (`components/ui/Input.tsx`, dùng chung cho mọi form) tự động gắn `aria-describedby`/`aria-invalid`/`role="alert"` giữa control và thông báo lỗi của nó — áp dụng ngay cho MỌI form hiện có mà không cần sửa từng nơi gọi. `AppShell.tsx` bổ sung liên kết "Bỏ qua tới nội dung chính" (skip-to-content) và tự chuyển focus vào vùng nội dung chính mỗi khi đổi route (SPA điều hướng phía client không tự làm điều này như điều hướng trang truyền thống). Ngoài ra còn 10 điểm nhỏ hơn: tên truy cập (`aria-label`) cho ma trận checkbox phân quyền (Quản trị > Vai trò), `MobileSidebar` (Escape + focus khi mở), Sidebar thu gọn, `AssigneePicker`, `EditMemberModal`, đổi tên thư mục, 2 ô tìm kiếm, ngữ nghĩa combobox/listbox cho kết quả tìm kiếm tổng hợp, `ProgressBar` (`role="progressbar"`), `Avatar`/`AvatarStack` (tên người được gán việc cho trình đọc màn hình).

  Kiểm thử: `npm run typecheck/lint/build/test -w apps/web` đều sạch (18/18 unit test qua) sau mỗi thay đổi; bộ E2E mới **7/7 kịch bản qua** trên bản build cuối cùng (đã rebuild lại container `web`). Chi tiết đầy đủ (toàn bộ log debug dẫn tới phát hiện lỗi `window.open`, danh sách file:line của từng điểm a11y) lưu trong lịch sử làm việc ngày 28/07/2026; không tạo file riêng.
- **28/07/2026 (Dead Letter Queue)** — Hạng mục đầu tiên trong loạt nâng cấp sau MVP đã lên kế hoạch (thứ tự: Frontend → **DLQ** → access-control tài liệu/KPI theo phòng ban → tính năng AI). Chi tiết kỹ thuật đầy đủ ở §4.5 (mới). Tóm tắt thay đổi hệ thống:
  - `packages/common-dto`: thêm `KAFKA_TOPICS.DLQ`, `KAFKA_CONSUMER_GROUPS.NOTIFICATION_SERVICE_DLQ`, kiểu `DeadLetterEnvelope`, và quyền mới `PERMISSIONS.SYSTEM_MANAGE` (tự động thuộc về Org Admin qua `DEFAULT_ROLE_PERMISSIONS.ORG_ADMIN = Object.values(PERMISSIONS)` — **lưu ý vận hành:** tổ chức đã đăng ký TRƯỚC thời điểm này cần được cấp quyền thủ công qua `PATCH /roles/:id/permissions` vì việc gán quyền cho vai trò chỉ diễn ra lúc tạo tổ chức, không tự động hồi tố cho tổ chức đã tồn tại — đã xác minh đúng như vậy trên tổ chức demo khi kiểm thử).
  - Analytics Service và Notification Service: thêm Kafka producer (trước đây chỉ là consumer thuần), giới hạn 5 lần retry cho lỗi tạm thời (thay vì retry vô hạn), tự động đẩy vào `domain-events.dlq` cho cả lỗi dữ liệu vĩnh viễn/envelope không hợp lệ/JSON hỏng (trước đây các lỗi này chỉ log rồi mất) lẫn lỗi hết lượt retry.
  - Notification Service: module `failed-events` mới (MongoDB collection `failed_events`, Kafka consumer riêng đọc `domain-events.dlq`, `GET /api/v1/failed-events` — quyền `system:manage`, lọc theo tổ chức).
  - Gateway: thêm route `/api/v1/failed-events` → Notification Service.
  - Frontend: tab mới "Sự kiện lỗi hệ thống" trong Quản trị (chỉ đọc, không có thao tác "thử lại" — nằm ngoài phạm vi đợt này theo lựa chọn của người dùng khi bàn bạc phương án).
  - **Phát hiện qua quá trình làm (không phải lỗi, một quyết định kỹ thuật đúng):** agent triển khai Notification Service phát hiện nếu subscribe theo `Object.values(KAFKA_TOPICS)` (cách cũ) thì consumer sự kiện domain gốc sẽ VÔ TÌNH tự đọc lại chính topic `domain-events.dlq` (coi `DeadLetterEnvelope` là "envelope không hợp lệ" vì thiếu các trường bắt buộc của `DomainEvent`), rồi lại tự đẩy nó vào DLQ — một vòng lặp tự nuôi chính nó. Đã sửa bằng khai báo tường minh 3 topic domain event gốc, tách biệt khỏi consumer DLQ riêng.
  - **Xác minh trực tiếp trên hệ thống thật** (không chỉ tin unit test): build+test toàn workspace (339 test backend/dùng chung + 18 test frontend, tất cả qua), rebuild 4 container liên quan (`analytics-service`, `notification-service`, `gateway`, `web` — kéo theo rebuild luôn `iam-service`/`project-task-service`/`document-service` do phụ thuộc `packages/common-dto` vừa đổi), tất cả 14 container healthy. Phát trực tiếp 1 message qua `kafka-console-producer.sh` vào topic `project-task.events` với `eventId`/`taskId`/`projectId` không phải UUID hợp lệ — Analytics Service bắt đúng lỗi Postgres `22P02`, tự đẩy vào `domain-events.dlq`, Notification Service lưu vào `failed_events`, và `GET /api/v1/failed-events` trả về đúng bản ghi sau khi cấp quyền `system:manage` cho tài khoản demo.
- **28/07/2026 (Access-control tài liệu theo thư mục)** — Hạng mục thứ 3 trong loạt nâng cấp (thứ tự: Frontend → DLQ → **access-control tài liệu** → KPI theo phòng ban → AI). Chi tiết đầy đủ ở §3.4/§6/§14. Tóm tắt:
  - **Nền tảng dùng chung trước tiên:** JWT/`AuthContext`/header nội bộ (`x-department-id`) nay mang thêm `departmentId` của người gọi — bổ sung tại `packages/common-dto`, `packages/common-guard` (`InternalAuthGuard`), Gateway (`inject-auth-headers.ts`), IAM (`AuthService.issueTokenPair()`). Đây là thay đổi CHUNG đầu tiên chạm tới toàn bộ chuỗi xác thực, làm trước khi đụng tới Document Service.
  - **Document Service:** `Folder` có thêm `visibility: 'organization' | 'restricted'` (mặc định `'organization'` — opt-in, không đổi hành vi dữ liệu đã có nhờ cơ chế DEFAULT của cột mới trong Postgres). Entity mới `FolderShare` (chia sẻ cả thư mục cho 1 người dùng HOẶC 1 phòng ban). `FileShare` (đã có) bổ sung `sharedWithDepartmentId` bên cạnh `sharedWithUserId` (nay đúng 1 trong 2, không còn bắt buộc phải là user). Enforcement: `findAll()` thư mục tự lọc bỏ thư mục hạn chế không có quyền xem; sửa/xoá/đổi visibility/quản lý chia sẻ 1 thư mục cụ thể trả `403` (không phải `404` — thư mục thực sự tồn tại trong tổ chức, chỉ là bị hạn chế) nếu không đủ quyền; chỉ người TẠO thư mục hoặc Org Admin được đổi `visibility`/quản lý danh sách chia sẻ. Tệp kế thừa hạn chế của thư mục cha, CỘNG THÊM 1 ngoại lệ "link trực tiếp": 1 tệp được chia sẻ riêng (`FileShare`) vẫn truy cập được dù thư mục cha đang hạn chế và người đó không có quyền duyệt cả thư mục.
  - **API mới:** `PATCH /folders/:id` nhận thêm `visibility?`; `POST/GET/DELETE /folders/:id/shares`. **Sửa lệch hợp đồng phát hiện khi đối chiếu 2 phía (backend/frontend triển khai song song):** `name` trong `PATCH /folders/:id` trước đó vẫn BẮT BUỘC trên mọi lần gọi (hành vi cũ từ khi endpoint này chỉ dùng để đổi tên) — 1 lần PATCH chỉ đổi `visibility` (không kèm `name`) sẽ bị `400` ngay tại tầng validate. Sửa: chuyển `name` sang optional đúng ngữ nghĩa PATCH (chỉ gửi trường muốn đổi), `FoldersService.update()` chỉ gán lại `name` khi trường này thực sự được truyền.
  - **Frontend:** biểu tượng khoá trên thư mục hạn chế (`FolderGrid.tsx`); menu thư mục có thêm "Hạn chế truy cập"/"Mở cho cả tổ chức" và "Quản lý chia sẻ" (chỉ hiện với người tạo thư mục/Org Admin); modal chia sẻ thư mục mới (`FolderShareModal.tsx`) và modal chia sẻ tệp đã có (`ShareModal.tsx`) đều có lựa chọn chia sẻ theo Người dùng hoặc Phòng ban.
  - **Xác minh trực tiếp trên hệ thống thật:** build+test toàn workspace (334 test backend/dùng chung + 18 test frontend, tất cả qua), rebuild `document-service`/`iam-service`/`gateway`/`web`, 14 container healthy. Kịch bản kiểm thử thật: tạo thư mục (mặc định `organization`) → chuyển `restricted` (xác nhận đúng lỗi hợp đồng ở trên rồi xác nhận bản sửa hoạt động) → nhân viên khác tổ chức xem `GET /folders` KHÔNG thấy thư mục → chia sẻ thư mục cho đúng phòng ban của nhân viên đó → nhân viên đó xem `GET /folders` THẤY được thư mục → nhân viên khác phòng ban (không được chia sẻ) vẫn KHÔNG thấy — cả 2 chiều đều đúng như thiết kế.
- **28/07/2026 (KPI theo phòng ban)** — Hạng mục thứ 4 và cũng là hạng mục cuối cùng đã thống nhất trước tính năng AI (thứ tự: Frontend → DLQ → access-control tài liệu → **KPI theo phòng ban**). Chi tiết kỹ thuật đầy đủ ở §4.6 (mới). Tóm tắt:
  - IAM Service: sự kiện mới `USER_DEPARTMENT_CHANGED`, phát khi `PATCH /users/:id` đổi `departmentId`, VÀ phát lại toàn bộ (mọi user, mọi tổ chức) mỗi lần khởi động (tự chữa lành, an toàn lặp lại — xem lý do đầy đủ ở §4.6).
  - Analytics Service: bảng chiều `dim_user` mới (không phải hypertable) + cột `fact_task_events.assignee_id` mới; DDL áp dụng cả ở `infra/timescale-init/001-init.sql` (cài mới) lẫn tự chạy lúc khởi động ứng dụng (tự vá cho database đang chạy sẵn — 2 nơi cùng nội dung, có chủ đích). 3 endpoint (`/analytics/summary`, `/task-status-breakdown`, `/project-progress`) nhận thêm query param tùy chọn `departmentId`; `/task-trend` không hỗ trợ (giới hạn continuous aggregate đã ghi nhận trước đó).
  - Frontend: bộ lọc "Phòng ban" xuất hiện lại trên Dashboard và trang Báo cáo & Phân tích (Wireframe.md §3/§7) — đã từng bị gỡ ngày 21/07/2026 với lý do "chưa có departmentId trên Project/Task", nay quay lại đúng cách (qua `dim_user`, không gắn cứng lên Project/Task). KHÔNG áp dụng cho biểu đồ "Xu hướng hoàn thành công việc" (dùng `/task-trend`, không hỗ trợ lọc).
  - **Lưu ý vận hành 1 lần (đã thực hiện trên môi trường demo):** vì `assignee_id` là cột MỚI thêm vào bảng đã có ~340 dòng sự kiện `task.assigned` lịch sử, các dòng cũ có `assignee_id = NULL` cho tới khi được backfill thủ công (lệnh `UPDATE` lấy lại `assigneeId` từ `fact_user_activity.payload` — bảng này lưu nguyên payload JSONB của mọi sự kiện nên vẫn giữ được dữ liệu gốc dù `fact_task_events` thì không). Bản triển khai MỚI hoàn toàn không cần bước này.
  - **Xác minh trực tiếp trên hệ thống thật:** build+test toàn workspace (357 test backend/dùng chung + 18 test frontend, tất cả qua), rebuild `iam-service`/`analytics-service`/`gateway`/`web`. Xác nhận `dim_user` có 115 dòng ngay sau khi `iam-service` khởi động lại (không cần thao tác gì thêm — đúng cơ chế tự đồng bộ lúc boot). Sau khi backfill lịch sử: `GET /analytics/summary?departmentId=<id phòng Kinh doanh>` trả về 19 tạo/9 hoàn thành, so với 161 tạo/64 hoàn thành toàn tổ chức (đúng là tập con nhỏ hơn, không phải 0 hay trùng khớp toàn bộ — xác nhận bộ lọc thực sự có tác dụng); `GET /analytics/project-progress?departmentId=...` trả về đúng các dự án có thành viên phòng ban đó tham gia.
- **28/07/2026 (Kiểm tra tổng thể hệ thống — "ultimate check")** — Thực hiện một đợt kiểm tra toàn diện trước khi bắt đầu tính năng AI (hạng mục cuối cùng còn lại). Phạm vi: `typecheck`/`lint`/`build`/`test` toàn workspace, E2E, log của cả 14 container, số dư Outbox chưa publish, độ trễ (lag) từng Kafka consumer group, và kiểm thử trực tiếp lại cả 3 tính năng vừa nâng cấp (DLQ/ACL/KPI phòng ban) trên hệ thống đang chạy thật. Phát hiện và xử lý:
  - **Lỗi thật (đã sửa):** `apps/gateway/src/proxy/jwt-auth.middleware.spec.ts` còn payload JWT giả thiếu trường `departmentId` (bổ sung từ đợt ACL) khiến `tsc --noEmit` thất bại — bỏ sót vì đợt ACL không chạy lại `typecheck` toàn workspace sau khi đổi `JwtAccessPayload`. Đã bổ sung trường, `typecheck` sạch trở lại.
  - **Lỗ hổng thiết kế thật (đã sửa) — phạm vi hiển thị DLQ:** `GET /api/v1/failed-events` trước đó lọc CHỈ ĐÚNG `organizationId` của người gọi, khiến các bản ghi `organizationId = null` (lỗi `MALFORMED_JSON` — xảy ra ngay từ khâu đọc JSON, trước khi xác định được tổ chức) **vĩnh viễn vô hình** với mọi Org Admin — nhóm lỗi hạ tầng nghiêm trọng nhất trong toàn bộ tính năng DLQ lại không ai xem được qua giao diện. Xem chi tiết kỹ thuật và lý do đánh đổi ở §4.5. Đã sửa `FailedEventsService.findForOrganization()` (`$or` cộng thêm `organizationId: null`) + cột "Phạm vi" mới trên `FailedEventsPage.tsx` (nhãn "Không xác định tổ chức"); cập nhật 2 test đã có phản ánh filter mới. Kiểm thử thật: phát 1 message không phải JSON hợp lệ → xác nhận trước fix endpoint trả về rỗng dù MongoDB có bản ghi, sau fix trả về đúng bản ghi với nhãn "Không xác định tổ chức".
  - **Dữ liệu demo lộn xộn (đã xử lý — không phải lỗi code):** do chạy `npm run seed` 3 lần (phòng ban/nhân viên/dự án bị nhân 3, xem giới hạn đã ghi nhận ở §14) cộng với nhiều artifact thử nghiệm thủ công còn sót lại (thư mục "ACL Test Folder E2E", phòng ban "Curl Debug Dept", tài khoản `mgr-exploit-*`/`e2e-member-*`, vài bản ghi DLQ thử nghiệm). Xử lý: `docker compose down -v` (chỉ xoá volume của project `ecap-sme`, không đụng tới stack khác trên cùng máy) → `docker compose up -d --build` (dựng lại toàn bộ image, đã bao gồm 2 fix ở trên) → `npm run seed` đúng 1 lần trên hệ thống hoàn toàn trống.
  - **Kết quả cuối cùng trên hệ thống sạch:** 14 container healthy, 0 restart; `typecheck`/`lint`/`build` sạch; **375/375** test backend/dùng chung/frontend qua; E2E **7/7** qua (xem ghi chú lịch sử về 1 kịch bản Kanban thỉnh thoảng cần retry — timing UI, không phải lỗi ứng dụng); 0 sự kiện Outbox chưa publish ở cả 3 Postgres; lag = 0 ở cả 3 Kafka consumer group; đúng 4 phòng ban/5 dự án/45 task/17 tài liệu sau đúng 1 lần seed (không còn trùng lặp); `dim_user` = 9 dòng; `GET /analytics/summary?departmentId=...` trả về tập con hợp lý (11 tạo/4 hoàn thành so với 45/19 toàn tổ chức).
- **28/07/2026 (Nhận xét AI)** — Hạng mục đầu tiên trong loạt nâng cấp tính năng AI, bắt đầu từ phương án ít tốn tài nguyên nhất (điều kiện hiện tại không phù hợp để tự host mô hình cục bộ). Chi tiết kỹ thuật đầy đủ ở §4.7 (mới). Tóm tắt:
  - Chọn gọi **Google Gemini API** (gói miễn phí, `aistudio.google.com/apikey`) thay vì OpenAI/Anthropic (đều chỉ trả phí) hoặc tự host (cần GPU/RAM đáng kể) — đúng ưu tiên "chức năng trước, chấm điểm sau" và điều kiện tài nguyên đã nêu.
  - Analytics Service: module mới `ai-insights` (`AiInsightsController`/`AiInsightsService`), endpoint `GET /analytics/ai-insights` — tái sử dụng nguyên `AnalyticsService.getSummary/getTaskStatusBreakdown/getProjectProgress` (không viết lại truy vấn), gọi thẳng REST API Gemini qua `fetch` (không thêm SDK cho 1 lệnh gọi đơn giản), cache Redis riêng 30 phút (khác TTL 8 giây của cache KPI thường — mục đích tiết kiệm hạn ngạch API, không phải giảm tải DB), chịu lỗi rõ ràng (503) khi thiếu key/timeout/rate-limit thay vì làm sập service.
  - Frontend: thẻ "Nhận xét AI" mới trên trang Báo cáo & Phân tích, nút bấm theo yêu cầu (không tự động) — icon `SparklesIcon` mới trong bộ icon SVG viết tay của dự án.
  - **Phát hiện phụ trong lúc kiểm thử (đã sửa):** 2 lỗi lint `react/no-unescaped-entities` (dấu ngoặc kép thẳng `"..."` trong JSX text) — 1 ở `AnalyticsPage.tsx` mới thêm, 1 ở `FailedEventsPage.tsx` sót lại từ đợt "ultimate check" trước (không chạy `lint` sau khi sửa). Cả 2 sửa bằng dấu ngoặc kép kiểu in ấn tiếng Việt (" ") thay vì escape HTML entity — vừa hết lỗi lint vừa đúng kiểu chữ hơn.
  - **Xác minh (bản build):** build+test toàn workspace (10 test mới cho `AiInsightsService`, tổng **385** test backend/dùng chung/frontend, tất cả qua), `typecheck`/`lint` sạch.
  - **Xác minh sống end-to-end (04/08/2026, sau khi có `GEMINI_API_KEY`):** rebuild `analytics-service` với key thật, gọi thật `GET /analytics/ai-insights?range=7d` qua Gateway. Phát hiện và xử lý 2 vấn đề trong lúc xác minh:
    - Model mặc định `gemini-2.5-flash` trả lỗi `404` ("no longer available to new users") — Google đã ngừng cấp model này cho project mới. Dò danh sách model khả dụng cho key thật (`GET /v1beta/models`) và thử trực tiếp, chọn `gemini-flash-latest` (bí danh do Google duy trì, tự trỏ tới bản Flash mới nhất — tránh lặp lại lỗi này khi model cụ thể tiếp tục bị khai tử). Cập nhật mặc định ở `configuration.ts`/`.env`/`.env.example`/`docker-compose.yml`.
    - Với model mới, phản hồi đầu tiên bị cắt cụt giữa câu dù trả `200 OK` (`finishReason=MAX_TOKENS`) — nguyên nhân là "thinking token" nội bộ của model chiếm gần hết ngân sách 400 token ban đầu. Xem chi tiết cơ chế và hướng xử lý (nâng `maxOutputTokens` lên 2048) ở §4.7.
    - Sau 2 fix trên: gọi lại (đã xoá cache Redis cũ để tránh phục vụ lại bản bị cắt cụt) → nhận đúng 1 đoạn văn tiếng Việt đầy đủ dấu, 3 câu, đúng số liệu thật của tổ chức demo (46 công việc tạo/20 hoàn thành/43%, 18 tài liệu mới, 1 thành viên hoạt động, so sánh 3 dự án theo tỷ lệ hoàn thành), không bịa số liệu. Gọi lần 2 cùng tham số trả về đúng kết quả đã cache (44ms, cùng `generatedAt`) — xác nhận cơ chế cache 30 phút hoạt động đúng, không tốn thêm lượt gọi Gemini. Chạy lại bộ test `analytics-service` (94/94 qua) sau khi đổi model/`maxOutputTokens` để xác nhận không phá test hiện có.
- **04/08/2026 (Observability hạ tầng)** — Dự án chuyển sang mô hình 3 người (xem `Doc/Script.md`); tiếp tục 2 hạng mục mở rộng còn lại theo thứ tự Observability → CRM-lite → HRM-lite. Chi tiết kỹ thuật đầy đủ ở §15 (mới). Tóm tắt: package dùng chung mới `packages/common-metrics` (bọc `prom-client`) áp dụng cho toàn bộ 6 service nghiệp vụ + Gateway; thêm `prometheus`/`grafana`/`kafka-exporter` vào `docker-compose.yml` (không thêm cAdvisor — lý do ở §15); Grafana tự động cấu hình datasource + 1 dashboard khởi điểm qua provisioning. Xác minh sống: toàn bộ container healthy, 8/8 target Prometheus ở trạng thái `up`, traffic thật qua Gateway được ghi nhận đúng số lượng ở cả tầng Gateway (middleware Express cho route proxy) và tầng service đích (`HttpMetricsInterceptor`), không đếm trùng; Grafana xác nhận datasource + dashboard provisioning thành công qua API. Build+test toàn workspace sạch sau khi gắn metrics (bao gồm 5 test mới cho `packages/common-metrics`).
- **05/08/2026 (CRM-lite)** — Hạng mục thứ hai trong 2 hạng mục mở rộng còn lại. §6 (bảng module) và §3 (Phạm vi — Mở rộng) của `General_idea.md` chuyển CRM-lite sang đã triển khai. Chi tiết kỹ thuật đầy đủ ở §16 (mới): service mới `apps/crm-service` (Customer + Deal pipeline, 6 giai đoạn Kanban phi tuyến tính), RBAC/event Kafka mới, frontend `features/crm`. Phát hiện và sửa 1 lỗi thật lúc khởi động (thiếu `type` tường minh trên cột nullable string — xem §16). Xác minh sống đầy đủ qua Gateway: tạo khách hàng → tạo deal → chuyển giai đoạn tới `WON` → xác nhận thông báo real-time + số liệu tổng hợp cập nhật đúng.
- **05/08/2026 (HRM-lite, tiếp)** — Hạng mục cuối cùng trong danh sách mở rộng đã thống nhất ban đầu, hoàn tất và xác minh sống ngay trong cùng ngày với CRM-lite. §3 và §6 của `General_idea.md` chuyển HRM-lite sang đã triển khai — **toàn bộ danh sách mở rộng ban đầu (trừ CDC và dự báo ML/thống kê, tạm giao Thành) nay đã hoàn tất.** Chi tiết kỹ thuật đầy đủ ở §17 (mới): service mới `apps/hrm-service` (chấm công photo-proof kèm ảnh chụp qua camera trình duyệt — quyết định KHÔNG nhận diện khuôn mặt (xem §17); nghỉ phép có quy trình duyệt), bucket MinIO riêng, RBAC/event Kafka mới, frontend `features/hrm` (bao gồm component camera đầu tiên của repo). Áp dụng ngay bài học "khai báo `type` tường minh cho cột nullable string" từ CRM-lite nên không lặp lại lỗi khởi động tương tự. Xác minh sống đầy đủ qua Gateway với ảnh JPEG thật: check-in/check-out, xem lại ảnh qua presigned URL, chặn check-in/check-out trùng ngày, chặn nội dung file giả mạo Content-Type, tạo và duyệt yêu cầu nghỉ phép, xác nhận thông báo real-time.
- **06/08/2026 (rà soát toàn diện sau đợt HRM/CRM/Observability)** — Xác minh lại toàn bộ hệ thống, độc lập với các lần xác minh riêng lẻ theo từng hạng mục ở trên: `typecheck` (9 project TypeScript, gồm 3 package dùng chung), `lint`, `build`, và `test` (**388 test, toàn bộ qua**, 0 lỗi) trên toàn bộ workspace; toàn bộ 20 container của dự án (kể cả `kafka-exporter`, vốn không khai báo healthcheck do image scratch không có shell) ở trạng thái chạy khoẻ mạnh; cả 10 target Prometheus ở trạng thái `up`; Gateway, Grafana, và `web` phản hồi đúng qua HTTP trực tiếp trên stack đang chạy. Phát hiện 1 sai lệch tài liệu (không phải lỗi code): README.md và §7 mô tả Gateway có route `/api/docs` tổng hợp Swagger của các service — route này **chưa từng tồn tại** trong `apps/gateway/src` (không `SwaggerModule.setup()`, không có trong `REST_PROXY_ROUTES`); mọi request tới `/api/docs` bị middleware xác thực JWT của Gateway trả `401` do không nằm trong danh sách route công khai, xác nhận trực tiếp bằng `curl`. Đã sửa lại mô tả ở §7 và README.md cho khớp hành vi thực tế (xem cách xem Swagger từng service qua `internal-net`) — không xây dựng tính năng tổng hợp Swagger mới vì không nằm trong yêu cầu của đợt rà soát này.
- **10/08/2026 (dữ liệu RBAC lệch pha của tổ chức demo cố định)** — Phát hiện khi kiểm thử `ecap-mobile` (CNA) với tài khoản Employee thật: vai trò Manager/Employee của tổ chức demo cố định (đăng ký 28/07/2026 qua `scripts/seed.js`) thiếu toàn bộ permission CRM-lite/HRM-lite (`customer:*`, `deal:*`, `attendance:*`, `leave_request:*`) — Employee chỉ có 7/13 permission đúng ra phải có, Manager 13/26. Nguyên nhân không phải lỗi code: `RolesService.seedDefaultRoles()` (§6) chỉ gán permission cho vai trò một lần duy nhất tại thời điểm tổ chức đăng ký, không có cơ chế đồng bộ lại khi `DEFAULT_ROLE_PERMISSIONS` trong code thay đổi sau đó — tổ chức demo này đăng ký trước khi CRM-lite (04/08) và HRM-lite (05/08) tồn tại. Vai trò Org Admin của CHÍNH tổ chức này không gặp vấn đề vì đã được cập nhật thủ công qua `PATCH /roles/:id/permissions` trong đợt xác minh CRM-lite/HRM-lite trước đó (§16, §17) — Manager/Employee thì chưa. Đã sửa bằng đúng API đó (không thao tác trực tiếp lên DB), đưa cả hai vai trò khớp `DEFAULT_ROLE_PERMISSIONS` hiện hành. Đây là hành vi RBAC đúng thiết kế (permission theo tổ chức là dữ liệu riêng, không tự động ghi đè khi code đổi để tránh mất tuỳ chỉnh của Org Admin) chứ không phải lỗi cần vá ở tầng code — nhưng là điều cần rà soát cho bất kỳ tổ chức nào đăng ký trước 04-05/08/2026 nếu phát sinh. Chi tiết đầy đủ (danh sách permission thiếu, lệnh sửa) ở `Doc/ECAP_Mobile.md` §12.
- **10/08/2026 (dữ liệu thật cho trang Tài liệu + sửa sót sơ đồ §1)** — Thay dữ liệu minh hoạ ở trang Tài liệu (Document Service) của tổ chức demo bằng tài liệu THẬT của chính dự án: 4 thư mục gốc mirror đúng cấu trúc repo thật (`Enterprise Collaboration and Analytics Platform for SMEs` kèm thư mục con `e2e`, `ecap-mobile`, `Doc`), chứa toàn bộ `README.md` của 3 repo/thư mục con và 5 tài liệu đặc tả (`General_idea.md`, `Technical_Spec.md`, `Wireframe.md`, `Script.md`, `ECAP_Mobile.md` — không gồm `ClaudeRule.md`, vì đây là chỉ dẫn nội bộ cho trợ lý AI, không phải tài liệu dự án). Mỗi file Markdown được chuyển sang PDF (`md-to-pdf`, dựng trên Puppeteer/Chromium để đảm bảo render đúng tiếng Việt có dấu và bảng biểu) trước khi tải lên qua đúng `POST /files/upload` hiện có — tận dụng NGUYÊN tính năng "Xem tệp trực tiếp" (`disposition=inline`, đã có từ 22/07/2026) vốn đã khiến trình duyệt/điện thoại tự mở PDF bằng trình xem PDF gốc, không cần thêm code mới ở Document Service hay frontend. Script chuyển đổi/tải lên là công cụ dùng một lần (không thêm `md-to-pdf`/Puppeteer làm dependency thường trực của dự án, tương tự cách `cloudflared` không trở thành một phần của repo) — không tạo thêm file trong `scripts/` vì không cần chạy lại định kỳ như `seed.js`. Xác minh: liệt kê đúng 4 thư mục gốc mới + 5 file trong `Doc/` qua API; tải file `Technical_Spec.pdf` qua URL inline trả về đúng `Content-Type: application/pdf`, `Content-Disposition: inline`, đúng kích thước byte. Tiện thể sửa 1 sai sót nhỏ sót lại từ lần sửa §7 ngày 06/08/2026: sơ đồ Mermaid ở §1 vẫn ghi chú Gateway có "Swagger aggregation" — đã bỏ cụm này cho khớp với phần văn xuôi ở §7 đã sửa trước đó.
- **12/08/2026 (CNA mở rộng phạm vi — Công việc & Tài liệu)** — Sau khi dùng thử `ecap-mobile` (CNA), nảy sinh câu hỏi vì sao ứng dụng thiếu nhiều chức năng so với web dù không cần biểu đồ; trước khi sửa code, cân nhắc lại phạm vi, đối chiếu trực tiếp `DEFAULT_ROLE_PERMISSIONS` của vai trò `Employee` (`packages/common-dto/src/enums/permission.enum.ts`) thay vì suy đoán — xác nhận Employee có sẵn `PROJECT_VIEW`/`TASK_CREATE/UPDATE/VIEW`/`DOCUMENT_UPLOAD/VIEW/SHARE` trên web, tức phạm vi CNA ban đầu (chỉ Chấm công/Nghỉ phép/Thông báo) hẹp hơn mức Employee thực sự được phép làm. Không đụng tới bất kỳ service backend nào — hai endpoint nhóm này (`/tasks`, `/projects`, `/folders`, `/files`) đã tồn tại sẵn và `apps/web` đã dùng từ trước, chỉ thêm 2 màn hình mới trong `ecap-mobile`: `TasksPage` (xem công việc được giao cho mình + đổi trạng thái theo `TASK_STATUS_TRANSITIONS`, không Kanban/không tạo) và `DocumentsPage` (duyệt thư mục, xem file inline qua đúng cơ chế `disposition=inline` vừa xác minh ở mục trên, tải file lên — không quản trị thư mục). CRM (Deal) bị loại khỏi phạm vi có chủ đích dù Employee cũng có quyền `customer:view`/`deal:*` — quản lý pipeline bán hàng không phải thao tác tự nhiên trên điện thoại. Sự cố công cụ build gặp phải (không phải lỗi thiết kế): gói `file_picker` mới thêm kéo theo yêu cầu `compileSdk >= 36` (sửa bằng ép cứng `compileSdk = 36` ở `android/app/build.gradle.kts`, trước đó kế thừa mặc định 34 của Flutter SDK cài trên máy) và bản `file_picker` mới nhất (11.x) build lỗi trên máy phát triển hiện tại (thiếu class lúc biên dịch, liên quan Kotlin Gradle Plugin) — hạ về bản `10.3.10` (bản `10.3.11` đã bị rút khỏi pub.dev) thì build ổn định trở lại. Chi tiết kỹ thuật đầy đủ, gồm danh sách endpoint và giới hạn đã biết, ở `Doc/ECAP_Mobile.md` §12 (mới — cũng lấp khoảng trống đánh số §10 còn sót từ lần sửa 10/08/2026). Xác minh: `flutter analyze`/`flutter test` sạch (không đổi số ca test, cả hai đều là hàm thuần không phụ thuộc mạng), `flutter build apk --debug` build thành công (~164 MB).
- **12/08/2026 (đưa `ecap-mobile/` và `Doc/` vào repo Git; rà soát mã nguồn mobile)** — (1) Rà soát lại toàn bộ mã nguồn `ecap-mobile` sau đợt mở rộng Công việc/Tài liệu ở trên, phát hiện và sửa 1 lỗi thật (`.files.single` không được bọc `try/catch`, có thể ném `StateError` không được bắt khi tải tài liệu lên — cùng dạng lỗi đã sửa ở `Doc/ECAP_Mobile.md` §8) và 1 nội dung lỗi thời (tagline màn hình đăng nhập chưa liệt kê Công việc/Tài liệu); (2) commit `ecap-mobile/` và `Doc/` (trừ `ClaudeRule.md`, thêm vào `.gitignore` của repo — tài liệu nội bộ cho trợ lý AI, không phải tài liệu dự án) vào repo Git của chính dự án này. Máy phát triển không có `git` cài đặt độc lập (xem hạn chế đã ghi nhận trước đó) — dùng bản `git` đi kèm GitHub Desktop đã có sẵn trên máy thay vì cài mới. Vì `Doc/` và `ecap-mobile/` trước đó nằm CÙNG CẤP với thư mục gốc repo (không phải bên trong — repo chỉ có 1 thư mục `.git` duy nhất, tại `Enterprise Collaboration and Analytics Platform for SMEs/`), cả hai được di chuyển vật lý vào làm thư mục con ở gốc repo trước khi `git add`/`commit`. Cập nhật lại `Doc/ECAP_Mobile.md` §1 và đoạn mở đầu cho khớp thực tế mới: ranh giới "tách biệt" của `ecap-mobile` là ở TẦNG MÃ NGUỒN/BUILD (không import, không chung dependency, không chung Docker image), độc lập với việc nó có nằm trong cùng lịch sử Git hay không — quyết định vị trí vật lý (06/08/2026: cùng cấp; 12/08/2026: thư mục con) không ảnh hưởng ranh giới đó. `ecap-mobile/.gitignore` (Flutter tự sinh) tiếp tục loại trừ đúng `build/`/`.dart_tool/`/... nhờ Git áp dụng `.gitignore` lồng nhau theo thư mục chứa nó, không cần sửa `.gitignore` gốc của repo ngoài việc thêm dòng loại trừ `ClaudeRule.md`. Xác minh: `git status` trước khi commit khớp đúng tập file dự kiến.
- **13/08/2026 (địa chỉ Gateway không cần build lại APK + cờ "on-site"/"off-site" cho chấm công)** — Hai hạng mục riêng, cùng ngày. (1) `ecap-mobile` không còn hardcode địa chỉ Gateway trong APK — `GatewayConfig.resolveBaseUrl()` (mới) đọc 1 file JSON công khai nhỏ lúc khởi động app (thứ tự ưu tiên: fetch remote → cache cục bộ từ lần fetch thành công gần nhất → hằng số fallback), URL đó có thể sửa trực tiếp trên `gist.github.com` (kể cả từ điện thoại) khi tunnel Cloudflare khởi động lại — APK đã cài trước đó tự nhận địa chỉ mới ở lần mở tiếp theo, không cần build lại/cài lại. Chi tiết đầy đủ ở `Doc/ECAP_Mobile.md` §13 (mới). (2) Chấm công (web lẫn `ecap-mobile`) nay gửi kèm toạ độ GPS tuỳ chọn, gắn cờ "on-site"/"off-site" (soft flag, không chặn check-in/out) để Manager đối chiếu qua bảng "Chấm công toàn tổ chức" mới ở `AttendancePage.tsx` — chi tiết kỹ thuật đầy đủ ở §17 (mục bổ sung 13/08/2026). Xác minh: build+test toàn workspace sạch (3 test mới cho `haversineDistanceMeters`), `ecap-mobile` (`flutter analyze`/`flutter test`/`flutter build apk --debug` đều sạch), `apps/web` (`typecheck`/`lint`/`test` đều sạch, 0 test mới — logic GPS không có nhánh nào tách được thành hàm thuần dễ test ở tầng component).
- **20/08/2026 (5 báo cáo lỗi thủ công trên bản build đang chạy)** — Kiểm tra 5 báo cáo lỗi ghi nhận trực tiếp khi dùng thử ứng dụng. 2/5 hoá ra không phải lỗi backend mà là 1 lỗi frontend chung gốc; 2/5 là lỗi frontend thật riêng biệt; 1/5 (tìm kiếm không khớp theo "chữ cái đầu") là hành vi đúng thiết kế (so khớp chuỗi con, xem §4.2/Wireframe.md §2), giữ nguyên sau khi cân nhắc.
  - **Lỗi gốc chung cho "tài khoản admin tổ chức khác sau khi đăng nhập lại thấy dữ liệu của tổ chức cũ" (nhân viên/tài liệu):** KHÔNG phải lỗ hổng cách ly tenant ở backend (đã rà soát lại toàn bộ Guard/Middleware liên quan — mọi truy vấn vẫn lọc đúng `organizationId` từ JWT của phiên hiện tại). Nguyên nhân thật: `QueryClient` (TanStack Query, `lib/query-client.ts`) là 1 singleton cấp module, KHÔNG BAO GIỜ được xoá cache khi chuyển đổi phiên đăng nhập (đăng xuất rồi đăng nhập tài khoản khác, hoặc đăng ký tổ chức mới, trong CÙNG 1 tab trình duyệt) — dữ liệu đã cache của phiên trước (thành viên, tài liệu...) vẫn còn nguyên trong bộ nhớ và hiển thị lại cho phiên sau cho tới khi tự hết hạn (`staleTime`). Sửa: `queryClient.clear()` gọi tại `onSuccess` của `useLogin`/`useRegisterOrganization` và `onSettled` của `useLogout` (`features/auth/hooks.ts`).
  - **Modal mất focus liên tục khi gõ (vd hộp thoại "Thêm nhân viên mới"):** `Modal.tsx` có `useEffect` xử lý phím Esc với mảng phụ thuộc `[open, onClose]` — hầu hết component cha truyền `onClose={() => setShowModal(false)}` dạng arrow function MỚI mỗi lần render, khiến effect (và listener `keydown` bên trong) bị gỡ-và-gắn-lại liên tục mỗi khi state cha đổi (vd mỗi ký tự gõ vào ô input bên trong modal) — trong khoảnh khắc gỡ-gắn lại đó, focus bị đẩy ra khỏi input về nút đóng modal. Sửa bằng mẫu ref ổn định (`onCloseRef`, cập nhật qua 1 effect riêng không phụ thuộc `onClose`), mảng phụ thuộc của effect chính chỉ còn `[open]` — sửa 1 lần ở component dùng chung, có lợi cho MỌI modal của ứng dụng, không chỉ riêng màn hình đã báo cáo.
  - **Nút "hiện mật khẩu" ngừng phản hồi sau khi bấm ra ngoài ô nhập:** xác nhận đây là hành vi nút "reveal password" CÓ SẴN của trình duyệt (Edge/Chromium, `::-ms-reveal`), không phải code của dự án vẽ ra — trình duyệt quản lý nút này độc lập với state controlled của React nên có thể mất đồng bộ. Giải pháp: tự vẽ nút hiện/ẩn riêng bằng React state (`PasswordInput`, `components/ui/Input.tsx`, dùng lại ở `LoginPage`/`RegisterPage`/`InviteMemberModal`), ẩn nút có sẵn của Edge qua CSS (`::-ms-reveal`/`::-ms-clear`, `index.css`) để không chồng 2 nút cùng lúc.
  - **Yêu cầu mới — cảnh báo (không chặn) khi mật khẩu có dấu tiếng Việt:** nguyên nhân thực tế thường gặp là bộ gõ tiếng Việt (Unikey/EVKey) tự động ghép dấu trong lúc gõ mà người dùng không nhận ra vì ô mật khẩu che ký tự. `containsVietnameseDiacritics()` (`lib/utils.ts`, dùng vùng combining-mark NFD `̀-ͯ` + kiểm tra riêng `đ/Đ`) hiển thị 1 dòng cảnh báo nhỏ trong `PasswordInput`, KHÔNG lọc/chặn ký tự — hạn chế bộ ký tự cho phép trong mật khẩu làm giảm độ mạnh mật khẩu, đi ngược mục tiêu bảo mật thật sự.
  - Xác minh: `typecheck`/`lint`/`test` toàn bộ `apps/web` sạch sau cả 4 thay đổi.
- **20/08/2026 → 21 (Đa ngôn ngữ Việt/Anh/Nhật)** — Ngay sau đợt sửa lỗi ở trên, triển khai yêu cầu thêm nút chọn ngôn ngữ ở màn đăng nhập — mở rộng thành rollout đầy đủ toàn bộ giao diện + thông báo lỗi backend sau khi nhận ra chỉ dịch phần đăng nhập sẽ để lộ chuỗi tiếng Việt lẫn lộn ở mọi trang khác khi chọn EN/JA. Chi tiết kỹ thuật đầy đủ ở §18 (mới, gồm cả 2 lỗi thật phát hiện qua xác minh trực tiếp — lệch vị trí nút chọn ngôn ngữ ở màn đăng nhập, và 1 test E2E cũ trở nên mơ hồ sau khi có tính năng "hiện mật khẩu" — cả hai đã sửa). `General_idea.md` mục "Ngoài phạm vi" và `Wireframe.md` §0 cập nhật theo (không còn coi đây là non-goal). Quy mô: ~101 file frontend, 82 mã lỗi backend, 12 namespace × 3 ngôn ngữ, không đổi bất kỳ hành vi/chuỗi tiếng Việt nào đã có (nguyên tắc xuyên suốt cả đợt: mọi giá trị `vi` phải là bản sao y nguyên văn của chuỗi cũ). Xác minh cuối: `typecheck`/`test --workspaces`/`build` sạch, Playwright e2e 7/7 qua trên image Docker đã rebuild đúng code mới.
- **22/08/2026 (Vá 4 hạng mục ưu tiên cao sau đợt rà soát kiến trúc/bảo mật/testing toàn dự án)** — Rà soát riêng biệt (không phải sửa lỗi báo cáo thủ công như các đợt trên) phát hiện 4 hạng mục chi phí thấp, ảnh hưởng rõ — đã xử lý ngay:
  - **`npm audit fix`:** giảm từ 13 xuống còn 7 lỗ hổng phụ thuộc (đã vá brace-expansion/fast-uri/js-yaml trong `@nestjs/swagger`/nanoid/postcss, không phá vỡ tương thích). 7 lỗ hổng còn lại (esbuild/Vite, react-router, uuid) đòi hỏi nâng phiên bản có breaking change (`--force`) — cố tình để lại chưa xử lý trong đợt này, cần kiểm thử riêng, không phù hợp một đợt vá nhanh.
  - **Xác minh `infra/.env` chưa từng lộ lên Git:** dùng bản `git` đi kèm GitHub Desktop có sẵn trên máy, kiểm tra `git log --all --full-history -- infra/.env` trên toàn bộ lịch sử/nhánh của repo đã push lên GitHub — không có commit nào từng chứa file này (`.gitignore` đã loại trừ đúng từ đầu).
  - **Phân trang thật cho danh sách Dự án và Khách hàng:** `ProjectsListPage.tsx`/`CustomersListPage.tsx` trước đây gọi API với `limit: 100` cố định, không có cách nào xem tiếp nếu tổ chức có hơn 100 dự án/khách hàng — mất dữ liệu về mặt hiển thị, không phải lỗi backend (`PaginationQueryDto` dùng chung đã hỗ trợ `page`/`limit` sẵn từ trước). Nối dây component `Pagination.tsx` có sẵn (đã dùng ở `MembersPage`) vào cả 2 trang, đổi bộ lọc/tìm kiếm thì tự quay về trang 1.
  - **Quản lý focus bàn phím cho `Dropdown.tsx`:** trước đây mở menu bằng bàn phím không chuyển focus vào panel (panel qua Portal nằm cuối DOM, Tab từ nút trigger đi thẳng qua phần còn lại của trang thay vì vào menu) — ảnh hưởng mọi nơi dùng Dropdown (menu tài khoản, chuông thông báo, hành động theo dòng trong bảng). Sửa theo đúng mẫu đã dùng ở `Modal.tsx`: focus phần tử đầu tiên trong panel khi mở, nhốt Tab/Shift+Tab trong panel, trả focus về nút trigger khi đóng.
  - Xác minh: `lint`/`typecheck`/`test --workspaces` sạch (không thêm cảnh báo mới), rebuild lại cả 9 image Docker liên quan để nạp đúng lockfile đã vá và mã nguồn frontend mới, Playwright e2e 6/7 qua ngay lần đầu + 1 qua ở lần thử lại (lỗi lặp lại đúng như mô tả đã biết ở `projects-and-tasks.spec.ts` — race điều kiện cập nhật cột Kanban, không liên quan các thay đổi trên).
- **22/08/2026 (Vá toàn bộ hạng mục còn lại sau đợt rà soát kiến trúc/bảo mật/testing — testing, cứng hoá backend, hạ tầng)** — Tiếp nối đợt vá 4 hạng mục ưu tiên cao ở trên trong cùng ngày, xử lý toàn bộ danh sách còn lại từ cùng đợt rà soát:
  - **Testing:** thêm unit test service-level cho 2 service từng gần như không có coverage: `customers.service.spec.ts`/`deals.service.spec.ts` (mở rộng) ở `crm-service` (tenant-scoping, cascade xoá deal khi xoá customer, race-condition khi xoá đồng thời), `attendance.service.spec.ts`/`leave-requests.service.spec.ts` ở `hrm-service` (race-condition check-in trùng ngày qua unique-constraint, khoá pessimistic khi duyệt/từ chối, chặn quyết định lại yêu cầu đã quyết định). Bổ sung 3 e2e spec mới (`e2e/tests/crm.spec.ts`, `hrm.spec.ts`, `analytics.spec.ts`) cho 3 module trước đây chưa có bất kỳ Playwright coverage nào — cả 3 đều xác minh sống, ổn định qua nhiều lần chạy lại (đã sửa 1 lỗi race thật phát hiện khi chạy chung cả bộ test trong `hrm.spec.ts`: neo vào response API thật thay vì đoán thời điểm UI cập nhật sau khi duyệt nghỉ phép — mirror cách `projects-and-tasks.spec.ts` đã làm với check-in). Thêm `coverageThreshold` (đặt theo số liệu coverage thực đo được, làm sàn chặn thụt lùi chứ không phải mục tiêu lý tưởng) vào 8 service backend + 3 package dùng chung; `apps/web` chỉ bật báo cáo coverage (cài `@vitest/coverage-v8`) KHÔNG đặt ngưỡng — coverage thực tế còn quá thấp (~10% do phần lớn `features/*` chưa có test) nên một ngưỡng ở đây sẽ không có ý nghĩa thực chất. CI (`.github/workflows/ci.yml`) đổi sang chạy `npm run test:coverage` (script mới ở root) để ngưỡng backend thực sự chặn CI khi coverage tụt.
  - **Cứng hoá backend:** (1) `/health` của cả 8 service (7 service nghiệp vụ + Gateway) chuyển từ liveness-only (`{status:'ok'}` cứng) sang `@nestjs/terminus` — ping thật kết nối chính (Postgres/TimescaleDB qua `TypeOrmHealthIndicator`, MongoDB qua `MongooseHealthIndicator`, Redis qua indicator tự viết cho Gateway/`analytics-service`) — đã xác minh sống bằng cách tắt hẳn dependency thật (Postgres/Redis) và xác nhận endpoint trả đúng 503 thay vì 200 giả; phát hiện và sửa luôn 1 lỗi thật trong lúc làm: `ioredis` mặc định xếp hàng lệnh khi mất kết nối (`enableOfflineQueue`) thay vì từ chối ngay, khiến health check dựa vào Redis "treo" vô thời hạn nếu không bọc timeout — đã bọc timeout ở cả 2 nơi dùng Redis cho health check. (2) Chặn brute-force đăng nhập THEO TÀI KHOẢN cụ thể (5 lần sai/15 phút, khác với rate-limit theo IP đã có ở Gateway) — đặt tại `iam-service` (nơi `dto.email` thực sự được parse) chứ không phải Gateway, vì Gateway chủ động tắt `bodyParser` để giữ tính chất reverse-proxy thuần (không tiêu thụ stream body trước khi forward). (3) Correlation ID xuyên suốt request: Gateway gán 1 ID duy nhất cho mọi request (giữ nguyên nếu client tự gửi sẵn), forward qua toàn bộ 7 service phía sau, `AllExceptionsFilter` dùng chung tự đọc lại và ghi kèm vào cả log lỗi lẫn body response (field cộng thêm `correlationId`, không đổi hành vi cũ) — xác minh sống: 1 request lỗi xuyên qua Gateway → `iam-service` giữ đúng 1 ID duy nhất ở cả 2 tầng. Phát hiện và sửa thêm 1 lỗi thật trong lúc làm: `rate-limit.middleware.ts` (đã có từ trước, không phải mới) thiết kế "fail-open" khi Redis lỗi nhưng chỉ xử lý được trường hợp Redis từ chối NGAY — một kết nối Redis "treo" (cùng nguyên nhân `enableOfflineQueue` ở trên) khiến middleware này không bao giờ gọi `next()`, làm TOÀN BỘ Gateway đứng im trong sự cố Redis thay vì fail-open như tài liệu code đã ghi — sửa bằng cách bọc timeout tương tự.
  - **Hạ tầng:** (1) Bổ sung Alertmanager (`infra/alertmanager/`) + 4 luật cảnh báo (`infra/prometheus/alert-rules.yml`: service mất kết nối, tỷ lệ lỗi 5xx cao, độ trễ p95 cao, Kafka consumer lag cao) — dùng lại đúng biểu thức PromQL đã có sẵn trong dashboard Grafana, chưa có kênh thông báo thật (Slack/email) vì đây là môi trường 1 máy học viên tự quản; đã xác minh SỐNG bằng cách tắt hẳn 1 service, chờ đủ chu kỳ đánh giá, xác nhận alert thật sự chuyển trạng thái "firing" và xuất hiện ở giao diện Alertmanager (không chỉ cấu hình đọc được, mà THẬT SỰ báo). (2) Ghim 6 image trước đây dùng tag `:latest` trôi (`timescaledb`, `minio`, `minio/mc`, `prometheus`, `grafana`, `kafka-exporter`) sang đúng digest (sha256) đang chạy/đã kiểm thử — tái tạo lại được chính xác, không phụ thuộc tag có thể đổi ý nghĩa sau này. (3) Thêm `scripts/backup.js`/`scripts/restore.js` (`npm run backup` / `npm run restore -- <thư-mục>`) sao lưu/phục hồi cả 8 nguồn dữ liệu (5 Postgres + TimescaleDB + MongoDB + MinIO, 2 bucket) — sao lưu thủ công (chưa có lịch cron), đã xác minh sống bằng 1 vòng backup → restore thật trên toàn bộ hệ thống đang chạy (bao gồm MongoDB dùng `--drop` ghi đè thật). (4) Làm rõ lại mô tả "cách ly qua `internal-net`" ở README.md — cơ chế thật là "không công bố port ra host", KHÔNG phải cô lập theo mạng (toàn bộ container, kể cả CSDL/observability, vẫn chung 1 mạng bridge phẳng duy nhất).
  - Xác minh cuối: `typecheck`/`lint`/`test:coverage --workspaces` sạch (ngưỡng coverage mới không có service nào rớt), toàn bộ 23 container (thêm `alertmanager` so với trước) healthy, Playwright e2e 11/11 qua sạch không cần thử lại (kể cả `projects-and-tasks.spec.ts`, dù trước đó trong ngày từng ghi nhận flaky nhiều lần).
- **24/08/2026 (rà soát toàn dự án lần 2 — lỗi có thể treo/sập hệ thống)** — Đợt rà soát độc lập với Tier 1/2/3 ở trên, dùng 8 hướng rà soát song song (IAM+Gateway, Project & Task, Document, Notification+Analytics, CRM+HRM, gói dùng chung+hạ tầng, Frontend, `ecap-mobile`), cố tình chỉ nhắm vào lỗi có thể **treo hoặc sập workflow** (không phải lỗi phong cách). Phát hiện gốc rễ: bản vá "bọc timeout quanh lệnh Redis" ngày 22/08/2026 chỉ áp dụng đúng 2/9 điểm thực sự cần — nguồn gốc phần lớn lỗi Nghiêm trọng dưới đây. Từ nay chi tiết đầy đủ từng đợt rà soát được gộp vào `Doc/RevisionHistory.md` (thay cho quy ước cũ "lưu trong lịch sử làm việc, không tạo file riêng") — mục này chỉ tóm tắt.
  - **Nghiêm trọng (7):** Kafka consumer (`notification-service`/`analytics-service`) không có `consumer.on(CRASH,...)` — Kafka mất kết nối kéo dài khiến consumer dừng vĩnh viễn, âm thầm, `/health` vẫn báo khoẻ; sửa bằng bắt sự kiện CRASH + tự khởi động lại với backoff mũ (tối đa 30s). `AuthService.login()` (iam-service) và `jwt-auth.middleware.ts` (Gateway, kiểm tra blacklist) gọi Redis không timeout — Redis lỗi khiến đăng nhập/MỌI request đã xác thực bị treo hàng chục giây; bọc timeout + fail-open. `MinioService.checkConnection()`/`putObject()` (document-service, hrm-service) không timeout (SDK `minio` tự nó không đặt timeout HTTP nào) — nghiêm trọng hơn ở `putObject()` khi giữ khoá `pessimistic_write` Postgres trong lúc "treo". `RedisService.getJson()`/`setJson()` (analytics-service) không timeout trên đúng đường dẫn nóng (`/analytics/summary`, AI insight). `ecap-mobile`: `tryAutoLogin()`/`_refresh()` ép kiểu cứng không `try/catch` bao quát — 1 response 200 sai hình dạng khiến app kẹt vĩnh viễn ở màn hình khởi động; sửa bằng bắt mọi lỗi, coi như "chưa đăng nhập".
  - **Nghiêm trọng vừa:** `OutboxPublisherJob` (project-task-service) không cô lập lỗi từng bản ghi — 1 bản ghi lỗi chặn toàn bộ hàng đợi sự kiện mọi tổ chức; `AttendanceService.checkOut()` (hrm-service) thiếu khoá `pessimistic_write` mà `checkIn()` đã có; `FilesService.remove()` (document-service) đọc `FileVersion` ngoài transaction (cùng lớp lỗi đã sửa ở `FoldersService.remove()` 25/07/2026 nhưng chưa áp dụng lại); `scripts/backup.js`/`restore.js` có rủi ro shell-injection khi nội suy thẳng mật khẩu/tên bucket vào `sh -c`, và 1 container down làm mất backup của bucket không liên quan; Gateway proxy REST thiếu `proxyTimeout`; `UsersService.deactivate()` gọi `blacklistUser()` không `try/catch` ngay sau khi DB đã commit; 3 lỗi frontend thật (`extractErrorMessage()` thiếu `Array.isArray`, phân trang không tự lùi trang sau khi xoá hết mục trang cuối, `TaskDetailModal` xoay vòng vô hạn nếu task bị xoá); `Deal.value` (crm-service) trả chuỗi thay vì số do thiếu transformer; `iam-service` `/health` chưa kiểm tra Redis.
  - **Cố ý chưa sửa** (không treo/sập hệ thống): cache-stampede nhẹ ở Analytics, giới hạn retry của `failed-events-consumer.service.ts`, `ParseUUIDPipe` chưa nhất quán trên mọi path param UUID, vài trang `ecap-mobile` chỉ bắt `ApiException` (chưa từng bị kích hoạt với backend thật) — và **cố ý không** thêm `proxyTimeout` cho WebSocket proxy (rủi ro cắt real-time hợp lệ lớn hơn lợi ích).
  - Xác minh: mỗi lỗi có 1 test hồi quy riêng (fake timer mô phỏng "treo", mock tuần tự mô phỏng race condition); `typecheck`/`lint` (bằng baseline) sạch; `test:coverage` toàn workspace (503 test) sạch — 3 service tụt ngưỡng coverage do code mới được bù bằng test mới thay vì hạ ngưỡng; `build` production sạch; rebuild 9 image Docker liên quan, 22 container healthy, curl trực tiếp xác nhận `iam-service` `/health` trả cả `database`/`redis`; Playwright e2e 11/11 qua, không cần thử lại lần nào. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "24/08/2026"; phần `ecap-mobile` thêm ở `Doc/ECAP_Mobile.md` §15.
- **25/08/2026 (rà soát toàn dự án lần 3 — mở rộng sang mọi lỗi logic, không chỉ treo/sập)** — 6 hướng rà soát song song (mã lỗi i18n+Gateway, Frontend, Project-Task+CRM, IAM+Document, HRM+Notification+Analytics, hạ tầng+`ecap-mobile`+e2e). Phát hiện chính: bản vá "cô lập lỗi từng bản ghi outbox" (22/08/2026) chỉ từng áp dụng cho `project-task-service`, chưa lan sang 4 service outbox còn lại dù chính file đó tự nhận là "mẫu tham chiếu"; `FilesService.remove()` (document-service) bản sửa 22/08 vẫn thiếu khoá `pessimistic_write` nên vẫn còn race với `uploadNewVersion()`; continuous aggregate TimescaleDB gộp nhóm theo ngày UTC thay vì GMT+7; Sidebar bị bỏ sót hoàn toàn khỏi rollout i18n; `ecap-mobile` áp dụng bản vá "bắt mọi lỗi ép kiểu" (22/08) không đồng bộ (chỉ 2/8 hàm gọi API của `ApiClient`) và có 1 lỗi cùng lớp tái diễn ở `gateway_config.dart`. Toàn bộ đã sửa, có test/kiểm tra tĩnh xác minh; vài hạng mục cố ý ghi nhận không sửa (đã có quyết định thiết kế từ trước, hoặc là đề xuất tính năng quan sát mới ngoài phạm vi sửa lỗi). Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "25/08/2026".
- **25/08/2026 (bổ sung — review bảo mật chuyên biệt, OWASP-style)** — 6 hướng song song (authN/session/token, authorization/IDOR, injection/XSS/deserialization, secrets+cấu hình hạ tầng, file/object storage, realtime+rate-limit+DoS), thay `security-review` skill (cần `git`, môi trường không có) bằng agent đọc mã nguồn trực tiếp. Đã sửa: rate-limit Gateway không áp dụng cho request thiếu/sai token; WebSocket 2 service không kiểm tra blacklist/quyền `analytics:view`; `GET /analytics/ai-insights?departmentId=` không xác thực thuộc tổ chức (rủi ro 1 tổ chức làm cạn hạn ngạch Gemini/Groq dùng chung của MỌI tổ chức khác); email đăng ký/mời/đăng nhập không chuẩn hoá hoa-thường; log Kafka rò email vào log thuần; ~13 cổng hạ tầng mở ra toàn mạng thay vì `127.0.0.1`; mật khẩu Grafana mặc định trùng mặc định chuẩn của chính Grafana. **Còn 1 lỗ hổng Nghiêm trọng CHƯA sửa**: rate-limit theo IP của Gateway có thể bị vô hiệu hoá hoàn toàn bằng cách kết nối thẳng cổng 3000 (bỏ qua Nginx) kèm header `X-Real-IP` tự đặt — cách sửa đúng cần đổi cấu hình mạng Docker/pipeline Nginx và kiểm thử sống, cố tình để lại cho 1 việc riêng. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "25/08/2026 (bổ sung)".
- **25/08/2026 (merge nhánh `frontend` của Nguyễn Lê Tiến)** — §3.3: ghi nhận đóng góp của Tiến — tính năng sắp xếp tuỳ chỉnh/lọc theo độ ưu tiên cho danh sách Dự án (`ProjectsListPage.tsx`, xem chi tiết ngay trên). Merge phát sinh xung đột ở 2 file (`Sidebar.tsx`, `ProjectsListPage.tsx`) do trùng vùng sửa với bản vá "tự lùi về trang cuối hợp lệ sau khi xoá dự án" (22/08/2026) — cả 2 bên đều được giữ lại (bổ sung cho nhau, không loại trừ nhau): `Sidebar.tsx` giữ nút thu gọn/mở rộng đã qua rà soát khả năng tiếp cận (nhánh Tiến không có thay đổi ở đoạn này); `ProjectsListPage.tsx` giữ cả state `orderedProjects`/kéo-thả của Tiến lẫn `useEffect` tự lùi trang. Nhóm thực hiện đồ án: Dương Minh Quang, Nguyễn Lê Tiến, Thiều Quang Thành.
- **26/08/2026 (rà soát toàn dự án lần 4)** — 6 hướng song song, ~30 phát hiện mới (2 Nghiêm trọng: `completeProject()`/`reopenProject()` nuốt lỗi + fabricate thành công giả; `FoldersService.remove()` thiếu khoá cùng lớp lỗi đã sửa ở `FilesService.remove()`), toàn bộ đã sửa theo yêu cầu chủ động của người dùng — kể cả mức Nhẹ. §3.3 cập nhật field `priority`/`leadUserId` chuyển từ localStorage sang cột thật (xem ngay trên). Phát hiện phụ trong lúc sửa: `ProjectsService.complete()` có sẵn test (22/07/2026) mong đợi ném lỗi khi thua race condition nhưng implementation lại âm thầm `return` — 1 error code đã khai báo sẵn nhưng chưa từng dùng, xác nhận đây là hồi quy; đã sửa đồng bộ với `archive()`. Gate cuối: `typecheck` root sạch, `test --workspaces` 573/573 pass (không tính `e2e`, thiếu script `test` từ trước), `flutter analyze` sạch. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "26/08/2026".
- **26/08/2026 (bổ sung — 5 đề xuất cải thiện sau lần rà soát 4)** — triển khai toàn bộ 5 đề xuất phòng ngừa (không chỉ vá lỗi đơn lẻ): (1)+(2) rà lại `features/projects/` và toàn bộ `features/*/api.ts` tìm thêm lỗi cùng lớp — không tìm thấy, xác nhận 2 lỗi gốc là điểm đơn lẻ; (3) tái cấu trúc `jwt-auth.middleware.ts` (Gateway) về 1 checkpoint `sendGatedResponse()` duy nhất sau khi phát hiện đây là nhánh early-return rate-limit thứ 4 bị bỏ sót (3 nhánh trước đã vá riêng lẻ ở 2 đợt khác nhau) — về cấu trúc không còn cách thêm nhánh mới mà quên rate-limit; (4) viết `scripts/check-hardcoded-vietnamese.js` + bước CI mới (`lint:i18n-strings`) tự động phát hiện chuỗi tiếng Việt sót ngoài i18n — chạy lần đầu bắt được 24 vi phạm thật (2 báo động giả đã suppress), phần lớn phát sinh mới từ chính tính năng priority/lead vừa thêm; (5) thêm prop `preventCloseWhilePending` dùng chung cho `Modal.tsx`, áp dụng cho 4 modal đã tự vá + 8 modal khác cùng lỗ hổng vừa tìm thêm khi rà toàn bộ `<Modal`. Gate cuối không đổi: 573/573 test, `check-hardcoded-vietnamese.js` thoát mã 0. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "26/08/2026 (bổ sung)".
- **27/08/2026 (rà soát riêng phần vừa triển khai + kiểm tra bảo mật)** — chỉ nhắm vào các file thay đổi ở 2 mục trên (không lặp lại rà soát toàn dự án lần 5). Tự viết script đối chiếu key/placeholder i18n phát hiện 25 key sót TỪ TRƯỚC (không liên quan đợt sửa gần đây) ở `dashboard.json`/`projects.json` — đã dịch bổ sung vi/en/ja. 5 hướng song song (1 hướng riêng cho bảo mật theo yêu cầu): bảo mật sạch (1 ghi nhận Nhẹ — `leadUserId` không xác minh thuộc đúng tổ chức, cùng hạn chế đã ghi nhận từ 25/07 tại `TasksService.assign()`, bổ sung chú thích tương tự); backend logic sạch trừ 1 lỗi Nhẹ còn sót ở `AttendanceService.checkOut()` (biến `workDate` dùng cho object-key/outbox-payload vẫn tính lại độc lập thay vì lấy từ bản ghi thật — cùng lớp lỗi "sai ngày qua nửa đêm" vừa sửa hôm qua, chỉ không còn ảnh hưởng việc tìm bản ghi nên chưa lộ ra); frontend Projects và Modal rollout đều sạch (Modal có 2 ghi nhận Nhẹ không sửa — `ConfirmDialog` chưa có guard nhưng vô hại, và đánh đổi "không đóng được modal nếu request treo vô thời hạn" nay được ghi chú rõ); **phát hiện 1 lỗi Nghiêm trọng vừa trong chính công cụ `check-hardcoded-vietnamese.js` mới hôm qua** — bộ xoá comment không nhận biết regex literal, khiến 1 pattern như `/^https?:\/\//` bị hiểu nhầm là mở đầu comment `//`, âm thầm làm mất mọi nội dung còn lại của dòng (kể cả chuỗi tiếng Việt thật sự) mà không báo lỗi — đã sửa bằng cách nhận diện regex literal theo ngữ cảnh (ký tự/từ khoá đứng trước dấu `/`), có test riêng xác nhận. Gate cuối: 573/573 test, `check-hardcoded-vietnamese.js` thoát mã 0, script đối chiếu i18n mới sạch tuyệt đối. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "27/08/2026".
- **27/08/2026 (bổ sung — push GitHub thất bại)** — nguyên nhân là `npm run lint` (bước bắt buộc trong CI) có 5 lỗi thật, không chỉ warning: `no-useless-catch` ở `features/projects/api.ts` (try/catch chỉ để rethrow, từ Fix CRITICAL 1 ngày 26/08), `prefer-const` ở `ProjectsListPage.tsx` (code gốc từ nhánh merge Tiến), `react/no-unescaped-entities` ở `RecentActivityFeed.tsx` (dấu `"` thẳng trong JSX text). Bài học quy trình: 2 đợt sửa gần đây (26-27/08) chỉ gate bằng `typecheck`+`test`, chưa từng chạy `lint` — 2 công cụ kiểm tra độc lập, qua cái này không đảm bảo qua cái kia. Từ nay gate cuối luôn gồm cả 3. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "27/08/2026 (bổ sung)".
- **29/08/2026 (bổ sung — unit test thất bại sau khi lint đã sạch)** — không phải test hỏng: cả 573 assertion cũ vẫn pass 100%, `jest` thoát mã 1 vì `coverageThreshold.global.branches` (55%) của `notification-service` tụt xuống 49.57%. 3 khoảng trống cộng dồn: `event-notification-builder.ts` (3 case CRM-lite/HRM-lite thêm 04-05/08 chưa từng có test), `notifications.service.ts` (`markAsRead`/`markAllAsRead` chưa từng có test), `redis.service.ts` (nhánh reject thật của `withTimeout()` chưa test) — 2 trong 3 có từ trước, 1 phát sinh từ đợt thêm cơ chế tự khởi động lại Kafka consumer (26/08). Sửa bằng 14 test mới, không đổi code sản phẩm nào; nhánh lên 60.68%, `test:coverage` root sạch cả 12 workspace. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "29/08/2026".
- **29/08/2026 (bổ sung — merge nhánh frontend của Tiến lần 2)** — 7 file conflict Git thật (`Modal.tsx`, `ProjectsListPage.tsx`, `RecentActivityFeed.tsx`, 4 file JSON i18n dashboard/projects en+ja) cộng 5 hồi quy ngữ nghĩa KHÔNG có dấu conflict (Git tự gộp sai vì 2 bên sửa không chồng dòng): `EditProjectModal.tsx` merge tự lặp đôi JSX gây lỗi cú pháp (`TS2657`); `ProjectCard.tsx`/`ProjectDetailPage.tsx` bị lùi về đọc `priority`/`leadUserId` từ `localStorage` thay vì trường thật `project.priority`/`project.leadUserId` (đúng lớp lỗi MAJOR Fix 3 26/08 tái xuất hiện) và tự khai báo lại `priorityMeta` thay vì gọi `projectPriorityMeta()` dùng chung; `EditProjectModal.tsx.handleSubmit()` không gửi `priority`/`leadUserId` lên server (chỉ ghi localStorage) — sửa dự án qua modal báo thành công nhưng không đổi gì thật; 4 chuỗi tiếng Việt hardcode mới (`Sidebar.tsx`/`TaskCard.tsx`/`TaskDetailModal.tsx`/`TaskStatusDonut.tsx`); `DashboardPage.tsx` dùng khoá `'90d'`/`'1y'` cho `daysMap` trong khi `DateRangeOption` đã đổi thành `'7d'|'30d'|'quarter'` ở nơi khác (backend từ chối `'1y'` bằng `BadRequestException`, xác nhận qua `range.util.spec.ts`). Riêng `RecentActivityFeed.tsx`: 2 bên độc lập viết 2 cách dịch khác nhau cho cùng tính năng — chọn giữ bản badge màu của Tiến, xoá `verbs`/`targets`/`activityCount` (key chết). Gate cuối: `lint`+`lint:i18n-strings`+`typecheck` sạch, `test -w apps/web` 18/18, `test:coverage` root 12/12 workspace pass. Bài học: bắt buộc chạy đủ lint+typecheck+test ngay sau resolve conflict, không chỉ xoá dấu `<<<<<<<`. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "29/08/2026 (bổ sung)".
- **15/09/2026 (rà soát lại sau khoảng nghỉ 2 tuần)** — quay lại dự án, gate `lint:i18n-strings` phát hiện 102 chuỗi tiếng Việt hardcode trên 16 file `apps/web` — một đợt code mới của Tiến (thuần frontend: Documents thêm chế độ xem lưới/danh sách + thao tác hàng loạt + `FolderShareModal.tsx` mới; HRM thêm badge đi muộn/đúng giờ + xem ảnh chấm công người khác; CRM thêm cảnh báo deal sắp quá hạn; vài chỗ nhỏ ở Notifications/Kanban) merge sạch không xung đột Git nhưng chưa từng qua `lint:i18n-strings`. Dịch toàn bộ bằng 3 agent song song theo khu vực tính năng, thêm khoá mới vào cả vi/en/ja theo đúng quy ước namespace hiện có. Đọc kỹ để dịch phát hiện thêm 5 lỗi thật, đã sửa: `DealCard.tsx` tô đỏ "sắp quá hạn" cả deal đã `WON`/`LOST`; `DashboardPage.tsx` có 1 khối tính lại KPI/2 biểu đồ hoàn toàn phía client (đè lên kết quả Analytics Service) không hề có chú thích giải thích — bổ sung chú thích, đồng thời sửa `allProjectsQuery` cứng `limit: 100` (đúng lớp lỗi đã sửa ở Tier 1 22/08 cho trang Dự án, tái diễn ở đây) lên `limit: 500`, và sửa 1 dòng chú thích cũ (28/07) nay đã sai (khẳng định bộ lọc phòng ban không ảnh hưởng biểu đồ Xu hướng — thực ra khối tính lại phía client khiến nó CÓ ảnh hưởng); `FileTable.tsx` không xoá `selectedFileIds` khi đổi thư mục — thao tác hàng loạt có thể âm thầm nhắm vào tệp không còn hiển thị; `DocumentsPage.tsx` kéo-thả nhiều tệp cùng lúc chỉ âm thầm lấy tệp đầu tiên, không báo — thêm toast; `AttendancePage.tsx` tính giờ check-in theo timezone trình duyệt thay vì GMT+7 dù chú thích khẳng định ngược lại — đúng lớp lỗi đã rà soát/sửa TOÀN DỰ ÁN ngày 22/07/2026 (`formatDate`/`formatTime`, `lib/utils.ts`) nhưng tái diễn ở component mới, sửa bằng `Intl.DateTimeFormat({timeZone: 'Asia/Ho_Chi_Minh'})`. Vài phát hiện khác cố ý ghi nhận không sửa (mức Nhẹ/rủi ro thấp) — xem chi tiết đầy đủ ở `Doc/RevisionHistory.md` mục "15/09/2026". Gate cuối: `lint`+`lint:i18n-strings`+`typecheck`+`test:coverage` (root) đều sạch, không hồi quy so với 29/08/2026.
- **15/09/2026 (phản hồi GVHD)** — Giảng viên hướng dẫn (GVHD) gửi 4 góp ý sau khi xem báo cáo/demo, người dùng phê duyệt triển khai cả 4 trong cùng 1 lượt:
  1. **Lỗi logic "Nghỉ phép" cho phép chọn ngày trong quá khứ** — `NewLeaveRequestModal.tsx` trước đó gọi `DatePicker` với prop `minDate` nhưng component `DatePicker.tsx` **khai báo `minDate` trong kiểu props mà không hề dùng tới trong thân component** (dead prop) — không ô ngày nào bị khoá, người dùng chọn tự do bất kỳ ngày nào kể cả đã qua; backend (`LeaveRequestsService.create()`) cũng không có kiểm tra tương ứng. Sửa ở cả 2 tầng (không chỉ chặn UI — theo đúng nguyên tắc "backend không bao giờ tin dữ liệu chỉ được validate ở frontend" đã áp dụng xuyên suốt dự án): (a) `DatePicker.tsx` — nối lại `minDate` vào cả lưới ngày (khoá + làm mờ ô trước `minDate`), `handleSelectDay()`, và nhánh gõ tay `handleManualInput()`; (b) `NewLeaveRequestModal.tsx` — tính `minDate` bằng `getTodayGmt7DateString()` (hàm mới trong `lib/utils.ts`, mirror `toGmt7DateString()` backend đã có từ 22/07/2026, dùng `Intl.DateTimeFormat({timeZone:'Asia/Ho_Chi_Minh'})` — không dùng `Date.getHours()`/`.getFullYear()` theo đúng kỷ luật múi giờ đã lập từ đợt sửa lỗi toàn dự án 22/07/2026), thêm kiểm tra `startDate < todayGmt7`/`endDate < startDate` trước khi gọi API; (c) `LeaveRequestsService.create()` (hrm-service) — thêm kiểm tra tương đương (so sánh chuỗi ISO, không parse `Date`), mã lỗi mới `LEAVE_START_DATE_IN_PAST`. Phát hiện phụ khi viết test: 1 test có sẵn hardcode `startDate: '2026-09-01'` — do đồng hồ hệ thống thật của môi trường đã tiến sang 09/2026, giá trị này vô tình trở thành ngày QUÁ KHỨ thật, sẽ bị chính bản vá này chặn nhầm; sửa bằng helper `futureDateStr(daysFromNow)` tính ngày tương đối lúc chạy test thay vì hardcode tuyệt đối.
  2. **Nhầm lẫn RBAC — "Admin" vs "Org Admin"** — không phải lỗi code: rà soát trực tiếp `packages/common-dto/src/enums/permission.enum.ts` (`DefaultRoleName`) và `RolesService.seedDefaultRoles()` xác nhận hệ thống chỉ có đúng 3 vai trò được lập trình (`Org Admin`/`Manager`/`Employee`); không có vai trò nào tên "Admin" độc lập — nhãn "Quản trị" chỉ là tên mục menu, không phải tên vai trò. "Super Admin" (vai trò thứ 4 trong bảng cũ) chưa từng được lập trình, chỉ là khái niệm định hướng ghi từ lúc khởi tạo tài liệu (18/07/2026). Đã làm rõ tại `General_idea.md` §4 (bổ sung cột "Trạng thái" cho bảng vai trò + đoạn giải thích), xem chi tiết đầy đủ ngay tại `General_idea.md` §4 (không lặp lại ở đây vì bản chất là sửa tài liệu, không phải sửa mã nguồn).
  3. **Lịch công ty (ngày lễ + sự kiện, dành cho Org Admin)** — tính năng hoàn toàn mới, thiết kế MVP có chủ đích: 1 permission duy nhất `calendar:manage` (không tách VIEW/MANAGE — chỉ Org Admin cần dùng, kế thừa tự động qua `Object.values(PERMISSIONS)`, không thêm vào mảng quyền của Manager/Employee), 1 entity `CalendarEvent` (`apps/hrm-service/src/entities/calendar-event.entity.ts`: `organizationId`, `title`, `description?`, `type: CalendarEventType` enum mới `HOLIDAY | EVENT`, `startDate`/`endDate` kiểu `date`, `createdByUserId`) đặt trong `hrm-service` (không tạo service mới — cùng nhóm "HRM-lite" với chấm công/nghỉ phép, tái dùng hạ tầng Outbox/module sẵn có). CRUD đầy đủ (`calendar-events.controller.ts`/`.service.ts`/`.module.ts`, DTO mirror `leave-requests`), `findAll()` lọc chồng lấn khoảng ngày bằng `LessThanOrEqual`/`MoreThanOrEqual` của TypeORM. 2 event Kafka mới (`calendar_event.created`/`calendar_event.deleted`, topic `KAFKA_TOPICS.HRM`) — chỉ phát, chưa có consumer nào tiêu thụ (để ngỏ cho tính năng thông báo tương lai, không phải thiếu sót). Route Gateway `/api/v1/calendar-events` thêm vào nhóm proxy hrm-service có sẵn. Frontend: `CalendarPage.tsx` (lưới tháng, dưới `/admin/calendar`, tab mới trong `AdminPage.tsx`) + `CalendarEventModal.tsx`, hook TanStack Query chuẩn (`useCalendarEventsQuery`/`useCreate`/`useUpdate`/`useDeleteCalendarEvent`) trong `features/admin/`. **Giới hạn đã biết**: tổ chức đã tồn tại từ trước (kể cả tổ chức demo) sẽ KHÔNG tự động có quyền `calendar:manage` trên vai trò Org Admin của họ — đúng tiền lệ đã áp dụng cho các đợt bổ sung permission mới của CRM-lite/HRM-lite trước đây (quyền mới không tự "vá ngược" vào role đã seed sẵn) — cần `PATCH /roles/:id/permissions` thủ công 1 lần nếu muốn thử tính năng trên tổ chức demo cũ.
  4. **"Quên mật khẩu"** — luồng hoàn toàn mới, cả trang lẫn logic, theo đúng mẫu bảo mật chống-dò-email (anti-enumeration) đã thiết lập từ đợt review 22/07/2026 (`DUMMY_PASSWORD_HASH` ở `login()`). Backend (`iam-service`): entity `PasswordResetToken` (mirror `RefreshToken` — id bản ghi CHÍNH LÀ `tokenId` nhúng trong JWT, nhưng ký bằng secret RIÊNG `jwt.resetSecret`/`JWT_RESET_SECRET`, khác hẳn access/refresh secret; dùng 1 lần qua cột `usedAt`, không cần Redis blacklist vì token sống ngắn ~30 phút và không có khái niệm "thu hồi sớm"). `EmailService` mới (`nodemailer`) — constructor chỉ dựng transporter khi `SMTP_HOST` khác rỗng, mirror đúng triết lý "cấu hình ngoài tuỳ chọn, rỗng là trạng thái hợp lệ" đã áp dụng cho `GEMINI_API_KEY`/`GROQ_API_KEY` (analytics-service) — khác ở chỗ SMTP chưa cấu hình/gửi thất bại KHÔNG được phép làm `forgotPassword()` thất bại (nuốt lỗi, chỉ ghi log link reset thẳng ra log server — vẫn demo được đầy đủ không cần tài khoản email thật). `AuthService.forgotPassword()` LUÔN trả về thành công chung chung bất kể email có tồn tại hay không (không tạo token/không gửi email nếu không tìm thấy user hoặc user đã bị vô hiệu hoá, nhưng response ra ngoài giống hệt nhau). `AuthService.resetPassword()` dùng 1 mã lỗi CHUNG DUY NHẤT `PASSWORD_RESET_TOKEN_INVALID` cho cả 3 nguyên nhân (sai chữ ký/hết hạn/đã dùng rồi) — cố ý không tách riêng để không lộ trạng thái token trên 1 endpoint công khai; đặt lại mật khẩu thành công sẽ xoá TOÀN BỘ `RefreshToken` hiện có của user (đăng xuất khỏi mọi thiết bị — chỉ cần xoá bản ghi Postgres, không cần ghi thêm Redis blacklist vì đây vẫn là nguồn sự thật chính theo đúng thiết kế `revokeRefreshToken()` có sẵn). Hạ tầng: thêm service `mailhog` (`infra/docker-compose.yml`) — SMTP giả lập cho dev/demo, có giao diện web (`127.0.0.1:8025`) xem lại email đã "gửi", không gửi ra ngoài thật; `iam-service` trỏ `SMTP_HOST=mailhog` mặc định trong compose. Frontend: `ForgotPasswordPage.tsx`/`ResetPasswordPage.tsx` mới (route `/forgot-password`, `/reset-password?token=...`), liên kết "Quên mật khẩu?" mới ở `LoginPage.tsx`; `ForgotPasswordPage` luôn chuyển sang màn xác nhận "đã gửi" sau khi submit thành công (không phân biệt được email có tồn tại hay không, đúng thiết kế backend); `ResetPasswordPage` đọc `token` từ query string, thiếu token thì hiện hướng dẫn xin liên kết mới thay vì 1 form chắc chắn sẽ lỗi khi gửi.
  - **Xác minh:** mục 1 — 10/10 test `leave-requests.service.spec.ts` pass (bổ sung 2 test mới). Mục 3 — 10/10 test `calendar-events.service.spec.ts`, `tsc --noEmit` sạch cho `hrm-service`/`gateway`/`apps/web`. Mục 4 — 19/19 test mới trong `auth.service.spec.ts` (forgotPassword 3 case, resetPassword 6 case, cộng 10 test `login`/`parseDurationMs` có sẵn), route dev-server `/forgot-password`/`/reset-password`/`/login` xác nhận trả `200`. Gate cuối cùng cho toàn bộ 4 mục: `npm run build:libs` sạch, `npm run typecheck` (root, cả 9 service + `apps/web`) sạch, `npm run lint` (root) 0 lỗi (chỉ còn warning nền cũ không đổi), `npm run lint:i18n-strings` sạch (125 file), `npm run test` (root, `--if-present`, đúng script CI dùng) — toàn bộ workspace pass (iam-service 64/64, hrm-service 53/53, các service/gói còn lại không đổi so với 29/08/2026), `npm run build -w apps/web` production thành công (2 chunk mới `ForgotPasswordPage`/`ResetPasswordPage` tách riêng đúng theo `React.lazy()`).
  - Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "15/09/2026 (phản hồi GVHD)".
- **16/09/2026 (merge nhánh frontend của Tiến lần 3)** — 23 file conflict Git thật (69 khối, `AttendancePage.tsx` một mình 23 khối — hoá ra chỉ 1 nguyên nhân lặp lại: cả 2 phía đặt tên khác nhau cho cùng khái niệm i18n) trải khắp HRM/Documents/CRM/Notifications/i18n `apps/web`, xử lý bằng 4 agent song song theo khu vực tính năng + 2 file (`DatePicker.tsx`, `NewLeaveRequestModal.tsx`) tự giải quyết trực tiếp vì gắn liền bản vá "Nghỉ phép chọn được ngày quá khứ" 15/09. Phát hiện 1 hồi quy "im lặng" ngay trong lúc gộp (`DatePicker.tsx`: 2 bên độc lập thêm cùng 1 cơ chế disable ngày, merge sạch để lại `const isDisabled` khai báo trùng — lỗi biên dịch thật) và 2 bug thật do các agent tìm thấy khi đọc kỹ để merge (`LeaveRequestsPage.tsx` gọi `parseLeaveReason()` thiếu tham số `t`; `notifications/utils.tsx`'s `cleanNotificationMessage()` gọi `.toUpperCase()` lên sai vị trí, không viết hoa được mã hash UUID). Chạy lại toàn bộ gate sau khi gộp xong lộ thêm 3 vấn đề KHÔNG nằm trong vùng conflict nào: `NotificationBell.tsx` dùng sai 2 prop của `Dropdown` (`align="end"` không tồn tại, đúng phải `"right"`; `contentClassName` đúng phải `panelClassName`) — lỗi biên dịch thật; 2 test trong `notification-service` lỗi thời so với tính năng lọc-theo-tiền-tố bằng RegExp đã có sẵn trong `findForUser()`; 83 chuỗi tiếng Việt hardcode mới trên 10 file `apps/web` khác (cùng lớp phát hiện như đợt "rà soát lại sau khoảng nghỉ" 15/09) — xử lý bằng 4 agent song song khác, xác nhận và xoá hẳn (không chỉ ignore) các nhánh so-khớp-tên-vai-trò-tiếng-Việt vì `Role.name` không bao giờ có thể là tiếng Việt trong hệ thống hiện tại. Cuối cùng, `coverageThreshold.functions` (30%) của `packages/common-dto` tụt xuống 28.57% do cấu trúc (mỗi enum mới thêm theo thời gian mà không có test kéo % xuống dần) — lấp bằng 1 file test mới xác nhận giá trị của toàn bộ enum/hằng số dùng chung. Gate cuối: `lint:i18n-strings` sạch (129 file), `typecheck`/`lint`/`test`/`test:coverage` (root) sạch toàn bộ 12 workspace, `build -w apps/web` production thành công. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "16/09/2026".
- **16/09/2026 (tính năng mới: Super Admin)** — Lần đầu triển khai vai trò "Super Admin" (định hướng từ 18/07/2026, xác nhận chưa lập trình lúc rà soát 15/09/2026). Phạm vi cố ý giới hạn ở quản lý vòng đời entity `Organization` trong `iam-service` — không mở rộng sang dữ liệu nghiệp vụ của 6 service còn lại, giữ nguyên bất biến đa-tổ-chức hiện có. Tránh sửa `InternalAuthGuard` (bắt buộc `x-org-id` không rỗng) bằng cách tạo 1 Organization "hệ thống" (`isSystem: boolean`, cột mới) chỉ để an cư tài khoản Super Admin, cộng cột `User.isSuperAdmin: boolean` (tách biệt hoàn toàn khỏi Role/Permission theo tổ chức). `AuthContext`/`JwtAccessPayload` thêm field `isSuperAdmin`, forward qua header nội bộ mới `x-is-super-admin`. Guard mới `SuperAdminGuard`/`@RequireSuperAdmin()` (`packages/common-guard`, mirror `PermissionsGuard` nhưng tách riêng), chỉ đăng ký `APP_GUARD` trong `iam-service`. Khoá/mở khoá 1 tổ chức qua `Organization.isActive` (cột mới) — `AuthService.login()`/`refresh()` gộp kiểm tra vào chung nhánh chống-đoán-tài-khoản hiện có (không lộ "tổ chức bị khoá" khác "sai mật khẩu"), khoá còn chủ động blacklist Redis access token của mọi user trong tổ chức (mirror `UsersService.deactivate()`). Bootstrap tài khoản Super Admin đầu tiên hoàn toàn qua biến môi trường (`SUPER_ADMIN_EMAIL`/`PASSWORD`, để trống = tắt tính năng) lúc `iam-service` khởi động, không có luồng đăng ký qua API. API mới `/api/v1/platform-admin/*` (list/get/deactivate/reactivate organizations, stats). Frontend: khu vực hoàn toàn riêng `/platform-admin` (`PlatformAdminPage.tsx`), không dùng `AppShell` hiện có; `ProtectedRoute.tsx` tự điều hướng 2 chiều giữa Super Admin và người dùng thường. Gate: `platform-admin.service.spec.ts`/`super-admin-bootstrap.service.spec.ts`/`super-admin.guard.spec.ts` mới (16 test), `iam-service` 13 suite/77 test pass, gate tổng chạy chung với mục merge ở trên. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "16/09/2026 (bổ sung)".
- **16/09/2026 (bổ sung lần 3 — container Docker cũ + lỗi mojibake + thay dữ liệu E2E)** — Người dùng báo "không thấy thay đổi vừa merge/Super Admin" — nguyên nhân là 9 container ứng dụng đang chạy image build từ 24/08/2026 (3 tuần trước), không phải lỗi merge. Rebuild lộ thêm 1 lỗi thật: `notification-service` (image cũ) còn dùng quy ước `MONGO_URI` ghép sẵn, không đọc được 5 biến `MONGO_HOST/PORT/...` mà `docker-compose.yml` đã đổi sang từ 26/08. Sửa lỗi tên file tải lên bị mojibake (Busboy giải mã `filename` multipart theo Latin-1 nhầm byte UTF-8) bằng `decodeMulterFilename()` (`apps/document-service`), chạy trước `sanitizeFileName()`. Thay 22 dự án + 12 khách hàng rác do Playwright e2e sinh ra bằng 12 khách hàng + 24 deal CRM thật (tên công ty Việt Nam đa dạng, phục vụ demo tính năng AI Insight — xác nhận lại dùng Gemini + Groq, không phải Grok/xAI); vá nốt dấu tiếng Việt còn thiếu ở phòng ban/dự án/tên nhân viên sót từ trước khi Tiến sửa dấu. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "16/09/2026 (bổ sung lần 3)".
- **17/09/2026 (phân quyền 3 cấp + 15 nhân viên mới)** — Phát hiện vai trò "admin" người dùng mô tả chính là `Manager` sẵn có (`DEFAULT_ROLE_PERMISSIONS`) — vấn đề thật chỉ là gate `/admin/*` (`hasAdminRole()`) so khớp theo TÊN vai trò thay vì QUYỀN, chặn nhầm Manager. Đổi sang `canAccessAdminArea(permissions)`, đọc quyền thật qua `usePermissions()` (giải mã trường `permissions[]` có sẵn trong JWT access token, trước đây chưa từng đọc ở frontend). Giới hạn Project/Task/Customer hiển thị theo "được giao" cho Employee, tái dùng `PROJECT_CREATE`/`TASK_DELETE`/`CUSTOMER_CREATE` làm tín hiệu phân biệt Employee/Manager thay vì thêm permission mới; `Department` thêm cột thật `managerId` (thay suy đoán sai trước đây theo tên vai trò). `Customer.ownerUserId` (đã có, chỉ gán lúc tạo) nay đổi được + hiển thị "Phụ trách". Phát hiện + sửa 1 lỗi 500 thật ở `PATCH /users/:id` (`User.roles` eager + `pessimistic_write` → Postgres từ chối khoá dòng qua outer join). Mở rộng 8 → 23 nhân viên kèm lịch sử chấm công 6 tuần (chèn thẳng `hrm_db`, API check-in không thể lùi ngày) + đơn nghỉ phép thật (phát hiện luật chặn ngày quá khứ qua chính lúc chạy). Kiểm thử sống bằng tài khoản Employee/Manager/Org Admin thật, không chỉ đọc code. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "17/09/2026".
- **24/09/2026 (nhập Excel hàng loạt + Analytics nâng cao: Diagnostic/Anomaly Detection/Recommendation Engine)** — Bổ sung §19: nhập nhân viên hàng loạt qua Excel (`ImportEmployeesModal.tsx`, tái dùng nguyên vẹn `POST /users/invite`); Layer 2 Diagnostic drill-down (`GET /analytics/drill-down`, cột `fact_task_events.due_date` mới); Layer 3 Anomaly Detection — service **Python/FastAPI đầu tiên** của dự án (`apps/ml-service`, scikit-learn `IsolationForest`, Postgres riêng `postgres-ml`); Layer 5 Recommendation Engine mở rộng "Nhận xét AI" có sẵn (`POST /analytics/ai-insights` mới, `GET` cũ không đổi) thêm "Kế hoạch hành động" khi có dữ liệu bất thường. 2 lỗi thật phát hiện qua viết `pytest` tích hợp cho `ml-service` (thiếu ép kiểu `::uuid[]` khi bind mảng vào `ANY()`; `contamination='auto'` của scikit-learn flag 25-44% nhân viên trên dữ liệu nhiễu thuần túy — đổi sang tỷ lệ cố định 10%). Layer 4 (Forecasting)/Layer 6 (What-if)/Demo Data Scenario Generator cố ý chưa làm, ghi nhận Tier 4 trong `Doc/Upgrade.md`. Gate cuối sạch toàn workspace + `pytest` 18/18; Playwright e2e xác nhận sống cả 4 luồng qua Gateway. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "24/09/2026".
- **25/09/2026 (bổ sung §19.6 — khắc phục sau phản hồi trực tiếp trên hệ thống thật)** — Người dùng phản hồi 2 vấn đề khi xem tổ chức demo thật: dữ liệu rác E2E tích luỹ trong Quản trị > Thành viên/Chấm công, và không thấy tính năng Anomaly Detection/Recommendation Engine đâu cả. Điều tra ra 4 nguyên nhân độc lập: (1) 4 khoá dịch trong "Hoạt động gần đây" viết thể bị động trong khi feed luôn hiển thị tên theo `actorId` — đọc ngược nghĩa; (2) gốc rễ dữ liệu rác — bộ E2E test đăng nhập thẳng bằng tài khoản Org Admin demo, mọi dữ liệu test tạo ra ghi vào chính tổ chức đang trình bày; tách hẳn sang 1 tổ chức E2E riêng (`scripts/seed-e2e.js`); (3) permission `ml:view` không cách nào tự cấp được cho tổ chức chỉ có 1 Org Admin (guard chặn tự nâng quyền không có lối thoát) — thêm route Super Admin mới (`PATCH /platform-admin/organizations/:id/roles/:roleId/permissions`) giải quyết triệt để, không làm yếu guard; (4) `User` là entity duy nhất chưa có API xoá cứng — bổ sung `DELETE /users/:id` (chỉ cho tài khoản đã vô hiệu hoá). Đã dọn 5 khách hàng + 17 tài khoản rác thực tế trong tổ chức demo. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "25/09/2026".
- **28/09/2026 (§20 — Nhắn tin nội bộ)** — Tính năng mới hoàn toàn: nhắn tin 1:1 + nhóm/kênh giữa thành viên cùng tổ chức, mục từng được nêu 17/09/2026 nhưng chưa từng đặc tả/lập trình. Service mới `apps/messaging-service` (NestJS, Postgres riêng, mirror scaffold `crm-service`) — cố ý KHÔNG dùng Kafka/Outbox (không service nào khác cần tiêu thụ) và KHÔNG xây `dim_user` cục bộ (rút kinh nghiệm trực tiếp từ đợt dọn dữ liệu ma `USER_DELETED` §19.6). WebSocket riêng (`/ws/messaging`, mirror `notifications.gateway.ts`). 3 permission mới (`message:view`/`send`/`manage_group`). Frontend cả web lẫn `ecap-mobile` (tab thứ 7, lần đầu dùng real-time thay vì polling trên mobile). Xác minh sống qua Gateway thật: dedup 1:1, tạo nhóm 3 người, gửi tin, đếm/đánh dấu đã đọc, đúng luật uỷ quyền quản lý nhóm. 2 phát hiện thật khi xác minh: thiếu `createdBy` trong `GET /conversations` (đã sửa) và permission mới cần rebuild `iam-service` + cấp thủ công 1 lần cho tổ chức demo (đúng lớp giới hạn đã biết như `ml:view`). Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "28/09/2026 (tiếp — Nhắn tin nội bộ)".
- **03/10/2026 (§21 — Tái cấu trúc điều hướng, Lịch công ty, phát hiện nghỉ phép qua chat, ERR_EMPTY_RESPONSE)** — 6 hạng mục theo yêu cầu trực tiếp, triển khai song song bằng 6 agent: (1) Sidebar chính đổi thành icon-rail cố định, mở rộng khi trỏ chuột vào; "Trang chủ" gộp Dự án/Tài liệu/Khách hàng qua 1 sidebar phụ, route giữ nguyên. (2) Trang Thông báo riêng bị xoá, dropdown chuông trở thành giao diện duy nhất (phân trang, đánh dấu đã đọc + điều hướng SPA, mở rộng tại chỗ nếu không có link). (3) Lịch công ty rời khỏi Quản trị, gộp vào Nghỉ phép (60:40) — đổi hẳn mô hình phân quyền: ai cũng xem/tạo được sự kiện thường, chỉ Org Admin/Manager tạo được ngày lễ chính thức, sửa/xoá dựa trên so sánh cấp bậc snapshot lúc tạo (không so tên vai trò); thêm 2 trang xem lịch sử theo từng nhân viên (`/attendance/:userId`, `/leave-requests/:userId`) dùng tham số `userId` đã có sẵn ở backend từ trước. (4) Phát hiện cụm từ ngày/giờ tiếng Việt trong tin nhắn (cả web lẫn `ecap-mobile`) bằng regex thuần, hiện chip "Hẹn lịch nghỉ" chỉ trên tin của chính người gửi, tạo đơn nghỉ thật qua API sẵn có. (5) Gateway tắt hẳn HTTP keep-alive (ép `Connection: close` mọi response) để chấm dứt lỗi `ERR_EMPTY_RESPONSE` sau khi hệ thống chạy rảnh rỗi. Gate cuối sạch toàn bộ 6 nhánh gộp lại (34 test mới ở web, 14 ở hrm-service, 14 ở ecap-mobile); kiểm thử sống xác nhận đúng ma trận phân quyền lịch + tra cứu lịch sử theo nhân viên. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "03/10/2026".
- **16/10/2026 (§22 — Danh mục sản phẩm + Kho hàng, gán mặt hàng cho khách hàng, xu hướng thị trường)** — Bổ sung theo yêu cầu trực tiếp: thiếu phần phân tích xu hướng thị trường nên xây mới toàn bộ chuỗi "sản phẩm → kho → mua hàng của khách → phân tích" chứ không chỉ 1 danh mục đơn lẻ. Service mới `apps/inventory-service` (NestJS, Postgres riêng `postgres-inventory`, mirror scaffold `crm-service`) với 6 entity: `ProductCategory`, `Product` (ảnh lưu MinIO bucket riêng `inventory-products`, presigned URL mirror `document-service`), `Warehouse`, `WarehouseStock`, `StockMovement` (`StockMovementType` mới: `IN`/`OUT`/`ADJUSTMENT`), `CustomerPurchase` (gán mặt hàng cho từng khách hàng CRM — `customerId` tham chiếu chéo service qua Kafka, không gọi HTTP nội bộ, đúng quy ước toàn dự án). Logic kho dùng đúng mẫu khoá bi quan + re-check trong transaction đã có tiền lệ ở `DealsService.updateStage()`/`TasksService.updateStatus()` (`StockService.recordMovementInTransaction()`): `INSERT ... ON CONFLICT DO NOTHING` để "upsert rồi khoá" 1 dòng tồn kho có thể chưa tồn tại, từ chối tạo `OUT`/giảm tồn khi số dư sẽ âm (`STOCK_INSUFFICIENT`), xoá Kho/Danh mục/Sản phẩm đều có guard chặn khi còn tồn kho hoặc còn lịch sử mua hàng tham chiếu. 8 permission mới (`product:view/manage`, `warehouse:view/manage`, `customer_purchase:view/create/update/delete`) gán cho Manager (đầy đủ) và Employee (xem + tạo/sửa mua hàng, không xoá), seed tự động qua `DEFAULT_ROLE_PERMISSIONS` có sẵn. Tích hợp Analytics: 2 event Kafka mới (`product.created/deleted`, `customer_purchase.created/deleted`, topic `inventory.events`) được `analytics-service` tiêu thụ ghi vào hypertable TimescaleDB mới `fact_product_sales` (tự khởi tạo qua `schema-bootstrap.ts`, cùng mẫu idempotent `ON CONFLICT (time, event_id) DO NOTHING` như các fact-table khác), 2 endpoint phân tích mới `GET /analytics/product-sales-trend` (7d/30d) và `GET /analytics/top-products`; frontend thêm 2 biểu đồ mới (`ProductSalesTrendChart`, `TopProductsChart`) vào `AnalyticsPage.tsx` và 1 khối lịch sử mua hàng (`CustomerPurchaseHistory.tsx`) vào `CustomerDetailPage.tsx`. Gateway: route proxy mới nhóm `inventory` (xác nhận không trùng tiền tố qua `matchesPrefix()`), healthcheck + Prometheus scrape job riêng. Frontend web: 2 trang mới `/products` (lưới sản phẩm, tìm kiếm debounce 300ms + lọc không dấu tiếng Việt phía client, lọc danh mục phía server, mirror `CustomersListPage.tsx`) và `/warehouse` (bảng tồn kho + lịch sử biến động, modal ghi nhận nhập/xuất/điều chỉnh tự tính dấu số lượng phía client trước khi gửi — backend vẫn là nơi thực thi quy tắc dấu thật sự), cả 2 không gặp lại lỗi sidebar đè nhau đã sửa ở §21.1 (xác nhận bằng cách tái dùng đúng layout `AppShell`/`nav-items.ts` có sẵn, không tự viết sidebar riêng). Dữ liệu demo: `scripts/seed-inventory.js` mới (19 sản phẩm máy tính/linh kiện PC-laptop cùng 1 chủ đề theo đúng yêu cầu, 5 danh mục, ảnh thật tải từ Wikimedia Commons chuyển sang WebP để giảm dung lượng — tổng 944 KB cho 19 ảnh, có bảng nguồn/giấy phép đầy đủ trong báo cáo agent — 26 lượt mua hàng trải 30 ngày để biểu đồ xu hướng có dữ liệu thật). Gate cuối: 41 test mới `inventory-service`, ~26 test mới/sửa `analytics-service` (151 tổng), `typecheck`/`lint`/`lint:i18n-strings` sạch toàn bộ 11 project TypeScript (kể cả service mới), `docker compose config` xác nhận cú pháp/biến môi trường đúng. **Giới hạn đã biết**: chưa xác minh SỐNG qua Gateway thật (Docker Desktop không chạy được trong môi trường làm việc lúc hoàn thành tính năng) — xem §22.8.
- **24/10/2026 (§23 — Chat bot nội bộ RAG + tool-calling, KẾ HOẠCH)** — Theo yêu cầu bàn bạc trước khi code: chốt mô hình lai sau khi thảo luận trực tiếp — RAG thật (vector search qua `pgvector`) chỉ cho Tài liệu, còn Dự án/Task/Chấm công/Nghỉ phép dùng tool-calling của LLM gọi thẳng API Gateway công khai bằng JWT người hỏi (không vector-hoá dữ liệu đổi liên tục, không tái tạo RBAC ở nơi thứ hai). §23 viết chi tiết: service mới `apps/chatbot-service` (Conversation/Message, permission `chatbot:use`), endpoint `search-chunks` mới đặt trong `document-service` (giữ logic phân quyền tài liệu đúng 1 nơi), 5 tool MVP, dùng lại Gemini/Groq + `text-embedding-004` đã có. Chưa có dòng code nào — mục này thuần kế hoạch, theo dõi thêm ở `Upgrade.md` Tier 5.
- **24/10/2026 (§24 — Nhận diện khuôn mặt cho Chấm công)** — Đảo ngược có chủ đích quyết định "KHÔNG nhận diện khuôn mặt" ở §17, theo yêu cầu trực tiếp, bàn bạc trước (verify 1:1 + cảnh báo mềm, không chặn check-in/out — không phải identify 1:N hay chặn cứng). `apps/ml-service` bổ sung `app/face.py` (model pretrained có sẵn, không tự train) + bảng `face_enrollments` + 4 endpoint `/api/v1/ml/face/*` (dùng lại permission `attendance:checkin`, không thêm permission mới). `hrm-service`: `Attendance` thêm 4 cột `checkIn/checkOutFaceMatchScore`/`checkIn/checkOutFaceMatched`, mirror chính xác mô hình cờ mềm GPS on-site/off-site đã có (client gửi điểm thô, server tự tính lại cờ `matched` từ ngưỡng riêng, không tin thẳng boolean từ client). Frontend: khối "Nhận diện khuôn mặt" mới ở `ProfilePage.tsx` (opt-in bắt buộc tick đồng ý), tái dùng `CheckInCamera.tsx` (`mode="enroll"`) cho bước chụp ảnh đăng ký, `FaceMatchBadge` mới mirror `OnSiteBadge` ở `AttendancePage.tsx`/`AttendanceDetailPage.tsx`. 1 lỗi thật phát hiện khi tự kiểm thử sống: điểm tự-so-khớp-với-chính-mình (ca phổ biến nhất) vượt nhẹ khoảng `[-1,1]` lý thuyết do sai số làm tròn float32, bị validate từ chối thẳng bằng lỗi 400 — vô hiệu hoá hoàn toàn check-in thật; sửa bằng cách kẹp (clamp) giá trị lệch nhỏ về đúng biên. Sau đó kiểm thử chéo bằng 2 agent độc lập (backend/bảo mật + frontend/UX) theo yêu cầu — phát hiện **1 lỗi NGHIÊM TRỌNG mà toàn bộ gate trước đó không bắt được**: chuẩn hoá đầu vào 2 LẦN (model ONNX đã tự chứa `Sub(127.5)→Mul(1/128)` trong graph, code lại áp thêm lần nữa) khiến verify() báo "khớp" với BẤT KỲ ai (~0.9+) — test tự-so-khớp không thể phát hiện vì 2 phía cùng 1 embedding; sửa + thêm test hồi quy so 2 người khác nhau (điểm 0.02–0.22 sau khi sửa). Cùng đợt sửa: từ chối JPEG cắt cụt (tránh giải mã trên vùng nhớ cũ), giới hạn 5MB + thu nhỏ 640px + đổi endpoint sang `def` thường (chống chậm/treo cả service), timeout 5s cho verify ở frontend, dọn `face_enrollments` khi xoá tài khoản, `extractErrorMessage()` nhận dạng lỗi `{detail}` của FastAPI, ghim commit SHA + checksum cho model lúc build. Cố ý không ký HMAC điểm khớp (cùng mức tin cậy như cờ GPS đã chấp nhận). Gate cuối: 36 test `ml-service` (pipeline thật với model/ảnh mẫu thật, không mock), 115 test `hrm-service`, 38 test `apps/web`, `typecheck`/`lint`/`lint:i18n-strings`/`build` sạch toàn workspace. Xác minh sống qua Gateway thật (tài khoản demo + 1 tổ chức thử nghiệm riêng): đăng ký → xem trạng thái → verify tự-so-khớp (score ~1.0, matched=true) → xoá đăng ký, và check-in thật có đúng điểm khớp trong cả 2 trường mới. Chi tiết đầy đủ: §24.
- **24/10/2026 (§23 triển khai + §25 giảm tải RAM + 2 lỗi cũ phát hiện qua kiểm thử sống)** — §23 viết lại từ kế hoạch thành mô tả thực tế: chatbot đặt trong `analytics-service` (không tạo service mới), RAG trong `document-service` lưu vector dạng mảng số thực (không `pgvector`), job lập chỉ mục định kỳ thay cho sự kiện Kafka, bảng kiểm thử chéo + lỗi đã vá ở §23.8. Sửa lỗ hổng phân quyền thư mục con trong thư mục `restricted` (§23.3, cập nhật §3.4). §25 mới: giới hạn RAM máy ảo WSL2/MongoDB/Kafka/ml-service, profile `observability`, cổng chỉ IPv4. Sửa 2 lỗi có từ 15/09/2026 của "Quên mật khẩu": thiếu `/auth/forgot-password`/`/auth/reset-password` trong danh sách route công khai của Gateway (người chưa đăng nhập bị 401) và `JWT_RESET_SECRET` rỗng trong `infra/.env`. Chi tiết: `RevisionHistory.md` mục 24/10/2026.
- **24/10/2026 (rà soát cuối toàn hệ thống)** — §8: rate limit Gateway chuyển sang đếm theo người dùng (300 request/phút; chưa đăng nhập vẫn theo IP, 100 request/phút). §23.8 bổ sung 6 lỗi phát hiện ở rà soát cuối (4 lỗi phân quyền tài liệu, giới hạn tần suất `search-chunks`, 2 lỗi giao diện chatbot). §25 bổ sung nhịp healthcheck Kafka. Dữ liệu kiểm thử tái sử dụng: `Mock_data.md`. Chi tiết: `RevisionHistory.md` mục 24/10/2026 (tiếp).
- **25/10/2026 (merge Frontend2 + khắc phục CI)** — Merge 6 commit nhánh Frontend2 (tách component frontend, endpoint mới `PATCH /leave-requests/:id/cancel` để nhân viên tự hủy đơn nghỉ phép đang chờ duyệt). CI đỏ từ 11/10/2026 do `inventory-service` chép ngưỡng coverage 45/55/45/45% của `crm-service` trong khi số đo thật 39/35/40/29% — đặt lại theo số đo thật (quy ước §10/§11). 102 chuỗi tiếng Việt viết thẳng sau merge đã chuyển sang i18n. Chi tiết: `RevisionHistory.md` mục 25/10/2026.
- **25/10/2026 (§26 — CDC Debezium, merge `test-cdc` + rà soát chéo)** — Merge bản thử nghiệm CDC của Thiều Quang Thành (`51dcf6b`): Debezium đọc WAL bảng `outbox_events` của `project-task-service` qua Outbox Event Router, đóng gói thành profile tuỳ chọn `cdc` (tắt mặc định) với 2 script `scripts/cdc-on.ps1`/`cdc-off.ps1` có thứ tự bước bảo đảm không mất sự kiện. Sửa 2 lỗi cấu hình khiến bản thử nghiệm chưa đưa sự kiện nào tới consumer (trường timestamp đòi INT64; converter bọc schema làm message vào DLQ). Rà soát chéo xác nhận 9 vấn đề, sửa trong `775c518` — gồm lỗi có từ trước mức CAO: Kafka chưa từng ghi vào volume (`KAFKA_LOG_DIRS`), tạo lại container là mất hết topic/offset (§26.6). Cập nhật khối trạng thái, §4.1, §14, cuối §25; thêm §26. Số đo: độ trễ CDC 0,40–0,62 giây so với polling khoảng 2,0 giây; 1.862 và 416/416 sự kiện không mất. Chi tiết: `RevisionHistory.md` mục 25/10/2026 (tiếp).
- **26/10/2026 (§27 — Danh sách nhân viên & kho ảnh nhận diện, KẾ HOẠCH)** — Thêm §27 (chưa có dòng code nào): trả lời có bằng chứng 3 câu hỏi hiện trạng (kho khuôn mặt chỉ lưu embedding ở `ml-service`/`face_enrollments`, không lưu ảnh gốc; ảnh chấm công ở bucket `hrm-attendance` lưu vô thời hạn; chỉ chính chủ sửa được; nhập Excel §19.1 chưa có ảnh, chưa cập nhật được người đã có; hồ sơ cá nhân web còn giả lập số điện thoại/nút Lưu/avatar). Chốt 15 quyết định: lưu ảnh nhận diện gốc trong bucket private `ml-face-references`, chỉ đọc qua proxy có nhật ký; avatar tách riêng (`iam-avatars`, presigned TTL ngắn); đồng ý lưu phía server, ảnh tải hộ/nhập ở trạng thái `PENDING_CONSENT` không dùng để so khớp, tự huỷ sau 30 ngày; phạm vi Manager theo `departmentId` trong JWT, chỉ với Employee phòng mình; kiểm tra trùng 1:N (≥ 0,5 chặn, 0,35–0,5 cảnh báo); nhập Excel + ZIP có bước xem trước và báo cáo lỗi; mật khẩu tuỳ chọn + email kích hoạt, bỏ `Password123!`; xoá dữ liệu khuôn mặt khi vô hiệu hoá. Cập nhật căn cứ pháp lý sang Luật 91/2025/QH15 + Nghị định 356/2025/NĐ-CP (cần đối chiếu toàn văn). Giai đoạn 0 sửa trước 2 lỗi có sẵn của `ml-service` (nạp model lười không khoá dưới giới hạn 1 GB; truy vấn khuôn mặt chưa lọc `organization_id`). Đối chiếu đủ 42 mục rà soát phản biện độc lập (§27.15). Thêm ghi chú cuối §24, cập nhật khối trạng thái. Chi tiết: `RevisionHistory.md` mục 26/10/2026.
- **26/10/2026 (§28 — Tài liệu theo phạm vi dự án & phạm vi dữ liệu của Manager, ĐÃ TRIỂN KHAI)** — Thêm §28: định nghĩa chung "thuộc dự án" (người phụ trách/thành viên/người tạo, giao Task tự thêm thành viên) và `resolveDataScope()` 3 cấp Employee < Manager (phòng ban trong JWT) < Org Admin cho Dự án/Công việc, Tài liệu, CRM, HRM, Analytics, Danh bạ; chính sách tài liệu theo dự án (thư mục cấp gốc gắn dự án, cây toàn công ty ai cũng xem nhưng chỉ Org Admin ghi, cờ `canWrite` cho thư mục/tệp, RAG dùng chung bộ lọc); 3 read-model + 3 sự kiện mới của Document Service, backfill không chặn consumer; phạm vi ở đường ghi (lỗi cao IDOR ghi theo id, lỗi trung bình ghi đè tệp toàn công ty — tìm ra ở vòng rà soát); gỡ thành viên còn Task chưa xong → 409; 3 script dữ liệu (migration, 20 tài liệu mẫu, giao khách hàng demo cho phòng Kinh doanh); kết quả kiểm thử (92/92 đường ghi, 17/17, 28/28, mock-data 01–08) và giới hạn đã biết. Thêm dòng trỏ tới §28 ở §3.3, §3.4, §4.6, §4.7, §6, §16, §17, §19.2, §23.3 (giữ nguyên nội dung cũ).
- **26/10/2026 (§27 — ĐÃ TRIỂN KHAI giai đoạn 0–5)** — Thêm §27.16: cách làm thực tế theo từng giai đoạn, 8 chỗ khác kế hoạch (khoá riêng cho detector, mã NV chữ hoa + index thường, resync `roles_changed` thay script 1 lần, Modal thay drawer, `fflate` thay JSZip, huỷ riêng ảnh chờ, `malloc_trim`, đổi ảnh mẫu CI sang ảnh NASA phạm vi công cộng), 8 lỗi tìm được ở vòng kiểm thử độc lập và đã sửa — nặng nhất là lỗi CAO toàn hệ thống: Gateway để lọt header tin cậy do client tự gửi khi JWT không có giá trị tương ứng (`x-department-id`), nay xoá mọi header tin cậy trước khi đặt lại từ JWT. Kết quả: pytest ml-service 64, jest Gateway 42, sống 45/45 + hồi quy 195/195 + giả mạo header 10/10 bị chặn, RAM ml-service 579–645 MiB. Thêm dòng ở §6 (xoá header tin cậy) và cuối §24; cập nhật khối trạng thái đầu file và đầu §27. Chi tiết: `RevisionHistory.md` mục 26/10/2026 (tiếp 2).
- **28/10/2026 (§29 — Xem trước tài liệu trong ứng dụng, dọn kho tài liệu demo, chụp ảnh nhận diện bằng camera, ĐÃ TRIỂN KHAI)** — Thêm §29: mọi lối "xem tệp" (bảng, lưới, mục "Tài liệu" của dự án, chip nguồn Chat bot) mở `FilePreviewModal`; Word (`docx-preview` 0.4.0), Excel (SheetJS, 500 × 50) và PowerPoint (bản giản lược chữ) dựng ngay trong trình duyệt, kèm thiết kế an toàn (trần 15 MB, chốt ZIP + trần `word/document.xml` 5 MB và trang tính 20 MB, `.docx` trong iframe sandbox không script + CSP riêng, lọc liên kết, không `innerHTML` cho xlsx/pptx, `.txt/.csv` vẫn bị ép `attachment`); dọn kho demo (15 tệp mẫu, 2 tệp `.txt` công ty thay bằng PDF/DOCX thật, 1 thư mục rỗng, 85 object MinIO mồ côi 3,73 MiB → 22 tệp, 286 đoạn RAG); "Chụp bằng camera" cho ảnh nhận diện tải hộ và dự phòng `capture` trên điện thoại. Rà soát độc lập tìm 1 lỗi mức CAO (CSS injection qua `docx-preview` đổi giao diện cả ứng dụng, phủ lớp che nút đóng, gọi máy chủ ngoài) và 3 lỗi trung bình (spinner kẹt, Escape đóng mọi Modal chồng nhau, nội dung tài liệu công ty sai so với hệ thống) — đã sửa; vòng tích hợp sửa thêm các mục thấp và bỏ `vendor-pdf` khỏi lần tải đầu (/login 1.449 → 852 kB JS). Thêm dòng trỏ ở §3.4, cuối §27.16, §28.10, §28.11; cập nhật khối trạng thái. Chi tiết: `RevisionHistory.md` mục 28/10/2026.
- **28/10/2026 (§23.9, §24 — điểm khuôn mặt do máy chủ ký, hiển thị phần trăm, hướng dẫn Trợ lý ECAP)** — ml-service ký điểm tương đồng kèm hash ảnh và hạn dùng, hrm-service chỉ nhận điểm qua token (đổi quyết định "không ký" cũ); giao diện báo ngay phần trăm/ngưỡng hoặc lý do sau khi chấm công, thêm nút "Thử nhận diện"; lời chào chatbot nói rõ làm được/chưa làm được, thay câu gợi ý không có dữ liệu trả lời.
- **04/11/2026 (§30 — Loại nghỉ, kiểm tra đơn và số dư phép, lịch làm việc, kỳ công, bảng công ở máy chủ, ngoại lệ chấm công, ĐÃ TRIỂN KHAI)** — Thêm §30: `leave_type` (ANNUAL/SICK/UNPAID) và quy tắc trừ số dư; `create()` kiểm tra ngày làm việc, trùng đơn, vượt số dư trong giao dịch có khoá theo người; số dư do máy chủ tính (thực hưởng = phép cơ bản + thâm niên + điều chỉnh) và bảng `leave_balance_adjustments` chỉ thêm; `work_schedules` và loại lịch "Ngày làm bù"; bảng công tháng tính ở `hrm-service` (`computeMonth`, ký hiệu X/Q/LN/P/OM/KL/L/V), khoá và mở khoá kỳ có snapshot, sửa tay có ghi chú; tab Ngoại lệ; `dim_user.joined_at`, `dim_user.is_active`; 12 mã lỗi mới; `npm run seed:attendance` và kịch bản 11. Sửa các chỗ cũ ở §14, §17. Kiểm chứng: Jest 1.461, Vitest web 218, pytest 67 (tổng 1.746), Playwright 18/18, kịch bản 01–11 đạt (kịch bản 10 chỉ phần không dùng ảnh), `flutter test` 27/27 (chưa chạy trên thiết bị thật).
- **29/11/2026 (§4.4, §11, §22.8, §31 — rà soát trước bảo vệ)** — §11: CI build đủ 12 image (thêm `messaging-service`, `inventory-service`, `ml-service`). §22.8 và khối trạng thái: bỏ ghi chú lỗi thời "Kho chưa xác minh sống qua Gateway" (kịch bản 05 đạt 27/27 qua Gateway từ 24/10/2026). Thêm §31: `assertOrganizationUser()` qua `dim_user` cho giao việc, thêm thành viên, người phụ trách dự án (404 `USER_NOT_FOUND`, độ trễ 1,8–2,4 giây với người vừa mời); kịch bản `12-performance.js` và số đo (13 API đọc p95 14–35 ms, dashboard trung vị 171/128 ms); sửa 3 chỗ phụ thuộc ngày chạy ở `11-timesheet.js` và 1 test web; §31.7 + §4.4: lỗi bảng tổng hợp Phân tích bị hụt dữ liệu (cửa sổ làm mới 3 ngày) — Analytics làm mới toàn bộ khi khởi động; 3 test Playwright phụ thuộc môi trường; múi giờ 3 aggregate trên máy demo giữ UTC. Tổng kiểm thử 1.754, Playwright 18/18. Chi tiết: `RevisionHistory.md` mục 29/11/2026.
- **08/12/2026 (§32 — vai trò theo phạm vi dữ liệu, cây phòng ban, vai trò tự tạo, bản demo tách riêng)** — phạm vi gắn vào vai trò (JWT `dataScope`/`departmentIds`), vai trò Giám đốc, `departments.parent_id`, API vai trò tự tạo, chức danh; hệ thống trống mặc định, bản demo qua `infra/.env.demo` + `demo-seed`; gỡ bộ Nội thất An Gia.

### `Mock_data.md`

- 24/10/2026: khởi tạo tài liệu — tài khoản theo vai trò, bộ file mẫu, 9 kịch bản kiểm thử sống kèm kết
  quả mong đợi, cơ chế dọn dẹp và kết quả đợt nghiệm thu toàn hệ thống.
- 26/10/2026: tài liệu theo phạm vi dự án + phạm vi dữ liệu của Manager — mục 2 thêm 3 script dữ liệu (migration,
  20 tài liệu mẫu, giao khách hàng demo); mục 4.4 cây thư mục gắn dự án + 7 kiểm tra mới của 04; mục 4.7 thay
  đổi của 08; mục 9 (mới) kết quả chạy lại và các kiểm tra sống của đợt.
- 26/10/2026 (tiếp): danh sách nhân viên & kho ảnh nhận diện — mục 4.9 (mới) kịch bản `10-employee-directory.js`
  và cách sinh thư mục ảnh `ECAP_FACE_FIXTURES` (ảnh khuôn mặt không nằm trong repo); mục 10 (mới) kết quả chạy
  và kiểm tra giả mạo header qua Gateway.
- 28/10/2026: xem trước tài liệu trong ứng dụng, dọn kho tài liệu demo, chụp ảnh nhận diện bằng camera — mục 2:
  `seed.js` không còn tải 15 tệp `.txt/.csv` mẫu, `migrate-project-documents.js` tải "Nội quy làm việc.pdf"/"Sổ tay
  nhân viên.docx" từ `scripts/seed-assets/company-docs/` và xoá 2 tệp `.txt` cũ, ghi số liệu tài liệu demo hiện có
  (22 tệp, 7 thư mục, 12 tệp / 286 đoạn RAG); mục 11 (mới) kết quả chạy lại 01–07, 10 và các kiểm tra sống của đợt.
- **28/10/2026 (mục 12)** — Thêm tổ chức demo thứ hai Nội thất An Gia (`npm run seed:noi-that`): cách tạo, tài khoản, dữ liệu, kết quả lần chạy đầu.
- **04/11/2026 (mục 4.10, 13)** — Thêm kịch bản `11-timesheet.js` (loại nghỉ, lịch làm việc, kỳ công, ngoại lệ; chỉ tổ chức kiểm thử), lệnh `npm run seed:attendance` và kết quả chạy lại 01–11, Playwright 18/18 (`Technical_Spec.md` §30).
- **29/11/2026 (mục 4.3, 4.11, 5, 14)** — Kịch bản 03 thêm 5 kiểm tra người ngoài tổ chức (tài khoản `otherOrg` trong `lib.js`, biến `ECAP_OTHER_ORG_EMAIL`); kịch bản mới `12-performance.js` (số đo hiệu năng, chỉ đọc); sửa 3 chỗ phụ thuộc ngày chạy của `11-timesheet.js`; kết quả chạy lại 01–07 (phần 1), 09, 11, 12 và Playwright 18/18; ghi chú làm mới bảng tổng hợp sau `seed:inventory` ở mục 2 (`Technical_Spec.md` §31).
- **08/12/2026 (mục 1, 2, 12)** — Bản demo tách riêng (`infra/.env.demo`, container `demo-seed`), seed có cây phòng ban, Giám đốc, vai trò "Kế toán", chức danh, hậu tố email cố định; gỡ bộ Nội thất An Gia.

### `Wireframe.md`

- **18/07/2026** — Khởi tạo tài liệu `Wireframe.md`: mô tả wireframe văn bản cho toàn bộ màn hình MVP (Đăng nhập/Đăng ký, App Shell, Dashboard, Dự án & Công việc, Tài liệu, Thông báo, Báo cáo & Phân tích, Quản trị), phác thảo trước màn hình Chấm công (Phase 2), và ghi chú responsive.
- **21/07/2026** — Cập nhật sau đợt code review toàn diện: bỏ bộ lọc "Phòng ban" khỏi danh sách dự án (§4.1) và trang Báo cáo & Phân tích (§7, đổi bảng chi tiết từ "theo phòng ban" sang "theo dự án"); làm rõ Modal Chia sẻ tài liệu (§5) trong MVP chỉ mang tính hiển thị, chưa phải access-control thực sự. Lý do: `Project`/`Task` không lưu `departmentId`, và `FileShare` hiện chưa được service enforce như quyền truy cập — xem Technical_Spec.md §14 để biết chi tiết và hướng phát triển.
- **22/07/2026** — Bổ sung sau phản hồi kiểm thử thực tế của người dùng trên bản build đã sửa lỗi ngày 22/07/2026 (xem Technical_Spec.md để biết chi tiết kỹ thuật đầy đủ):
  - §2 (App Shell): ô tìm kiếm Topbar từ chỗ chỉ là placeholder tĩnh ("sắp ra mắt") trở thành tìm kiếm tổng hợp thật (client-side, theo Dự án/Công việc/Thành viên/Thư mục); menu `[Tên user ▾]` mở thêm mục "Hồ sơ cá nhân" (trước đó bị khoá/không làm gì).
  - §5 (Tài liệu): bổ sung khả năng mở/xem tệp trực tiếp trong tab trình duyệt (click tên tệp hoặc mục "Xem tệp"), tách biệt với "Tải xuống" (luôn ép lưu file).
  - §11 (mới): trang Hồ sơ cá nhân — hiển thị dữ liệu thật của người dùng đang đăng nhập, không bịa field mới ngoài entity `User` đã đặc tả.
- **22/07/2026 (review toàn dự án)** — Sau đợt walkthrough toàn bộ dự án theo vai trò giảng viên phản biện (ClaudeRule.md mục 6) và sửa lỗi theo mức độ nghiêm trọng (chi tiết kỹ thuật đầy đủ ở Technical_Spec.md, mục review 22/07/2026), phần thay đổi có ảnh hưởng trực tiếp tới UI:
  - §8 (Quản trị > Thành viên): hành động `⋮` bổ sung "Kích hoạt lại" cho tài khoản đã bị vô hiệu hoá (trước đó không có đường quay lại nào qua giao diện).
  - Không có màn hình/luồng UI mới nào khác phát sinh từ đợt review này — phần lớn phát hiện và sửa lỗi nằm ở tầng backend (RBAC, race condition, xác thực, xử lý dữ liệu) hoặc là sửa lại đúng hành vi đã đặc tả (ví dụ: mở tệp trực tiếp không còn im lặng bị chặn bởi popup blocker) thay vì thay đổi giao diện.
- **25/07/2026 (review vòng 2)** — Đợt walkthrough lần 2 theo cùng quy trình (chi tiết kỹ thuật đầy đủ ở Technical_Spec.md, mục review 25/07/2026). Thay đổi có ảnh hưởng trực tiếp tới UI:
  - **§10 (Ghi chú Responsive):** hành vi "Sidebar thu gọn còn icon" ở breakpoint tablet (`768px–1023px`) đã có trong đặc tả từ 18/07/2026 nhưng CHƯA từng được lập trình (hạ tầng state đã có sẵn nhưng không nơi nào gọi tới) — phát hiện qua đợt review này, nay đã lập trình đúng đặc tả: tự thu gọn khi vào khoảng tablet, tự mở lại khi ra khỏi khoảng đó, TRỪ khi người dùng đã tự tay bật/tắt sidebar thủ công (giữ nguyên lựa chọn của người dùng, không tự ý ghi đè).
  - Thông báo lỗi validate dữ liệu đầu vào (vd nhập sai định dạng email, mật khẩu quá ngắn ở form Mời thành viên/Đăng ký tổ chức) trước đó hiện bằng tiếng Anh — nay hiện bằng tiếng Việt, đúng ClaudeRule.md mục 1 (không phát sinh màn hình/luồng mới, chỉ đổi nội dung thông báo lỗi đã có).
  - Không có màn hình/luồng UI mới nào khác — phần lớn phát hiện của đợt này (leo thang đặc quyền RBAC, nguy cơ sập tiến trình Gateway, sai lệch KPI, hạ tầng Docker/seed script) đều thuộc tầng backend, không đổi giao diện.
- **28/07/2026 (nâng cấp chất lượng Frontend)** — Đợt nâng cấp đầu tiên trong loạt nâng cấp đã lên kế hoạch (chi tiết kỹ thuật đầy đủ ở Technical_Spec.md, mục 28/07/2026). Không có màn hình/bố cục mới nào — thay đổi chủ yếu là chia nhỏ bundle theo route (không ảnh hưởng giao diện), bộ kiểm thử E2E mới, và khả năng tiếp cận (a11y): mọi modal/dialog trong ứng dụng giờ quản lý focus đúng chuẩn (focus vào bên trong khi mở, "nhốt" Tab trong dialog, trả focus khi đóng — không thấy được bằng mắt nhưng thay đổi hành vi thao tác bằng bàn phím), thêm liên kết "Bỏ qua tới nội dung chính" (ẩn, chỉ hiện khi Tab tới), và một loạt `aria-label` cho các control trước đó chỉ nhận diện được bằng mắt (ma trận phân quyền, tìm kiếm, avatar người phụ trách...).
- **28/07/2026 (Dead Letter Queue)** — Hạng mục thứ 2 trong loạt nâng cấp (chi tiết kỹ thuật ở Technical_Spec.md §4.5). Duy nhất 1 thay đổi UI-visible: §8 (Quản trị hệ thống) có thêm tab "Sự kiện lỗi hệ thống".
- **28/07/2026 (Access-control tài liệu theo thư mục)** — Hạng mục thứ 3 (chi tiết kỹ thuật ở Technical_Spec.md, mục cùng tên). §5 (Tài liệu) cập nhật: biểu tượng khoá cho thư mục "Hạn chế truy cập", menu `⋮` của thư mục có thêm "Hạn chế truy cập"/"Mở cho cả tổ chức" và "Quản lý chia sẻ" (chỉ hiện với người tạo thư mục/Org Admin), modal chia sẻ (cả thư mục lẫn tệp) có thêm lựa chọn chia sẻ theo Phòng ban bên cạnh Người dùng.
- **28/07/2026 (KPI theo phòng ban)** — Hạng mục thứ 4 và cuối cùng trước tính năng AI (chi tiết kỹ thuật ở Technical_Spec.md §4.6). §3 (Dashboard) và §7 (Báo cáo & Phân tích) đều có lại bộ lọc "Phòng ban" (từng bị gỡ 21/07/2026) — không áp dụng cho biểu đồ xu hướng theo tuần (giới hạn kỹ thuật). Nhân tiện sửa lại mô tả sai lệch ở §7 (nguồn dữ liệu thực tế là `fact_task_events`, không phải continuous aggregate như bản mô tả cũ).
- **28/07/2026 (Kiểm tra tổng thể hệ thống — "ultimate check")** — Trước khi bắt đầu tính năng AI, thực hiện kiểm tra toàn diện toàn hệ thống (chi tiết kỹ thuật đầy đủ ở Technical_Spec.md, mục cùng ngày). Duy nhất 1 thay đổi UI-visible: §8 (Quản trị hệ thống) — tab "Sự kiện lỗi hệ thống" có thêm cột "Phạm vi" (xem §8 ở trên) sau khi phát hiện một nhóm lỗi DLQ trước đó vô hình hoàn toàn với giao diện.
- **28/07/2026 (Nhận xét AI)** — Hạng mục đầu tiên của loạt nâng cấp tính năng AI (chi tiết kỹ thuật ở Technical_Spec.md §4.7). §7 (Báo cáo & Phân tích) có thêm thẻ "Nhận xét AI" với nút bấm theo yêu cầu (không tự động) — xem §7 ở trên. Không có màn hình/luồng UI mới nào khác.
- **05/08/2026 (CRM-lite)** — Hạng mục thứ hai trong 2 hạng mục mở rộng còn lại sau khi dự án chuyển sang mô hình 3 người (chi tiết kỹ thuật ở Technical_Spec.md §16). §12 (mới): danh sách khách hàng + Kanban pipeline bán hàng 6 giai đoạn cho từng khách hàng — khác Kanban Công việc (§4.2) ở chỗ 4 giai đoạn đầu di chuyển tự do qua lại lẫn nhau, chỉ "Thắng"/"Thua" là trạng thái cuối.
- **05/08/2026 (HRM-lite, tiếp)** — Hạng mục cuối cùng trong danh sách mở rộng đã thống nhất ban đầu (chi tiết kỹ thuật ở Technical_Spec.md §17). §9 viết lại hoàn toàn (thay thế khung sườn phác thảo từ 18/07/2026) để khớp đúng những gì đã lập trình: bỏ dạng lịch tháng đánh dấu đi trễ/nghỉ (đơn giản hoá thành bảng danh sách), thêm §9.3 mô tả modal camera chấm công — component camera đầu tiên của dự án, chỉ chụp ảnh làm bằng chứng, không nhận diện khuôn mặt (xem Technical_Spec.md §17).
- **13/08/2026 (cờ vị trí chấm công)** — §9.1 cập nhật: nhãn "Tại văn phòng"/"Ngoài văn phòng" (cờ mềm dựa trên GPS, không chặn check-in/out) trên khối "Hôm nay"/"Lịch sử chấm công", cộng thêm khối bảng mới "Chấm công toàn tổ chức" chỉ hiện với Manager/Org Admin (cùng cơ chế 403-tự-ẩn với "Chờ duyệt" ở §9.2). Chi tiết kỹ thuật đầy đủ ở Technical_Spec.md §17 (mục bổ sung 13/08/2026).
- **20/08/2026 (sửa 4 báo cáo lỗi thủ công)** — §1 cập nhật: ô mật khẩu có nút hiện/ẩn tự vẽ (thay cho nút có sẵn của trình duyệt, từng mất đồng bộ) và cảnh báo (không chặn) khi phát hiện dấu tiếng Việt gõ nhầm vào mật khẩu. Không có màn hình/luồng UI mới nào khác — 2 báo cáo còn lại đã sửa (dữ liệu thành viên/tài liệu của tổ chức cũ còn sót lại sau khi đổi tài khoản, modal mất focus khi gõ) là lỗi hành vi/cache, không đổi bố cục hay thêm phần tử giao diện nào. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md`, mục cùng ngày.
- **20/08/2026 → 21 (Đa ngôn ngữ Việt/Anh/Nhật)** — §0 và §2 cập nhật: nút chọn ngôn ngữ (🌐) mới ở góc trên-phải màn Đăng nhập/Đăng ký (§1) và trên Topbar mọi trang đã đăng nhập (§2), đổi được giữa Tiếng Việt (mặc định)/English/日本語, lựa chọn được ghi nhớ. Áp dụng cho TOÀN BỘ màn hình đã mô tả trong tài liệu này — không liệt kê lại từng mục vì không đổi bố cục/thêm phần tử nào khác ngoài việc mọi nhãn/nút/thông báo đều có bản dịch. Chi tiết kỹ thuật đầy đủ (kiến trúc i18next, danh mục mã lỗi backend, 2 lỗi thật phát hiện qua xác minh trực tiếp) ở `Technical_Spec.md` §18.
- **24/09/2026 (nhập Excel hàng loạt + Analytics nâng cao)** — §7 (Báo cáo & Phân tích) cập nhật lại cho khớp thiết kế "Nhận xét AI" đã đổi từ 22/09/2026 (bộ thẻ có cấu trúc + biểu đồ so sánh, không còn 1 đoạn văn tự do), cộng 3 mục mới: bấm vào 1 thanh biểu đồ mở panel drill-down (phễu Tổng → Chưa xong → Quá hạn → Tập trung ở 1 người); khối "Phát hiện bất thường" mới (Isolation Forest thật, `apps/ml-service` — service Python đầu tiên của dự án); khối "Kế hoạch hành động" xuất hiện trong thẻ Nhận xét AI khi đã có dữ liệu bất thường. §8 (Quản trị > Thành viên) thêm nút "Nhập từ Excel" cạnh "Mời thành viên". Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §19.
- **25/09/2026 (xoá vĩnh viễn tài khoản)** — §8 (Quản trị > Thành viên) cập nhật: hành động `⋮` của tài khoản đã vô hiệu hoá có thêm "Xoá vĩnh viễn" (kèm `ConfirmDialog` cảnh báo riêng, khác "Vô hiệu hoá" ở chỗ không thể hoàn tác) — khắc phục sau khi người dùng phản hồi tài khoản rác (do kiểm thử tự động tạo ra) hiển thị vĩnh viễn dù đã vô hiệu hoá. Không có màn hình/luồng UI mới nào khác — phần còn lại của đợt sửa lỗi này (endpoint Super Admin mới, tách môi trường kiểm thử tự động) không thuộc phạm vi tài liệu này. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §19.6.
- **28/09/2026 (Nhắn tin nội bộ)** — §13 (mới): trang Nhắn tin 2 cột (danh sách hội thoại + khung chat), hỗ trợ cả 1:1 và nhóm, cập nhật tức thời qua WebSocket riêng. Mục còn treo lại từ 17/09/2026, lần đầu được đặc tả và lập trình. Cùng đợt: `ecap-mobile` có thêm tab thứ 7 cùng chức năng (trừ quản lý thành viên nhóm). Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §20.
- **03/10/2026 (tái cấu trúc điều hướng + gộp Lịch công ty + phát hiện nghỉ phép qua chat)** — §2 viết lại hoàn toàn (sidebar chính đổi thành icon-rail mở rộng khi trỏ chuột vào, "Trang chủ" gộp Dự án/Tài liệu/Khách hàng qua 1 sidebar phụ); §6 viết lại (xoá trang Thông báo riêng, dropdown chuông trở thành giao diện duy nhất); §9.1/§9.2 cập nhật (Lịch công ty rời Quản trị, gộp vào Nghỉ phép theo tỷ lệ 60:40 kèm mô hình phân quyền theo cấp bậc mới; thêm trang xem lịch sử chấm công/nghỉ phép theo từng nhân viên cho Manager/Org Admin); §13 bổ sung chip "Hẹn lịch nghỉ" tự nhận diện cụm từ ngày/giờ trong tin nhắn của chính mình. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §21.
- **16/10/2026 (Danh mục sản phẩm & Kho hàng)** — §14 (mới): 2 trang `/products`/`/warehouse` cho tính năng mới hoàn toàn (danh mục sản phẩm cùng 1 chủ đề máy tính/linh kiện laptop-PC, kho hàng với ghi nhận nhập/xuất/điều chỉnh, số lượng không bao giờ âm). §12.2 (Chi tiết khách hàng) bổ sung khối "Lịch sử mua hàng" — cơ chế gán mặt hàng cho từng khách hàng phục vụ phân tích xu hướng thị trường. §7 (Báo cáo & Phân tích) bổ sung 2 biểu đồ mới ("Xu hướng doanh số theo sản phẩm", "Top sản phẩm bán nhiều nhất"). Cả 2 trang mới dùng đúng `AppShell`/sidebar có sẵn ở §2, không tự vẽ sidebar riêng — tránh tái diễn lỗi sidebar đè lên nhau đã sửa ngày 03/10/2026. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §22.
- **24/10/2026 (Chatbot nội bộ — kế hoạch)** — §15 (mới): phác thảo UI bubble chat nổi xuyên suốt app cho tính năng RAG + tool-calling lai đã bàn bạc và chốt kiến trúc trước khi code. **Chỉ là kế hoạch — chưa có màn hình/code nào thật.** Đặc tả kỹ thuật đầy đủ ở `Technical_Spec.md` §23, theo dõi trạng thái ở `Doc/Upgrade.md` Tier 5.
- **24/10/2026 (Nhận diện khuôn mặt cho Chấm công)** — §9.1 bổ sung badge "Khớp khuôn mặt"/"Không khớp" (cờ mềm, cùng cơ chế với badge GPS đã có) ở mọi nơi hiển thị bằng chứng chấm công; §11 bổ sung khối đăng ký khuôn mặt (opt-in bắt buộc đồng ý) vào trang Hồ sơ cá nhân. Đảo ngược có chủ đích quyết định "không nhận diện khuôn mặt" ban đầu của §9 (05/08/2026), theo yêu cầu trực tiếp. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §24.
- **24/10/2026 (Chatbot nội bộ — triển khai)** — §15 viết lại từ phác thảo kế hoạch thành mô tả giao diện thật: nút nổi chỉ hiện khi có quyền `chatbot:use`, panel có Hội thoại mới/Lịch sử, chip nguồn tài liệu bấm mở được, dòng "Đã tra cứu", số lượt đã dùng trong ngày, lỗi hiển thị ngay trong panel, nút Gửi khoá khi đang chờ trả lời.
- **26/10/2026 (Danh sách nhân viên & ảnh nhận diện — kế hoạch)** — §16 (mới, **chỉ là kế hoạch**): mở rộng tab Thành viên (§8) thành "Danh sách nhân viên" có avatar/mã NV/số điện thoại/trạng thái ảnh nhận diện, khác nhau theo vai trò (Org Admin cả tổ chức; Manager chỉ Employee phòng mình; Employee không vào được); drawer "Hồ sơ nhân viên" để xem/sửa; panel ảnh nhận diện theo 4 trạng thái đồng ý (đang dùng, chờ nhân viên xác nhận, chưa đăng ký, nhân viên đã từ chối); trình nhập Excel + ZIP 4 bước (tệp, xem trước lỗi từng dòng, đang nhập, kết quả + báo cáo lỗi `.xlsx`); Hồ sơ cá nhân (§11) dùng API thật thay phần giả lập, kèm banner và hộp xác nhận đồng ý có phiên bản. Cập nhật khối trạng thái. Đặc tả kỹ thuật: `Technical_Spec.md` §27.
- **26/10/2026 (Tài liệu theo phạm vi dự án & phạm vi dữ liệu của Manager — đã triển khai, Technical_Spec.md §28)** — §5.1 (mới): bộ chọn dự án khi tạo thư mục cấp gốc, nhãn dự án/"Toàn công ty", bộ lọc dự án, "Đổi dự án", cây toàn công ty chỉ xem, nút trên từng tệp theo quyền ghi của chính tệp. §4.2: mục "Tài liệu" cuối trang chi tiết dự án, thông báo 409 khi gỡ thành viên còn công việc chưa xong. §7, §9.2: phạm vi phòng ban của Manager. §12.2: sửa nhãn 2 cột cuối pipeline thành "Hoàn thành"/"Thất bại" cho khớp giao diện thật (trước ghi "Thắng"/"Thua").
- **26/10/2026 (Danh sách nhân viên & ảnh nhận diện — đã triển khai, Technical_Spec.md §27.16)** — §16 chuyển từ kế hoạch sang đã triển khai, giữ nguyên bố cục. Ghi chú 3 chỗ khác kế hoạch: "Hồ sơ nhân viên" (§16.2) là `Modal` thay cho drawer; lọc "Ảnh nhận diện" chỉ trên trang đang xem; người mới do Manager mời qua import không được gửi ảnh cùng lượt. §16.5 có thêm đổi mật khẩu thật. Cập nhật khối trạng thái đầu file.
- **28/10/2026 (Xem trước tệp trong ứng dụng + chụp ảnh nhận diện bằng camera — đã triển khai, Technical_Spec.md §29)** — §5: bấm tên tệp/"Xem tệp" ở mọi nơi (bảng, lưới, mục "Tài liệu" của dự án, chip nguồn Chat bot) mở cửa sổ xem trước thay cho tab mới, tooltip "Xem trước tệp"; thêm phác thảo cửa sổ và cách hiển thị Word (trang như bản in), Excel (tab trang tính, 500 × 50), PowerPoint (bản giản lược theo trang chiếu), trạng thái tải/lỗi/quá lớn, màn hình hẹp. §16.3: nút "Chụp bằng camera" trong hộp tải ảnh hộ (webcam hoặc app camera của điện thoại), Escape chỉ đóng lớp camera. §16.5: dự phòng app camera khi không có webcam; Chấm công trên điện thoại qua http chưa có dự phòng. Cập nhật khối trạng thái.
- **04/11/2026 (Nhân sự: loại nghỉ, lịch làm việc, bảng công ở máy chủ, khoá kỳ, ngoại lệ — đã triển khai, Technical_Spec.md §30)** — §9.4 (mới): ô Loại nghỉ và lỗi vượt số dư trong form nghỉ phép, loại lịch Ngày làm bù, điều chỉnh số dư, bảng công lấy từ máy chủ kèm chi tiết công, khoá và mở khoá kỳ, hộp thoại Lịch làm việc, tab Ngoại lệ.

### `ECAP_Mobile.md`

- **06/08/2026** — Khởi tạo tài liệu, đồng thời với việc scaffold `ecap-mobile` (Flutter/Dart,
  repo tách biệt hoàn toàn khỏi nền tảng chính). Quyết định kỹ thuật chính: tái sử dụng nguyên
  cơ chế xác thực cookie hiện có qua `dio` + `cookie_jar` (không sửa backend), gọi trực tiếp
  Gateway qua Wi-Fi/LAN (không cần cáp USB/`adb reverse`), phạm vi giới hạn ở chấm công/nghỉ
  phép/thông báo. Xác minh: `flutter analyze`/`flutter test` sạch, build APK debug thành công.
- **07/08/2026 (rà soát lỗi)** — Rà soát toàn bộ mã nguồn, phát hiện và
  sửa 4 lỗi thật (1 lỗi khiến app vỡ trên mọi lỗi validate dữ liệu, 1 lỗi có thể lặp vô hạn khi
  refresh token, 2 lỗi UX). Chi tiết đầy đủ ở §8 (mới). Bổ sung `README.md` cho `ecap-mobile`
  (trước đó vẫn là README mặc định do `flutter create` sinh ra).
- **08/08/2026 (thương hiệu)** — Đặt tên chính thức "CollabNAnalytic" (viết tắt "CNA") và icon
  (từ `Pic/Icon.png` của repo chính) cho ứng dụng. Chi tiết đầy đủ ở
  §9 (mới, các mục sau dịch xuống 1 số). Xác minh bằng `aapt dump badging` trên APK debug đã
  build lại.
- **10/08/2026 (Cloudflare Tunnel + sửa lỗi RBAC)** — Cộng tác viên Nguyễn Lê Tiến không kết nối
  được bằng CNA vì không cùng Wi-Fi/LAN với máy chạy Docker Compose (đúng thiết kế ban đầu, xem
  §4). Mở Cloudflare Tunnel (quick tunnel, không cần tài khoản) trỏ
  vào Gateway để CNA kết nối được qua Internet — chi tiết đầy đủ, gồm cảnh báo về tính tạm thời
  của URL và đánh đổi bảo mật, ở §11 (mới). Trong lúc xác minh, phát hiện và sửa 1 vấn đề dữ
  liệu thật (không phải lỗi code): vai trò Manager/Employee của tổ chức demo cố định thiếu toàn
  bộ quyền CRM-lite/HRM-lite do được đăng ký trước khi 2 hạng mục đó tồn tại trong code — chi
  tiết đầy đủ, gồm danh sách tài khoản demo, ở §12 (mới). Các mục giới hạn/lịch sử dịch số
  tương ứng. Xác minh: đăng nhập + chấm công thật thành công đầu-cuối qua tunnel bằng tài khoản
  Employee sau khi sửa quyền.
- **12/08/2026 (mở rộng phạm vi — Công việc & Tài liệu)** — Sau khi dùng thử CNA, nảy sinh
  câu hỏi vì sao ứng dụng thiếu nhiều chức năng so với web; cân nhắc lại phạm vi trước khi sửa
  code, đối chiếu trực tiếp `DEFAULT_ROLE_PERMISSIONS` của vai trò Employee thay vì suy đoán —
  phát hiện phạm vi ban đầu (§2) hẹp hơn mức Employee thực sự được phép làm trên web (có
  quyền Task/Document nhưng CNA chưa có màn hình tương ứng). Quyết định: thêm `TasksPage` (xem +
  đổi trạng thái, không Kanban/không tạo) và `DocumentsPage` (duyệt + xem inline + tải lên,
  không quản trị thư mục); cố ý loại CRM (Deal) dù Employee cũng có quyền — không phải thao tác
  tự nhiên trên điện thoại. Chi tiết đầy đủ, gồm 1 sự cố công cụ build (`compileSdk`/xung đột
  phiên bản `file_picker`) phát sinh khi thêm phụ thuộc mới, ở §12 (mới, chèn trước mục Giới
  hạn — đồng thời lấp khoảng trống đánh số §10 còn sót từ lần sửa trước). Mục Kết nối
  Internet (11→10) và Tài khoản demo & RBAC (12→11) dịch số tương ứng. Xác minh: `flutter
  analyze`/`flutter test` sạch, `flutter build apk --debug` thành công.
- **12/08/2026 (rà soát mã nguồn + chuyển `ecap-mobile/` và `Doc/` vào repo Git chính)** — Hai
  việc riêng trong cùng ngày. (1) Rà soát lại toàn bộ mã nguồn
  `ecap-mobile` (không chỉ dựa vào `flutter analyze`) ngay sau khi thêm Công việc/Tài liệu ở
  trên — phát hiện và sửa 2 vấn đề, chi tiết ở cuối §12. (2) Đưa cả
  `ecap-mobile/` và `Doc/` (trừ `ClaudeRule.md` — chỉ dẫn nội bộ cho trợ lý AI, không phải tài
  liệu dự án, thêm vào `.gitignore`) vào lịch sử Git của repo `Enterprise Collaboration and
  Analytics Platform for SMEs` — máy phát triển không có `git` cài đặt độc lập, dùng bản `git`
  đi kèm GitHub Desktop đã cài sẵn (`resources/app/git/mingw64/bin/git.exe`). Vì git chỉ theo
  dõi được nội dung NẰM TRONG thư mục gốc của repo, và `Doc/`/`ecap-mobile/` trước đó nằm CÙNG
  CẤP với thư mục repo (không phải bên trong), cả hai được **di chuyển vật lý** vào làm thư mục
  con ở gốc repo. Đây là lý do đoạn mở đầu tài liệu và §1 được viết lại: ranh giới "tách
  biệt" của `ecap-mobile` luôn nằm ở TẦNG MÃ NGUỒN/BUILD (không import, không chung dependency,
  không chung Docker image) — quyết định ban đầu (06/08/2026) đặt nó cùng cấp vật lý với repo là
  một lựa chọn KHÁC, độc lập với ranh giới đó, và nay đã đổi để đưa vào cùng lịch sử Git của repo
  chính mà không ảnh hưởng gì tới ranh giới mã nguồn/build nói
  trên. `ecap-mobile/.gitignore` (do `flutter create` sinh sẵn) tiếp tục loại trừ đúng
  `build/`/`.dart_tool/`/`.idea/`/... như trước, không cần sửa gì thêm vì Git áp dụng file
  `.gitignore` lồng nhau theo đúng thư mục chứa nó. Xác minh: `git status` sau khi di chuyển +
  trước khi commit xác nhận đúng tập file dự kiến (không có `ClaudeRule.md`, không có artifact
  build của Flutter/Android).
- **13/08/2026 (kết nối bền vững + cờ vị trí chấm công)** — Hai hạng mục riêng, cùng ngày. (1)
  `GatewayConfig.resolveBaseUrl()` (mới) — địa chỉ Gateway đọc từ 1 file JSON công khai lúc khởi
  động app thay vì hardcode, giải quyết dứt điểm việc phải build lại APK mỗi khi tunnel
  Cloudflare đổi URL. (2) Cờ "on-site"/"off-site" (soft flag) cho chấm công — gửi kèm toạ độ GPS
  tuỳ chọn cùng ảnh check-in/out, không chặn cham công nếu thiếu. Chi tiết đầy đủ, gồm hướng dẫn
  thiết lập Gist và lý do thiết kế soft flag, ở §13 (mới). Xác minh: `flutter analyze`/
  `flutter test`/`flutter build apk --debug` đều sạch; build+test toàn workspace của nền tảng
  cũng sạch (backend + `apps/web` cùng áp dụng cờ vị trí, xem `Technical_Spec.md` mục cùng ngày).
- **20/08/2026 → 21 (Đa ngôn ngữ Việt/Anh/Nhật ở nền tảng — không đổi CNA)** — Nền tảng triển
  khai rollout đa ngôn ngữ đầy đủ cho `apps/web`, kèm mở rộng CỘNG THÊM 3 trường tùy chọn vào
  body lỗi JSON (`errorCode`/`errorParams`/`details`, xem `Technical_Spec.md` §18). Ghi chú ngắn
  thêm ở §3 xác nhận `_toApiException()` không bị ảnh hưởng (4 trường gốc giữ nguyên, field
  mới bị bỏ qua tự nhiên) — đã xác minh bằng cách gọi thật API sai mật khẩu qua Gateway đã
  rebuild. CNA không có nút chọn ngôn ngữ và không nằm trong phạm vi rollout này, tiếp tục 100%
  tiếng Việt như từ đầu.
- **24/08/2026 (rà soát lỗi treo/sập ứng dụng)** — Một hướng trong đợt rà soát toàn dự án lần 2
  của nền tảng (xem `Technical_Spec.md`/`RevisionHistory.md` mục cùng ngày) rà lại `ApiClient` với
  câu hỏi cụ thể "có hình dạng response nào từ Gateway thật khiến app crash/kẹt vĩnh viễn không?".
  Phát hiện và sửa 1 lỗi Nghiêm trọng: `tryAutoLogin()`/`_refresh()` chỉ bắt `DioException`, không
  bắt được `TypeError` từ ép kiểu sai khi gặp response 200 sai hình dạng (captive portal Wi-Fi,
  proxy doanh nghiệp) — khiến màn hình khởi động app kẹt vĩnh viễn. Chi tiết đầy đủ ở §15
  (mới). Xác minh: `flutter analyze` sạch.
- **25/08/2026 (rà soát lỗi lần 2 — đồng bộ hoá bản vá 24/08)** — Đợt rà soát toàn dự án lần 3 của
  nền tảng (xem `RevisionHistory.md` mục cùng ngày) phát hiện bản vá §15 chỉ áp dụng cho
  `_refresh()`/`tryAutoLogin()`, chưa lan sang `login()` + 6 hàm gọi API còn lại của `ApiClient`,
  cộng 1 lỗi mới cùng lớp ở `GatewayConfig.resolveBaseUrl()` (ghi cache không `try/catch`) và 3
  trang thiếu kiểm tra `mounted` trước khi gọi lại `_load()`. Chi tiết đầy đủ ở §16 (mới). Xác
  minh: `flutter analyze` sạch.
- **28/09/2026 (Nhắn tin nội bộ + Quên/Đặt lại mật khẩu)** — Tính năng nhắn tin 1:1/nhóm mới
  hoàn toàn ở nền tảng (`apps/messaging-service`, xem `Technical_Spec.md` §20) được thêm luôn vào
  `ecap-mobile` — lần đầu ứng dụng dùng real-time (`socket_io_client`) thay vì polling. Đồng thời
  thêm Quên/Đặt lại mật khẩu (tái dùng API có sẵn từ 15/09/2026). Kiểm tra riêng khả năng tự sửa
  hồ sơ cá nhân — xác nhận `apps/iam-service` chưa có endpoint self-service này, giữ nguyên màn
  hình chỉ-đọc thay vì tự thêm route backend ngoài phạm vi. Chi tiết đầy đủ ở §17 (mới). Xác minh:
  `flutter analyze`/`test`/`build apk --debug` sạch; kiểm thử sống qua Gateway thật với 2 tài
  khoản (1:1 + nhóm 3 người).
- **03/10/2026 (phát hiện nghỉ phép qua chat)** — Phần việc mobile trong đợt cập nhật lớn của nền
  tảng (6 hạng mục, xem `Technical_Spec.md` §21): hàm thuần `detectLeaveIntent()`
  (`lib/features/messaging/leave_detection.dart`) nhận diện cụm từ ngày/giờ tiếng Việt bằng regex
  (cùng quy tắc với bản web), hiện chip "Hẹn lịch nghỉ" dưới tin nhắn của chính người gửi trong
  `chat_page.dart`, tạo đơn nghỉ thật qua API sẵn có khi bấm vào. Chi tiết đầy đủ ở §18 (mới). Xác
  minh: `flutter test` 24/24 (14 test mới), `flutter analyze`/`build apk --debug` sạch.
- **04/11/2026 (chọn loại nghỉ)** — §19 (mới): ô Loại nghỉ ở trang Nghỉ phép và chip "Hẹn lịch nghỉ", gửi `leaveType` riêng. Xác minh: `flutter test` 27/27, `flutter analyze` không lỗi mới; chưa chạy trên thiết bị thật.

### `General_idea.md`

> Theo quy định của đồ án: mọi lần chỉnh sửa, tái cấu trúc, thêm/bớt nội dung đều phải ghi nhận ngày và nội dung thay đổi tại đây.

- **18/07/2026** — Khởi tạo tài liệu `General_idea.md`: xác định bài toán, mục tiêu, phạm vi MVP/mở rộng, actor, danh sách module, tiêu chí thành công, rủi ro và timeline tổng quan cho đồ án.
- **21/07/2026** — Sau khi hoàn thành build MVP, tiến hành rà soát toàn diện (code review theo vai trò giảng viên phản biện) và điều chỉnh tài liệu theo kết quả: chuyển "KPI theo phòng ban" (§7) và "access-control chi tiết cho chia sẻ tài liệu" sang Phạm vi — Mở rộng (§3), do hạn chế kiến trúc hiện tại (`Project`/`Task` chưa có `departmentId`; `FileShare` mới dừng ở mức hiển thị). Chi tiết đầy đủ của đợt rà soát nằm ở `Technical_Spec.md §14`.
- **28/07/2026** — Bắt đầu loạt nâng cấp sau MVP đã lên kế hoạch (thứ tự: chất lượng Frontend → Dead Letter Queue/access-control tài liệu/KPI theo phòng ban → tính năng AI). Đợt đầu tiên (chất lượng Frontend) bổ sung bộ kiểm thử E2E (Playwright, workspace `e2e/`) — phần còn thiếu cuối cùng của tiêu chí §8.5 (unit test tối thiểu) nay đã có thêm một lớp kiểm thử luồng người dùng thật trên trình duyệt, không chỉ dừng ở unit test logic nghiệp vụ. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md`, mục 28/07/2026.
- **28/07/2026 (tiếp)** — Đợt 2 (Dead Letter Queue) và đợt 3 (access-control tài liệu theo thư mục) của cùng loạt nâng cấp hoàn tất. §3: mục "Access-control chi tiết theo người dùng/phòng ban cho chia sẻ tài liệu" chuyển từ Phạm vi — Mở rộng sang **đã triển khai** (xem §3 đã sửa). Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md`, các mục cùng ngày.
- **28/07/2026 (tiếp, đợt 4 — cuối loạt nâng cấp trước tính năng AI)** — "Phân tích KPI theo phòng ban" (§3) chuyển từ Phạm vi — Mở rộng sang **đã triển khai**. Đến đây, loạt nâng cấp 4 hạng mục đã thống nhất (Frontend, Dead Letter Queue, access-control tài liệu, KPI theo phòng ban) đã hoàn tất toàn bộ; hạng mục còn lại (tính năng AI) chưa bắt đầu. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §4.6.
- **28/07/2026 (kiểm tra tổng thể + bắt đầu tính năng AI)** — Trước khi bắt đầu tính năng AI, thực hiện một đợt kiểm tra toàn diện hệ thống ("ultimate check": `typecheck`/`lint`/`build`/`test`/E2E toàn workspace, log container, Outbox, Kafka consumer lag, kiểm thử lại 3 tính năng vừa nâng cấp) — phát hiện và sửa 1 lỗi thật (test fixture thiếu trường) và 1 lỗ hổng thiết kế thật (phạm vi hiển thị DLQ bỏ sót nhóm lỗi nghiêm trọng nhất), dọn dữ liệu demo bị trùng lặp do seed nhiều lần. Chi tiết ở `Technical_Spec.md`, mục cùng ngày. Ngay sau đó, bắt đầu tính năng AI — hạng mục đầu tiên "Nhận xét AI" (§3, đã chuyển sang đã triển khai) chọn gọi Google Gemini API (gói miễn phí) thay vì tự lưu trữ mô hình cục bộ, do điều kiện tài nguyên hiện tại không phù hợp để tự host.
- **04/08/2026** — Dự án chuyển sang mô hình 3 người (chi tiết phân công tại `Doc/Script.md`, tài liệu mới). Phân công tạm thời (chờ xác nhận): CDC (Debezium) và dự báo xu hướng ML/thống kê trong Analytics giao cho thành viên thứ 3; frontend (`apps/web`) giao cho thành viên thứ 2, kèm 2 lớp bảo vệ để lỗi trên nhánh này không ảnh hưởng `main` (container `web` không bị service backend nào phụ thuộc trong `docker-compose.yml`; pipeline CI hiện có — `Technical_Spec.md` §11 — chạy `typecheck`/`lint`/`build`/`test` toàn workspace trên mọi Pull Request). Cùng đợt: chuẩn hoá 2 file `README.md` (gốc và `e2e/`) từ tiếng Việt không dấu sang có dấu đầy đủ. Bắt đầu triển khai 2 hạng mục mở rộng còn lại theo đúng thứ tự Observability → CRM-lite → HRM-lite (chi tiết kỹ thuật từng hạng mục cập nhật vào `Technical_Spec.md`/`Wireframe.md` khi hoàn tất).
- **04/08/2026 (tiếp, Observability)** — Hạng mục đầu tiên trong 2 hạng mục mở rộng còn lại đã hoàn tất và xác minh sống: §3 (Observability hạ tầng) chuyển sang đã triển khai. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §15.
- **05/08/2026 (CRM-lite)** — Hạng mục thứ hai trong 2 hạng mục mở rộng còn lại đã hoàn tất và xác minh sống: §3 và §6 (CRM-lite Service) chuyển sang đã triển khai. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §16. Còn lại duy nhất HRM-lite trong danh sách mở rộng đã thống nhất ban đầu.
- **05/08/2026 (HRM-lite, tiếp)** — Hạng mục cuối cùng trong danh sách mở rộng đã thống nhất ban đầu, hoàn tất và xác minh sống cùng ngày: §3 và §6 (HRM-lite Service) chuyển sang đã triển khai. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §17. **Toàn bộ danh sách mở rộng ban đầu đã hoàn tất, trừ CDC (Debezium) và dự báo xu hướng ML/thống kê — 2 hạng mục này tạm giao Thiều Quang Thành theo `Doc/Script.md`, chưa triển khai.** *(Cập nhật 25/10/2026: CDC đã triển khai dạng chế độ tuỳ chọn — xem mục 25/10/2026 bên dưới.)*
- **06/08/2026 (rà soát toàn diện + ECAP Mobile)** — Rà soát lại toàn bộ hệ thống sau đợt Observability/CRM-lite/HRM-lite (typecheck/lint/build/test toàn workspace, kiểm tra container, Prometheus target — không phát hiện lỗi code, chỉ có 1 sai lệch tài liệu đã sửa, xem `Technical_Spec.md` mục cùng ngày). Ngay sau đó, bắt đầu hạng mục mới ngoài danh sách mở rộng ban đầu: **ECAP Mobile**, ứng dụng đồng hành trên Android (§3). Quyết định kiến trúc chính: dựng thành repo Flutter/Dart hoàn toàn tách biệt (`ecap-mobile`) thay vì đóng gói lại `apps/web` bằng WebView, để đảm bảo tách bạch thật sự giữa các phần của dự án (cùng tinh thần đã áp dụng cho nhánh frontend — `Doc/Script.md` §4); không sửa bất kỳ dòng nào ở backend. Chi tiết kỹ thuật đầy đủ ở `Doc/ECAP_Mobile.md`.
- **20/08/2026 → 21 (Đa ngôn ngữ Việt/Anh/Nhật)** — Mục "Ngoài phạm vi" (§3) — dòng "không xây cơ chế đa ngôn ngữ" chuyển sang **đã triển khai**: toàn bộ giao diện `apps/web` và thông báo lỗi nghiệp vụ/validate của backend nay hỗ trợ Việt (mặc định)/Anh/Nhật. Chi tiết kỹ thuật đầy đủ ở `Technical_Spec.md` §18. `ecap-mobile` không nằm trong phạm vi thay đổi này.
- **15/09/2026 (làm rõ vai trò — phản hồi của GVHD)** — §4 (Người dùng & vai trò) bổ sung cột "Trạng thái" và ghi chú rõ: chỉ 3/4 vai trò trong bảng đã thực sự lập trình (`Org Admin`/`Manager`/`Employee`, seed tự động cho mọi tổ chức mới); `Super Admin` CHƯA từng được lập trình, chỉ là khái niệm định hướng từ 18/07/2026 — không có "vai trò Admin" nào khác "Org Admin" trong hệ thống. Không phải lỗi code (đã xác minh qua rà soát mã nguồn trực tiếp), chỉ là bảng vai trò ban đầu không phân biệt rõ "đã lập trình" và "định hướng tương lai", gây hiểu nhầm. Chi tiết đầy đủ: `Doc/RevisionHistory.md` mục "15/09/2026 (phản hồi GVHD)".
- **15/09/2026 (3 hạng mục còn lại — phản hồi của GVHD)** — Cùng đợt phản hồi ở trên, 3 mục còn lại: (1) sửa lỗi thật ở chức năng "Nghỉ phép" — `DatePicker.tsx` khai báo prop `minDate` nhưng chưa từng dùng tới (dead prop), cho phép chọn ngày quá khứ; vá cả frontend lẫn backend (`hrm-service`), thêm mã lỗi `LEAVE_START_DATE_IN_PAST`. (2) Mục "Phạm vi — Mở rộng" bổ sung 2 dòng mới: "Lịch công ty" (ngày lễ + sự kiện, chỉ Org Admin) và "Quên mật khẩu" (trang + logic + hạ tầng gửi email demo qua MailHog) — cả 2 đã triển khai đầy đủ, xem 2 dòng ngay phía trên trong mục "Phạm vi — Mở rộng". Chi tiết kỹ thuật đầy đủ cho cả 3 hạng mục: `Technical_Spec.md` và `Doc/RevisionHistory.md`, cùng mục "15/09/2026 (phản hồi GVHD)".
- **16/09/2026 (Super Admin)** — §4 (Người dùng & vai trò) — dòng "Super Admin" trong bảng vai trò chuyển từ "⏳ Chưa lập trình" sang **✅ Đã lập trình**, phạm vi thực tế cố ý HẸP hơn định hướng ban đầu (chỉ quản lý vòng đời entity `Organization`, không nhìn xuyên dữ liệu nghiệp vụ của bất kỳ tổ chức nào). Cập nhật lại ghi chú đa-tổ-chức ngay bên dưới bảng cho khớp (Super Admin nay là ngoại lệ DUY NHẤT nhìn xuyên nhiều tổ chức, nhưng chỉ ở phạm vi đó). Chi tiết kỹ thuật đầy đủ: `Technical_Spec.md` và `Doc/RevisionHistory.md`, cùng mục "16/09/2026 (tính năng mới: Super Admin)". Cùng ngày, cũng đã giải quyết xong đợt merge nhánh `frontend` thứ 3 của Tiến (23 file conflict + các hồi quy phát sinh) — xem `Doc/RevisionHistory.md` mục "16/09/2026" để biết chi tiết, không lặp lại ở đây vì không ảnh hưởng tới nội dung tài liệu này.
- **28/09/2026 (Nhắn tin nội bộ)** — §3 bổ sung dòng mới: "Nhắn tin nội bộ giữa nhân viên cùng tổ chức" chuyển thẳng sang **đã triển khai** (nêu lần đầu 17/09/2026 nhưng chưa từng đặc tả trước đó). Service mới `apps/messaging-service` (1:1 + nhóm/kênh), có mặt cả ở `apps/web` lẫn `ecap-mobile`. Chi tiết kỹ thuật đầy đủ: `Technical_Spec.md` §20, `Doc/RevisionHistory.md` mục "28/09/2026 (tiếp — Nhắn tin nội bộ)".
- **24/10/2026 (Chatbot nội bộ RAG — kế hoạch)** — §3 bổ sung dòng mới: "Chatbot nội bộ hỏi-đáp trên tài liệu nội bộ" — chính là hạng mục AI còn treo từ 28/07/2026, nay được bàn bạc và chốt mô hình lai (RAG thật cho Tài liệu + tool-calling gọi API Gateway cho dữ liệu đổi liên tục) TRƯỚC khi code, theo yêu cầu trực tiếp. **Chỉ là kế hoạch, chưa có dòng code nào.** Đặc tả kỹ thuật đầy đủ: `Technical_Spec.md` §23. Theo dõi trạng thái: `Doc/Upgrade.md` Tier 5.
- **24/10/2026 (Nhận diện khuôn mặt cho Chấm công)** — §3 cập nhật: đảo ngược có chủ đích quyết định "không nhận diện khuôn mặt" của HRM-lite (05/08/2026), theo yêu cầu trực tiếp — verify 1:1 bằng model pretrained có sẵn, kết quả chỉ là tín hiệu tham khảo đính kèm ảnh chấm công, không bao giờ chặn check-in/out. Chi tiết kỹ thuật đầy đủ: `Technical_Spec.md` §24, `Doc/RevisionHistory.md` mục "24/10/2026 — Nhận diện khuôn mặt cho Chấm công".
- **24/10/2026 (Chatbot nội bộ RAG — triển khai)** — §3: dòng "Chatbot nội bộ hỏi-đáp trên tài liệu nội bộ" chuyển sang **đã triển khai** (gạch ngang + ngày), bổ sung mô tả ngắn cách người dùng sử dụng; khối trạng thái đầu file cập nhật tương ứng. Chi tiết kỹ thuật: `Technical_Spec.md` §23.
- **25/10/2026 (CDC Debezium)** — §3: dòng "CDC (Change Data Capture) bằng Debezium" chuyển sang **đã triển khai, dạng chế độ tuỳ chọn** (gạch ngang + ngày): bản thử nghiệm của Thiều Quang Thành trên nhánh `test-cdc` được merge và hoàn thiện, bật/tắt bằng 2 script, polling vẫn là mặc định. Khối trạng thái đầu file cập nhật theo — hạng mục mở rộng ban đầu duy nhất còn chưa triển khai là dự báo xu hướng ML/thống kê (nay là gói việc tuỳ chọn của Thành, `Doc/Script.md` §3.4). Chi tiết kỹ thuật: `Technical_Spec.md` §26.

### `Script.md`

- **12/08/2026** — Khởi tạo tài liệu (bản nháp v1, ngày đưa lên Git): phân công Quang/Tiến, phân công tạm thời cho Thành (CDC + dự báo xu hướng), quy trình Git, ranh giới module.
- **25/10/2026 (merge `test-cdc` + giao việc cho Thành)** — Bản v2. §1/§3.3: ghi nhận phần CDC Thành đã xây dựng trên nhánh `test-cdc` (05/09 và 25/09/2026), 2 lỗi cấu hình đã sửa khi merge (`51dcf6b`), 9 vấn đề sửa sau rà soát chéo (`775c518`) và trạng thái đã xác minh sống. §3.4 mới: 5 gói việc có mục tiêu, phạm vi, file, sản phẩm, tiêu chí nghiệm thu, mức ưu tiên, kèm quy tắc làm việc. §4/§6/§9 cập nhật nhánh làm việc, quyền phụ trách `infra/debezium/`, `scripts/cdc-*`, `perf/`, `e2e/`. Chi tiết: `RevisionHistory.md` mục 25/10/2026 (tiếp).

### `Upgrade.md`

- **22/08/2026** — Khởi tạo file, ghi nhận trạng thái Tier 1 và Tier 2 (đã hoàn tất, xác minh sống) cùng Tier 3 (cố ý chưa làm, hướng phát triển) từ đợt review toàn dự án cùng ngày.
- **24/09/2026** — Bổ sung Tier 4: phần cố ý chưa làm của đợt nâng cấp Analytics 24/09/2026 (Layer 4 Forecasting, Layer 6 What-if Simulation, Demo Data Scenario Generator) — xem `Technical_Spec.md` §19 cho phần đã triển khai cùng đợt.
- **24/10/2026** — Bổ sung Tier 5: kế hoạch Chatbot nội bộ (RAG + tool-calling lai), chốt sau khi bàn bạc trực tiếp trước khi code — xem `Technical_Spec.md` §23 cho đặc tả kỹ thuật đầy đủ.
- **24/10/2026 (tiếp)** — Tier 5 chuyển sang đã triển khai: đánh dấu hoàn thành từng hạng mục, ghi rõ các điểm khác kế hoạch (không service mới, không `pgvector`, job quét định kỳ) và các hạng mục còn để ngỏ.
- **25/10/2026** — Tier 4 Layer 4 (Predictive/Forecasting) giao tuỳ chọn cho Thiều Quang Thành (P3, `Script.md` §3.4 Gói 4), trạng thái vẫn chưa triển khai. File này không liệt kê CDC Debezium nên không đổi phần khác; CDC đã triển khai dạng chế độ tuỳ chọn, xem `Technical_Spec.md` §26.
- **26/10/2026** — Tier 3 thêm 1 dòng gom các giới hạn còn lại của đợt Tài liệu theo phạm vi dự án + phạm vi dữ liệu của Manager (`Technical_Spec.md` §28, đã triển khai) để theo dõi tiếp; không đổi trạng thái các Tier khác.
