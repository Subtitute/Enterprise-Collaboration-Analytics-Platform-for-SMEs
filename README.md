# Enterprise Collaboration & Analytics Platform for SMEs

Nền tảng Cộng tác Doanh nghiệp & Phân tích Dữ liệu cho Doanh nghiệp Vừa và Nhỏ — đồ án tốt nghiệp,
Khoa Công nghệ Thông tin. Xem đặc tả đầy đủ tại [`Doc/General_idea.md`](../Doc/General_idea.md),
[`Doc/Technical_Spec.md`](../Doc/Technical_Spec.md), [`Doc/Wireframe.md`](../Doc/Wireframe.md).

## Kiến trúc tổng quan

Monorepo npm workspaces gồm **Core Platform** (Gateway, 10 microservice NestJS, `ml-service` Python và React SPA) và
**Analytics Pipeline** (Kafka + TimescaleDB), toàn bộ đóng gói bằng Docker Compose. Dữ liệu nằm trong **một
server PostgreSQL** (mỗi service một database và role riêng) cùng MinIO cho tệp; hệ thống không dùng
MongoDB hay Redis.

| Thành phần | Cổng (local) | Mô tả |
|---|---|---|
| `web` | 80 | React SPA (Nginx) |
| `gateway` | 3000 | API Gateway - điểm vào duy nhất |
| `iam-service` | chỉ nội bộ (internal-net), không map ra host | Đăng ký tổ chức, user, department, role/permission |
| `project-task-service` | chỉ nội bộ (internal-net), không map ra host | Dự án, công việc (Kanban) |
| `document-service` | chỉ nội bộ (internal-net), không map ra host | Quản lý tài liệu (MinIO) |
| `notification-service` | chỉ nội bộ (internal-net), không map ra host | Thông báo real-time |
| `analytics-service` | chỉ nội bộ (internal-net), không map ra host | Kafka consumer + KPI/dashboard (extension TimescaleDB) |
| `crm-service` | chỉ nội bộ (internal-net), không map ra host | Khách hàng, cơ hội bán hàng |
| `hrm-service` | chỉ nội bộ (internal-net), không map ra host | Chấm công (photo-proof), nghỉ phép; loại nghỉ, lịch làm việc, bảng công và kỳ công; lương, hợp đồng lao động, nghỉ việc |
| `inventory-service` | chỉ nội bộ (internal-net), không map ra host | Sản phẩm, kho, tồn kho, giao dịch mua của khách |
| `messaging-service` | chỉ nội bộ (internal-net), không map ra host | Nhắn tin 1:1 và nhóm real-time |
| `accounting-service` | chỉ nội bộ (internal-net), không map ra host | Kế toán sổ kép TT133: chứng từ, hoá đơn GTGT, đối chiếu ngân hàng, sổ sách, báo cáo tài chính, khoá sổ |
| `ml-service` | chỉ nội bộ (internal-net), không map ra host | Nhận diện khuôn mặt khi chấm công, mô hình học máy cho analytics (Python/FastAPI) |

Đây là finding nghiêm trọng nhất của đợt review hạ tầng: 5 service nghiệp
vụ trên trước đây map port thẳng ra host, cho phép gọi trực tiếp bỏ qua Gateway (bỏ qua luôn JWT
verify + rate limiting), kết hợp với header nội bộ có thể giả mạo thì đây là một lỗi bypass xác
thực hoàn chỉnh. Cả 5 service giờ **không còn map port ra host nữa** - không có cách nào gọi thẳng
từ máy host bỏ qua Gateway, dù `docker compose ps` vẫn hiển thị container đang chạy. Xem
`infra/docker-compose.yml` và `Doc/Technical_Spec.md` mục 6/8.

Cơ chế phía trên là "không công bố port ra
host", **không phải cô lập theo mạng** - `internal-net` (`infra/docker-compose.yml`) là MỘT mạng
bridge phẳng duy nhất chứa TẤT CẢ container (kể cả PostgreSQL, Kafka, MinIO,
Prometheus/Grafana), không có mạng "nội bộ" tách biệt mạng "công khai" nào cả. Nghĩa là bất kỳ
container nào đã có mặt trên `internal-net` (không chỉ Gateway) đều gọi thẳng được 5 service này -
"internal-net" chỉ nói đúng "không lộ ra ngoài máy host", không nói đúng "chỉ Gateway gọi được".
`Doc/Technical_Spec.md` mục 8/12 đã tự ghi nhận đây là rủi ro chấp nhận được cho phạm vi 1 máy học
viên tự quản, không phù hợp nếu triển khai lên môi trường nhiều máy/nhiều người dùng chung mạng.

Các container hạ tầng/CSDL vẫn map port ra host **chỉ để phục vụ debug cục bộ** (không dùng cho môi
trường có thể truy cập từ bên ngoài):

| Container | Cổng host | Cổng mặc định của image | Ghi chú |
|---|---|---|---|
| `postgres` | 5433 | 5432 | Mọi database của hệ thống (IAM, dự án, tài liệu, CRM, HRM, ML, tin nhắn, kho, thông báo, analytics). Chỉ nghe `127.0.0.1`. |
| `kafka` | 9092 | 9092 | |
| `minio` | **9010** (API), **9011** (console) | 9000 (API), 9001 (console) | **Đã đổi cổng** - máy host có thể đã chạy MinIO khác ở 9000/9001; giao tiếp nội bộ vẫn dùng 9000/9001 qua tên service `minio`. |

> Nếu kết nối trực tiếp từ công cụ bên ngoài (psql, mc/AWS CLI...) vào PostgreSQL hoặc MinIO từ máy
> host, **nhớ dùng cổng đã đổi ở trên** (5433 và 9010/9011) thay vì cổng mặc định - đây là lỗi thường gặp nếu chỉ đọc `docker-compose.yml` lướt qua mà bỏ qua comment.

Chi tiết kiến trúc, sơ đồ luồng sự kiện, quy ước API: xem `Doc/Technical_Spec.md`.

## Chạy bằng Docker (khuyến nghị)

```powershell
cd infra
Copy-Item .env.example .env    # chỉnh sửa secret trước khi dùng thật
docker compose --env-file .env up -d --build
```

File `.env` có 2 biến mới bắt buộc phải có giá trị (đã có sẵn trong
`.env.example`, chỉ cần đổi giá trị thật khi triển khai ngoài môi trường dev):
- `INTERNAL_SHARED_SECRET` - bí mật dùng chung giữa Gateway và 7 service nội bộ, dùng để xác thực
  request nội bộ (chống giả mạo header `x-org-id`/`x-user-id`/`x-roles` nếu ai đó cố gọi thẳng vào
  service bỏ qua Gateway). Phải giống hệt nhau ở cả 8 service.
- `CORS_ORIGIN` - origin duy nhất được Gateway/IAM Service whitelist cho CORS (thay wildcard `*`).
  Mặc định trỏ tới dev-server của `apps/web` (`http://localhost:5173`).

Sau khi toàn bộ container ở trạng thái healthy (`docker compose ps`), truy cập
`http://localhost` để mở giao diện web. API Gateway (điểm vào duy nhất) ở cổng 3000
(`http://localhost:3000/api/v1/health` để kiểm tra nhanh). Gateway **không** có trang Swagger
tổng hợp - mọi đường dẫn không khớp route proxy nào (kể cả `/api/docs`) bị middleware xác thực
JWT của Gateway từ chối với `401` trước khi tới được bất kỳ service nào. Các service nghiệp vụ
(`iam-service`, `project-task-service`, `document-service`, `notification-service`,
`analytics-service`, `crm-service`, `hrm-service`, `inventory-service`, `messaging-service`,
`accounting-service`) không map port ra host - Swagger riêng của
từng service chỉ xem được từ bên trong `internal-net` (ví dụ `docker compose exec gateway wget -qO- http://iam-service:3001/api/docs-json`),
không truy cập trực tiếp từ trình duyệt trên máy host được nữa.

### Hệ thống trống và bản demo

Lệnh ở trên khởi động **hệ thống trống**: chưa có doanh nghiệp nào, chỉ có tài khoản Super Admin. Doanh
nghiệp tự đăng ký ở trang đăng nhập rồi tự tạo phòng ban, vai trò, nhân viên.

**Bản demo** (doanh nghiệp mẫu "Demo SME") chỉ có khi chạy kèm `infra/.env.demo`:

```powershell
cd infra
docker compose --profile "*" down                                      # dừng hệ thống trống (giữ dữ liệu)
docker compose --env-file .env --env-file .env.demo up -d --build      # bản demo + seed một lần
docker compose --env-file .env --env-file .env.demo logs -f demo-seed  # theo dõi seed (5-10 phút lần đầu)
```

`.env.demo` đổi tên project thành `ecap-demo` nên bản demo có bộ volume riêng, dữ liệu demo không lẫn
sang hệ thống trống. Container `demo-seed` chạy một lần rồi thoát. Lần `up` sau nó thấy dấu "đã seed"
và bỏ qua. Hai bản dùng chung tên container và cổng, nên mỗi lúc chỉ chạy được một bản: `down` bản này
trước khi bật bản kia.

Dữ liệu demo gồm:

- Cây phòng ban: Khối Kinh doanh (Kinh doanh, Marketing) và Khối Vận hành (Kỹ thuật, Nhân sự, Kế toán).
- 13 nhân viên có chức danh: Giám đốc, giám đốc khối, 4 trưởng phòng, vai trò tự tạo "Kế toán" và nhân viên.
- Dự án, công việc, tài liệu, khách hàng, kho và chấm công từ 01/10/2026.
- Lịch sử phân tích khoảng 8 tuần.

Mọi tài khoản dùng mật khẩu `Password123!`:

| Vai trò | Email | Phạm vi dữ liệu |
| --- | --- | --- |
| Quản trị viên | `admin@demo-sme.vn` | Toàn doanh nghiệp, quản trị |
| Giám đốc | `huong.bui+227860@demo-sme.vn` | Toàn doanh nghiệp |
| Giám đốc khối Kinh doanh | `bao.trinh+227860@demo-sme.vn` | Khối và các phòng con |
| Trưởng phòng Kinh doanh | `an.nguyen+227860@demo-sme.vn` | Phòng Kinh doanh |
| Kế toán trưởng | `hanh.ly+227860@demo-sme.vn` | Toàn doanh nghiệp, chỉ các module được cấp |
| Nhân viên kinh doanh | `duc.hoang+227860@demo-sme.vn` | Cá nhân |

Chạy seed từ máy host thay vì container (khi stack đang chạy và có Node 20): `npm run seed`, sau đó
`npm run seed:inventory` và `npm run seed:attendance`. Lệnh `npm run seed:attendance` ghi thẳng SQL qua
`docker exec`, nên trang Phân tích không tính dữ liệu chấm công này.

Dừng toàn bộ hệ thống: `docker compose -f infra/docker-compose.yml --profile "*" down` (thêm `-v` nếu
muốn xoá luôn volume dữ liệu). `--profile "*"` để dừng cả container thuộc profile đang tắt.

### Bật/tắt module

Các module nghiệp vụ tùy chọn khai báo trong biến `ECAP_MODULES` của `infra/.env`. Mặc định bật cả 5:

| Tên | Module | Container | RAM lúc rảnh |
| --- | --- | --- | --- |
| `crm` | Khách hàng & Bán hàng | `crm-service` | khoảng 63 MiB |
| `inventory` | Sản phẩm & Kho | `inventory-service` | khoảng 60 MiB |
| `hrm` | Chấm công & Nghỉ phép | `hrm-service` | khoảng 100 MiB |
| `payroll` | Lương, Hợp đồng & Nghỉ việc | nằm trong `hrm-service` | - |
| `accounting` | Kế toán | `accounting-service` | khoảng 64 MiB |

Bỏ tên một module khỏi danh sách thì:

- container của module không khởi động, vì `COMPOSE_PROFILES=${ECAP_MODULES}`;
- web ẩn menu, trang, nút tạo nhanh, thẻ phân tích và nhóm quyền của module; mở thẳng đường dẫn thì
  thấy thông báo "Module này chưa được bật";
- Gateway trả `503` với mã `GATEWAY_MODULE_DISABLED` cho API của module, kể cả khi ứng dụng di động gọi;
- Chat bot không dùng công cụ của module;
- bản demo không seed dữ liệu của module.

Ràng buộc giữa các module:

- `payroll` cần `hrm`. Lương nằm trong `hrm-service` nên chỉ ẩn được, không tiết kiệm RAM.
- Giao dịch theo khách hàng, dự báo doanh thu và xu hướng bán hàng cần cả `crm` và `inventory`.
- Kế toán vẫn chạy khi CRM, Kho hoặc Lương tắt, chỉ không có chứng từ tự sinh từ module đã tắt.
- Phần lõi (dự án, tài liệu, nhắn tin, thông báo, phân tích, AI) luôn chạy.

Ví dụ doanh nghiệp dịch vụ không cần kho và kế toán:

```powershell
# infra/.env
ECAP_MODULES=crm,hrm,payroll

# áp dụng, từ thư mục infra/
docker compose rm -sf inventory-service accounting-service   # dừng container của module vừa bỏ
docker compose up -d                                          # Gateway, analytics-service nhận danh sách mới
```

Bật lại một module: thêm tên vào `ECAP_MODULES` rồi chạy `docker compose up -d`. Dữ liệu cũ vẫn còn trong
database của module.

Cờ `--profile` trên dòng lệnh **thay thế** `COMPOSE_PROFILES` chứ không cộng thêm. Muốn bật thêm profile
khác thì nối vào `.env`, ví dụ `COMPOSE_PROFILES=${ECAP_MODULES},observability`.

## Phân tích dữ liệu và khoá AI

### Phân tích chạy nền

Trang **Báo cáo & Phân tích** không có nút "chạy phân tích": kết quả hiện ngay khi mở trang và tự cập nhật.

1. Mọi service ghi sự kiện nghiệp vụ vào Kafka (công việc, dự án, cơ hội bán hàng, giao dịch mua, chấm công).
2. `ml-service` cập nhật bảng dữ kiện, tự huấn luyện lại mô hình cho tổ chức có dữ liệu mới (chu kỳ
   `ML_PREDICTION_INTERVAL_SECONDS`, mặc định 300 giây) rồi gửi kết quả lên topic `ml.events`.
3. `analytics-service` lưu kết quả, dựng lại bản nhận xét (chu kỳ `ANALYSIS_REFRESH_SECONDS`) cho các phạm vi
   (toàn tổ chức, từng phòng ban) có người xem trong 7 ngày gần nhất, rồi báo trang đang mở qua WebSocket.

| Dự báo | Mô hình tự huấn luyện | Khi chưa đủ dữ liệu |
| --- | --- | --- |
| Doanh thu 30 ngày tới | Hồi quy Ridge (xu hướng + ngày trong tuần), kiểm tra lùi 14 ngày (WAPE) | Trung bình theo ngày; cần ít nhất 10 ngày có bán hàng trải trên 28 ngày |
| Xác suất thắng từng cơ hội, doanh thu kỳ vọng từ pipeline | Hồi quy logistic | Xác suất của giai đoạn; cần ít nhất 10 cơ hội đã chốt, có cả thắng lẫn thua |
| Công việc có nguy cơ trễ hạn | Hồi quy logistic | Quy tắc theo hạn chót; cần ít nhất 20 công việc đã xong |
| Nhân viên bất thường | Isolation Forest | Cần ít nhất 4 nhân viên |

Trưởng phòng chỉ thấy công việc và nhân viên của phòng mình; pipeline của toàn tổ chức chỉ hiện ở phạm vi tổ chức.

### Khoá AI do người dùng tự cung cấp

Dự án **không kèm khoá AI nào**. Không có khoá, dự báo ở trên và bản nhận xét theo quy tắc thống kê vẫn chạy đầy
đủ; chỉ Chat bot AI bị tắt. Muốn nhận xét do AI viết và dùng Chat bot, điền ít nhất một khoá vào `infra/.env`:

| Nhà cung cấp | Biến khoá | Biến model (mặc định) |
| --- | --- | --- |
| Claude (Anthropic) | `ANTHROPIC_API_KEY` | `ANTHROPIC_MODEL` (`claude-opus-5-5`) |
| Gemini (Google) | `GEMINI_API_KEY` | `GEMINI_MODEL` (`gemini-flash-latest`), Chat bot: `CHATBOT_GEMINI_MODEL` (`gemini-flash-lite-latest`) |
| Groq | `GROQ_API_KEY` | `GROQ_MODEL` (`openai/gpt-oss-120b`) |
| ChatGPT (OpenAI) | `OPENAI_API_KEY` | `OPENAI_MODEL` (`gpt-5-mini`) |

- `LLM_PROVIDER_ORDER` (mặc định `claude,gemini,groq,openai`) là thứ tự thử. Nhà cung cấp chưa có khoá bị bỏ qua;
  nhà cung cấp lỗi, hết hạn mức hoặc quá 30 giây thì hệ thống chuyển sang nhà kế tiếp; tất cả đều lỗi thì giữ bản
  theo quy tắc. Trang ghi rõ "Viết bởi: …".
- Với Claude, yêu cầu bật thêm cơ chế dự phòng phía máy chủ của Anthropic (`server-side-fallback-2026-07-01`):
  model chính từ chối trả lời thì máy chủ Anthropic tự chuyển sang model dự phòng; vẫn từ chối thì hệ thống chuyển
  sang nhà cung cấp kế tiếp.
- Tìm kiếm nội dung tài liệu của Chat bot (RAG) không cần khoá: văn bản được nhúng bằng mô hình
  `multilingual-e5-small` (giấy phép MIT, hỗ trợ tiếng Việt) chạy cục bộ trong `ml-service`. Mô hình được tải khi
  build image; đổi mô hình thì `document-service` tự index lại toàn bộ tài liệu.
- Đổi khoá xong chạy lại: `docker compose --env-file .env up -d analytics-service`. Không commit
  file `.env`.

### Đề xuất: chạy LLM cục bộ (Ollama)

Doanh nghiệp không muốn gửi dữ liệu ra ngoài có thể chạy một LLM mã nguồn mở ngay trên máy chủ của mình bằng
[Ollama](https://ollama.com) (ví dụ Qwen 2.5 7B hoặc Llama 3.1 8B). Ollama có API tương thích OpenAI, nên chỉ cần
thêm một nhà cung cấp trỏ tới `http://ollama:11434/v1` vào danh sách ở trên; phiên bản này chưa tích hợp sẵn.
Đánh đổi: cần thêm khoảng 6–8 GB RAM (model 7B lượng tử 4-bit) hoặc GPU, và chất lượng tiếng Việt thấp hơn các
model thương mại.

## Chạy cho phát triển cục bộ (không Docker)

Yêu cầu Node.js >= 20. Cài dependency một lần duy nhất ở thư mục gốc (npm workspaces):

```powershell
npm install
npm run build:libs   # bắt buộc build packages/common-dto, common-guard, common-metrics trước
```

Hạ tầng (PostgreSQL, Kafka, MinIO) vẫn nên chạy qua Docker Compose
(`docker compose -f infra/docker-compose.yml --env-file infra/.env up -d postgres minio kafka minio-init`),
sau đó chạy từng service bằng lệnh workspace tương ứng, mỗi service 1 terminal:

```powershell
npm run dev:iam
npm run dev:gateway
npm run dev:project-task
npm run dev:document
npm run dev:notification
npm run dev:analytics
npm run dev:crm
npm run dev:hrm
npm run dev:web
```

Mỗi service đọc cấu hình từ file `.env` riêng trong thư mục `apps/<service>/` (xem
`apps/<service>/.env.example` để biết các biến cần thiết).

## Cấu trúc repo

```
apps/            8 NestJS service + web (React SPA)
packages/        Thư viện dùng chung (common-dto, common-guard, common-metrics)
infra/           docker-compose.yml, script tạo database cho từng service (postgres-init/), schema TimescaleDB, cấu hình Prometheus/Grafana
scripts/         Script seed dữ liệu demo
Doc/             Tài liệu đặc tả (General_idea, Technical_Spec, Wireframe, ClaudeRule)
```

## Observability (Prometheus + Grafana)

Bộ giám sát nằm trong profile `observability`, tắt mặc định. Bật bằng cách sửa dòng
`COMPOSE_PROFILES=${ECAP_MODULES},observability` trong `infra/.env` rồi `docker compose up -d`. Sau khi
các container healthy, giám sát hạ tầng/vận hành (latency, tỷ lệ lỗi HTTP, tài nguyên, Kafka consumer
lag) có sẵn tại:

- Grafana: `http://localhost:3010` (tài khoản `admin` / giá trị `GRAFANA_ADMIN_PASSWORD` trong
  `.env`, mặc định dev là `admin`) - dashboard "ECAP - Tổng quan hạ tầng" được tự động cấu hình sẵn.
- Prometheus: `http://localhost:9090` (chỉ phục vụ debug cục bộ, cùng quy ước với các cổng debug
  hạ tầng khác ở bảng trên).
- Alertmanager: `http://localhost:9095` (cảnh báo chủ động - 4 luật ở
  `infra/prometheus/alert-rules.yml`, định tuyến ở `infra/alertmanager/alertmanager.yml`; **chưa
  có kênh thông báo thật** (Slack/email) vì đây là môi trường 1 máy học viên tự quản - alert vẫn
  được đánh giá/chuyển trạng thái "firing" thật sự, chỉ chưa có ai được báo ngoài giao diện này).

Tách biệt hoàn toàn khỏi Analytics Dashboard nghiệp vụ (KPI công việc/dự án/tài liệu, xem trong
web app) - xem `Doc/Technical_Spec.md` mục 15.

## Sao lưu / phục hồi dữ liệu

Sao lưu thủ công (chưa có lịch cron tự động) cho toàn bộ
mọi database trên server PostgreSQL (10 database, kể cả analytics) và MinIO (mọi bucket đang có, kể cả bucket thêm về sau):

```powershell
npm run backup                                    # tạo backups/<timestamp>/ (đã .gitignore)
npm run restore -- <ten-thu-muc-trong-backups>    # ghi đè dữ liệu hiện tại bằng bản sao lưu đó
```

Yêu cầu stack đang chạy (`docker compose up -d`). Xem `scripts/backup.js`/`scripts/restore.js` để
biết chi tiết.

## Ghi chú

- Giao diện web hỗ trợ tiếng Việt (mặc định) và tiếng Anh, đổi qua nút chọn ngôn ngữ (🌐) ở màn đăng nhập hoặc
  Topbar. Chi tiết kỹ thuật: `Doc/Technical_Spec.md` mục 18.
- Dự án cá nhân, chưa chạy với doanh nghiệp thật. Đọc mục "Hạn chế và cảnh báo" trước khi dùng cho dữ liệu thật.

## Hạn chế và cảnh báo

Danh sách kiểm tra lại với mã nguồn ngày 11/12/2026. Chi tiết kỹ thuật ở `Doc/Technical_Spec.md`.

### Trước khi dùng thật

- Mọi giá trị trong `infra/.env.example` chỉ dùng cho máy cá nhân. Đổi hết mật khẩu và bí mật (`JWT_*`,
  `INTERNAL_SHARED_SECRET`, mật khẩu PostgreSQL, MinIO, Grafana) trước khi cho người khác truy cập.
- Mật khẩu Super Admin mặc định (`SuperAdmin123!`) và mật khẩu demo (`Password123!`) đều công khai trong README.
  Đổi `SUPER_ADMIN_PASSWORD` trong `infra/.env` trước lần chạy đầu.
- Hệ thống chỉ có HTTP. Mật khẩu đi dạng rõ trên mạng, và camera chấm công trên điện thoại qua LAN không chạy vì
  trình duyệt chỉ cho dùng camera trên HTTPS hoặc `localhost`. Mở ra ngoài máy thì đặt một reverse proxy có TLS phía
  trước.
- Quy tắc lương, thuế TNCN, BHXH, ngày phép, làm thêm và kế toán (Thông tư 133) viết theo văn bản pháp luật nhưng chưa
  được kế toán hay doanh nghiệp thật kiểm tra. Dữ liệu demo là giả lập. Kiểm tra tham số pháp lý trước khi tính lương
  thật.
- Nghĩa vụ pháp lý của doanh nghiệp sử dụng (người phụ trách bảo vệ dữ liệu cá nhân, đánh giá tác động khi xử lý dữ
  liệu sinh trắc) nằm ngoài phần mềm.

### Kiến trúc và vận hành

- Chạy trên một máy bằng Docker Compose, mỗi service một bản. Một Kafka broker và một server PostgreSQL chung: hết kết
  nối hoặc đầy đĩa thì mọi service cùng bị ảnh hưởng. Chưa có Kubernetes, chưa có dự phòng (HA).
- Rate-limit, bộ đệm và danh sách tài khoản bị thu hồi nằm trong bộ nhớ từng tiến trình. Chạy nhiều bản một service
  sẽ sai. Khoá tài khoản có hiệu lực chậm nhất khoảng 5 giây.
- TypeORM chạy `synchronize: true`, không có migration: đổi entity có thể sửa hoặc xoá cột ngay lúc service khởi động.
  Sao lưu trước khi nâng cấp (mục "Sao lưu / phục hồi dữ liệu").
- Các doanh nghiệp dùng chung database và phân tách theo `organizationId`, không có database riêng cho từng doanh
  nghiệp.
- Sự kiện giữa các service đi qua Outbox polling, trễ vài giây. CDC Debezium chỉ là bản thử nghiệm cho
  `project-task-service` (mục CDC bên dưới).
- Bật/tắt module áp dụng cho cả bản cài đặt: mọi doanh nghiệp trên cùng server có chung bộ module. Lương chỉ ẩn được,
  không tiết kiệm RAM. Đổi `ECAP_MODULES` làm Gateway được tạo lại, web mất kết nối API vài giây.
- Cờ `--profile` trên dòng lệnh thay thế `COMPOSE_PROFILES`; `docker compose down` thiếu `--profile "*"` sẽ bỏ sót
  container thuộc profile đang tắt.
- Bảng tổng hợp của trang Phân tích được làm mới toàn bộ lúc khởi động: giao dịch nhập lùi quá 3 ngày khi hệ thống đang
  chạy chỉ hiện trên biểu đồ từ lần khởi động sau.
- `ml-service` giới hạn 1 GiB RAM; model nhúng và model khuôn mặt đã chiếm khoảng 470–620 MiB.
- Chưa có kiểm thử tải nhiều người dùng đồng thời; thời gian phản hồi mới đo ở quy mô demo trên một máy.

### Bảo mật

- Cổng Gateway 3000 mở ra LAN cho ứng dụng di động. Gọi thẳng cổng này thì có thể giả header `X-Real-IP` để né
  rate-limit theo IP; chỉ đường qua web (cổng 80) mới gán lại header này.
- Kết nối WebSocket (`/ws/*`) không đi qua rate-limit của Gateway.
- Web chưa có Content-Security-Policy.
- Chia sẻ tài liệu cho một người chưa kiểm tra người đó cùng doanh nghiệp (không lộ nội dung, chỉ lộ việc mã người
  dùng tồn tại). Chia sẻ cho cả phòng ban không tạo thông báo.
- Đặc trưng khuôn mặt lưu dạng số thực chưa mã hoá trong `ml_db`, kể cả trong bản sao lưu.
- `departmentId` trong JWT có thể cũ tới 15 phút sau khi đổi phòng ban của một người.
- Xoá tệp lỗi giữa chừng có thể để lại tệp mồ côi trong MinIO; chưa có job dọn định kỳ.
- Đường dẫn tải tệp được ký cho `MINIO_PUBLIC_ENDPOINT` (mặc định `localhost`). Máy khác trong LAN chỉ xem trước hoặc
  tải được khi biến này là IP của máy chủ.

### AI và phân tích

- Chat bot cần ít nhất một khoá AI. Câu trả lời do dịch vụ AI bên ngoài sinh ra, nên các đoạn tài liệu liên quan được
  gửi tới nhà cung cấp đó; chỉ phần tìm kiếm (model nhúng) chạy cục bộ. Câu hỏi thất bại vẫn tính vào hạn mức ngày.
- Chat bot chưa được đánh giá định lượng trên một bộ câu hỏi có đáp án.
- Tìm kiếm tài liệu chỉ đọc PDF có lớp chữ, Word (`.docx`) và văn bản thuần; bỏ qua Excel, PowerPoint, ảnh và PDF scan.
- Ngưỡng liên quan 0,85 của model nhúng đo trên 22 tài liệu demo; dữ liệu thật có thể cần chỉnh `MIN_RELEVANCE_SCORE`
  (`apps/document-service/src/rag/document-search.service.ts`).
- Dự báo doanh thu, deal và việc trễ hạn học từ dữ liệu của chính doanh nghiệp; ít lịch sử thì chuyển sang trung bình
  hoặc không dự báo.
- Đối chiếu khuôn mặt dùng ngưỡng tham khảo 0,35, chưa hiệu chỉnh, chưa phát hiện ảnh giả (liveness); người giống
  nhau hoặc sinh đôi có thể bị chặn. Chỉ nên dùng để cảnh báo, không dùng làm bằng chứng.
- KPI "việc hoàn thành" có thể chênh nhẹ giữa các biểu đồ (đếm theo việc và theo sự kiện); biểu đồ xu hướng việc chưa
  loại việc đã bị xoá hẳn.

### Nghiệp vụ

- Kế toán chưa có giá vốn và kho theo giá trị (Kho chỉ quản lý số lượng), chưa có tài sản cố định và khấu hao, chưa
  có tờ khai thuế GTGT. Hoá đơn chỉ xuất PDF, chưa có hoá đơn điện tử. Chứng từ mua hàng và chi phí nhập tay.
- Vị trí văn phòng để kiểm tra chấm công là một điểm cho cả bản cài đặt (`OFFICE_LATITUDE`, `OFFICE_LONGITUDE`).
- Lưu trữ dự án không phát sự kiện, nên Phân tích và Thông báo không biết dự án đã được lưu trữ.

### Ứng dụng di động

- Chỉ có Android, bản debug, chưa thử trên thiết bị thật. Chưa có iOS, thông báo đẩy, lưu ngoại tuyến, đối chiếu khuôn
  mặt khi chấm công, màn hình lương (nhân viên chưa xem được phiếu lương trên di động) và màn hình kế toán.
- Chưa đọc danh sách module đang bật: gọi API của module tắt thì nhận lỗi 503.

## CDC Debezium (thử nghiệm, tùy chọn - profile `cdc`)

 Bản thử nghiệm thay Outbox polling (chu kỳ 2.5s) của `project-task-service`
bằng Debezium đọc WAL của bảng `outbox_events` (Outbox Event Router → topic `project-task.events`,
cùng key `organizationId` và cùng envelope `DomainEvent`, nên consumer không phải sửa). Container
`debezium` nằm trong profile **tắt mặc định** `cdc` - `docker compose up -d` thường không bật nó; chỉ
dùng cho demo ngắn (Kafka Connect giới hạn heap 384MB, `mem_limit` 768MB).

Bật/tắt **chỉ** bằng 2 script (PowerShell, chạy từ thư mục gốc repo, stack đang chạy):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\cdc-on.ps1    # bật CDC, tắt polling
powershell -ExecutionPolicy Bypass -File .\scripts\cdc-off.ps1   # tắt CDC, bật lại polling
```

- `cdc-on.ps1`: bật `debezium` (tạo lại `postgres-pt` nếu chưa có `wal_level=logical`), đăng ký
  connector `pt-outbox-connector` (`snapshot.mode=no_data`: không gửi lại dòng outbox cũ), chờ
  replication slot `pt_outbox_slot` hoạt động và polling gửi hết phần tồn, rồi mới tạo lại
  `project-task-service` với `ENABLE_OUTBOX_POLLING=false`.
- `cdc-off.ps1`: chờ Debezium xác nhận đã đẩy tới Kafka mọi thay đổi trước một mốc thời gian, đánh dấu
  `published=true` cho các dòng outbox đó (để polling không gửi lại hàng loạt), bật lại polling, xóa
  connector, dừng `debezium`, xóa replication slot và publication.
- Thứ tự bước trong 2 script đảm bảo không mất sự kiện; có thể trùng lặp vài sự kiện lúc chuyển chế
  độ - vô hại vì `analytics-service`/`notification-service` idempotent theo `eventId`. Chạy lại script
  nhiều lần đều an toàn.
- Không tắt CDC bằng cách chỉ `docker stop debezium` hay sửa `ENABLE_OUTBOX_POLLING` bằng tay: slot
  còn lại khiến Postgres giữ WAL cho nó, còn các dòng outbox CDC đã gửi sẽ bị polling gửi lại.
  `max_slot_wal_keep_size=512MB` chỉ giới hạn lượng WAL giữ lại **cho slot**, không phải tổng dung
  lượng `pg_wal`; vượt ngưỡng thì slot chuyển `lost` và không dùng lại được - `cdc-on.ps1` sẽ báo
  ngay, khi đó chạy `cdc-off.ps1` rồi `cdc-on.ps1`.
- Dừng cả stack: chạy `cdc-off.ps1` trước rồi `docker compose --profile "*" down`. Lệnh
  `docker compose down` thường **bỏ sót** container `debezium` (profile `cdc` không bật) nên nó vẫn
  chạy; `--profile cdc` thì bỏ sót container của module (xem "Bật/tắt module").
- Nếu `docker ps` báo `debezium` **unhealthy** (healthcheck kiểm tra connector và task đều
  `RUNNING`) trong lúc CDC bật thì sự kiện đang dừng (polling đã tắt) - chạy ngay
  `powershell -ExecutionPolicy Bypass -File .\scripts\cdc-off.ps1` để quay về polling, các dòng
  outbox chưa gửi sẽ được polling gửi tiếp, không mất.
- Mỗi lần bật/tắt, script tạo lại container `project-task-service` nên API công việc/dự án gián đoạn
  khoảng 3-20 giây (502 hoặc request treo) - chuyển chế độ **trước** khi bắt đầu demo, không chuyển
  giữa chừng.
- Trên Docker Desktop/WSL, tiến trình `wslrelay.exe` giữ `127.0.0.1` ở các cổng 3000, 80 và 9010 nên
  sau khi container được tạo lại, `localhost` có thể treo khoảng 90 giây trong khi IP LAN của máy trả
  lời ngay - đây là thêm một lý do để chuyển chế độ trước khi demo.
- Mật khẩu DB không nằm trong `infra/debezium/register-pt-connector.json`: connector tham chiếu
  `${env:PT_DB_PASSWORD}` (EnvVarConfigProvider của Kafka Connect), giá trị lấy từ `infra/.env`.
  Provider chỉ cho phép đọc các biến `PT_DB_*` (allowlist).

Kiểm chứng: đổi trạng thái một công việc trên Kanban rồi xem `docker logs --tail 30 debezium` và
`docker logs --tail 30 analytics-service`; log `project-task-service` lúc khởi động có cảnh báo
"Outbox polling dang TAT" khi CDC bật.
