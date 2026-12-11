# Tài liệu hệ thống ECAP

> Tài liệu tổng hợp để nắm toàn bộ hệ thống: hệ thống là gì, chạy thế nào, logic bên trong, vì sao chọn từng công nghệ,
> áp dụng vào doanh nghiệp thật ra sao và khác gì các ứng dụng đang có. Hiện trạng ngày 11/12/2026; kiểm thử tự động ở mục 11
> chạy ngày 11/12/2026, kịch bản trên hệ thống thật và Playwright chạy ngày 29/11/2026; kiểm thử trực tiếp lương, kế toán
> nằm ở `Doc/Technical_Spec.md` §32–§36. Hạn chế đầy đủ:
> `README.md`, mục "Hạn chế và cảnh báo".

## 1. Tóm tắt

**ECAP** (Enterprise Collaboration & Analytics Platform for SMEs) là nền tảng quản trị nội bộ cho doanh nghiệp vừa và
nhỏ, dùng chung cho mọi ngành. Hệ thống gom các nghiệp vụ mà hầu hết doanh nghiệp đều có — giao việc theo dự án, tài
liệu, chấm công, nghỉ phép, lương, kế toán, nhắn tin, khách hàng, sản phẩm và kho — vào một ứng dụng web và một ứng dụng di động, rồi
biến mỗi thao tác của người dùng thành số liệu cho báo cáo, cảnh báo và một trợ lý hỏi–đáp (Trợ lý ECAP).

| Chỉ số | Giá trị |
|---|---|
| Thành phần | 10 service nghiệp vụ (NestJS) + API Gateway + ml-service (Python) + web (React) + ECAP Mobile (Flutter) |
| Triển khai | 17 container chạy bằng một lệnh Docker Compose (22 khi bật giám sát và CDC) |
| Phân quyền | 62 quyền, 4 vai trò mặc định cho doanh nghiệp (Quản trị viên, Giám đốc, Quản lý, Nhân viên) + Quản trị nền tảng |
| Sự kiện | 8 topic Kafka (7 topic sự kiện, gồm `ml.events` cho kết quả dự báo, + 1 hàng đợi lỗi) |
| Ngôn ngữ | Việt, Anh (19 tệp ngôn ngữ mỗi ngôn ngữ, 219 mã lỗi máy đọc được) |
| Kiểm thử | 2.106 kiểm thử tự động (Jest 1.802, Vitest 223, pytest 81; chạy 11/12/2026) + 12 kịch bản trên hệ thống thật (đều đạt, lần chạy gần nhất 29/11/2026); Playwright 18/18 |
| Trợ lý ECAP | 286 đoạn tài liệu đã lập chỉ mục từ 12 tệp |
| Doanh nghiệp demo | 1 ("Demo SME", bán thiết bị máy tính); bộ dữ liệu nội thất – xây dựng đã kiểm chứng tháng 10/2026 rồi gỡ |

## 2. Bài toán thực tế

### 2.1 Hiện trạng

Theo Sách trắng doanh nghiệp Việt Nam 2026 (Cục Thống kê, số liệu đến 31/12/2024), cả nước có gần 839.000 doanh nghiệp
đang hoạt động; nhóm siêu nhỏ và nhỏ chiếm 93,7%, nhóm vừa chiếm 3,7%. Phần lớn doanh nghiệp vừa và nhỏ quản lý nội bộ
bằng nhiều công cụ rời rạc:

| Việc | Công cụ thường dùng | Vấn đề |
|---|---|---|
| Giao việc, theo dõi tiến độ | Excel, nhóm chat | Không biết ai đang làm gì, việc nào trễ; phải hỏi từng người |
| Trao đổi nội bộ | Zalo, Messenger | Quyết định và yêu cầu (xin nghỉ, giải trình) trôi trong tin nhắn, không có hồ sơ |
| Tài liệu | Google Drive, máy cá nhân | Phân quyền lỏng, khó tìm nội quy, nhiều phiên bản lẫn nhau |
| Chấm công | Sổ giấy, máy vân tay, bảng tính | Nhân viên ở công trình khó chấm; cuối tháng gom tay để tính công |
| Khách hàng, kho | Bảng tính riêng từng người | Không nối với nhau, không biết khách đã mua gì, tồn kho sai |
| Báo cáo cho lãnh đạo | Tổng hợp tay cuối tháng | Chậm, dễ sai, không có số liệu kịp thời |

### 2.2 ECAP giải quyết thế nào

| Vấn đề | Cách ECAP xử lý |
|---|---|
| Dữ liệu phân tán | Một hệ thống, một tài khoản, một phân quyền cho mọi nghiệp vụ |
| Không có số liệu kịp thời | Mỗi thao tác sinh một sự kiện; service phân tích cập nhật KPI trong khoảng 2 giây |
| Quy trình trôi trong chat | Đơn nghỉ, giải trình, làm thêm giờ có luồng duyệt; tin nhắn nhắc tới một ngày thì gợi ý tạo đơn nghỉ |
| Khó tìm nội quy, quy trình | Trợ lý ECAP trả lời từ tài liệu nội bộ, có trích nguồn, đúng quyền của người hỏi |
| Chấm công ở hiện trường | Chấm bằng điện thoại: ảnh + GPS + đối chiếu khuôn mặt (chỉ cảnh báo) |
| Phần mềm lớn quá đắt, khó vận hành | Tự cài trên một máy chủ bằng một lệnh; không tốn bản quyền |

## 3. Người dùng và chức năng

### 3.1 Vai trò

| Vai trò | Làm được gì | Thấy dữ liệu của ai |
|---|---|---|
| Nhân viên (23 quyền) | Làm việc được giao, chấm công, xin nghỉ, tra tài liệu, nhắn tin, theo dõi khách hàng mình phụ trách, hỏi Trợ lý ECAP | Của mình và của dự án mình tham gia |
| Quản lý (47 quyền) | Mọi việc của Nhân viên + tạo dự án, giao việc, duyệt nghỉ phép/làm thêm/giải trình, quản lý khách hàng, sản phẩm, kho, xem báo cáo | Phòng ban mình phụ trách |
| Giám đốc (56 quyền) | Mọi việc của Quản lý trên toàn doanh nghiệp + lương, hợp đồng lao động, nghỉ việc, kế toán, quy trình bán hàng, thùng rác; không quản trị hệ thống | Toàn doanh nghiệp |
| Quản trị viên (62 quyền) | Mọi quyền trong doanh nghiệp: thêm thành viên, phòng ban, vai trò, lịch công ty, nhập nhân viên từ Excel | Toàn doanh nghiệp |
| Quản trị nền tảng (Super Admin) | Xem, khoá, mở doanh nghiệp đăng ký; cấp quyền cho vai trò của doanh nghiệp | Danh sách doanh nghiệp, không vào nghiệp vụ |

### 3.2 Chức năng theo module

| Module | Chức năng chính |
|---|---|
| Tài khoản | Đăng ký doanh nghiệp 3 bước, đăng nhập, quên mật khẩu qua email, hồ sơ cá nhân, đổi mật khẩu |
| Tổng quan | Thẻ KPI, xu hướng hoàn thành công việc, phân bổ trạng thái, lọc 7 ngày/30 ngày/quý, theo phòng ban, xuất PDF |
| Dự án & Công việc | Kanban 3 cột, giao việc, bình luận, lịch sử trạng thái, thành viên dự án, tài liệu riêng của dự án |
| Tài liệu | Thư mục toàn công ty / theo dự án, tải lên, phiên bản, chia sẻ, xem trước PDF/Word/Excel/PowerPoint |
| Trợ lý ECAP | Hỏi về tài liệu, công việc, dự án, ngày phép, chấm công của chính mình; câu trả lời có nguồn |
| Khách hàng | Danh sách khách hàng, cơ hội bán hàng 6 giai đoạn, sản phẩm đã mua |
| Danh mục sản phẩm, Kho | Danh mục, sản phẩm (tìm không dấu), kho, tồn kho, nhập/xuất/điều chỉnh, giao dịch theo khách hàng |
| Chấm công | Check-in/out bằng ảnh + GPS + khuôn mặt, nhật ký, bảng công tháng do máy chủ tính, khoá kỳ công, ngoại lệ, giải trình, làm thêm giờ, xuất bảng công mẫu MISA/Fast |
| Nghỉ phép | 3 loại nghỉ, máy chủ kiểm tra và chặn vượt số dư, số dư theo thâm niên và điều chỉnh có ghi chú, duyệt, huỷ, lịch công ty và ngày làm bù |
| Lương & Hợp đồng | Hợp đồng lao động và phụ lục, nhắc hạn; thành phần lương bằng công thức, tham số pháp lý theo mốc hiệu lực; kỳ lương từ bảng công đã khoá, phiếu lương PDF; nghỉ việc có bàn giao và chốt lương cuối |
| Kế toán | Chứng từ sổ kép theo TT133, hoá đơn GTGT in PDF, thu tiền và tuổi nợ, nhập sao kê CSV và đối chiếu, nhật ký chung, sổ cái, công nợ, cân đối tài khoản, B01a-DNN, B02-DNN, khoá sổ và kết chuyển; chứng từ nháp tự sinh từ Khách hàng, Kho, Lương nằm riêng, không lẫn số liệu nhập tay |
| Nhắn tin | Chat 1–1 và nhóm, tin tức thì, số tin chưa đọc, gợi ý Hẹn lịch nghỉ |
| Báo cáo & Phân tích | KPI theo phòng ban, tiến độ dự án, hoạt động tài liệu, xu hướng bán hàng, sản phẩm bán chạy, drill-down, nhận xét AI, phát hiện bất thường |
| Quản trị | Thành viên, phòng ban, ma trận phân quyền, nhập Excel, sự kiện lỗi hệ thống |
| ECAP Mobile | Chấm công, nghỉ phép, công việc, tài liệu, thông báo, nhắn tin trên Android |

## 4. Kiến trúc tổng thể

### 4.1 Sơ đồ

```text
   Trình duyệt (React SPA, qua Nginx)        ECAP Mobile (Flutter)
                    \                          /
                     v                        v
        +-----------------------------------------------+
        |  API Gateway: xác thực JWT, giới hạn tốc độ,  |
        |  định tuyến REST và WebSocket                 |
        +-----------------------------------------------+
           | REST                                   | REST, WebSocket
           v                                        v
  +----------------------------------------+   +-----------------------------------+
  | IAM | Dự án & Công việc | Tài liệu     |   | Thông báo | Kế toán | Phân tích + |
  | Khách hàng | Nhân sự | Kho | Nhắn tin  |   | Trợ lý ECAP | ml-service (Python) |
  |  (mỗi service một database riêng trên  |   | (database riêng; Phân tích thêm   |
  |   1 server PostgreSQL; Tài liệu, Nhân  |   |  extension TimescaleDB)           |
  |   sự, Kho thêm MinIO)                  |   +-----------------------------------+
  +----------------------------------------+                ^
           | ghi outbox_events cùng giao dịch               | tiêu thụ sự kiện
           v                                                |
  +--------------------------------------------------------------------------+
  |  Apache Kafka: iam / project-task / document / crm / hrm / inventory     |
  |  .events + domain-events.dlq                                             |
  +--------------------------------------------------------------------------+
```

Hai kênh giao tiếp tách biệt: **kênh yêu cầu** (đồng bộ, REST/WebSocket qua Gateway) và **kênh sự kiện** (bất đồng bộ,
qua Kafka). Dữ liệu cần từ service khác được nhận qua sự kiện và lưu thành bản sao chỉ đọc (read-model). Chỉ có hai
lời gọi HTTP nội bộ: Tài liệu lấy ảnh chụp thành viên dự án lúc khởi động, Gateway và các server WebSocket lấy danh
sách tài khoản bị thu hồi từ IAM 5 giây một lần.

### 4.2 Các service

| Service | Trách nhiệm | Lưu trữ | Phát sự kiện |
|---|---|---|---|
| API Gateway | Cổng vào duy nhất: kiểm tra JWT, giới hạn tốc độ, chuyển tiếp REST và WebSocket | — (bộ đếm trong bộ nhớ) | — |
| IAM | Doanh nghiệp, người dùng, phòng ban, vai trò, quyền, đăng nhập, quên mật khẩu, quản trị nền tảng | PostgreSQL | `iam.events` |
| Dự án & Công việc | Dự án, thành viên, công việc, Kanban, bình luận, lịch sử trạng thái | PostgreSQL | `project-task.events` |
| Tài liệu | Thư mục, tệp, phiên bản, chia sẻ, phân quyền theo dự án; RAG (trích văn bản, chia đoạn, nhúng, tìm kiếm) | PostgreSQL, MinIO | `document.events` |
| Khách hàng | Khách hàng, cơ hội bán hàng | PostgreSQL | `crm.events` |
| Nhân sự | Chấm công, nghỉ phép, lịch làm việc, lịch công ty, làm thêm giờ, giải trình, bảng công, kỳ công; lương, hợp đồng lao động, nghỉ việc | PostgreSQL, MinIO | `hrm.events` |
| Kho hàng | Danh mục, sản phẩm, kho, tồn kho, biến động, giao dịch khách hàng | PostgreSQL, MinIO | `inventory.events` |
| Nhắn tin | Hội thoại, tin nhắn, số chưa đọc, WebSocket riêng | PostgreSQL | — (không ai cần tiêu thụ) |
| Kế toán | Hệ thống tài khoản TT133, chứng từ, sổ cái, hoá đơn, đối chiếu ngân hàng, báo cáo tài chính, khoá sổ; tiêu thụ sự kiện Khách hàng, Kho, Nhân sự để tạo chứng từ nháp | PostgreSQL | — |
| Thông báo | Tiêu thụ sự kiện, tạo thông báo, đẩy WebSocket; lưu sự kiện lỗi (DLQ) | PostgreSQL | — |
| Phân tích | Bảng chuỗi thời gian, KPI, xu hướng, drill-down, nhận xét AI, Trợ lý ECAP | PostgreSQL + TimescaleDB | — |
| ml-service | Dự báo tự huấn luyện, phát hiện bất thường, nhúng văn bản cho RAG, đăng ký và đối chiếu khuôn mặt, ký điểm khớp, kho ảnh nhận diện | PostgreSQL, MinIO | `ml.events` |

### 4.3 Nguyên tắc thiết kế

- **Mỗi service một cơ sở dữ liệu**: mỗi service một database và role riêng trên cùng một server PostgreSQL; không
  service nào đọc CSDL của service khác; tham chiếu chéo chỉ lưu ID.
- **Gateway là cổng vào duy nhất**: các service không mở cổng ra ngoài và từ chối yêu cầu thiếu bí mật nội bộ do Gateway gắn.
- **Đa người thuê dùng chung lược đồ**: mọi bảng nghiệp vụ có `organization_id`, mọi truy vấn lọc theo tổ chức lấy từ JWT.
- **Thời gian lưu UTC**, gộp theo ngày và hiển thị theo GMT+7.
- **Không tin dữ liệu trình duyệt tự khai**: quyền, phạm vi, điểm khuôn mặt đều do máy chủ quyết định.

## 5. Cách vận hành

### 5.1 Triển khai

```powershell
cd infra
Copy-Item .env.example .env          # đổi các giá trị bí mật trước khi dùng thật
docker compose --env-file .env up -d --build                       # hệ thống trống
docker compose --env-file .env --env-file .env.demo up -d --build   # hoặc: bản demo "Demo SME" (seed một lần)
```

- Hệ thống trống và bản demo tách hẳn: `infra/.env.demo` đặt tên project `ecap-demo` nên bản demo có volume riêng, bật
  profile `demo`, và container `demo-seed` seed một lần: cây phòng ban, Giám đốc, vai trò "Kế toán", chấm công từ
  01/10/2026.

- 17 container: 10 service + Gateway + ml-service + web (Nginx) + PostgreSQL (mọi database, kèm TimescaleDB) + MinIO +
  Kafka (chế độ KRaft) + MailHog (hộp thư thử nghiệm cho quên mật khẩu). Hệ thống chỉ dùng một loại CSDL.
- Profile tuỳ chọn: `observability` (Prometheus, Grafana, Alertmanager, kafka-exporter), `cdc` (Debezium).
- Bật/tắt module: `ECAP_MODULES` trong `infra/.env` (`crm`, `inventory`, `hrm`, `payroll`, `accounting`). Module tắt thì
  container của nó không chạy, Gateway trả 503 `GATEWAY_MODULE_DISABLED`, web ẩn menu, trang, nhóm quyền và thẻ Phân tích
  liên quan. Lương nằm trong `hrm-service` nên chỉ ẩn được. Áp dụng cho cả bản cài đặt, không theo từng doanh nghiệp.
- Chạy được trên máy 16GB RAM: máy ảo Docker giới hạn 5GB, các container lớn có trần bộ nhớ.
- Mọi container trong một mạng nội bộ; chỉ `web` và `gateway` mở cổng; cổng CSDL chỉ nghe trên `127.0.0.1`.

### 5.2 Một yêu cầu đi qua hệ thống

Ví dụ: Quản lý mở trang Nghỉ phép.

1. Trình duyệt gửi `GET /api/v1/leave-requests` kèm access token (JWT) tới Nginx, Nginx chuyển tới Gateway.
2. Gateway kiểm tra chữ ký JWT và danh sách tài khoản bị thu hồi (bản sao trong bộ nhớ, lấy từ IAM), kiểm tra giới hạn tốc độ (300 yêu cầu/phút mỗi người).
3. Gateway chuyển yêu cầu tới service Nhân sự, gắn header nội bộ: mã tổ chức, mã người dùng, phòng ban, quyền, bí mật nội bộ.
4. Service Nhân sự kiểm tra bí mật nội bộ, kiểm tra quyền `leave_request:view`, suy ra phạm vi dữ liệu (phòng ban của Quản lý).
5. Truy vấn PostgreSQL của service, lọc theo tổ chức và phạm vi, trả kết quả phân trang `{data, meta}`.
6. Giao diện (TanStack Query) lưu bộ đệm và hiển thị; lỗi có `errorCode` thì dịch theo ngôn ngữ đang chọn.

### 5.3 Một sự kiện đi qua hệ thống

Ví dụ: Nhân viên kéo thẻ công việc sang "Hoàn thành".

1. Service Dự án & Công việc mở một giao dịch, khoá hàng của công việc (`SELECT … FOR UPDATE`), kiểm tra lại trạng thái.
2. Trong **cùng giao dịch**: cập nhật công việc, ghi lịch sử trạng thái, ghi một dòng vào bảng `outbox_events`
   (`eventId`, `eventType = task.status_changed`, `organizationId`, `payload`).
3. Tiến trình nền đọc outbox mỗi 2,5 giây, gửi lên topic `project-task.events` (khoá thông điệp là mã tổ chức để giữ thứ tự
   trong một tổ chức), đánh dấu đã gửi khi Kafka xác nhận.
4. Service Phân tích nhận sự kiện, bỏ qua nếu `eventId` đã xử lý, ghi vào bảng chuỗi thời gian `fact_task_events`; bảng
   tổng hợp liên tục và bộ đệm KPI được cập nhật; WebSocket đẩy KPI mới tới dashboard.
5. Service Thông báo nhận cùng sự kiện, xác định người cần báo, lưu PostgreSQL, đẩy qua WebSocket tới chuông.
6. ml-service nhận sự kiện để cập nhật dữ liệu cho dự báo và phát hiện bất thường; cứ 5 phút huấn luyện lại cho tổ chức
   có dữ liệu mới rồi gửi kết quả qua `ml.events`. Service Phân tích lưu kết quả, dựng lại nhận xét và báo trang Phân tích
   đang mở tự tải lại.

Độ trễ đo được tới bảng phân tích: khoảng **2,0 giây**. Ở **chế độ CDC**, Debezium đọc thẳng nhật ký ghi (WAL) của
PostgreSQL cho bảng outbox thay vì đọc định kỳ: **0,40–0,62 giây**, cùng định dạng thông điệp nên nơi nhận không phải sửa.

### 5.4 Khi có sự cố

| Sự cố | Hệ thống xử lý |
|---|---|
| Kafka tạm ngừng | Sự kiện vẫn nằm trong bảng outbox, được gửi khi Kafka sống lại; không mất |
| Tiến trình gửi dừng giữa chừng | Sự kiện có thể gửi lại lần nữa; nơi nhận bỏ qua theo `eventId` |
| Lỗi hạ tầng khi xử lý sự kiện | Thử lại tối đa 5 lần |
| Sự kiện sai định dạng hoặc hết lượt thử | Chuyển vào `domain-events.dlq`, lưu PostgreSQL, xem ở trang "Sự kiện lỗi hệ thống" |
| Một service sập | Các service khác vẫn chạy; Gateway trả lỗi cho riêng chức năng đó |
| Một nhà cung cấp AI lỗi, hết hạn mức hoặc quá 30 giây | Tự chuyển sang nhà kế tiếp theo `LLM_PROVIDER_ORDER`; tất cả lỗi thì nhận xét theo quy tắc vẫn hiện, chỉ Trợ lý ECAP báo lỗi |
| Dịch vụ nhận diện chậm quá 5 giây | Chấm công vẫn thành công, chỉ không có điểm khuôn mặt |

Kiểm thử dưới tải: 1.862 sự kiện, 0 mất; khởi động lại PostgreSQL và Kafka khi đang chạy, hệ thống tự phục hồi.

### 5.5 Đưa một doanh nghiệp mới vào hệ thống

1. Doanh nghiệp tự đăng ký (3 bước) → có Quản trị viên và 4 vai trò mặc định (Quản trị viên, Giám đốc, Quản lý, Nhân viên).
2. Quản trị viên tạo phòng ban, nhập nhân viên từ Excel (kèm ZIP ảnh nhận diện nếu muốn; nhân viên phải tự xác nhận đồng ý).
3. Tạo danh mục sản phẩm, kho, lịch công ty; chỉnh quyền vai trò. Module cả máy chủ không dùng thì tắt trong `ECAP_MODULES`.
4. Tải nội quy, quy trình lên thư mục toàn công ty → Trợ lý ECAP tự lập chỉ mục (mỗi 10 giây, 3 tệp/lượt).
5. Quản lý tạo dự án, giao việc; nhân viên bắt đầu chấm công, làm việc. Số liệu tự có trên dashboard.

Dữ liệu demo được tạo bằng script gọi API thật (không chèn thẳng CSDL). Bản demo có một doanh nghiệp "Demo SME".

## 6. Logic hoạt động theo module

### 6.1 Tài khoản và đăng nhập

- Mật khẩu băm bcrypt; nhánh tài khoản không tồn tại vẫn so sánh giả để thời gian phản hồi như nhau (chống dò tài khoản).
- Access token JWT 15 phút, giữ trong bộ nhớ trang; refresh token 7 ngày trong cookie `httpOnly`, lưu dạng băm, thu hồi được.
- Sai mật khẩu 5 lần trong 15 phút → khoá tạm tài khoản (bộ đếm trong PostgreSQL của IAM, tách khỏi giới hạn theo IP).
- Email chuẩn hoá (chữ thường, bỏ khoảng trắng) ở mọi đường ghi.

### 6.2 Dự án và công việc

- Kanban 3 trạng thái: Cần làm, Đang làm, Hoàn thành. Giao diện đổi vị trí ngay, máy chủ từ chối thì trả về chỗ cũ.
- Đổi trạng thái: giao dịch + khoá hàng + kiểm tra lại → không mất thao tác khi hai người cùng kéo.
- Giao việc cho ai thì người đó tự thành thành viên dự án. "Người thuộc dự án" = người phụ trách, thành viên, người tạo.
- Dự án chỉ hoàn thành khi mọi công việc xong; gỡ thành viên còn việc chưa xong bị từ chối (409).

### 6.3 Tài liệu

- Thư mục cấp gốc là "toàn công ty" (ai cũng xem, chỉ Quản trị viên ghi) hoặc gắn một dự án (chỉ người thuộc dự án thấy).
- Kiểm tra quyền xem đi từ thư mục lên gốc: có chia sẻ → được; thư mục hạn chế không có quyền → chặn; thư mục của dự án
  ngoài phạm vi → chặn. Mỗi lần kiểm tra chỉ 2 truy vấn.
- Định dạng tệp xác minh bằng vài byte đầu (magic bytes); tải xuống qua URL có chữ ký, hết hạn 15 phút; tệp văn bản ép tải xuống.
- Tải lên lại cùng tệp → giữ phiên bản cũ.
- Xem trước Office: tối đa 15MB, đọc mục lục ZIP trước khi giải nén (chặn bom nén), lọc script và liên kết nguy hiểm; Word hiển thị trong iframe sandbox không có `allow-scripts`, kèm CSP riêng chặn mọi tài nguyên ngoài.
- Lập chỉ mục RAG: trích văn bản (PDF có lớp chữ, Word, văn bản thuần) → chia đoạn ~800 ký tự, chồng lấn 100 → nhúng 384
  chiều bằng `multilingual-e5-small` chạy cục bộ trong ml-service (không cần khoá AI) → lưu `real[]`. Đánh dấu phiên bản
  trước khi xử lý để sự cố không gây lặp vô hạn; đổi model nhúng thì tự lập chỉ mục lại.

### 6.4 Chấm công

- Mỗi người một bản ghi mỗi ngày (GMT+7). Check-in/out bắt buộc ảnh chụp trực tiếp; GPS tuỳ chọn, chờ tối đa 5 giây.
- Cờ "tại văn phòng/ngoài văn phòng" từ GPS chỉ để tham khảo (định vị trong nhà lệch, GPS có thể bị giả). Mỗi lần triển khai có một tọa độ (`OFFICE_LATITUDE`, `OFFICE_LONGITUDE`, bán kính mặc định 200 m); chưa đặt tọa độ thì cờ không hiện.
- Đối chiếu khuôn mặt (khi đã đăng ký và đồng ý):
  1. Trình duyệt gửi ảnh tới ml-service: YuNet phát hiện khuôn mặt và 5 điểm mốc → căn chỉnh 112×112 → ArcFace ResNet100 ra
     vector 512 chiều → cosine với vector đã đăng ký; ngưỡng 0,35.
  2. ml-service trả điểm + token `base64url(payload).base64url(HMAC-SHA256)`; payload gồm tổ chức, người dùng, điểm, SHA-256
     của ảnh, hạn 5 phút; khoá ký suy ra từ bí mật nội bộ bằng nhãn riêng.
  3. Trình duyệt gửi chấm công kèm ảnh và token; service Nhân sự kiểm chữ ký (so sánh thời gian hằng), đúng tổ chức, người
     dùng, còn hạn, SHA-256 khớp đúng ảnh vừa nhận → lưu điểm và tự tính cờ khớp. Sai bất kỳ điều kiện nào → bỏ điểm, ghi log,
     chấm công vẫn thành công.
- Giải trình sửa công, đăng ký làm thêm giờ → trưởng phòng gần nhất (đi ngược cây phòng ban) nhận thông báo và duyệt. Trần
  làm thêm theo tháng/năm cấu hình trong chính sách (mặc định 40/200 giờ, tối đa 40/300 theo Bộ luật Lao động 2019 Điều 107).
- **Lịch làm việc** (bảng `work_schedules`, nhiều lịch, một lịch mặc định): ngày làm trong tuần, giờ vào, giờ ra, gia hạn đi muộn, gia hạn về sớm, giờ nghỉ; mặc định thứ 2–6, 08:30–17:30, nghỉ 60 phút. Lịch gán cho phòng ban (phòng con kế thừa) hoặc từng người; người không được gán theo lịch mặc định. Lịch công ty có thêm loại **Ngày làm bù**. Ưu tiên: lễ thắng tất cả; làm bù biến ngày nghỉ tuần thành ngày làm; còn lại theo lịch tuần.
- **Ca và bảng xếp ca**: danh mục ca (có ca qua đêm); trưởng phòng xếp ca hoặc ngày nghỉ theo từng ngày cho người trong phạm vi. Ngày có ca dùng giờ của ca, là ngày làm việc kể cả cuối tuần hay ngày lễ (người được xếp ca vẫn chấm công ngày lễ). Không xoay ca tự động.
- **Bảng công tháng do máy chủ tính** (`hrm-service`, hàm thuần `computeMonth`); trình duyệt chỉ hiển thị và xuất CSV, MISA/Fast. Ký hiệu: X đi làm, Q thiếu lượt chấm, LN đi làm ngày nghỉ, P phép năm, OM nghỉ ốm, KL nghỉ không lương, L lễ, V vắng. Công: X, Q, P, OM, L bằng 1; LN, KL, V bằng 0. **Chấm công thắng đơn nghỉ.** Làm thêm chỉ tính theo đơn đã duyệt và phần giao với giờ chấm thực tế. Sửa công tay có ghi chú bắt buộc, bỏ sửa được; tính lại vẫn giữ dòng sửa tay. Nhân viên đã vô hiệu hoá chỉ được tính ở kỳ đang mở nếu có chấm công trong tháng.
- **Kỳ công**: chỉ khoá được tháng đã kết thúc, người có quyền quản trị tổ chức; còn đơn chờ phải xác nhận thêm (`force`); khoá lưu bản chụp số liệu nên số không đổi khi dữ liệu đổi; mở khoá bắt buộc nêu lý do. Tháng khoá chặn duyệt đơn nghỉ, làm thêm, giải trình và sửa tay; huỷ đơn đang chờ vẫn được.
- **Tab Ngoại lệ**: đi muộn, về sớm, vắng, quên chấm ra, chưa chấm vào hôm nay, làm thêm không có chấm công; kèm số đơn đang chờ, lọc theo loại, phân trang, theo phạm vi Quản lý hoặc toàn tổ chức.
- Bảng công tính theo lịch và ca riêng của từng người; ngày có nửa buổi nghỉ chia đôi sáng/chiều. Người nghỉ việc chỉ tính công tới ngày làm việc cuối; các ngày sau để trống. Bảng công vẫn xuất được sang MISA/Fast; lương tính trong ECAP (mục 6.13). Trong tháng đang chạy, phần lớn nhân viên hiện "Thiếu công" vì công chuẩn tính cả tháng.
- Dữ liệu demo: `npm run seed:attendance` tạo chấm công giả lập từ 01/10/2026 tới hôm qua cho doanh nghiệp demo. Script ghi thẳng SQL, không đi qua sự kiện, nên trang Phân tích và phát hiện bất thường không tính dữ liệu này; phải nói rõ đây là dữ liệu giả lập.

### 6.5 Nghỉ phép

- Ba loại, lưu ở cột `leave_type`: phép năm (có lương, trừ số dư), nghỉ ốm (có lương, không trừ số dư), nghỉ không lương (không lương, không trừ số dư). Ứng dụng di động cũng có ô chọn loại nghỉ (`flutter test` 27/27; chưa chạy trên thiết bị thật).
- Khi tạo đơn, máy chủ kiểm tra: ngày hợp lệ và không ở quá khứ; có ít nhất một ngày làm việc theo lịch công ty (`LEAVE_NO_WORKING_DAYS`); không trùng đơn đang chờ hoặc đã duyệt của chính người đó (`LEAVE_OVERLAP`); với phép năm, không vượt số dư (`LEAVE_BALANCE_EXCEEDED`), tính theo từng năm đơn chạm tới. Có khoá theo người nên hai đơn gửi đồng thời không cùng lọt. Khi duyệt, kiểm tra lại số dư và chặn nếu tháng đã khoá.
- Số dư: thực hưởng = phép cơ bản + thâm niên + điều chỉnh; còn lại = thực hưởng − đã dùng − đang chờ. Máy chủ tính; web, ứng dụng di động và Trợ lý ECAP dùng chung số này. Điều chỉnh thủ công có ghi chú (`leave_balance_adjustments`), chỉ thêm, không sửa, không xoá, chỉ người có quyền quản trị tổ chức; phần đã dùng vẫn tính lại từ đơn đã duyệt.
- Quản lý chỉ duyệt đơn của phòng mình, không tự duyệt; đơn của Quản lý do Quản trị viên duyệt. Duyệt có khoá hàng.
- Nghỉ nửa ngày: đơn một ngày chọn cả ngày, sáng hoặc chiều; đơn nhiều ngày chọn nghỉ từ chiều ngày đầu và/hoặc tới sáng ngày cuối. Đếm phép bước 0,5; đơn sáng và đơn chiều cùng ngày không trùng.
- Huỷ được khi đơn còn chờ, hoặc đã duyệt nhưng chưa tới ngày nghỉ (trạng thái Đã huỷ, trả lại số dư). Tạo hoặc huỷ đơn thì trưởng phòng gần nhất nhận thông báo. Duyệt xong → sự kiện → thông báo tức thời cho nhân viên.

### 6.6 Nhắn tin

- Hội thoại 1–1 không tạo trùng giữa hai người; nhóm bắt buộc có tên; người tạo hoặc Quản lý thêm/bớt thành viên nhóm.
- WebSocket: mỗi người một phòng `user:<id>`, mỗi hội thoại một phòng; kiểm tra là thành viên trước khi cho vào phòng.
- Gợi ý **Hẹn lịch nghỉ**: bộ quy tắc chạy trên trình duyệt nhận ra cụm chỉ ngày ("mai", "thứ Sáu", "31/10"…), kể cả khi gõ
  không dấu, rồi mở đơn nghỉ với ngày điền sẵn. Không dùng AI.

### 6.7 Khách hàng

- Nhiều quy trình bán hàng tự cấu hình (bật/tắt, mặc định), mỗi giai đoạn có xác suất chốt; luôn có một giai đoạn Thắng và một
  Thua. Doanh nghiệp mới có sẵn quy trình "Bán hàng" 6 giai đoạn. Dự báo doanh thu = giá trị × xác suất, theo giai đoạn và tháng
  dự kiến chốt.
- Giá trị tiền lưu kiểu `numeric` của PostgreSQL với bộ chuyển đổi riêng, không sai do làm tròn số thực.

### 6.8 Sản phẩm và kho

- Mã SKU duy nhất trong một doanh nghiệp; không xoá được danh mục còn sản phẩm, sản phẩm đã có giao dịch.
- Tồn kho là giá trị dẫn xuất: chỉ đổi qua một hàm duy nhất ghi biến động (nhập dương, xuất âm, điều chỉnh tuỳ dấu), có khoá
  hàng; CSDL ràng buộc tồn kho ≥ 0; xuất vượt tồn → từ chối kèm số còn thiếu.
- Giao dịch của khách hàng lưu giá tại thời điểm bán; chọn kho thì trừ kho cùng giao dịch; xoá giao dịch đã trừ kho → tự ghi
  biến động hoàn lại.
- Sự kiện `customer_purchase.created` → bảng `fact_product_sales` → xu hướng bán hàng và sản phẩm bán chạy.

### 6.9 Báo cáo và phân tích

- Bảng sự kiện (hypertable TimescaleDB) cho công việc, tài liệu, hoạt động người dùng, bán hàng; bảng tổng hợp liên tục theo
  ngày GMT+7; bộ đệm KPI trong bộ nhớ.
- KPI theo phòng ban: service Phân tích tự duy trì bảng chiều `dim_user` (người dùng → phòng ban) từ sự kiện của IAM.
- Drill-down: bấm một cột biểu đồ mở bảng chi tiết theo phòng ban hoặc dự án.
- **Chạy nền, không có nút bấm**: kết quả hiện ngay khi mở trang và tự cập nhật qua WebSocket khi có dữ liệu mới. Quản lý
  chỉ thấy phòng mình; pipeline bán hàng chỉ hiện ở phạm vi tổ chức.
- **Dự báo tự huấn luyện** (ml-service, scikit-learn, trên dữ liệu của chính doanh nghiệp): doanh thu 30 ngày tới (Ridge,
  kiểm tra lùi 14 ngày), xác suất thắng từng deal và doanh thu kỳ vọng (hồi quy logistic), công việc có nguy cơ trễ hạn
  (hồi quy logistic). Thiếu dữ liệu thì chuyển sang trung bình hoặc quy tắc, và giao diện ghi rõ cách tính.
- **Phát hiện bất thường**: với mỗi nhân viên trong phạm vi, tính tỉ lệ hoàn thành, số việc quá hạn, tỉ lệ đi làm → chuẩn
  hoá → Isolation Forest, tỉ lệ gắn cờ cố định 10%.
- **Nhận xét**: gửi số liệu đã tổng hợp (không có danh tính) cho nhà cung cấp AI đầu tiên có khoá (Claude, Gemini, Groq,
  ChatGPT theo `LLM_PROVIDER_ORDER`), kèm kế hoạch hành động; AI không tự tính số liệu. Không có khoá thì dùng bản nhận
  xét theo quy tắc thống kê.

### 6.10 Trợ lý ECAP

- Mô hình lai: **RAG** cho tài liệu (ít thay đổi) + **gọi công cụ** cho dữ liệu thay đổi liên tục.
- 5 công cụ, mỗi công cụ là một lời gọi API qua Gateway bằng JWT của người hỏi: tìm tài liệu, công việc của tôi, tiến độ dự
  án, số dư phép của tôi, chấm công hôm nay của tôi. Công cụ chỉ hiện cho LLM khi người hỏi có quyền tương ứng.
- Tìm tài liệu: nhúng câu hỏi (model cục bộ) → lọc tệp người hỏi được xem (dùng chung bộ lọc với danh sách tệp) → cosine →
  giữ điểm ≥ 0,85.
- Mô hình sinh: nhà cung cấp đầu tiên có khoá theo `LLM_PROVIDER_ORDER` (với Gemini là bản `flash-lite`, 1–2 giây/lượt), lỗi
  thì chuyển nhà kế tiếp; không có khoá nào thì Trợ lý tắt. Tối đa 4 vòng công cụ, 45 giây/câu; 30 câu/người/ngày;
  hai câu cùng lúc trong một hội thoại → từ chối câu sau mà không trừ lượt.
- An toàn: danh tính luôn lấy từ JWT, không từ LLM; công cụ chỉ đọc; nội dung tài liệu đưa vào như dữ liệu, không như chỉ dẫn.

### 6.11 Phân quyền và phạm vi dữ liệu

- RBAC: người dùng — vai trò — quyền dạng `tài_nguyên:hành_động`; mỗi service tự kiểm tra bằng guard (không phụ thuộc Gateway).
- Hàm dùng chung `resolveDataScope()` suy ra phạm vi từ quyền trong JWT: toàn tổ chức (có `user:manage`), phòng ban (có
  quyền cấp Quản lý của module và có phòng ban), bản thân (còn lại).
- Phạm vi áp cho **cả đường đọc và đường ghi**; ngoài phạm vi trả 404 như "không tồn tại" để không lộ bản ghi.
- Người giữ vai trò không tự thêm quyền cho chính vai trò đó.

### 6.12 Thông báo

- Tiêu thụ 5 topic (IAM, Dự án & Công việc, Tài liệu, Khách hàng, Nhân sự), bỏ trùng theo `eventId`, xác định người nhận,
  lưu PostgreSQL, đẩy qua WebSocket. Một nhóm tiêu thụ riêng nhận hàng đợi lỗi của toàn hệ thống.

### 6.13 Lương, hợp đồng, nghỉ việc

- Module trong Nhân sự, dùng thẳng bảng công đã khoá, đơn nghỉ và số dư phép.
- Kế toán cấu hình thành phần lương bằng công thức kiểu Excel (bộ phân tích tự viết, không `eval`); tham số pháp lý
  (lương tối thiểu vùng, mức tham chiếu, tỷ lệ bảo hiểm, giảm trừ gia cảnh) lưu theo mốc hiệu lực, nên tính lại kỳ cũ
  vẫn ra số cũ.
- Kỳ lương `DRAFT` → `LOCKED`; khoá kỳ phát sự kiện `payroll.run_locked` cho Kế toán.
- Nghỉ việc: danh mục bàn giao, chỉ hoàn tất khi kỳ lương tháng nghỉ đã khoá.

### 6.14 Kế toán

- Service riêng, sổ kép theo hệ thống tài khoản TT133 (nạp sẵn, sửa được). Chứng từ ghi dạng định khoản Nợ/Có nên luôn
  cân; số chứng từ cấp khi ghi sổ; ghi sổ, huỷ, khoá sổ chạy tuần tự theo doanh nghiệp bằng advisory lock.
- Khoá sổ theo thứ tự tháng, tháng còn nháp không khoá được; khi khoá tự kết chuyển doanh thu, chi phí về 911 và kết quả
  sang 4212; kỳ đã khoá không ghi sổ thêm.
- B01a-DNN và B02-DNN là mẫu dạng dữ liệu, đổi theo văn bản mới không phải sửa mã tính.
- Phát hành hoá đơn tự ghi sổ Nợ 131 / Có doanh thu và thuế GTGT đầu ra; thu tiền gắn hoá đơn cập nhật đã thu, tuổi nợ.
- Sao kê CSV: tự nhận cột, chống nhập trùng, tự khớp một-một với chứng từ ngân hàng cùng số tiền trong 5 ngày.
- Nghe sự kiện Khách hàng, Kho, Nhân sự và chỉ tạo **bản nháp** (khách hàng → đối tượng công nợ, deal thắng và giao dịch
  Kho → hoá đơn nháp, khoá kỳ lương → chứng từ hạch toán lương); bản nháp nằm ở thẻ "Tự động", kế toán duyệt rồi mới
  ghi sổ.

### 6.15 Thùng rác

- Xoá dự án, công việc, thư mục, tệp, khách hàng, deal, sản phẩm, kho, mục lịch công ty, vai trò, phòng ban, chứng từ, hoá đơn...
  đều vào thùng rác của service sở hữu (bảng `trash_items`, lưu ảnh chụp dữ liệu kèm dữ liệu con). Khôi phục chèn lại đúng
  id cũ và phát sự kiện `*.restored`, nên báo cáo phân tích và chứng từ kế toán tự sinh trở lại như trước khi xoá.
- Người có quyền `trash:manage` xem và xoá hẳn mọi mục; người khác chỉ thấy, khôi phục mục mình đã xoá. Sau 30 ngày (cấu hình
  `TRASH_RETENTION_DAYS`) tự xoá hẳn; tệp MinIO chỉ bị xoá lúc đó.

## 7. Bảo mật và quyền riêng tư

| Lớp | Biện pháp |
|---|---|
| Xác thực | bcrypt, JWT ngắn hạn, refresh token `httpOnly`, thu hồi qua bảng `revoked_users`, khoá tạm khi sai nhiều lần |
| Phân quyền | Guard ở mọi service, phạm vi dữ liệu ở đường đọc và ghi, chặn tự nâng quyền |
| Cách ly doanh nghiệp | Lọc `organizationId` ở mọi truy vấn, truy cập chéo trả 404 |
| Mạng | Chỉ Gateway và web mở cổng; bí mật nội bộ giữa Gateway và service; cổng CSDL chỉ nghe nội bộ |
| Tệp | Kiểm tra magic bytes, giới hạn dung lượng, URL có hạn, chống bom nén, lọc nội dung và iframe sandbox khi xem trước |
| Dữ liệu sinh trắc | Đồng ý trước (có phiên bản), chỉ dùng xác minh 1:1 khi chấm công, không đi vào sự kiện/log/AI, xoá khi rút đồng ý, vô hiệu hoá hay xoá tài khoản; theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 |
| AI | Danh tính từ JWT, công cụ chỉ đọc, chống chèn lệnh, giới hạn tài nguyên |

Đã rà soát theo các nhóm lỗ hổng OWASP và kiểm thử chéo cho từng tính năng lớn. Rủi ro còn lại: header `X-Real-IP` có thể
bị giả nếu gửi thẳng tới cổng 3000 của Gateway (đang mở cho ứng dụng di động); GPS do thiết bị cung cấp; đoạn tài liệu liên
quan được gửi tới dịch vụ AI bên ngoài; chia sẻ tài liệu cho một người chưa kiểm tra người đó thuộc tổ chức (không đọc được tài liệu
tổ chức khác, chỉ gửi được thông báo tới một mã người dùng tuỳ ý). Từ 29/11/2026, giao việc, thêm thành viên và đặt người phụ trách
dự án cho người ngoài tổ chức bị chặn (404) qua bản sao `dim_user`; người vừa được mời giao việc được sau khoảng 2 giây.

## 8. Công nghệ sử dụng và lý do chọn

| Thành phần | Công nghệ | Vì sao chọn | Phương án đã cân nhắc |
|---|---|---|---|
| Kiến trúc | Microservices | Tách lỗi, phát triển song song, mở rộng theo từng nghiệp vụ | Monolith: đơn giản hơn ở quy mô nhỏ nhưng một lỗi kéo cả hệ thống, khó chia việc cho nhóm |
| Backend | Node.js, NestJS, TypeScript | Kiến trúc module, DI, guard sẵn có; cùng ngôn ngữ với frontend, dùng chung kiểu dữ liệu | Express thuần (thiếu cấu trúc), Java Spring (nặng hơn cho máy 16GB) |
| Học máy | Python 3.12, FastAPI | Hệ sinh thái NumPy, scikit-learn, ONNX Runtime chỉ đầy đủ trên Python | Chạy mô hình trong Node (thư viện yếu) |
| Frontend | React 18, Vite, TailwindCSS, TanStack Query, Zustand, Recharts | Hệ sinh thái lớn, dựng nhanh; tách bộ đệm dữ liệu máy chủ khỏi trạng thái giao diện | Angular (nặng), Redux (nhiều mã mẫu) |
| CSDL | PostgreSQL 16, một server, mỗi service một database + role | Giao dịch ACID, khoá hàng, `numeric` chính xác, logical replication cho CDC; một loại CSDL nên máy khách cài và sao lưu đơn giản | MySQL (yếu hơn về kiểu dữ liệu và CDC); nhiều loại CSDL (MongoDB cho thông báo, Redis cho bộ đệm): thêm vận hành mà dữ liệu không cần |
| CSDL phân tích | Extension TimescaleDB trên cùng server | Hypertable, tổng hợp liên tục, vẫn là PostgreSQL và SQL | ClickHouse (thêm công nghệ mới, nặng), tính trực tiếp trên CSDL nghiệp vụ (vi phạm tách CSDL) |
| Message broker | Apache Kafka (KRaft) | Lưu bền, đọc lại được, nhiều nhóm tiêu thụ độc lập | RabbitMQ (xoá thông điệp sau khi tiêu thụ, khó đọc lại), gọi HTTP trực tiếp (ràng buộc chặt) |
| Bảo đảm sự kiện | Outbox Pattern | Ghi sự kiện cùng giao dịch, không mất khi lỗi giữa chừng | Gửi thẳng lên Kafka (dual-write), giao dịch phân tán 2PC (Kafka không hỗ trợ XA) |
| CDC | Debezium | Đọc WAL, độ trễ dưới 1 giây, cùng định dạng outbox | Viết bộ đọc WAL riêng |
| Bộ đệm, bộ đếm | Bộ nhớ trong tiến trình + bảng PostgreSQL | Mỗi service chạy một bản nên bộ đếm rate-limit và bộ đệm KPI để trong bộ nhớ; thu hồi tài khoản, đếm đăng nhập sai cần bền nên nằm trong PostgreSQL của IAM | Redis (thêm một hệ thống phải vận hành; cần khi chạy nhiều bản của cùng service) |
| Lưu tệp | MinIO | Tương thích S3, tự chạy trong Docker, URL có chữ ký | Lưu tệp trong CSDL (phình CSDL), dịch vụ đám mây (dữ liệu ra ngoài) |
| Thời gian thực | Socket.IO | Phòng theo người/hội thoại, tự kết nối lại | Polling (chậm, tốn tải) |
| Nhận diện khuôn mặt | OpenCV YuNet + ONNX Runtime ArcFace | Mô hình có sẵn, chạy CPU, dữ liệu không rời máy chủ | API nhận diện đám mây (gửi ảnh ra ngoài), tự huấn luyện (không đủ dữ liệu) |
| Bất thường | scikit-learn Isolation Forest | Không cần nhãn, nhanh trên tập nhỏ | Mô hình học sâu (thừa với dữ liệu vài chục người) |
| Dự báo | scikit-learn Ridge, hồi quy logistic, huấn luyện lại mỗi chu kỳ | Nhẹ, vài giây trên dữ liệu SME, giải thích được | Học sâu, NeuralForecast (cần nhiều dữ liệu hơn SME có) |
| LLM | Claude, Gemini, Groq, ChatGPT theo thứ tự trong `.env`, khoá do doanh nghiệp tự điền | Không phụ thuộc một nhà cung cấp; nhà này lỗi thì nhà kia thay | LLM tự vận hành qua Ollama (thêm 6–8GB RAM, tiếng Việt kém hơn; ghi ở README), tự fine-tune (tốn dữ liệu, kém linh hoạt hơn RAG) |
| Nhúng văn bản | `multilingual-e5-small` int8 (ONNX) trong ml-service | Hỗ trợ tiếng Việt, ~118MB, chạy CPU, tài liệu không rời máy chủ khi lập chỉ mục, không cần khoá | Embedding của nhà cung cấp (gửi toàn bộ tài liệu ra ngoài, tốn hạn mức) |
| Lưu vector | Mảng `real[]` của PostgreSQL | Vài trăm đoạn, so tuần tự đủ nhanh, không đổi image CSDL | pgvector (dùng khi dữ liệu lớn) |
| Di động | Flutter | Một mã nguồn, dựng APK nhanh, dùng lại API web | React Native |
| Triển khai | Docker Compose | Một lệnh cho cả hệ thống trên một máy | Kubernetes (thừa cho một máy, để hướng phát triển) |
| Giám sát | Prometheus, Grafana, Alertmanager | Chuẩn phổ biến, tách khỏi phân tích nghiệp vụ | Chỉ đọc log |
| Kiểm thử, CI | Jest, Supertest, Vitest, pytest, Playwright, GitHub Actions | Phủ backend, frontend, Python, đầu–cuối; CI miễn phí cùng GitHub | — |

## 9. Áp dụng thực tế

### 9.1 Loại doanh nghiệp phù hợp

ECAP không có trường "ngành nghề" và không có danh mục nào gắn cứng với ngành; phòng ban, vai trò, danh mục sản phẩm, kho,
thư mục, nội quy đều do doanh nghiệp tự tạo. Chuyển ngành là cấu hình và nhập dữ liệu, không sửa mã.

| Mức độ | Loại doanh nghiệp | Lý do |
|---|---|---|
| Dùng được ngay | Thương mại, phân phối | Dùng đủ khách hàng, kho, xu hướng bán hàng, dự án |
| Dùng được ngay | Dịch vụ CNTT, agency, tư vấn | Làm theo dự án, nhiều tài liệu, Trợ lý ECAP tra quy trình |
| Dùng được ngay | Xây dựng, nội thất | Dự án thi công, chấm công bằng ảnh và GPS (chưa kiểm tra đúng công trình), kho vật tư |
| Dùng được ngay | Trung tâm đào tạo | Nhân sự, tài liệu, công việc |
| Cần thêm module | Sản xuất | Thiếu định mức nguyên vật liệu, lệnh sản xuất |
| Cần thêm module | F&B, bán lẻ chuỗi | Thiếu bán hàng tại quầy |
| Cần thêm module | Y tế | Thiếu hồ sơ bệnh án, yêu cầu tuân thủ riêng |

Minh chứng: tháng 10/2026, bộ dữ liệu "Nội thất An Gia" (4 phòng ban Kinh doanh, Thiết kế, Thi công, Kế toán – Nhân sự;
5 dự án thi công; 12 sản phẩm nội thất và đèn; nội quy riêng) đã chạy trên cùng mã nguồn với công ty bán thiết bị máy
tính mà không sửa mã. Bộ này đã gỡ khỏi bản demo để giữ một doanh nghiệp mẫu.

### 9.2 Một ngày làm việc ở Nội thất An Gia với ECAP (minh hoạ theo bộ dữ liệu tháng 10/2026)

| Giờ | Ai | Làm gì trên ECAP | Hệ thống làm gì phía sau |
|---|---|---|---|
| 7:30 | Thợ thi công ở công trình Tây Mỗ | Check-in bằng ECAP Mobile | Lưu ảnh và GPS (cờ "ngoài văn phòng") để trưởng phòng đối chiếu |
| 8:00 | Trưởng phòng Thi công | Mở Tổng quan, Chấm công | Thấy ai đã vào công trình, việc nào trễ trong phòng mình |
| 9:00 | Nhân viên thiết kế | Kéo thẻ "Bản vẽ phối cảnh" sang Hoàn thành | Sự kiện → KPI cập nhật ~2 giây, chủ dự án nhận thông báo |
| 10:00 | Nhân viên kinh doanh | Ghi nhận khách mua sofa, chọn kho Long Biên | Trừ kho cùng giao dịch, xu hướng bán hàng cập nhật |
| 11:00 | Nhân viên mới | Hỏi Trợ lý "Làm thêm giờ tối đa bao nhiêu?" | Trả lời 40 giờ/tháng từ "Sổ tay nhân viên An Gia", có nguồn |
| 14:00 | Thợ thi công | Nhắn "mai em xin nghỉ" cho trưởng phòng | Gợi ý Hẹn lịch nghỉ → đơn đi vào luồng duyệt |
| 17:00 | Giám đốc | Mở Báo cáo, chạy phát hiện bất thường | Thấy nhân viên có tỉ lệ quá hạn lệch hẳn để hỏi thăm |

### 9.3 Yêu cầu hạ tầng và chi phí

- Một máy chủ khoảng 16GB RAM (máy ảo Docker 5GB đủ cho dữ liệu demo), Docker; một người quản trị kỹ thuật.
- Không tốn bản quyền vì tự cài. Chi phí phát sinh: máy chủ, điện, sao lưu; AI tính theo lượt gọi của nhà cung cấp mà
  doanh nghiệp chọn (Gemini, Groq có hạn mức miễn phí). Không có khoá AI thì phân tích và dự báo vẫn chạy, chỉ Trợ lý ECAP
  tắt. Chưa tính giá thương mại.

## 10. So với thực tế và các ứng dụng khác

### 10.1 So với cách làm hiện tại

| Tiêu chí | Công cụ rời rạc (Excel + Zalo + Drive) | ECAP |
|---|---|---|
| Nơi lưu dữ liệu | Nhiều nơi, mỗi người một bản | Một hệ thống |
| Số liệu cho lãnh đạo | Tổng hợp tay, cuối tháng | Tự cập nhật trong khoảng 2 giây |
| Phân quyền | Theo đường link chia sẻ | 62 quyền + phạm vi theo vai trò (toàn doanh nghiệp, phòng ban, bản thân) |
| Quy trình duyệt | Qua tin nhắn | Đơn có trạng thái, người duyệt, thông báo |
| Chấm công hiện trường | Khó kiểm chứng | Ảnh + GPS + khuôn mặt có chữ ký |
| Tra cứu nội quy | Tự tìm trong Drive | Hỏi Trợ lý, có nguồn |
| Chi phí | Gần như miễn phí | Không tốn bản quyền, cần máy chủ và người vận hành |

### 10.2 So với ứng dụng nổi tiếng

Các sản phẩm dưới đây mạnh hơn ECAP ở mảng của họ. ECAP khác ở chỗ gom nghiệp vụ chung vào một nơi, tự sinh số liệu,
tự cài được; ECAP chưa thay thế được sản phẩm thương mại.

| Nhóm sản phẩm | Ví dụ | Họ mạnh hơn | ECAP khác ở đâu |
|---|---|---|---|
| Quản lý công việc | Trello, Jira, Asana | Kanban, tự động hoá, tích hợp phong phú | Công việc chung hệ thống với chấm công, nghỉ phép, khách hàng, kho; kéo thẻ là KPI theo phòng ban |
| Bộ văn phòng | Google Workspace, Microsoft 365 | Soạn thảo cùng lúc, dung lượng lớn | Phân quyền theo dự án/phòng ban của tổ chức; tài liệu là nguồn cho Trợ lý ECAP. ECAP chưa soạn thảo trực tiếp |
| Trợ lý AI | ChatGPT, Gemini | Mô hình mạnh, kiến thức rộng | Biết nội quy và dữ liệu của công ty, chỉ trong quyền người hỏi, có nguồn |
| Nhắn tin | Zalo, Slack, Teams | Gọi thoại/video, quy mô lớn, quen dùng | Tin nhắn gắn quy trình nghỉ phép; dữ liệu trên máy chủ doanh nghiệp |
| Chấm công | Máy chấm công, ứng dụng chấm công | Thiết bị chuyên dụng, một số có chống ảnh giả | Không cần thiết bị, chấm tại công trình, nối thẳng bảng công, điểm có chữ ký, đồng ý theo luật |
| Khách hàng | HubSpot, Salesforce | Tự động hoá marketing, báo cáo sâu | Mức cơ bản nhưng nối kho, kế toán và dự báo doanh thu |
| Kế toán | MISA SME, Fast Accounting | Đủ nghiệp vụ kế toán, hoá đơn điện tử, tờ khai thuế | Chứng từ nháp tự sinh từ bán hàng, kho, lương; chưa có giá vốn, hoá đơn điện tử, tờ khai |
| Bộ quản trị trong nước | Base, 1Office, MISA AMIS | Đủ module, có hỗ trợ; lương và kế toán đã dùng thực tế | Tự cài trên máy chủ doanh nghiệp, mã nguồn tự kiểm soát, số liệu và chứng từ nháp sinh từ sự kiện, AI đi qua phân quyền |
| ERP mã nguồn mở | Odoo | Kho module rất lớn, cộng đồng lớn | Nhỏ gọn, tập trung nghiệp vụ chung, theo quy định Việt Nam, AI tích hợp sẵn |

### 10.3 Năm điểm khác biệt có bằng chứng

1. **Một nơi, dữ liệu liên thông** — công việc, chấm công, nghỉ phép, lương, kế toán, khách hàng, kho dùng chung tài khoản, phân quyền, số liệu.
2. **Số liệu tự sinh gần như tức thời, không mất dữ liệu** — khoảng 2 giây (0,4–0,6 giây với CDC); 1.862 sự kiện dưới tải, 0 mất.
3. **AI đi qua phân quyền** — trả lời có nguồn, không làm theo lệnh cài trong tài liệu, không lộ thư mục hạn chế (12/12 kiểm tra).
4. **Chấm công khuôn mặt tôn trọng quyền riêng tư** — đồng ý trước, xoá được, chỉ cảnh báo, điểm có chữ ký nên không giả được.
5. **Tự triển khai, một mã nguồn cho nhiều ngành** — một lệnh Docker; bộ dữ liệu ngành nội thất – xây dựng đã chạy không sửa mã (10/2026).

### 10.4 ECAP chưa bằng

Chưa thử với doanh nghiệp thật và nhiều người dùng đồng thời; chưa có iOS, thông báo đẩy, bán hàng
tại quầy, hoá đơn điện tử XML, giá vốn và khấu hao tự động; chưa xoay ca tự động; đầu–cuối 18/18 nhưng chưa kiểm thử tải; AI chưa đánh giá định lượng trên bộ dữ liệu chuẩn; chưa có đội hỗ trợ vận hành.

## 11. Kiểm thử và số liệu

| Loại | Kết quả |
|---|---|
| Kiểm thử đơn vị, tích hợp | 2.106 đạt (11/12/2026): Jest 1.802 (155 tệp), Vitest 223 (43 tệp), pytest 81; `flutter test` 27/27 tính riêng |
| Kịch bản trên hệ thống thật | 12 kịch bản, đều đạt. Chạy lại 29/11/2026: 01 31/31, 02 28/28, 03 23/23 (thêm người ngoài tổ chức → 404), 04 55/55, 05 27/27 (toàn bộ API Kho qua Gateway), 06 24/24, 09 32/32, 11 kỳ công 156/156, 12 hiệu năng 19/19. Lần 04/11/2026: 07 16/16, 08 12/12 (hai lần trước 11/12 do Gemini, Groq timeout 503), 10 17/17 phần không ảnh (phần ảnh 47/47 đo 28/10) |
| Thời gian phản hồi (29/11/2026) | Qua Gateway, Demo SME: 13 API đọc p50 8–22 ms, p95 14–35 ms; đăng nhập p50 85 ms; phát hiện bất thường p50 128 ms. Dashboard tải xong dữ liệu: trung vị 171 ms (Quản trị viên), 128 ms (Nhân viên). Một máy, cache ấm, không đo thông lượng |
| Phạm vi dữ liệu | 92/92 kiểm tra đọc/ghi ngoài phạm vi trả đúng 404/403 |
| Đầu–cuối Playwright | 18/18 trong một lần chạy (04/11/2026 và 29/11/2026); mốc cũ 11/17 ngày 24/10/2026. Lần 29/11 đầu tiên 15/18: 3 test phụ thuộc môi trường đã sửa, và lộ lỗi thật bảng tổng hợp Phân tích bị hụt ngày (đã sửa, xem mục 12) |
| Thao tác giao diện có ảnh | Nghỉ phép 26/26, lịch công ty 8/8, bảng công 34/34 (đối chiếu tay từ dữ liệu gốc), chi tiết, khoá kỳ, ngoại lệ 35/35, ngôn ngữ 10/10 (đo khi còn tiếng Nhật), 375px 7/7 |
| Độ trễ sự kiện | Polling ~2,0 giây; CDC 0,40–0,62 giây |
| Không mất sự kiện | 1.862 sự kiện dưới tải; 416/416 qua bật/tắt CDC và 3 vòng phục hồi |
| Khuôn mặt | Người khác nhau 0,02–0,22 (ảnh mẫu 92 khuôn mặt), tự so ~1,0, ảnh đúng người thật 0,9437 |
| CI | GitHub Actions: kiểm tra kiểu, lint, `lint:i18n-strings`, kiểm thử, pytest, dựng đủ 13 image (đủ từ 29/11/2026, thêm Kế toán ngày 10/12/2026) |

## 12. Giới hạn và hướng phát triển

Bảng dưới là các giới hạn chính; danh sách đầy đủ kèm cảnh báo trước khi dùng thật ở `README.md`, mục "Hạn chế và cảnh báo".

| Giới hạn | Hướng phát triển |
|---|---|
| Chưa kiểm thử tải (thời gian phản hồi mới đo ở quy mô demo, một máy); di động chưa chạy trên thiết bị thật | Kiểm thử tải nhiều người dùng; thử di động trên thiết bị; thêm `data-testid` cho kiểm thử đầu–cuối |
| AI chưa đánh giá định lượng; ngưỡng khuôn mặt chưa hiệu chỉnh; chưa chống ảnh giả | Bộ câu hỏi có đáp án cho Trợ lý; ROC trên LFW; thêm liveness |
| Trợ lý chưa đọc Excel, PowerPoint, PDF quét; gửi đoạn tài liệu ra dịch vụ AI ngoài | Trích văn bản xlsx/pptx, OCR; tuỳ chọn mô hình tự vận hành |
| Bật/tắt module áp dụng cho cả bản cài đặt, chưa theo từng doanh nghiệp; chưa xoay ca tự động | Mẫu ngành khi đăng ký; bật/tắt module theo doanh nghiệp; xoay ca theo mẫu |
| Di động chưa có thông báo đẩy, chưa đối chiếu khuôn mặt, chưa có màn hình lương (phiếu lương), kế toán, chưa có iOS | Bổ sung thông báo đẩy, khuôn mặt, phiếu lương trên di động, bản iOS |
| Rủi ro giả `X-Real-IP` qua cổng Gateway mở trực tiếp | Chỉ tin header từ địa chỉ Nginx, hoặc cho di động đi qua Nginx |
| Chạy một máy; CDC mới cho một service | Kubernetes; mở rộng CDC |
| Bảng tổng hợp Phân tích chỉ tự làm mới 3 ngày gần nhất mỗi giờ; từ 29/11/2026 Analytics làm mới toàn bộ khi khởi động, nhưng giao dịch nhập lùi quá 3 ngày lúc đang chạy chỉ hiện từ lần khởi động sau (sau `seed:inventory` nên `docker compose restart analytics-service`). Máy demo: 3 bảng tổng hợp tạo trước 25/08/2026 vẫn gom theo ngày UTC (cài mới thì theo giờ Việt Nam) | Làm mới đúng khoảng ngày ngay khi ghi sự kiện lùi ngày; tạo lại 3 view theo giờ Việt Nam |

## Phụ lục: thuật ngữ

| Thuật ngữ | Nghĩa |
|---|---|
| Microservices | Chia ứng dụng thành nhiều service nhỏ, mỗi service một nghiệp vụ và một CSDL |
| Outbox Pattern | Ghi sự kiện vào bảng outbox trong cùng giao dịch với dữ liệu, gửi đi sau |
| CDC | Change Data Capture — thu nhận thay đổi từ nhật ký ghi của CSDL |
| Idempotent | Xử lý một sự kiện nhiều lần cho cùng kết quả như một lần |
| DLQ | Hàng đợi chứa sự kiện xử lý thất bại |
| Hypertable | Bảng chuỗi thời gian của TimescaleDB |
| Read-model | Bản sao dữ liệu chỉ đọc, dựng từ sự kiện |
| RBAC | Phân quyền theo vai trò |
| JWT | Token xác thực có chữ ký số |
| RAG | Sinh câu trả lời có truy hồi tài liệu |
| Embedding | Vector biểu diễn nghĩa của văn bản hoặc khuôn mặt |
| Tool-calling | LLM chọn gọi một hàm định sẵn để lấy dữ liệu |
| HMAC | Mã xác thực thông điệp dựa trên hàm băm và khoá bí mật |
| Liveness | Phát hiện ảnh giả (ảnh chụp lại, màn hình) khi nhận diện |
