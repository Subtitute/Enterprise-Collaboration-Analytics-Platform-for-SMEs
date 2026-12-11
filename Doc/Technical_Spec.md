# Technical Specification — Enterprise Collaboration & Analytics Platform for SMEs

> Trạng thái: **ĐÃ TRIỂN KHAI**. §1–§32 đã lập trình và xác minh sống. §22 (Inventory Service) được xác minh qua
> Gateway thật bằng kịch bản 05.
> §33 (Lương, hợp đồng lao động, nghỉ việc) và §34 (một hệ quản trị CSDL) đã chạy thật trên Docker 10/12/2026.
> §35 (Kế toán) đã chạy thật trên Docker 10/12/2026: 30/30 kiểm tra qua Gateway (§35.8).
> §36 (hoàn thiện các hạn chế ở Chương 6, phân tích chạy nền, bật/tắt module) đã chạy thật trên Docker 10–11/12/2026.
>
> Phần cố ý chưa triển khai được đánh dấu tại chỗ và theo dõi ở `Upgrade.md`:
> - Layer 6 của §19;
> - giai đoạn 6 của §27.
>
> Hạn chế và cảnh báo dành cho người dùng: `README.md`, mục "Hạn chế và cảnh báo". Bản kỹ thuật: §14.
>
> Dữ liệu kiểm thử: `Mock_data.md`. Lịch sử thay đổi: `RevisionHistory.md`.

**Tài liệu liên quan:** [General_idea.md](General_idea.md) · [Wireframe.md](Wireframe.md)
**Ngày khởi tạo:** 18/07/2026
**Múi giờ chuẩn hệ thống:** GMT+7 (Asia/Ho_Chi_Minh) — mọi timestamp lưu ở DB dưới dạng UTC, quy đổi sang GMT+7 khi hiển thị ở tầng frontend/API response.

---

## 1. Kiến trúc tổng thể

Hệ thống gồm hai trụ cột liên kết qua một **event backbone** (Kafka): **Core Platform** (các microservice CRUD nghiệp vụ) và **Analytics Pipeline** (thu thập — xử lý — hiển thị dữ liệu).

```mermaid
flowchart TB
    subgraph Client["Client"]
        SPA["React SPA (Dashboard + CRUD UI)"]
    end

    subgraph Edge["Edge Layer"]
        GW["API Gateway (NestJS)<br/>AuthN · Routing · Rate limit"]
    end

    subgraph Core["Core Platform — Microservices (mỗi service 1 database riêng trên 1 server PostgreSQL)"]
        IAM["IAM Service<br/>(PostgreSQL)"]
        PT["Project & Task Service<br/>(PostgreSQL)"]
        DOC["Document Service<br/>(PostgreSQL + MinIO)"]
        NOTI["Notification Service<br/>(PostgreSQL)"]
    end

    subgraph Bus["Event Backbone"]
        KAFKA["Kafka<br/>(KRaft mode, single broker)"]
    end

    subgraph Analytics["Analytics Pipeline"]
        AN["Analytics Service<br/>Kafka Consumer + Aggregator<br/>(PostgreSQL + TimescaleDB)"]
    end

    SPA -- "HTTPS REST" --> GW
    SPA -- "WSS (real-time)" --> NOTI
    SPA -- "WSS (KPI live)" --> AN
    GW --> IAM
    GW --> PT
    GW --> DOC
    GW --> NOTI

    IAM -- "outbox → publish" --> KAFKA
    PT -- "outbox → publish" --> KAFKA
    DOC -- "outbox → publish" --> KAFKA

    KAFKA --> AN
    KAFKA --> NOTI
    AN -- "REST + WSS" --> SPA
```

**Nguyên tắc kiến trúc áp dụng:**
- **Database-per-service:** mỗi service sở hữu database và role riêng, không service nào truy vấn trực tiếp DB của service khác. Các database nằm chung **một server PostgreSQL** (xem §34): hệ thống chỉ dùng một loại CSDL.
- **API Gateway là điểm vào duy nhất** cho client; các service không public trực tiếp ra ngoài internet.
- **Giao tiếp đồng bộ (REST)** dùng cho Gateway → Service (yêu cầu — phản hồi ngay).
- **Giao tiếp bất đồng bộ (Kafka event)** dùng cho lan truyền thay đổi trạng thái sang Analytics/Notification — tách rời (decoupling) giữa nơi sinh dữ liệu và nơi tiêu thụ dữ liệu.
- **Đa người thuê (multi-tenant), mô hình shared-schema:** mọi bảng nghiệp vụ có cột `organization_id`; mọi truy vấn được lọc theo tenant ở tầng middleware/service.

## 2. Công nghệ sử dụng (Tech Stack)

| Thành phần | Công nghệ lựa chọn | Lý do |
|---|---|---|
| Backend framework | **Node.js + NestJS (TypeScript)** | Kiến trúc module hóa sẵn có, hỗ trợ tốt cho microservices, cùng ngôn ngữ với frontend giúp giảm chi phí chuyển ngữ cảnh cho 1 sinh viên |
| Frontend | **React 18 + TypeScript + Vite** | Hệ sinh thái lớn, nhiều thư viện chart, tốc độ dev nhanh |
| UI styling | TailwindCSS + shadcn/ui | Xây UI nhanh, nhất quán, ít viết CSS thủ công |
| State/data fetching | TanStack Query (React Query) + Zustand | Quản lý cache API và state cục bộ tách biệt rõ ràng |
| Chart/Visualization | Recharts (hoặc ECharts cho biểu đồ phức tạp hơn) | Component React thuần, tài liệu phong phú |
| Cơ sở dữ liệu (mọi service) | **PostgreSQL 16**, một server, mỗi service một database + role | Quan hệ mạnh, transaction ACID; một loại CSDL duy nhất giúp máy khách cài đặt, vận hành, sao lưu đơn giản (xem §34) |
| Analytics | Extension **TimescaleDB** trên chính server đó | Hypertable và continuous aggregate cho rollup theo ngày/tuần, vẫn dùng SQL |
| Object Storage | **MinIO** (S3-compatible) | Lưu file nhị phân (tài liệu upload), tương thích API S3, tự host được trong Docker |
| Message Broker | **Apache Kafka** (KRaft mode, không cần Zookeeper) | Event backbone có khả năng replay, phù hợp bài toán phân tích/xu hướng theo thời gian |
| Real-time transport | **Socket.IO** (qua NestJS Gateway) | Đẩy notification và KPI real-time tới client |
| API Documentation | **Swagger/OpenAPI** (`@nestjs/swagger`) | Tự sinh tài liệu từ decorator, chi phí thấp |
| Containerization | **Docker + Docker Compose** | Đóng gói và chạy toàn hệ thống bằng một lệnh, đúng yêu cầu đề tài |
| CI | **GitHub Actions** (lint, test, build, docker build) | Miễn phí, tích hợp sẵn với GitHub |
| Testing | **Jest** (unit), **Supertest** (integration cơ bản) | Tích hợp sẵn trong NestJS |
| Quản lý mã nguồn | **Monorepo** (npm workspaces hoặc Turborepo) | 1 sinh viên quản lý nhiều service — monorepo giảm chi phí đồng bộ version, chia sẻ package `common` (DTO, event schema, guard dùng chung) |

## 3. Danh sách service chi tiết

### 3.1 API Gateway
- **Trách nhiệm:** điểm vào duy nhất; xác thực JWT (verify chữ ký, không gọi lại IAM cho mỗi request); định tuyến REST tới service tương ứng; forward WebSocket handshake tới Notification/Analytics Service; áp rate limiting cơ bản (theo người dùng khi đã xác thực, theo IP khi chưa — đổi 24/10/2026, xem §8); tổng hợp Swagger từ các service con.
- **Không có DB riêng.** Bộ đếm rate-limit nằm trong bộ nhớ; danh sách tài khoản bị thu hồi là bản sao lấy từ IAM Service 5 giây một lần (§34.2).

### 3.2 IAM Service
- **Trách nhiệm:** đăng ký tổ chức (organization) mới, đăng ký/đăng nhập user, quản lý Department, quản lý Role/Permission (RBAC), phát hành/refresh JWT.
- **Entity chính:** `Organization`, `User`, `Department`, `Role`, `Permission`, `RolePermission`, `RefreshToken`, `OutboxEvent`, `RevokedUser`, `LoginAttempt`.
- **Event phát ra:** `iam.organization.registered`, `iam.user.registered`, `iam.user.deactivated`.

### 3.3 Project & Task Service
- **Trách nhiệm:** CRUD Project, CRUD Task, board Kanban (`TODO` → `DOING` → `DONE`), gán người thực hiện, comment trên task, lưu lịch sử đổi trạng thái (phục vụ modal chi tiết Task ở Wireframe §4.2).
- **Entity chính:** `Project`, `Task`, `TaskComment`, `TaskAssignee`, `TaskStatusHistory`, `OutboxEvent`.
- **Event phát ra:** `task.created`, `task.status_changed`, `task.assigned`, `task.deleted`, `project.created`, `project.completed`, `project.deleted`.
- **Lưu ý (điều chỉnh 21/07/2026):** bổ sung sự kiện `task.deleted`/`project.deleted` để Analytics không đếm nhầm entity đã bị xóa cứng; `TaskStatusHistory` ghi lại mỗi lần đổi trạng thái (cùng transaction với `Task.status` và Outbox), phục vụ trực tiếp yêu cầu "lịch sử thay đổi trạng thái" trong Wireframe §4.2.
- **Frontend — sắp xếp tuỳ chỉnh danh sách Dự án (bổ sung 25/08/2026, đóng góp của Nguyễn Lê Tiến, nhánh `frontend`):** `ProjectsListPage.tsx` cho phép kéo-thả đổi thứ tự thẻ dự án (thứ tự lưu trong `localStorage`, khoá `ec_projects_custom_order`), lọc theo độ ưu tiên (`priorityFilter`), và luôn gom nhóm dự án `COMPLETED` xuống cuối danh sách bất kể thứ tự tuỳ chỉnh. Hoàn toàn ở tầng client, không thêm field/endpoint backend nào.
- **Điều chỉnh 26/08/2026 (rà soát lần 4):** `priority`/`leadUserId` — trước đó chỉ lưu `localStorage['ec_projects_metadata']` từng trình duyệt (vô hình với thành viên khác) — nay là cột thật trên entity `Project` (`priority: ProjectPriority` enum LOW/MEDIUM/HIGH/URGENT mặc định MEDIUM, `leadUserId` uuid nullable), có trong `CreateProjectDto`/`UpdateProjectDto`, trả về trong response như mọi field khác. Bộ lọc `priorityFilter` ở `ProjectsListPage.tsx` vẫn lọc phía client (giới hạn đã biết: chỉ lọc trong phạm vi 1 trang server-paginated, xem `Doc/RevisionHistory.md` mục "26/08/2026").
- **Cập nhật 26/10/2026 (§28):** "thuộc dự án" = người phụ trách/thành viên/người tạo (bỏ nguồn `TaskAssignee`; giao Task tự thêm người được giao làm thành viên); Manager thấy thêm dự án liên quan tới phòng ban mình; mọi thao tác ghi theo id kiểm tra phạm vi (ngoài phạm vi → 404); thêm sự kiện `project.member_added`/`project.member_removed`/`project.lead_changed`, endpoint nội bộ `GET /api/v1/internal/project-memberships`; gỡ thành viên còn Task chưa xong → 409 `PROJECT_MEMBER_HAS_OPEN_TASKS`. Xem §28.2, §28.7, §28.8.

### 3.4 Document Service
- **Trách nhiệm:** CRUD Folder/File (metadata trong PostgreSQL, nội dung nhị phân trong MinIO), chia sẻ nội bộ theo user/phòng ban, versioning đơn giản (giữ tối đa N bản gần nhất mỗi file).
- **Entity chính:** `Folder`, `FileMeta`, `FileVersion`, `FileShare`, `OutboxEvent`.
- **Event phát ra:** `document.uploaded`, `document.shared`, `document.deleted`.
- **Lưu trữ (điều chỉnh 21/07/2026):** bucket MinIO cấu hình **private** (không bật anonymous/public download); mọi truy cập tải file bắt buộc đi qua presigned URL có thời hạn ngắn (mặc định 15 phút) do Document Service cấp sau khi đã xác thực `organizationId` của người gọi.
- **Phạm vi `FileShare`/access-control (điều chỉnh 21/07/2026, nâng cấp thành access-control thực sự 28/07/2026):** mặc định (`Folder.visibility = 'organization'`) vẫn giữ nguyên hành vi MVP — mọi thành viên tổ chức xem/tải được mọi tài liệu, **không đổi hành vi của dữ liệu đã có** (opt-in). Người tạo thư mục (hoặc Org Admin) có thể chuyển 1 thư mục cụ thể sang `visibility = 'restricted'`: khi đó chỉ người tạo, Org Admin, hoặc người/phòng ban được cấp quyền tường minh qua `FolderShare` (bảng mới) mới thấy được thư mục đó và các tệp bên trong. `FileShare` (tệp lẻ, không đổi tên) giờ cũng là 1 đường cấp quyền TRUY CẬP THỰC SỰ (không chỉ gắn nhãn hiển thị) cho MỘT tệp cụ thể — dùng cho trường hợp "có link trực tiếp tới 1 tệp trong thư mục hạn chế mà không cần thấy được cả thư mục". Cả `FolderShare` lẫn `FileShare` đều chấp nhận đích là 1 người dùng (`sharedWithUserId`) HOẶC 1 phòng ban (`sharedWithDepartmentId`, mới) — chi tiết đầy đủ xem §6 và §14. **Cập nhật 24/10/2026:** hạn chế nay kế thừa xuống mọi cấp thư mục con — thư mục con thường nằm trong thư mục `restricted` trước đây bị bỏ sót (mở cho mọi người); quy tắc mới đi ngược lên các thư mục cha, xem §23.3.
- **Cập nhật 26/10/2026 (§28):** tài liệu đi theo dự án — thư mục cấp gốc gắn `projectId`, chỉ người thuộc dự án (Manager: thêm dự án liên quan tới phòng ban) xem được cây của dự án; cây toàn công ty ai cũng xem nhưng chỉ Org Admin ghi (trừ `FolderShare`/`FileShare EDIT`). Câu "mặc định mọi thành viên tổ chức xem/tải được mọi tài liệu" ở trên nay chỉ còn đúng với cây toàn công ty. Document Service lần đầu tiêu thụ Kafka (read-model `project_refs`/`project_member_refs`/`user_department_refs`, backfill lúc khởi động). Xem §28.3, §28.5, §28.6.
- **Cập nhật 28/10/2026 (§29):** bấm tên tệp mở bản xem trước ngay trong ứng dụng (PDF, ảnh, văn bản, CSV và Word/Excel/PowerPoint dựng trong trình duyệt, không thêm container); `disposition=inline` chỉ còn do modal xem trước dùng, `.txt/.csv` vẫn bị ép `attachment`. Xem §29.1, §29.2.

### 3.5 Notification Service
- **Trách nhiệm:** tiêu thụ sự kiện từ Kafka (từ IAM, Project-Task, Document), sinh notification tương ứng, lưu PostgreSQL, đẩy real-time qua WebSocket tới user liên quan, đánh dấu đã đọc/chưa đọc.
- **Bảng chính:** `notifications` `(id, event_id, organization_id, user_id, type, title, message, payload jsonb, is_read, created_at)` — ràng buộc unique `(event_id, user_id)` chống trùng khi Outbox publish lại cùng một sự kiện (xem §4.1). Read-model `org_members`, `department_managers`.
- **Không phát Outbox event** (là consumer cuối chuỗi, không kích hoạt nghiệp vụ khác).
- **(Bổ sung 28/07/2026) Module `failed-events`:** bảng riêng `failed_events`, populate qua 1 Kafka consumer độc lập đọc topic `domain-events.dlq` (xem §4.5) — service này đóng vai trò "nơi lưu trữ tập trung" cho Dead Letter Queue của toàn nền tảng, không chỉ riêng sự kiện của chính nó.

### 3.6 Analytics Service
- **Trách nhiệm:** tiêu thụ toàn bộ sự kiện từ Kafka, tổng hợp theo thời gian thực (increment counter) và theo lô (rollup ngày/tuần qua continuous aggregate của TimescaleDB), expose REST API cho truy vấn KPI lịch sử và WebSocket cho cập nhật KPI trực tiếp.
- **Entity chính:** hypertable `fact_task_events`, `fact_document_events`, `fact_user_activity`; continuous aggregate `daily_task_summary`, `weekly_project_progress`.
- **Không phát Outbox event.**

> **Ghi chú (mở rộng):** HRM-lite Service và CRM-lite Service (nếu triển khai ở Phase 2) sẽ theo đúng khuôn mẫu trên: sở hữu DB riêng, ghi Outbox, phát event vào cùng Kafka cluster để Analytics Service tiêu thụ mà không cần thay đổi kiến trúc.

## 4. Kiến trúc hướng sự kiện (Event-Driven Architecture)

### 4.1 Outbox Pattern
Mỗi service nghiệp vụ (IAM, Project-Task, Document) ghi bản ghi sự kiện vào bảng `outbox_events` **trong cùng transaction** với thay đổi dữ liệu nghiệp vụ, đảm bảo tính nguyên tử nội bộ service (tránh vấn đề dual-write). Một worker nội bộ (`OutboxPublisherJob`, chạy định kỳ mỗi 2–3 giây trong chính service) poll các bản ghi `published = false`, publish lên Kafka, sau đó đánh dấu `published = true`.

- **Ưu điểm:** đơn giản, không cần hạ tầng bổ sung, triển khai được trong thời gian 1 học kỳ.
- **Giới hạn đã biết:** độ trễ vài giây (không phải true CDC); nếu worker crash giữa lúc publish có thể phát trùng sự kiện (chấp nhận được vì **mọi consumer** — cả Analytics Service lẫn Notification Service — xử lý theo kiểu idempotent bằng `eventId`; xem yêu cầu cụ thể ở §3.5/§3.6).
- **Hướng nâng cấp (ngoài phạm vi MVP):** thay bằng Debezium đọc trực tiếp WAL của PostgreSQL (CDC thực thụ), loại bỏ độ trễ polling. *(Cập nhật 25/10/2026: đã có bản CDC cho `project-task-service` dưới dạng profile tuỳ chọn `cdc` — Outbox polling vẫn là chế độ mặc định, xem §26.)*

### 4.2 Chuẩn đặt tên Kafka topic
Dùng ít topic (theo bounded context sinh sự kiện) kèm trường `eventType` để phân loại bên trong message, giảm chi phí vận hành cho 1 broker:

| Topic | Producer | Consumer |
|---|---|---|
| `iam.events` | IAM Service | Analytics Service, Notification Service |
| `project-task.events` | Project & Task Service | Analytics Service, Notification Service |
| `document.events` | Document Service | Analytics Service, Notification Service |
| `domain-events.dlq` | Analytics Service, Notification Service *(bổ sung 28/07/2026)* | Notification Service (consumer riêng, xem §4.5) |

### 4.3 Schema sự kiện chuẩn (JSON)

```json
{
  "eventId": "b3f1c2d4-...-uuid",
  "eventType": "task.status_changed",
  "occurredAt": "2026-07-18T09:30:00.000Z",
  "organizationId": "org-uuid",
  "producer": "project-task-service",
  "payload": {
    "taskId": "task-uuid",
    "projectId": "project-uuid",
    "fromStatus": "DOING",
    "toStatus": "DONE",
    "actorId": "user-uuid"
  }
}
```

`occurredAt` luôn lưu dưới dạng ISO-8601 UTC; tầng hiển thị (Dashboard) quy đổi sang GMT+7.

### 4.5 Dead Letter Queue *(bổ sung 28/07/2026)*

Trước đây (xem §14, mục đã gỡ bỏ) một event xử lý thất bại chỉ có 2 kết cục: lỗi dữ liệu vĩnh viễn (payload sai định dạng) bị log rồi **mất hẳn**, hoặc lỗi hạ tầng tạm thời khiến Kafka **redeliver mãi mãi** cùng một message (có thể wedge cả partition nếu lỗi không tự khỏi). Cả hai đều là chỗ hổng vận hành thực sự cho một hệ thống hướng sự kiện.

- **Giới hạn số lần thử lại:** `KafkaConsumerService` của Analytics Service và Notification Service theo dõi số lần thất bại liên tiếp theo `eventId` (`Map` trong bộ nhớ, giới hạn 5 lần). Vượt quá 5 lần, thay vì tiếp tục rethrow, service tự phát ("republish") message + thông tin lỗi vào topic `domain-events.dlq`. **Giới hạn đã biết:** bộ đếm nằm trong bộ nhớ tiến trình — nếu service khởi động lại giữa chừng, một message đang bị kẹt sẽ được cấp lại đủ 5 lượt thử từ đầu; chấp nhận được ở quy mô đồ án, không dùng Redis/DB để giữ bền bộ đếm này.
- **Lỗi dữ liệu vĩnh viễn** (mã lỗi Postgres `22P02`/`23502`/`23503` ở Analytics Service; `22P02`/`23502`/`22001`/`23514` ở Notification Service) và **envelope không hợp lệ**/**JSON không parse được** giờ đều được đẩy vào `domain-events.dlq` ngay lập tức (không cần đợi hết lượt retry, vì retry lại chắc chắn thất bại y hệt) thay vì chỉ log-và-mất.
- **Schema DLQ** (`DeadLetterEnvelope`, `packages/common-dto`): `eventId`/`eventType`/`organizationId` (có thể `null` nếu lỗi xảy ra trước khi đọc được các trường này), `sourceService`, `sourceTopic`, `errorType` (`MALFORMED_JSON`/`INVALID_ENVELOPE`/`PERMANENT_DATA_ERROR`/`RETRY_EXHAUSTED`), `errorMessage`, `attempts`, `rawPayload`, `failedAt`.
- **Lưu trữ & hiển thị:** Notification Service có một Kafka consumer **riêng** (group `notification-service-dlq-group`, tách biệt hoàn toàn khỏi consumer đọc 3 topic domain event gốc — tránh 2 luồng xử lý khác nhau tranh nhau cùng 1 group/partition) chỉ đọc topic `domain-events.dlq`, lưu vào MongoDB collection `failed_events`. Endpoint `GET /api/v1/failed-events` (module `failed-events`, quyền `system:manage` — chỉ Org Admin) hiển thị danh sách này tại Quản trị > "Sự kiện lỗi hệ thống" — **chỉ đọc**, không có thao tác "thử lại" (replay) trong phạm vi bổ sung này.
- **(Sửa 28/07/2026, phát hiện qua đợt "ultimate check" toàn hệ thống) Phạm vi hiển thị `organizationId = null`:** endpoint trên lọc theo `organizationId` của người gọi **CỘNG THÊM** mọi bản ghi có `organizationId = null` (lỗi `MALFORMED_JSON` — xảy ra ngay từ khâu đọc JSON, trước khi hệ thống kịp đọc được `organizationId` từ message gốc, nên không thể gán cho tổ chức nào). Trước fix này, các bản ghi `organizationId = null` **vĩnh viễn vô hình** với mọi Org Admin (chỉ xem được qua truy vấn thẳng vào MongoDB) — nhóm lỗi hạ tầng nghiêm trọng nhất lại là nhóm duy nhất không ai xem được qua giao diện, đi ngược mục tiêu ban đầu của tính năng này. Vì hệ thống không có khái niệm "System Admin" toàn nền tảng (mỗi Org Admin chỉ thuộc 1 tổ chức), đánh đổi được chấp nhận: cho mọi Org Admin thấy các bản ghi không xác định được tổ chức (FE gắn nhãn "Không xác định tổ chức", cột "Phạm vi" mới trong bảng) — đây là dữ liệu chẩn đoán hạ tầng dùng chung, không phải dữ liệu nghiệp vụ riêng tổ chức nào, nên không vi phạm cách ly tenant theo nghĩa thực chất.
- **Đã kiểm thử trực tiếp trên hệ thống thật:** phát 1 message JSON hợp lệ nhưng payload sai kiểu UUID lên `project-task.events` → Analytics Service bắt đúng lỗi Postgres `22P02` → tự phát vào `domain-events.dlq` → Notification Service lưu vào `failed_events` → `GET /api/v1/failed-events` trả về đúng bản ghi, đúng phạm vi tổ chức. Kiểm thử lại sau fix `organizationId = null`: xác nhận qua `mongosh` có 5 bản ghi trong `failed_events` nhưng trước fix endpoint chỉ trả về 1 (đúng tổ chức) — 4 bản ghi `MALFORMED_JSON` còn lại (`organizationId = null`, tạo ra trong lúc kiểm thử DLQ bằng `kafka-console-producer`) vô hình hoàn toàn; sau fix endpoint trả đủ cả 5.

### 4.6 KPI theo phòng ban — mô hình "dimension table" *(bổ sung 28/07/2026)*

`Project`/`Task` cố tình KHÔNG lưu `departmentId` (một dự án/công việc có thể có người phụ trách từ nhiều phòng ban khác nhau — gắn cứng 1 `departmentId` lên `Project` sẽ sai về ngữ nghĩa). Thay vào đó, Analytics Service tự xây và duy trì một **bảng chiều (dimension table)** ánh xạ `user_id -> department_id`, cập nhật qua sự kiện — mô hình fact/dimension kinh điển trong data warehousing, áp dụng gọn vào kiến trúc hướng sự kiện sẵn có của đồ án:

- **Sự kiện mới:** `EVENT_TYPES.USER_DEPARTMENT_CHANGED` (`iam.user.department_changed`) — IAM Service phát mỗi khi `departmentId` của 1 user có sẵn thay đổi qua `PATCH /users/:id` (sự kiện `USER_REGISTERED` đã có sẵn `departmentId` cho user MỚI tạo, không cần sự kiện riêng cho trường hợp đó).
- **Đồng bộ lại toàn bộ mỗi lần khởi động (chủ đích, không phải một lần duy nhất):** IAM Service, mỗi lần khởi động, phát lại `USER_DEPARTMENT_CHANGED` cho **TOÀN BỘ** user của **TẤT CẢ** tổ chức với `departmentId` hiện tại. Vì Analytics Service chỉ làm phép "ghi đè giá trị mới nhất" (`ON CONFLICT (user_id) DO UPDATE`), việc phát lại này an toàn tuyệt đối để lặp lại — và tự "chữa lành" bảng `dim_user` nếu có lệch pha (vd retention của Kafka topic đã xóa message cũ, hoặc `dim_user` từng bị reset). **Đây là lựa chọn CHỈ PHÙ HỢP với quy mô đồ án** (vài chục tới vài trăm user) — ở quy mô production thật với hàng triệu user, cách làm đúng là event-driven thuần túy kèm cơ chế đối soát định kỳ theo lô, không phát lại toàn bộ mỗi lần khởi động.
- **`dim_user`** (bảng thường, KHÔNG phải hypertable — không có chiều thời gian): `user_id (PK), organization_id, department_id, updated_at`.
- **`fact_task_events.assignee_id`** (cột mới): trước đây bảng này chỉ lưu `actor_id` (người THỰC HIỆN hành động, vd người tạo/đổi trạng thái), không lưu người ĐƯỢC GIAO việc; cột mới lấy từ payload của sự kiện `task.assigned` (`TaskAssignedPayload.assigneeId`), NULL với các loại sự kiện khác.
- **Lọc theo phòng ban:** `GET /analytics/summary`, `/task-status-breakdown`, `/project-progress` nhận thêm query param tùy chọn `departmentId` — khi có, chỉ tính các task có ÍT NHẤT 1 lần giao việc (`task.assigned`) cho user thuộc phòng ban đó (`JOIN dim_user`). **`GET /analytics/task-trend` KHÔNG hỗ trợ** `departmentId` — cùng lý do đã ghi nhận trước đó (continuous aggregate không còn giữ `task_id` sau khi tổng hợp).
- **Cập nhật 26/10/2026 (§28.4):** với Manager, phòng ban không còn là bộ lọc tuỳ chọn — mọi KPI (kể cả task-trend, document-activity, product-sales-trend, top-products, quét bảng fact thô) bị ép về phòng ban của Manager, truyền phòng ban khác → 403 `DEPARTMENT_SCOPE_FORBIDDEN`; Org Admin giữ bộ lọc tuỳ chọn như trên.
- **Ngữ nghĩa đa phòng ban (có chủ đích, không phải lỗi):** 1 công việc có nhiều người phụ trách thuộc nhiều phòng ban khác nhau sẽ được tính vào KPI của MỖI phòng ban liên quan khi lọc riêng — tổng các phòng ban cộng lại có thể VƯỢT tổng toàn tổ chức, đây là hành vi đúng thiết kế (công sức được ghi nhận cho đúng người thực hiện), không phải sai lệch dữ liệu.
- **Lưu ý vận hành khi triển khai lên hệ thống ĐÃ CHẠY (áp dụng đúng 1 lần cho đồ án này lúc bổ sung tính năng):** cột `fact_task_events.assignee_id` chỉ có giá trị cho các sự kiện `task.assigned` xử lý SAU KHI cột này tồn tại — dữ liệu lịch sử trước đó có `assignee_id = NULL` do ràng buộc `ON CONFLICT (time, event_id) DO NOTHING` khiến message Kafka cũ (dù còn trong topic) không ghi đè được dòng đã tồn tại. Đã khắc phục 1 lần bằng lệnh `UPDATE` thủ công lấy lại `assigneeId` từ `fact_user_activity.payload` (bảng này lưu nguyên payload JSONB của MỌI sự kiện nên vẫn còn dữ liệu gốc) — không cần thiết cho các bản triển khai MỚI hoàn toàn (schema đã có `assignee_id` từ đầu nên không có giai đoạn "trước khi cột tồn tại").

### 4.7 Nhận xét AI *(bổ sung 28/07/2026 — hạng mục đầu tiên của loạt nâng cấp tính năng AI)*

> Trạng thái hiện tại: nút "Tạo nhận xét AI" và `GET/POST /analytics/ai-insights` đã bỏ. Nhận xét được dựng ở nền,
> gọi nhiều nhà cung cấp AI theo thứ tự (Claude, Gemini, Groq, ChatGPT), không có khoá thì dùng bản theo quy tắc —
> xem §36.6. Phần dưới giữ lại cách dựng prompt, giới hạn token và nguyên tắc "AI không tự tính số liệu", vẫn còn đúng.

Sau khi hoàn tất 4 hạng mục Frontend/DLQ/access-control tài liệu/KPI theo phòng ban, đây là hạng mục đầu tiên trong loạt nâng cấp tính năng AI (đã thống nhất để sau cùng — xem §14). Do điều kiện tài nguyên hiện tại không phù hợp để tự lưu trữ (self-host) một mô hình cục bộ (cần GPU/RAM đáng kể), tính năng này gọi **Google Gemini API** (có gói miễn phí, không cần thẻ tín dụng) thay vì chạy mô hình tại chỗ.

- **Endpoint mới:** `GET /analytics/ai-insights?range=7d|30d|quarter&departmentId=&departmentName=` (Analytics Service, controller riêng `AiInsightsController` cùng prefix `analytics`, cùng quyền `analytics:view` như các endpoint KPI khác — đây chỉ là một lớp diễn giải bằng ngôn ngữ tự nhiên trên số liệu người dùng ĐÃ có quyền xem, không phải dữ liệu/quyền mới). `departmentName` là tham số RIÊNG chỉ để hiển thị trong đoạn văn AI sinh ra (Analytics Service không sở hữu tên phòng ban — database-per-service — nên frontend truyền kèm từ dữ liệu đã có sẵn cho dropdown lọc; KHÔNG dùng cho logic lọc/truy vấn, vẫn là `departmentId`).
- **Cơ chế:** `AiInsightsService` tái sử dụng NGUYÊN 3 phương thức đã có của `AnalyticsService` (`getSummary`/`getTaskStatusBreakdown`/`getProjectProgress` — mỗi phương thức đã tự có cache Redis riêng), ghép số liệu vào một prompt tiếng Việt có đầy đủ dấu, gọi thẳng REST API của Gemini qua `fetch` có sẵn của Node 20 (không thêm SDK `@google/genai` cho một lệnh gọi POST/JSON đơn giản — đúng định hướng "tối giản", ClaudeRule.md mục 8), rồi trả về đoạn văn bản Gemini sinh ra.
- **Cache riêng, TTL dài hơn cache KPI thường (30 phút thay vì 8 giây):** mục đích không phải giảm tải TimescaleDB (đã có cache cho từng truy vấn KPI) mà là giảm số lần gọi Gemini API thật để tiết kiệm hạn ngạch miễn phí — tính năng này chạy THEO YÊU CẦU (nút bấm), không polling tự động.
- **Cập nhật 26/10/2026 (§28.4):** với Manager, nhận xét chỉ quét phòng ban của mình (+ top dự án tính theo Task của phòng ban), mốc so sánh là phòng ban (`evidence.comparisonScope = 'department'`), cache Redis tách theo phòng ban — trước đây Manager đọc lại đúng bản nhận xét toàn tổ chức.
- **Chịu lỗi rõ ràng, không làm sập Analytics Service:** thiếu `GEMINI_API_KEY`, Gemini API lỗi/timeout (giới hạn 15 giây)/rate-limit, hoặc phản hồi không có nội dung (vd bị chặn bởi bộ lọc an toàn) đều trả về `503 ServiceUnavailableException` với thông báo tiếng Việt rõ ràng — các tính năng KPI khác trên cùng trang không bị ảnh hưởng.
- **Cấu hình:** `GEMINI_API_KEY` (lấy miễn phí tại `aistudio.google.com/apikey`) + `GEMINI_MODEL` (mặc định `gemini-flash-latest`) trong `infra/.env`/`docker-compose.yml`. Để trống `GEMINI_API_KEY` là trạng thái HỢP LỆ (không lỗi khởi động service) — chỉ riêng endpoint này trả lỗi rõ ràng cho tới khi được cấu hình.
- **Frontend:** trang Báo cáo & Phân tích có thêm thẻ "Nhận xét AI" với nút "Tạo nhận xét AI" (không tự động gọi khi vào trang/đổi bộ lọc — theo đúng lý do tiết kiệm hạn ngạch ở trên); đoạn nhận xét hiển thị kèm dòng chú thích phạm vi/khoảng thời gian ĐÃ DÙNG để tạo ra nó (tránh hiểu nhầm khi người dùng đổi bộ lọc sau khi đã tạo nhận xét).
- **Giới hạn token đầu ra (`maxOutputTokens = 2048`):** phát hiện qua xác minh sống — các model Gemini hiện tại (dòng `gemini-flash-latest`/`gemini-3.x`) tính cả "thinking token" (suy luận nội bộ, không hiển thị, quan sát được ~250-500 token/lần gọi) vào chung ngân sách `maxOutputTokens`. Mức khởi điểm 400 bị thinking chiếm gần hết, cắt cụt đoạn văn trả về giữa chừng (`finishReason=MAX_TOKENS`) mà vẫn trả `200 OK` — lỗi im lặng, không lộ ra qua status code. Đã nâng lên 2048 để đủ chỗ cho cả thinking lẫn đoạn văn 3-5 câu thực tế.
- **Phương án dự phòng tự động — Groq (bổ sung 20/08/2026):** phát hiện qua vận hành thực tế — gói miễn phí Gemini thỉnh thoảng trả về `503 "model is currently experiencing high demand"` khi Google gặp spike nhu cầu toàn cầu (ảnh hưởng MỌI tier, không riêng gói miễn phí, không phải lỗi cấu hình/dữ liệu). `AiInsightsService.generateText()` thử Gemini trước (văn phong tiếng Việt tốt hơn, model độc quyền lớn hơn); nếu lỗi/timeout/chưa cấu hình, tự động chuyển sang **Groq** (`console.groq.com`, model mặc định `openai/gpt-oss-120b`, định dạng REST tương thích OpenAI chat-completions) — phần cứng suy luận chuyên dụng (LPU) khiến gói miễn phí ít bị nghẽn hơn GPU pool dùng chung của Gemini. Chỉ khi CẢ HAI đều lỗi/chưa cấu hình mới trả `503` cho người dùng. Cấu hình `GROQ_API_KEY`/`GROQ_MODEL` — để trống là trạng thái HỢP LỆ (mất lớp dự phòng, tính năng vẫn chạy bằng Gemini một mình, giống hành vi trước khi bổ sung mục này).

### 4.4 Luồng dữ liệu Analytics (end-to-end)

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant PT as Project-Task Service
    participant OB as Outbox Table
    participant K as Kafka
    participant AN as Analytics Service
    participant TS as TimescaleDB
    participant D as Dashboard (WSS)

    U->>PT: PATCH /tasks/:id (đổi trạng thái)
    PT->>PT: Update task (transaction)
    PT->>OB: Insert outbox_event (cùng transaction)
    Note over PT,OB: Commit — đảm bảo atomicity
    OB-->>K: OutboxPublisherJob poll & publish (~2-3s)
    K->>AN: Consume "task.status_changed"
    AN->>TS: Upsert fact_task_events (idempotent theo eventId)
    AN->>D: Push KPI mới qua WebSocket
    D-->>U: Cập nhật biểu đồ real-time (không reload trang)
```

Song song với luồng real-time, các **continuous aggregate của TimescaleDB** (`daily_task_summary`, `weekly_project_progress`) tự động refresh mỗi giờ thông qua `add_continuous_aggregate_policy` — cơ chế rollup nội tại của TimescaleDB, không phải một cron job ở tầng ứng dụng (điều chỉnh 21/07/2026 so với bản đặc tả gốc: lựa chọn này bền hơn qua các lần restart service). Kết quả phục vụ các báo cáo xu hướng dài hạn, tách biệt khỏi luồng cập nhật tức thời.

**Bổ sung 29/11/2026:** chính sách hằng giờ chỉ làm mới cửa sổ 3 ngày (3 tuần với bảng theo tuần) tới 1 giờ trước, nên ngày rơi
vào lúc stack tắt quá 3 ngày và sự kiện ghi lùi ngày không bao giờ được tổng hợp. Analytics Service nay làm mới toàn bộ lịch sử
của 4 continuous aggregate mỗi lần khởi động (`refreshContinuousAggregates()`, `src/database/schema-bootstrap.ts`) — xem §31.7.

## 5. Cơ sở dữ liệu — tổng quan entity theo service

| Service | Entity chính | Quan hệ đáng chú ý |
|---|---|---|
| IAM | Organization 1—N Department, Organization 1—N User, User N—N Role (qua UserRole), Role N—N Permission | `User.departmentId` → Department; mọi entity có `organizationId` |
| Project-Task | Project 1—N Task, Task 1—N TaskComment, Task 1—N TaskStatusHistory, Task N—N User (qua TaskAssignee) | `Task.projectId` bắt buộc; `Task.assigneeIds` tham chiếu `userId` của IAM (không FK vật lý xuyên service — chỉ lưu ID). Không có `departmentId` trên `Project`/`Task` (đúng theo thiết kế — 1 dự án/công việc có thể có người phụ trách từ nhiều phòng ban khác nhau); KPI theo phòng ban (từ 28/07/2026) tính qua `dim_user` bên Analytics Service, không gắn `departmentId` trực tiếp lên Project/Task — xem §4.6. |
| Document | Folder 1—N Folder (cây thư mục), Folder 1—N FileMeta, FileMeta 1—N FileVersion, FileMeta N—N User (qua FileShare) | Nội dung nhị phân lưu ở MinIO, DB chỉ lưu `objectKey` trỏ tới MinIO |
| Notification | Bảng `notifications` phẳng, read-model `org_members`, `department_managers`, `failed_events` | Index `(organization_id, user_id, is_read, created_at)` |
| Analytics (PostgreSQL + TimescaleDB) | Hypertable theo `time`, `organizationId`, `eventType` | Continuous aggregate rollup theo ngày/tuần |

> Vì các service không chia sẻ DB, tham chiếu xuyên service (ví dụ `Task.assigneeIds` trỏ tới `User` của IAM) **chỉ lưu ID, không có foreign key vật lý** — đúng nguyên tắc microservices; tính toàn vẹn được đảm bảo ở tầng ứng dụng (validate qua API Gateway/IAM khi cần).

## 6. Xác thực & phân quyền (AuthN/AuthZ)

- **Đăng nhập:** IAM Service xác thực username/password (bcrypt hash), phát hành **JWT access token** (thời hạn 15 phút) + **refresh token** (thời hạn 7 ngày, lưu trong PostgreSQL; đăng xuất/xoay vòng xoá bản ghi nên token cũ hết hiệu lực ngay). Refresh token trả về qua **httpOnly, SameSite=Lax cookie** do IAM Service set (không trả trong JSON body) — Gateway proxy nguyên vẹn cookie này tới client (điều chỉnh 21/07/2026, khớp với Wireframe.md §1).
- **Xác thực tại Gateway:** API Gateway verify chữ ký JWT (không gọi lại IAM mỗi request — giảm tải), trích `organizationId`, `userId`, `roles` từ payload, forward qua header nội bộ (`x-org-id`, `x-user-id`, `x-roles`, `x-permissions`) cho service phía sau. **(Bổ sung 28/07/2026)** Payload JWT/header nội bộ nay mang thêm `departmentId` (`x-department-id`, rỗng nếu người dùng chưa được gán phòng ban) — phục vụ Document Service tự kiểm tra "người gọi có thuộc phòng ban được chia sẻ thư mục hay không" mà không cần gọi ngang sang IAM Service (dịch vụ này vẫn chưa có cơ chế gọi nội bộ giữa các service — xem §14).
- **Xác thực nội bộ Gateway → Service (bổ sung 21/07/2026):** Gateway đính kèm thêm header `x-internal-secret` (giá trị bí mật chia sẻ qua biến môi trường `INTERNAL_SHARED_SECRET`, không lộ ra client). Mọi service phía sau bắt buộc kiểm tra header này khớp trước khi tin các header context `x-org-id/x-user-id/x-roles/x-permissions` — chống trường hợp một client gọi thẳng vào service (bỏ qua Gateway) và tự khai header để giả mạo danh tính/tổ chức.
- **Thu hồi access token:** khi tài khoản bị vô hiệu hoá, bị xoá hoặc tổ chức bị khoá, IAM Service ghi bảng `revoked_users` trong cùng giao dịch, hạn bằng thời hạn access token (15 phút). Gateway và các server WebSocket giữ bản sao danh sách này, làm mới 5 giây một lần qua `GET /api/v1/internal/revoked-users` (§34.2), nên token của tài khoản vừa khoá mất hiệu lực sau tối đa vài giây.
- **Phân quyền (RBAC):** mỗi Role gắn danh sách Permission dạng `resource:action` (ví dụ `task:create`, `document:delete`). Mỗi service tự kiểm tra permission liên quan qua NestJS Guard, không phụ thuộc Gateway kiểm tra thay. Guard phải được gắn trên **mọi** endpoint (kể cả các endpoint chỉ đọc/GET) tương ứng với permission đã định nghĩa trong RBAC matrix, không chỉ các endpoint ghi/mutate. **Ngoại lệ có chủ đích, ghi nhận sau đợt review toàn dự án 22/07/2026:** `GET /departments` (IAM) và `GET /users` dạng danh sách (IAM) để mở cho MỌI thành viên đã xác thực trong tổ chức thay vì chỉ Org Admin — cả hai là nguồn dữ liệu nền tảng cho nhiều màn hình không-phải-quản-trị (Dashboard, picker chọn người phụ trách task, chia sẻ tài liệu, tìm kiếm tổng hợp, trang Hồ sơ cá nhân); gắn permission quản trị (`user:manage`) sẽ chặn phần lớn ứng dụng đối với vai trò Manager/Employee — một regression nghiêm trọng hơn chính lỗ hổng đang sửa. `GET /users/:id` (xem hồ sơ một người dùng cụ thể) vẫn được chặn đúng theo quy tắc: chỉ cho phép tự xem chính mình HOẶC người gọi có `user:manage`. Xem chi tiết tại mục Lịch sử thay đổi tài liệu, mục review 22/07/2026.
- **(Bổ sung 25/07/2026) Gán vai trò (`roleIds`) khi mời/sửa người dùng yêu cầu riêng `user:manage`:** phát hiện qua đợt review vòng 2 — `POST /users/invite`/`PATCH /users/:id` trước đó chỉ yêu cầu `user:invite` (Manager cũng có quyền này) nhưng KHÔNG kiểm tra người gọi có được phép gán `roleIds` cụ thể trong request hay không, cho phép một Manager tự đọc UUID vai trò Org Admin qua `GET /users` (vốn cố ý mở cho mọi người, xem trên) rồi mời một tài khoản mới với vai trò đó — leo thang đặc quyền hoàn chỉnh mà không cần bất kỳ quyền quản trị nào ban đầu. Đây là lỗi mức **Nghiêm trọng (Critical)** duy nhất phát hiện ở IAM Service trong đợt review này. Sửa: `roleIds` non-empty trong 2 endpoint trên nay bị từ chối (`403 Forbidden`, thông báo tiếng Việt) trừ khi người gọi có `user:manage` — không âm thầm bỏ qua `roleIds` vì luồng UI hợp lệ (`InviteMemberModal.tsx`) chưa bao giờ cho vai trò thấp quyền gửi trường này, nên một request có `roleIds` từ Manager gần như chắc chắn là request thủ công/độc hại, cần lộ ra ngay bằng lỗi thay vì âm thầm thành công với vai trò rỗng.
- **Cách ly tenant:** mọi Guard/Middleware bắt buộc lọc theo `organizationId` lấy từ JWT — không cho phép truy vấn chéo tổ chức dù có ID hợp lệ của tổ chức khác. Quy tắc này áp dụng cả cho **tham chiếu chéo entity trong cùng service** (ví dụ tạo `Task` phải xác minh `projectId` thuộc đúng `organizationId`, không chỉ định dạng UUID hợp lệ).
- **(Bổ sung 26/10/2026) Phạm vi dữ liệu 3 cấp:** ngoài RBAC (được gọi endpoint nào) và cách ly tenant, mọi service còn lọc **bản ghi nào** người gọi được thấy theo `resolveDataScope()` (`packages/common-dto`) — Employee: của mình; Manager: của mình + thành viên phòng ban (`departmentId` trong JWT); Org Admin (`user:manage`): toàn tổ chức. Ngoại lệ `GET /users` ở trên nay chỉ trả hồ sơ đầy đủ cho chính mình (và thành viên phòng ban với Manager), người khác nhận "thẻ danh bạ". Xem §28.2, §28.4.
- **(Bổ sung 26/10/2026, tiếp) Gateway xoá header tin cậy do client gửi:** trước khi đặt header nội bộ từ
  JWT, Gateway xoá mọi header tin cậy client tự gửi (danh sách header nội bộ, `x-internal-secret`, mọi header
  tiền tố `x-internal-*`, `x-user-*`, `x-org-*`, `x-organization-*`), cả với WebSocket. Trước đó header Gateway
  không đặt (vd `x-department-id` khi JWT không có phòng ban) lọt xuống service. Xem §27.16.

## 7. Quy ước thiết kế API

- **Versioning:** tiền tố `/api/v1/...`.
- **Định dạng lỗi chuẩn:**
```json
{ "statusCode": 400, "error": "VALIDATION_ERROR", "message": "Trường 'title' là bắt buộc", "timestamp": "2026-07-18T09:30:00.000Z" }
```
- **(Bổ sung 20/08/2026, xem §18) Mở rộng CỘNG THÊM cho đa ngôn ngữ:** 3 trường tùy chọn mới — `errorCode?: string` (khớp 1 giá trị trong `ERROR_CODES`, dùng khi `message` là chuỗi đơn), `errorParams?: Record<string, string|number>` (đi kèm `errorCode`), và `details?: { code: string; params?: ... }[]` (dùng khi `message` là mảng, tức lỗi validate DTO — mỗi phần tử khớp 1 phần tử của `message`). Cả 4 trường gốc (`statusCode`/`error`/`message`/`timestamp`) giữ nguyên 100% giá trị và hành vi cũ; 3 trường mới hoàn toàn tùy chọn, `ecap-mobile` không đọc và không bị ảnh hưởng gì. Chi tiết đầy đủ ở §18.
- **Phân trang:** query `?page=1&limit=20`, response kèm `{ data, meta: { page, limit, total } }`.
- **Validation:** `class-validator` + `class-transformer` (DTO) ở tầng controller của từng service. **(Bổ sung 25/07/2026)** `ValidationPipe` của 5 service nghiệp vụ (không áp dụng cho Gateway — Gateway không parse/validate body, chỉ forward nguyên vẹn tới service phía sau) dùng chung `exceptionFactory` mới (`vietnameseValidationExceptionFactory`, `packages/common-guard`) dịch mọi constraint của `class-validator` sang tiếng Việt trước khi trả về client — trước đó dùng thông báo mặc định bằng tiếng Anh (vd `"page must not be greater than 100000"`), vi phạm ClaudeRule.md mục 1, phát hiện qua đợt review vòng 2 (áp dụng cho toàn bộ 400 response validate lỗi ở cả 5 service, không riêng 1 DTO nào).
- **Tài liệu API:** mỗi service expose `/api/docs` (Swagger) riêng, chỉ truy cập được từ bên trong `internal-net`. **(Sửa 06/08/2026)** Gateway KHÔNG có route `/api/docs` hay trang tổng hợp Swagger nào — mọi request tới đường dẫn không khớp `REST_PROXY_ROUTES` bị middleware xác thực JWT của Gateway trả `401` trước khi kịp 404, kể cả khi client chưa đăng nhập; câu "Gateway tổng hợp thành 1 trang docs chung" ghi trước đó mô tả một tính năng chưa từng được triển khai. Muốn xem Swagger của 1 service, dùng `docker compose exec gateway wget -qO- http://<service>:<port>/api/docs-json` từ bên trong `internal-net` (xem ví dụ ở README.md).

## 8. Triển khai & hạ tầng (Docker)

### 8.1 Danh sách container (Docker Compose)

| Container | Image/Base | Port (host) |
|---|---|---|
| `web` | Nginx serve static React build | 80 |
| `gateway` | NestJS (custom) | 3000 |
| `iam-service` | NestJS (custom) | 3001 |
| `project-task-service` | NestJS (custom) | 3002 |
| `document-service` | NestJS (custom) | 3003 |
| `notification-service` | NestJS (custom) | 3004 |
| `analytics-service` | NestJS (custom) | 3005 |
| `postgres` | `timescale/timescaledb:latest-pg16` (ghim digest) — mọi database của hệ thống | 5433 (chỉ 127.0.0.1) |
| `kafka` | `apache/kafka:3.8.0` (KRaft mode) | 9092 |
| `minio` | `minio/minio` | 9010 (host) → 9000, 9011 (host) → 9001 (console) |

- Cổng host lệch khỏi cổng mặc định của image để tránh xung đột với dịch vụ khác trên máy phát triển (xem `infra/docker-compose.yml`). Bảng trên liệt kê container chính; các service mở rộng (CRM, HRM, ML, Messaging, Inventory) và nhóm quan sát xem các mục tương ứng.
- **Mạng:** một Docker network nội bộ (`internal-net`) chứa toàn bộ service + DB. Chỉ `web` và `gateway` expose port nghiệp vụ ra host; 5 service nghiệp vụ còn lại (IAM, Project-Task, Document, Notification, Analytics) **không map port ra host** trong cấu hình mặc định — chỉ giao tiếp qua `internal-net`, kết hợp với xác thực `x-internal-secret` ở §6 để chống truy cập trực tiếp bỏ qua Gateway (điều chỉnh 21/07/2026, sửa sai lệch so với bản đặc tả gốc). Các container hạ tầng (PostgreSQL, MinIO, Kafka) vẫn map port ra host **chỉ để phục vụ debug cục bộ trên máy phát triển** (rủi ro chấp nhận được vì đồ án chạy trên một máy đơn do sinh viên toàn quyền kiểm soát); khi trình bày/bảo vệ trên môi trường có thể truy cập từ bên ngoài, các port này nên được gỡ bỏ hoặc chặn qua firewall.
- Các service có CSDL chờ `postgres` healthy (kiểm tra qua TCP, chỉ đạt sau khi script khởi tạo tạo xong mọi database); `document-service` chờ thêm job một lần `minio-init` (tạo bucket).
- **Volume:** `postgres-data` (mọi database), `minio-data`, `kafka-data` để dữ liệu tồn tại qua các lần `docker compose down/up`.
- **Cấu hình:** biến môi trường qua file `.env` theo từng service (không hardcode secret trong image), bao gồm `INTERNAL_SHARED_SECRET` dùng chung giữa Gateway và các service (xem §6).

## 9. Bảo mật

- Mật khẩu hash bằng **bcrypt** (cost factor ≥ 10), không bao giờ log plaintext password.
- Áp dụng **Helmet** (security headers) và **CORS** whitelist theo domain frontend.
- **Rate limiting** tại Gateway (theo IP + `organizationId`) chống brute-force đăng nhập. **(Sửa 25/07/2026)** Khoá rate-limit trước đó tin tưởng byte đầu tiên của header `X-Forwarded-For` (client tự khai báo được, có thể giả mạo IP tuỳ ý để tạo vô số khoá rate-limit mới) — nay ưu tiên `X-Real-IP` (Nginx phía trước GHI ĐÈ vô điều kiện bằng `$remote_addr`, không thể giả mạo qua header client, khác với `X-Forwarded-For` chỉ được Nginx `$proxy_add_x_forwarded_for` NỐI THÊM vào giá trị client đã gửi), chỉ rơi về `X-Forwarded-For`/`socket.remoteAddress` khi không có `X-Real-IP` (vd môi trường dev không qua Nginx). **(Đổi 24/10/2026)** Request đã xác thực nay đếm theo NGƯỜI DÙNG (`ratelimit:user:<organizationId>:<userId>`, mặc định 300 request/phút, `RATE_LIMIT_MAX`), không còn theo `organizationId` + IP: một văn phòng thật thường ra Internet qua cùng 1 IP (NAT), nên trước đây cả tổ chức dùng chung 100 request/phút trong khi 1 trang SPA đã gọi 8–15 request — kiểm thử Playwright 3 người dùng duyệt 26 trang nhận 50 lần `429`. Request chưa xác thực (đăng nhập, quên mật khẩu...) vẫn đếm theo IP, giữ 100 request/phút (`RATE_LIMIT_ANONYMOUS_MAX`) để không nới lỏng lớp chặn brute-force. Xác minh sống: 1 người dùng qua được đúng 300 request/phút, request thứ 301 nhận `429`.
- Validate toàn bộ input qua DTO (`class-validator`) — chống injection và dữ liệu không hợp lệ.
- Secret (JWT signing key, DB credential, MinIO key) quản lý qua `.env`, không commit vào Git (`.gitignore` áp dụng từ đầu).
- File upload giới hạn kích thước và loại MIME hợp lệ ở Document Service. **(Bổ sung 22/07/2026)** Ngoài kiểm tra `Content-Type` client tự khai báo, còn đối chiếu magic-byte thực tế của nội dung file (PDF/PNG/JPEG/GIF/nhóm định dạng ZIP gồm docx-xlsx-pptx-zip, và định dạng OLE Compound File cũ .doc/.xls/.ppt ở mức xác nhận "đúng cấu trúc OLE CFB", chưa phân biệt được 3 phân loại con) trước khi lưu lên MinIO — chống giả mạo phần mở rộng/MIME. `text/csv`/`text/plain` không có magic-byte đáng tin cậy nên vẫn chỉ dựa vào `Content-Type`. **(Sửa 25/07/2026)** Chính khoảng trống đó là một rủi ro sniff-XSS thật: file khai `text/plain` nhưng chứa HTML/JS, khi tải với `?disposition=inline` được MinIO (origin riêng, ngoài `helmet()` của app) phục vụ mà không có `X-Content-Type-Options: nosniff` — trình duyệt có thể tự đoán và render như HTML. Sửa bằng cách ép `disposition=attachment` (bỏ qua giá trị client yêu cầu) cho MỌI mime-type không kiểm chứng được bằng magic-byte (`text/plain`, `text/csv`) — các định dạng đã kiểm chứng được (PDF, ảnh, Office/zip) vẫn cho `inline` bình thường. Tên file gốc do client cung cấp cũng được làm sạch (loại bỏ ký tự phân tách đường dẫn, chuỗi `..`, ký tự điều khiển, giới hạn độ dài) trước khi dùng để tạo object key MinIO hoặc đưa vào header `Content-Disposition`.

## 10. Kiểm thử

| Cấp độ | Công cụ | Phạm vi bắt buộc |
|---|---|---|
| Unit test | Jest (6 service backend + 2 package dùng chung) · Vitest (`apps/web`, bổ sung 25/07/2026) | Logic nghiệp vụ cốt lõi mỗi service (state machine của Task, tính toán KPI của Analytics, RBAC guard của IAM); phía frontend: hàm định dạng ngày giờ theo múi giờ, hành vi `Dropdown`/tìm kiếm/`KpiCard`/tự thu gọn sidebar |
| Integration test | Jest + Supertest | Luồng API chính (đăng nhập, tạo task, upload file) chạy trên DB test (Docker) |
| E2E | Playwright (`e2e/`, bổ sung 28/07/2026) | Luồng vàng trên trình duyệt thật, nhắm vào stack Docker đang chạy: xác thực (đăng nhập/sai mật khẩu/đăng xuất), Dự án & Công việc (tạo dự án/công việc, đổi trạng thái qua đúng state machine, cập nhật Kanban), Tài liệu (tải lên, mở xem trực tiếp, chia sẻ), Quản trị > Thành viên (mời/vô hiệu hoá/kích hoạt lại), tìm kiếm tổng hợp. Không chạy trong CI (§11) vì chưa có môi trường staging với stack Docker đầy đủ — chạy thủ công từ máy phát triển, xem `e2e/README.md`. |
| Contract testing | — | **Ngoài phạm vi MVP** — ghi nhận là hướng phát triển |

## 11. CI/CD

Pipeline GitHub Actions (`.github/workflows/ci.yml`) chạy khi push/PR vào nhánh chính:
1. Cài dependency (cache theo `package-lock.json`).
2. Lint (ESLint) + kiểm tra kiểu (TypeScript `tsc --noEmit`).
3. Chạy unit test toàn bộ workspace.
4. Build Docker image cho từng service (không push registry — chỉ xác minh build thành công, do đồ án không có môi trường staging).

**Bổ sung 29/11/2026:** bước 4 trước đây chỉ build 9 image (thiếu `messaging-service`, `inventory-service`,
`ml-service` — ba service ra đời sau khi viết `ci.yml`); nay build đủ **13 image** của `docker compose`
(10 service nghiệp vụ gồm cả `accounting-service`, Gateway, `ml-service`, `web`). Cả ba image mới đã build thử trên máy bằng đúng lệnh CI
(`context: .`, `file: apps/<service>/Dockerfile`). Lint, typecheck, unit test của `messaging-service` và
`inventory-service` vốn đã chạy ở bước 2–3; `ml-service` (Python) có job `pytest` riêng.

**Bổ sung 26/08/2026:** thêm 1 bước lint riêng ngay sau ESLint — `npm run lint:i18n-strings`
(`scripts/check-hardcoded-vietnamese.js`) — tự động quét `apps/web/src/**/*.{ts,tsx}` tìm chuỗi
tiếng Việt có dấu còn sót ngoài `t()`. Lý do: 3 chuỗi hardcode (`DatePicker.tsx`,
`RecentActivityFeed.tsx`, `Topbar.tsx`) chỉ được phát hiện thủ công, SAU KHI đợt rollout i18n đã
được coi là hoàn tất — công cụ này tự động hoá bước kiểm tra đó thay vì tiếp tục dựa vào rà soát
thủ công mỗi lần có tính năng mới.

## 12. Yêu cầu phi chức năng (NFR)

| Hạng mục | Mục tiêu (mức demo đồ án) |
|---|---|
| Hiệu năng | Dashboard tải KPI ban đầu < 2 giây với tập dữ liệu demo (~vài nghìn bản ghi sự kiện) |
| Độ trễ real-time | Cập nhật KPI trên Dashboard trong vòng ≤ 5 giây sau khi sự kiện phát sinh |
| Khả dụng | Chạy ổn định trên 1 instance duy nhất (không yêu cầu HA/multi-region — đúng phạm vi Non-goal) |
| Khả năng mở rộng (thiết kế) | Kiến trúc cho phép scale-out theo service (thêm consumer group Kafka) về mặt lý thuyết, không kiểm chứng tải thực tế trong đồ án |
| Múi giờ | Toàn bộ timestamp lưu UTC, hiển thị GMT+7 |

## 13. Cấu trúc repository (Monorepo)

```
/
├── apps/
│   ├── gateway/
│   ├── iam-service/
│   ├── project-task-service/
│   ├── document-service/
│   ├── notification-service/
│   ├── analytics-service/
│   └── web/                     # React SPA
├── packages/
│   ├── common-dto/              # DTO/event schema dùng chung
│   └── common-guard/            # JWT guard, RBAC decorator dùng chung
├── infra/
│   └── docker-compose.yml
├── e2e/                          # Playwright - kiem thu E2E tren trinh duyet that (bo sung 28/07/2026)
├── Doc/
│   ├── ClaudeRule.md
│   ├── General_idea.md
│   ├── Technical_Spec.md
│   └── Wireframe.md
└── package.json                 # npm workspaces root
```

## 14. Giới hạn đã biết & Hướng phát triển

Hiện trạng ngày 11/12/2026. Bản dành cho người dùng (kèm cảnh báo trước khi dùng thật) ở `README.md`, mục "Hạn chế
và cảnh báo"; hạn chế riêng của từng phần nằm ở mục tương ứng (§26.8, §27.14, §28.12, §29.7, §33.9, §34.5).

**Hạ tầng và kiến trúc**
- Một Kafka broker, một server PostgreSQL chung (§34), mỗi service một bản; chưa có replication hay HA.
- Rate-limit, bộ đệm và danh sách token bị thu hồi nằm trong bộ nhớ từng tiến trình (§34.2): không chạy được nhiều bản
  một service; khoá tài khoản có hiệu lực chậm nhất khoảng 5 giây. `document-service` cũng giả định chạy một bản (job
  lập chỉ mục RAG).
- TypeORM `synchronize: true` ở các service NestJS, không có migration.
- Shared-schema theo `organizationId`, chưa có database riêng cho từng doanh nghiệp.
- Outbox polling là mặc định (trễ vài giây); CDC Debezium chỉ có cho `project-task-service` (§26).
- Bật/tắt module áp dụng cho cả bản cài đặt, không theo từng tổ chức; lương chỉ ẩn được (§36.7).
- Chưa có kiểm thử tải; số đo hiệu năng chỉ ở quy mô demo (§31.4).

**Bảo mật**
- Cổng 3000 của Gateway mở ra LAN cho ứng dụng di động; gọi thẳng cổng này thì giả được `X-Real-IP` để né
  rate-limit theo IP (nginx của web ghi đè header này).
- WebSocket (`/ws/notifications`, `/ws/analytics`) đi qua `http.Server.on('upgrade')` nên không qua rate-limit;
  JWT vẫn được kiểm ở Socket.IO handshake.
- Web chưa có Content-Security-Policy (đã có `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
- `FilesService.share()` chưa kiểm người nhận cùng tổ chức (không lộ dữ liệu, chỉ lộ việc mã người dùng tồn tại);
  chia sẻ cho cả phòng ban không tạo thông báo vì `DocumentSharedPayload` chỉ có một `sharedWithUserId`.
- Embedding khuôn mặt chưa mã hoá trong `ml_db` (giai đoạn 6 của §27).
- `departmentId` trong JWT cũ tối đa 15 phút sau khi đổi phòng ban.
- Object MinIO mồ côi khi xoá lỗi giữa chừng, chưa có job đối soát.

**Dữ liệu và phân tích**
- `GET /analytics/task-trend` đọc continuous aggregate (không còn `task_id`) nên chưa loại task đã xoá cứng.
- KPI "số task hoàn thành" có thể chênh giữa `/analytics/summary` (đếm `DISTINCT task_id`) và các endpoint đọc
  continuous aggregate (đếm theo sự kiện).
- Bảng tổng hợp được làm mới toàn bộ lúc khởi động; giao dịch nhập lùi quá 3 ngày chỉ hiện sau lần khởi động kế tiếp
  (§31.7).
- Biểu đồ theo phòng ban quét bảng sự kiện thô thay vì continuous aggregate.
- Lưu trữ dự án (`POST /projects/:id/archive`) không phát sự kiện (`PROJECT_ARCHIVED` chưa có).
- Dự báo và nhận xét: giới hạn ở §36.6.

**Nghiệp vụ**
- Kế toán: chưa có giá vốn và kho theo giá trị, tài sản cố định, tờ khai GTGT, hoá đơn điện tử (§35).
- Một toạ độ văn phòng cho cả bản cài đặt (`OFFICE_LATITUDE`, `OFFICE_LONGITUDE`).
- Quy tắc lương, thuế, bảo hiểm, ngày phép chưa được kế toán hay doanh nghiệp thật kiểm tra (§33.9).

## 15. Observability hạ tầng *(bổ sung 04/08/2026)*

Giám sát HẠ TẦNG/VẬN HÀNH (latency, tỷ lệ lỗi HTTP, tài nguyên, Kafka consumer lag) — **tách biệt hoàn toàn** khỏi Analytics Dashboard nghiệp vụ (React, KPI công việc/dự án/tài liệu). Hai hệ thống không dùng chung dữ liệu, không dùng chung mục đích: Analytics Dashboard trả lời "doanh nghiệp đang hoạt động thế nào", Observability trả lời "hệ thống đang chạy khoẻ không".

- **Package dùng chung mới `packages/common-metrics` (`@app/common-metrics`)** — bọc `prom-client`:
  - `MetricsService`: `Registry` riêng cho từng service + `collectDefaultMetrics()` (CPU/RAM/event-loop process Node) + histogram `http_request_duration_seconds` (nhãn `method`/`route`/`status_code`).
  - `HttpMetricsInterceptor`: interceptor Nest toàn cục, dùng `req.route.path` (pattern, vd `/tasks/:id`) thay vì URL thật để tránh bùng nổ cardinality do UUID.
  - `MetricsController`: `GET /metrics`, đánh dấu `@Public()` (giống `health.controller.ts`) vì Prometheus không có JWT/internal-secret header.
  - `createHttpMetricsMiddleware()`: middleware Express thuần, riêng cho Gateway — các route nghiệp vụ ở Gateway đi qua `http-proxy-middleware` (xem §3.1), KHÔNG qua pipeline Nest nên `HttpMetricsInterceptor` không bắt được; middleware này đo trực tiếp ở tầng Express, rút gọn đường dẫn về tối đa 3 đoạn (vd `/api/v1/projects/<uuid>/tasks` → `/api/v1/projects`) để tránh cùng vấn đề cardinality, và loại trừ `/api/v1/health`/`/api/v1/metrics` (đã được `HttpMetricsInterceptor` ghi nhận riêng) để không đếm trùng.
  - Áp dụng cho toàn bộ 6 service nghiệp vụ + Gateway — mỗi service tự thêm `MetricsController`/`MetricsService`/`HttpMetricsInterceptor` vào `app.module.ts` (không dùng `@Global()` module bọc sẵn, theo đúng quy ước "export raw building block, mỗi service tự lắp" của `@app/common-guard`).
- **Hạ tầng mới trong `docker-compose.yml`:**
  - `prometheus` (`prom/prometheus`) — scrape 15s/lần, cấu hình tại `infra/prometheus/prometheus.yml`, map ra host `9090` để xem trực tiếp (chỉ phục vụ debug cục bộ, cùng quy ước với các container hạ tầng khác — xem README.md).
  - `kafka-exporter` (`danielqsj/kafka-exporter`) — expose lag từng consumer group/topic, tự động hoá phần "kiểm tra lag Kafka" từng phải làm thủ công ở đợt "ultimate check" (28/07/2026). Image build từ scratch (không có shell) nên không khai báo `healthcheck` — Prometheus tự retry scrape.
  - `grafana` (`grafana/grafana`) — tự động cấu hình sẵn datasource Prometheus + 1 dashboard khởi điểm ("ECAP - Tổng quan hạ tầng") qua provisioning (`infra/grafana/provisioning/`), map ra host `3010`, tài khoản `admin`/`GRAFANA_ADMIN_PASSWORD` (mặc định dev `admin`, đổi trước khi dùng thật — cùng quy ước `JWT_ACCESS_SECRET`).
  - Không service nghiệp vụ nào `depends_on` nhóm Observability — mất Prometheus/Grafana không làm gián đoạn Core Platform.
- **Quyết định có chủ đích: không thêm cAdvisor.** Cân nhắc ban đầu (theo dõi CPU/RAM từng container) nhưng cAdvisor cần mount trực tiếp các đường dẫn hệ thống file đặc thù của Linux (`/var/lib/docker`, `/dev/disk`...) — trên Docker Desktop for Windows (môi trường phát triển thực tế của đồ án), các đường dẫn này không ánh xạ đúng qua máy ảo quản lý của Docker Desktop, dẫn tới container chạy không ổn định hoặc báo dữ liệu sai. Giữ phạm vi Prometheus + Grafana + kafka-exporter (không phụ thuộc hệ thống file host) để đảm bảo mọi container đều thật sự "healthy" trên môi trường đang phát triển, đúng tinh thần tối giản (ClaudeRule.md mục 8) — có thể bổ sung cAdvisor sau nếu đồ án triển khai trên Linux thật.
- **Xác minh trực tiếp trên hệ thống thật (04/08/2026):** rebuild toàn bộ 7 service (6 nghiệp vụ + Gateway) + 3 container Observability mới; toàn bộ container ở trạng thái healthy. `GET http://localhost:9090/api/v1/targets` xác nhận cả 8 target (7 service + chính Prometheus) ở trạng thái `up`, không lỗi. Gọi thật 5 request `GET /api/v1/projects` + 1 `POST /api/v1/auth/login` qua Gateway → xác nhận Prometheus ghi nhận đúng số lượng ở cả 2 nơi: `project-task-service` (qua `HttpMetricsInterceptor`, route sạch `/api/v1/projects`) và `gateway` (qua middleware Express, cùng route, không đếm trùng với `/api/v1/health`/`/api/v1/metrics` của chính Gateway). Grafana API xác nhận datasource `Prometheus` và dashboard "ECAP - Tổng quan hạ tầng" được provisioning tự động thành công. Build+test toàn workspace sau khi gắn metrics vào 7 service: `typecheck`/`lint`/`build` sạch, toàn bộ test pass (bao gồm 5 test mới cho `packages/common-metrics`).

## 16. CRM-lite Service *(bổ sung 04/08/2026)*

Khách hàng và cơ hội bán hàng (deal pipeline) — hạng mục mở rộng thứ hai (sau Observability), mirror kiến trúc `apps/project-task-service` (Outbox Pattern, RBAC, database-per-service).

- **Service mới `apps/crm-service`** (cổng nội bộ 3007, Postgres riêng `postgres-crm`) — 2 entity chính:
  - `Customer` — khách hàng (tên, email, sđt, công ty, ghi chú, `ownerUserId`). `GET /customers`/`GET /customers/:id` trả kèm `openDealCount`/`openDealValue` tính gộp qua 1 query `GROUP BY customer_id` (loại trừ deal đã ở `WON`/`LOST`) — mirror `ProjectsService.computeProjectStats()`.
  - `Deal` — cơ hội bán hàng (tiêu đề, giá trị, `stage`, `expectedCloseDate`, `closedAt`, `ownerUserId`), thuộc 1 `Customer` (`onDelete: CASCADE`).
- **`DealStage` enum + `DEAL_STAGE_TRANSITIONS`** (`packages/common-dto`) — khác `TaskStatus` (3 trạng thái, tuyến tính): 6 giai đoạn `NEW/CONTACTED/PROPOSAL/NEGOTIATION/WON/LOST`, 4 giai đoạn đầu di chuyển tự do qua lại lẫn nhau (phản ánh đúng thực tế pipeline bán hàng — khách hàng có thể quay lại giai đoạn trước), `WON`/`LOST` là trạng thái **cuối** (terminal, không thể chuyển tiếp). `PATCH /deals/:id/stage` validate qua `DealsService.updateStage()` — mirror chính xác `TasksService.updateStatus()`: pre-check fail-fast, khoá `pessimistic_write` bên trong transaction, re-validate trước khi áp dụng (chống race condition khi 2 request đổi giai đoạn đồng thời).
- **RBAC:** permission mới `customer:view/create/update/delete`, `deal:view/create/update/delete` (`packages/common-dto`). Manager được cấp đủ CRUD (mirror nhóm quyền Project); Employee chỉ xem được danh mục khách hàng (`customer:view`) nhưng tự tạo/cập nhật được Deal của mình (`deal:create/update/view`, mirror nhóm quyền Task — không có delete).
- **Cập nhật 26/10/2026 (§28.4):** Employee chỉ thấy deal mình phụ trách hoặc thuộc khách hàng mình phụ trách (trước đây thấy mọi deal của tổ chức); Manager chỉ thấy khách hàng/deal của mình + thành viên phòng ban; sửa/xoá/chuyển giai đoạn/tạo deal theo id ngoài phạm vi → 404.
- **Sự kiện Kafka mới** (topic `crm.events`): `customer.created`, `customer.deleted`, `deal.created`, `deal.stage_changed`, `deal.deleted`. Notification Service subscribe thêm topic này, chỉ sinh thông báo khi `deal.stage_changed` có `toStage = WON` (chúc mừng người thực hiện thao tác) — không tạo `DEAL_WON` như 1 event type riêng để tránh phình to danh sách event cho 1 trường hợp cụ thể của stage-change chung (xem `event-notification-builder.ts`).
- **Gateway:** route `/api/v1/customers`, `/api/v1/deals` (`services.crm` → `crm-service:3007`).
- **Frontend** (`apps/web/src/features/crm`): trang danh sách khách hàng (tìm kiếm, thẻ hiển thị số deal đang hoạt động + tổng giá trị), trang chi tiết khách hàng với bảng Kanban 6 cột (tái dùng `@hello-pangea/dnd`, cùng thư viện với Kanban Task), modal tạo/sửa deal. Nav item mới "Khách hàng" (`BriefcaseIcon` vẽ tay mới).
- **Quan sát hạ tầng:** `crm-service` tự động có `/metrics` (dùng chung `packages/common-metrics` — service được tạo sau khi quy ước này đã có, wiring từ đầu, không cần thêm bước riêng) — chỉ cần bổ sung 1 job scrape mới vào `infra/prometheus/prometheus.yml`.
- **Lỗi thật phát hiện qua xác minh sống (đã sửa):** `Customer.email`/`phone`/`company` khai báo `@Column({ nullable: true }) x?: string | null;` **không có `type` tường minh** — union `string | null` bị TypeScript `reflect-metadata` erase thành `Object`, khiến TypeORM ném `DataTypeNotSupportedError` ngay lúc khởi động service (không kết nối được DB, container "unhealthy" vĩnh viễn). Sửa bằng khai báo `type: 'varchar'` tường minh, mirror đúng cách `Project.description` (`apps/project-task-service`) đã làm với `type: 'text'`. Bài học: **mọi cột nullable kiểu chuỗi trong repo đều phải khai báo `type` tường minh**, không dựa vào suy luận tự động từ TypeScript type.
- **Xác minh trực tiếp trên hệ thống thật (04/08/2026):** build+test toàn workspace sạch (8 test mới cho `crm-service`: 4 cho `isValidDealStageTransition`, 4 cho `DealsService.updateStage`/`create`), `typecheck`/`lint` sạch. Rebuild toàn bộ stack (đã bao gồm fix lỗi entity ở trên) — tất cả container healthy, Prometheus xác nhận 9/9 target `up` (thêm `crm-service`). Luồng thật qua Gateway: tạo 1 khách hàng → tạo 1 deal (50.000.000đ) → chuyển giai đoạn `NEW → NEGOTIATION → WON` thành công, `closedAt` được gán tự động; xác nhận `openDealCount` của khách hàng về `0` sau khi deal đóng (query loại trừ đúng); thử chuyển tiếp từ `WON` → bị từ chối `400` đúng thông báo tiếng Việt; xác nhận Notification Service tạo đúng 1 thông báo "Deal đã chốt thành công" cho người thực hiện thao tác qua toàn bộ pipeline Outbox → Kafka (`crm.events`) → consumer. **Ghi nhận phụ:** tổ chức demo được tạo trước khi permission CRM tồn tại nên vai trò Org Admin của tổ chức đó KHÔNG tự có các quyền `customer:*`/`deal:*` mới (permission mới chỉ tự cấp cho tổ chức **đăng ký sau** khi tồn tại, qua `DEFAULT_ROLE_PERMISSIONS` — xem `PermissionsSeederService`) — đã cấp thủ công qua `PATCH /roles/:id/permissions` cho tổ chức demo; đúng hành vi đã biết trước, không phải lỗi.

## 17. HRM-lite Service *(bổ sung 05/08/2026)*

Chấm công (check-in/out kèm ảnh chụp làm bằng chứng) và nghỉ phép — hạng mục mở rộng cuối cùng trong danh sách đã thống nhất ban đầu. Mirror kiến trúc `apps/project-task-service`/`apps/crm-service` (Outbox Pattern, RBAC, database-per-service).

- **Quyết định thiết kế — "photo-proof check-in", KHÔNG nhận diện khuôn mặt:** thay vì mua thiết bị chấm công chuyên dụng, dùng thẳng camera laptop có sẵn để chụp 1 ảnh làm bằng chứng đính kèm mỗi lần check-in/out. Danh tính người chấm công xác định qua tài khoản đã đăng nhập (JWT, giống mọi endpoint khác), KHÔNG chạy mô hình nhận diện khuôn mặt — tránh rủi ro sai số nhận diện khi demo trực tiếp, tránh phát sinh dữ liệu sinh trắc học cần xử lý riêng, và đúng tinh thần "tối giản, ưu tiên chức năng" (ClaudeRule.md mục 8). Đây là quyết định rẽ nhánh quan trọng nhất của hạng mục này — xem thêm lựa chọn thay thế đã cân nhắc (nhận diện khuôn mặt bằng mô hình client-side) bị loại vì độ phức tạp và rủi ro không tương xứng với quy mô đồ án.
- **Service mới `apps/hrm-service`** (cổng nội bộ 3006, Postgres riêng `postgres-hrm`, bucket MinIO riêng `hrm-attendance`) — 2 entity chính:
  - `Attendance` — 1 bản ghi/người dùng/**ngày làm việc theo lịch GMT+7** (`workDate`, dạng `'YYYY-MM-DD'`, tính qua `toGmt7DateString()` — xem giải thích ranh giới nửa đêm trong `attendance-date.util.ts`), ràng buộc `@Unique(['organizationId','userId','workDate'])` ở tầng DB (phòng thủ 2 lớp cùng kiểm tra ở tầng service). Lưu `checkInAt`/`checkInPhotoObjectKey`, `checkOutAt`/`checkOutPhotoObjectKey` (2 cột sau nullable — chưa check-out).
  - `LeaveRequest` — yêu cầu nghỉ phép (`startDate`/`endDate`/`reason`, `status: PENDING|APPROVED|REJECTED`, `approverId`, `decisionNote`, `decidedAt`). Duyệt/từ chối dùng `LeaveRequestsService.decide()` — mirror pattern khoá `pessimistic_write` + re-check của `ProjectsService.complete()`/`archive()` (chống 2 Manager cùng quyết định 1 yêu cầu đồng thời).
- **Ảnh chấm công lưu trong bucket MinIO RIÊNG** (`hrm-attendance`, không gọi HTTP sang Document Service) — quyết định kiến trúc mirror đúng lý do đã ghi nhận cho CRM-lite (§16 không áp dụng ở đây, nhưng cùng nguyên tắc chung của dự án): giữ ghi nhận chấm công (ảnh + bản ghi + outbox event) là 1 transaction cục bộ duy nhất, và hiện KHÔNG có hạ tầng gọi HTTP nội bộ giữa các service trong repo. Object key `${organizationId}/${userId}/${workDate}/checkin|checkout.<ext>`. MIME allowlist thu gọn chỉ còn `image/jpeg`/`image/png` (ảnh xuất ra từ `<canvas>.toBlob()` trên trình duyệt) kèm kiểm tra magic-byte, sao chép-và-thu-gọn từ `apps/document-service/src/files/allowed-mime-types.ts`.
- **RBAC:** permission mới `attendance:checkin`, `attendance:view`, `leave_request:create`, `leave_request:view`, `leave_request:approve`. Employee tự chấm công/tự xin nghỉ (`attendance:checkin`, `leave_request:create`); Manager có thêm quyền xem toàn tổ chức và duyệt nghỉ phép. **Giới hạn đã biết (chấp nhận được ở quy mô đồ án):** `attendance:view`/`leave_request:view` cho phép xem TOÀN TỔ CHỨC, không giới hạn theo phòng ban của Manager — vì `Attendance`/`LeaveRequest` không lưu `departmentId` (muốn lọc đúng theo phòng ban của Manager cần hạ tầng tra cứu xuyên service tương tự bảng chiều `dim_user` của Analytics Service, ngoài phạm vi đợt này).
- **Cập nhật 26/10/2026 (§28.4):** giới hạn "`attendance:view` = xem toàn tổ chức" ở trên đã xử lý — Manager chỉ xem chấm công/ảnh/nghỉ phép/tăng ca/giải trình của thành viên phòng ban, chỉ duyệt đơn của thành viên phòng ban (`DEPARTMENT_SCOPE_FORBIDDEN`) và không tự duyệt (`SELF_APPROVAL_FORBIDDEN`); Org Admin giữ toàn tổ chức.
- **Cập nhật 04/11/2026 (§30):** `LeaveRequest` có thêm `leaveType` (phép năm, nghỉ ốm, nghỉ không lương); máy chủ nay kiểm tra ngày làm việc, trùng đơn và **chặn vượt số dư phép năm** (trước đó chỉ xét tính hợp lệ của ngày); số ngày của đơn tính theo lịch làm việc của công ty (kể cả ngày làm bù), không còn cố định thứ 2–6; bảng công tháng do `hrm-service` tính và có khoá kỳ, không còn tính ở phía giao diện. Các mô tả cũ trong mục này về đơn nghỉ và bảng công đọc cùng §30.
- **Endpoint `GET /attendance/:id/photo`, `GET /attendance/me`, `GET /leave-requests/me`:** không gắn `@RequirePermissions` cố định — tự kiểm tra "chính chủ HOẶC có quyền xem toàn tổ chức" bên trong service, mirror endpoint bình luận của `TasksController` (không nằm trong nhóm quyền cố định).
- **Sự kiện Kafka mới** (topic `hrm.events`): `attendance.checked_in`, `attendance.checked_out`, `leave_request.created`, `leave_request.approved`, `leave_request.rejected`. Notification Service subscribe thêm topic này nhưng CHỈ sinh thông báo cho 2 sự kiện có người nhận rõ ràng (`leave_request.approved`/`rejected` — nhắn cho chính người xin nghỉ), mirror đúng lý do bỏ qua `DEAL_CREATED` ở CRM-lite: `leave_request.created` không có "người duyệt" cụ thể ngay lúc tạo (bất kỳ Manager/Org Admin nào cũng duyệt được), Notification Service không có hạ tầng tra cứu "toàn bộ Manager của tổ chức này". Không sinh thông báo cho check-in/out (hành động tự thân).
- **Gateway:** route `/api/v1/attendance`, `/api/v1/leave-requests` (`services.hrm` → `hrm-service:3006`).
- **Frontend** (`apps/web/src/features/hrm`):
  - `CheckInCamera.tsx` — component camera MỚI (lần đầu tiên dùng `navigator.mediaDevices.getUserMedia()`/`<video>`/`<canvas>` trong repo, đã xác nhận qua grep toàn bộ `apps/web/src` trước khi viết: không có tiền lệ). Luồng: xin quyền camera → xem trước qua `<video>` → nút "Chụp ảnh" vẽ khung hình hiện tại vào `<canvas>` ẩn → `canvas.toBlob('image/jpeg', 0.9)` → xem lại ảnh vừa chụp (chọn "Chụp lại" hoặc "Xác nhận") → gửi kèm `FormData` trong request check-in/out. Dừng toàn bộ track của `MediaStream` ngay khi đóng modal (tránh đèn báo camera bật treo sau khi người dùng đã đóng). Bắt lỗi rõ ràng khi bị từ chối quyền/không có camera, kèm nút "Thử lại".
  - Trang "Chấm công": hiển thị trạng thái hôm nay (chưa check-in / đã vào lúc X / đã ra lúc X) + nút Check-in/Check-out mở `CheckInCamera`, bảng lịch sử chấm công cá nhân.
  - Trang "Nghỉ phép": form tạo yêu cầu + danh sách yêu cầu của bản thân kèm trạng thái; mục "Chờ duyệt" cho Manager/Org Admin chỉ hiển thị khi gọi API thành công (403 từ `PERMISSIONS.LEAVE_REQUEST_VIEW` được coi là "không áp dụng với mình" và ẩn đi thay vì hiện banner lỗi — component không có cách kiểm tra quyền phía client trước khi gọi, vì FE hiện chưa có hạ tầng gate theo permission-key ngoài phạm vi trang quản trị, xem giới hạn đã ghi nhận tại `Doc/Script.md`).
  - Nav item mới "Chấm công" (`ClockIcon`, đã có sẵn) và "Nghỉ phép" (`CalendarIcon`, đã có sẵn) — không cần vẽ icon mới cho 2 mục này, chỉ thêm 1 icon mới `CameraIcon` cho nút chụp ảnh.
- **Bổ sung 13/08/2026 — cờ "on-site"/"off-site" (soft flag, KHÔNG chặn check-in/out):** đối chiếu toạ độ GPS lúc check-in/out với toạ độ văn phòng (cấu hình qua env `OFFICE_LATITUDE`/`OFFICE_LONGITUDE`/`OFFICE_GEOFENCE_RADIUS_METERS`, mặc định bán kính 200m — để trống toạ độ = tắt hoàn toàn tính năng này). Quyết định thiết kế cốt lõi: đây là một tín hiệu THÊM đính kèm ảnh để Manager tự đối chiếu, KHÔNG phải cơ chế chặn check-in/out — lý do: GPS trong nhà có thể lệch vài chục mét (rủi ro chặn nhầm nhân viên thật đang ở văn phòng), và vị trí trên Android có thể giả mạo qua ứng dụng giả lập khi bật Tuỳ chọn nhà phát triển (chặn cứng dựa trên tín hiệu không đáng tin cậy vừa gây phiền hà thật vừa không ngăn được người có chủ đích giả mạo). `latitude`/`longitude` gửi kèm multipart cùng ảnh, HOÀN TOÀN TUỲ CHỌN — thiếu quyền vị trí/từ chối cấp quyền không chặn check-in, chỉ khiến cờ lưu `null` (khác `false`) nghĩa là "không có dữ liệu để đánh giá". Cột mới trên `Attendance`: `checkInLatitude/Longitude/IsOnSite`, `checkOutLatitude/Longitude/IsOnSite` (đều nullable). Hàm thuần `haversineDistanceMeters()` (`geo-distance.util.ts`, có unit test riêng) tính khoảng cách, tách khỏi tầng DB/HTTP để test độc lập, mirror `task-status.util.ts`. Áp dụng cho CẢ web (`CheckInCamera.tsx` gọi `navigator.geolocation` song song với xin quyền camera) LẪN `ecap-mobile` (gói `geolocator`, quyền `ACCESS_FINE_LOCATION`) — cố ý làm cả 2 client cùng lúc, nếu chỉ mobile có cờ này thì ai cũng có thể né bằng cách luôn chấm công qua web. Frontend: `AttendancePage.tsx` thêm badge nhỏ "Tại văn phòng"/"Ngoài văn phòng" ở mục "Hôm nay" và bảng lịch sử cá nhân, cộng thêm 1 bảng MỚI "Chấm công toàn tổ chức" (Manager/Org Admin, `PERMISSIONS.ATTENDANCE_VIEW`, endpoint `GET /attendance` — trước đó tồn tại ở backend nhưng CHƯA từng được gọi ở frontend, phát hiện khi làm tính năng này) hiển thị tên nhân viên (join qua `useUserNameMap()` có sẵn) kèm badge cùng loại, cho phép Manager thực sự thực hiện được việc "đối chiếu" mà thiết kế cờ mềm này giả định.
- **Lỗi thật phát hiện SỚM nhờ bài học từ CRM-lite (§16):** áp dụng ngay quy ước "mọi cột nullable kiểu chuỗi phải khai báo `type` tường minh" khi viết `Attendance`/`LeaveRequest` — không lặp lại lỗi `DataTypeNotSupportedError` đã gặp ở `Customer` entity, cả 2 entity mới khởi động healthy ngay từ lần build đầu tiên.
- **Xác minh trực tiếp trên hệ thống thật (05/08/2026):** build+test toàn workspace sạch (8 test mới cho `hrm-service`: 3 cho `toGmt7DateString`, 5 cho `allowed-photo-mime-types`), `typecheck`/`lint` sạch. Rebuild toàn bộ stack — tất cả container healthy ngay từ lần build đầu (không có lỗi khởi động), Prometheus xác nhận 10/10 target `up` (thêm `hrm-service`). Luồng thật qua Gateway (ảnh JPEG thật, không phải file giả): check-in thành công → ảnh lưu đúng object key trong MinIO (xác nhận qua `mc ls` trực tiếp) → thử check-in lần 2 cùng ngày bị từ chối `400` đúng thông báo; lấy presigned URL xem ảnh → tải thành công (`200`, đúng `Content-Type: image/jpeg`); check-out thành công, thử check-out lần 2 bị từ chối; tạo 1 yêu cầu nghỉ phép → xuất hiện đúng trong danh sách "chờ duyệt" → duyệt thành công (`approverId`/`decidedAt` được gán) → thử quyết định lại bị từ chối `400`; xác nhận Notification Service tạo đúng 1 thông báo "Yêu cầu nghỉ phép đã được duyệt" qua toàn bộ pipeline Outbox → Kafka (`hrm.events`) → consumer. Thử tải lên 1 file giả mạo Content-Type `image/jpeg` (nội dung thật là văn bản thuần) → bị từ chối `400` đúng bởi kiểm tra magic-byte, xác nhận guardrail bảo mật hoạt động đúng. Tổ chức demo (được tạo trước khi permission HRM tồn tại) cần cấp thủ công `attendance:*`/`leave_request:*` cho Org Admin qua `PATCH /roles/:id/permissions` — cùng hành vi đã biết trước như CRM-lite (§16), không phải lỗi.

## 18. Đa ngôn ngữ (i18n): Việt/Anh *(bổ sung 20-21/08/2026)*

Toàn bộ giao diện `apps/web` (~101 file) và toàn bộ thông báo lỗi nghiệp vụ/validate của backend nay hỗ trợ 2 ngôn ngữ: Tiếng Việt (mặc định) và English. Tiếng Nhật từng có nhưng đã gỡ vì khách hàng mục tiêu (doanh nghiệp trong nước) không cần; ngôn ngữ đã lưu trong trình duyệt không còn hỗ trợ thì tự về tiếng Việt. Đây là hạng mục lớn nhất tính tới thời điểm này, chia làm 2 nhánh kiến trúc độc lập (backend mã lỗi + frontend i18next) ghép lại qua đúng 1 điểm nối (`extractErrorMessage`, xem bên dưới).

### 18.1 Backend — mã lỗi máy đọc được, cộng thêm (additive)

Trước đây mọi lỗi nghiệp vụ (`throw new XException('chuỗi tiếng Việt')`) chỉ có `message` tự do bằng tiếng Việt — client không có cách nào dịch sang ngôn ngữ khác ngoài hiện nguyên văn. Trường `error` của `AllExceptionsFilter` không dùng được làm mã: NestJS tự điền thành cụm tiếng Anh cố định theo class exception (vd `'Not Found'` cho CẢ "không tìm thấy người dùng" LẪN "không tìm thấy dự án"), không phân biệt được tình huống nghiệp vụ cụ thể.

- **`ERROR_CODES`** (`packages/common-dto/src/constants/error-codes.constant.ts`) — danh mục 82 mã (SCREAMING_SNAKE_CASE, giá trị chuỗi trùng tên key), nhóm theo domain nghiệp vụ: 6 mã Gateway (xác thực JWT/rate-limit, đi qua `sendErrorResponse` chứ không qua `AllExceptionsFilter`), 57 mã nghiệp vụ (IAM/Project-Task/Document/HRM-lite/CRM-lite/Analytics/Notification), 19 mã validate DTO (khớp 1:1 với 18 loại constraint của `class-validator` mà `vietnameseValidationExceptionFactory` đã xử lý từ 25/07/2026, cộng 1 mã fallback `VALIDATION_INVALID`). Chốt danh mục này 1 lần duy nhất trước khi các batch migrate từng service chạy song song, tránh đặt tên trùng/lệch.
- **96/98 điểm throw dạng object** (`throw new XException({ message, errorCode, errorParams? })`) trên toàn bộ 6 service nghiệp vụ + 6 điểm `sendErrorResponse` ở Gateway đã được gắn `errorCode` tương ứng (2 điểm còn lại là dữ liệu giả trong file `.spec.ts`, không phải mã sản xuất). **Ngoại lệ cố ý duy nhất:** lỗi "permission key không hợp lệ" ở `roles.service.ts` không được gắn mã — ca biên admin/dev hiếm gặp, chấp nhận rơi về hiển thị tiếng Việt qua `defaultValue` (xem 18.2).
- **`vietnameseValidationExceptionFactory`** (`packages/common-guard/src/pipes/vietnamese-validation.pipe.ts`) nay cũng sinh mảng `details: ErrorDetail[]` song song với `message: string[]` đã có — map `CONSTRAINT_ERROR_CODES` (18 entry) dịch tên constraint (`isEmail`, `minLength`...) sang mã; `params.field` luôn là tên property THÔ (không dịch, đúng hành vi cũ); 6 constraint có giới hạn số (`minLength`/`maxLength`/`min`/`max`/`arrayMinSize`/`arrayMaxSize`) có thêm `params.n`.
- **`ErrorResponseDto`/`ErrorDetail`** (`packages/common-dto/src/dto/error-response.dto.ts`) và `AllExceptionsFilter` chỉ đọc/truyền tiếp các trường mới nếu có — không đổi hành vi cũ với bất kỳ response nào chưa được gắn mã (xem §7).

### 18.2 Frontend — react-i18next, tài nguyên JSON tĩnh

- **`apps/web/src/i18n/index.ts`** khởi tạo `i18next` ĐỒNG BỘ bằng JSON import tĩnh (`resolveJsonModule`), KHÔNG dùng `i18next-http-backend` (fetch động) — lý do: `App.tsx` có `<Suspense fallback>` render TRƯỚC khi route nào mount; nếu init bất đồng bộ, đúng màn hình đầu tiên người dùng thấy sẽ nhấp nháy/sai ngôn ngữ. `fallbackLng: 'vi'`.
- **12 namespace** khớp 1:1 với thư mục `features/*` hiện có (`auth`, `dashboard`, `projects`, `documents`, `crm`, `hrm`, `analytics`, `admin`, `notifications`, `profile`) cộng `common` (chuỗi dùng chung: nút bấm, phân trang, modal, tìm kiếm...) và `errors` (khớp `ERROR_CODES`).
- **`LanguageSwitcher.tsx`** (`components/ui/`, dựng trên `Dropdown.tsx` có sẵn) — gắn ở `Topbar.tsx` (mọi trang đã đăng nhập, cạnh chuông thông báo) và `AuthLayout.tsx` (đăng nhập/đăng ký, góc trên-phải). **Lỗi thật phát hiện qua chụp ảnh kiểm tra trực tiếp trên trình duyệt (không chỉ đọc code):** truyền `className="absolute right-4 top-4"` thẳng vào `LanguageSwitcher` khiến lớp CSS đó áp lên nút trigger BÊN TRONG div bọc riêng của `Dropdown` (`relative inline-block`, tự co về kích thước 0 vì con duy nhất đã rời luồng bình thường do `position: absolute`) — nút chọn ngôn ngữ vì vậy trôi ra giữa màn hình đăng nhập thay vì nằm đúng góc trên-phải. Sửa bằng cách bỏ hẳn prop định vị khỏi `LanguageSwitcher`, bọc riêng 1 `<div className="absolute right-4 top-4">` ở `AuthLayout.tsx`.
- **`stores/i18n.store.ts`** — Zustand `persist` (key `ecap-i18n`, cùng quy ước `ecap-<ten>` với `ui.store.ts`/`auth.store.ts`), thêm `onRehydrateStorage` để đồng bộ `document.documentElement.lang`/`document.title`/`i18next.changeLanguage()` cả khi người dùng đổi ngôn ngữ lẫn lúc mở lại app (rehydrate từ `localStorage`).
- **`lib/api-client.ts`, `extractErrorMessage()`** — điểm nghẽn DUY NHẤT của 85 lệnh gọi toast trong toàn bộ `apps/web`, nâng cấp theo thứ tự ưu tiên: có `details[]` → dịch từng phần tử qua `t('errors:'+code, {...params, defaultValue: message[i]})`; có `errorCode` → `t('errors:'+errorCode, {...errorParams, defaultValue: message})`; không có gì mới → giữ nguyên logic cũ. `defaultValue` luôn là chính `message` tiếng Việt gốc từ backend, nên bất kỳ điểm nào CHƯA kịp gắn mã (hoặc bản dịch EN/JA còn thiếu) đều tự rơi về tiếng Việt, không bao giờ hiển thị lỗi hay khoảng trắng.
- **`vi/errors.json` cố tình để trống `{}`, KHÔNG populate:** một mã lỗi có thể được ném từ nhiều điểm trong code với câu chữ tiếng Việt hơi khác nhau (vd nhiều dòng `"Khong tim thay du an"` lặp lại) — nếu gán 1 giá trị "chuẩn" duy nhất vào `vi/errors.json`, i18next sẽ dùng giá trị đó thay vì `defaultValue`, có thể làm lệch đúng 1 vài điểm gọi so với câu chữ gốc tại chỗ đó. Để trống thì `defaultValue` (nguyên văn message của ĐÚNG điểm gọi đó) luôn thắng cho người dùng tiếng Việt — tuyệt đối không đổi hành vi cũ. Chỉ `en/errors.json`/`ja/errors.json` (82 mã, kể cả 19 mã validate) được soạn mới, đối chiếu trực tiếp từng điểm throw thật trên cả 7 service để xác nhận đúng ngữ nghĩa/tham số trước khi dịch, không suy đoán từ tên mã.
- **`lib/utils.ts`** — `formatDate`/`formatDateTime` đổi sang locale động (`Intl.DateTimeFormat`), `formatRelativeTime` chuyển từ tự ghép chuỗi tiếng Việt sang `Intl.RelativeTimeFormat` (đã xác minh trực tiếp bằng Node khớp 100% chuỗi tiếng Việt cũ trước khi thay).
- **Phạm vi cố ý KHÔNG dịch (không phải thiếu sót):** (1) nội dung thông báo (`Notification.payload`, MongoDB) — văn bản do Notification Service sinh sẵn bằng tiếng Việt và lưu nguyên văn tại đúng thời điểm sự kiện xảy ra, không phải chuỗi UI tĩnh dịch được qua i18next, giữ nguyên tiếng Việt bất kể ngôn ngữ giao diện đang chọn; (2) `ecap-mobile` — không nằm trong phạm vi, tiếp tục 100% tiếng Việt như từ đầu, không cần sửa dòng code nào (xem `Doc/ECAP_Mobile.md`).

### 18.3 Xác minh trực tiếp trên hệ thống thật

- Grep xác nhận 96/96 điểm throw sản xuất (loại trừ file `.spec.ts`) đều có `errorCode`, khớp đúng 1 ngoại lệ cố ý đã ghi ở 18.1; 6/6 điểm `sendErrorResponse` ở Gateway cũng vậy.
- Script Node tự viết đối chiếu độc lập (không chỉ tin báo cáo của từng batch dịch) xác nhận cả 12 namespace: `vi`/`en` khớp tuyệt đối tập key ở mọi cấp lồng nhau, mọi biến nội suy `{{...}}` khớp tên ở cả 3 ngôn ngữ — không thiếu/thừa key, không lệch placeholder.
- **Bài học quan trọng nhất của đợt xác minh:** container Docker (`web` + 7 service + Gateway) được build từ Dockerfile (image tĩnh), KHÔNG mount live source — lượt kiểm tra Playwright/chụp ảnh ĐẦU TIÊN chạy trên image build TRƯỚC khi có bất kỳ thay đổi i18n nào (kể cả trước cả đợt sửa 5 báo cáo lỗi ngày 20/08/2026), nên "qua" một cách vô nghĩa. Phải `docker compose build` + `up -d` lại cả 9 image liên quan rồi lặp lại toàn bộ bước xác minh mới thực sự có giá trị — bài học chung cho mọi lần xác minh sau này trên stack Docker của đồ án, không riêng đợt i18n này.
- **Lỗi thật thứ 2 phát hiện qua e2e trên image đã rebuild đúng:** `getByLabel('Mật khẩu')` trong `e2e/tests/helpers.ts`/`auth.spec.ts` trở nên mơ hồ — khớp CẢ ô nhập LẪN nút "Hiện mật khẩu" (tính năng thêm ngày 20/08/2026, xem đoạn dưới) vì Playwright so khớp theo chuỗi con không phân biệt hoa/thường trên toàn bộ accessible name, và "Mật khẩu" là chuỗi con của "Hiện mật khẩu". Sửa bằng `getByRole('textbox', {name: 'Mật khẩu'})` (lọc theo role trước, loại bỏ hoàn toàn nút khỏi tập khớp).
- Chụp ảnh Playwright thật (không phải đọc code suy luận) qua ~13 màn hình đã đăng nhập + đăng nhập/đăng ký, cả EN lẫn JA: toàn bộ chrome giao diện dịch đúng, định dạng ngày/giờ đúng locale (`21/08/2026` so với `2026/08/21`), dữ liệu người dùng (tên dự án, nội dung thông báo) đúng như thiết kế KHÔNG bị dịch.
- Xác minh khả năng tương thích `ecap-mobile`: gọi thật `POST /api/v1/auth/login` sai mật khẩu qua Gateway đã rebuild — response giữ nguyên 100% `statusCode`/`error`/`message`/`timestamp`/`path`, `message` tiếng Việt y hệt bản gốc, chỉ CỘNG THÊM `errorCode: "INVALID_CREDENTIALS"`. Không có thiết bị Android thật để chạy trực tiếp app Flutter tại thời điểm này — đây là xác minh mạnh nhất có thể thực hiện được mà không cần thiết bị thật (đối chiếu đúng hợp đồng JSON mà `ApiClient._toApiException()` phía Dart đọc, xem `Doc/ECAP_Mobile.md` §8).
- `typecheck`/`lint`/`test`/`build` toàn workspace sạch; Playwright e2e 7/7 qua trên image đã rebuild.

## 19. Nhập Excel hàng loạt + Analytics nâng cao (Diagnostic/Anomaly Detection/Recommendation Engine) *(bổ sung 24/09/2026)*

Hai hạng mục độc lập triển khai cùng đợt: (1) nhập nhân viên hàng loạt qua Excel cho trang Quản trị > Thành viên; (2) nâng cấp trang Báo cáo & Phân tích lên 3 tầng phân tích mới (Diagnostic drill-down, Anomaly Detection, Recommendation Engine) — 2 tầng còn lại trong đặc tả gốc (Predictive/Forecasting, What-if Simulation) cùng "Demo Data Scenario Generator" **cố ý chưa làm**, ghi nhận là Tier 4 trong `Upgrade.md`.

### 19.1 Nhập Excel hàng loạt (`apps/web/src/features/admin`)

- **Không đổi backend** — tái dùng nguyên vẹn `POST /users/invite` đã có, gọi tuần tự (không `Promise.all`, tránh dồn request vượt rate-limit Gateway) từng dòng hợp lệ từ frontend, mirror đúng cách `useInviteUser()` gọi cho 1 người.
- **`ImportEmployeesModal.tsx`** (mới) — nút "Nhập từ Excel" cạnh nút "Mời thành viên" trên `MembersPage.tsx`: tải file mẫu `.xlsx` (cột `Họ và tên`/`Email`/`Mật khẩu`/`Phòng ban`/`Vai trò` — đây là HỢP ĐỒNG DỮ LIỆU/schema cột cố định tiếng Việt, không phải văn bản giao diện cần dịch theo ngôn ngữ, đánh dấu `i18n-lint-ignore`) → chọn lại file đã điền → bảng xem trước phân biệt dòng hợp lệ/lỗi (email sai định dạng, thiếu họ tên, mật khẩu <8 ký tự, không khớp tên phòng ban/vai trò) → xác nhận nhập, hiện tiến độ + tổng kết theo từng dòng. Tôn trọng đúng giới hạn RBAC có sẵn: người gọi chỉ có `user:invite` (không có `user:manage`) thì cột "Vai trò" bị bỏ qua, báo rõ trong UI thay vì âm thầm nuốt.
- **Thư viện `xlsx` (SheetJS)** — bản từ npm registry có 2 lỗ hổng HIGH chưa vá (`GHSA-4r6h-8v6p-xvw6` Prototype Pollution, `GHSA-5pgg-2g8v-p4x9` ReDoS, "No fix available"); dùng bản phân phối đã vá trực tiếp từ CDN của SheetJS (`npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`) thay vì bản npm registry.

### 19.2 Layer 2 Diagnostic — drill-down (`apps/analytics-service`, `apps/project-task-service`)

- **`TaskCreatedPayload`** (`packages/common-dto`) bổ sung `dueDate: string | null` — `TasksService.create()` điền từ `task.dueDate` lúc phát `task.created`. **Giới hạn đã biết:** chỉ phản ánh hạn hoàn thành TẠI THỜI ĐIỂM TẠO task, không đồng bộ nếu hạn được đổi sau đó qua `PATCH /tasks/:id` (endpoint này không phát event riêng cho thay đổi field thường).
- **`fact_task_events`** (TimescaleDB) bổ sung cột `due_date TIMESTAMPTZ` — cả `infra/timescale-init/001-init.sql` (schema gốc) lẫn `schema-bootstrap.ts` (tự "chắp" schema cho database dev/staging đang chạy sẵn, mirror đúng cách cột `assignee_id` đã được thêm trước đó) đều cập nhật đồng bộ. `FactWriterService.recordTaskEvent()` ghi thêm cột này (chỉ có giá trị ở dòng `task.created`).
- **`AnalyticsService.getDrillDown(scope, scopeId, range, callerId, callerPermissions)`** — tái dùng chính xác pattern CTE `created_tasks`/`latest_status` của `computeSummary()`, cộng thêm `overdueTasks` (task có `due_date < now()` và chưa DONE) và `topAssignee` (assignee HIỆN TẠI xuất hiện nhiều nhất trong các task chưa xong của phạm vi). Endpoint `GET /analytics/drill-down?scope=department|project&scopeId=&range=`.
  - **Phạm vi truy cập** (mirror `getRecentActivity()`): Org Admin (`user:manage`) xem mọi scope; `scope=department` chỉ Manager đang phụ trách ĐÚNG phòng ban đó mới xem được (qua `listDepartmentIdsManagedBy()`); `scope=project` **giới hạn có chủ đích** chỉ dành cho Org Admin — Analytics Service không có bảng thành viên dự án riêng (database-per-service, chỉ Project-Task Service biết ai thuộc dự án nào) nên không thể xác định "Manager này có thuộc dự án X không" mà không gọi HTTP xuyên service (vi phạm quy ước Kafka-only).
  - **Cập nhật 26/10/2026 (§28.4):** `scope=project` nay mở cho Manager nhưng chỉ đếm Task giao cho người thuộc phòng ban của Manager; `scope=department` chỉ phòng ban của mình.
- **Frontend:** các thanh trong `AiInsightsChart.tsx` (scope=department/project) trở thành clickable (`onDrillDown` prop, tô `cursor: pointer` qua `<Cell>`) — mở `DrillDownPanel.tsx` (Modal có sẵn) hiển thị phễu Tổng công việc → Chưa xong → Quá hạn → Tập trung ở 1 người.

### 19.3 Layer 3 Anomaly Detection — `apps/ml-service` (Python đầu tiên của dự án)

> Trạng thái hiện tại: trang Phân tích không còn nút quét; `ml-service` tự chạy Isolation Forest trong vòng dự báo nền
> và gửi kết quả qua `ml.events` (§36.6). `POST /ml/anomalies` vẫn còn nhưng web không gọi nữa. `postgres-ml` đã gộp
> vào server PostgreSQL chung (§34).

- **Service mới `apps/ml-service`** — FastAPI, Python 3.12, Postgres riêng `postgres-ml`/`ml_db` (cổng nội bộ 8000, đúng quy ước database-per-service). **Service Python đầu tiên** trong 1 repo thuần Node/NestJS — Dockerfile mirror đúng tinh thần multi-stage builder/runner của các service Node (không copy y hệt được vì khác hệ sinh thái gói: `pip install --user` thay vì `npm ci`), healthcheck dùng `python -c "import urllib.request..."` thay vì `curl`/`wget` (image `python:3.12-slim` tối giản, không có sẵn 2 lệnh đó).
- **Tự xây read-model riêng qua Kafka** (`aiokafka`, KHÔNG đọc DB của service khác) — subscribe 3 topic có sẵn (`iam.events`, `project-task.events`, `hrm.events`), ghi vào 4 bảng thô của chính service này: `dim_user`, `dim_department_manager` (mirror 2 bảng cùng tên bên Analytics Service, phục vụ scoping theo phòng ban), `fact_task_events`, `fact_attendance`. Đơn giản hoá có chủ đích so với `KafkaConsumerService` bên Node: KHÔNG xây pipeline DLQ riêng (chỉ log+bỏ qua dữ liệu lỗi, backoff+tự kết nối lại khi mất kết nối Kafka) — service rủi ro/công sức cao nhất đợt này, chấp nhận đánh đổi này cho phiên bản đầu tiên.
- **`POST /ml/anomalies?range=7d|30d|quarter`** (theo yêu cầu bấm nút, không tự động — mirror UX "Tạo tóm tắt báo cáo" đã có) — tổng hợp feature theo từng nhân viên (`completionRate`, `overdueTasks`, `attendanceRate` — tỷ lệ chấm công là XẤP XỈ, chia số ngày có check-in cho số ngày lịch của range, không loại trừ cuối tuần/ngày lễ vì ml-service không có dữ liệu Lịch công ty riêng) từ chính fact table của nó, chuẩn hoá (`StandardScaler`) rồi chạy `IsolationForest`. **Quyết định kỹ thuật quan trọng phát hiện qua viết test:** `contamination='auto'` (ngưỡng cố định trên decision_function, không phải "top N%") được XÁC MINH THỰC TẾ flag tới 25-44% nhân viên trên dữ liệu nhiễu gaussian thuần (không có bất thường rõ rệt nào) — đổi sang `contamination=0.1` (tỷ lệ cố định 10%) để có kết quả dự đoán được/kiểm soát được, đúng mục đích "làm nổi bật một số ít trường hợp đáng chú ý" của 1 dashboard cảnh báo.
- **Phân quyền `ml:view`** (permission mới, `packages/common-dto`) — Org Admin (tự động qua `Object.values(PERMISSIONS)`) và Manager (cấp thủ công, mirror `analytics:view`) được cấp; Employee không có. Bên trong endpoint: Org Admin xem toàn tổ chức, Manager chỉ xem nhân viên thuộc (các) phòng ban mình phụ trách (qua `dim_department_manager`) — 403 nếu không phụ trách phòng ban nào.
- **Gateway:** route `/api/v1/ml` → `services.ml` (`ml-service:8000`), peer route ngang hàng với `/api/v1/analytics` — Gateway không phân biệt ngôn ngữ backend, chỉ proxy HTTP thuần, không phải ngoại lệ của quy ước "database-per-service, không gọi HTTP nội bộ xuyên service" (Gateway→service luôn là proxy chuẩn, không phải service tự gọi service).
- **Frontend:** khối "Phát hiện bất thường" (`AnomalySection.tsx`) mới trên trang Báo cáo & Phân tích, nút bấm theo yêu cầu (không tự gọi) — hiển thị thẻ nhân viên bị gắn cờ (join tên qua `useUserNameMap()` có sẵn) kèm chỉ số lệch nhiều nhất so với trung bình đội nhóm.
- **Kiểm thử:** `pytest` (lần đầu trong repo) — unit test thuần cho `detect_anomalies()`/`_is_valid_envelope()`/`resolve_range()`, cộng test TÍCH HỢP cho `compute_employee_features()` (chạy trên `postgres-ml` thật, không mock chuỗi SQL — phát hiện 1 lỗi thật lúc viết: thiếu ép kiểu `::uuid[]` tường minh khi bind mảng Python vào `ANY(:department_ids)`, psycopg2 suy luận kiểu phần tử là `text` thay vì `uuid`, gây lỗi `operator does not exist: uuid = text` lúc chạy — đã sửa).

### 19.4 Layer 5 Recommendation Engine — mở rộng "Nhận xét AI" (`apps/analytics-service/src/ai-insights`)

> Trạng thái hiện tại: `actionPlan` vẫn được sinh, nhưng trong bản nhận xét chạy nền (§36.6), không qua route
> `POST /analytics/ai-insights` nữa.

- Tận dụng nguyên vẹn pipeline có sẵn (`AiInsightsService`, `callGemini()`/`callGroq()`, nguyên tắc "AI không bao giờ tự tính số liệu") — không xây lại. **`POST /analytics/ai-insights`** (route MỚI, `GET /analytics/ai-insights` cũ giữ nguyên 100% không đổi) nhận thêm `anomalies` (kết quả từ `POST /ml/anomalies` mà FRONTEND đã tự gọi trước đó — Analytics Service không tự gọi HTTP sang ml-service, đúng quy ước database-per-service) để làm giàu prompt, yêu cầu AI bổ sung trường tuỳ chọn `actionPlan` (`action`/`priority`/`reason`/`expectedEffect`/`effort`) cho các insight có liên hệ hợp lý.
- **Cố ý bỏ `userId` khỏi dữ liệu bất thường gửi vào prompt** (`AnomalyInput`, chỉ giữ `metrics`/`topDeviation`) — AI chỉ nhận bối cảnh tổng quan (bao nhiêu trường hợp, lệch chỉ số gì), không tiếp xúc danh tính cụ thể, giữ đúng nguyên tắc AI không xử lý dữ liệu cá nhân chi tiết ngoài mức cần thiết.
- Request kèm `anomalies` không rỗng CHỦ ĐỊNH bỏ qua cache 30 phút (cả đọc lẫn ghi) — đây là đường gọi "làm giàu" theo yêu cầu ngay sau 1 lần quét Anomaly Detection mới, không nên trả về/ghi đè 1 kết quả đã cache từ lần gọi không có bối cảnh bất thường.
- `parseInsightsJson()` lọc riêng `actionPlan` (không hợp lệ → `null`, không huỷ hoại cả insight nếu các trường còn lại severity/headline/detail vẫn hợp lệ) — mirror đúng nguyên tắc "lọc từng phần tử không hợp lệ, không ném lỗi cả mảng" đã có.
- **Frontend:** `AiInsightCard.tsx` thêm khối "Kế hoạch hành động" (badge mức ưu tiên cao/vừa/thấp) hiển thị dưới khối gợi ý cũ, chỉ xuất hiện khi `actionPlan !== null`.

### 19.5 Xác minh trực tiếp trên hệ thống thật

- `typecheck`/`lint`/`lint:i18n-strings` sạch toàn workspace (bao gồm `apps/ml-service` build qua Docker, không nằm trong `npm run typecheck`); `npm run test` 11/11 test suite Node pass (không hồi quy); `pytest` 18/18 pass trong container `ml-service` (kết nối `postgres-ml` thật).
- Rebuild + redeploy `analytics-service`/`project-task-service`/`gateway`/`iam-service`/`web`/`ml-service` (mới) + `postgres-ml` (mới) — toàn bộ container healthy, Kafka consumer của `ml-service` join group thành công (`ml-service-group`, 3 topic).
- Playwright e2e thật qua Gateway (không dừng ở đọc code): nhập 1 file Excel mẫu (1 dòng hợp lệ + 1 dòng lỗi thiếu họ tên) → xem trước đúng số dòng hợp lệ/lỗi → nhập thành công, nhân viên mới xuất hiện thật trong danh sách; tạo "Nhận xét AI" thật (gọi Gemini thật) → bấm vào 1 thanh biểu đồ → panel drill-down hiện đúng số liệu thật từ `GET /analytics/drill-down`; `POST /ml/anomalies` với dữ liệu demo thật trả về đúng cấu trúc JSON, không lỗi/timeout; `POST /analytics/ai-insights` kèm 1 trường hợp bất thường tự tạo trả về đúng hợp đồng `actionPlan` (null hoặc object đủ 5 trường); Employee bị từ chối `403` khi gọi `POST /ml/anomalies` (không bị hiểu nhầm thành "quét xong, không thấy gì").
- **Giới hạn đã biết, cần thao tác thủ công 1 lần:** tổ chức demo được tạo trước khi permission `ml:view` tồn tại nên vai trò Org Admin của tổ chức đó không tự có quyền này (cùng hành vi đã biết như CRM-lite/HRM-lite, §16/§17) — nhưng khác 2 đợt trước, **không thể** cấp qua `PATCH /roles/:id/permissions` như thường lệ: 1 guard bảo mật bổ sung sau đó (22/09/2026, chặn tự nâng quyền — so sánh theo TÊN vai trò) chặn chính người đang giữ vai trò Org Admin tự sửa quyền của vai trò đó, kể cả tạo thêm 1 tài khoản Org Admin khác (vẫn cùng 1 role, cùng bị chặn) — do tổ chức demo chỉ có đúng 3 vai trò mặc định và không có endpoint tạo vai trò mới. ~~Org Admin của tổ chức demo cần tự bật quyền "Phát hiện bất thường" cho vai trò Org Admin qua trang Vai trò & Phân quyền~~ **Cập nhật 25/09/2026: hoá ra không thể tự làm được qua UI (guard chặn đúng như mô tả ở trên, không có lối thoát cho tổ chức chỉ có 1 Org Admin) — đã giải quyết triệt để bằng endpoint Super Admin mới, xem §19.6.**

### 19.6 Khắc phục sau phản hồi trực tiếp trên hệ thống thật *(bổ sung 25/09/2026)*

Sau khi triển khai §19.1-§19.5, người dùng phản hồi 2 vấn đề khi xem trực tiếp trên tổ chức demo: (1) dữ liệu rác do E2E test tạo ra ("Thanh viên E2E ...", "NV Excel ...") vẫn tích luỹ và hiển thị trong Quản trị > Thành viên/Chấm công; (2) không thấy tính năng Anomaly Detection/Recommendation Engine ở đâu cả. Điều tra ra 4 nguyên nhân độc lập, đã sửa cả 4:

- **"Hoạt động gần đây" hiểu nhầm là tài khoản Admin bị vô hiệu hoá:** `RecentActivityFeed.tsx` luôn hiển thị tên theo `actorId` (người THỰC HIỆN hành động), nhưng 4 khoá dịch (`iam_user_deactivated`/`task_assigned`/`leave_request_approved`/`leave_request_rejected`, `dashboard.json`) lại viết ở thể bị động ("đã bị vô hiệu hoá tài khoản"/"đã được giao một công việc"...) — khiến dòng hoạt động đọc NGƯỢC nghĩa (vd Admin vô hiệu hoá 1 tài khoản E2E rác thì hiển thị y hệt như chính Admin bị vô hiệu hoá). Sửa cả 4 khoá sang thể chủ động ở 3 ngôn ngữ (vi/en/ja) — không đổi field nào ở backend.
- **Gốc rễ thật của dữ liệu rác — E2E test chạy thẳng vào tổ chức demo:** `e2e/playwright.config.ts` trỏ `baseURL` mặc định vào `http://localhost` (đúng), nhưng `e2e/tests/helpers.ts` lại đăng nhập bằng CHÍNH tài khoản Org Admin demo (`admin@demo-sme.vn`) — mọi dữ liệu test tạo ra ghi thẳng vào tổ chức người dùng đang xem/trình bày, tích luỹ qua rất nhiều lần chạy trong suốt phiên làm việc. Fix triệt để: `scripts/seed.js` nhận override qua biến môi trường (`SEED_ORG_NAME`/`SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`, mặc định giữ nguyên hành vi cũ khi không đặt); `scripts/seed-e2e.js` (mới, wrapper spawn tiến trình con — tránh khác cú pháp biến môi trường giữa PowerShell/bash, không cần thêm dependency) seed 1 tổ chức HOÀN TOÀN RIÊNG "E2E Test Org"; `e2e/tests/helpers.ts` đổi sang đăng nhập tổ chức này. Từ nay E2E không bao giờ chạm vào tổ chức demo nữa.
- **Không có lối thoát hợp lệ cấp quyền `ml:view` cho tổ chức chỉ có 1 Org Admin (đã ghi nhận là giới hạn ở §19.5):** thay vì làm yếu guard chặn tự nâng quyền (rủi ro bảo mật thật, đã được thêm có chủ đích 22/09/2026), tận dụng cơ chế Super Admin có sẵn (`apps/iam-service/src/platform-admin`, tài khoản nền tảng KHÔNG giữ vai trò nào trong bất kỳ tổ chức nghiệp vụ nào) — thêm route `PATCH /platform-admin/organizations/:id/roles/:roleId/permissions` (`@RequireSuperAdmin()`), gọi lại NGUYÊN VẸN `RolesService.updateRolePermissions()` với `callerRoleNames=[]` (đúng bản chất Super Admin, không phải bỏ qua/nhân bản logic) — guard tự nâng quyền tự nhiên không kích hoạt vì Super Admin không giữ vai trò nào để so khớp. Đã dùng route này cấp `ml:view` cho vai trò Org Admin của tổ chức demo thành công.
- **`User` là entity duy nhất trong dự án không có API xoá cứng** (chỉ deactivate/reactivate) — dữ liệu rác đã vô hiệu hoá vẫn hiển thị vĩnh viễn trong Quản trị > Thành viên/Chấm công (2 màn hình này đọc danh sách người dùng trực tiếp, không lọc `isActive`). Bổ sung `DELETE /users/:id` (`UsersService.remove()`) — CHỈ cho phép khi tài khoản đã bị vô hiệu hoá trước (rào an toàn ở tầng service cho 1 thao tác không thể hoàn tác), hard delete đúng quy ước "mọi thao tác xoá đều là hard delete" đã áp dụng cho Customer/Deal/Task/Project/Document. An toàn FK đã xác minh trực tiếp trên schema Postgres đang chạy: `refresh_tokens`/`password_reset_tokens`/`user_roles` đều `ON DELETE CASCADE` theo `user_id`. Các service khác (hrm/document/project-task/analytics/ml-service) không giữ bản sao `User` nào (chỉ lưu `userId` dạng UUID thô, đúng quy ước database-per-service) nên xoá ở đây không làm gãy dữ liệu nơi khác — các màn hình đó đơn giản không resolve được tên nữa. Frontend: `MembersPage.tsx` thêm mục "Xoá vĩnh viễn" trong menu thao tác (chỉ hiện khi tài khoản đã vô hiệu hoá), có `ConfirmDialog` riêng cảnh báo không thể hoàn tác.
- **Dọn dữ liệu rác thực tế:** đã xoá 5 khách hàng CRM và 17 tài khoản nhân viên do E2E test tạo ra tích luỹ trong tổ chức demo trước khi có fix cách ly ở trên — tổ chức demo hiện chỉ còn đúng roster nhân viên thật do `scripts/seed.js` tạo (tên tiếng Việt thật, không phải placeholder).
- **Tham khảo `Data/Models`/`Data samples`** (đặc tả gốc) để đối chiếu lựa chọn kỹ thuật đã chọn: bộ dữ liệu tham khảo `End-to-End-HR-Analytics-with-PostgreSQL` (1.000 nhân viên tổng hợp, tỷ lệ nghỉ việc thực tế 11.4%) xác nhận `contamination=0.1` (§19.3) đặt ở mức hợp lý so với tỷ lệ "bất thường/rủi ro" thường gặp trong dữ liệu HR thật, không cần điều chỉnh thêm. Không phát sinh thay đổi kiến trúc mới từ `Data/Models` (LightGBM/neuralforecast/SDV) — các lựa chọn "thống kê nhẹ, không dùng deep learning cho dữ liệu demo nhỏ" đã chốt trước đó (Tier 4, `Upgrade.md`) vẫn đúng.

## 20. Nhắn tin nội bộ (Messaging) *(bổ sung 28/09/2026)*

Tính năng nhắn tin 1:1 và nhóm/kênh giữa các thành viên cùng tổ chức — mục từng được nêu ngày
17/09/2026 (1 trong 7 yêu cầu cùng lúc) nhưng khi đó chỉ tư vấn bằng lời, chưa đặc tả hay lập
trình gì (`RevisionHistory.md` §17/09/2026). Đây là lần đầu tiên tính năng này thực sự tồn tại.

### 20.1 Kiến trúc & mô hình dữ liệu

Service mới `apps/messaging-service` (NestJS, Postgres riêng `postgres-messaging`, `synchronize:
true` giống mọi service khác) — mirror đúng scaffold `apps/crm-service`. 3 entity: `Conversation`
(`organizationId`, `type: DIRECT|GROUP`, `name` nullable — bắt buộc khi GROUP, `createdBy`),
`ConversationParticipant` (`conversationId`, `userId`, `joinedAt`, `lastReadAt` — nguồn tính số
tin chưa đọc), `Message` (`conversationId`, `senderId`, `body`, `deletedAt` nullable — tự thu hồi
tin của chính mình).

**2 quyết định kiến trúc cố ý khác với mọi service khác:**
- **Không dùng Kafka/Outbox.** Mọi service khác trong dự án phát sự kiện vì có service khác cần
  tiêu thụ (Task/Document/User có nhiều consumer) — nhắn tin nội bộ không có consumer nào khác,
  nên không có `outbox_events`, không đăng ký `KafkaModule`.
- **Không xây bảng `dim_user` cục bộ.** Chỉ lưu `userId` dạng chuỗi thô ở mọi nơi (senderId,
  participant, createdBy); tên hiển thị được tra cứu phía client (web: hook người dùng đã dùng
  chung `useUserNameMap()`-kiểu; mobile: `UserDirectory` mới, 1 lần gọi `GET /users` mỗi phiên).
  Quyết định này rút kinh nghiệm trực tiếp từ đợt dọn dữ liệu ma (`USER_DELETED`, §19.6 và
  `RevisionHistory.md` mục "25/09/2026") — thêm 1 nơi cache identity là thêm 1 nơi có thể lệch dữ
  liệu khi user bị xoá; người dùng đã bị xoá vĩnh viễn hiển thị "Người dùng đã bị xoá" thay vì
  UUID thô.

### 20.2 API & quyền hạn

`POST /conversations` (tạo 1:1 — dedup, tái sử dụng cuộc trò chuyện DIRECT đã có giữa đúng 2 người
thay vì tạo trùng; hoặc GROUP — bắt buộc `name`), `GET /conversations` (danh sách kèm tin cuối +
số chưa đọc, sắp xếp theo hoạt động gần nhất), `GET /conversations/:id/messages` (phân trang theo
con trỏ `beforeMessageId`), `POST /conversations/:id/messages`, `PATCH /conversations/:id/read`,
`PATCH /conversations/:id/participants` (chỉ GROUP — người tạo HOẶC người giữ
`message:manage_group` mới được thêm/xoá thành viên), `DELETE
/conversations/:id/messages/:messageId` (thu hồi tin của chính mình — bổ sung ngoài đặc tả gốc vì
mô hình dữ liệu cần 1 đường ghi cho cột `deletedAt`).

3 permission mới (`packages/common-dto`): `message:view`/`message:send` (cả 3 vai trò — tính năng
ngang hàng, không phải quản trị), `message:manage_group` (chỉ Org Admin/Manager).

### 20.3 Thời gian thực

`MessagingGateway` mirror đúng `notifications.gateway.ts`: xác thực JWT thủ công lúc handshake,
kiểm tra danh sách tài khoản bị thu hồi (§34.2). Mỗi client join phòng `user:<id>`; join thêm
`conversation:<id>` khi mở đúng cửa sổ chat đó (`joinConversation`/`leaveConversation`, có kiểm
tra là thành viên thật trước khi cho join). Gửi tin → phát `message:new` tới cả 2 loại phòng trên
(không theo dõi trạng thái "đang mở hay không", đơn giản hơn — client tự khử trùng lặp theo id).
Route Gateway mới `/ws/messaging` → `/socket.io`, mirror y hệt `/ws/notifications`.

### 20.4 Frontend

**Web** (`apps/web/src/features/messaging`): trang 2 cột (danh sách hội thoại + khung chat), modal
tạo mới (tab 1:1 / Nhóm), badge số tin chưa đọc trên mục điều hướng mới "Nhắn tin" (hiện cho mọi
vai trò đã đăng nhập, không cần permission riêng để NHÌN THẤY mục menu — permission chỉ chặn hành
động). **Mobile** (`ecap-mobile`): tab thứ 7 "Nhắn tin" — phụ thuộc real-time đầu tiên của app này
(`socket_io_client`, mọi tính năng trước đó dùng polling). Quản lý thành viên nhóm (`PATCH
.../participants`) cố ý CHƯA có UI trên mobile — để lại cho web, đúng tinh thần "màn hình lớn cho
thao tác quản trị" đã áp dụng cho duyệt/từ chối nghỉ phép (`Doc/ECAP_Mobile.md` §2).

### 20.5 Xác minh trực tiếp trên hệ thống thật

`typecheck`/`lint`/`lint:i18n-strings`/`test` sạch toàn workspace (bao gồm `apps/messaging-service`
mới, 43/43 test). Rebuild + redeploy `messaging-service`/`gateway`/`web`. Kiểm thử sống qua Gateway
thật (2 tài khoản thật, không chỉ đọc code): tạo hội thoại 1:1 → dedup đúng khi tạo lại lần 2 giữa
đúng 2 người đó → gửi tin → người nhận thấy đúng `unreadCount`/`lastMessage` → đánh dấu đã đọc →
`unreadCount` về 0; tạo nhóm 3 người → gửi tin → thành viên không phải người tạo và không giữ
`message:manage_group` bị từ chối `403` khi cố sửa danh sách thành viên (đúng luật uỷ quyền).

**2 phát hiện thật trong lúc xác minh, đã sửa/ghi nhận:**
- **Thiếu `createdBy` trong response `GET /conversations`** — cần trường này ở frontend để biết ai
  được phép quản lý 1 nhóm mà không phải gọi thêm request. Bổ sung vào
  `ConversationsService.findAllForUser()` (đã có sẵn trên entity, chỉ là bị bỏ sót khi định hình
  response).
- **Permission mới không tự "vá ngược" vào vai trò tổ chức đã seed từ trước** — đúng lớp giới hạn
  đã ghi nhận nhiều lần (`ml:view` §19.5, CRM-lite/HRM-lite §16/§17): tổ chức demo đăng ký trước
  khi `message:*` tồn tại nên Org Admin/Manager/Employee của tổ chức đó không tự có quyền này.
  Khác các lần trước, lần này còn phát hiện thêm 1 bước bắt buộc dễ bỏ sót: `iam-service` — nơi
  seed bảng `permissions` toàn cục lúc khởi động — phải được REBUILD lại (không chỉ service sở
  hữu tính năng mới) trước khi `PATCH /roles/:id/permissions` chấp nhận các key mới, nếu không sẽ
  báo "Permission key khong hop le" dù enum dùng chung đã đúng. Đã cấp quyền cho cả 3 vai trò của
  tổ chức demo (Org Admin qua endpoint Super Admin, do guard chống tự-nâng-quyền §19.5/§22-09).

**1 điều tra không phải lỗi hệ thống, ghi lại cho rõ:** trong lúc gọi thử `POST
/conversations`/`POST /customers` qua PowerShell (`Invoke-RestMethod`), một số request báo nhầm
"thiếu internal shared-secret" dù Gateway luôn đính kèm header này. Xác nhận qua so sánh trực tiếp
(gọi thẳng `messaging-service` bỏ qua Gateway, và gọi lại bằng `curl.exe`) đây KHÔNG phải lỗi ở
Gateway/service — do hành vi `Expect: 100-continue` mặc định của .NET HTTP client khi POST kèm
JSON body, không liên quan tới trình duyệt/Dio (mobile) hay `curl`. Không cần sửa code.

## 21. Tái cấu trúc điều hướng, gộp Lịch công ty, phát hiện nghỉ phép qua chat, khắc phục ERR_EMPTY_RESPONSE *(bổ sung 03/10/2026)*

Một đợt cập nhật lớn theo yêu cầu trực tiếp, chia 6 hạng mục độc lập, triển khai song song bằng
6 agent (web nav/routing, backend HRM, frontend HRM, thông báo, phát hiện nghỉ phép qua chat ở
web và ở mobile) cộng 1 việc nhỏ (Gateway) tự thực hiện trực tiếp.

### 21.1 Điều hướng — gộp Dự án/Tài liệu/Khách hàng vào "Trang chủ"

Sidebar chính (`apps/web/src/components/layout/Sidebar.tsx`) nay LUÔN ở dạng icon thu gọn
(`w-[68px]`), chỉ mở rộng thành overlay (`absolute`, không đẩy nội dung trang) khi con trỏ
chuột di vào — thay thế hẳn cơ chế thu/phóng thủ công cũ (`useUIStore.sidebarCollapsed`, đã gỡ
bỏ cùng logic tự thu gọn ở breakpoint tablet, nay dư thừa vì sidebar luôn thu gọn mặc định).
Mục "Trang chủ" (route gốc `/dashboard`) khi đang active (bất kỳ route nào trong nhóm
`/dashboard`/`/projects`/`/documents`/`/customers`) hiện thêm 1 sidebar phụ cố định
(`SecondarySidebar.tsx`, không phải flyout) liệt kê 4 mục: Tổng quan/Dự án và công việc/Tài
liệu/Khách hàng — các route giữ nguyên hoàn toàn, đây thuần tuý là thay đổi cách trình bày điều
hướng. Thứ tự điều hướng chính mới: Trang chủ → Chấm công → Nghỉ phép → Nhắn tin → Báo cáo &
Phân tích → Quản trị.

### 21.2 Xoá trang Thông báo riêng, gộp hết vào dropdown chuông

Dropdown chuông thông báo (`NotificationBell.tsx`) nay là giao diện thông báo DUY NHẤT: hiện
toàn bộ thông báo (không chỉ 6 cái chưa đọc), phân trang bằng nút "Tải thêm", bấm vào 1 thông
báo đánh dấu đã đọc ngay (cập nhật số đếm huy hiệu qua 1 query đếm riêng) và điều hướng bằng
`react-router-dom`'s `navigate()` (trước đây dùng `window.location.href`, gây tải lại cả trang
không cần thiết) nếu có link đính kèm, hoặc mở rộng ngay tại chỗ để xem toàn văn nếu không có
link. Trang `/notifications` cũ đã xoá hẳn. Cố ý bỏ qua: bộ lọc theo loại thông báo và nhãn phạm
vi hiển thị ("Toàn tổ chức"/"Của bạn"...) — giữ dropdown gọn, có thể bổ sung lại sau nếu cần.

### 21.3 Lịch công ty gộp vào Nghỉ phép (tỷ lệ 60:40), đổi hẳn mô hình phân quyền

Trang Nghỉ phép (`LeaveRequestsPage.tsx`) nay chia 2 cột: lịch công ty (`CompanyCalendar.tsx`,
chuyển từ `features/admin/` sang `features/hrm/`) chiếm 60% bên trái, 3 khối cũ (số dư phép/chờ
duyệt/yêu cầu của tôi) xếp chồng ở 40% bên phải. Trang `/admin/calendar` + tab "Lịch công ty" ở
Quản trị đã gỡ bỏ hoàn toàn.

Mô hình phân quyền cũ (chỉ Org Admin được CRUD, qua `CALENDAR_MANAGE`) đổi hẳn: **mọi thành viên
xem được lịch và tự tạo được sự kiện (`type: EVENT`)**; tạo sự kiện **ngày lễ chính thức**
(`type: HOLIDAY` — loại ảnh hưởng thật tới chấm công, xem `findHolidayForDate()` ở §17) vẫn chỉ
dành cho Org Admin/Manager (`CALENDAR_MANAGE` nay thêm cho cả Manager, trước đây chỉ Org Admin).
Sửa/xoá 1 sự kiện được phép khi: bạn là người tạo, HOẶC bạn giữ `CALENDAR_MANAGE` và **cấp bậc**
của bạn cao hơn cấp bậc của người tạo tại thời điểm họ tạo (snapshot `createdByRank` lưu ngay
trên bản ghi, 1=Employee/2=Manager/3=Org Admin — suy ra từ chính bộ quyền của người gọi lúc tạo,
KHÔNG so khớp theo tên vai trò, đúng bài học đã rút ra 17/09/2026). Riêng loại HOLIDAY: giữ
`CALENDAR_MANAGE` là đủ để sửa/xoá bất kỳ ngày lễ nào, không cần so cấp bậc (vì chỉ Org
Admin/Manager mới tạo được loại này ngay từ đầu). Kết quả cụ thể: Employee tự sửa/xoá được sự
kiện của chính mình nhưng không đụng được sự kiện của Manager/Org Admin hay bất kỳ ngày lễ nào;
Manager sửa/xoá được sự kiện của Employee và mọi ngày lễ, nhưng không đụng được sự kiện của Org
Admin.

**Xem lịch sử theo từng nhân viên (Chấm công + Nghỉ phép):** 2 trang mới `/attendance/:userId`
và `/leave-requests/:userId` (chỉ Manager/Org Admin, gate bằng `ATTENDANCE_VIEW`/
`LEAVE_REQUEST_VIEW` sẵn có — không phải "Admin" tách biệt, hệ thống chỉ có 3 vai trò như đã làm
rõ 15/09/2026). Backend hoá ra ĐÃ hỗ trợ sẵn tham số `userId` cho cả 2 endpoint danh sách
(`GET /attendance?userId=`, `GET /leave-requests?userId=`) từ trước — chỉ chưa từng được frontend
gọi tới, không cần thêm endpoint mới. Dòng trong bảng "Chấm công toàn tổ chức" nay bấm được để
mở trang chi tiết; trang Nghỉ phép thêm 1 ô tìm-chọn nhân viên cho mục đích tương tự.

### 21.4 Phát hiện nghỉ phép qua chat — gợi ý "Hẹn lịch nghỉ"

Cả `apps/web` (`features/messaging/utils/leaveDetection.ts`) và `ecap-mobile`
(`lib/features/messaging/leave_detection.dart`) cùng triển khai một bộ quy tắc nhận diện ngày/giờ
tiếng Việt bằng biểu thức chính quy thuần (không dùng mô hình học máy — phạm vi đã thống nhất là
"fuzzy" theo nghĩa bao phủ nhiều cách diễn đạt, không phải NLP thật): ngày tuyệt đối (dd/mm[/yyyy],
"ngày X tháng Y"), ngày tương đối (hôm nay/mai/mốt/kia), thứ trong tuần (kèm "tuần này/sau"), mốc
tương đối ("N ngày/tuần nữa"), và giờ/khoảng thời gian (Xh, X giờ, X:YY, X tiếng, X phút — khớp
thì mặc định ngày là hôm nay). Khi khớp bất kỳ mẫu nào trong CHÍNH tin nhắn của người dùng đang
đăng nhập (không bao giờ hiện cho tin của người khác, kể cả trong nhóm — tránh tạo nhầm đơn nghỉ
dưới tên người khác), hiện 1 chip nhỏ "Hẹn lịch nghỉ" ngay dưới tin nhắn; bấm vào mở form rút gọn
(ngày đã điền sẵn theo mẫu nhận diện được, lý do điền sẵn nguyên văn tin nhắn) gọi thẳng API tạo
đơn nghỉ phép sẵn có (`POST /leave-requests`) — đơn vẫn đi qua đúng quy trình duyệt bình thường
và xuất hiện trong lịch sử như mọi đơn khác. Sau khi gửi thành công, chip đổi trạng thái (chỉ
trong phiên hiện tại) để tránh gửi trùng do bấm nhầm lần 2.

### 21.5 Khắc phục `ERR_EMPTY_RESPONSE` sau khi chạy rảnh rỗi một thời gian

Gốc rễ: Gateway và mọi service phía sau đều dùng `http.Server` mặc định của Node
(`keepAliveTimeout` ~5 giây), trong khi trình duyệt giữ kết nối HTTP keep-alive trong pool lâu
hơn nhiều — sau một khoảng rảnh rỗi, trình duyệt tái sử dụng một socket mà phía server đã âm
thầm đóng, nhận về response rỗng. Thay vì tinh chỉnh `keepAliveTimeout`/`headersTimeout` cho
khớp nhau (dễ lệch lại nếu một bên đổi sau này), **tắt hẳn HTTP keep-alive**: Gateway ép header
`Connection: close` lên MỌI response — cả response từ route Nest thật (`/health`/`/metrics`,
đặt middleware ngay trong `main.ts`) lẫn response proxy qua `http-proxy-middleware` (ghi đè
`proxyRes.headers.connection` trong `rest-proxy.factory.ts`) — buộc trình duyệt luôn mở kết nối
mới cho mỗi request, loại bỏ hẳn lớp lỗi này. Chi phí (mở lại TCP mỗi request) không đáng kể ở
quy mô demo/dev của đồ án. Xác minh trực tiếp: `curl -i` qua Gateway cho cả route thật lẫn route
proxy đều trả về `Connection: close`.

### 21.6 Xác minh trực tiếp trên hệ thống thật

`typecheck`/`lint`/`lint:i18n-strings`/`test` sạch toàn workspace sau khi gộp cả 6 nhánh song
song (bao gồm 34 test mới ở `apps/web` cho `leaveDetection.ts`, 14 test mới ở `hrm-service` cho
ma trận phân quyền lịch, 14 test mới ở `ecap-mobile` cho `leave_detection.dart`). Rebuild +
redeploy `web`/`gateway`/`hrm-service`/`iam-service`. Kiểm thử sống qua Gateway thật: Employee
xem được lịch + tự tạo EVENT nhưng bị từ chối `403` khi tạo HOLIDAY; Manager tạo HOLIDAY thành
công, xoá được EVENT của Employee, Employee bị từ chối `403` khi xoá HOLIDAY của Manager; Manager
tra cứu lịch sử nghỉ phép của 1 nhân viên cụ thể thành công, Employee bị từ chối khi tự ý tra
cứu người khác. Đã cấp quyền `calendar:manage` cho vai trò Manager của tổ chức demo (giống tiền
lệ `ml:view`/`message:*` trước đó — quyền mới không tự "vá ngược" vào vai trò đã seed sẵn). Dọn
sạch toàn bộ dữ liệu thử nghiệm (sự kiện lịch, đơn nghỉ) tạo ra trong lúc kiểm thử trước khi kết
thúc.

## 22. Inventory Service — Danh mục sản phẩm, Kho, gán giao dịch khách hàng cho phân tích xu hướng thị trường *(bổ sung 16/10/2026)*

Hạng mục mở rộng theo yêu cầu trực tiếp: bổ sung "Danh mục sản phẩm" và "Kho" còn thiếu, đồng thời
gán được mặt hàng cho từng khách hàng để làm nguồn dữ liệu cho phân tích xu hướng thị trường —
điểm khác biệt cốt lõi so với CRM-lite (§16)/HRM-lite (§17): tính năng này không chỉ là CRUD, mà
còn **chủ động nối vào pipeline Event-Driven sẵn có để nuôi Analytics Service**, mirror kiến trúc
`apps/crm-service`/`apps/hrm-service` (Outbox Pattern, RBAC, database-per-service) nhưng mở rộng
thêm 1 tầng tiêu thụ sự kiện hoàn toàn mới. Triển khai song song bằng 1 agent viết toàn bộ backend
+ hạ tầng (tự thực hiện trực tiếp, không qua agent — cần nhất quán cao giữa nhiều file), sau đó 3
agent song song cho phần phụ thuộc vào hợp đồng API đã chốt: giao diện lõi (danh mục/sản phẩm/kho),
tích hợp vào các trang có sẵn (CRM/Analytics/Dashboard), và nguồn ảnh sản phẩm + script seed dữ
liệu demo.

### 22.1 Service mới `apps/inventory-service` (cổng nội bộ 3010, Postgres riêng `postgres-inventory`, bucket MinIO riêng `inventory-products`)

6 entity chính:
- `ProductCategory` — danh mục sản phẩm (tên, mô tả). `GET /product-categories` trả kèm
  `productCount` tính gộp qua `GROUP BY category_id` (mirror `CustomerListItem.openDealCount`).
- `Product` — mặt hàng (tên, `sku` DUY NHẤT trong phạm vi 1 tổ chức — không phải toàn hệ thống,
  `@Unique(['organizationId', 'sku'])`, đơn giá, `imageObjectKey` trỏ vào bucket MinIO riêng).
  `categoryId` có FK `onDelete: 'RESTRICT'` — không xoá được danh mục còn sản phẩm (kiểm tra ở
  tầng service trước, trả 409 rõ ràng thay vì để Postgres ném lỗi FK thô).
- `Warehouse` — kho hàng (tên, địa chỉ).
- `WarehouseStock` — tồn kho HIỆN TẠI của 1 sản phẩm trong 1 kho — **giá trị dẫn xuất (derived)**,
  không bao giờ được ghi trực tiếp qua API, chỉ thay đổi như HỆ QUẢ của 1 `StockMovement` (xem
  22.2). `@Check('"quantity" >= 0')` là lớp phòng thủ THỨ HAI ở tầng Postgres.
- `StockMovement` — lịch sử biến động kho (nhập/xuất/điều chỉnh) — nguồn SỰ THẬT DUY NHẤT cho tồn
  kho. `quantityDelta` có dấu (âm/dương); `type` (`IN`/`OUT`/`ADJUSTMENT`, enum mới
  `StockMovementType` trong `packages/common-dto`) chỉ là nhãn mô tả/lọc, không tự suy ra dấu —
  ràng buộc dấu kiểm tra riêng: `IN` bắt buộc dương, `OUT` bắt buộc âm, `ADJUSTMENT` cho phép cả 2.
- `CustomerPurchase` — **"gán mặt hàng cho khách hàng"**, nguồn dữ liệu CHÍNH cho phân tích xu
  hướng thị trường (xem 22.3). `customerId` KHÔNG dùng FK (thuộc database riêng của CRM-lite
  Service — microservice không dùng FK xuyên service/DB, mirror `Deal.customerId`).
  `unitPriceAtPurchase` là giá SNAPSHOT tại thời điểm giao dịch (không đọc lại `Product.unitPrice`
  hiện tại có thể đã đổi — đảm bảo báo cáo lịch sử luôn chính xác theo thời gian). `warehouseId`
  TÙY CHỌN: có giá trị nghĩa là giao dịch này THẬT SỰ trừ kho (atomic, cùng transaction với việc
  tạo `CustomerPurchase`); để trống nghĩa là chỉ ghi nhận cho mục đích phân tích xu hướng, không
  đụng vào tồn kho. `productId` có FK `onDelete: 'RESTRICT'` — không xoá được sản phẩm đã có lịch
  sử giao dịch (bảo toàn tính toàn vẹn dữ liệu phân tích xu hướng quá khứ).

### 22.2 Logic kho — chặt chẽ theo yêu cầu, không tồn tại trạng thái tồn kho âm

`StockService.recordMovementInTransaction()` là nơi DUY NHẤT thay đổi `WarehouseStock.quantity`,
dùng CHUNG cho cả endpoint `POST /stock-movements` lẫn luồng "gán giao dịch khách hàng kèm kho"
(§22.1) — mirror CHÍNH XÁC pattern khoá `pessimistic_write` + re-check TRONG transaction của
`DealsService.updateStage()`/`TasksService.updateStatus()` (chống race condition khi 2 request ghi
biến động cho CÙNG 1 cặp kho+sản phẩm đồng thời có thể đẩy tồn kho âm). Một cặp (kho, sản phẩm)
CHƯA TỪNG có biến động nào được "upsert ngầm" về `quantity = 0` qua `INSERT ... ON CONFLICT
(warehouse_id, product_id) DO NOTHING` TRƯỚC KHI khoá+đọc (không thể `SELECT ... FOR UPDATE` trên 1
hàng chưa tồn tại). Xuất kho (`OUT`)/điều chỉnh âm vượt quá tồn kho hiện có bị từ chối `409
STOCK_INSUFFICIENT` với thông báo rõ số lượng đang thiếu, KHÔNG BAO GIỜ cho phép tồn kho âm dù ở
bất kỳ nhánh nào.

Xoá 1 `CustomerPurchase` ĐÃ từng trừ kho (có `warehouseId`) sẽ tự động HOÀN TÁC đúng số lượng đã
trừ (ghi 1 `StockMovement` loại `ADJUSTMENT` +quantity, cùng transaction với việc xoá) — không có
thao tác nào làm "thất thoát" tồn kho mà không để lại bằng chứng biến động tương ứng. Sửa 1
`CustomerPurchase` CỐ Ý chỉ cho phép đổi `note`/`purchasedAt` (quyết định thiết kế: quantity/sản
phẩm/giá/kho là bất biến sau khi tạo — sửa các trường này đòi hỏi logic "đảo ngược biến động kho cũ
+ áp dụng biến động mới" phức tạp/rủi ro hơn nhiều so với lợi ích; giao dịch sai thực sự nên XOÁ và
TẠO LẠI, việc xoá đã tự hoàn tác đúng tồn kho — dùng tinh thần tối giản, ClaudeRule.md mục 8). Tương
tự, xoá 1 kho còn tồn kho (`quantity > 0` ở bất kỳ sản phẩm nào) bị từ chối `409
WAREHOUSE_HAS_STOCK` — phải xuất hết hàng trước.

### 22.3 Tích hợp Analytics Service — nguồn dữ liệu CHÍNH cho phân tích xu hướng thị trường

Đây là điểm khác biệt cốt lõi của tính năng này so với CRM-lite/HRM-lite: sự kiện Kafka mới (topic
`inventory.events`) không chỉ phục vụ audit — `customer_purchase.created` được Analytics Service
tiêu thụ TRỰC TIẾP vào 1 hypertable TimescaleDB mới, biến mỗi giao dịch thành 1 điểm dữ liệu thời
gian thực cho biểu đồ xu hướng.

- **Sự kiện Kafka mới:** `product.created`, `product.deleted`, `customer_purchase.created`,
  `customer_purchase.deleted` (mirror quy ước CREATE/DELETE-only chung của dự án — thao tác sửa
  không phát event). Analytics Service subscribe thêm `KAFKA_TOPICS.INVENTORY` (nâng từ 3 lên 4
  topic lắng nghe — xem `KafkaConsumerService.startConsuming()`).
- **Hypertable mới `fact_product_sales`** (`infra/timescale-init/001-init.sql` +
  `schema-bootstrap.ts` tự-chữa cho môi trường dev/staging đang chạy sẵn, mirror quy ước đã có từ
  §4.1 — 2 nơi PHẢI giữ đồng bộ) — **CHỈ ghi `customer_purchase.created`**, KHÔNG ghi
  `product.created`/`product.deleted` (không hợp schema "fact giao dịch", vẫn được ghi vào
  `fact_user_activity` như mọi event khác) và KHÔNG ghi `customer_purchase.deleted` (xoá 1 giao
  dịch là hoàn tác, không có ý nghĩa "trừ đi" trong tính toán xu hướng ở quy mô đồ án này — khác
  `TASK_DELETED`/`PROJECT_DELETED` của `fact_task_events` vẫn hợp schema "sự kiện vòng đời thực
  thể" nên vẫn được ghi; quyết định tối giản có chủ đích, ClaudeRule.md mục 8).
- **Continuous aggregate mới `daily_product_sales_summary`** — gộp theo ngày (GMT+7) × danh mục ×
  sản phẩm, tính `units_sold`/`revenue` (dùng giá SNAPSHOT đã lưu sẵn trong `fact_product_sales`,
  không JOIN lại bảng `products` của Inventory Service — database-per-service, không có FK xuyên
  service). **Giới hạn đã biết (nhất quán với `daily_task_summary` và 2 continuous aggregate khác
  đã có):** `schema-bootstrap.ts` CHỈ tự-chữa hypertable gốc, KHÔNG tự tạo lại continuous
  aggregate — môi trường dev/staging đang chạy sẵn cần `DROP`/tạo lại thủ công (không có migration
  runner thật trong đồ án này).
- **2 endpoint Analytics mới** (cùng permission `analytics:view` sẵn có, không thêm permission
  riêng): `GET /analytics/product-sales-trend?range=7d|30d` (biểu đồ xu hướng theo ngày — số lượng
  bán + doanh thu, gộp toàn bộ danh mục/sản phẩm) và `GET
  /analytics/top-products?range=7d|30d&limit=1..20` (xếp hạng sản phẩm bán chạy theo doanh thu,
  `productId`/`categoryId` là UUID thô — frontend tự ghép tên qua `GET /products`, mirror cách
  `ProjectProgress.projectId` không resolve tên ở tầng BE).

### 22.4 RBAC

Permission mới (`packages/common-dto/src/enums/permission.enum.ts`): `product:view`/`manage` (gộp
chung Product + ProductCategory — category chỉ là metadata của sản phẩm, không tách CRUD riêng như
Customer/Deal vốn là 2 thực thể nghiệp vụ độc lập), `warehouse:view`/`manage` (mirror độ rộng quyền
`calendar:manage` — 1 quyền "quản lý" duy nhất, không tách CRUD từng hành động), và
`customer_purchase:view`/`create`/`update`/`delete` (mirror CHÍNH XÁC độ rộng quyền Deal: Employee
tự tạo/sửa được giao dịch, Manager+ CRUD toàn bộ). Manager được cấp đủ cả 3 nhóm quyền "manage"
(mirror Project/Customer); Employee chỉ `product:view`/`warehouse:view` (không quản lý danh
mục/kho — thuộc Manager) nhưng tự tạo/sửa được giao dịch khách hàng (không có `delete`, mirror
Deal).

**Giới hạn đã biết (chấp nhận được, ghi lại rõ ràng thay vì âm thầm bỏ qua):** phạm vi xem của
Employee đối với `CustomerPurchase` là "giao dịch TỰ TAY ghi nhận" (`actorUserId`), KHÔNG phải
"khách hàng mình phụ trách" như `Customer.ownerUserId` — vì Inventory Service KHÔNG thể tra cứu
quyền sở hữu Customer xuyên service (Customer thuộc database riêng của CRM-lite, dự án này không có
hạ tầng gọi HTTP nội bộ giữa các service). Đây là phạm vi gần nhất làm ĐÚNG kiến trúc hiện có.

### 22.5 Gateway

Route mới (`services.inventory` → `inventory-service:3010`): `/api/v1/product-categories`,
`/api/v1/products`, `/api/v1/warehouses`, `/api/v1/stock`, `/api/v1/stock-movements`,
`/api/v1/customer-purchases`. Ảnh sản phẩm tải lên qua `POST /products/:id/image` (multipart, tối
đa 5MB, allowlist MIME thu gọn chỉ `image/jpeg`/`image/png`/`image/webp` kèm kiểm tra magic-byte —
sao chép-và-thu-gọn từ `apps/document-service/src/files/allowed-mime-types.ts`, mirror cách
HRM-lite đã làm cho ảnh chấm công §17) dùng timeout Gateway mặc định (30s, không cần
`EXTENDED_PROXY_TIMEOUT_MS` như route tài liệu/ML — ảnh sản phẩm nhỏ hơn nhiều so với file tài liệu).

### 22.6 Frontend (`apps/web/src/features/inventory`)

- **`ProductsPage.tsx`** ("Danh mục sản phẩm") — lưới thẻ sản phẩm kèm ảnh thu nhỏ (presigned URL
  15 phút, tự làm mới mỗi lần tải danh sách), tìm kiếm debounce 300ms + lọc không phân biệt dấu
  tiếng Việt phía client (mirror `CustomersListPage.tsx`), lọc theo danh mục phía server, phân
  trang tự clamp về trang cuối hợp lệ khi xoá/lọc làm trang hiện tại vượt quá (mirror
  `CustomersListPage.tsx`). Modal tạo/sửa sản phẩm kèm tải ảnh (kéo-thả, xem trước phía client,
  kiểm tra 5MB/jpeg-png-webp trước khi gửi). Modal quản lý danh mục riêng (tạo/sửa/xoá).
- **`WarehousePage.tsx`** ("Kho") — bảng kho (tên/địa chỉ/tổng tồn kho/hành động) + 2 tab: Tồn kho
  (lọc theo kho/sản phẩm) và Lịch sử biến động. Modal "Ghi nhận biến động": người dùng luôn nhập
  SỐ LƯỢNG DƯƠNG (trực quan hơn), component tự tính dấu trước khi gọi API theo đúng quy tắc §22.2
  (`IN` → +, `OUT` → −, `ADJUSTMENT` → theo chiều người dùng chọn riêng) — lớp phòng thủ PHÍA
  CLIENT, backend vẫn là nơi thực thi quy tắc dấu thật sự.
- **`CustomerDetailPage.tsx` (CRM-lite, §16)** — thêm panel "Sản phẩm đã mua" liệt kê lịch sử giao
  dịch của khách hàng (sản phẩm/số lượng/đơn giá/thành tiền/ngày/ghi chú), nút "Ghi nhận giao dịch"
  mở form chọn sản phẩm + số lượng + ngày + ghi chú + kho (tùy chọn, có trừ kho nếu chọn) — gated
  theo `customer_purchase:create`/`update`/`delete` tương ứng, mirror cách trang này đã gate hành
  động trên Deal.
- **`AnalyticsPage.tsx` (§3.6/§19)** — thêm 1 hàng Card mới (cùng mẫu hàng ProjectProgress/
  DocumentActivity sẵn có) ngay trên bảng Project Metrics: biểu đồ xu hướng doanh thu theo ngày
  (`ProductSalesTrendChart.tsx`, mirror `DocumentActivityChart.tsx`) và biểu đồ xếp hạng sản phẩm
  bán chạy (`TopProductsChart.tsx`, mirror `ProjectProgressChart.tsx` — resolve tên sản phẩm từ
  `productId` qua `GET /products`, cùng kỹ thuật join `useProjectNameMap()` đã dùng). Dùng CHUNG
  bộ chọn khoảng thời gian (`range`) đã có sẵn trên trang, không thêm bộ chọn thứ 2.
- **`RecentActivityFeed.tsx` (Dashboard, §3.6)** — nhận diện thêm 2 loại hoạt động: `product.*` →
  nhãn "Sản phẩm", `customer_purchase.*` → nhãn "Giao dịch khách hàng" (thêm vào chuỗi if/else sẵn
  có, đặt nhánh `customer_purchase` TRƯỚC nhánh `customer` đã có — `customer_purchase.created`
  chứa chuỗi con `"customer"` nên thứ tự kiểm tra phải đúng, nếu không nhánh `customer_purchase`
  sẽ không bao giờ khớp được).
- **Điều hướng:** 2 mục mới trong nhóm "Trang chủ" (`SecondarySidebar.tsx`, xem §21.1) — "Danh mục
  sản phẩm" (`PackageIcon`, vẽ tay mới) và "Kho" (`WarehouseIcon`, vẽ tay mới) — không gắn
  `requiredPermission` trên route (`product:view`/`warehouse:view` cấp cho cả 3 vai trò, mirror
  `/customers`).
- **Quyết định UX có chủ đích:** form "Ghi nhận giao dịch" trên `CustomerDetailPage.tsx` KHÔNG expose
  trường ghi đè đơn giá dù `unitPrice` tồn tại như tham số tùy chọn ở tầng API — giao dịch luôn
  lấy giá hiện tại của sản phẩm làm mặc định, giữ form tối giản đúng tinh thần ClaudeRule.md mục 8;
  API vẫn hỗ trợ ghi đè nếu cần thao tác trực tiếp sau này.

### 22.7 Dữ liệu demo — cùng 1 chủ đề theo yêu cầu, ảnh thật royalty-free

Theo yêu cầu trực tiếp "các mặt hàng phải cùng 1 chủ đề" — chọn **máy tính và linh kiện laptop/PC**:
5 danh mục (Laptop, PC để bàn, Linh kiện PC, Màn hình, Phụ kiện), 19 sản phẩm, mỗi sản phẩm 1 ảnh
THẬT (nguồn royalty-free — Wikimedia Commons, không scrape ảnh sản phẩm có bản quyền từ sàn thương
mại điện tử — tải về, chuyển sang **WebP** bằng `sharp` để giảm dung lượng, lưu tại
`scripts/seed-assets/products/`). Script `scripts/seed-inventory.js` (`npm run seed:inventory`,
chạy SAU `npm run seed` gốc, trên CÙNG tổ chức demo — không tự tạo tổ chức mới, mirror pattern
đăng ký-hoặc-đăng nhập của `scripts/seed.js`) tạo danh mục + sản phẩm + tải ảnh qua `POST
/products/:id/image` + 2 kho (Hà Nội/Hồ Chí Minh) + biến động nhập kho ban đầu cho mỗi sản phẩm ở
mỗi kho + 26 giao dịch khách hàng (gán cho khách hàng THẬT đã được `seed.js` tạo sẵn, trải đều
~30 ngày gần đây thay vì dồn 1 ngày, thiên lệch nhẹ về vài SKU "bán chạy" — mirror tinh thần
`biasedProbability()`/`weightedByDept()` của `seed.js` — để biểu đồ xu hướng/xếp hạng sản phẩm bán
chạy có dữ liệu "có ý nghĩa" khi demo thay vì phẳng đều). Toàn bộ bước tạo/tra cứu đều idempotent
(tái sử dụng danh mục/sản phẩm/kho đã có theo tên/SKU thay vì tạo trùng lặp nếu script chạy lại).

### 22.8 Xác minh

`typecheck`/`lint`/`lint:i18n-strings`/`test` sạch toàn workspace (bao gồm `apps/inventory-service`
mới — 41 test mới, và phần mở rộng của `apps/analytics-service` — thêm test cho
`FactWriterService.recordProductSaleEvent()`, nhánh dispatch `CUSTOMER_PURCHASE_CREATED` của
`KafkaConsumerService`, và `AnalyticsService.getProductSalesTrend()`/`getTopProducts()`), `docker
compose config` xác nhận cú pháp hợp lệ cho 2 service/container mới (`inventory-service`,
`postgres-inventory`) và biến môi trường phân giải đúng. **Giới hạn tại thời điểm viết mục này:**
xác minh sống qua Gateway thật (rebuild Docker, chạy `npm run seed:inventory`, gọi API thật qua
trình duyệt) CHƯA thực hiện được — Docker Desktop không chạy trên máy phát triển tại thời điểm hoàn
tất phần code; sẽ bổ sung kết quả xác minh sống ngay khi môi trường sẵn sàng.

**Bổ sung 29/11/2026 — đã xác minh sống qua Gateway** (mục này trước đây chưa được cập nhật): kịch bản
`scripts/mock-data/05-crm-inventory.js` gọi API Kho qua Gateway (`http://127.0.0.1:3000/api/v1`): Employee tạo danh
mục → 403; Manager tạo danh mục, sản phẩm; SKU trùng → 409; tạo kho, nhập 20; xuất vượt tồn → bị chặn; Employee xem
tồn = 20; Employee ghi nhận giao dịch mua 3 có chọn kho → tồn còn 17; lịch sử biến động có đủ; Employee xoá giao dịch →
403. Kết quả **27/27** ngày 24/10, 26/10, 04/11 và 29/11/2026 (`Mock_data.md` §8, §9, §13, §14). Kịch bản giao
diện `09-ui-smoke.js` mở `/products` và `/warehouse` bằng 3 vai trò không lỗi (32/32). Thời gian phản hồi
`GET /products` qua Gateway: p50 12 ms, p95 24 ms (§31.4).

---

## 23. Chat bot nội bộ (RAG + tool-calling lai) *(kế hoạch chốt 24/10/2026, triển khai + kiểm thử 24/10/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (24/10/2026). Mục này ban đầu là kế hoạch viết
> trước khi code; nay đã viết lại đúng những gì thực sự lập trình. Các điểm **khác kế hoạch ban đầu**
> được ghi rõ ở §23.2 (không có service mới, không có `pgvector`). Kết quả kiểm thử chéo và các lỗi đã
> vá: §23.8. Dữ liệu kiểm thử tái sử dụng: `Mock_data.md`.

Ý tưởng "hỏi-đáp trên tài liệu nội bộ" đã được nêu từ 28/07/2026 (`General_idea.md` §3, cùng lúc với
"Nhận xét AI") như hạng mục AI còn treo. Sau khi bàn bạc trực tiếp, chốt mô hình **lai (hybrid)**:
KHÔNG vector-hoá dữ liệu có cấu trúc (Dự án/Task/Chấm công/Nghỉ phép) vì dữ liệu này đổi liên tục và
đã có sẵn API+RBAC đúng; CHỈ dùng RAG thật (tìm kiếm vector) cho Tài liệu (văn bản tĩnh), còn lại dùng
**tool-calling** của LLM gọi lại đúng API Gateway công khai bằng JWT của chính người hỏi.

### 23.1 Vì sao KHÔNG vector-hoá Dự án/Task/Chấm công/Nghỉ phép

1. **Dữ liệu đổi liên tục** — trạng thái task đổi theo giờ, số dư phép đổi mỗi lần duyệt. Một vector
   index đồng bộ lệch sẽ trả lời sai mà không ai biết (lỗi "trả lời sai nhưng trông có vẻ đúng" —
   nguy hiểm hơn lỗi 500 rõ ràng).
2. **Phân quyền đã có sẵn, không nên tái tạo** — mỗi service đã tự enforce `PERMISSIONS.*` cho từng
   vai trò. Tự xây vector index riêng nghĩa là chép lại logic "ai được xem gì" ở nơi THỨ HAI — đúng
   lớp rủi ro lệch dữ liệu/lệch quyền đã rút kinh nghiệm từ `messaging-service` (§20).

Tool-calling giải quyết cả 2: mỗi lần gọi tool là 1 request HTTP thật qua Gateway bằng đúng JWT của
người đang chat — dữ liệu luôn mới nhất, quyền hạn đi qua đúng guard đã có.

### 23.2 Vị trí triển khai — khác kế hoạch ban đầu

Kế hoạch ban đầu dự kiến 1 service mới `apps/chatbot-service` + Postgres riêng + `pgvector`. Khi
triển khai đã **bỏ cả 3**, vì máy phát triển đang thiếu RAM (Docker Desktop tự tắt nhiều lần, xem §25):

| Kế hoạch | Thực tế | Lý do |
|---|---|---|
| Service mới `chatbot-service` + `postgres-chatbot` | Module `chatbot/` trong `analytics-service`, 3 bảng mới trong TimescaleDB sẵn có | Không thêm 2 container (~150–250MB RAM); analytics-service đã có sẵn tích hợp Gemini/Groq của "Nhận xét AI" (§4.7) |
| `pgvector` + cột `vector(768)` | Vector lưu dạng mảng số thực trong bảng `document_chunks` của `postgres-doc`, so cosine tuần tự trong bộ nhớ | Không cần đổi image Postgres; quy mô demo (vài chục–vài trăm tài liệu) đủ nhanh |
| Đồng bộ qua sự kiện Kafka tải lên/xoá | 1 job quét định kỳ trong `document-service` | 1 cơ chế duy nhất phủ cả tệp mới, phiên bản mới lẫn ~29 tệp demo đã có từ trước (tự lập chỉ mục, không cần tải lại) |
| `POST /documents/search-chunks` | `POST /api/v1/files/search-chunks` | Khớp tiền tố route `files` sẵn có của document-service |

### 23.3 RAG cho Tài liệu — trong `document-service`

Logic trích văn bản/chia đoạn/nhúng/tìm kiếm nằm NGAY TRONG `document-service` (`src/rag/`), vì đây
là nơi DUY NHẤT biết đúng "ai được xem tài liệu này". Chatbot không bao giờ tự tính quyền xem tài liệu.

- **Trích văn bản:** PDF (`unpdf`, đọc từng trang, dừng sớm), DOCX (`mammoth`), văn bản thuần. Giới
  hạn: tệp ≤ 10MB, tối đa 120.000 ký tự, tối đa 100 đoạn/tệp. DOCX được đọc thư mục trung tâm ZIP
  trước khi giải nén — từ chối nếu tổng dung lượng giải nén > 30MB (chống "zip bomb"). PDF quét ảnh
  (không có lớp chữ) cho 0 đoạn — giới hạn đã biết.
- **Chia đoạn:** ~800 ký tự, chồng lấn 100 ký tự, ưu tiên cắt ở ranh giới đoạn/câu/từ.
- **Nhúng:** model cục bộ `multilingual-e5-small` (int8, 384 chiều) chạy trong `ml-service`, không cần khoá AI.
  `document-service` gọi `POST /api/v1/internal/embeddings` (header `x-internal-secret`), lô 16 đoạn, câu hỏi hết
  hạn sau 8 giây, tài liệu sau 60 giây. Đây là ngoại lệ duy nhất của quy ước "service chỉ giao tiếp qua Kafka": câu
  hỏi tìm kiếm cần vector ngay trong lúc chat bot chờ, không đợi được vòng sự kiện. Chi tiết model: §36.6.
- **Đổi model:** mỗi tệp lưu `rag_embedding_model` (mã model lúc nhúng). Mã model của `ml-service` khác mã đã lưu
  thì job tự lập chỉ mục lại tệp đó; trong lúc chờ, tìm kiếm chỉ dùng đoạn của đúng model hiện tại.
- **Job lập chỉ mục:** chạy mỗi 10 giây, tối đa 3 tệp/lượt, tuần tự từng tệp, không bao giờ chặn luồng
  tải lên. Tiến độ theo dõi bằng 2 cột ẩn trên `file_metas`: `rag_indexed_version` (phiên bản đã lập
  chỉ mục) và `rag_extract_attempt_version` (đánh dấu TRƯỚC khi trích xuất — nếu service sập/OOM giữa
  chừng, lần khởi động sau bỏ qua phiên bản đó thay vì lặp vô hạn). Tệp hỏng được đánh dấu "đã lập
  chỉ mục, 0 đoạn" (không thử lại mãi). Lỗi của cả `ml-service` (đang tắt hoặc khởi động lại, thiếu model,
  sai bí mật nội bộ, hết thời gian chờ) tạm dừng cả job, bắt đầu 60 giây và nhân đôi tới tối đa 30 phút.
- **Tìm kiếm `POST /api/v1/files/search-chunks`** `{query, topK?}` (quyền `document:view`): nhúng câu
  hỏi (hết hạn sau 8 giây), lọc tệp người gọi được mở rồi mới xếp hạng, bỏ kết quả có điểm < 0,85, trả
  `{ragEnabled, results:[{fileId,fileName,content,score}]}`. Câu hỏi chỉ có khoảng trắng bị từ chối 400.
- **Phân quyền thư mục lồng nhau (sửa cùng đợt):** kiểm thử phát hiện thư mục con thường nằm trong
  thư mục `restricted` trước đây mở cho mọi người (mã chỉ xét thư mục trực tiếp chứa tệp) — RAG làm
  lỗ hổng này lộ ra (nhân viên tìm được đoạn "Bảng lương thưởng quý 4"). Nay `FolderAccessService` đi
  ngược lên các thư mục cha: Org Admin luôn được; tại mỗi nút, có quyền tường minh (người tạo,
  `FolderShare` cho người hoặc phòng ban) → được (quyền này phủ cả cây con bên dưới); nút `restricted`
  không có quyền → bị chặn; nút `organization` → xét tiếp nút cha; tới gốc → được. Dữ liệu bất thường
  (vòng lặp, thiếu thư mục cha, sâu > 64) → chặn. `FileShare` trên 1 tệp lẻ vẫn mở được đúng tệp đó.
  Mỗi request chỉ tốn 2 truy vấn (nạp cây thư mục + quyền chia sẻ của người gọi), kiểm tra trong bộ nhớ.
- **Cập nhật 26/10/2026 (§28.3):** quy tắc trên thêm phạm vi dự án (nút gắn dự án ngoài phạm vi → chặn; người tạo thư mục chỉ còn quyền khi vẫn thuộc dự án); `search-chunks` dùng chung bộ lọc nên chat bot chỉ trả đoạn của dự án người hỏi thuộc về — vẫn 2 truy vấn cho kiểm tra thư mục, 3 truy vấn cho lọc RAG.

### 23.4 Tool-calling cho dữ liệu "sống"

| Tool | Gọi tới (qua Gateway, JWT người hỏi) | Ghi chú |
|---|---|---|
| `search_documents(query)` | `POST /files/search-chunks` | Đúng quyền xem tài liệu của người hỏi |
| `get_my_tasks(status?)` | `GET /tasks?limit=500` rồi lọc việc của chính người hỏi | `TaskQueryDto` chưa có bộ lọc "giao cho tôi"; nếu người hỏi thấy > 500 task, kết quả kèm ghi chú "có thể chưa đủ" |
| `get_project_status(name)` | `GET /projects?search=…` | Đúng dự án người hỏi xem được |
| `get_my_leave_balance()` | API số dư phép + thâm niên | Chính người hỏi |
| `get_my_attendance_today()` | API chấm công, ngày theo GMT+7 | Chính người hỏi |

Không tool nào nhận `userId` do LLM chọn — danh tính luôn lấy từ JWT, nên nội dung tài liệu có chèn
lệnh (prompt injection) cũng không thể khiến bot đọc dữ liệu của người khác. Nội dung tài liệu được
đưa vào prompt như DỮ LIỆU, không phải chỉ dẫn. Tool chỉ hiện ra cho LLM khi người hỏi có đúng quyền
tương ứng.

### 23.5 Model AI và giới hạn vòng lặp

- **Sinh câu trả lời:** thử lần lượt các nhà cung cấp có khoá theo `LLM_PROVIDER_ORDER` (§36.6); với Gemini, chat
  bot dùng `CHATBOT_GEMINI_MODEL` (mặc định `gemini-flash-lite-latest`, đo sống 1–2 giây/lượt; bản
  `gemini-flash-latest` mất > 40 giây). Không có khoá nào thì chat bot tắt.
- **Giới hạn:** tối đa 4 vòng gọi tool, 4 tool/vòng; mỗi lượt gọi LLM ≤ 15 giây, mỗi tool ≤ 10 giây,
  tổng ≤ 45 giây/câu hỏi. Kết quả tool cắt còn 6.000 ký tự. Lịch sử đưa vào prompt: 10 tin gần nhất,
  mỗi tin ≤ 2.000 ký tự.

### 23.6 Dữ liệu hội thoại, hạn ngạch và API

- **Bảng (TimescaleDB, tạo bởi `schema-bootstrap.ts` + `001-init.sql`):** `chatbot_conversations`
  (cá nhân, theo `organization_id` + `user_id`, `title` tự sinh từ câu hỏi đầu), `chatbot_messages`
  (`role`, `content`, `citations`, `tool_calls` — phục vụ truy vết), `chatbot_daily_usage`.
- **Endpoint `/api/v1/chatbot`** (quyền `chatbot:use`, cấp cho cả 3 vai trò): `POST`/`GET
  /conversations`, `GET`/`POST /conversations/:id/messages`, `DELETE /conversations/:id`. Hội thoại
  của người khác luôn trả 404.
- **Hạn ngạch:** 30 câu hỏi/người/ngày (ngày theo GMT+7, `CHATBOT_DAILY_QUESTION_LIMIT`), vượt trần
  trả 429. Mọi câu hỏi đều bị tính, kể cả câu thất bại — giới hạn đã biết.
- **Đồng thời:** gửi câu thứ 2 vào 1 hội thoại đang trả lời → 409 `CHATBOT_CONVERSATION_BUSY`, KHÔNG
  trừ hạn ngạch (khoá trong bộ nhớ theo hội thoại, giả định 1 instance như mọi gateway WebSocket hiện
  có). Lưu câu trả lời dùng `SELECT … FOR UPDATE` trên hội thoại — xoá hội thoại khi bot đang trả lời
  nay trả 404 thay vì 500.
- Tổ chức đã tồn tại từ trước phải cấp `chatbot:use` thủ công 1 lần — đúng tiền lệ `ml:view`/
  `message:*`/8 permission Inventory (§22).

### 23.7 Frontend (`apps/web/src/features/chatbot`)

- Nút tròn nổi góc phải dưới, chỉ hiện với người có `chatbot:use`, có mặt ở mọi trang đã đăng nhập.
  Mở ra panel nhỏ (không phải trang riêng): hội thoại mới, lịch sử (mở/xoá có xác nhận), trạng thái
  "Đang xử lý…", lỗi hiển thị ngay trong panel (hết lượt trong ngày, hội thoại đang bận, AI không
  phản hồi), chip nguồn bấm được để mở tệp, dòng "Đã tra cứu: …", số lượt đã dùng hôm nay.
- Nút gửi khoá trong lúc chờ trả lời (bấm đúp nhanh vẫn chỉ gửi 1 lần). Esc đóng panel; đóng panel
  không mất hội thoại, kể cả khi đang chờ trả lời. Không streaming token (tool-calling nhiều bước).
- Lớp hiển thị: trên nội dung trang, dưới Topbar/menu/modal/toast; toast tự dời để không che panel.
- i18n namespace mới `chatbot.json` (vi/en) + 6 mã lỗi mới trong `errors.json`.

### 23.8 Kiểm thử chéo và các lỗi đã vá (24/10/2026)

1 agent lập trình, 2 agent kiểm thử song song (phía tài liệu/RAG và phía chatbot), sau đó 2 agent rà
soát cuối toàn hệ thống. Lỗi đã phát hiện và vá, kèm unit test cho từng lỗi:

| Mức | Lỗi | Cách vá |
|---|---|---|
| Cao | Thư mục con trong thư mục `restricted` mở cho mọi người, RAG làm lộ nội dung | Kiểm tra quyền đi ngược lên thư mục cha (§23.3) |
| Cao | Chia đoạn tệp 9MB chặn event loop ~38 giây (tìm ranh giới quét lại từ đầu văn bản) | Chỉ tìm trong cửa sổ hiện tại: 0,7 giây |
| Trung bình | Trích toàn bộ văn bản rồi mới cắt; PDF nạp mọi trang song song (+155MB RAM) | Giới hạn ký tự + đọc từng trang: +4MB |
| Trung bình | PDF/DOCX hỏng bị thử lại mãi mãi | Lỗi trích xuất là vĩnh viễn: 0 đoạn |
| Trung bình | Sai key/hết hạn ngạch Gemini → gọi API liên tục 3 tệp/10 giây | Tạm dừng toàn job, lùi dần 60 giây → 30 phút |
| Trung bình | Tìm kiếm chờ tới 60 giây khi Gemini báo 429, trong khi chatbot bỏ cuộc sau 10 giây | Truy vấn hết hạn sau 8 giây |
| Trung bình | Xoá hội thoại khi bot đang trả lời → 500 (vi phạm khoá ngoại) | `SELECT … FOR UPDATE` + kiểm tra lại → 404 |
| Thấp–TB | 2 câu hỏi cùng lúc vào 1 hội thoại → lịch sử "hỏi, hỏi, đáp, đáp", trừ 2 lượt | 409 `CHATBOT_CONVERSATION_BUSY` |
| Trung bình | DOCX "zip bomb" có thể làm cạn RAM; sập giữa chừng gây lặp vô hạn sau khởi động lại | Kiểm tra dung lượng giải nén + cột `rag_extract_attempt_version` |
| Thấp | Câu hỏi/câu tìm kiếm chỉ có khoảng trắng vẫn tốn lượt; tệp nhị phân gán nhãn `text/plain` bị nhúng thành đoạn rác | Cắt khoảng trắng → 400; bỏ qua nội dung nhị phân |
| Thấp | Esc không đóng panel sau khi mở Lịch sử | Sửa xử lý phím |
| Cao | *(rà soát cuối)* Nhân viên tải tệp được vào thư mục `restricted` mà mình không mở được → RAG lập chỉ mục tệp đó và đưa vào ngữ cảnh chatbot của người CÓ quyền (đường chèn lệnh độc hại) | `upload()` kiểm tra quyền thư mục đích → 403 |
| Trung bình | *(rà soát cuối)* Nhân viên tạo được thư mục con trong thư mục `restricted` — là người tạo nên tự có quyền tường minh ngay trong vùng bảo vệ | Kiểm tra quyền thư mục cha khi tạo |
| Cao | *(rà soát cuối)* Xoá 1 thư mục `organization` xoá luôn thư mục con `restricted` (và tệp mật) của người khác | Kiểm tra quyền trên toàn bộ cây con trước khi xoá → 403 |
| Cao | *(rà soát cuối)* Người chỉ được chia sẻ quyền XEM (`FileShare` VIEW) vẫn tải phiên bản mới, xoá tệp, và tự chia sẻ lại cho mình quyền SỬA | Tải phiên bản/chia sẻ/xoá yêu cầu quyền SỬA |
| Trung bình | *(rà soát cuối)* `search-chunks` gọi trực tiếp được, không qua hạn ngạch 30 câu/ngày — 1 người có thể đốt hết hạn ngạch Gemini dùng chung toàn nền tảng | 40 lần/10 phút/người dùng → 429 `DOCUMENT_SEARCH_RATE_LIMITED` |
| Thấp | *(rà soát cuối)* Trên điện thoại toast che panel chat; câu trả lời lặp tên tệp ở mọi gạch đầu dòng | Toast lên đầu màn hình khi panel mở; chỉnh quy tắc trong prompt |

Đã xác minh không lỗi: IDOR trên mọi endpoint chatbot (người khác, tổ chức khác, id sai), thiếu quyền
→ 403, thiếu/sai token → 401, prompt injection qua câu hỏi và qua tài liệu cài sẵn, tài liệu bị hạn chế
không lộ, `get_my_tasks` khớp đúng dữ liệu DB, ranh giới hạn ngạch 29→30→429, ranh giới ngày GMT+7,
tiếng Nhật/emoji, không lộ API key hay stack trace trong phản hồi/log.

**Giới hạn đã biết (chưa xử lý):**
- Tìm kiếm giới hạn 40 lần/10 phút/người dùng (`429 DOCUMENT_SEARCH_RATE_LIMITED`) để một người không chiếm hết
  CPU của model nhúng dùng chung.
- Ngưỡng liên quan 0,85 đo trên 22 tài liệu demo (điểm cosine của e5 dồn trong khoảng hẹp nên ngưỡng cao hơn bản
  dùng Gemini trước đây); dữ liệu thật có thể cần chỉnh `MIN_RELEVANCE_SCORE`.
- Sau khi tải phiên bản mới, tìm kiếm vẫn dùng văn bản cũ ~10 giây cho tới khi lập chỉ mục lại.
- ~~Rate limit của Gateway tính các lệnh gọi tool theo IP container analytics + tổ chức~~ — **đã sửa
  24/10/2026**: Gateway nay đếm theo người dùng (§8), mỗi lệnh gọi tool mang JWT của người hỏi.
- `GET /conversations/:id/messages` chưa phân trang (hạn ngạch ngày giữ hội thoại ngắn).
- `unpdf@1.8.1` khai báo Node ≥ 22 trong khi image chạy Node 20.20 — đã kiểm tra: thư viện tự polyfill
  `Promise.withResolvers`, các API còn lại có sẵn trên Node 20.20; đọc PDF xác minh sống.

### 23.9 Hướng dẫn trong khung trợ lý *(bổ sung 28/10/2026)*

Lời chào cũ chỉ có một câu chung chung và 3 câu gợi ý, trong đó câu "Quy định làm việc từ xa của công ty là gì?"
không có tài liệu demo nào trả lời được: trong 300 đoạn đã index, cụm này chỉ xuất hiện trong chính tài liệu
hướng dẫn sử dụng (ở chỗ liệt kê câu gợi ý). Người dùng không biết trợ lý làm được gì nên hỏi sai phạm vi.

- Lời chào chia 3 khối: **Mình có thể giúp** (tài liệu được xem dạng PDF/Word/văn bản; công việc chưa xong
  và tiến độ dự án; số ngày phép; chấm công hôm nay), **Chưa hỗ trợ** (khách hàng, kho, số liệu báo cáo,
  chấm công các ngày trước; dữ liệu người khác; tạo/sửa/duyệt/xoá; nội dung Excel/PowerPoint/ảnh), và
  **mẹo** (nêu tên tài liệu/dự án/khoảng thời gian; có hạn mức câu hỏi mỗi ngày). Danh sách bám đúng 5 công
  cụ ở §23.4.
- Câu gợi ý đổi thành câu có dữ liệu thật: "Làm thêm giờ tối đa bao nhiêu giờ một tháng?" (Sổ tay nhân viên
  §7: 40 giờ/tháng) và thêm "Quên chấm công thì tôi phải làm gì?"; giữ 2 câu về công việc và ngày phép.
- Chỉ đổi `ChatbotThread.tsx` và `chatbot.json` (vi/en/ja); backend không đổi.
- **Còn lại:** tệp demo `Hướng dẫn sử dụng web-app ECAP.pdf` (dự án Báo cáo KPI) vẫn liệt kê câu gợi ý cũ;
  tệp là tài sản nhị phân có sẵn, chưa có script sinh lại.

---

## 24. Nhận diện khuôn mặt cho Chấm công (verify 1:1, cảnh báo mềm) *(bổ sung 24/10/2026)*

Đảo ngược có chủ đích quyết định "KHÔNG nhận diện khuôn mặt" ghi tại §17 — theo yêu cầu trực tiếp,
bàn bạc trước khi code (xem thảo luận cùng ngày: chọn **verify 1:1** thay vì identify 1:N, và
**cảnh báo mềm** thay vì chặn cứng check-in/out).

- **Mô hình dùng pretrained có sẵn, KHÔNG tự train** — "huấn luyện" duy nhất là bước đăng ký
  (enrollment): chụp 1 ảnh mẫu, trích vector đặc trưng, lưu lại. `apps/ml-service` (Python/
  FastAPI, đã có từ Layer 3 Anomaly Detection) bổ sung module `app/face.py`: phát hiện + căn
  chỉnh khuôn mặt, trích đặc trưng 512 chiều đã L2-normalize, so sánh cosine similarity. Cả 2
  model được tải khi build Docker image (`Dockerfile`), không commit vào git.
- **Bảng mới `face_enrollments`** (Postgres riêng của `ml-service`) — 1 bản ghi/người dùng
  (`organizationId`, `userId`, `embedding`, `enrolledAt`), đăng ký lại ghi đè bản cũ.
- **4 endpoint mới** (`/api/v1/ml/face/*`, dùng lại permission `attendance:checkin` có sẵn, không
  thêm permission riêng): `POST /enroll`, `GET /enrollment`, `DELETE /enrollment`, `POST /verify`
  (nhận 1 ảnh, trả về điểm tương đồng cosine + cờ `matched`, hoặc `enrolled:false` nếu chưa đăng
  ký — không phải lỗi).
- **`hrm-service`**: `Attendance` có 4 cột mới (`checkIn/checkOutFaceMatchScore`,
  `checkIn/checkOutFaceMatched`) — mirror CHÍNH XÁC mô hình "cờ mềm" đã có của GPS on-site/
  off-site (§17): `faceMatchScore` thô nhận từ client, nhưng **cờ `matched` do chính
  `hrm-service` tự tính lại** từ ngưỡng riêng của nó (không tin thẳng 1 boolean có sẵn từ
  client) — cùng mức độ tin cậy như cờ GPS đã chấp nhận trước đây. `null` (chưa đăng ký/không
  phát hiện được mặt) khác `false` (đã đánh giá là không khớp) — không bao giờ chặn chấm công.
- **Frontend**: `features/profile/ProfilePage.tsx` thêm khối "Nhận diện khuôn mặt chấm công" —
  bắt buộc tick ô đồng ý (opt-in thật, vì đây là dữ liệu sinh trắc học) trước khi đăng ký; tái sử
  dụng `CheckInCamera.tsx` (thêm `mode="enroll"`) cho bước chụp ảnh đăng ký, không viết lại
  component camera riêng. `AttendancePage.tsx`/`AttendanceDetailPage.tsx` thêm `FaceMatchBadge`
  (mirror `OnSiteBadge`) hiển thị kèm % độ khớp ở mọi nơi đã hiện cờ GPS. Luồng check-in/out: gọi
  `POST /ml/face/verify` TRƯỚC (không bao giờ throw ra ngoài — lỗi/không có khuôn mặt chỉ làm mất
  tín hiệu, không chặn), rồi gửi điểm kèm theo request check-in/out như bình thường.
- **Quy trình kiểm thử chéo**: sau khi code+tự kiểm thử xong, triển khai 2 agent độc lập song
  song (1 hướng backend/bảo mật, 1 hướng frontend/UX) để kiểm thử và soi lỗi lẫn nhau trước khi
  coi là hoàn tất, theo yêu cầu trực tiếp. Phát hiện 1 lỗi NGHIÊM TRỌNG và nhiều lỗi thật khác —
  tất cả đã sửa và xác minh lại:
  - **[NGHIÊM TRỌNG] Chuẩn hoá đầu vào 2 LẦN, khiến verify() luôn báo "khớp" với MỌI người**:
    README công khai của model ArcFace ghi preprocessing là `(x-127.5)/128`, nhưng đó là mô tả
    cho 1 bản export KHÁC — tự kiểm tra lại graph của CHÍNH file model đã tải (qua `onnx.load()`)
    xác nhận graph đã TỰ chứa 2 node `Sub(127.5)` rồi `Mul(1/128)` ngay từ đầu, TRƯỚC `conv0` —
    nghĩa là model tự chuẩn hoá nội bộ, chỉ cần đưa pixel THÔ (0-255). Áp dụng lại công thức đó
    trong `face.py` là chuẩn hoá 2 LẦN liên tiếp, nén mọi giá trị đầu vào gần thành 1 hằng số bất
    kể ảnh là gì — verify() vì vậy báo "khớp" (cosine similarity ~0.9+) với BẤT KỲ ai, không chỉ
    đúng chủ nhân. Phát hiện qua kiểm thử thống kê (so sánh hàng nghìn cặp khuôn mặt) VÀ qua kiểm
    thử sống (đăng ký người A, verify người B hoàn toàn khác → vẫn báo khớp). Sửa bằng cách bỏ
    hẳn bước tự chuẩn hoá, chỉ đưa pixel thô — xác minh lại: 2 người khác nhau trong cùng 1 ảnh
    mẫu (92 khuôn mặt) cho điểm 0.02-0.22 (dưới xa ngưỡng 0.35), tự-so-khớp vẫn ~1.0. Thêm 1 test
    hồi quy dùng 2 khuôn mặt THẬT khác nhau (test tự-so-khớp cũ KHÔNG thể bắt được lỗi này, vì cả
    2 phía đều dùng cùng 1 embedding).
  - **Ảnh bị cắt cụt (upload lỗi giữa đường) có thể giải mã "thành công" trên vùng nhớ cũ**:
    `cv2.imdecode()` với JPEG thiếu marker kết thúc (EOI) không luôn trả `None` như kỳ vọng, có
    thể âm thầm giải mã một phần, điền phần thiếu bằng nội dung còn sót trong vùng nhớ tái sử
    dụng (nguy cơ lẫn dữ liệu giữa các lượt gọi/người dùng khác nhau trong cùng tiến trình). Sửa
    bằng cách tự kiểm tra marker SOI/EOI trước khi giải mã, từ chối rõ ràng nếu thiếu.
  - **Ảnh lớn có thể làm chậm/treo cả service, không giới hạn dung lượng**: ảnh ~8000x4492px mất
    ~25s/lượt xử lý, vài lượt đồng thời làm RAM tăng hàng GB. Sửa 2 lớp: (1) giới hạn 5MB/lượt tải
    lên (mirror `MAX_PHOTO_SIZE_BYTES` của `hrm-service`), (2) tự thu nhỏ ảnh về tối đa 640px
    cạnh dài trước khi đưa vào pipeline. Đồng thời đổi 2 endpoint từ `async def` sang `def`
    thường (mirror `post_anomalies` đã có) để FastAPI tự chạy trong threadpool riêng, không chiếm
    dụng event loop chính khi xử lý ảnh/DB (trước đó 20 lượt gọi đồng thời bị xếp hàng tuần tự).
  - **Không giới hạn thời gian chờ ở frontend**: nếu `ml-service` treo/chậm, bước verify (gọi
    TRƯỚC check-in thật) có thể chờ tới 120s (timeout chung của nhóm route `/ml/*` ở Gateway) mới
    tiếp tục — đi ngược tinh thần "không làm chậm chấm công". Thêm timeout riêng 5s cho lượt gọi
    verify (mirror `getCurrentLocationSoft()` đã dùng 5s).
  - **Dữ liệu khuôn mặt không bị xoá khi xoá tài khoản vĩnh viễn**: `DELETE /users/:id` (đã có từ
    25/09/2026) chỉ dọn `dim_user`, không dọn `face_enrollments` — vi phạm nguyên tắc tối thiểu
    hoá dữ liệu sinh trắc học. Bổ sung xoá `face_enrollments` vào đúng handler `USER_DELETED` sẵn
    có.
  - **Lỗi hiển thị**: thông báo lỗi từ `ml-service` (FastAPI, dạng `{detail: "..."}`) không được
    `extractErrorMessage()` (dùng chung toàn `apps/web`) nhận diện — hiện chuỗi lỗi kỹ thuật tiếng
    Anh của axios thay vì lý do thật, ở MỌI ngôn ngữ. Sửa tập trung tại `lib/api-client.ts` (áp
    dụng cho mọi service gọi qua `ml-service`, không riêng tính năng này). Cộng vài lỗi nhỏ khác:
    checkbox đồng ý không reset sau khi xoá đăng ký (có thể đăng ký lại không cần đồng ý lại),
    thẻ trạng thái hiểu nhầm "lỗi tải dữ liệu" thành "chưa đăng ký" khi API lỗi tạm thời, alt text
    ảnh xem trước dùng nhầm chuỗi của màn check-in.
  - **Cố ý KHÔNG sửa (ghi nhận là giới hạn đã biết, đúng tinh thần cờ GPS đã chấp nhận từ trước)**
    *(28/10/2026: đã đổi quyết định, điểm nay do máy chủ ký — xem "Bổ sung 28/10/2026" cuối mục này)*:
    điểm `faceMatchScore` do client gửi lên vẫn chỉ là 1 con số thô, không có cơ chế ký/xác thực
    chống giả mạo — cùng mức độ tin cậy (và cùng mức độ có thể giả mạo được) như toạ độ GPS của
    cờ on-site/off-site đã chấp nhận từ 13/08/2026; thêm 1 lớp ký HMAC được cân nhắc nhưng không
    triển khai vì không tương xứng với việc đây CHỦ ĐÍCH chỉ là cảnh báo mềm, không phải cơ chế
    bảo mật. Tương tự, chọn khuôn mặt theo độ tin cậy cao nhất (không phải khuôn mặt lớn nhất)
    khi ảnh vô tình có nhiều người — chấp nhận được ở quy mô "camera tự chụp cận mặt" của tính
    năng này.
- **Xác minh**: `pytest` `ml-service` (36 test, gồm pipeline thật với model/ảnh mẫu thật — không
  mock, có test phân biệt 2 người khác nhau), `jest` `hrm-service` (115 test), `vitest` `apps/web`
  (38 test), `test`/`typecheck`/`lint`/`lint:i18n-strings` sạch toàn workspace, `build` production
  thành công. Kiểm thử sống qua Gateway thật (nhiều tổ chức thử nghiệm riêng, không đụng dữ liệu
  demo): đăng ký khuôn mặt → xem trạng thái → verify tự-so-khớp (score ~1.0, matched=true) → xoá
  đăng ký; verify với ảnh của NGƯỜI KHÁC cho điểm thấp đúng như kỳ vọng (matched=false); ảnh cắt
  cụt/trống bị từ chối rõ ràng (400, không phải 500); check-in thật có kèm điểm khớp đúng cả 2
  trường `checkInFaceMatchScore`/`checkInFaceMatched`, và vẫn thành công bình thường khi không có
  dữ liệu khuôn mặt nào (đúng thiết kế "không bao giờ chặn").
- **Cập nhật 26/10/2026:** căn cứ pháp lý hiện hành (Luật 91/2025/QH15 + Nghị định 356/2025/NĐ-CP, hiệu
  lực 01/01/2026, thay Nghị định 13/2023), giới hạn mục đích của dữ liệu khuôn mặt, đồng ý lưu phía
  server, kho ảnh nhận diện và 2 lỗi ml-service cần sửa trước (nạp model lười không khoá, truy vấn chưa
  lọc `organization_id`) — xem kế hoạch §27.
- **Cập nhật 26/10/2026 (tiếp):** 2 lỗi trên đã sửa; kho ảnh nhận diện, đồng ý phía server và tải ảnh hộ
  đã triển khai — xem §27.16.

**Bổ sung 28/10/2026 — điểm khuôn mặt do máy chủ ký, hiển thị phần trăm, thử nhận diện.** Quyết định "không
ký" ở trên được đổi lại khi rà soát trước buổi bảo vệ: người dùng gửi được `faceMatchScore=0.99` tuỳ ý (chính
`scripts/mock-data/02-hrm.js` gửi thẳng 0.9 mà không qua nhận diện), nên dòng "Khớp khuôn mặt" không có giá trị
làm bằng chứng. Đồng thời phần trăm gần như không bao giờ hiện: mọi lỗi (chưa đăng ký, không thấy mặt, ml-service
chậm quá 5 giây ở lần gọi đầu) đều bị nuốt im lặng.

- **Ký điểm (`apps/ml-service/app/face_token.py`):** `/ml/face/verify` trả thêm `threshold` và `token` =
  `base64url(payload).base64url(HMAC-SHA256)`. Payload gồm phiên bản, tổ chức, người dùng, điểm, SHA-256 của
  chính ảnh vừa đối chiếu, hạn 5 phút. Khoá ký suy ra từ `INTERNAL_SHARED_SECRET` (đã có ở cả 2 service) bằng
  HMAC với nhãn `ecap-face-match-score-v1` — không thêm biến môi trường, và token không dùng lẫn sang mục đích
  khác của secret.
- **Kiểm tra (`apps/hrm-service/src/attendance/face-match-score.util.ts`):** check-in/out nhận `faceMatchToken`
  thay cho `faceMatchScore` (trường thô bị bỏ qua). Chỉ lấy điểm khi chữ ký đúng (so sánh thời gian hằng),
  đúng tổ chức và người gọi, còn hạn, và SHA-256 khớp **ảnh chấm công hrm-service vừa nhận**. Token sai/hết
  hạn/khác người/khác ảnh thì bỏ điểm và ghi log, chấm công vẫn thành công — giữ nguyên "cảnh báo mềm". Hai
  service vẫn không gọi HTTP lẫn nhau. Định dạng khớp từng byte giữa Python và TypeScript nhờ một vector cố
  định dùng chung trong 2 bộ test.
- **Hiển thị (`apps/web`):** sau khi chấm công, thông báo ghi ngay "Khuôn mặt khớp 62% với ảnh đã đăng ký
  (ngưỡng khớp 35%)", hoặc lý do không đối chiếu được (chưa đăng ký / không thấy rõ đúng một khuôn mặt / dịch
  vụ chưa phản hồi kịp). Tooltip badge ở các bảng chấm công ghi rõ phần trăm và ngưỡng. Phần trăm là điểm
  cosine × 100 (điểm âm tính 0%), không phải xác suất; ngưỡng 0,35 vẫn là giá trị tham khảo chưa hiệu chỉnh.
- **Thử nhận diện:** Hồ sơ cá nhân có nút "Thử nhận diện" (chỉ khi đã đăng ký và có webcam) — chụp 1 ảnh,
  đối chiếu với ảnh đã đăng ký, báo phần trăm và ngưỡng, không tạo bản ghi chấm công.
- **Kiểm thử:** hrm `face-match-score.util.spec.ts` 10 ca (vector chung, giả điểm 0.99, sai secret, khác
  người/tổ chức, khác ảnh, hết hạn, hỏng định dạng, kẹp sai số float32); ml `test_face_token.py` 3 ca và
  `test_face_routes.py` kiểm tra payload token; web `face-result.test.ts` và 2 ca mới ở
  `ProfileFaceEnrollmentCard.test.tsx`; `02-hrm.js` đổi sang kiểm tra điểm thô và token giả đều bị bỏ qua.
- **Còn lại:** lịch sử chấm công trong dữ liệu seed không có điểm (badge không hiện ở các ngày cũ); ứng dụng
  di động chưa gửi ảnh qua nhận diện.

---

## 25. Giảm tải RAM cho môi trường Docker *(bổ sung 24/10/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (24/10/2026). Chỉ tinh chỉnh hạ tầng — không xoá
> tính năng nghiệp vụ nào.

**Bối cảnh:** Docker Desktop tự tắt nhiều lần trên máy phát triển (15,4GB RAM, chạy song song
Chrome/VS Code/các ứng dụng khác). Nguyên nhân gốc: máy ảo WSL2 chứa toàn bộ container không có giới
hạn RAM (đo thực tế 6,4GB), riêng MongoDB dùng bộ đệm WiredTiger mặc định ~3,3GB.

**Rà soát tính năng:** 2 agent đối chiếu độc lập trên vai trò người sử dụng và khách hàng xem tính
năng nào có thể xoá/tinh gọn. Cả 2 cùng kết luận: KHÔNG xoá tính năng nghiệp vụ nào (mọi module đều
nằm trong luồng demo), chỉ tinh chỉnh hạ tầng. Các phương án đã cân nhắc và **loại bỏ**:
- Gộp các Postgres riêng của từng service thành 1 instance — phá nguyên tắc database-per-service, rủi
  ro cao.
- Giới hạn heap Node.js — rủi ro OOM khi trích văn bản PDF cho RAG (§23).
- `docker image prune -a` — xoá cả image của dự án khác trên máy.
- Đưa `ml-service` vào profile tuỳ chọn — Gateway phụ thuộc service này.
- Bỏ `mailhog` — chỉ tốn ~3MB, cần cho luồng "Quên mật khẩu".

**Thay đổi đã áp dụng:**

| Thành phần | Thay đổi | Nơi cấu hình |
|---|---|---|
| Máy ảo WSL2 | Giới hạn `memory=5GB`, `swap=4GB`, `autoMemoryReclaim=gradual` (trả page cache cho Windows khi rảnh) | `%USERPROFILE%\.wslconfig` (ngoài repo, áp dụng bằng `wsl --shutdown`) |
| MongoDB | Đã bỏ khỏi hệ thống (§34) | — |
| Kafka | `KAFKA_HEAP_OPTS=-Xms256m -Xmx384m`, `mem_limit: 768m` | `infra/docker-compose.yml` |
| ml-service | `mem_limit: 1g` | `infra/docker-compose.yml` |
| Prometheus, Alertmanager, kafka-exporter, Grafana | Chuyển sang `profiles: ["observability"]` — không chạy mặc định, bật bằng `docker compose --profile observability up -d` | `infra/docker-compose.yml` |
| Cổng `gateway` (3000), `web` (80), `minio` (9010) | Đổi sang `0.0.0.0:<cổng>` (chỉ IPv4, vẫn mở mạng LAN cho app di động) | `infra/docker-compose.yml` |

**Về cổng IPv4:** đường chuyển tiếp IPv6 của Docker Desktop bị treo sau khi container được tạo lại,
mà Windows phân giải `localhost` ra `::1` trước — trình duyệt treo (timeout) thay vì chuyển sang
`127.0.0.1`. Bỏ lắng nghe IPv6 → `::1` bị từ chối ngay, trình duyệt tự dùng IPv4. Các cổng còn lại
vốn đã chỉ mở `127.0.0.1`.

**Kết quả:** stack mặc định còn 27 service — 26 container chạy thường trực (tất cả healthy) và
`minio-init` chạy 1 lần rồi thoát; thêm 4 container nếu bật profile observability;
tổng RAM container ~1,8GB; máy ảo bị chặn ở 5GB.

**Healthcheck Kafka (bổ sung sau rà soát cuối):** mỗi lần kiểm tra khởi động 1 JVM mới (CPU vọt 140–220% trong vài giây) và trước đây lặp lại mỗi 10 giây suốt vòng đời container. Giữ nguyên lệnh kiểm tra, chỉ đổi nhịp: `start_interval: 5s` trong `start_period: 120s` (các service phụ thuộc vẫn khởi động nhanh như cũ), đã healthy thì `interval: 60s`.

**Vận hành song song nhiều agent:** máy từng bị treo phải khởi động lại khi 3 agent cùng chạy build
Docker và `npm run typecheck|lint|test|build` ở thư mục gốc. Quy ước từ 24/10/2026: mọi lệnh nặng
dùng chung 1 khoá (thư mục khoá, tạo không kèm `-Force`, chờ nếu đã tồn tại, luôn xoá sau khi xong),
`jest` chạy với `--maxWorkers=2`, build lại từng service một.

**Kafka lưu dữ liệu bền vững (bổ sung 25/10/2026):** trước đây Kafka không hề ghi dữ liệu vào volume
`kafka-data` — mỗi lần tạo lại container là mất toàn bộ topic và offset. Đã sửa bằng
`KAFKA_LOG_DIRS`, xem §26.6.

## 26. CDC (Change Data Capture) bằng Debezium — profile tuỳ chọn `cdc` *(bổ sung 25/10/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG DƯỚI TẢI** (25/10/2026). Chế độ tuỳ chọn, chỉ dùng
> cho demo ngắn — mặc định hệ thống vẫn chạy Outbox polling (§4.1). Phạm vi: chỉ `project-task-service`.

### 26.1 Nguồn gốc

Thiều Quang Thành xây dựng bản thử nghiệm trên nhánh `test-cdc` (05/09 và 25/09/2026). Nhánh được
merge vào `main` ngày 25/10/2026 (commit `51dcf6b`), sau đó sửa bổ sung theo kết quả rà soát chéo
(commit `775c518`). Kiến trúc và cách ánh xạ cột của bản thử nghiệm là đúng; 2 chi tiết cấu hình sai
khiến chưa sự kiện nào đi trọn luồng, đã sửa khi merge (§26.3). Gói việc tiếp theo của Thành:
`Script.md` §3.4.

### 26.2 Kiến trúc

```
project-task-service ── ghi outbox_events cùng transaction (không đổi, §4.1)
        │
        ▼
postgres-pt (wal_level=logical) ── WAL ──► replication slot pt_outbox_slot
                                             (pgoutput, publication pt_outbox_pub chỉ gồm outbox_events)
        │
        ▼
debezium (Kafka Connect 2.7.3) ── connector pt-outbox-connector + SMT Outbox Event Router
        │
        ▼
Kafka topic project-task.events ──► analytics-service, notification-service, ml-service (không sửa)
```

Message do CDC gửi giống message của polling: key là chuỗi `organizationId` (StringConverter), value
là JSON không kèm schema với envelope `eventId`/`eventType`/`organizationId`/`producer`/`occurredAt`
và `payload`. Khác biệt duy nhất: `occurredAt` có độ chính xác micro giây (ví dụ `...08.827000Z`), vẫn
là ISO-8601 hợp lệ. Lệnh UPDATE trên `outbox_events` (polling đánh dấu `published`) bị SMT bỏ qua
(`table.op.invalid.behavior=warn`), không sinh sự kiện.

| Thành phần | Cấu hình | Lý do |
|---|---|---|
| `debezium` | `profiles: ["cdc"]`, `HEAP_OPTS=-Xms128m -Xmx384m`, `mem_limit: 768m`, cổng `127.0.0.1:8083`, `stop_grace_period: 30s`, `OFFSET_FLUSH_INTERVAL_MS=5000` | Tắt mặc định; image mặc định `-Xmx2G` quá lớn với máy ảo 5GB (§25); REST chỉ mở cục bộ; commit offset mỗi 5 giây để `cdc-off.ps1` sớm có xác nhận |
| `postgres-pt` | `wal_level=logical`, `max_wal_senders=4`, `max_replication_slots=4`, `max_slot_wal_keep_size=512MB` | Bật logical decoding; 512MB là trần lượng WAL giữ lại **riêng cho slot** (không phải trần tổng `pg_wal`), chặn đầy đĩa khi slot bị bỏ lại |
| Connector | `snapshot.mode=no_data`, `slot.name`/`publication.name` cố định, `publication.autocreate.mode=filtered`, `heartbeat.interval.ms=10000`, `table.json.payload.null.behavior=optional_bytes` | Không gửi lại dòng outbox cũ; publication chỉ chứa bảng cần đọc; slot vẫn tiến khi không có thay đổi; giữ các trường có giá trị `null` trong `payload` giống polling |
| Mật khẩu DB | `${env:PT_DB_PASSWORD}` qua `EnvVarConfigProvider` của Kafka Connect, allowlist `PT_DB_.*` | Không ghi cứng trong `infra/debezium/register-pt-connector.json`, connector không đọc được biến môi trường khác |
| `project-task-service` | `ENABLE_OUTBOX_POLLING` (mặc định `true`), đọc qua `configuration.ts`/`ConfigService` bằng `isOutboxPollingEnabled()` | Chỉ giá trị `false` (không phân biệt hoa thường/khoảng trắng) mới tắt polling — thiếu biến thì vẫn bật, an toàn |

### 26.3 Lỗi của bản thử nghiệm, đã sửa khi merge

1. `transforms.outbox.table.field.event.timestamp=occurred_at`: SMT đòi trường kiểu INT64, còn
   `occurred_at` là `timestamptz` → task `FAILED` ngay ở sự kiện đầu tiên. Bỏ cấu hình này (timestamp
   của message Kafka lấy theo thời điểm thay đổi ở nguồn).
2. `KEY_/VALUE_CONVERTER_SCHEMAS_ENABLE` đặt ở worker không được image đọc → mọi message bị bọc
   `{"schema", "payload"}` → consumer coi là sai định dạng, đẩy vào DLQ. Chuyển converter vào cấu hình
   connector.
3. README hướng dẫn biến `OUTBOX_POLLING_ENABLED` trong khi code đọc `ENABLE_OUTBOX_POLLING`;
   `package-lock.json` của nhánh tạo bằng npm cũ làm mất 13 mục `"libc"` (giữ nguyên bản của `main`).
4. Debezium luôn chạy, không giới hạn RAM; tắt polling khiến dòng outbox mãi ở `published=false` (bật
   lại polling sẽ gửi lại hàng loạt); slot bỏ lại khiến Postgres giữ WAL vô hạn; snapshot mặc định đọc
   lại các dòng cũ — xử lý bằng profile `cdc`, 2 script ở §26.4 và cấu hình ở §26.2.

### 26.4 Bật/tắt — thứ tự bước và vì sao không mất sự kiện

Chỉ bật/tắt bằng `scripts/cdc-on.ps1` và `scripts/cdc-off.ps1` (PowerShell, chạy từ thư mục gốc repo).
Nguyên tắc chung: tại mọi thời điểm luôn có ít nhất 1 nguồn publish (polling hoặc CDC) cho mọi dòng
outbox chưa chắc chắn đã tới Kafka, và một dòng chỉ được đánh dấu `published=true` khi đã có xác nhận
nó tới Kafka. Cái giá là có thể trùng vài sự kiện quanh lúc chuyển chế độ — vô hại vì consumer
idempotent (`analytics-service` `ON CONFLICT` theo `eventId`, `notification-service` unique
`eventId + userId`).

**`cdc-on.ps1`:**
1. Bảo đảm polling đang bật (sửa trạng thái dở dang của lần chạy trước).
2. Bật `debezium` (tạo lại `postgres-pt` nếu chưa có `wal_level=logical`), chờ healthy.
3. Đăng ký connector bằng `PUT .../config` (tạo mới hoặc cập nhật, chạy lại an toàn).
4. Chờ connector và task `RUNNING`, slot `active`: từ đây mọi dòng outbox commit sau đều được CDC gửi.
5. Dòng commit **trước** khi có slot thì CDC không thấy, nên polling (vẫn đang chạy) phải gửi: lấy mốc
   T0 rồi chờ tới khi không còn dòng `published=false` nào có `created_at < T0`.
6. Lúc này mới tạo lại `project-task-service` với `ENABLE_OUTBOX_POLLING=false`.

**`cdc-off.ps1`:**
1. CDC vẫn chạy. Lấy mốc T1 = `now()`, chờ mọi transaction bắt đầu trước T1 kết thúc, rồi lấy L1 =
   vị trí WAL hiện tại: mọi dòng có `created_at < T1` (`created_at` = `now()` của transaction ghi)
   chắc chắn đã commit trước L1.
2. Ghi 1 UPDATE không đổi dữ liệu vào `outbox_events` (SMT bỏ qua) để CDC có thay đổi mới sau L1, rồi
   chờ `confirmed_flush_lsn` của slot vượt L1. Debezium chỉ xác nhận LSN sau khi Kafka Connect commit
   offset, tức mọi bản ghi trước đó đã được Kafka xác nhận.
3. Đánh dấu `published=true` cho các dòng `published=false` có `created_at < T1`. Dòng sinh sau T1 giữ
   nguyên để polling gửi (trùng ít, vô hại). Hết thời gian chờ ở bước 1–2 thì **bỏ qua** bước này:
   polling gửi lại hết (trùng nhiều hơn nhưng không mất).
4. Bật lại polling **trước** khi xoá connector — không có khoảng nào vắng cả 2 nguồn publish.
5. Dừng connector, xoá offset đã lưu, xoá connector, dừng `debezium`, xoá replication slot và
   publication.

Cả 2 script chạy lại nhiều lần đều an toàn: `cdc-on.ps1` khi CDC đã bật đầy đủ (connector `RUNNING`,
slot `active`, polling tắt) chỉ cập nhật cấu hình connector; `cdc-off.ps1` bỏ qua các bước đã xong.

### 26.5 Các lớp bảo vệ

- **Healthcheck `debezium`** phản ánh trạng thái connector: chưa có connector thì healthy; đã có thì
  connector và task 0 phải `RUNNING`. Connector chết trong lúc polling đang tắt (sự kiện dừng âm thầm)
  sẽ hiện `unhealthy` trên `docker ps` → chạy `cdc-off.ps1` để quay về polling, các dòng chưa gửi được
  polling gửi tiếp.
- **Đường tắt của `cdc-on.ps1`** chỉ áp dụng khi slot đang `active` — REST báo `RUNNING` chưa đủ chứng
  minh CDC đang đọc WAL.
- **Slot mất** (`wal_status = 'lost'`, WAL giữ cho slot vượt 512MB): `cdc-on.ps1` báo ngay "chạy
  cdc-off rồi cdc-on", polling vẫn bật.
- **Connector lỗi lúc tắt:** `cdc-off.ps1` không đánh dấu dòng nào, polling gửi lại toàn bộ dòng
  `published=false`.
- **Cờ polling đặt qua biến môi trường của shell**, không sửa `infra/.env`: nếu ai đó chạy
  `docker compose up -d` thường và container bị tạo lại, polling tự bật lại — chỉ có thể trùng sự kiện,
  không mất.
- `cdc-off.ps1` xoá offset của connector để lần bật sau bắt đầu sạch từ slot mới.

### 26.6 Lỗi Kafka không lưu dữ liệu bền vững (có từ trước, phát hiện khi rà soát CDC)

**Mức độ: CAO.** Volume `kafka-data` gắn vào `/var/lib/kafka/data`, nhưng `KAFKA_LOG_DIRS` chưa từng
được đặt nên image `apache/kafka` ghi vào `/tmp/kafka-logs` — nằm ngoài volume. Hệ quả: mỗi lần tạo lại
container Kafka là mất toàn bộ topic, offset của consumer group và metadata KRaft. `notification-service`
subscribe với `fromBeginning: false`, nên sau một lần mất offset có thể bỏ qua các sự kiện sinh ra lúc
nó chưa kết nối lại. Riêng với CDC, các topic `debezium_*` bị tạo lại với `cleanup.policy` sai khiến
Debezium khởi động lỗi liên tục. Đã sửa: `KAFKA_LOG_DIRS=/var/lib/kafka/data`; sau
`docker compose up -d --force-recreate kafka`, cả 12 topic và offset vẫn còn nguyên.

### 26.7 Số đo (25/10/2026)

| Chỉ số | Kết quả |
|---|---|
| Độ trễ tới Analytics (từ lúc `PATCH /tasks/:id/status` trả về tới khi có bản ghi trong `fact_task_events`) | Polling khoảng 2,0 giây; CDC 0,40–0,62 giây (6 mẫu) |
| RAM container `debezium` khi bật | 410–577MiB trên giới hạn 768MiB |
| Dung lượng image `debezium/connect:2.7.3.Final` | 2,2GB |
| Kiểm thử khi merge | 2 vòng ON/OFF trong lúc đổi trạng thái công việc liên tục khoảng 2 sự kiện/giây: không mất sự kiện nào (sau khi sửa lỗi converter ở §26.3) |
| Rà soát chéo — kiểm thử sống dưới tải (PowerShell 5.1) | 1.862 sự kiện, 0 mất, 0 trùng lặp lộ ra với người dùng; khởi động lại Postgres và Kafka trong lúc CDC chạy đều tự phục hồi |
| Người xác minh độc lập (sau commit `775c518`) | 416/416 sự kiện qua ON, OFF và 3 vòng phục hồi |

### 26.8 Giới hạn đã biết

- Chỉ áp dụng cho `project-task-service`; 5 service còn lại có bảng outbox vẫn chỉ chạy polling.
- Nếu `debezium` đã dừng sẵn, `cdc-off.ps1` không xoá được connector và offset (cấu hình còn trong topic
  `debezium_configs`, connector tự chạy lại ở lần bật `debezium` sau); việc phục hồi vẫn đúng nhờ 2
  script.
- Mỗi lần bật/tắt đều tạo lại `project-task-service`, API công việc/dự án gián đoạn vài giây. Trên máy
  phát triển (Docker Desktop/WSL), `wslrelay.exe` giữ `127.0.0.1` ở các cổng 3000, 80 và 9010, nên
  `localhost` có thể treo khoảng 90 giây sau khi container được tạo lại, trong khi IP LAN trả lời ngay.
  Vì vậy cần chuyển chế độ **trước** khi bắt đầu demo, không chuyển giữa chừng.
- Các topic nội bộ của Debezium (`debezium_configs`, `debezium_offsets`, `debezium_statuses`,
  `__debezium-heartbeat.pt_pg`) vẫn còn sau khi tắt CDC — dung lượng nhỏ.
- `docker compose down` thường bỏ sót container `debezium` (profile `cdc` không bật): dừng cả stack bằng
  `cdc-off.ps1` rồi `docker compose --profile cdc down`.
- 1 connector, 1 task, không có dự phòng (HA) — đủ cho mục đích minh hoạ.

---

## 27. Danh sách nhân viên & kho ảnh nhận diện *(kế hoạch chốt 26/10/2026, triển khai + kiểm thử 26/10/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI GIAI ĐOẠN 0–5, ĐÃ XÁC MINH SỐNG** (26/10/2026). Giai đoạn 6 (tuỳ chọn) chưa
> làm. §27.1–§27.15 giữ nguyên bản kế hoạch (hiện trạng §27.1 là trước khi triển khai); cách làm thực tế, chỗ
> khác kế hoạch, kết quả kiểm thử và giới hạn đã biết ở §27.16. Mục này gồm hiện trạng (có bằng
> chứng file:line), các quyết định đã chốt, thiết kế và kế hoạch theo giai đoạn. Giao diện tương ứng:
> `Wireframe.md` §16. Phạm vi xem của Manager ở các module khác do đợt "Phạm vi dữ liệu của Manager"
> (26/10/2026, làm song song) xử lý — mục này chỉ dùng chung định nghĩa phạm vi, không lập kế hoạch lại.

Mục tiêu: (1) xem hồ sơ nhân viên — thông tin cá nhân, email, số điện thoại, ảnh nhận diện;
(2) Org Admin và Manager (trong phạm vi) cập nhật/thay avatar và ảnh nhận diện, mọi người tự cập nhật
của chính mình; (3) nhân viên chỉ xem hồ sơ của chính mình; (4) nhập danh sách nhân viên kèm ảnh nhận
diện qua Excel.

### 27.1 Hiện trạng — 3 câu hỏi

**Câu 1. Kho khuôn mặt nằm ở đâu, lưu gì?**

| Hạng mục | Hiện trạng | Bằng chứng |
|---|---|---|
| Service / DB | `ml-service`, Postgres riêng `postgres-ml`/`ml_db` | `apps/ml-service/app/db.py:71-75`, §19.3 |
| Bảng / cột | `face_enrollments(user_id UUID PK, organization_id UUID, embedding DOUBLE PRECISION[] (512 chiều, đã L2-normalize), enrolled_at)` | `db.py:77-84` |
| Số bản ghi | 1/người, đăng ký lại ghi đè | `apps/ml-service/app/routes.py:153-157` |
| Ảnh mẫu gốc | **Không lưu** — ảnh chỉ đi qua bộ nhớ, chỉ còn embedding; ml-service không có MinIO | `routes.py:127-165`, `face.py:157-170` |
| Ảnh check-in/out | MinIO bucket private `hrm-attendance`, key `{orgId}/{userId}/{workDate}/checkin.{jpg,png}` (và `checkout.*`) | `infra/.env:63`, `infra/docker-compose.yml:350`, `apps/hrm-service/src/attendance/object-key.util.ts:6-15` |
| Truy cập ảnh check-in | Presigned GET 900 giây; chủ bản ghi hoặc `attendance:view` | `apps/hrm-service/src/minio/minio.service.ts:82-83`, `attendance.service.ts:303-323` |
| Thời gian lưu ảnh check-in | **Vô thời hạn** — không lifecycle, không `removeObject`, hrm-service không tiêu thụ `USER_DELETED` | grep `apps/hrm-service/src`, `infra` |
| Xoá embedding | Chỉ khi xoá vĩnh viễn tài khoản (`iam.user.deleted`); vô hiệu hoá thì **vẫn giữ** | `apps/ml-service/app/kafka_consumer.py:71-95,179-180` |

**Câu 2. Có chỉnh sửa được không, ai sửa?** Chỉ chính chủ. Cả 4 endpoint `/api/v1/ml/face/*` lấy
`ctx.user_id` từ header Gateway, không nhận `userId` mục tiêu (`routes.py:159,175,192,208`), quyền
`attendance:checkin` (`auth.py:73-75`). UI duy nhất là khối đăng ký bằng webcam ở Hồ sơ cá nhân
(`ProfileFaceEnrollmentCard.tsx`, `CheckInCamera.tsx:107-111`) — không tải ảnh từ tệp được; ô đồng ý
chỉ là state phía client, không gửi lên server (`ProfileFaceEnrollmentCard.tsx:25`). Org Admin/Manager
không có cách nào xem/sửa. `ecap-mobile` chỉ hiện họ tên/email/vai trò ở tab Hồ sơ
(`ecap-mobile/lib/features/home_shell.dart:85-115`) và không gọi verify khi chấm công.
Hồ sơ cá nhân trên web phần lớn là giả lập: avatar chỉ xem trước bằng `URL.createObjectURL`
(`ProfileIdentityCard.tsx:45-56`), số điện thoại cố định `'0912 345 678'` (`ProfileInfoCard.tsx:37`),
nút Lưu chỉ `setTimeout` 400 ms (`ProfileInfoCard.tsx:52-69`). Entity `users` không có số điện thoại,
avatar, mã nhân viên (`apps/iam-service/src/entities/user.entity.ts:7-56`); nhân viên không tự sửa được
gì (`PATCH /users/:id` cần `user:manage`, `users.controller.ts:88-89`); Manager không xem được hồ sơ
chi tiết người khác (`users.controller.ts:54-73`).

**Câu 3. Đã nhập nhân viên + ảnh từ Excel được chưa?** Nhập nhân viên: có (§19.1, `ImportEmployeesModal.tsx`
gọi tuần tự `POST /users/invite` từ trình duyệt, `ImportEmployeesModal.tsx:94-110`; cột cố định ở
`import-employees.utils.ts:13`). Nhập ảnh: **không**. Thiếu: cột/tệp ảnh, endpoint ghi khuôn mặt hộ,
chế độ cập nhật người đã có (email trùng → `EMAIL_ALREADY_USED`, `users.service.ts:92`), các trường
mới, kiểm tra chất lượng ảnh, báo cáo lỗi tải về; mật khẩu mặc định dùng chung `Password123!`
(`import-employees.utils.ts:17`).

### 27.2 Quyết định đã chốt (26/10/2026)

| # | Quyết định |
|---|---|
| Q1 | **Lưu ảnh nhận diện gốc** (để xem được) trong bucket private `ml-face-references`, mã hoá lại và xoá EXIF/GPS. Chỉ đọc qua API proxy của ml-service có kiểm tra phạm vi, `Cache-Control: no-store`, ghi nhật ký mỗi lượt xem. **Không bao giờ dùng presigned URL** cho ảnh này. Xoá khi tài khoản bị xoá, bị vô hiệu hoá, hoặc khi rút lại đồng ý. |
| Q2 | **Avatar và ảnh nhận diện là 2 tệp riêng.** Avatar ở bucket `iam-avatars`, đọc qua presigned GET TTL ngắn. Avatar không bao giờ đi vào pipeline nhận diện. |
| Q3 | **Đồng ý lưu phía server** (`face_consents`: thời điểm, phiên bản văn bản đồng ý, người thực hiện, nguồn). Tự đăng ký = ghi đồng ý. Ảnh do Org Admin/Manager tải hộ hoặc nhập Excel ở trạng thái **`PENDING_CONSENT`**, **không dùng để so khớp** cho tới khi nhân viên xác nhận trên Hồ sơ cá nhân; quá 30 ngày tự huỷ (xoá ảnh + embedding). |
| Q4 | **Phạm vi Manager = `departmentId` trong JWT/AuthContext** (đúng định nghĩa dùng chung của đợt Phạm vi dữ liệu của Manager). Manager xem/sửa **Employee** của phòng ban mình, không bao giờ Manager khác hay Org Admin. Org Admin: cả tổ chức. Employee: chính mình. Super Admin: không có dữ liệu tenant. |
| Q5 | **Cho phép tự đăng ký lại**, có ghi nhật ký. Kiểm tra trùng 1:N trong tổ chức: tương đồng ≥ 0,5 với người khác → chặn; 0,35–0,5 → cảnh báo. |
| Q6 | **Nhập = Excel + ZIP ảnh.** Ghép ảnh theo cột "Tệp ảnh", để trống thì theo email. Trình duyệt điều phối như §19.1, cộng endpoint kiểm tra trước phía server, bước xem trước trước khi ghi, báo cáo lỗi tải về. Email đã có: cập nhật số điện thoại, mã nhân viên, ảnh; không đổi vai trò/phòng ban qua import. Email mới: mời. Ảnh chuẩn hoá phía client (canvas → JPEG, mất EXIF). |
| Q7 | **Cột mật khẩu tuỳ chọn.** Để trống → sinh mật khẩu ngẫu nhiên (không ai biết) và gửi email kích hoạt. Bỏ mặc định `Password123!`. |
| Q8 | **Trường hồ sơ mới:** số điện thoại (kiểm tra định dạng Việt Nam), mã nhân viên (duy nhất trong tổ chức), avatar. Tách DTO danh sách `GET /users` (tối giản) khỏi DTO hồ sơ (có kiểm tra phạm vi). |
| Q9 | **Thời hạn lưu:** embedding + ảnh nhận diện bị xoá khi vô hiệu hoá. Job xoá ảnh chấm công sau 90 ngày là giai đoạn **tuỳ chọn** về sau. |
| Q10 | Không có công tắc bật/tắt theo tổ chức — nhận diện khuôn mặt vẫn bật như hiện nay. |
| Q11 | `ecap-mobile` ngoài phạm vi đợt này; việc tiếp theo: hiển thị avatar. |
| Q12 | Nginx `client_max_body_size 26m` đã sửa (trước đây mặc định 1 MB) — `apps/web/nginx.conf:16`. |
| Q13 | Manager xem ảnh chấm công toàn tổ chức: do đợt Phạm vi dữ liệu của Manager thu hẹp HRM về phòng ban — không lập kế hoạch lại ở đây. |
| Q14 | **Giai đoạn 0 sửa 2 lỗi có sẵn của ml-service trước mọi tính năng mới:** nạp model lúc khởi động + semaphore đồng thời 2; lọc `organization_id` ở mọi truy vấn và upsert khuôn mặt. |
| Q15 | Thay UI hồ sơ giả lập (số điện thoại cố định, nút Lưu giả, avatar chỉ xem trước) bằng API thật. |

### 27.3 Căn cứ pháp lý và giới hạn mục đích

Từ **01/01/2026**, khung pháp lý hiện hành là **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** (thông
qua 26/06/2025) và **Nghị định 356/2025/NĐ-CP** hướng dẫn luật — thay thế Nghị định 13/2023/NĐ-CP.
Dữ liệu sinh trắc học thuộc nhóm dữ liệu cá nhân nhạy cảm. Bảng dưới ánh xạ theo bản tóm tắt điều
khoản đã tra cứu — **cần đối chiếu toàn văn trước khi trích nguyên văn vào báo cáo đồ án**; các điều
cụ thể về sự đồng ý và rút lại đồng ý chưa được xác minh trực tiếp.

| Yêu cầu | Điều (theo bản tóm tắt) | Cơ chế trong hệ thống |
|---|---|---|
| Xoá khi hết mục đích / chủ thể yêu cầu | Đ.14 | Xoá khi rút đồng ý, vô hiệu hoá, xoá tài khoản; tự huỷ bản chờ sau 30 ngày (§27.11) |
| Dữ liệu người lao động, thông báo trước khi giám sát | Đ.25 | Văn bản đồng ý có phiên bản; banner + email báo khi có ảnh chờ xác nhận (§27.8) |
| Xử lý bằng AI đúng mục đích, trong phạm vi cần thiết | Đ.30 | Giới hạn mục đích bên dưới |
| Hạn chế truy cập + theo dõi truy cập dữ liệu sinh trắc | Đ.31.4(b) | Proxy có kiểm tra phạm vi, `no-store`, nhật ký `VIEW_REF` (§27.5) |
| Bộ phận/nhân sự bảo vệ DLCN; miễn trừ cho doanh nghiệp nhỏ không áp dụng khi xử lý DLCN nhạy cảm | Đ.33.2, Đ.38 | Nghĩa vụ của tổ chức khách hàng — ghi ở giới hạn đã biết (§27.14) |
| Mức phạt | Đ.8 | — |

**Giới hạn mục đích (ràng buộc kỹ thuật):** ảnh nhận diện và embedding chỉ dùng cho verify 1:1 khi
chấm công và kiểm tra trùng 1:N lúc đăng ký. Không đi vào event Kafka, outbox, CDC, chatbot (§23),
analytics/anomaly (§19), DLQ, log. Không API nào trả embedding. Payload event hồ sơ chỉ chứa
`userId` + tên trường đã đổi.

### 27.4 Mô hình dữ liệu theo service

**`iam-service` — bảng `users` (migration TypeORM mới):**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `phone_number` | `varchar(11) NULL` | Lưu dạng chuẩn `0xxxxxxxxx` |
| `employee_code` | `varchar(32) NULL` | `UNIQUE (organization_id, lower(employee_code)) WHERE employee_code IS NOT NULL` |
| `avatar_object_key` | `varchar NULL` | Key trong `iam-avatars` |
| `avatar_updated_at` | `timestamptz NULL` | |

- Bảng mới `user_profile_change_logs(id, organization_id, target_user_id, actor_id, changed_fields text[], created_at)` — chỉ tên trường, không lưu giá trị; giữ 1 năm.
- `password_reset_tokens` thêm cột `purpose` (`RESET` | `INVITE`) — token `INVITE` hạn 72 giờ.
- Event mới (outbox, topic `iam.events`):
  - `iam.user.profile_updated` `{ userId, changedFields, actorId }` — không chứa số điện thoại/ảnh.
  - `iam.user.roles_changed` `{ userId, roleLevel, actorId }` — phát trong `UsersService.update()` khi `roleIds` đổi (mirror `USER_DEPARTMENT_CHANGED`, `users.service.ts:276-277`).
  - `UserRegisteredPayload` thêm trường tuỳ chọn `roleLevel` (`ORG_ADMIN` | `MANAGER` | `EMPLOYEE`, suy từ tên vai trò — hệ thống chỉ có đúng 3 vai trò mặc định và không có endpoint tạo vai trò, xem §19.5).
  - Script 1 lần chèn outbox `iam.user.roles_changed` cho mọi user hiện có để ml-service có `roleLevel` ban đầu.

**`ml-service` — bootstrap idempotent (mirror `db.py:20-95`):**

```sql
ALTER TABLE face_enrollments ADD COLUMN IF NOT EXISTS photo_object_key TEXT NULL;
ALTER TABLE face_enrollments ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'SELF_CAMERA';
  -- SELF_CAMERA | SELF_UPLOAD | ADMIN | MANAGER | IMPORT
ALTER TABLE face_enrollments ADD COLUMN IF NOT EXISTS enrolled_by UUID NULL;
ALTER TABLE face_enrollments ADD COLUMN IF NOT EXISTS model_version TEXT NOT NULL
  DEFAULT 'yunet-2023mar+arcface-r100';
UPDATE face_enrollments SET enrolled_by = user_id WHERE enrolled_by IS NULL;

-- Bản chờ xác nhận tách bảng riêng: bản đang dùng (face_enrollments) vẫn được verify cho tới khi
-- nhân viên xác nhận bản mới; verify KHÔNG BAO GIỜ đọc bảng này.
CREATE TABLE IF NOT EXISTS face_pending_enrollments (
  user_id UUID PRIMARY KEY, organization_id UUID NOT NULL,
  embedding DOUBLE PRECISION[] NOT NULL, photo_object_key TEXT NOT NULL,
  source TEXT NOT NULL, actor_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL
);

-- Đồng ý: chỉ ghi thêm (append-only); trạng thái hiện tại = bản ghi mới nhất của user.
CREATE TABLE IF NOT EXISTS face_consents (
  id UUID PRIMARY KEY, organization_id UUID NOT NULL, user_id UUID NOT NULL,
  action TEXT NOT NULL,              -- CONSENT | CONFIRM | REJECT | WITHDRAW
  consent_text_version TEXT NULL, source TEXT NOT NULL, actor_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nhật ký: KHÔNG chứa embedding/ảnh; giữ 1 năm.
CREATE TABLE IF NOT EXISTS face_enrollment_events (
  id UUID PRIMARY KEY, organization_id UUID NOT NULL, actor_id UUID NOT NULL,
  target_user_id UUID NOT NULL,
  action TEXT NOT NULL,  -- ENROLL | RE_ENROLL | UPLOAD_PENDING | CONFIRM | REJECT | EXPIRE
                         -- | DELETE | WITHDRAW | VIEW_REF | PURGE_DEACTIVATED | PURGE_DELETED
  source TEXT NULL, correlation_id TEXT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE dim_user ADD COLUMN IF NOT EXISTS role_level TEXT NULL;  -- NULL = chưa biết → đóng (fail-closed)
```

- Mọi truy vấn/upsert khuôn mặt thêm `AND organization_id = :org`; upsert dùng
  `ON CONFLICT (user_id) DO UPDATE ... WHERE face_enrollments.organization_id = EXCLUDED.organization_id`.
- Consumer bổ sung `iam.user.deactivated` (xoá dữ liệu khuôn mặt) và `iam.user.roles_changed`
  (cập nhật `dim_user.role_level`); `_handle_user_deleted()` xoá thêm bản chờ, đồng ý và object MinIO.

**`hrm-service`:** không đổi trong các giai đoạn bắt buộc (xem giai đoạn tuỳ chọn ở §27.12).

### 27.5 Lưu trữ tệp và cách truy cập

| Tệp | Bucket (private) | Key | Ghi | Đọc |
|---|---|---|---|---|
| Avatar | `iam-avatars` (`MINIO_IAM_BUCKET`) | `{orgId}/{userId}/{uuid}.jpg` | Client cắt vuông 512 px, JPEG; server kiểm tra magic bytes JPEG/PNG/WebP, ≤ 2 MB | Presigned GET TTL ngắn (mặc định 1 giờ, `AVATAR_URL_TTL_SECONDS`), ký bằng public endpoint như `document-service`; client tải lại danh sách khi ảnh lỗi, fallback chữ viết tắt |
| Ảnh nhận diện | `ml-face-references` (`MINIO_ML_BUCKET`) | `{orgId}/{userId}/{uuid}.jpg` | ml-service giải mã → thu về ≤ 640 px → mã hoá lại JPEG bằng `cv2.imencode` (mất EXIF/GPS) | **Chỉ qua proxy** `GET /ml/face/.../photo` trả bytes, `Cache-Control: no-store`, ghi `VIEW_REF`; frontend tải bằng axios → blob URL |

- Key có UUID: ghi object mới → cập nhật DB → xoá object cũ.
- `minio-init` (`infra/docker-compose.yml:348-351`) thêm 2 lệnh `mc mb`. iam-service thêm `MinioModule`
  (chép từ hrm-service) + multer; ml-service thêm gói `minio`. Không thêm container nào (ngân sách RAM §25).
- Tệp Excel/ZIP **không bao giờ lên server** — xử lý trong bộ nhớ trình duyệt; server chỉ nhận từng ảnh đã chuẩn hoá.

### 27.6 API

**iam-service (`/api/v1/users`)** — `directory` và `me` khai báo trước `:id` để không bị `uuidParamPipe` bắt nhầm:

| Method & path | Ai | Mô tả |
|---|---|---|
| `GET /users` | Mọi người đã đăng nhập (giữ nguyên) | DTO `UserSummary` = các trường hiện có + `avatarUrl`; **không bao giờ** chứa `phoneNumber`/`employeeCode` (việc thu gọn thêm do đợt Phạm vi dữ liệu của Manager quyết định) |
| `GET /users/directory?search=&departmentId=&page=&limit=` | Org Admin: cả tổ chức; Manager: Employee phòng mình; Employee: 403 | DTO `UserProfile` đầy đủ |
| `GET /users/:id` | Chính chủ / Org Admin / Manager với Employee phòng mình | `UserProfile` |
| `PATCH /users/me` | Chính chủ | `{ phoneNumber }` |
| `PATCH /users/:id` | Org Admin (giữ `user:manage`) | DTO thêm `phoneNumber?`, `employeeCode?` |
| `PUT /users/:id/avatar`, `DELETE /users/:id/avatar` (`:id` = uuid hoặc `me`) | Chính chủ / Org Admin / Manager với Employee phòng mình | multipart `avatar` |
| `POST /users/invite` | Giữ nguyên quyền | `initialPassword` thành tuỳ chọn; thêm `phoneNumber?`, `employeeCode?`; email đã thuộc tổ chức khác → lỗi chung "Không thể dùng email này" |

**ml-service (`/api/v1/ml/face`)** — mọi lỗi trả `{ detail, errorCode }`:

| Method & path | Ai | Mô tả |
|---|---|---|
| `POST /enroll` (giữ) | Chính chủ, `attendance:checkin` | Nhận thêm `consentTextVersion` (thiếu/sai → `FACE_CONSENT_REQUIRED`); strict + 1:N; lưu ảnh; ghi `CONSENT` |
| `GET /enrollment` (giữ) | Chính chủ | `{ status, enrolledAt, source, enrolledBy, pending?: {source, actorId, expiresAt} }` với `status` ∈ `NONE`/`ACTIVE`/`PENDING_CONSENT`/`WITHDRAWN`; giữ `enrolled` = `status==ACTIVE` để tương thích |
| `GET /enrollment/photo`, `GET /enrollment/pending/photo` | Chính chủ | Proxy ảnh đang dùng / ảnh chờ |
| `POST /enrollment/confirm` | Chính chủ | `{ consentTextVersion }` → bản chờ thành bản đang dùng |
| `POST /enrollment/reject` | Chính chủ | Xoá bản chờ, ghi `REJECT` (chặn tải hộ cho tới khi tự đồng ý lại) |
| `DELETE /enrollment` (giữ) | Chính chủ | Rút lại đồng ý: xoá bản dùng + bản chờ + ảnh, ghi `WITHDRAW` |
| `POST /verify` (giữ) | Chính chủ | Chỉ đọc `face_enrollments`; bản chờ coi như `enrolled:false` |
| `GET /enrollments?userIds=a,b,c` | Org Admin / Manager (lọc theo phạm vi) | Trạng thái hàng loạt, không ảnh |
| `GET /enrollments/{userId}`, `GET /enrollments/{userId}/photo` | Org Admin / Manager trong phạm vi | Trạng thái / proxy ảnh (ghi `VIEW_REF`) |
| `PUT /enrollments/{userId}?source=ADMIN` (hoặc `IMPORT`) | Org Admin / Manager trong phạm vi | Tạo/thay **bản chờ** (hạn 30 ngày); `409 FACE_CONSENT_WITHDRAWN` nếu đã từ chối/rút; `409 USER_NOT_SYNCED`; `409 FACE_DUPLICATE` |
| `DELETE /enrollments/{userId}` | Org Admin / Manager trong phạm vi | Xoá bản dùng/bản chờ (ảnh sai) — không tính là rút đồng ý |
| `POST /inspect` | Org Admin / Manager | Kiểm tra 1 ảnh, **không lưu gì**: số mặt, kích thước, điểm, độ nét, cờ trùng (chỉ nêu `userId` nếu người trùng nằm trong phạm vi người gọi) |

Gateway: route `/api/v1/ml` đã có, multipart đi qua nguyên vẹn (`apps/gateway/src/main.ts:22-26`).

### 27.7 Phân quyền

Xác định vai trò khi kiểm tra (dùng hàm phạm vi chung của đợt Phạm vi dữ liệu của Manager khi có):
- **Org Admin** = có `user:manage` (quy ước sẵn có, `auth.py:31-36`, `users.controller.ts:67`).
- **Manager** = không có `user:manage`, `AuthContext.roles` có `Manager`, `AuthContext.departmentId` khác
  null (null → không có phạm vi). ml-service bổ sung đọc header `x-roles`, `x-department-id`.
- **Mục tiêu hợp lệ cho Manager** = cùng tổ chức, cùng phòng ban, mức vai trò `EMPLOYEE`, không phải
  chính mình. iam-service đọc trực tiếp DB; ml-service đọc `dim_user` (`department_id`, `role_level`;
  `role_level` null → từ chối).
- **Super Admin**: không endpoint nào ở trên trả dữ liệu cho Super Admin; không mở rộng `platform-admin`.

| Hành động | Org Admin | Manager → Employee phòng mình | Manager → ngoài phạm vi / Manager / Org Admin | Chính mình | Employee → người khác | Super Admin |
|---|---|---|---|---|---|---|
| Xem danh sách đầy đủ (SĐT, mã NV) | ✅ cả tổ chức | ✅ | ❌ | 👁 qua Hồ sơ | ❌ (chỉ tên + avatar qua `GET /users`) | ❌ |
| Xem ảnh nhận diện | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Sửa số điện thoại | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Sửa họ tên, mã NV, phòng ban, vai trò | ✅ (luồng có sẵn + `PATCH /users/:id`) | ❌ | ❌ | ❌ | ❌ | ❌ |
| Đổi/xoá avatar | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Tải ảnh nhận diện | ✅ → chờ xác nhận | ✅ → chờ xác nhận | ❌ | ✅ có hiệu lực ngay | ❌ | ❌ |
| Xoá ảnh nhận diện | ✅ | ✅ | ❌ | ✅ (= rút đồng ý) | ❌ | ❌ |
| Nhập Excel | ✅ | ✅ chỉ Employee phòng mình, chỉ ảnh với người đã có | ❌ | — | ❌ | ❌ |
| Đổi email | ❌ (không có luồng) | ❌ | ❌ | ❌ | ❌ | ❌ |

Org Admin sửa được Org Admin khác — có nhật ký. Mọi thao tác ghi đều kiểm tra lại phạm vi ở server.

### 27.8 Luồng đồng ý và trạng thái

```
                    tự đăng ký (tick đồng ý v1)
      ┌──────────────────────────────────────────────────┐
      │                                                  ▼
  [NONE] ──Admin/Manager/Import tải ảnh──▶ [PENDING_CONSENT] ──nhân viên xác nhận──▶ [ACTIVE]
      ▲                                     │    │                                │
      │                       quá 30 ngày ◀─┘    └─▶ nhân viên từ chối             │ nhân viên xoá
      │                       (xoá ảnh+vector)       (xoá, ghi REJECT)             │ (rút đồng ý)
      │                                                   │                        ▼
      │   vô hiệu hoá / xoá tài khoản (từ mọi trạng thái)  └──────────────▶ [WITHDRAWN]
      └─────────────────────────────────────────────────────────────────── (chặn tải hộ: 409;
                                                                           chỉ chính chủ tự đăng ký lại)
```

- `ACTIVE` + có bản chờ: bản đang dùng vẫn được verify; xác nhận thì thay, từ chối thì giữ bản cũ.
- Banner trên web (Topbar/Hồ sơ) khi `GET /ml/face/enrollment` trả bản chờ — không cần producer Kafka
  mới ở ml-service. Người mới nhập còn nhận email kích hoạt có nhắc việc xác nhận (§27.9).
- Văn bản đồng ý có phiên bản (`face-consent-v1`), nêu đúng mục đích (chỉ cảnh báo mềm khi chấm công),
  nói rõ ảnh được lưu và Org Admin/Manager phòng ban xem được, và **từ chối không ảnh hưởng gì tới việc
  chấm công** (vẫn giữ nguyên tắc "không bao giờ chặn" của §24 — đây là phương án không sinh trắc).
- Vô hiệu hoá rồi kích hoạt lại → `NONE`, phải đăng ký và đồng ý lại.

### 27.9 Nhập Excel + ZIP

**Cột mẫu** (hợp đồng dữ liệu tiếng Việt cố định, `i18n-lint-ignore` như §19.1):

| Họ và tên | Email | Số điện thoại | Mã nhân viên | Phòng ban | Vai trò | Mật khẩu | Tệp ảnh |
|---|---|---|---|---|---|---|---|
| Nguyễn Văn An | an.nguyen@congty.vn | 0912345678 | NV001 | Kinh doanh | Employee | *(trống)* | an.nguyen.jpg |
| Trần Thị Bình | binh.tran@congty.vn | 0283 812 3456 | NV002 | Kỹ thuật | Employee | *(trống)* | *(trống → tìm `binh.tran@congty.vn.jpg`)* |

**Bố cục ZIP:**

```
anh-nhan-vien.zip
├── an.nguyen.jpg                 ← khớp cột "Tệp ảnh" dòng 2
├── binh.tran@congty.vn.png       ← dòng 3 để trống "Tệp ảnh" → khớp theo email
├── phong-ky-thuat/chi.le.jpg     ← chỉ lấy tên tệp (bỏ thư mục) → vẫn khớp "chi.le.jpg"
└── __MACOSX/...                  ← bỏ qua (cùng tệp ẩn)
```

Ghép không phân biệt hoa thường; 2 tệp cùng tên ở 2 thư mục → lỗi "tên tệp ảnh trùng" cho dòng dùng tên đó.
Giới hạn: Excel ≤ 2 MB và ≤ 300 dòng; ZIP ≤ 500 tệp, tổng giải nén ≤ 200 MB (kiểm tra kích thước khai báo
trước khi giải nén — chống zip bomb), mỗi ảnh gốc ≤ 5 MB, chỉ `.jpg/.jpeg/.png`; HEIC → lỗi theo dòng.

**Luồng 4 bước (trình duyệt điều phối, gửi tuần tự):**
1. **Tệp:** SheetJS (bản CDN đã vá, §19.1) + JSZip. Ảnh chuẩn hoá: `createImageBitmap(file, { imageOrientation: 'from-image' })` → canvas, cạnh dài ≤ 1280 px → JPEG 0,9 (sửa xoay, mất EXIF, ≤ 1 MB).
2. **Xem trước:** kiểm tra phía client (email, số điện thoại, trùng email/mã NV/tên tệp trong file, thiếu tệp, ảnh không khớp dòng nào); phân loại theo `GET /users/directory` (Mời mới / Cập nhật / Ngoài phạm vi); gọi `POST /ml/face/inspect` cho từng ảnh (≤ 2 request/giây) → số mặt, chất lượng, trùng với người đã có. Thumbnail là blob URL cục bộ.
3. **Ghi:** mỗi dòng 2 bước độc lập — **Tài khoản** (mời mới; hoặc Org Admin `PATCH /users/:id` cập nhật số điện thoại/mã NV — Manager bỏ qua 2 cột này) rồi **Ảnh** (`PUT /ml/face/enrollments/{userId}?source=IMPORT`). `409 USER_NOT_SYNCED` → thử lại sau 2/4/8/16 giây (tối đa ~30 giây); `429` → chờ theo `Retry-After`. Tổng tốc độ ≤ 2–3 request/giây (giới hạn Gateway 300/phút/người, `apps/gateway/src/config/configuration.ts:34`).
4. **Kết quả:** trạng thái riêng Tài khoản/Ảnh từng dòng; "Thử lại các bước lỗi" (chạy lại = upsert theo email, bỏ qua phần đã xong); tải `.xlsx` lỗi = cột gốc + `Kết quả tài khoản` + `Kết quả ảnh` + `Lý do` (không chứa mật khẩu); nhắc xoá tệp nguồn sau khi nhập.

**Người đã có vs người mới:**
- Email mới → `POST /users/invite`. Manager mời: phòng ban ép về phòng mình, cột Vai trò bị bỏ qua (giữ hành vi §19.1).
- Email đã có trong tổ chức → chỉ cập nhật số điện thoại, mã NV (Org Admin), ảnh; Họ tên/Phòng ban/Vai trò/Mật khẩu bị bỏ qua, có ghi chú trên dòng. Ô trống = giữ nguyên.
- Email thuộc tổ chức khác → lỗi chung "Không thể dùng email này" (không lộ là đã có ở tổ chức khác).
- Người đã có ảnh đang dùng → ảnh mới thành bản chờ; ảnh cũ vẫn dùng tới khi nhân viên xác nhận.
- Người đã từ chối/rút đồng ý → dòng ảnh bị bỏ qua với lý do rõ ràng.
- Ảnh khuôn mặt **không** được dùng làm avatar; import không đổi avatar.

**Email kích hoạt (Q7):** `initialPassword` trống → iam-service đặt mật khẩu ngẫu nhiên 32 byte (không
hiển thị, không lưu ở đâu), tạo token `INVITE` hạn 72 giờ, gửi email có liên kết
`/reset-password?token=...` (tái dùng trang và `EmailService` sẵn có, `auth.service.ts:414-417`). Email
**không chứa mật khẩu**; nếu có ảnh nhận diện được tải kèm thì nhắc xác nhận trên Hồ sơ trong 30 ngày.

### 27.10 Quy tắc kiểm tra hợp lệ

| Đối tượng | Quy tắc | Mã lỗi / mức |
|---|---|---|
| Ảnh nhận diện — định dạng | JPEG đã chuẩn hoá (server giữ kiểm tra SOI/EOI, `face.py:140-145`), ≤ 5 MB (`routes.py:28`) | `FACE_INVALID_IMAGE` (lỗi) |
| Ảnh nhận diện — số mặt (chế độ strict cho **mọi** luồng đăng ký; verify giữ hành vi mềm) | Đúng 1 mặt điểm YuNet ≥ 0,9; mặt khác điểm ≥ 0,7 và rộng ≥ 25% mặt chính → nhiều mặt | `FACE_NONE`, `FACE_MULTIPLE` (lỗi) |
| Ảnh nhận diện — kích thước mặt | Cao ≥ 80 px sau khi thu về 640 px | `FACE_TOO_SMALL` (lỗi) |
| Ảnh nhận diện — độ nét | Phương sai Laplacian dưới ngưỡng | `FACE_LOW_QUALITY` (**cảnh báo** — ngưỡng chưa tinh chỉnh) |
| Trùng 1:N | So với bản dùng + bản chờ của cả tổ chức, trừ chính người đó: ≥ 0,5 | `FACE_DUPLICATE` (chặn) |
| | 0,35–0,5 | `FACE_POSSIBLE_DUPLICATE` (cảnh báo) |
| Avatar | JPEG/PNG/WebP (magic bytes), ≤ 2 MB, ≥ 128 px; không kiểm tra khuôn mặt | `AVATAR_INVALID` |
| Số điện thoại | Bỏ khoảng trắng/dấu chấm/gạch, `+84` → `0`; di động `^0[35789]\d{8}$` hoặc cố định `^02\d{9}$` | `PHONE_INVALID` |
| Mã nhân viên | `^[A-Za-z0-9._-]{1,32}$`, duy nhất trong tổ chức (không phân biệt hoa thường) | `EMPLOYEE_CODE_TAKEN` |
| Email | Regex hiện có; trùng trong file → lỗi dòng | `EMAIL_INVALID`, `EMAIL_DUPLICATE_IN_FILE` |

Kiểm tra trùng giữa 2 dòng trong cùng 1 file diễn ra ở bước Ghi (dòng sau so với bản chờ của dòng trước),
vì `/inspect` không giữ và không trả embedding.

### 27.11 Vòng đời dữ liệu

| Sự kiện | iam-service | ml-service | hrm-service |
|---|---|---|---|
| Tự đăng ký / đăng ký lại | — | Bản dùng mới, ảnh cũ xoá, `CONSENT` + `ENROLL`/`RE_ENROLL` | — |
| Tải hộ / nhập | — | Bản chờ, hạn 30 ngày, `UPLOAD_PENDING` | — |
| Xác nhận / từ chối / quá hạn | — | Chuyển bản chờ thành bản dùng / xoá (`REJECT`) / job mỗi giờ trong `lifespan` xoá (`EXPIRE`) | — |
| Rút đồng ý | — | Xoá bản dùng + bản chờ + ảnh, `WITHDRAW` | — |
| Đổi phòng ban | `USER_DEPARTMENT_CHANGED` (có sẵn) | `dim_user` cập nhật; dữ liệu khuôn mặt giữ nguyên | — |
| Đổi vai trò | `iam.user.roles_changed` | `dim_user.role_level` | — |
| Vô hiệu hoá | Giữ avatar | Xoá bản dùng + bản chờ + ảnh (`PURGE_DEACTIVATED`) | — |
| Xoá vĩnh viễn | Xoá object avatar trong `remove()` (`users.service.ts:396-425`) | Xoá mọi dữ liệu khuôn mặt + đồng ý (`PURGE_DELETED`) | Giai đoạn tuỳ chọn: xoá ảnh chấm công |
| Nhật ký | `user_profile_change_logs` 1 năm | `face_enrollment_events` 1 năm | — |
| Ảnh chấm công | — | — | Giai đoạn tuỳ chọn: hết hạn sau 90 ngày, giữ điểm/cờ |

### 27.12 Kế hoạch triển khai theo giai đoạn

| GĐ | Nội dung | Tiêu chí nghiệm thu | Ước lượng |
|---|---|---|---|
| **0** | Sửa lỗi có sẵn ở ml-service (Q14): nạp YuNet + ArcFace trong `lifespan` (hiện khởi tạo lười, không khoá, `face.py:60-71` — 2 request đầu có thể nạp 2 lần model 261 MB dưới giới hạn 1 GB, `docker-compose.yml:807`); bọc pipeline bằng `threading.Semaphore(2)` (detector dùng chung `setInputSize()` + `detect()` không nguyên tử, `face.py:78-80`); thêm `organization_id` vào mọi truy vấn/upsert (`routes.py:153-159,175,192,208`) | 10 lượt enroll đồng thời: không OOM, kết quả đúng; test xuyên tenant: user tổ chức A không đọc/ghi/xoá được bản của tổ chức B; `pytest` sạch | 1 |
| **1** | iam-service hồ sơ thật + avatar: migration, `MinioModule`, endpoint §27.6, tách `UserSummary`/`UserProfile`, kiểm tra phạm vi Manager, nhật ký hồ sơ, 2 event + script `roleLevel` ban đầu, `invite` với mật khẩu tuỳ chọn + email kích hoạt. Web: Hồ sơ cá nhân dùng API thật (Q15), `Avatar` nhận `src` + fallback, i18n vi/en/ja | `GET /users` không có `phoneNumber`/`employeeCode`; ma trận §27.7 đúng ở iam (test); avatar hiện ở Topbar/danh sách; nút Lưu ghi DB thật | 3 |
| **2** | ml-service kho ảnh nhận diện + đồng ý: bucket, bootstrap §27.4, strict + 1:N, endpoint §27.6, đọc `x-roles`/`x-department-id`, consumer `deactivated`/`roles_changed`, job quá hạn, `errorCode` | Đủ ma trận RBAC + trạng thái §27.8 bằng test; bản chờ không bao giờ được verify; ảnh chỉ đọc qua proxy (`no-store`, có `VIEW_REF`); vô hiệu hoá xoá cả object MinIO | 3,5 |
| **3** | Web danh sách nhân viên (mở rộng Quản trị > Thành viên, không tạo trang mới), drawer Hồ sơ nhân viên, panel ảnh nhận diện, xác nhận đồng ý + banner trên Hồ sơ, tải ảnh từ tệp cho chính chủ | Manager chỉ thấy Employee phòng mình; Employee không vào được; luồng xác nhận/từ chối chạy thật qua Gateway | 2 |
| **4** | Trình nhập Excel + ZIP (§27.9) | File mẫu 50 dòng + ZIP nhập thành công; chạy lại không tạo trùng; tệp lỗi tải về mở được và nhập lại được; zip bomb/zip-slip bị chặn | 3 |
| **5** | Kiểm thử tổng hợp + tài liệu: job `pytest` cho ml-service trong CI (tải model theo SHA256 như `Dockerfile`, có cache — không làm được thì ghi giới hạn); kiểm thử sống qua Gateway trên tổ chức thử nghiệm riêng; cập nhật §5, §24, `Wireframe.md` §16 thành "đã triển khai"; đo `docker stats` trước/sau | Gate `typecheck`/`lint`/`lint:i18n-strings`/`test`/`build` sạch; số đo RAM ghi lại | 1,5 |
| 6 *(tuỳ chọn)* | hrm-service: tiêu thụ `USER_DELETED` để xoá ảnh chấm công + MinIO ILM 90 ngày; thông báo cho chủ thể khi người khác đổi avatar (`iam.user.profile_updated` → notification-service); `ecap-mobile` hiện avatar (Q11); mã hoá embedding | Theo từng hạng mục | 2–3 |

Tổng bắt buộc (GĐ 0–5): **≈ 14 người-ngày**. GĐ 1 và GĐ 2 làm song song được (khác service); GĐ 3 cần
cả hai; GĐ 4 cần GĐ 3. Lệnh nặng chạy tuần tự qua 1 khoá dùng chung, `jest --maxWorkers=2` (§25).

### 27.13 Chiến lược kiểm thử

- **Ma trận RBAC** (jest ở iam, pytest ở ml): chính chủ; Manager → Employee phòng mình / phòng khác /
  Manager cùng phòng / Org Admin; Manager không có `departmentId`; Org Admin cùng và khác tổ chức;
  Super Admin → 403 ở mọi endpoint mới; `dim_user.role_level` null → từ chối.
- **Xuyên tenant** ở ml-service (GĐ 0) — bắt buộc, chạy trên `postgres-ml` thật như test tích hợp §19.3.
- **Trạng thái đồng ý:** bản chờ không được verify; xác nhận/từ chối/quá hạn; rút đồng ý rồi tải hộ → 409;
  vô hiệu hoá/xoá tài khoản dọn sạch DB + object MinIO.
- **Pipeline:** fixture sinh bằng script từ ảnh mẫu sẵn có (1 mặt, 2 mặt, 0 mặt sinh bằng code, PNG,
  JPEG có dữ liệu sau EOI, JPEG có EXIF Orientation=6) — không commit ảnh người thật; trùng 1:N ở 2 ngưỡng;
  10 lượt đồng thời. Xác minh lại giấy phép của ảnh mẫu trước khi đưa vào báo cáo.
- **Import (vitest):** ghép tệp theo cột/email, chuẩn hoá số điện thoại, giới hạn ZIP, chạy lại idempotent;
  `.xlsx`/`.zip` sinh trong test.
- **Hợp đồng DTO:** `GET /users` không chứa `phoneNumber`; payload event không chứa giá trị nhạy cảm.
- Giữ nguyên ngưỡng coverage hiện có, bù test thay vì hạ ngưỡng (quy ước §10/§11).

### 27.14 Rủi ro, giới hạn đã biết và phương án đã loại

**Rủi ro / giới hạn đã biết:**
- Ảnh hồ sơ do quản trị tải (chính diện, có thể cũ) khác ảnh webcam lúc chấm công → điểm thấp hơn; ngưỡng
  0,35 vốn chưa tinh chỉnh (`face.py:14-16,49`). Theo dõi tỉ lệ "không khớp" theo `source` khi demo.
- `departmentId` trong JWT có thể cũ tới 15 phút sau khi đổi phòng ban; `dim_user` của ml-service trễ
  theo Kafka. Chấp nhận, iam-service tra DB cho phía mục tiêu.
- Embedding lưu dạng mảng số thực không mã hoá (nằm trong backup `ml_db`) — chỉ có biện pháp tối thiểu.
- Người giống nhau/sinh đôi có thể bị chặn bởi ngưỡng 1:N 0,5 — không có cơ chế ghi đè; người đó không
  dùng nhận diện (chấm công vẫn bình thường).
- Nhân viên A tự đăng ký ảnh của B khi B **chưa** đăng ký → 1:N không phát hiện được; giảm thiểu bằng
  việc Manager xem được ảnh nhận diện + nhật ký.
- Điểm khớp của các lượt chấm công cũ không gắn với phiên bản mẫu đã dùng — đối chiếu qua thời điểm trong
  `face_enrollment_events`.
- Import phụ thuộc tab trình duyệt còn mở (mất tiến độ nếu đóng tab; chạy lại an toàn nhờ idempotent).
- Nghĩa vụ chỉ định bộ phận/nhân sự bảo vệ DLCN (Đ.33.2/Đ.38) thuộc về tổ chức khách hàng, hệ thống
  không kiểm soát.
- Trong quan hệ lao động, sự đồng ý dễ bị coi là không tự nguyện — giảm thiểu bằng việc từ chối không có
  hệ quả gì với chấm công.

**Phương án đã loại:**

| Phương án | Lý do loại |
|---|---|
| Excel nhúng ảnh | SheetJS bản cộng đồng không trích ảnh; ảnh "Place in Cell" nằm trong `richData`; Excel nén ảnh khi lưu |
| Không lưu ảnh gốc, chỉ trạng thái | Mâu thuẫn yêu cầu "xem ảnh nhận diện" (Q1); thay bằng các biện pháp bảo vệ ở §27.5 |
| Presigned URL (kể cả TTL 60 giây) cho ảnh nhận diện | URL còn hiệu lực ai cầm cũng xem được, không ghi được nhật ký từng lượt xem |
| Công tắc bật/tắt theo tổ chức, mặc định tắt | Q10 |
| Phạm vi Manager theo `departments.manager_id` | Q4 — thống nhất 1 định nghĩa toàn hệ thống |
| Permission mới (vd `user:profile_manage`) | Phạm vi theo vai trò + phòng ban đã đủ; tránh việc phải cấp bù cho vai trò đã seed của tổ chức cũ (§19.5) |
| Tự đăng ký lại phải khớp mẫu cũ, nếu không thì chờ duyệt; giới hạn 3 lần/30 ngày | Q5 — thêm 1 luồng duyệt cho Manager; 1:N + nhật ký + ảnh xem được là đủ cho phạm vi đồ án |
| Job nhập phía server / endpoint gửi nhiều ảnh 1 lần | Tốn thêm thành phần, request dài dễ chạm timeout 120 giây của nhóm `/ml`; gửi tuần tự từng ảnh giữ lỗi theo dòng đơn giản |
| Hiển thị mật khẩu sinh ngẫu nhiên 1 lần trong báo cáo | Thay bằng email kích hoạt (Q7) — mật khẩu không xuất hiện ở đâu |
| Mặc định "bỏ qua" email đã có khi nhập | Q6 — cập nhật số điện thoại/mã NV/ảnh |
| Dùng ảnh nhận diện làm avatar | Trộn mục đích; ảnh sinh trắc sẽ lộ ra mọi màn hình |
| Mã hoá embedding AES-GCM trong đợt này | Quản lý khoá phức tạp so với phạm vi đồ án — ghi giới hạn, để giai đoạn tuỳ chọn |
| Lưu phiên bản mẫu vào bản ghi chấm công (hrm) | Đổi schema hrm chỉ để truy vết; nhật ký thời điểm ở ml-service là đủ |
| Đưa `ecap-mobile` vào đợt này | Q11 |

### 27.15 Đối chiếu rà soát phản biện độc lập (42 mục, 26/10/2026)

| Mục | Nội dung | Xử lý |
|---|---|---|
| 1 | Căn cứ pháp lý lỗi thời | Nhận — §27.3, ghi chú ở cuối §24 |
| 2 | Không có đồng ý khi tải hộ | Nhận — Q3, §27.8 |
| 3 | Giới hạn mục đích | Nhận — §27.3 |
| 4 | Thời hạn lưu | Nhận một phần — vô hiệu hoá xoá (Q9); ảnh chấm công 90 ngày + hrm `USER_DELETED` → GĐ 6 |
| 5 | Rút đồng ý bị vô hiệu bởi tải hộ | Nhận — `409 FACE_CONSENT_WITHDRAWN` |
| 6 | Không có nhật ký | Nhận — 2 bảng nhật ký; báo cho chủ thể: ảnh qua banner (GĐ 3), avatar → GĐ 6 |
| 7 | Công tắc theo tổ chức, mặc định tắt | **Loại** (Q10); nghĩa vụ SME ghi ở giới hạn |
| 8 | Mặc định không lưu ảnh gốc | **Loại** (Q1); nhận các biện pháp bảo vệ, chặt hơn (proxy thay presigned) |
| 9 | Presigned URL | Nhận cho avatar; ảnh nhận diện dùng proxy |
| 10 | Embedding thô | Nhận phần tối thiểu; mã hoá **loại** khỏi đợt này |
| 11 | File nhập nhạy cảm | Nhận; "hiện mật khẩu 1 lần" thay bằng email kích hoạt |
| 12 | Excel nhúng ảnh | Nhận — Excel + ZIP |
| 13 | Định dạng ảnh/EXIF | Nhận — chuẩn hoá client |
| 14 | 0/2+ mặt, chất lượng | Nhận — strict cho mọi luồng đăng ký; độ nét chỉ cảnh báo |
| 15 | Trùng 1:N | Nhận theo ngưỡng Q5; trùng trong file kiểm tra ở bước Ghi |
| 16 | Email trùng xuyên tenant | Nhận thông báo chung; "mặc định bỏ qua" **loại** (Q6) |
| 17 | Không idempotent | Nhận |
| 18 | Race với `dim_user` | Nhận — `409 USER_NOT_SYNCED` + backoff |
| 19 | Email mời | Nhận — không chứa mật khẩu |
| 20 | Xem trước phía server | Nhận — `POST /ml/face/inspect` |
| 21 | Đa luồng/OOM | Nhận — GĐ 0 |
| 22 | Rate limit/timeout | Nhận giới hạn tốc độ + xử lý 429; endpoint gửi nhiều ảnh **loại**; import không đụng avatar |
| 23 | Nginx 1 MB | Đã sửa (Q12); MinIO + multer cho iam ở GĐ 1 |
| 24 | Ngân sách RAM | Nhận — không thêm container |
| 25 | Xuyên tenant khi tải hộ | Nhận — GĐ 0 |
| 26 | 3 nghĩa "phòng ban của Manager" | **Loại** khuyến nghị dùng `managerId` (Q4); độ trễ JWT ghi giới hạn |
| 27 | Ai sửa ai | Nhận — §27.7 |
| 28 | `GET /users` mở | Nhận — tách DTO |
| 29 | Gian lận tự đăng ký lại | Nhận 1:N + nhật ký; khớp-mẫu-cũ/duyệt/giới hạn lần **loại** (Q5) |
| 30 | Permission mới | **Loại** |
| 31 | Manager xem ảnh chấm công toàn tổ chức | Chuyển đợt Phạm vi dữ liệu của Manager (Q13) |
| 32 | Đổi phòng ban/người phụ trách | Nhận — giới hạn đã biết; dữ liệu khuôn mặt giữ khi chuyển phòng |
| 33 | Super Admin | Nhận — test 403 |
| 34 | Dọn dẹp xoá/vô hiệu hoá | Nhận; phần hrm → GĐ 6 |
| 35 | Điểm cũ sau đăng ký lại | Nhận dạng giới hạn đã biết |
| 36 | Mobile | **Hoãn** (Q11) |
| 37 | Vị trí trên web | Nhận — mở rộng Thành viên + drawer; `Avatar` nhận `src` |
| 38 | i18n | Nhận — kèm `errorCode` từ ml-service |
| 39 | Trường hồ sơ | Nhận — ma trận sửa trường; nhận cả số cố định `02x` |
| 40 | PII trong event/DLQ | Nhận |
| 41 | CI không chạy ml-service | Nhận — GĐ 5 |
| 42 | Ma trận test | Nhận — §27.13 |

### 27.16 Kết quả triển khai (26/10/2026)

**Đã làm theo kế hoạch (GĐ 0–5):**

- **GĐ 0 — ml-service:** nạp YuNet + ArcFace 1 lần trong `lifespan` (`preload_models()`), giữ khởi tạo lười
  có khoá kiểm tra 2 lần; `threading.Semaphore(2)` bọc pipeline. Mọi truy vấn/upsert khuôn mặt có
  `organization_id`; upsert khác tổ chức trả `409 FACE_ORG_MISMATCH`.
- **GĐ 1 — iam-service:** cột `phone_number`, `employee_code` (lưu chữ hoa), `avatar_object_key`,
  `avatar_updated_at`; bảng `user_profile_change_logs` (chỉ tên trường, xoá sau 1 năm). API
  `GET /users/directory`, `PATCH /users/me`, `PUT|DELETE /users/:id/avatar` (`:id` = uuid hoặc `me`),
  `PATCH /users/:id` thêm SĐT/mã NV, `POST /users/invite` mật khẩu tuỳ chọn + email kích hoạt (token
  `INVITE` 72 giờ). `GET /users` không bao giờ có `phoneNumber`/`employeeCode`. 2 event mới
  `iam.user.profile_updated`, `iam.user.roles_changed`.
- **GĐ 2 — ml-service:** bucket private `ml-face-references` (ảnh thu về ≤ 640px, mã hoá lại bằng OpenCV nên
  mất EXIF/GPS), chỉ đọc qua proxy `no-store` có nhật ký `VIEW_REF`; `face_consents`,
  `face_pending_enrollments` (tự huỷ sau 30 ngày, job mỗi giờ), `face_enrollment_events`. Kiểm tra strict cho
  mọi luồng đăng ký, trùng 1:N (≥ 0,5 chặn, 0,35–0,5 cảnh báo). Vô hiệu hoá/xoá tài khoản xoá bản dùng, bản
  chờ, đồng ý và object MinIO.
- **GĐ 3 — web:** tab Quản trị > "Danh sách nhân viên", cửa sổ Hồ sơ nhân viên, panel ảnh nhận diện 4 trạng
  thái, hộp đồng ý + banner chờ xác nhận. Hồ sơ cá nhân dùng API thật (bỏ SĐT cố định, nút Lưu giả, mã NV
  bịa từ id).
- **GĐ 4 — trình nhập Excel + ZIP** 4 bước: xem trước có phân loại, `/inspect` từng ảnh, ghi Tài khoản rồi
  Ảnh, thử lại khi `USER_NOT_SYNCED`/429, tạm dừng/tiếp tục, báo cáo lỗi `.xlsx` không chứa mật khẩu. Bỏ mặc
  định `Password123!`.
- **GĐ 5:** job CI mới `ml-service-test` (pytest, Postgres service, tải model và ảnh mẫu theo SHA256 ghim,
  có cache); kịch bản sống `scripts/mock-data/10-employee-directory.js` (xem `Mock_data.md`).

**Khác kế hoạch:**

| Kế hoạch | Thực tế | Lý do |
|---|---|---|
| Chỉ `Semaphore(2)` | Thêm khoá riêng quanh `setInputSize()` + `detect()` | Semaphore 2 vẫn cho 2 luồng dùng chung 1 detector |
| Unique `(org, lower(code))` | Lưu mã NV chữ hoa + unique index thường `uq_users_org_employee_code` | `synchronize: true` không quản lý index biểu thức |
| Script 1 lần gán `roleLevel` | Resync lúc iam khởi động phát `roles_changed` cho mọi user | Tự lành, idempotent, không cần chạy tay |
| Drawer Hồ sơ nhân viên | Dùng `Modal` có sẵn | Tối giản, không viết thành phần trượt mới |
| JSZip | `fflate` (đã có trong lock qua jspdf) | Biết kích thước khai báo trước khi giải nén → chặn zip bomb đơn giản |
| — | Thêm `DELETE /enrollments/{id}?pending=true` | Huỷ riêng ảnh chờ, không xoá ảnh đang dùng |
| — | `malloc_trim(0)` sau khi nạp model | glibc giữ ~290 MB đã free sau khi onnxruntime phân tích model |
| Ảnh mẫu `largest_selfie.jpg` (opencv_zoo) | Ảnh tổ bay STS-130 của NASA (phạm vi công cộng), URL + SHA256 ghim | Ảnh opencv_zoo là ảnh đầu ra đã vẽ khung/điểm mốc |

**Lỗi tìm được ở vòng kiểm thử độc lập, đã sửa:**

1. **(CAO, toàn hệ thống) Giả mạo header nội bộ qua Gateway.** http-proxy chép nguyên header của client;
   Gateway chỉ ghi đè header nó đặt, nên khi JWT không có phòng ban, `x-department-id` do client tự khai lọt
   xuống service. Manager chưa có phòng ban đọc được danh sách nhân viên/ảnh chờ của phòng khác. Sửa:
   `stripTrustedHeaders()` (`apps/gateway/src/proxy/inject-auth-headers.ts`) xoá mọi header tin cậy
   (`INTERNAL_AUTH_HEADERS`, `x-internal-secret` và mọi header tiền tố `x-internal-*`, `x-user-*`, `x-org-*`,
   `x-organization-*`) trước khi đặt lại từ JWT, áp dụng cả proxy WebSocket. Xem thêm §6.
2. Tải ảnh hộ cho tài khoản đã vô hiệu hoá → nay `409 USER_INACTIVE` (`dim_user.is_active`, event mới
   `iam.user.reactivated`).
3. Avatar gửi thẳng API giữ EXIF/GPS → `stripImageMetadata()` ở iam bỏ khối metadata JPEG/PNG/WebP.
4. Người do Manager mời có 0 vai trò → `invite()` gán vai trò "Employee"; user cũ được gán bù lúc iam khởi
   động (`backfillDefaultRoles()`, idempotent).
5. Đổi mật khẩu ở Hồ sơ là giả lập → `PATCH /users/me/password` thật (kiểm tra mật khẩu hiện tại, thu hồi mọi
   refresh token).
6. Kích hoạt lại tài khoản vẫn 401 → `reactivate()` xoá bản ghi thu hồi của tài khoản (nay là bảng `revoked_users`, §34).
7. UX trình nhập: dòng trùng chỉ đánh lỗi từ dòng thứ 2, ô ảnh dòng lỗi không treo "Đang kiểm tra…", nút
   báo cáo lỗi chỉ hiện khi có lỗi.
8. Ảnh mẫu CI là ảnh đã vẽ khung → đổi ảnh (bảng trên).

**Kết quả kiểm thử (26/10/2026):**

- pytest ml-service 64 test (strict, 2 ngưỡng 1:N, 10 lượt đồng thời cho kết quả giống chạy tuần tự, RBAC,
  đồng ý/bản chờ, xuyên tenant trên `postgres-ml` thật, job quá hạn, purge qua Kafka). Ảnh test sinh bằng code
  từ ảnh mẫu, không commit ảnh người thật.
- jest Gateway 42 test (gồm các ca giả mạo header); jest iam thêm ma trận avatar/danh sách/DTO/SĐT/mã NV/mời;
  vitest web thêm test trình nhập (ghép tệp, giới hạn ZIP, zip bomb, báo cáo lỗi).
- Kiểm thử sống qua Gateway `127.0.0.1:3000`: `10-employee-directory.js` **45/45**; hồi quy `01`–`07`
  **195/195**; 10 kiểu giả mạo header (hoa thường lẫn lộn, header trùng, `x-roles`, `x-department-id`,
  `x-organization-id`, `x-user-id`, `x-internal-secret`, Manager giả phòng ban, Analytics phòng khác)
  **10/10** bị chặn.
- RAM ml-service (`mem_limit` 1 GB): 579 MiB sau khởi động, 645 MiB khi 10 request `/inspect` đồng thời qua
  Gateway (1,8 giây cho cả 10), khoảng 700 MiB sau cả kịch bản sống; không OOM, không khởi động lại. Một lượt
  `/inspect`: 100–160 ms.
- Gate tương đương CI (TZ=UTC, 27/10/2026): `typecheck`, `lint` (0 lỗi), `lint:i18n-strings`,
  `test:coverage` (1.276 test jest/vitest ở 15 workspace, đạt ngưỡng), `build` — đều qua. Chạy lại kịch bản 10
  với ảnh sinh từ ảnh mẫu NASA: 45/45.

**Giới hạn đã biết:**

- Giai đoạn 6 chưa làm: ảnh chấm công vẫn lưu vô thời hạn, hrm chưa tiêu thụ `USER_DELETED`, chưa báo cho
  chủ thể khi người khác đổi avatar, `ecap-mobile` chưa hiện avatar, embedding chưa mã hoá.
- Lọc "Ảnh nhận diện" trong danh sách chỉ áp trên trang hiện tại (iam không biết trạng thái ảnh).
- URL avatar presigned đổi mỗi lần tải danh sách nên trình duyệt không cache được.
- Ngưỡng độ nét 100 và 2 ngưỡng 1:N chưa tinh chỉnh bằng dữ liệu thật.
- Theo §27.7, Manager chỉ gửi ảnh cho người đã có: người mới do Manager mời qua import không được gửi ảnh
  trong cùng lượt.
- Có từ trước, không sửa đợt này: rate limit theo IP của route công khai tin `X-Real-IP`. Nginx ghi đè
  header này, nhưng gọi thẳng cổng 3000 thì client tự đặt được (đăng nhập vẫn có giới hạn riêng theo email).
- ml-service chưa nằm trong ma trận build Docker của CI (chỉ có job pytest).

**Cập nhật 28/10/2026 (§29.1):** hộp tải ảnh hộ có thêm "Chụp bằng camera" (webcam, hoặc `capture="environment"`
trên điện thoại không có `getUserMedia`), Hồ sơ cá nhân dùng `capture="user"` khi không có webcam; ảnh chụp đi
chung đường chuẩn hoá → `/inspect` → bản chờ xác nhận. Escape trong camera nay chỉ đóng lớp camera (§29.3).

---

## 28. Tài liệu theo phạm vi dự án & phạm vi dữ liệu của Manager *(triển khai + kiểm thử 26/10/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (26/10/2026, commit `54ba030`). Mục này là nguồn chính
> cho mô hình phân quyền dữ liệu hiện hành; các mục cũ (§3.3, §3.4, §4.6, §6, §16, §17, §19.2, §23.3) giữ
> nguyên lịch sử và chỉ thêm dòng trỏ tới đây. Giao diện: `Wireframe.md` §5.1, §4.2. Dữ liệu kiểm thử:
> `Mock_data.md` §4.4, §4.7, §9.

Đợt này làm theo 4 vòng: 2 luồng triển khai song song (tài liệu theo dự án; phạm vi dữ liệu của Manager),
1 vòng rà soát và sửa lỗi trên kết quả của cả hai, 1 vòng kiểm tra chéo cuối trước commit. Vòng rà soát
tìm ra 1 lỗi mức **cao** (ghi theo id vượt phạm vi, §28.7) và 1 lỗi mức **trung bình** (ghi đè tệp toàn
công ty, §28.7) — cả hai đều sinh ra do ghép 2 luồng, từng luồng riêng lẻ không có.

### 28.1 Hiện trạng trước ngày 26/10/2026

| Module | Employee | Manager | Lỗ hổng |
|---|---|---|---|
| Dự án/Công việc | dự án mình liên quan | **toàn tổ chức** (như Org Admin) | lịch sử trạng thái, bình luận, danh sách thành viên đọc được nếu biết UUID |
| Tài liệu | mọi thư mục `organization` của tổ chức | như Employee + thư mục được chia sẻ | không có khái niệm "tài liệu của dự án" |
| CRM | khách hàng mình phụ trách, nhưng **mọi deal** | toàn tổ chức | Employee sửa được deal của người khác nếu biết UUID |
| HRM | chỉ `/me` | toàn tổ chức, **tự duyệt** đơn của mình | ảnh chấm công của bất kỳ ai |
| Analytics | 403 | toàn tổ chức; truyền `departmentId` phòng khác vẫn trả số liệu | AI insights dùng chung cache toàn tổ chức; WebSocket đẩy hoạt động cả tổ chức |
| Danh bạ IAM | hồ sơ đầy đủ của **mọi người** | như Employee, nhưng không xem được hồ sơ thành viên phòng mình | — |

Mục tiêu: ở **mọi** module, Employee < Manager (phòng ban của mình) < Org Admin (toàn tổ chức); tài liệu
đi theo dự án.

### 28.2 Định nghĩa dùng chung

- **Người thuộc dự án** = người phụ trách (`leadUserId`), thành viên (`ProjectMember`) hoặc người tạo dự án.
  Định nghĩa này dùng **giống hệt** ở Project-Task Service (`getVisibleProjectIds()`) và Document Service
  (`GRANTS_SQL`). Nguồn "người được giao Task" (`TaskAssignee`) đã bỏ: giao Task giờ tự thêm người được giao
  làm thành viên dự án (`INSERT … ON CONFLICT DO NOTHING` trong cùng transaction, chỉ ghi outbox
  `project.member_added` khi thật sự thêm mới), dữ liệu cũ do script migration chuyển (§28.10).
- **Dự án liên quan tới phòng ban** = ít nhất 1 trong 3 vai trò trên thuộc phòng ban đó.
- **Phòng ban của người gọi** lấy từ `departmentId` trong JWT; phòng ban của người khác lấy từ read-model
  (§28.5).
- **`resolveDataScope(permissions, quyềnCấpManager, departmentId)`** — 1 hàm thuần cho mọi service
  (`packages/common-dto/src/constants/data-scope.ts`), không thêm permission mới, không đổi vai trò mặc định:

| Phạm vi | Điều kiện | Ý nghĩa |
|---|---|---|
| `organization` | có `user:manage` (Org Admin) | toàn tổ chức — cùng tín hiệu đã dùng ở `getRecentActivity()`, ml-service, Notification Service |
| `department` | có "quyền cấp Manager" của module **và** JWT có `departmentId` | bản thân + thành viên phòng ban |
| `self` | còn lại (Employee, Manager chưa gán phòng ban) | chỉ dữ liệu của mình |

"Quyền cấp Manager" là ranh giới Employee/Manager có sẵn trong `DEFAULT_ROLE_PERMISSIONS`: `project:create`
(dự án, tài liệu), `task:delete` (công việc), `customer:create` (khách hàng), `deal:delete` (deal),
`attendance:view`, `leave_request:view|approve`, `overtime_request:view|approve`,
`attendance_adjustment:view|approve` (HRM), `user:invite` (danh bạ), `analytics:view` (Analytics). Riêng
Document Service coi Org Admin là `organization:manage` (giữ nguyên từ 28/07/2026); vai trò mặc định có
cả 2 quyền, vai trò tuỳ biến chỉ có 1 trong 2 sẽ bị thu hẹp chứ không mở rộng.

### 28.3 Chính sách tài liệu

| Vai trò | Xem được |
|---|---|
| Org Admin | mọi tài liệu của tổ chức |
| Manager (đã gán phòng ban) | như Employee **+** tài liệu của mọi dự án liên quan tới phòng ban mình |
| Employee | cây toàn công ty + tài liệu của dự án mình thuộc về |
| Mọi người | `RESTRICTED` không có quyền tường minh → chặn (như cũ); `FolderShare`/`FileShare` vẫn mở đúng phần được chia sẻ |

- **Thư mục gắn dự án:** cột mới `folders.project_id` (nullable). Chỉ thư mục **cấp gốc** gắn được dự án;
  thư mục con và tệp kế thừa qua chuỗi thư mục cha (`FOLDER_PROJECT_TOP_LEVEL_ONLY` nếu gửi `projectId`
  cho thư mục con). Gắn/đổi dự án: dự án phải có trong tổ chức (`PROJECT_NOT_FOUND_IN_ORG`) và, trừ Org
  Admin, người gọi phải thuộc phạm vi dự án đó (`FORBIDDEN_PROJECT_DOCUMENTS`).
- **Cây toàn công ty** (thư mục cấp gốc không gắn dự án, và tệp ở thư mục gốc): ai cũng **xem**; chỉ Org
  Admin **ghi**. Tạo thư mục toàn công ty, chuyển thư mục về toàn công ty, tải tệp lên thư mục gốc → 403
  `COMPANY_WIDE_ADMIN_ONLY`; mọi thao tác ghi khác bên trong cây (tạo thư mục con, đổi tên/visibility, xoá,
  chia sẻ, tải lên, phiên bản mới, xoá tệp) → 403 `COMPANY_WIDE_READ_ONLY`. Ngoại lệ có chủ đích: người
  được `FolderShare` trên thư mục (hoặc thư mục cha) ghi được như trước; người có `FileShare` quyền `EDIT`
  ghi được đúng tệp đó. Cây của dự án giữ quy tắc cũ: ai xem được thì ghi được.
- **Thuật toán xem** (`resolveFolderAccess`, đi từ thư mục lên gốc): (1) có `FolderShare` tại nút → cho
  phép (mở cả cây con, kể cả người ngoài dự án); (2) là người tạo nút → cho phép **chỉ khi** mọi dự án từ
  nút đó lên gốc vẫn thuộc phạm vi — bị gỡ khỏi dự án thì mất cả thư mục mình từng tạo trong đó; (3)
  `RESTRICTED` → chặn; (4) nút gắn dự án ngoài phạm vi → chặn; (5) tới gốc → cho phép. Dữ liệu bất thường
  (vòng lặp, thiếu thư mục cha, sâu > 64) → chặn.
- **Thuật toán ghi** (`resolveFolderWrite`): Org Admin → được; không xem được → `no-access`; có dự án trên
  chuỗi → được; cây toàn công ty → được chỉ khi có `FolderShare` trên chuỗi, còn lại `read-only`.
- **Cờ cho giao diện:** `GET /folders` trả `canWrite` từng thư mục; `GET /files` trả `canWrite` từng tệp
  (quyền ghi thư mục **hoặc** `FileShare EDIT` trực tiếp — cùng quy tắc với `canAccessFile(requireEdit)`,
  1 truy vấn `FileShare` cho cả trang, Org Admin 0 truy vấn). Giao diện ẩn/hiện nút theo cờ, backend vẫn
  chặn độc lập.
- **RAG/chat bot:** `POST /files/search-chunks` lọc bằng `createFileAccessFilter()` — cùng quy tắc, không
  có bản sao riêng (test nối chuỗi thật `rag/project-scope-search.spec.ts`).
- **API mới:** `GET /folders/accessible-projects` → `{ projectIds }`; `POST /folders` và `PATCH /folders/:id`
  nhận `projectId` (`null` = toàn công ty, chỉ Org Admin); `GET /files?projectId=` → tệp của mọi thư mục
  (kể cả thư mục con) thuộc dự án mà người gọi xem được (mục "Tài liệu" ở trang chi tiết dự án).
- **Chi phí truy vấn giữ nguyên:** kiểm tra 1 thư mục = 2 truy vấn (cây thư mục + 1 câu `GRANTS_SQL` gộp
  `FolderShare` UNION dự án thuộc phạm vi), lọc RAG = 3 truy vấn, không truy vấn theo từng tệp.

### 28.4 Phạm vi dữ liệu theo module

| Module | Employee | Manager | Org Admin |
|---|---|---|---|
| Dự án/Công việc | dự án mình thuộc về (§28.2) và Task của chúng | **+** dự án liên quan tới phòng ban và Task của chúng; lịch sử trạng thái, bình luận, thành viên dự án cũng kiểm tra phạm vi (404) | toàn bộ |
| Tài liệu | §28.3 | §28.3 | toàn bộ |
| CRM | khách hàng mình phụ trách; deal mình phụ trách **hoặc** thuộc khách hàng mình phụ trách | khách hàng/deal do mình hoặc thành viên phòng ban phụ trách | toàn bộ |
| HRM | chỉ `/me` | chấm công/nghỉ phép/tăng ca/giải trình của mình + thành viên phòng ban; **duyệt** chỉ đơn của thành viên phòng ban (`DEPARTMENT_SCOPE_FORBIDDEN`), không tự duyệt (`SELF_APPROVAL_FORBIDDEN`); ảnh chấm công chỉ của phòng mình | toàn bộ, kể cả tự duyệt (không có cấp cao hơn) |
| Analytics | 403 (không có `analytics:view`) | mọi KPI ép về phòng ban mình; `departmentId` phòng khác → 403 `DEPARTMENT_SCOPE_FORBIDDEN`, chưa gán phòng ban → 403 `DEPARTMENT_SCOPE_MISSING`; drill-down `department` chỉ phòng mình, `project` mở nhưng chỉ đếm Task giao cho phòng mình; hoạt động gần đây + WebSocket chỉ của mình/phòng ban; AI insights quét phòng ban, mốc so sánh `comparisonScope='department'`, cache tách theo phòng ban | toàn tổ chức, lọc tuỳ chọn |
| Danh bạ IAM | hồ sơ đầy đủ của mình; người khác chỉ "thẻ danh bạ" `{id, fullName, email, departmentId, isActive}` | **+** hồ sơ đầy đủ của thành viên phòng ban (`GET /users/:id` cùng phòng 200, khác phòng 403) | đầy đủ |
| Kho | giữ nguyên | giữ nguyên (danh mục/kho đọc toàn tổ chức) | giữ nguyên |
| ML anomalies | 403 | giữ nguyên (theo phòng ban phụ trách, từ 24/09/2026) | toàn tổ chức |

### 28.5 Read-model và sự kiện

Theo database-per-service, không service nào đọc DB của service khác:

| Service | Bảng read-model | Nguồn |
|---|---|---|
| Document | `project_refs` (`project_id`, `organization_id`, `lead_user_id`, `created_by_user_id`) | ảnh chụp lúc khởi động (§28.6) + `project.created`, `project.lead_changed`, `project.deleted` |
| Document | `project_member_refs` (`project_id`, `user_id`, `organization_id`) | ảnh chụp + `project.member_added`, `project.member_removed` |
| Document | `user_department_refs` (`user_id`, `organization_id`, `department_id`) | `iam.user.registered`, `iam.user.department_changed`, `iam.user.deleted` |
| Project-Task, CRM, HRM | `dim_user` (`user_id` → `department_id`) | consumer riêng `*-service-directory-group`, chỉ đọc `iam.events` (mirror `dim_user` của Analytics) |

- **Sự kiện mới** (Project-Task Service, outbox cùng transaction): `project.member_added`,
  `project.member_removed`, `project.lead_changed`. `ProjectCreatedPayload` thêm 2 trường **tuỳ chọn**
  `leadUserId`, `createdByUserId` (sự kiện cũ thiếu trường thì dùng `actorId`; `COALESCE` giữ giá trị đã
  biết). Trước ngày này thêm/gỡ thành viên và đổi lead không phát sự kiện nào.
- **Tương thích consumer cũ:** Analytics ghi 3 loại sự kiện mới vào `fact_task_events` như mọi `project.*`
  (Dashboard đã có nhãn "đã thêm thành viên vào một dự án"); Notification Service và ml-service bỏ qua loại
  không biết. Không có envelope version; trường mới đều optional — đúng quy ước có sẵn.
- **Mã lỗi mới** (`packages/common-dto` + i18n vi/en/ja): `COMPANY_WIDE_ADMIN_ONLY`, `COMPANY_WIDE_READ_ONLY`,
  `FORBIDDEN_PROJECT_DOCUMENTS`, `FOLDER_PROJECT_TOP_LEVEL_ONLY`, `DEPARTMENT_SCOPE_FORBIDDEN`,
  `DEPARTMENT_SCOPE_MISSING`, `SELF_APPROVAL_FORBIDDEN`, `PROJECT_MEMBER_HAS_OPEN_TASKS`.
- **Độ trễ (đánh đổi có ý thức):** đổi thành viên/lead/phòng ban có hiệu lực sau vài giây (outbox poll
  2,5 giây + consumer); đổi phòng ban của chính người gọi có hiệu lực ở lần refresh token kế tiếp (≤ 15
  phút). Partition key = `organizationId` nên thứ tự sự kiện trong 1 tổ chức được giữ; mọi thao tác là
  "đặt giá trị" nên đọc lại bao nhiêu lần cũng hội tụ. `dim_user` tự lành vì IAM phát lại phòng ban của
  mọi user mỗi lần khởi động (§4.6).

### 28.6 Backfill read-model dự án

- **Endpoint nội bộ** `GET /api/v1/internal/project-memberships` (Project-Task Service): `@Public()` và tự
  kiểm tra header `x-internal-secret` bằng so sánh thời gian hằng (`timingSafeEqual`). Gateway không định
  tuyến tiền tố `/api/v1/internal` (đã thử `..`, `%2e%2e`, `..%2f` → 404), cổng 3002 không mở ra host.
- **Mỗi lần Document Service khởi động:** lấy ảnh chụp, thử `INITIAL_BACKFILL_ATTEMPTS = 4` lần (chờ 5/10/15
  giây) → thay toàn bộ 2 bảng dự án → chạy consumer Kafka (`document-service-group`). Vẫn lỗi thì **không
  chặn consumer** (sự kiện phòng ban IAM vẫn được áp dụng): ghi log lỗi, chạy consumer, thử lại nền (tối
  đa 60 giây/lần); trước khi thay ảnh chụp sẽ **tạm dừng topic project-task và chờ message đang xử lý**,
  thay xong mới chạy tiếp, nên ảnh chụp không ghi đè sự kiện mới hơn.
- **Đã thấy trên hệ thống thật:** sau khi Docker Desktop khởi động lại (26/10/2026), lần 1 `fetch failed`
  (Project-Task chưa sẵn sàng), lần 2 nạp đủ 10 dự án, consumer chạy bình thường.
- **Biến môi trường:** `PROJECT_TASK_SERVICE_URL` (mặc định `http://project-task-service:3002`),
  `INTERNAL_SHARED_SECRET` (cùng biến với `InternalAuthGuard`) — đã thêm vào `.env.example` của
  document-service và project-task-service.

### 28.7 Phạm vi ở đường ghi — 2 lỗi tìm được khi rà soát

- **Lỗi cao — ghi theo id ngoài phạm vi (IDOR).** Luồng phạm vi Manager ban đầu chỉ thu hẹp đường **đọc**;
  mọi đường ghi theo id vẫn chỉ lọc `organizationId`. Tái hiện trước khi sửa: Manager phòng Kỹ thuật
  `GET /projects/:id` → 404 nhưng `PATCH /projects/:id` → 200 và `POST /projects/:id/members {chính mình}` →
  201, sau đó xem được dự án **và** toàn bộ tài liệu dự án (read-model nhận `project.member_added`);
  Employee `PATCH /tasks/:id` → 200, tự giao Task → 201 ("mở" dự án). Trước đợt này Manager = toàn tổ
  chức nên không lộ; ghép với "thành viên → quyền tài liệu" thì thành đường leo thang quyền.
  **Sửa:** `ProjectsService.assertCallerScope()` cho sửa/hoàn thành/mở lại/lưu trữ/xoá dự án, thêm/gỡ/xem
  thành viên; `TasksService.findVisibleTaskOrFail(caller)` cho sửa/đổi trạng thái/xoá/giao/bỏ giao/bình
  luận; tạo Task trong dự án ngoài phạm vi → 404 `PROJECT_NOT_FOUND_IN_ORG`. Ngoài phạm vi trả **404 cùng
  mã lỗi với "không tồn tại"** để không lộ sự tồn tại của bản ghi. CRM (khách hàng/deal, kể cả đổi người
  phụ trách, tạo deal trên khách hàng ngoài phạm vi, chuyển giai đoạn) cũng 404. HRM duyệt đơn ngoài phòng
  ban → 403 `DEPARTMENT_SCOPE_FORBIDDEN` (kèm lý do cho màn hình duyệt — xem §28.12).
- **Lỗi trung bình — ghi đè tệp toàn công ty.** Luồng tài liệu chặn tải lên thư mục gốc nhưng
  `canAccessFile()` trả `true` cho mọi tệp gốc kể cả thao tác ghi: Employee tải phiên bản mới ghi đè tệp
  của Org Admin → 201, Manager xoá → 200. **Sửa:** tệp gốc ai cũng xem, ghi chỉ Org Admin hoặc `FileShare
  EDIT`; sau đó mở rộng thành quy tắc "cây toàn công ty chỉ Org Admin ghi" ở §28.3.

### 28.8 Gỡ thành viên còn Task chưa xong → 409

Thành viên là nguồn sự thật của "thuộc dự án", nên gỡ 1 người còn Task chưa xong khiến họ mất quyền xem
chính Task đó. Quy tắc chốt: `DELETE /projects/:id/members/:userId` khi người đó còn Task khác `DONE` trong
dự án → **409** `PROJECT_MEMBER_HAS_OPEN_TASKS` kèm `errorParams.count`; giao lại các Task đó (hoặc hoàn
thành) rồi mới gỡ được. Giao diện hiện thông báo dịch vi/en/ja qua toast lỗi có sẵn. Gỡ người phụ trách
vẫn là 400 `PROJECT_MEMBER_IS_LEAD` như cũ; bỏ giao Task không tự gỡ thành viên.

### 28.9 Giao diện web

Chọn dự án khi tạo thư mục cấp gốc ("Toàn công ty" chỉ hiện với Org Admin), nhãn dự án/"Toàn công ty" trên
thẻ thư mục, "Đổi dự án" trong menu thư mục, bộ lọc dự án ở thư mục gốc, mục "Tài liệu" cuối trang chi
tiết dự án; nút ghi (tải lên, thư mục mới, đổi tên, chia sẻ, xoá, phiên bản mới, xoá hàng loạt) ẩn theo
cờ `canWrite` của thư mục/tệp. Dashboard/Báo cáo ẩn bộ lọc phòng ban với người không có `user:manage`,
hiện dòng "Số liệu trong phạm vi phòng ban của bạn"; thẻ Nhận xét AI ghi "so với trung bình phòng ban";
Chấm công/Nghỉ phép chỉ liệt kê thành viên phòng ban, danh sách chờ duyệt bỏ đơn của chính Manager. Chi
tiết: `Wireframe.md` §5.1, §4.2, §7, §9.

### 28.10 Chuyển dữ liệu cũ và dữ liệu demo

| Script | Việc làm | Idempotent |
|---|---|---|
| `scripts/migrate-project-documents.js` | (1) gắn 5 thư mục "`<dự án>` - Tai lieu" vào đúng dự án (thử lại 10 × 3 giây khi read-model chưa có dự án); (2) người đang được giao việc thành thành viên dự án (`--skip-members` để bỏ); (3) 2 thư mục toàn công ty "Chính sách công ty", "Sổ tay nhân viên", mỗi thư mục 1 tệp mẫu | 3 lần chạy liên tiếp → 0 thay đổi |
| `scripts/seed-project-docs.js` | tải 20 tài liệu mẫu (`scripts/seed-assets/project-docs/<slug>/`, 4 tài liệu Word/PDF/Excel/PowerPoint mỗi dự án) vào thư mục của dự án, tên tệp = tiêu đề tiếng Việt; bỏ qua tệp cùng tên | lần 2 → 0 tải lên |
| `scripts/migrate-demo-ownership.js` | giao 8 khách hàng cũ nhất cho phòng Kinh doanh (3 trưởng phòng, 3 nhân viên demo, 2 nhân viên khác) — seed tạo mọi khách hàng bằng Org Admin nên CRM của Manager demo trống; deal đi theo khách hàng | lần 2 → 0 thay đổi |

`seed.js` gọi 3 script trên ở cuối, theo đúng thứ tự. Kết quả trên tổ chức demo: Org Admin 24 khách
hàng/48 deal, Manager Kinh doanh 8/16, nhân viên demo 3/6, nhân viên Kinh doanh thứ 2 2/4, Manager Kỹ thuật
0/0. RAG lập chỉ mục 10/20 tài liệu mẫu (5 PDF + 5 DOCX, 263 đoạn); Excel/PowerPoint được đánh dấu đã xử lý
với 0 đoạn vì bộ trích văn bản chỉ đọc PDF/DOCX/văn bản (§23.3).

**Cập nhật 28/10/2026 (§29.4):** bước (3) của migrate nay tải 2 tài liệu thật "Nội quy làm việc.pdf" và "Sổ
tay nhân viên.docx" (`scripts/seed-assets/company-docs/`) rồi xoá 2 tệp `.txt` cũ; `seed.js` không còn tạo 15
tệp `.txt/.csv` mẫu. RAG tổ chức demo hiện lập chỉ mục 12 tệp / 286 đoạn (10 tài liệu dự án + 2 tài liệu công ty).

### 28.11 Kiểm thử và kết quả

- **Unit test:** test mới/sửa cho `resolveDataScope`, `resolveFolderAccess`/`resolveFolderWrite`, `GRANTS_SQL`
  (kiểm trên Postgres thật trong transaction ROLLBACK), files/folders/project-scope/sync service, projects/
  tasks (phạm vi đọc + ghi, giao Task thêm thành viên, 409), CRM/HRM/IAM/Analytics/WebSocket, web
  (`writeAccess.test.ts`). Gate tương đương CI (`TZ=UTC`): `typecheck`, `lint` (0 lỗi), `lint:i18n-strings`,
  `test:coverage` (13 workspace jest + web 77 test, mọi ngưỡng coverage đạt), `build` — tất cả exit 0; 9/9
  image Docker của CI build thành công.
- **Kiểm thử sống qua Gateway:** đường ghi theo id với Manager khác phòng, Employee và Manager cùng phòng
  trên dự án của Org Admin (dự án, thành viên, Task, bình luận, giao việc, CRM, duyệt HRM, Analytics phòng
  khác) **92/92**; 409 khi gỡ thành viên + cờ `canWrite` từng tệp **17/17**; 20 tài liệu mẫu — mọi tài
  khoản thấy tài liệu dự án ⇔ thấy dự án, RAG trả đoạn "Từ điển chỉ số KPI" đúng người **28/28**; kịch bản
  phạm vi Manager 38/38; lan truyền thành viên/phòng ban (gỡ thành viên → mất tài liệu sau ~1,6 giây).
- **Bộ kịch bản `scripts/mock-data`:** 01 31/31, 02 28/28, 03 18/18, 04 55/55, 05 27/27, 06 24/24, 07
  12/12, 08 12/12 (bot không làm theo chỉ dẫn nhúng, không lộ tài liệu `RESTRICTED`).
- **Cập nhật 28/10/2026 (§29.6):** sau khi dọn kho demo, 04 vẫn 55/55 và để lại đúng 22 tệp, 7 thư mục, 286 đoạn RAG.

### 28.12 Giới hạn đã biết

- **Giả định 1 instance Document Service.** Nhiều instance: ảnh chụp lúc khởi động của instance mới có thể
  ghi đè sự kiện instance khác vừa áp dụng (group dùng chung đã commit offset).
- Kiểm tra 409 (§28.8) chạy trước transaction, không khoá: giao Task đồng thời với gỡ thành viên có thể lọt.
- HRM duyệt đơn ngoài phòng ban trả 403 (không phải 404) — lộ sự tồn tại của id đơn, mức thấp.
- Xoá dự án: thư mục giữ `project_id` cũ → chỉ Org Admin/người được chia sẻ xem được; Org Admin gắn lại dự
  án khác nếu cần.
- Thẻ danh bạ vẫn giữ `email` (các picker giao việc/chia sẻ/nhắn tin cần); giao dịch mua hàng (Kho) của
  Manager vẫn bằng Org Admin; ML anomalies dùng "phòng ban phụ trách" (`dim_department_manager`), chưa cộng
  phòng ban JWT; ranh giới "toàn tổ chức" = `user:manage` nên vai trò tuỳ biến kiểu "HR toàn công ty" bị
  thu hẹp theo phòng ban.
- Biểu đồ Analytics theo phòng ban quét bảng fact thô thay vì continuous aggregate (chấp nhận ở quy mô đồ án).
- RAG chưa đọc Excel/PowerPoint.
- Seed chạy lại trên tổ chức đã có tạo thêm 8 nhân viên (hậu tố mới) và 12 khách hàng/24 deal — hành vi
  có từ trước của `seed.js`, không do đợt này.

---

## 29. Xem trước tài liệu trong ứng dụng, dọn kho tài liệu demo, chụp ảnh nhận diện bằng camera *(27–28/10/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (28/10/2026) trên image `web` build lại, gọi qua
> `http://127.0.0.1/`. Không đổi service backend nào. Giao diện: `Wireframe.md` §5, §16.3, §16.5. Dữ liệu
> và kịch bản: `Mock_data.md` §2, §11.

Đợt này làm theo 3 vòng: 4 luồng triển khai song song (D1–D4), 4 vòng rà soát độc lập (R1–R4, mỗi vòng
rà soát đúng 1 luồng), 1 vòng tích hợp cuối sửa các mục còn tồn và chạy gate, kiểm thử sống. Chủ dự án chọn
phương án (a): dựng Word/Excel/PowerPoint ngay trong trình duyệt, không thêm container chuyển đổi.

### 29.1 Đã làm

- **D1 — dọn kho tài liệu demo.** `scripts/seed.js` không còn tạo 15 tệp mẫu `bao-cao-tien-do-N.txt` /
  `du-lieu-cong-viec-N.csv` (bỏ `buildSampleDocuments()`, `uploadFile()`); thư mục dự án vẫn được tạo.
  `scripts/migrate-project-documents.js` bước (3) tải 2 tài liệu công ty thật từ
  `scripts/seed-assets/company-docs/` — "Nội quy làm việc.pdf" (4 trang, nhúng font Arial) và "Sổ tay nhân
  viên.docx" (3 trang) — idempotent theo tên tệp (NFC), chỉ xoá `noi-quy-lam-viec.txt`/`so-tay-nhan-vien.txt`
  cũ khi bản mới đã có; thiếu tệp nguồn thì giữ bản `.txt`. Nội dung bám đúng hành vi hệ thống (giờ làm
  08:30–17:30, giải trình/sửa công tối đa 7 ngày, OT ×1,5/×2,0/×3,0 ≤ 40 giờ/tháng, phép năm 12 ngày + 1 ngày
  mỗi 5 năm, quyền xem tài liệu theo dự án…); số liệu ví dụ ghi "minh hoạ".
- **D2 — mọi lối "xem tệp" mở `FilePreviewModal`:** bấm tên tệp ở bảng và lưới của trang Tài liệu, mục
  "Tài liệu" của trang chi tiết dự án và chip nguồn của Chat bot. Hook dùng chung `useFilePreview()`
  (`features/documents/hooks.ts`): `openPreview(file)`; `openPreviewById(id)` cho chip nguồn (lấy metadata
  `GET /files/:id`, 404/403 → toast đã dịch, bấm nhiều chip chỉ lấy lần cuối); `cancelPending()`. Mọi nút "Tải
  xuống" (dòng, menu `⋮`, thẻ lưới, tải hàng loạt, nút trong modal) vẫn mở tab trống đồng bộ trong onClick
  rồi gán URL `attachment` (chống popup blocker như 22/07/2026). Tooltip tên tệp: "Xem trước tệp".
- **D3 — xem trước Office trong trình duyệt:** `.docx` qua `docx-preview@0.4.0` (Apache-2.0, phụ thuộc duy
  nhất `jszip` đã có sẵn); `.xlsx`/`.xls` qua SheetJS có sẵn (tab trang tính, tối đa 500 dòng × 50 cột, chỉ
  giá trị đã lưu, không hiện công thức, bỏ trang tính ẩn); `.pptx` bản giản lược (tiêu đề + chữ của từng
  trang chiếu, không bố cục/hình/biểu đồ, có nhãn "Bản xem giản lược" và nút "Tải tệp gốc"). 3 trình xem nạp
  lazy (chunk `vendor-docx`, `XlsxPreview`, `PptxPreview`); `.doc`/`.ppt` nhị phân cũ vẫn "không hỗ trợ → tải
  xuống".
- **D4 — chụp ảnh nhận diện bằng camera:** hộp "Tải ảnh nhận diện" của Org Admin/Manager (§27.16) có nút "Chụp
  bằng camera": trình duyệt có webcam (secure context + `getUserMedia`) mở `CheckInCamera` (camera sau, nút
  "Dùng ảnh này"); điện thoại vào qua http LAN (không có `getUserMedia`) mở app camera qua
  `<input accept="image/*" capture="environment">`. Hồ sơ cá nhân dùng `capture="user"` khi không có webcam
  (nguồn `SELF_CAMERA`). Ảnh chụp đi chung đường với tệp: chuẩn hoá JPEG → `/ml/face/inspect` → lỗi chặn khoá
  "Gửi ảnh" → bản CHỜ nhân viên xác nhận; quy tắc đồng ý §27.8 không đổi. `CheckInCamera` thêm 2 prop tuỳ chọn
  `facingMode`, `confirmLabel` (mặc định giữ nguyên hành vi chấm công).

### 29.2 Thiết kế an toàn của bản xem trước

| Lớp | Cách làm |
|---|---|
| Dung lượng | Tệp Office ≤ 15 MB (kiểm cả `Content-Length` lẫn số byte nhận được), loại khác ≤ 20 MB như cũ; vượt → thông báo kèm nút tải xuống. Đóng modal/đổi tệp giữa chừng → `AbortController` huỷ lượt tải |
| ZIP (chống zip bomb) | Đọc mục lục bằng bộ lọc của `fflate` TRƯỚC khi giao cho thư viện: ≤ 3.000 mục, tổng kích thước khai báo ≤ 100 MB, `word/document.xml` ≤ 5 MB, mỗi `xl/worksheets/*.xml` và `xl/sharedStrings.xml` ≤ 20 MB (28/10/2026, §29.3); pptx chỉ giải nén `presentation.xml`, quan hệ và các trang chiếu |
| `.docx` | `renderAltChunks: false` (HTML nhúng mặc định bị dựng thành `iframe srcdoc` không sandbox), `ignoreFonts`, ảnh thành `data:` URL, tắt bình luận/theo dõi thay đổi. Kết quả dựng vào `DocumentFragment`, qua `hardenDocxOutput()` (chỉ giữ liên kết `http`/`https`/`mailto` với `target="_blank" rel="noopener noreferrer"` và `#neo`; xoá `script`/`iframe`/`object`/`embed`/`form`/`base`/`meta`/`link`) rồi mới đưa vào 1 `iframe srcdoc` **sandbox không có `allow-scripts`**, kèm CSP riêng `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:` và `<base href="about:srcdoc">` (liên kết mục lục cuộn trong khung) |
| `.xlsx`/`.pptx` | Dựng bằng phần tử React từ dữ liệu thô — không `innerHTML`, không `sheet_to_html`; SheetJS tắt `cellFormula`/`cellHTML`/`cellStyles`/`bookVBA`; XML trang chiếu đọc bằng `DOMParser`, chỉ lấy chữ. `.xlsx` phải là ZIP có `xl/workbook.xml` hoặc tệp CFB (`.xls` cũ), còn lại (rỗng, HTML đổi đuôi…) → giao diện lỗi như `.docx`/`.pptx` |
| `.txt`/`.csv` | Document Service vẫn ép `Content-Disposition: attachment` (bản sửa stored-XSS 25/07/2026); modal `fetch()` nội dung và hiển thị dạng văn bản (`<pre>`/bảng, vô hiệu hoá CSV formula injection) |
| Chunk lazy | Nạp lỗi (mạng/bản build mới) → giao diện lỗi sẵn có, không sập trang |

### 29.3 Rà soát độc lập và vòng tích hợp

| Mức | Phát hiện | Xử lý |
|---|---|---|
| **Cao** (R3) | `docx-preview` dựng thẻ `<style>` bằng cách nối chuỗi giá trị lấy từ tệp (màu, font, tên style, `lvlText`) và chép nguyên thuộc tính `style` của hình VML. 1 tệp `.docx` độc hại đổi giao diện cả ứng dụng, phủ lớp `position:fixed` kín màn hình (che cả nút đóng) và gọi `url(...)` ra máy chủ ngoài; không chạy được JS | Tài liệu nằm trong iframe sandbox + CSP (§29.2). Kiểm thử lại với 27 tệp độc hại: CSS/lớp phủ chỉ trong khung, request ngoài bị CSP chặn |
| Trung bình (R3) | Đóng modal khi tệp Office đang tải rồi mở PDF → spinner kẹt mãi | Đặt lại cờ tải mỗi lần mở/đổi tệp + `AbortController` |
| Trung bình (R4) | 1 lần Escape trong camera đóng cùng lúc camera, hộp tải ảnh và cửa sổ Hồ sơ nhân viên (mất ảnh vừa chụp, chỉnh sửa chưa lưu) — `Modal` nào đang mở cũng nghe phím trên `document` | `Modal.tsx`: ngăn xếp các Modal đang mở, chỉ lớp trên cùng xử lý Escape/Tab; lớp trên đang chặn đóng thì Escape không đóng gì. Áp dụng cho mọi Modal chồng nhau trong ứng dụng |
| Trung bình (R1) | 2 tài liệu công ty sai 7 điểm so với hệ thống (ảnh chấm công nhân viên tự xem được; quên cả ngày không có bản ghi để giải trình; quên check-out bị đánh dấu chứ không mất công; thư mục "Hạn chế truy cập" vẫn hiện với người tạo/Org Admin; mời không bắt buộc mật khẩu; nghỉ việc riêng có lương theo BLLĐ; câu chữ) — chat bot trích dẫn các tài liệu này làm "Nguồn" | Sửa nội dung, sinh lại, tải lại bằng chính đường của migrate (id mới `b23464bf…`, `2d559163…`) |
| Trung bình (R2) | `e2e/tests/documents.spec.ts` còn chờ popup khi bấm tên tệp | Spec mới: bấm tên → modal hiện ảnh; "Tải xuống" trong modal → popup + sự kiện tải tệp đúng tên |
| Thấp | R2: tên tệp dài tràn ngang 20px ở 390px; R4: ô chọn ảnh bấm được khi `/inspect` đang chạy (kết quả ảnh A mở khoá "Gửi ảnh" cho ảnh B) | Sửa trong vòng rà soát |
| Thấp (tích hợp) | `CheckInCamera` đóng/mở lại trước khi camera sẵn sàng → stream cũ không tắt (đèn camera sáng mãi), URL ảnh xem trước không thu hồi khi gỡ component; Esc lúc chip nguồn đang tải → panel đóng nhưng modal vẫn bật lên sau; `.docx` 272 KB chứa 100.000 đoạn văn treo tab 4–5 giây; `.xlsx` rỗng/đổi đuôi hiện bảng trống; dòng kết quả cũ hiện lại khi mở lại hộp tải ảnh; spinner nằm nhầm nút ở Hồ sơ cá nhân; nút tải xuống trong modal không có tên khi chỉ còn icon (< 640px); nhánh `inline` chết của `useDownloadFile().openFile` | Số thứ tự lượt gọi trong `CheckInCamera` + thu hồi URL khi gỡ; `cancelPending()` khi panel đóng; trần từng phần ZIP (§29.2); kiểm tra chữ ký ZIP/CFB; bộ đếm lượt trong hộp tải ảnh; spinner theo nguồn của lượt gửi; `aria-label`; bỏ tham số `disposition` |

Báo cáo nhưng không sửa: xem §29.7.

### 29.4 Dọn dữ liệu demo (tổ chức `843cf57b…`, 27–28/10/2026)

- Xoá 15 tệp mẫu (8 `.txt`, 7 `.csv`) qua `DELETE /files/:id` sau khi đối chiếu tổ chức trong JWT và tên tệp;
  thay 2 tệp `.txt` công ty bằng PDF/DOCX thật; xoá thư mục rỗng `RA-repro-view-share` (do một lần tái hiện lỗi
  ngày 24/10/2026 để lại, chủ dự án đồng ý).
- Xoá 85 object MinIO mồ côi (3,73 MiB: 45 `.txt`, 32 `.csv`, 7 `.pdf`, 1 `.docx`, không có dòng `file_metas`,
  sinh ra từ các lần reset CSDL 28/07–23/09/2026).
- Sau đợt: **22 tệp** (20 tài liệu dự án + 2 tài liệu công ty), 22 object MinIO, 7 thư mục, 0 tệp `.txt/.csv`,
  0 đoạn RAG mồ côi; RAG lập chỉ mục **12 tệp / 286 đoạn** (PDF công ty 13 đoạn, DOCX công ty 10 đoạn). Tổ
  chức E2E không bị đụng tới.

### 29.5 Tách chunk: bỏ `vendor-pdf` khỏi lần tải đầu

`manualChunks` dạng object đưa module **và mọi phụ thuộc chưa có chunk** vào chunk thủ công — kể cả hàm
`__vitePreload` ảo của Vite (jspdf có `import()` bên trong). Chunk chính phải import helper này từ
`vendor-pdf`, nên `index.html` modulepreload `vendor-pdf` (~587 kB) và `vendor-zip` trên **mọi** trang. Đổi
sang dạng hàm (`apps/web/vite.config.ts`): gán module theo tên gói trong `node_modules` như cũ, đặt riêng
helper vào `vendor-react` (chunk luôn tải). Đo trên bản build production (Chromium, tải trang đầy đủ):

| Trang | Trước | Sau |
|---|---|---|
| `/login` | 8 tệp JS, 1.449,1 kB (gzip 434,8 kB) | 6 tệp, 851,8 kB (gzip 255,5 kB) |
| `/documents` | 13 tệp JS, 1.503,7 kB (gzip 446,2 kB) | 11 tệp, 906,2 kB (gzip 266,8 kB) |

Kích thước chunk gần như không đổi (chính 548,2 → 544,3 kB, `vendor-react` 164,6 → 166,6 kB, `vendor-pdf`
586,6 → 585,7 kB). Không có cảnh báo chunk vòng; Dashboard, Báo cáo, Danh sách nhân viên (nhập Excel), Sản
phẩm và xuất PDF Dashboard vẫn chạy, 0 lỗi console. `vendor-pdf` giờ chỉ tải ở Dashboard (import tĩnh
`lib/pdf-export.ts`).

### 29.6 Kiểm thử và kết quả (28/10/2026)

- **Unit test mới/sửa:** `preview/*` (loại tệp, chốt ZIP + trần từng phần, docx-safety, pptx, xlsx kể cả tệp
  rỗng/đổi đuôi), `FilePreviewModal` (iframe sandbox + CSP, spinner sau khi huỷ, `.xlsx` lỗi), `useFilePreview`,
  `FileTable`, `ProjectDocumentsSection`, `ChatbotThread` (chip lỗi, huỷ khi panel đóng), `Modal` (Escape với 3
  lớp — kiểm bằng đột biến: bỏ bản sửa thì 2/4 test đỏ), `CheckInCamera` (stream cũ, thu hồi URL),
  `FaceUploadDialog`, `ProfileFaceEnrollmentCard`.
- **Gate tương đương CI** (`TZ=UTC`, jest `--maxWorkers=2`, vitest `--maxWorkers=2`): `typecheck` 0, `lint` 0
  lỗi, `lint:i18n-strings` sạch (254 tệp), `test:coverage` 13 workspace jest 1.186 test + web 30 tệp/170 test
  (mọi ngưỡng đạt), `build` 0.
- **Sống trên production web** (`f-live.js`, Playwright Chromium): **45/45** — Org Admin mở pdf/docx/xlsx/pptx ở
  dạng bảng, lưới, mục "Tài liệu" của dự án và 2 tài liệu công ty: modal có nội dung, không tab/không tải;
  "Tải xuống" trong modal → 1 popup + tệp đúng tên; 390px: không tràn ngang, modal x=16 w=350; Employee
  `duc.hoang+227860` thấy 2 thư mục công ty chỉ đọc và xem được trong modal; `kien.dinh+167828` (không thuộc dự
  án KPI) bấm chip → 403 + toast, không modal; Esc khi chip đang tải → panel đóng, không modal bật lên (0 lượt
  gọi Gemini — hội thoại phục vụ từ trình duyệt); Manager `an.nguyen+227860` → Hồ sơ nhân viên → hộp tải ảnh
  → "Chụp bằng camera" (camera giả) → `/inspect` trả `FACE_NONE`, "Gửi ảnh" khoá; Escape chỉ đóng camera, rồi
  hộp tải ảnh, rồi hồ sơ; 0 yêu cầu tải/đăng ký ảnh (bị chặn). Tệp độc hại thay nội dung presigned: `.docx`
  100.000 đoạn → báo lỗi sau 0,39 giây (trước: treo 4–5 giây), 20.000 đoạn vẫn dựng (0,6 giây), `.xlsx` rỗng/HTML
  đổi đuôi → báo lỗi, `.xlsx` 2.000 × 120 vẫn dựng (1,1 giây).
- `e2e/tests/documents.spec.ts` (tổ chức E2E): 1/1 qua. Mock-data 01–07: 31/31, 22/22, 18/18, 55/55, 27/27, 24/24,
  12/12; `10-employee-directory.js` 45/45 (`Mock_data.md` §11).

### 29.7 Giới hạn đã biết

- `.pptx` chỉ là bản giản lược chữ (không bố cục, hình, biểu đồ); `docx-preview` không tính trường
  `PAGE`/`NUMPAGES` nên chân trang "Trang x/y" hiện giá trị lưu sẵn (vd "1/1").
- Chưa có Content-Security-Policy ở `apps/web/nginx.conf`; bảo vệ `.docx` dựa vào sandbox + CSP của iframe.
- Kích thước khai báo trong ZIP có thể bị làm giả: jszip/SheetJS có thể giải nén nhiều hơn khai báo, chỉ bị
  chặn bởi trần 15 MB của tệp. Tệp vượt trần từng phần hiện thông báo lỗi chung ("Không thể tải bản xem
  trước"), chưa có câu riêng "quá lớn".
- Tab không bị "nhốt" bên trong iframe `.docx` (Escape vẫn được chuyển tiếp); chunk xem trước tải lỗi thì phải
  tải lại trang mới thử lại được.
- Chấm công trên điện thoại qua http LAN vẫn báo "không hỗ trợ camera" — chủ dự án chọn chưa thêm đường dự
  phòng cho ảnh bằng chứng chấm công (web ưu tiên hơn app mobile). Webcam bị từ chối quyền không tự chuyển sang
  `capture`; vẫn còn nút tải tệp.
- URL presigned ký cho `localhost:9010`: máy khác trong LAN chỉ xem trước/tải được khi đặt
  `MINIO_PUBLIC_ENDPOINT` (và `MINIO_PUBLIC_PORT`) theo địa chỉ máy chủ.
- RAG vẫn chưa đọc Excel/PowerPoint; menu `⋮` của thẻ lưới chưa có "Xem tệp" (bấm tên vẫn mở modal); Dashboard
  vẫn tải `vendor-pdf` do import tĩnh `lib/pdf-export.ts`.
- Tổ chức E2E còn 14 tệp `.txt/.csv` mẫu cũ (không đụng tới theo quy tắc); lần `seed:e2e` sau sẽ không tạo
  thêm và migrate sẽ thay 2 tệp công ty.

## 30. Loại nghỉ, kiểm tra đơn & số dư phép, lịch làm việc, kỳ công và bảng công ở máy chủ, ngoại lệ chấm công *(triển khai + kiểm thử 04/11/2026)*

Đợt nâng cấp nhân sự đưa phần tính toán nghiệp vụ nhân sự về `hrm-service`. Trước đó máy chủ chỉ xét tính hợp lệ của ngày trong đơn nghỉ, không đối chiếu số dư, và việc tổng hợp bảng công tháng nằm ở phía giao diện web; từ đợt này kiểm tra đơn, số dư và bảng công đều do máy chủ thực hiện, web, ứng dụng di động và Trợ lý ECAP dùng chung một nguồn số liệu. Tính lương vẫn **ngoài phạm vi**: ECAP chỉ xuất bảng công sang MISA/Fast.

### 30.1 Loại nghỉ và kiểm tra đơn

- Cột mới `leave_requests.leave_type` (`ANNUAL` | `SICK` | `UNPAID`, mặc định `ANNUAL`), dùng enum `LeaveType` và hằng `LEAVE_TYPE_RULES` ở `packages/common-dto`. Phép năm: có lương, trừ số dư. Nghỉ ốm: có lương, không trừ số dư. Nghỉ không lương: không lương, không trừ số dư.
- `CreateLeaveRequestDto.leaveType` là trường tuỳ chọn. Thiếu thì suy từ tiền tố cũ của `reason` (ứng dụng di động bản cũ vẫn gửi tiền tố), không có tiền tố thì `ANNUAL`. Một bước backfill idempotent khi khởi động gán loại cho đơn cũ theo tiền tố; chỉ áp dụng cho đơn tạo trước 05/11/2026 00:00 GMT+7, không sửa nội dung `reason`.
- `create()` chạy trong một giao dịch, khoá theo người bằng `pg_advisory_xact_lock` để hai đơn gửi đồng thời không cùng lọt. Thứ tự kiểm tra: ngày hợp lệ → không ở quá khứ → có ít nhất một ngày làm việc theo lịch công ty (`LEAVE_NO_WORKING_DAYS`) → không trùng đơn `PENDING`/`APPROVED` của chính người đó (`LEAVE_OVERLAP`) → với phép năm, không vượt số dư (`LEAVE_BALANCE_EXCEEDED`), kiểm tra theo từng năm mà đơn chạm tới.
- `decide()` khi duyệt kiểm tra lại số dư (không tính đơn đó hai lần) và chặn nếu tháng đã khoá (`TIMESHEET_PERIOD_LOCKED`). Số ngày của đơn (`workingDays`) tính theo lịch công ty, đã trừ cuối tuần và ngày lễ; `findMine`, `findAll`, API đọc một đơn đều trả trường này.
- Đơn tự huỷ vẫn lưu `REJECTED` như trước (xem 30.9).

### 30.2 Số dư phép và điều chỉnh

- Thực hưởng năm Y = `baseDaysPerYear` + `floor(số năm thâm niên / seniorityYearsPerBonusDay)` + tổng điều chỉnh của năm Y. Không có `joinedAt` thì thâm niên bằng 0. Còn lại = thực hưởng − đã dùng − đang chờ; `usedDays` chỉ tính loại trừ số dư.
- `GET /leave-requests/me/balance` giữ các trường cũ, thêm `pendingDays`, `adjustmentDays`, `seniorityBonusDays`, `entitledDays`, `remainingDays`. Trợ lý ECAP (`get_my_leave_balance`) lấy thẳng các số này, không tự tính lại.
- Bảng mới `leave_balance_adjustments` (`organizationId`, `userId`, `year`, `days` khác 0 và có thể âm, `note` bắt buộc, `createdByUserId`): **chỉ thêm, không sửa, không xoá**. Quyền `organization:manage`. `POST /leave-requests/balance-adjustments` (`{ userId, year, days, note }`, `userId` phải thuộc tổ chức; sai trả `LEAVE_ADJUSTMENT_INVALID`) và `GET /leave-requests/balance-adjustments?userId=&year=`. Đây chỉ là phần điều chỉnh thủ công của ý "sổ phát sinh phép": phần đã dùng vẫn tính lại từ đơn đã duyệt, không ghi sổ riêng.

### 30.3 Lịch làm việc và ngày làm bù

- Bảng `work_schedules`, mỗi tổ chức một dòng, tự tạo mặc định khi đọc lần đầu: `workingWeekdays` (0 = Chủ nhật; mặc định thứ 2–6), `workStart` 08:30, `workEnd` 17:30, `lateGraceMinutes` 0, `earlyLeaveGraceMinutes` 0, `breakMinutes` 60. Kiểm tra: giờ dạng `HH:mm`, `workEnd > workStart`, thứ trong tuần 0–6 không trùng và không rỗng, số phút 0–240, số giờ làm một ngày phải dương; sai trả `WORK_SCHEDULE_INVALID`.
- Loại lịch mới `MAKEUP_WORKDAY` ("Ngày làm bù") trong Lịch công ty, cùng quyền với `HOLIDAY` (`CALENDAR_MANAGE`). Thứ tự ưu tiên: ngày lễ thắng tất cả; ngày làm bù biến ngày nghỉ trong tuần thành ngày làm; còn lại theo `workingWeekdays`. Chỉ `HOLIDAY` được dùng để kiểm tra trùng ngày lễ.
- API: `GET /work-calendar/schedule` (mọi thành viên), `PUT /work-calendar/schedule` (`organization:manage`), `GET /work-calendar/working-days?startDate=&endDate=` (mọi thành viên; trả `{ workingDays, holidays }`, khoảng tối đa 366 ngày). Gateway thêm hai tiền tố `/api/v1/timesheets`, `/api/v1/work-calendar` vào nhóm `hrm-service`.
- Nhãn "đi muộn" và khung đăng ký làm thêm trên giao diện đọc từ lịch này, không còn cố định 08:30–17:30. Một lịch cho cả tổ chức, chưa có ca kíp.

### 30.4 Bảng công tháng tính ở máy chủ

Hàm thuần `computeMonth` (`timesheet-calculator.ts`, không đụng cơ sở dữ liệu, có spec riêng) nhận tháng, thời điểm hiện tại, lịch, danh sách người, chấm công, đơn nghỉ và làm thêm đã duyệt, dòng sửa tay. Trình duyệt chỉ hiển thị và xuất CSV, MISA/Fast.

| Ký hiệu | Ý nghĩa | Công |
|---|---|---|
| `X` | Đi làm (đủ lượt vào, ra) | 1 |
| `Q` | Thiếu lượt chấm (quên chấm ra, ngày đã qua) | 1 |
| `LN` | Đi làm vào ngày nghỉ | 0 (giờ làm vẫn cộng) |
| `P` | Phép năm | 1 |
| `OM` | Nghỉ ốm | 1 |
| `KL` | Nghỉ không lương | 0 |
| `L` | Ngày lễ rơi vào ngày làm việc | 1 |
| `V` | Vắng | 0 |

Quy tắc mỗi ngày (theo thứ tự): trước `joinedAt` thì không có dòng; lễ trên ngày làm việc (theo tuần hoặc làm bù) là `L`; ngày nghỉ có chấm công là `LN`, không có thì không ký hiệu; ngày làm việc có chấm công thì đủ vào, ra là `X`, thiếu ra và đã qua ngày là `Q`; **chấm công thắng đơn nghỉ**; không chấm công mà có đơn đã duyệt thì `P`/`OM`/`KL` theo loại; không có gì thì ngày đã qua là `V`. Đi muộn và về sớm tính theo phút sau gia hạn của lịch; giờ làm trừ giờ nghỉ khi làm từ 5 giờ trở lên. Làm thêm chỉ tính theo đơn đã duyệt và **phần giao** với giờ chấm thực tế; có đơn mà không đủ giờ vào, ra thì 0 giờ và sinh ngoại lệ `OT_NO_ATTENDANCE`.

Tổng theo người gồm số ngày công thực tế, ngày làm ngày nghỉ, phép có lương, nghỉ không lương, lễ, vắng, `paidDays`, `expectedDays` (từ `max(đầu tháng, joinedAt)` tới cuối tháng), giờ thực tế, giờ chuẩn, số lần muộn, về sớm, thiếu lượt chấm ra, giờ làm thêm, cờ `hasManual`, `isNewMember` và `status` (`sufficient` | `insufficient` | `notJoined`).

Nhân viên đã vô hiệu hoá (`dim_user.is_active = false`) chỉ được tính ở kỳ đang mở nếu có chấm công trong tháng; trước đó họ bị tính vắng oan (xem `RevisionHistory.md` 04/11/2026).

- `GET /timesheets?month=YYYY-MM` (quyền `attendance:view`, phạm vi như các API chấm công khác): `{ month, period, schedule, standardDays, rows }`. Kỳ mở tính trực tiếp, kỳ khoá đọc `snapshot` rồi lọc theo phạm vi.
- `GET /timesheets/users/:userId?month=`: chi tiết từng ngày của một người (ký hiệu, giờ vào, ra, muộn, sớm, làm thêm, cờ sửa tay, ghi chú); ngoài phạm vi trả 404.
- `PUT /timesheets/entries` và `DELETE /timesheets/entries/:userId/:workDate`: sửa tay và bỏ sửa tay, quyền `attendance_adjustment:approve`. **Ghi chú bắt buộc**; chặn khi kỳ khoá, ngày tương lai, trước `joinedAt`, ký hiệu sai (`TIMESHEET_ENTRY_INVALID`). Bảng `timesheet_entries` chỉ lưu dòng sửa tay (duy nhất theo `organizationId`, `userId`, `workDate`); tính lại vẫn giữ các dòng này.

### 30.5 Khoá kỳ và mở khoá

- Bảng `timesheet_periods` (`organizationId`, `year`, `month`, `status` `OPEN`|`LOCKED`, người và thời điểm khoá, mở khoá, `unlockReason`, `snapshot` jsonb); chưa có dòng nghĩa là `OPEN`.
- `POST /timesheets/:month/lock` (quyền `organization:manage`, body `{ force? }`): chỉ tháng **đã kết thúc** (`TIMESHEET_PERIOD_NOT_ENDED`); đã khoá trả `TIMESHEET_PERIOD_ALREADY_LOCKED`; còn đơn nghỉ, làm thêm, giải trình đang chờ trong tháng thì trả 409 `TIMESHEET_PERIOD_HAS_PENDING` kèm số đơn, và chỉ khoá khi gửi `force: true`. Khoá lưu `snapshot` toàn tổ chức nên số không đổi khi dữ liệu gốc đổi.
- `POST /timesheets/:month/unlock` (`organization:manage`, `{ reason }` **bắt buộc**): chưa khoá trả `TIMESHEET_PERIOD_NOT_LOCKED`. Xoá snapshot, giữ dòng sửa tay.
- Tháng khoá chặn: duyệt hoặc từ chối đơn nghỉ, tạo và duyệt làm thêm, tạo và duyệt giải trình chạm tháng đó, sửa tay (`TIMESHEET_PERIOD_LOCKED` qua `PeriodLockService.assertOpen`). **Huỷ đơn đang chờ vẫn được.** Dòng kỳ được khoá ghi để hai người khoá cùng lúc không tạo trùng.

### 30.6 Ngoại lệ chấm công

`GET /timesheets/exceptions?month=&type=&page=&limit=` (quyền `attendance:view`, cùng phạm vi, sắp ngày giảm dần) dùng lại `computeMonth`, không có logic thứ hai. Loại: đi muộn, về sớm, vắng, quên chấm ra, chưa chấm vào hôm nay (đã quá giờ vào cộng gia hạn, không có đơn nghỉ), làm thêm không có chấm công. Kèm số đếm theo loại và số đơn đang chờ. Trên web là tab "Ngoại lệ" (`ExceptionsPanel.tsx`) trong thẻ chấm công của Quản lý hoặc toàn tổ chức.

### 30.7 Dữ liệu và bảng

| Thay đổi | Ghi chú |
|---|---|
| `leave_requests.leave_type` | Cột mới, backfill theo tiền tố `reason` |
| `dim_user.joined_at` (date, null) | Từ sự kiện IAM (`USER_REGISTERED`, đợt phát lại `USER_DEPARTMENT_CHANGED`), chỉ ghi khi sự kiện có giá trị; thiếu thì thâm niên 0 |
| `dim_user.is_active` (boolean, mặc định true) | Dùng cho quy tắc nhân viên vô hiệu hoá |
| `leave_balance_adjustments`, `work_schedules`, `timesheet_periods`, `timesheet_entries` | Bảng mới (30.2–30.5) |

Mã lỗi mới (có bản dịch `vi`/`en`/`ja` trong `errors.json`): `LEAVE_BALANCE_EXCEEDED`, `LEAVE_OVERLAP`, `LEAVE_NO_WORKING_DAYS`, `LEAVE_ADJUSTMENT_INVALID`, `WORK_SCHEDULE_INVALID`, `TIMESHEET_MONTH_INVALID`, `TIMESHEET_PERIOD_LOCKED`, `TIMESHEET_PERIOD_ALREADY_LOCKED`, `TIMESHEET_PERIOD_NOT_LOCKED`, `TIMESHEET_PERIOD_NOT_ENDED`, `TIMESHEET_PERIOD_HAS_PENDING`, `TIMESHEET_ENTRY_INVALID`.

### 30.8 Giao diện, dữ liệu demo và kiểm chứng

- Web: `NewLeaveRequestModal` có ô chọn loại nghỉ, hiện số ngày làm việc và phép còn lại, hiện lỗi `LEAVE_*` đã dịch; `LeavePolicyModal` có phần điều chỉnh số dư; `CalendarEventModal` và `CompanyCalendar` thêm "Ngày làm bù"; `WorkScheduleModal` mới; `MonthlyTimesheetTable` viết lại để lấy dữ liệu máy chủ (nhãn trạng thái kỳ, nút Khoá kỳ/Mở khoá, chú giải ký hiệu, bấm dòng mở `TimesheetDetailModal`); `ExceptionsPanel` mới. Ứng dụng di động `ecap-mobile` có ô chọn loại nghỉ: `flutter test` 27/27, `flutter analyze` không lỗi mới, **chưa chạy trên thiết bị thật**.
- `npm run seed:attendance` (`scripts/seed-attendance.js`): chấm công giả lập từ 01/10/2026 tới hôm qua cho Demo SME và Nội thất An Gia, kèm đơn nghỉ và làm thêm mẫu; idempotent; ảnh là một JPEG xám, không có khuôn mặt. Ghi thẳng SQL nên **không đi qua sự kiện**: Phân tích và phát hiện bất thường không tính dữ liệu này. Đây là dữ liệu giả lập.
- Kịch bản `scripts/mock-data/11-timesheet.js` (mới): 156/156 trên hệ thống thật.
- Kiểm thử chạy lại 04/11/2026: Jest 126 tệp / 1.461 kiểm thử (Nhân sự 391), Vitest web 40 tệp / 218, pytest `ml-service` 67 (đo 28/10, không đổi code), tổng 1.746. Typecheck toàn repo, `tsc` web, `lint:i18n-strings` (259 tệp) sạch. Playwright toàn bộ 18/18 trong một lần chạy (mốc cũ 11/17 ngày 24/10/2026); sáu test lỗi thời đã sửa, test Phân tích nay tạo dữ liệu thật trước khi chạy. Thao tác giao diện có ảnh: nghỉ phép 26/26, lịch công ty 8/8, bảng công 34/34 (đối chiếu tay từ dữ liệu gốc), chi tiết/khoá kỳ/ngoại lệ 35/35, ngôn ngữ `en`/`ja` 10/10, khổ 375px 7/7.

### 30.9 Hạn chế còn lại

- Chưa có ca kíp, xếp ca; một lịch cho cả tổ chức. Chưa có nghỉ nửa ngày.
- Chưa thông báo cho Quản lý khi có đơn nghỉ mới. Đơn tự huỷ vẫn lưu `REJECTED`, người huỷ nhận thông báo "đã bị từ chối".
- Trần làm thêm 40 giờ/tháng vẫn là hằng số.
- Không có ngày nghỉ việc: người đã có chấm công rồi bị vô hiệu hoá giữa tháng vẫn bị tính `V` các ngày sau đó.
- Trong tháng đang chạy, phần lớn nhân viên hiện "Thiếu công" vì công chuẩn tính cả tháng.
- Tọa độ văn phòng vẫn một điểm cho mỗi lần triển khai. API lịch không nhận ngày quá khứ nên không thêm lễ cho tháng đã qua qua giao diện.
- Quy tắc và phân quyền chưa kiểm với doanh nghiệp thật; dữ liệu demo là giả lập. Trợ lý ECAP phụ thuộc Gemini, Groq: mạng kém trả 503.

## 31. Rà soát trước bảo vệ: CI đủ image, người dùng phải thuộc tổ chức, Kho qua Gateway, số đo hiệu năng *(29/11/2026)*

Bốn điểm còn hở được rà lại trước buổi bảo vệ: CI chưa build image của 3 service; giao việc chưa kiểm tra người
được giao có cùng tổ chức; Kho được ghi "chưa xác minh sống qua Gateway" (§22.8); chưa có số đo hiệu năng.

### 31.1 CI build đủ 12 image

Job `docker-build` của `.github/workflows/ci.yml` thêm `messaging-service`, `inventory-service`, `ml-service` — xem
§11 (bổ sung 29/11/2026). Ba image build thử trên máy bằng đúng tham số của CI đều thành công.

### 31.2 Người được giao việc, thành viên và người phụ trách dự án phải thuộc tổ chức

- **Trước:** `TasksService.assign()`, `ProjectsService.addMember()` và `leadUserId` của `create()`/`update()` nhận một
  `userId` bất kỳ. Ghi chú 25/07 và 27/08/2026 coi đây là hạn chế mức thấp vì Project-Task Service không tra được
  người dùng của IAM Service. Không lộ dữ liệu tổ chức khác, nhưng gắn được việc cho một mã người dùng không thuộc tổ chức.
- **Nay:** từ §28 (26/10/2026) service này đã có read-model `dim_user` (mã người dùng, mã tổ chức) cập nhật từ
  `iam.events`. Hàm `assertOrganizationUser()` (`src/user-directory/user-directory.ts`) kiểm tra `dim_user` có dòng
  `(organization_id, user_id)` không; không có → **404 `USER_NOT_FOUND`** (dùng lại mã lỗi đã có, giao diện đã có bản
  dịch ba ngôn ngữ). Gọi ở 4 chỗ: `assign()`, `addMember()` (đặt sau nhánh "đã có" nên tính idempotent không đổi),
  `create()` khi có `leadUserId`, `update()` khi đổi sang người phụ trách mới (bỏ người phụ trách — `null` — không cần kiểm tra).
- **Độ trễ:** người vừa được mời chỉ có trong `dim_user` sau khi sự kiện `USER_REGISTERED` đi qua outbox → Kafka. Đo
  trên tổ chức E2E (3 mẫu): giao việc được sau **1,8–2,4 giây**, trước đó nhận 404. Chấp nhận ở quy mô đồ án;
  `scripts/seed.js` thử lại tối đa 15 lần, mỗi lần cách 1 giây, để seed trên hệ thống mới không dừng giữa chừng.
- **Dữ liệu thật:** trước khi bật, đối chiếu 71/71 người dùng có tổ chức bên IAM đều có trong `dim_user` cùng mã tổ
  chức — không chặn nhầm ai (IAM còn phát lại `USER_DEPARTMENT_CHANGED` cho mọi người dùng mỗi lần khởi động).
- **Kiểm thử:** 6 unit test mới (project-task-service 73 → 79); kịch bản `03-projects.js` thêm 5 kiểm tra với người
  của tổ chức E2E (18 → 23, xem `Mock_data.md` §4.3).
- **Chưa sửa (cùng loại, ngoài phạm vi đợt này):** `FilesService.share()` của Document Service chưa kiểm tra
  `sharedWithUserId` thuộc tổ chức — vẫn như ghi chú 25/07/2026 (chỉ lộ việc một UUID có tồn tại qua thông báo).

### 31.3 Kho qua Gateway

Ghi chú "chưa xác minh sống qua Gateway" ở §22.8 đã lỗi thời từ 24/10/2026: kịch bản `05-crm-inventory.js` gọi toàn
bộ API Kho qua Gateway (cổng 3000) và đạt 27/27 các ngày 24/10, 26/10, 04/11 và chạy lại 29/11/2026. Xem §22.8 (bổ sung).

### 31.4 Số đo hiệu năng

Kịch bản mới `scripts/mock-data/12-performance.js` (chỉ đọc, xem `Mock_data.md` §4.11). Lần đo 29/11/2026 trên tổ
chức Demo SME (25 người dùng, 5 dự án, 44 công việc), máy phát triển Windows 11, 16GB RAM, máy ảo Docker 5GB, 26
container; đo từ máy host qua cổng Docker Desktop, cache Redis đã ấm.

| Endpoint (qua Gateway) | n | p50 (ms) | p95 (ms) |
|---|---|---|---|
| 13 endpoint đọc của 9 service nghiệp vụ và `ml-service` | 30 mỗi endpoint | 8–22 | 14–35 |
| `GET /users?limit=100` (chậm nhất trong nhóm đọc) | 30 | 22 | 35 |
| `POST /auth/login` (bcrypt) | 10 | 85 | 100 |
| `POST /ml/anomalies?range=30d` (Isolation Forest) | 5 | 128 | 153 |

Dashboard trên Chromium, tải lại cả trang, tới khi request API cuối cùng trả về: Org Admin (16 request) trung vị
**171 ms**, tối đa 272 ms; Employee (13 request) trung vị **128 ms**, tối đa 279 ms — đạt yêu cầu "dưới 2 giây".
**Giới hạn của số đo:** một máy, dữ liệu demo nhỏ, không đo thông lượng (Gateway giới hạn 300 request/phút/người dùng),
không đo khi cache Redis nguội.

### 31.5 Lỗi phát hiện khi chạy lại bộ kịch bản và đã sửa

Chạy lại 01–06, 09, 11 và 07 (phần không tốn hạn ngạch) trên hệ thống thật ngày 29/11/2026. Cả hai lỗi nằm ở
kịch bản kiểm thử `11-timesheet.js`, không ở hệ thống; đều phụ thuộc ngày chạy:

- Kiểm tra `isNewMember` thiếu điều kiện "ngày vào làm không quá cuối tháng" (máy chủ: `joinedAt` nằm trong tháng),
  nên FAIL khi tài khoản "người mới" của tổ chức E2E vào làm 04/11 mà kịch bản xem tháng 10.
- Phần "người đã vô hiệu hoá nhưng có chấm công" chèn chấm công vào tháng 10 — trước ngày vào làm — nên máy chủ bỏ qua
  đúng thiết kế. Nay chọn ngày làm việc sau ngày vào làm (sang tháng hiện tại nếu cần). Hai câu SQL ghi cứng ngày
  "-31" đổi sang ngày cuối tháng thật (tháng 30 ngày làm psql báo lỗi — sẽ hỏng nếu chạy kịch bản trong tháng 12).

Một lần `fetch failed` (cổng Docker Desktop reset kết nối vài phút sau khi dựng lại stack) không lặp lại ở hai lần chạy sau;
không service nào khởi động lại. Kết quả cuối: `Mock_data.md` §14.

Bộ Vitest cũng lộ một test phụ thuộc ngày: `OvertimeRegistrationModal.test.tsx` mở form với ngày mặc định là hôm nay; cuối
tuần form không kiểm tra trùng giờ hành chính (đúng thiết kế) nên test FAIL khi chạy thứ 7/Chủ nhật (29/11/2026 là Chủ nhật).
Test nay cố định "hôm nay" là thứ 4, 04/11/2026 (`vi.useFakeTimers({ toFake: ['Date'] })`).

### 31.6 Kiểm tra

Dựng lại toàn bộ image (26 container healthy). `lint` 0 lỗi (cảnh báo như cũ), `lint:i18n-strings` sạch (259 tệp),
`typecheck` sạch. Jest 127 tệp / **1.469** kiểm thử (project-task-service 73 → 79, analytics-service 211 → 213), đạt ngưỡng coverage; Vitest 40 tệp / 218; pytest 67 (đo 28/10/2026,
`ml-service` không đổi code); tổng **1.754**. Playwright `e2e/` toàn bộ **18/18** (`--retries=0`, xem §31.7).

### 31.7 Lỗi thật tìm ra khi chạy lại Playwright: bảng tổng hợp Phân tích bị hụt dữ liệu

Lần chạy Playwright đầu tiên 15/18. Ba test hỏng được truy tới nguyên nhân:

- `analytics.spec.ts` — biểu đồ "Xu hướng hoạt động tài liệu" rỗng vì `GET /analytics/document-activity` trả `[]` dù
  `fact_document_events` có 10 sự kiện ngày 04/11. **Lỗi thật:** chính sách làm mới hằng giờ chỉ xét cửa sổ
  [now − 3 ngày, now − 1 giờ]; stack tắt trong vòng 1 giờ sau buổi chạy 04/11 và chỉ bật lại sau hơn 3 ngày, nên ngày đó
  không bao giờ được tổng hợp (`materialized_only = true`, không có tổng hợp thời gian thực bù vào). Đối chiếu toàn bộ:
  `daily_document_activity` thiếu 4/88 ngày (34/512 sự kiện), `daily_task_summary` 4/133 ngày (53/764),
  `daily_product_sales_summary` **22/40 ngày (26/52 giao dịch)** — giao dịch mua do `seed-inventory.js` tạo mang ngày mua
  trong quá khứ nên nằm ngoài cửa sổ ngay từ đầu (`seed.js` có tự làm mới cho dữ liệu lịch sử của nó, `seed-inventory.js`
  thì không). **Sửa:** làm mới thủ công 4 aggregate (`CALL refresh_continuous_aggregate(<view>, NULL, now() − 1 giờ)`)
  → 0 ngày thiếu; `refreshContinuousAggregates()` chạy lúc Analytics Service khởi động (sau các bước tạo bảng, mỗi aggregate
  lỗi riêng chỉ cảnh báo), 2 unit test. Kiểm chứng: chèn 1 sự kiện ghi lùi 10 ngày → aggregate không có ngày đó → dựng lại
  `analytics-service` → log "Da lam moi 4/4", ngày đó xuất hiện; sau đó xoá sự kiện giả và làm mới lại khoảng đó. Kịch
  bản 06 sau khi dựng lại: 24/24. **Hạn chế còn lại:** giao dịch nhập lùi quá 3 ngày lúc service đang chạy chỉ được tổng
  hợp ở lần khởi động sau.
- `admin-members.spec.ts` — bảng thành viên (đã thêm cột Mã NV, SĐT) rộng hơn khung 1280 px; Playwright tự cuộn ngang tới
  nút "⋮" ngay lúc bấm, sự kiện cuộn tới trễ một nhịp nên `Dropdown` vừa mở tự đóng (quy tắc "cuộn ngoài panel thì đóng").
  Xác nhận bằng script ghi sự kiện cuộn. Người dùng bấm vào nút đang hiện thì không bị. Test nay cuộn trước rồi mới mở menu.
- `projects-and-tasks.spec.ts` (chỉ hỏng khi chạy cả bộ) — thẻ ở lại "Đang làm"; lịch sử trạng thái chỉ có TODO → DOING.
  `toHaveValue('DOING')` đạt ngay nhờ cập nhật optimistic nên 2 PATCH gửi sát nhau có thể tới máy chủ sai thứ tự (DONE trước
  → 400 TODO → DONE, giao diện hoàn tác). Test nay chờ máy chủ trả 200 cho từng bước.

Thêm: `hrm.spec.ts` (test cuối) nhận 429 vì cả bộ dùng một tài khoản Org Admin và nay chạy xong trong khoảng 50 giây —
vượt giới hạn 300 request/phút/người dùng (có chủ đích). Test chờ hết cửa sổ 60 giây rồi thử lại (timeout riêng 120 giây).

**Múi giờ của 3 aggregate trên máy demo (giữ nguyên, quyết định của chủ dự án 29/11/2026):** `daily_task_summary`,
`weekly_project_progress`, `daily_document_activity` trên CSDL máy phát triển được tạo trước 25/08/2026 nên gom theo ngày UTC;
`001-init.sql` hiện tại gom theo `Asia/Ho_Chi_Minh` và `daily_product_sales_summary` (tạo sau) đã đúng. Cài mới (volume
mới) thì cả 4 đều gom theo giờ Việt Nam. Đổi trên máy demo cần `DROP` và tạo lại 3 view (dữ liệu tính lại từ bảng gốc) —
không làm trước buổi bảo vệ để giữ nguyên dữ liệu demo.

## 32. Vai trò theo phạm vi dữ liệu, cây phòng ban, vai trò tự tạo, bản demo tách riêng *(08/12/2026)*

Trước đây phạm vi dữ liệu suy ra từ quyền của từng module: có `USER_MANAGE` thì thấy cả tổ chức, có quyền duyệt của
module thì thấy phòng mình, còn lại chỉ thấy của mình. Cách này không có chỗ cho Giám đốc (thấy hết nhưng không quản
trị người dùng) hay Kế toán (thấy cả công ty nhưng chỉ ở vài module). Phòng ban cũng chỉ có một cấp.

### 32.1 Phạm vi dữ liệu gắn vào vai trò

- `roles` thêm `data_scope` (`organization` | `department` | `self`), `system_key`, `description`. `system_key` giữ
  định danh ổn định của 4 vai trò hệ thống: Org Admin, Director, Manager, Employee. Vai trò tự tạo có `system_key` null.
- Vai trò mặc định: Quản trị viên và Giám đốc có phạm vi `organization`, Trưởng phòng `department`, Nhân viên `self`.
- Giám đốc có mọi quyền trừ `ADMIN_ONLY_PERMISSIONS`: `ORG_MANAGE`, `USER_INVITE`, `USER_MANAGE`, `ROLE_MANAGE`,
  `DEPARTMENT_MANAGE`, `SYSTEM_MANAGE`.
- Lúc khởi động, `PermissionsSeederService` điền `system_key`/`data_scope` theo tên cho vai trò cũ, rồi thêm vai trò
  Giám đốc cho tổ chức chưa có.
- JWT mang `dataScope`, là phạm vi rộng nhất trong các vai trò của người dùng.
- JWT cũng mang `departmentIds`: phòng mình thuộc, phòng mình là trưởng (`managerId`) và mọi phòng con của chúng.
  Gateway chuyển tiếp hai giá trị này qua header `x-data-scope` / `x-department-ids`.
- `resolveDataScope()` (`@app/common-dto`) quyết định phạm vi: thiếu hoặc sai thì tính là `self`; `department`
  không có phòng nào thì cũng hạ về `self`.
- Quyền vẫn quyết định module nào được dùng; phạm vi chỉ quyết định rộng hẹp.
- Các service đã chuyển sang phạm vi theo vai trò: CRM, HRM (danh sách, bảng công, quyền duyệt đơn), Project-Task,
  Document, Notification, Analytics (KPI, hoạt động gần đây, phòng WebSocket) và ml-service (bất thường, ảnh nhận diện).
- Quyền quản trị tài liệu vẫn chỉ của `ORG_MANAGE`: thư mục RESTRICTED và việc ghi vào cây toàn công ty.

### 32.2 Cây phòng ban

- `departments.parent_id` cho phép xếp Khối → Phòng → Tổ. Phòng cha phải cùng tổ chức và không được tạo vòng
  (`DEPARTMENT_PARENT_CYCLE`). Phòng còn phòng con thì không xoá được (`DEPARTMENT_HAS_CHILDREN`).
- Phạm vi `department` gồm cả phòng con, nên trưởng khối thấy mọi phòng trong khối.
- Đổi cây hoặc đổi vai trò có hiệu lực từ lần làm mới token kế tiếp, giống cơ chế của permissions.

### 32.3 Vai trò tự tạo, chức danh

- API mới: `POST/PATCH/DELETE /roles`, gồm tên, mô tả, phạm vi và tập quyền ban đầu.
- Lỗi trả về:
  - `ROLE_NAME_TAKEN`: tên vai trò đã có;
  - `SYSTEM_ROLE_LOCKED`: vai trò hệ thống chỉ sửa được mô tả;
  - `ROLE_IN_USE`: còn người giữ vai trò thì không xoá được.
- Đổi phạm vi của vai trò phát `USER_ROLES_CHANGED`.
- `users.job_title` (chức danh) chỉ để hiển thị, không ảnh hưởng quyền.
- Tên vai trò tự tạo có thể có dấu ("Kế toán"), mà header HTTP chỉ nhận ASCII: Node ném `ERR_INVALID_CHAR` và
  Gateway sập. Vì vậy Gateway mã hoá từng tên trong `x-roles` bằng `encodeURIComponent`, mã hoá luôn dấu phẩy
  trong tên. `InternalAuthGuard` và `app/auth.py` của ml-service giải mã lại.
  Lỗi này tìm ra khi chạy thật bản demo: lần đầu tài khoản Kế toán gọi API làm Gateway khởi động lại.
- Web:
  - trang Vai trò & quyền có danh sách vai trò kèm số người giữ, cùng modal tạo/sửa (có tuỳ chọn sao chép quyền
    từ vai trò khác);
  - trang Phòng ban hiển thị dạng cây và cho chọn phòng cha;
  - Dashboard/Phân tích lọc phòng ban theo phạm vi (`useDepartmentFilter`).
- Mobile: hồ sơ hiển thị chức danh, tên vai trò tiếng Việt và phạm vi dữ liệu.

### 32.4 Hệ thống trống và bản demo tách riêng

- `docker compose --env-file .env up -d` khởi động hệ thống trống, chỉ có Super Admin.
- Bản demo chạy kèm `infra/.env.demo`. File này đặt `COMPOSE_PROJECT_NAME=ecap-demo`, nên demo có bộ volume riêng,
  và bật profile `demo`, gồm service `demo-seed` (`infra/demo-seed/Dockerfile`).
- `demo-seed` chờ Gateway healthy, chạy `scripts/demo-seed.js` (`seed.js` → `seed-inventory.js` →
  `seed-attendance.js`) rồi ghi dấu vào volume `demo-seed-state`. Các lần `up` sau nó bỏ qua.
- `seed-attendance.js` ghi qua `docker exec`, nên `demo-seed` mount `docker.sock`. Chỉ dùng trên máy demo.
- Các service có `image: ecap-sme-<service>` cố định, nên bản demo dùng lại image đã build.
- Hai bản dùng chung `container_name` và cổng, nên mỗi lúc chỉ chạy một bản.
- Seed mới:
  - cây Khối Kinh doanh (Kinh doanh, Marketing) và Khối Vận hành (Kỹ thuật, Nhân sự, Kế toán);
  - 13 nhân viên có chức danh: Giám đốc, giám đốc khối, 4 trưởng phòng, 2 người giữ vai trò tự tạo "Kế toán"
    (phạm vi toàn doanh nghiệp, quyền xem bảng công/đơn từ/CRM/kho), 5 nhân viên;
  - hậu tố email cố định `+227860` (`SEED_EMAIL_SUFFIX`; tổ chức E2E dùng `e2e`).
- Đã gỡ bộ Nội thất An Gia và cơ chế `SEED_DATASET`.

## 33. Lương, hợp đồng lao động và nghỉ việc *(10/12/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (10/12/2026): kiểm thử đơn vị và luồng (hrm 424/424, web vitest
> 220/220); trên Docker, Kế toán tính được kỳ lương 11/2026 cho 13 nhân viên demo (§34.6). Mobile chưa có màn phiếu lương.

Ba phần này là một module trong `hrm-service`, không có service hay cơ sở dữ liệu mới. Lý do: lương cần đúng những
dữ liệu hrm đã có (bảng công đã khoá, đơn nghỉ, số dư phép, lịch làm việc, `dim_user`), nên đặt cùng chỗ tránh phải
đồng bộ chéo service. Mã nguồn: `apps/hrm-service/src/payroll`, `contracts`, `offboarding`.

### 33.1 Dữ liệu

| Bảng | Nội dung |
| --- | --- |
| `payroll_parameters` | Tham số pháp lý theo mốc hiệu lực; khoá duy nhất (tổ chức, mã, `effective_from`) |
| `salary_components` | Thành phần lương: mã, tên, loại (`EARNING`, `DEDUCTION`, `EMPLOYER`, `INFO`), công thức, có chịu thuế, thứ tự, đang dùng |
| `payroll_profiles` | Số người phụ thuộc và mã số thuế của từng nhân viên |
| `payroll_runs` | Kỳ lương theo tháng (`DRAFT` → `LOCKED`), tổng hợp, danh sách người thiếu hợp đồng |
| `payslips` | Phiếu lương: các biến đầu vào, khoản nhập tay (thưởng, khấu trừ khác), từng dòng, tổng thu nhập, thu nhập chịu thuế, khấu trừ, thực lĩnh, chi phí doanh nghiệp |
| `labor_contracts` | Hợp đồng: số, loại, thời hạn, lương cơ bản, lương đóng bảo hiểm, phụ cấp (`PC_*`), tài liệu PDF, trạng thái, ngày đã nhắc hạn |
| `contract_appendices` | Phụ lục: ngày hiệu lực và các giá trị thay đổi (lương, lương đóng BH, phụ cấp, ngày kết thúc) |
| `offboarding_requests` | Đơn nghỉ việc: trạng thái, ngày làm việc cuối, danh mục bàn giao, số liệu chốt lương cuối |

Mọi bảng có `organization_id`. Các thao tác dễ tranh chấp dùng advisory lock của PostgreSQL: nạp cấu hình mặc định
theo tổ chức, tạo kỳ lương theo tháng, tạo hợp đồng và tạo đơn nghỉ việc theo nhân viên.

### 33.2 Công thức lương

Kế toán cấu hình thành phần lương bằng công thức kiểu Excel. `formula.ts` là bộ phân tích đệ quy xuống tự viết,
không dùng `eval`:

- số, phần trăm (`8%`), tên biến (tự viết hoa), `+ - * /`, ngoặc, so sánh trả về 1 hoặc 0;
- hàm `IF` (chỉ tính nhánh được chọn), `MIN`, `MAX`, `ROUND` (cho phép số chữ số âm), `ABS`, `THUE_LUY_TIEN`;
- ngăn cách đối số bằng `,` hoặc `;`; công thức dài tối đa 1000 ký tự, lồng tối đa 40 tầng.

`payroll-engine.ts` tính các thành phần theo thứ tự phụ thuộc (có ghi nhớ), báo lỗi khi công thức vòng lặp hoặc dùng
biến không tồn tại. Mỗi lần thêm hoặc sửa một thành phần, cả tập thành phần đang dùng được kiểm tra lại. Hai biến tổng
hợp: `TONG_THU_NHAP` (tổng các khoản thu nhập) và `THU_NHAP_CHIU_THUE` (các khoản thu nhập chịu thuế). Khoản tiền làm
tròn nửa lên ra xa số 0; thành phần `INFO` giữ nguyên độ chính xác.

Biến có sẵn cho mỗi phiếu lương:

- từ hợp đồng: `LUONG_CO_BAN`, `LUONG_DONG_BH`, `TONG_PHU_CAP`, `HD_THU_VIEC`, `HD_DUOI_3_THANG` và từng phụ cấp
  `PC_*` (không có thì bằng 0);
- từ bảng công đã khoá: `NGAY_CONG`, `CONG_CHUAN`, `NGAY_LAM_THUC_TE`, `NGAY_LAM_NGAY_NGHI`, `NGAY_PHEP`, `NGAY_LE`,
  `NGAY_KHONG_LUONG`, `NGAY_VANG`, `NGAY_KHONG_HUONG_LUONG`, `SO_LAN_DI_MUON`, `SO_LAN_VE_SOM`, `GIO_CHUAN_NGAY`,
  `GIO_OT_NGAY_THUONG`, `GIO_OT_NGAY_NGHI`, `GIO_OT_NGAY_LE` (giờ tăng ca xếp theo thứ tự ưu tiên lễ > nghỉ tuần > ngày thường);
- khác: `SO_NGUOI_PHU_THUOC`, `THUONG`, `KHAU_TRU_KHAC`, `TRO_CAP_THOI_VIEC`, `TIEN_PHEP_CON_LAI`,
  `LUONG_TOI_THIEU_VUNG` (suy ra từ `LTTV_VUNG_{VUNG_DOANH_NGHIEP}`) và mọi tham số ở §33.3.

Thành phần mặc định nạp cho tổ chức mới:

| Loại | Thành phần |
| --- | --- |
| Giá trị trung gian | `DON_GIA_GIO`, `LUONG_TINH_BH` (trần 20 × mức tham chiếu), `LUONG_TINH_BHTN` (trần 20 × lương tối thiểu vùng); cả hai bằng 0 khi `NGAY_KHONG_HUONG_LUONG ≥ 14` |
| Thu nhập | `LUONG_THOI_GIAN`, `PHU_CAP`, `LUONG_TANG_CA` (phần 100%), `PHU_TROI_TANG_CA` (phần 50/100/200% vượt lên, miễn thuế), `THUONG_KY`, `TIEN_PHEP_CHUA_NGHI`, `TC_THOI_VIEC` (miễn thuế) |
| Khấu trừ | `BHXH_NLD`, `BHYT_NLD`, `BHTN_NLD`, `THUE_TNCN`, `KHAU_TRU_KHAC_KY` |
| Doanh nghiệp đóng | `BHXH_DN`, `BHYT_DN`, `BHTN_DN`, `KPCD_DN` |

`THUE_TNCN`: hợp đồng dưới 3 tháng hoặc thử việc khấu trừ 10% khi thu nhập từ 2 triệu; còn lại tính lũy tiến trên thu
nhập chịu thuế trừ bảo hiểm và giảm trừ gia cảnh.

### 33.3 Tham số pháp lý theo mốc hiệu lực

Mỗi tham số có nhiều mốc. Khi tính kỳ lương, hệ thống lấy mốc mới nhất có `effective_from` không sau ngày cuối tháng.
Nhà nước đổi mức thì kế toán thêm mốc mới, không sửa mốc cũ, nên kỳ lương cũ tính lại vẫn ra đúng số cũ.

| Tham số | Giá trị nạp sẵn |
| --- | --- |
| `VUNG_DOANH_NGHIEP` | 1 |
| `LTTV_VUNG_1..4` | từ 01/07/2024: 4,96 / 4,41 / 3,86 / 3,45 triệu (NĐ 74/2024); từ 01/01/2026: 5,31 / 4,73 / 4,14 / 3,70 triệu (NĐ 293/2025); từ 01/01/2027: 5,70 / 5,08 / 4,45 / 4,04 triệu |
| `LUONG_THAM_CHIEU` | từ 01/07/2024: 2,34 triệu; từ 01/07/2026: 2,53 triệu |
| `HE_SO_TRAN_BHXH`, `HE_SO_TRAN_BHTN` | 20, 20 |
| Tỷ lệ bảo hiểm (từ 01/07/2025) | người lao động 8% / 1,5% / 1%; doanh nghiệp 17,5% / 3% / 1%; KPCĐ 2% |
| `GIAM_TRU_BAN_THAN`, `GIAM_TRU_PHU_THUOC` | từ 2020: 11 / 4,4 triệu (NQ 954/2020); từ 01/01/2026: 15,5 / 6,2 triệu (NQ 110/2025) |
| `NGUONG_KHAU_TRU_10`, `TY_LE_KHAU_TRU_10` | 2 triệu, 10% |
| Biểu thuế lũy tiến | biểu 7 bậc cũ; từ 01/01/2026 biểu 5 bậc: ngưỡng 10 / 30 / 60 / 100 triệu, thuế suất 5 / 10 / 20 / 30 / 35% |

Biểu thuế lưu dạng tham số `THUE_SO_BAC`, `THUE_BAC_i_DEN`, `THUE_BAC_i_TY_LE`. Mốc 01/01/2026 cho biểu 5 bậc là lựa
chọn của dự án: Luật Thuế TNCN sửa đổi có hiệu lực 01/07/2026 nhưng biểu 5 bậc áp dụng cho thu nhập tiền lương từ kỳ
tính thuế 2026; nếu cách hiểu khác, kế toán chỉ cần đổi ngày của mốc. Toàn bộ giá trị trên là mặc định, kế toán cần đối
chiếu văn bản hiện hành trước khi dùng thật.

### 33.4 Kỳ lương

1. Kỳ công của tháng phải ở trạng thái khoá (`PAYROLL_TIMESHEET_NOT_LOCKED`). Mỗi tháng chỉ có một kỳ lương.
2. Tạo kỳ lương: mỗi nhân viên có hợp đồng hiệu lực trong tháng được một phiếu lương. Người không có hợp đồng được
   liệt kê trong `missingContractUserIds`.
3. Đổi hợp đồng giữa tháng: `LUONG_CO_BAN` là bình quân theo công thực tế của từng đoạn điều khoản. Phụ cấp, lương
   đóng bảo hiểm và loại hợp đồng lấy theo hợp đồng còn hiệu lực ở cuối tháng.
4. Ở trạng thái `DRAFT`, kế toán nhập thưởng và khấu trừ khác cho từng phiếu, cả kỳ được tính lại. Có thể tính lại
   hoặc xoá kỳ nháp.
5. Khoá kỳ (`LOCKED`) phát sự kiện `payslip.issued` cho từng nhân viên. Từ đây kỳ lương không sửa được, và kỳ công
   của tháng đó không mở khoá được nữa (`TIMESHEET_PERIOD_HAS_PAYROLL`).
6. Nhân viên chỉ thấy phiếu lương của kỳ đã khoá. Người có `payroll:view` thấy phiếu trong phạm vi dữ liệu của mình.

### 33.5 Hợp đồng lao động

- Loại hợp đồng và ràng buộc thời hạn (Bộ luật Lao động 2019 Điều 20, 25):
  - không xác định thời hạn: không có ngày kết thúc;
  - xác định thời hạn: tối đa 36 tháng;
  - dưới 3 tháng: ngày kết thúc trước mốc tròn 3 tháng;
  - thử việc: tối đa 180 ngày.
- "Đủ N tháng" tính theo mốc tròn tháng trừ một ngày: 01/01–31/12 là đúng 12 tháng.
- Một nhân viên không có hai hợp đồng trùng thời gian (`CONTRACT_OVERLAP`).
- Phụ lục thay đổi lương, lương đóng bảo hiểm, phụ cấp hoặc gia hạn từ ngày hiệu lực. Phụ lục gia hạn chỉ được ký một
  lần (NĐ 145/2020 Điều 14), ngày mới phải sau ngày cũ và vẫn đúng ràng buộc của loại hợp đồng.
- Bản PDF đã ký lưu ở Tài liệu, hợp đồng giữ `document_id`.
- Job `@Cron('0 8 * * *')` (giờ Việt Nam) nhắc hợp đồng hết hạn trong 30 ngày tới bằng sự kiện `contract.expiring`,
  gửi cho nhân viên và người tạo hợp đồng, mỗi ngày kết thúc chỉ nhắc một lần.
- Trạng thái hiển thị: chưa hiệu lực, đang hiệu lực, hết hạn, đã chấm dứt.

### 33.6 Nghỉ việc

Luồng: `PENDING` → `HANDOVER` → `SETTLING` → `COMPLETED`, nhánh phụ `REJECTED`, `CANCELLED`.

1. Nhân viên nộp đơn với ngày nghỉ dự kiến và lý do. Người có `offboarding:approve` có thể nộp thay cho nhân viên
   trong phạm vi của mình. Mỗi nhân viên chỉ có một đơn đang mở.
2. Hệ thống tính thời hạn báo trước (Điều 35): 45 ngày với hợp đồng không xác định thời hạn, 30 ngày với hợp đồng xác
   định thời hạn từ 12 tháng, 3 ngày làm việc với hợp đồng ngắn hơn, 0 khi thử việc. Đơn hiển thị ngày sớm nhất và cảnh
   báo nếu ngày dự kiến sớm hơn.
3. Duyệt: chốt ngày làm việc cuối và tạo danh mục bàn giao (4 mục mặc định nếu người duyệt không nhập), gửi
   `offboarding.approved`. Từ chối bắt buộc có ghi chú, gửi `offboarding.rejected`.
4. Bàn giao: từng mục có người nhận và trạng thái xong. Chỉ chuyển sang chốt lương khi mọi mục đã xong.
5. Chốt lương cuối, hệ thống gợi ý:
   - trợ cấp thôi việc (Điều 46): nửa tháng lương cho mỗi năm làm việc không đóng BHTN; cần tổng thời gian làm việc
     từ 12 tháng; phần tháng lẻ đến 6 tháng tính nửa năm, trên 6 tháng tính một năm;
   - phép năm chưa nghỉ (Điều 113): số ngày phép còn lại × lương / số ngày công chuẩn của tháng trước.
   Kế toán sửa được các số này. Chúng đi vào kỳ lương của tháng nghỉ việc qua biến `TRO_CAP_THOI_VIEC` và
   `TIEN_PHEP_CON_LAI`; kỳ đó đã khoá thì không sửa được nữa.
6. Hoàn tất: kỳ lương của tháng nghỉ việc phải đã khoá và có phiếu của nhân viên. Hợp đồng đang hiệu lực được chấm
   dứt vào ngày làm việc cuối.

### 33.7 Quyền, API và sự kiện

| Quyền | Dùng cho | Mặc định |
| --- | --- | --- |
| `payroll:view` | Xem kỳ lương và phiếu lương của người khác | Giám đốc; vai trò Kế toán trong bản demo |
| `payroll:manage` | Tính, khoá kỳ lương; cấu hình thành phần, tham số, hồ sơ thuế; chốt lương cuối | như trên |
| `contract:view` / `contract:manage` | Xem / tạo, sửa, thêm phụ lục, chấm dứt hợp đồng | như trên |
| `offboarding:approve` | Duyệt, từ chối đơn nghỉ việc; quản lý bàn giao | Giám đốc, Trưởng phòng |

Quyền mới được tạo lần đầu khi IAM khởi động sẽ tự gán cho các vai trò hệ thống theo `DEFAULT_ROLE_PERMISSIONS`, nên tổ
chức đã có từ trước cũng nhận được.

API (qua Gateway, tiền tố `/api/v1`):

- `/payroll`: `GET payslips/me`, `GET payslips/:id`, `GET|POST runs`, `GET|DELETE runs/:id`, `POST runs/:id/recalculate`,
  `PATCH runs/:id/payslips/:payslipId`, `POST runs/:id/lock`, `GET variables`, CRUD `parameters` và `components`,
  `GET profiles`, `PUT profiles/:userId`;
- `/contracts`: `GET me`, `GET /` (lọc trạng thái, sắp hết hạn), `GET :id`, `POST`, `PATCH :id`, `POST :id/appendices`,
  `POST :id/terminate`;
- `/offboarding`: `POST`, `GET me`, `GET`, `PATCH :id/cancel|approve|reject`, `PUT :id/handover`,
  `POST :id/handover/complete`, `PATCH :id/settlement`, `POST :id/complete`.

Sự kiện qua outbox, topic HRM: `payslip.issued`, `contract.expiring`, `offboarding.approved`, `offboarding.rejected`.
notification-service dựng thông báo cho cả bốn; `contract.expiring` có câu khác nhau cho nhân viên và cho HR.

Mã lỗi mới: `PAYROLL_*` (công thức sai, trùng mã, trùng mốc, kỳ đã có, kỳ đã khoá, chưa khoá kỳ công, tính lỗi),
`PAYSLIP_NOT_FOUND`, `TIMESHEET_PERIOD_HAS_PAYROLL`, `CONTRACT_*` (không tìm thấy, sai thời hạn, trùng thời gian, không
còn hiệu lực), `OFFBOARDING_*` (không tìm thấy, sai bước, đã có đơn mở, bàn giao chưa xong, chưa khoá kỳ lương, không có
quyền). Web dịch đủ ba ngôn ngữ.

### 33.8 Giao diện web

Mục "Lương & Hợp đồng" trên thanh điều hướng, ba trang có thanh chuyển qua lại:

- `/payroll`: tab Phiếu lương của tôi, Kỳ lương (tạo, tính lại, nhập thưởng/khấu trừ, khoá, xoá nháp, cảnh báo thiếu
  hợp đồng) và Cấu hình lương (thành phần kèm danh sách biến, tham số theo mốc có đánh dấu mốc đang áp dụng, hồ sơ thuế);
- `/payroll/contracts`: hợp đồng của tôi; quản lý hợp đồng với lọc trạng thái, lọc sắp hết hạn, thêm phụ lục, chấm dứt;
- `/payroll/offboarding`: đơn của tôi; quản lý đơn với duyệt, danh mục bàn giao và chốt lương cuối.

Trang Vai trò & quyền có nhóm mới "Lương, Hợp đồng & Nghỉ việc". Seed demo gán quyền lương và hợp đồng cho vai trò
Kế toán và tạo hợp đồng cho 13 nhân viên; hợp đồng của Đặng Minh Khoa hết hạn 31/12/2026 để minh hoạ nhắc hạn.

### 33.9 Giản lược đã biết

- Phụ cấp, lương đóng bảo hiểm và loại hợp đồng lấy theo hợp đồng cuối tháng; chỉ lương cơ bản được bình quân khi đổi
  hợp đồng giữa tháng.
- Trợ cấp thôi việc gợi ý dùng lương hiện tại, chưa phải bình quân 6 tháng liền kề như luật quy định.
- Thời hạn báo trước theo ngày làm việc chỉ tính gần đúng (bỏ qua ngày lễ).
- Nhãn biến trả về từ `GET /payroll/variables` chỉ có tiếng Việt.
- Chưa có xuất phiếu lương ra PDF và chưa có màn phiếu lương trên mobile.

## 34. Một hệ quản trị CSDL: gộp PostgreSQL, bỏ MongoDB và Redis *(10/12/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (10/12/2026) trên stack Docker dựng mới: 16 container healthy, seed demo,
> 18/18 kiểm tra chức năng qua Gateway, sao lưu, bật/tắt CDC.

Mục tiêu của dự án nay không còn là minh hoạ nhiều loại CSDL (polyglot persistence) mà là để máy khách cài đặt và chạy
ổn định, thống nhất. Trước đây lớp dữ liệu gồm 8 container PostgreSQL, 1 TimescaleDB, 1 MongoDB (chỉ cho thông báo) và
1 Redis. Nay chỉ còn **một server PostgreSQL** (kèm extension TimescaleDB) cho mọi dữ liệu có cấu trúc, cộng MinIO cho
tệp; Kafka vẫn là kênh sự kiện, không phải CSDL.

### 34.1 Một server, mỗi service một database

- Container `postgres`, image `timescale/timescaledb:latest-pg16` ghim digest (PostgreSQL 16 + extension timescaledb),
  volume `postgres-data`, cổng host `127.0.0.1:5433`.
- `infra/postgres-init/10-create-databases.sh` chạy khi volume còn trống, và chạy lại ở mỗi lần `up` qua service một lần
  `postgres-provision` (script idempotent), nên service mới thêm sau này có database ngay trên volume cũ:
  - tạo cho mỗi service một role đăng nhập và một database do chính role đó sở hữu, rồi
    `REVOKE ALL ON DATABASE ... FROM PUBLIC` để role của service khác không kết nối được; role của service cũng
    không vào được database bảo trì `postgres`;
  - với analytics: tạo extension `timescaledb` bằng superuser, rồi chạy `infra/timescale-init/001-init.sql` bằng role
    analytics để hypertable và continuous aggregate thuộc về role đó.
- Tên database, role và mật khẩu lấy từ các biến `POSTGRES_<SERVICE>_*` và `TIMESCALE_*` đã có trong `infra/.env`.
  Biến mới: `POSTGRES_SUPERUSER`, `POSTGRES_SUPERUSER_PASSWORD`, `POSTGRES_NOTIFICATION_DB/USER/PASSWORD`. Bỏ `MONGO_*`
  và `REDIS_PASSWORD`. Các service vẫn đọc `DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD`, chỉ đổi `DB_HOST` thành `postgres`.
- `max_connections=200` (khoảng 10 service, mỗi service một pool 10 kết nối TypeORM, cộng script); giữ
  `wal_level=logical` và giới hạn slot cho profile CDC.
- Healthcheck `pg_isready -h 127.0.0.1`: trong lúc chạy script khởi tạo, server tạm chỉ nghe socket nội bộ, nên service
  khác không kết nối sớm vào database chưa tạo xong.
- `.gitattributes` ép `*.sh` dùng LF để script chạy được trong container khi repo được clone trên Windows.

Ranh giới dữ liệu giữa các service giữ nguyên: mỗi service chỉ có quyền trên database của mình. Điểm khác là các
database dùng chung CPU, RAM, đĩa và giới hạn kết nối của một server.

### 34.2 Thay Redis

| Chức năng | Trước (Redis) | Nay |
| --- | --- | --- |
| Thu hồi tài khoản bị vô hiệu hoá, bị xoá, thuộc tổ chức bị khoá | Khoá `blacklist:user:<id>` có TTL, ghi sau khi giao dịch đã commit (lỗi thì bỏ qua) | Bảng `revoked_users` của IAM, ghi **trong cùng giao dịch** với thao tác gốc, hạn bằng thời hạn access token. Kích hoạt lại tài khoản hoặc mở khoá tổ chức thì xoá bản ghi |
| Đọc danh sách thu hồi | Gateway và 3 server WebSocket gọi Redis mỗi request/kết nối | `GET /api/v1/internal/revoked-users` (IAM, chỉ trong `internal-net`, kiểm tra `x-internal-secret`). `RevokedUsersService`/`RevokedUsersModule` trong `@app/common-guard` giữ bản sao trong bộ nhớ, làm mới 5 giây một lần; IAM không trả lời thì giữ danh sách cũ |
| Blacklist refresh token | Khoá `refresh-blacklist:<id>` | Bỏ: bản ghi `refresh_tokens` bị xoá khi đăng xuất/xoay vòng đã đủ để từ chối token cũ |
| Đếm đăng nhập sai | `INCR` + `EXPIRE` bằng Lua script | Bảng `login_attempts`, một câu `INSERT ... ON CONFLICT DO UPDATE` nguyên tử; hết cửa sổ thì đếm lại từ 1 |
| Rate-limit của Gateway | `INCR` + `EXPIRE` | `RateLimitStore` trong bộ nhớ (fixed window), dọn cửa sổ hết hạn mỗi 60 giây |
| Bộ đệm KPI (8 giây) và nhận xét AI (30 phút) | Khoá JSON có TTL | `CacheService` trong bộ nhớ của analytics-service, tối đa 1000 mục |

`/health` của IAM, Gateway, analytics bỏ kiểm tra Redis. Lời gọi nội bộ dùng chung `isValidInternalSecret()`
(so sánh thời gian hằng) và `expectedInternalSecret()` nay nằm ở `@app/common-guard`.

### 34.3 Notification-service sang PostgreSQL

- 4 collection MongoDB thành 4 bảng TypeORM: `notifications`, `org_members`, `department_managers`, `failed_events`.
- `notifications` có unique `(event_id, user_id)`: Outbox gửi trùng thì lỗi `23505`, coi như đã xử lý. Lỗi dữ liệu không
  thể sửa bằng thử lại (`22P02` sai định dạng, `23502` thiếu trường, `22001` quá dài, `23514`) thì bỏ qua và ghi log,
  thay cho `ValidationError`/`CastError` của Mongoose.
- Lọc theo loại thông báo dùng `ILIKE 'tiền tố%'` có escape `\ % _`. `PATCH /notifications/:id/read` nhận UUID (trước là
  ObjectId); client vốn đọc trường `id` nên không phải sửa.
- `upsert` của TypeORM bỏ qua trường `undefined` khi cập nhật, giữ đúng ngữ nghĩa `$set` cũ của read-model.

### 34.4 Script, CDC, CI

- `npm run backup`/`restore`: dump và nạp từng database qua container `postgres` bằng superuser. Tên tệp `.sql` giữ theo
  tên container cũ nên bản sao lưu trước đây vẫn nạp được; thêm `postgres-notification.sql`. Bản sao lưu MongoDB cũ không
  còn phục hồi được.
- `scripts/mock-data/lib.js`: `sql('postgres-hrm', ...)` vẫn dùng tên cũ, được ánh xạ sang database tương ứng trên server
  chung; `purgeTraces()` xoá thông báo bằng SQL.
- CDC: connector trỏ tới `postgres`; `cdc-on.ps1` cấp `REPLICATION` cho role project-task, `cdc-off.ps1` thu lại.
- `seed.js` nối analytics qua cổng 5433 và thử lại các lệnh GET khi cổng Docker Desktop reset kết nối (`ECONNRESET`);
  ml-service và job pytest của CI dùng cổng 5433.
- `package.json`: bỏ `ioredis`, `mongoose`, `@nestjs/mongoose`; notification-service thêm `typeorm`, `@nestjs/typeorm`, `pg`.

### 34.5 Đánh đổi và giới hạn

- Thu hồi tài khoản có hiệu lực chậm nhất khoảng 5 giây (trước gần như tức thì).
- Rate-limit và bộ đệm nằm trong bộ nhớ từng tiến trình: hệ thống chạy một bản mỗi service nên đúng; nếu sau này chạy
  nhiều bản Gateway thì mỗi bản đếm riêng, khi đó mới cần lại một kho dùng chung.
- Một server chung: hết kết nối hoặc đầy đĩa ảnh hưởng mọi service; `wal_level=logical` áp dụng cho cả server.
- Dữ liệu cũ không tự chuyển sang: hệ thống mới khởi tạo trống, bản demo seed lại. Các volume cũ (`*_postgres-*-data`,
  `*_timescale-data`, `*_mongo-data`, `*_redis-data`) vẫn còn trên máy cho tới khi chủ dự án tự xoá.

### 34.6 Kiểm thử

Chạy thật trên Docker (project mặc định, volume mới, sau đó `npm run seed` và `npm run seed:attendance`):

| Kiểm tra | Kết quả |
| --- | --- |
| Khởi tạo | 10 database, mỗi cái do role của service sở hữu; `hrm_user` vào `iam_db` bị từ chối (không có quyền CONNECT); 4 hypertable trong `analytics_db` |
| RAM lớp CSDL | 1 container `postgres` 131 MiB lúc trống, 170 MiB sau seed; trước đây 11 container (8 Postgres, TimescaleDB, MongoDB, Redis) khoảng 650 MiB, riêng MongoDB 357 MiB |
| Thông báo | danh sách, lọc theo loại, đánh dấu đã đọc, đọc tất cả; id dạng UUID; id sai định dạng trả 404 |
| Thu hồi tài khoản | Gateway chặn token của tài khoản vừa vô hiệu hoá sau 3,7 giây; kích hoạt lại thì dùng lại được sau 4,6 giây |
| Đăng nhập sai | 5 lần trả 401, lần thứ 6 trả 429 |
| Analytics | `/analytics/summary` hai lần liền trả cùng kết quả (lần 2 từ bộ đệm); seed chèn lịch sử thẳng vào analytics qua cổng 5433 và refresh continuous aggregate thành công |
| Lương (§33) | khoá kỳ công 11/2026, Kế toán tạo kỳ lương: 13 phiếu; lọc hợp đồng sắp hết hạn trả hợp đồng của Khoa |
| Sao lưu | `npm run backup` dump đủ 10 database và mọi bucket MinIO |
| CDC | `cdc-on.ps1` cấp REPLICATION, connector RUNNING, sự kiện task mới tới analytics qua Debezium khi polling tắt; `cdc-off.ps1` thu quyền, xoá slot |

Kiểm thử đơn vị: common-guard 49, iam 160, gateway 58, messaging 39, analytics 207, notification 90, project-task (dự án) 34
đều đạt; typecheck sạch ở 6 service đã sửa; eslint 0 lỗi.

Lần khởi động đầu trên Kafka mới tinh, notification-service tự khởi động lại 2 lần vì topic chưa tồn tại (các producer tạo
topic khi khởi động); hành vi này có từ trước, không liên quan việc gộp CSDL.

## 35. Kế toán: sổ kép theo Thông tư 133, hoá đơn, ngân hàng, chứng từ tự sinh *(10/12/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (10/12/2026): 30/30 kiểm tra chức năng qua Gateway trên stack Docker có
> dữ liệu demo, 6 trang web hiển thị đúng với tài khoản Kế toán. Mobile chưa có màn kế toán.

Service mới `accounting-service` (NestJS, cổng 3011, database `accounting_db` trên server PostgreSQL chung của §34).
Gateway chuyển `/api/v1/accounting/*` tới service này. Phạm vi: ghi sổ kép đầy đủ theo hệ thống tài khoản TT133 cho
doanh nghiệp nhỏ và vừa, lập báo cáo tài chính, khoá sổ cuối kỳ, hoá đơn GTGT in PDF, đối chiếu sao kê ngân hàng, và
chứng từ nháp tự sinh từ CRM, Kho, Lương.

### 35.1 Dữ liệu

| Bảng | Nội dung |
| --- | --- |
| `accounts` | Hệ thống tài khoản TT133 nạp sẵn cho mỗi tổ chức (111 … 911), sửa được: số hiệu, tên, tính chất số dư (`DEBIT`, `CREDIT`, `BOTH`, `NONE`), theo dõi theo đối tượng, đang dùng |
| `partners` | Đối tượng công nợ: khách hàng, nhà cung cấp, nhân viên, khác; `external_ref` liên kết khách hàng CRM |
| `vouchers`, `voucher_lines` | Chứng từ và các dòng định khoản (TK Nợ, TK Có, số tiền, đối tượng mỗi bên) |
| `ledger_entries` | Bút toán đã ghi sổ, mỗi dòng một bên Nợ hoặc Có; loại `NORMAL`, `CLOSING`, `OPENING` |
| `voucher_sequences` | Bộ đếm số chứng từ theo tổ chức, tiền tố và năm |
| `fiscal_periods` | Trạng thái từng tháng (`OPEN`, `CLOSED`), chứng từ kết chuyển của tháng |
| `accounting_settings` | Thông tin doanh nghiệp in trên hoá đơn, ký hiệu hoá đơn, thuế suất mặc định, ngày số dư đầu kỳ, bảng tài khoản mặc định |
| `invoices` | Hoá đơn bán hàng: dòng hàng (JSON), tài khoản doanh thu, cộng tiền hàng, thuế, tổng; `DRAFT` → `ISSUED` → `CANCELLED` |
| `bank_accounts`, `bank_statement_lines` | Tài khoản ngân hàng gắn tài khoản 112x; dòng sao kê có dấu vân tay chống nhập trùng và chứng từ đã khớp |

Chứng từ ghi theo kiểu định khoản quen thuộc ở Việt Nam: mỗi dòng là một cặp Nợ/Có cùng số tiền, nên chứng từ luôn
cân. Khi ghi sổ, mỗi dòng sinh hai bút toán trong `ledger_entries`; mọi sổ và báo cáo đọc từ bảng này.

### 35.2 Chứng từ và ghi sổ

| Loại | Tiền tố | Ràng buộc |
| --- | --- | --- |
| Phiếu thu `RECEIPT` / Phiếu chi `PAYMENT` | PT / PC | Nợ 111 / Có 111 |
| Báo có `BANK_IN` / Báo nợ `BANK_OUT` | BC / BN | Nợ 112 / Có 112 |
| Bán hàng `SALES`, Mua hàng `PURCHASE`, Nghiệp vụ khác `GENERAL` | BH / MH / NVK | không |
| Kết chuyển `CLOSING` | KC | chỉ hệ thống tạo khi khoá sổ |

- Kiểm tra mỗi dòng: số tiền dương, TK Nợ khác TK Có, chỉ dùng tài khoản chi tiết đang dùng (không có tài khoản con
  đang dùng), tài khoản theo dõi đối tượng (131, 141, 331) phải có đối tượng.
- Trạng thái: `DRAFT` → `POSTED` → `VOID`. Chứng từ tự sinh nếu không dùng thì chuyển `DISMISSED` (không xoá, để
  sự kiện gửi lại không sinh lại). Chỉ sửa được chứng từ nháp; muốn sửa chứng từ đã ghi sổ thì huỷ rồi lập lại.
- Số chứng từ cấp lúc ghi sổ, dạng `PT2026-0001`, bằng `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` nên không
  trùng và không nhảy số khi lưu nháp.
- Mọi thao tác ghi sổ, huỷ, khoá sổ, nhập số dư đầu kỳ của một tổ chức chạy tuần tự nhờ advisory lock
  `accounting-ledger:<tổ chức>`, và bị chặn nếu ngày chứng từ rơi vào tháng đã khoá.

### 35.3 Kỳ kế toán, khoá sổ, số dư đầu kỳ

- Khoá sổ theo thứ tự tháng; tháng còn chứng từ nháp thì không khoá được.
- Khi khoá, hệ thống tạo chứng từ kết chuyển ngày cuối tháng: số dư các tài khoản doanh thu 511, 515, 711 và chi phí
  632, 635, 642, 811, 821 về 911, rồi kết quả 911 sang 4212. Tháng 1, lợi nhuận năm trước trên 4212 chuyển sang 4211.
- Mở lại sổ chỉ làm được với tháng khoá gần nhất; chứng từ kết chuyển của tháng đó bị huỷ.
- Số dư đầu kỳ nhập theo từng tài khoản (và đối tượng với 131, 141, 331), phải cân Nợ/Có, chỉ sửa được khi chưa khoá
  kỳ nào.

### 35.4 Sổ sách và báo cáo

Sổ nhật ký chung, sổ cái (số dư đầu, phát sinh, số dư luỹ kế từng dòng), công nợ theo đối tượng, bảng cân đối tài
khoản (dư đầu, phát sinh, dư cuối; tài khoản cha cộng dồn từ con). Hai báo cáo tài chính theo TT133:

- **B01a-DNN** Báo cáo tình hình tài chính, cột số cuối kỳ và số đầu năm;
- **B02-DNN** Báo cáo kết quả hoạt động kinh doanh, cột kỳ này và cùng kỳ năm trước (B02 bỏ qua bút toán kết chuyển
  để không triệt tiêu doanh thu và chi phí).

Hai mẫu này là dữ liệu (`report-templates.ts`): mỗi chỉ tiêu là tổng các số hạng như số dư, dư Nợ hoặc dư Có chi tiết
theo đối tượng, phát sinh Nợ hoặc Có. Đổi mẫu theo văn bản mới chỉ cần sửa bảng này, không sửa mã tính.

### 35.5 Hoá đơn

- Dòng hàng có thuế suất riêng; tiền thuế tính theo từng nhóm thuế suất rồi cộng.
- Phát hành: cấp số `<ký hiệu>-0000001` và tự ghi sổ chứng từ bán hàng Nợ 131 / Có 511x, Nợ 131 / Có 33311.
- Thu tiền: tạo phiếu thu hoặc báo có gắn hoá đơn (Nợ 111/112, Có 131); hoá đơn tự tính đã thu, còn phải thu và trạng
  thái chưa thu, thu một phần, đã thu đủ. Báo cáo tuổi nợ chia các khoảng: chưa đến hạn, quá hạn 1–30, 31–60, 61–90
  và trên 90 ngày.
- Huỷ hoá đơn đã phát hành thì huỷ chứng từ bán hàng; hoá đơn đã thu tiền phải huỷ phiếu thu trước.
- PDF tạo ở trình duyệt từ bản in hoá đơn (html2canvas + jsPDF, cùng hàm xuất PDF với phiếu lương). Không xuất XML hoá
  đơn điện tử theo NĐ 123/2020; khi cần sẽ thêm sau.

### 35.6 Đối chiếu ngân hàng

- Nhập sao kê CSV: tự nhận tên cột tiếng Việt hoặc tiếng Anh, phân cách `,` hoặc `;`, số tiền dạng `1.234.567` hoặc
  `1,234,567.00`, ngày `dd/mm/yyyy`. Dòng trùng (cùng tài khoản, ngày, số tiền, mô tả, số tham chiếu) bị bỏ qua.
- Tự động đối chiếu: dòng sao kê khớp một chứng từ ghi sổ trên tài khoản 112 tương ứng khi cùng số tiền, cùng chiều và
  lệch không quá 5 ngày; chỉ ghép khi khớp đúng một-một, còn lại để người dùng chọn.
- Dòng chưa khớp: chọn chứng từ ứng viên, lập báo có/báo nợ mới (chọn tài khoản đối ứng), hoặc bỏ qua.
- Bảng tóm tắt so sánh tiền vào/ra theo sao kê và theo sổ, chênh lệch, số dòng chưa đối chiếu.

### 35.7 Chứng từ tự sinh từ các module khác

`accounting-service` nghe Kafka (nhóm `accounting-service-group`, đọc từ đầu topic), chỉ tạo **bản nháp** chờ kế toán
duyệt. Bản nháp tự sinh nằm ở thẻ "Tự động" riêng, đánh dấu nguồn, không lẫn với chứng từ nhập tay.

| Sự kiện | Kết quả |
| --- | --- |
| `customer.created` (CRM) | Đối tượng khách hàng, liên kết qua `external_ref` |
| `deal.stage_changed` sang `WON` có giá trị | Hoá đơn nháp nguồn CRM; xoá deal thì xoá hoá đơn nháp |
| `customer_purchase.created` (Kho) | Hoá đơn nháp nguồn Kho; xoá giao dịch thì xoá hoá đơn nháp |
| `payroll.run_locked` (HRM, sự kiện mới) | Chứng từ nháp hạch toán lương: Nợ 6422 / Có 334 cho các khoản thu nhập; khấu trừ BHXH, BHYT, BHTN, thuế TNCN (Nợ 334 / Có 3383, 3384, 3385, 3335); phần doanh nghiệp đóng BHXH, BHYT, BHTN, KPCĐ (Nợ 6422 / Có 3383, 3384, 3385, 3382) |

Mỗi bản nháp có khoá nguồn duy nhất (`source`, `source_ref`) nên sự kiện gửi lại không sinh bản trùng. Tài khoản dùng
khi tự sinh lấy từ bảng tài khoản mặc định trong Thiết lập, sửa được theo doanh nghiệp. Các producer được bổ sung trường:
`deal.stage_changed` thêm `title`, `value`; `customer_purchase.created` thêm `productName`.

Quyền: `accounting:view` (xem), `accounting:manage` (lập, ghi sổ, hoá đơn, ngân hàng, danh mục), `accounting:close`
(khoá/mở sổ, số dư đầu kỳ). Giám đốc có cả ba; vai trò "Kế toán" trong dữ liệu demo được cấp cả ba.

Giới hạn hiện tại: chưa có giá vốn và kho theo giá trị (Kho chỉ quản lý số lượng, nên hoá đơn từ Kho chỉ ghi doanh thu),
chưa có tài sản cố định và khấu hao tự động, chưa có tờ khai thuế GTGT; chứng từ mua hàng và chi phí nhập tay.

### 35.8 Kiểm thử

Kiểm thử đơn vị: accounting-service 17/17 (định khoản, bảng cân đối tài khoản, B01a cân trước và sau khoá sổ trong một
kịch bản đủ nghiệp vụ, phân tích sao kê, đối chiếu, hạch toán lương); proxy của Gateway 43/43; web vitest 220/220,
typecheck và eslint sạch.

Chạy thật trên Docker (stack có dữ liệu demo từ trước; `postgres-provision` tạo `accounting_db` trên volume cũ), đăng
nhập Kế toán trưởng, gọi qua Gateway:

| Kiểm tra | Kết quả |
| --- | --- |
| Khởi tạo và phân quyền | 116 tài khoản TT133 nạp sẵn; nhân viên thường bị 403; Giám đốc và Kế toán truy cập được |
| Số dư đầu kỳ | bộ số dư lệch bị từ chối (`ACCOUNTING_OPENING_UNBALANCED`); bộ số dư cân 1.700 triệu ghi nhận |
| Chứng từ | phiếu thu không Nợ 111 bị từ chối; phiếu thu ghi sổ được cấp số `PT2026-0001` |
| Hoá đơn | 2 dòng thuế suất 10% và 8%: 23.000.000 + 2.240.000 = 25.240.000; phát hành cấp số `HD-0000001`; báo có gắn hoá đơn chuyển trạng thái "Đã thu đủ"; huỷ hoá đơn đã thu bị chặn (409) |
| Ngân hàng | sao kê CSV 2 dòng: nhập 2, tự khớp 1; nhập lại bỏ qua 2 dòng trùng; dòng phí lập báo nợ Nợ 6422; chênh lệch sao kê và sổ bằng 0 |
| Tự sinh | 36 khách hàng CRM thành đối tượng công nợ; deal chuyển WON sinh hoá đơn nháp nguồn CRM (18.000.000 + VAT); khách mua 2 máy in sinh hoá đơn nháp nguồn Kho; khoá kỳ lương 11/2026 (13 phiếu) sinh chứng từ nháp 9 dòng ngày 30/11, ghi sổ thành `NVK2026-0001`; thẻ "Nhập tay" không chứa bản tự sinh |
| Báo cáo | bảng cân đối tài khoản cân; B01a: tổng tài sản = tổng nguồn vốn = 1.710.436.000 |
| Khoá sổ | khoá 12/2026 khi 11/2026 chưa khoá bị chặn (`ACCOUNTING_PERIOD_ORDER`); khoá 11/2026 tạo chứng từ kết chuyển; ghi sổ vào 11/2026 sau đó bị chặn (`ACCOUNTING_PERIOD_CLOSED`); B01a vẫn cân, lợi nhuận sau thuế trên B02 không đổi |

13 deal đã WON từ trước khi nâng cấp không sinh hoá đơn nháp vì sự kiện cũ chưa có trường `value`; bản demo seed lại
sau nâng cấp thì có.

## 36. Hoàn thiện các hạn chế nghiệp vụ ở Chương 6 *(từ 10/12/2026)*

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (10–11/12/2026), gồm cả phân tích chạy nền (§36.6) và bật/tắt
> module (§36.7).

### 36.1 Ngày nghỉ việc, báo người duyệt, đơn đã huỷ, trần làm thêm

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (10/12/2026).

- **Ngày làm việc cuối trong bảng công.** Đơn nghỉ việc đã duyệt (`HANDOVER`, `SETTLING`, `COMPLETED`) cho ngày làm
  việc cuối; sau ngày đó bảng công để trống, không tính công phải làm và không đánh "Vắng", không sửa tay được. Lương không
  phải đổi: `NGAY_KHONG_HUONG_LUONG` = công chuẩn − ngày hưởng lương, nên người nghỉ giữa tháng có từ 14 ngày không làm
  việc trở lên vẫn không đóng bảo hiểm tháng đó.
- **Báo người duyệt.** hrm phát thêm `leave_request.cancelled`, `overtime_request.created`,
  `attendance_adjustment.created` (cùng giao dịch với thao tác, qua Outbox). Notification Service tìm trưởng phòng gần
  nhất của người gửi theo cây phòng ban, bỏ qua chính người gửi và người đã nghỉ; người gửi chưa có phòng ban thì không
  báo. Để biết cây phòng ban, sự kiện `iam.department.manager_changed` mang thêm `parentId` và được phát cả khi tạo
  phòng, khi đổi phòng cha; bảng `department_managers` thêm cột `parent_id`.
- **Trạng thái `CANCELLED`.** Người nộp tự huỷ đơn đang chờ, hoặc đơn đã duyệt khi chưa tới ngày nghỉ (kiểm tra kỳ công
  còn mở); lưu `cancelled_at`, giữ nguyên thông tin duyệt cũ. Số dư phép tự trả lại vì chỉ đơn chờ hoặc đã duyệt bị trừ.
  Web và ECAP Mobile hiển thị "Đã hủy".
- **Trần làm thêm cấu hình được** trong chính sách nghỉ phép của doanh nghiệp: `overtime_monthly_cap_hours` (mặc định 40,
  tối đa 40) và `overtime_yearly_cap_hours` (mặc định 200, tối đa 300) theo Bộ luật Lao động 2019 Điều 107. Tạo yêu cầu
  làm thêm chạy trong giao dịch có khoá theo người để hai yêu cầu gửi cùng lúc không cùng lọt trần; lỗi trả kèm
  `errorParams.hours`.

Kiểm thử: hrm 431, notification 94, IAM phòng ban 11, web 219, mobile 27 đều đạt. Chạy thật: trần 3 giờ chặn yêu cầu thứ hai
kèm số giờ; trưởng phòng Kinh doanh nhận đúng 4 loại thông báo (làm thêm, đơn nghỉ, huỷ đơn, giải trình), không ai khác nhận;
huỷ được đơn đã duyệt chưa tới ngày nghỉ; nhân viên có ngày làm việc cuối 03/12 chỉ còn 3 ngày công phải làm trong tháng 12,
các ngày sau để trống dù còn dữ liệu chấm công.

### 36.2 Nghỉ nửa ngày

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (11/12/2026).

- Đơn nghỉ có 2 cờ: `start_afternoon` (ngày đầu chỉ nghỉ buổi chiều) và `end_morning` (ngày cuối chỉ nghỉ buổi sáng). Đơn 1 ngày
  chọn cả ngày, sáng hoặc chiều; đơn nhiều ngày chọn nửa ngày ở ngày đầu và/hoặc ngày cuối. Ví dụ từ chiều thứ Hai đến
  sáng thứ Tư = 0,5 + 1 + 0,5 = 2 ngày. Nửa ngày chỉ chọn được trên ngày làm việc (`LEAVE_HALF_DAY_INVALID`).
- `leave-days.util.ts`: đếm ngày nghỉ bước 0,5 (kể cả đơn vắt qua năm, mỗi năm tính phần của mình); xét trùng theo nửa
  ngày, nên đơn nghỉ sáng và đơn nghỉ chiều cùng một ngày không trùng. Số dư phép, kiểm tra vượt phép và số ngày hiển
  thị dùng chung cách đếm này.
- Bảng công: ngày có nửa nghỉ thành ngày chia đôi `halves: { morning, afternoon }` (vd `X/P`, `P/V`, `OM/P`), công =
  trung bình hai buổi, các tổng (`actualDays`, `paidLeaveDays`, `absentDays`...) cộng 0,5 mỗi buổi. Hết buổi sáng =
  giờ vào + nửa số giờ làm; đầu buổi chiều = hết buổi sáng + thời gian nghỉ giữa ca. Đi muộn và về sớm tính theo buổi
  đi làm. Sửa tay ghi đè cả ngày.
- Thông báo cho trưởng phòng ghi rõ buổi ("buổi sáng 15/12/2026", "từ chiều 21/12/2026 đến sáng 23/12/2026"). Web và
  ECAP Mobile có lựa chọn nửa ngày khi tạo đơn và hiển thị buổi trong danh sách.

Kiểm thử: hrm 445 (thêm `leave-days.util.spec.ts` và 6 ca bảng công chia buổi), mobile 27, web 219. Chạy thật 8/8: đơn
sáng và đơn chiều cùng ngày đều tạo được, đơn cả ngày trùng bị chặn, nửa ngày vào thứ Bảy bị chặn, đơn từ chiều thứ Hai
đến sáng thứ Tư trừ 2 ngày, bảng công ngày 15/12 hiện `P` buổi sáng.

### 36.3 Nhiều quy trình bán hàng, xác suất chốt, dự báo doanh thu

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (11/12/2026).

- Bảng mới `sales_pipelines` (tên, bật/tắt, mặc định, thứ tự) và `pipeline_stages` (tên, loại `OPEN`/`WON`/`LOST`, xác
  suất 0–100, thứ tự). Mỗi quy trình có đúng một giai đoạn Thắng (100%) và một Thua (0%), ít nhất một giai đoạn đang theo.
  Deal thêm `pipeline_id`, `stage_id`; cột `stage` cũ giữ làm "kết quả" (WON/LOST khi chốt) để kế toán và thông báo không
  phải đổi.
- Doanh nghiệp chưa có quy trình được tạo "Bán hàng" với 6 giai đoạn cũ (Mới 10%, Đã liên hệ 25%, Đề xuất 50%, Đàm phán
  75%) và các deal cũ được gắn theo giai đoạn cũ - chạy lúc khởi động và lần đầu gọi API.
- API: `/pipelines` (xem: `deal:view`; sửa: quyền mới `pipeline:manage`), thêm/sửa/sắp xếp giai đoạn, xoá giai đoạn kèm
  `moveTo` khi còn deal (mỗi deal phát `deal.stage_changed`), không tắt/xoá quy trình mặc định, quy trình đã tắt không nhận
  deal mới, không xoá quy trình còn deal. `PATCH /deals/:id/stage` nhận `stageId` (vẫn nhận `stage` cũ cho client cũ);
  `PATCH /deals/:id/pipeline` đổi quy trình; `GET /deals/forecast` dự báo = giá trị × xác suất, theo giai đoạn và tháng dự kiến
  chốt, trong phạm vi xem deal.
- Sự kiện `deal.created`/`deal.stage_changed` mang thêm quy trình, giai đoạn, xác suất, kết quả, ngày dự kiến chốt - nguồn
  dữ liệu cho mô hình dự báo ở trang phân tích.
- Web: Kanban của khách hàng có tab theo quy trình, cột theo giai đoạn kèm xác suất và giá trị dự báo; trang "Quy trình bán
  hàng" (`/sales-pipelines`) gồm dự báo và cấu hình; tạo deal chọn quy trình.

Kiểm thử: crm 66 (thêm `pipeline-rules.spec.ts`, `pipelines.service.spec.ts`), gateway 43, web 219. Chạy thật 18/18: 74/74 deal
cũ được gắn giai đoạn, nhân viên không có `pipeline:manage` bị 403, dự báo 200 triệu × 50% = 100 triệu, xoá giai đoạn còn deal
bị chặn rồi chuyển được, deal thắng ở quy trình mới vẫn sinh hoá đơn nháp bên kế toán, API cũ `{stage: PROPOSAL}` vẫn chạy.

### 36.4 Thùng rác và nhật ký xoá

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (11/12/2026).

- Module dùng chung `TrashModule` trong `@app/common-guard`: mỗi service có bảng `trash_items` riêng (loại, tên, ảnh chụp
  dữ liệu JSON, người xoá, thời điểm, trạng thái `IN_TRASH`/`RESTORED`/`PURGED`). Xoá = chụp lại bản ghi kèm dữ liệu con
  rồi xoá thật, nên các truy vấn cũ không phải lọc "đã xoá". Khôi phục chèn lại đúng id cũ và phát sự kiện `*.restored`.
- Áp dụng cho 7 service: dự án và công việc (kèm bình luận), thư mục và tệp, khách hàng, deal, giao dịch mua hàng, sản
  phẩm, danh mục, kho, mục lịch công ty, kỳ lương nháp (kèm phiếu lương), tham số và thành phần lương (kiểm tra lại công
  thức khi khôi phục), vai trò (kèm quyền), phòng ban, tài khoản, chứng từ, hoá đơn kế toán (kèm định khoản). Tệp trên
  MinIO chỉ bị xoá khi xoá hẳn.
- Analytics bỏ các sự kiện `*.deleted` tương ứng khi nhận `*.restored`, nên báo cáo trở lại như trước khi xoá. Khôi phục
  giao dịch mua hàng ở kho thì kế toán lập lại hoá đơn nháp.
- Quyền mới `trash:manage` xem và xoá hẳn mọi mục; người khác chỉ thấy và khôi phục mục mình đã xoá. Mục quá
  `TRASH_RETENTION_DAYS` (mặc định 30) ngày bị xoá hẳn theo giờ. API qua Gateway: `/api/v1/trash/<service>`.
- Web: trang "Thùng rác" (`/trash`) gộp các nguồn, lọc theo loại và trạng thái, có nhật ký xoá.

Kiểm thử: crm 66, project-task 79, document 240, inventory 41, hrm 458, IAM 162, kế toán 17, analytics 207, gateway 43, web
219 đều đạt. Chạy thật 14/14: khôi phục dự án kèm 2 công việc, thư mục kèm tệp tải lại được, khách hàng kèm deal, giao dịch
kho kèm hoá đơn kế toán, vai trò kèm quyền, mục lịch công ty, chứng từ kèm định khoản; nhân viên không thấy mục người khác xoá
và không xoá hẳn được (403).

### 36.5 Nhiều lịch làm việc, ca và bảng xếp ca

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (11/12/2026).

- **Nhiều lịch làm việc.** `work_schedules` thêm `name`, `is_default` (bỏ ràng buộc một lịch mỗi tổ chức). Bảng
  `work_schedule_assignments` gán lịch cho phòng ban hoặc từng người. Lịch của một người: gán riêng cho người đó → lịch
  của phòng ban gần nhất theo cây phòng ban (phòng con kế thừa phòng cha) → lịch mặc định. HRM giữ bản sao cây phòng ban
  (`dim_departments`) từ sự kiện `iam.department.manager_changed`; IAM phát lại cây phòng ban mỗi lần khởi động cùng
  đợt phát lại người dùng, nên dữ liệu cũ cũng có.
- **Ca làm việc.** Bảng `shifts` (ký hiệu duy nhất trong tổ chức, giờ bắt đầu/kết thúc, nghỉ giữa ca, gia hạn muộn/sớm,
  bật/tắt). Giờ kết thúc không muộn hơn giờ bắt đầu nghĩa là ca qua đêm. Ca đã từng được xếp không xoá được
  (`SHIFT_IN_USE`), chỉ tắt.
- **Bảng xếp ca.** `shift_assignments` (người, ngày, ca; `shift_id` null = ngày nghỉ). Ngày có xếp ca dùng giờ của ca
  thay cho lịch: là ngày làm việc kể cả thứ Bảy, Chủ nhật hay ngày lễ, đi muộn/về sớm tính theo ca; ngày xếp nghỉ không tính
  công phải làm. Không có xoay ca tự động (chủ dự án chọn mức b). Trưởng phòng (`attendance_adjustment:approve`) xếp
  ca cho người trong phạm vi của mình, tối đa 62 ngày một lần, không sửa tháng đã khoá kỳ công.
- **Tác động.** Bảng công tính từng người theo lịch và ca riêng (`standardDays`, giờ chuẩn), ngày có ca ghi `shift`;
  bảng lương dùng công chuẩn và giờ/ngày của từng người; số ngày nghỉ phép, số dư phép và nghỉ việc đếm theo lịch của
  người đó. Người được xếp ca vào ngày lễ vẫn chấm công được.
- API (`/work-calendar`): `schedules` (thêm, sửa, đặt mặc định, xoá - `org:manage`), `assignments`, `shifts`,
  `roster` (xem theo phạm vi `attendance:view`, sửa `attendance_adjustment:approve`), `roster/me`; `working-days`
  đếm theo lịch của người gọi.
- Web: nút "Lịch làm việc" mở cửa sổ quản lý nhiều lịch (kèm phạm vi áp dụng) và danh mục ca; tab "Xếp ca" trong khu quản
  lý chấm công (lưới người × 7 ngày, đổi tuần, lọc phòng ban); chi tiết bảng công ghi ca của ngày; thẻ "Hôm nay" hiện ca
  được xếp. ECAP Mobile hiện ca hôm nay ở màn Chấm công.

Kiểm thử: hrm 458 (thêm `work-roster.service.spec.ts`, 4 ca bảng công theo ca, chấm công ngày lễ khi có ca), IAM 162, web 221,
mobile phân tích mã sạch. Chạy thật 18/18: phòng con kế thừa lịch T2–T7 của khối (5 → 6 ngày/tuần), phòng khác giữ lịch mặc
định, gán rồi bỏ gán lịch riêng cho một người, ca qua đêm 22:00–06:00, trùng ký hiệu bị chặn, trưởng phòng xếp được cho phòng
mình nhưng không cho phòng khác (403), nhân viên không tự xếp (403), ngày xếp nghỉ trừ vào ngày làm, bảng công hiện ca, ca
đã xếp không xoá được, ngày lễ chưa xếp ca bị chặn chấm công và xếp ca rồi thì chấm được.

### 36.6 Phân tích chạy nền, dự báo tự huấn luyện, nhiều nhà cung cấp AI, nhúng cục bộ

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (11/12/2026).

Chủ dự án chọn: (1b) thống kê, quy tắc và mô hình tự huấn luyện trên dữ liệu của doanh nghiệp trong `ml-service`,
LLM cục bộ (Ollama) chỉ ghi ở README vì thiếu RAM; (2b) nhiều khoá nhà cung cấp, tự chuyển khi lỗi; (3a) model nhúng
cục bộ trong `ml-service`, không dùng embedding của nhà cung cấp.

**Luồng dữ liệu.** Trang Báo cáo & Phân tích không còn nút "Tạo nhận xét AI" hay "Quét bất thường".

1. `ml-service` đọc thêm `crm.events` và `inventory.events` (ngoài `iam`, `project-task`, `hrm`) vào `fact_deals`
   (giai đoạn, giá trị, xác suất, kết quả, số lần đổi giai đoạn, ngày chốt dự kiến) và `fact_sales` (doanh thu
   từng giao dịch mua); `fact_task_events` thêm `title`. Xoá vào thùng rác chỉ đánh dấu `deleted`, khôi phục thì bỏ
   dấu. `crm-service` phát thêm `deal.updated` qua Outbox để dự báo theo giá trị và ngày chốt mới.
2. Sự kiện mới đánh dấu tổ chức "cần tính lại". Cứ `ML_PREDICTION_INTERVAL_SECONDS` (mặc định 300) `ml-service`
   huấn luyện lại cho các tổ chức đó và phát `ml.predictions_updated` lên topic `ml.events`.
3. `analytics-service` lưu bản mới nhất vào `ml_predictions` (một dòng mỗi tổ chức). Sự kiện công việc, dự án và
   `ml.events` đánh dấu tổ chức cần làm mới; cứ `ANALYSIS_REFRESH_SECONDS` (mặc định 300) dựng lại nhận xét cho mọi
   phạm vi (`org` hoặc id phòng ban) có người xem trong 7 ngày, lưu `analysis_snapshots`, rồi phát
   `analytics:analysis-updated` qua WebSocket để trang đang mở tải lại.
4. `GET /analytics/live-analysis` (`analytics:view`) trả nhận xét của phạm vi người gọi (Manager: phòng mình) cộng
   dự báo lọc theo quyền: pipeline cần `deal:view` và chỉ hiện ở phạm vi tổ chức, nhân viên bất thường cần `ml:view`.
   Lần xem đầu của một phạm vi trả ngay bản theo quy tắc; bản AI được tạo ngay sau đó ở nền.

Đánh dấu "cần làm mới" nằm trong bộ nhớ: khởi động lại thì phạm vi cũ vẫn có bản đã lưu và được làm mới ở sự kiện kế
tiếp.

**Mô hình tự huấn luyện** (`app/predict.py`, scikit-learn, huấn luyện lại mỗi chu kỳ, không lưu file model):

| Dự báo | Mô hình | Khi chưa đủ dữ liệu |
| --- | --- | --- |
| Doanh thu 30 ngày tới | Ridge (xu hướng + ngày trong tuần), kiểm tra lùi 14 ngày, báo WAPE | Trung bình theo ngày; cần ≥ 10 ngày có bán trải trên ≥ 28 ngày |
| Xác suất thắng từng deal, doanh thu kỳ vọng từ pipeline | Hồi quy logistic | Xác suất của giai đoạn; cần ≥ 10 deal đã chốt, có cả thắng lẫn thua |
| Công việc có nguy cơ trễ hạn | Hồi quy logistic | Quy tắc theo hạn chót; cần ≥ 20 công việc đã xong |
| Nhân viên bất thường | Isolation Forest (§19.3) | Cần ≥ 4 nhân viên |

Mỗi kết quả mang trường `method` (mô hình hay cách dự phòng) để giao diện không trình bày số trung bình như một dự báo.

**Nhiều nhà cung cấp AI** (`apps/analytics-service/src/llm/`). Claude, Gemini, Groq, ChatGPT; thứ tự thử theo
`LLM_PROVIDER_ORDER` (mặc định `claude,gemini,groq,openai`), nhà cung cấp chưa có khoá bị bỏ qua. `completeWithFallback()`
chuyển sang nhà kế tiếp khi lỗi, hết hạn mức, hết thời gian (nhận xét 30 giây, mỗi lượt chat bot 15 giây) hoặc phản
hồi không đọc được; tất cả lỗi thì nhận xét giữ bản theo quy tắc, chat bot báo lỗi. Với Claude, request bật
`server-side-fallback-2026-07-01`: model chính từ chối thì máy chủ Anthropic chuyển sang model dự phòng. Nhận xét ghi
"Viết bởi: …". Dự án không kèm khoá nào; khoá do người dùng điền vào `infra/.env` (README).

**Nhúng cục bộ** (`apps/ml-service/app/embedding.py`, `embedding_routes.py`).

- Model `intfloat/multilingual-e5-small` (MIT, hỗ trợ tiếng Việt), bản ONNX lượng tử int8 (~118 MB), 384 chiều,
  tối đa 512 token, tải lúc build image. Văn bản mang tiền tố `query: ` hoặc `passage: ` theo quy ước E5; vector là
  trung bình `last_hidden_state` theo attention mask rồi chuẩn hoá L2.
- Tokenizer dùng `sentencepiece` đọc thẳng `sentencepiece.bpe.model` (~47 MB RAM) thay cho thư viện `tokenizers`
  (~243 MB cho bộ từ 250k token), cho cùng mã token. Tắt arena của onnxruntime và gọi `malloc_trim` sau mỗi lần
  nhúng; một lượt suy luận cùng lúc, 2 luồng. `ml-service` (giới hạn 1 GiB) dùng khoảng 470–620 MiB khi đã nạp cả
  model khuôn mặt và model nhúng.
- `GET /api/v1/internal/embeddings/model` trả mã model; `POST /api/v1/internal/embeddings` nhận một lô 1–32 văn
  bản. Cả hai chỉ nhận `x-internal-secret`, không đi qua Gateway.
- Ngưỡng `MIN_RELEVANCE_SCORE` = 0,85, đo trên 22 tài liệu demo.

**Giới hạn**

- Dự báo chỉ tốt khi doanh nghiệp đủ lịch sử; ít dữ liệu thì chuyển sang trung bình hoặc quy tắc.
- Chat bot cần ít nhất một khoá; đoạn tài liệu liên quan được gửi tới nhà cung cấp AI. Câu hỏi thất bại vẫn tính vào
  hạn mức ngày. Chưa có đánh giá định lượng trên bộ câu hỏi có đáp án.
- RAG chỉ đọc PDF có lớp chữ, DOCX và văn bản thuần.

**Xác minh sống (11/12/2026).** Sự kiện deal và giao dịch mua tới `ml-service`, dự báo phát qua `ml.events`, trang
Phân tích tự tải lại qua WebSocket không cần bấm; Manager chỉ thấy phòng mình; không có khoá thì nhận xét theo quy tắc
vẫn hiện. Đổi model nhúng làm `document-service` lập chỉ mục lại
toàn bộ tài liệu; chat bot trả lời đúng đoạn tài liệu với câu hỏi tiếng Việt.

### 36.7 Bật/tắt module

> Trạng thái: **ĐÃ TRIỂN KHAI, ĐÃ XÁC MINH SỐNG** (11/12/2026).

Chủ dự án chọn (2b): tắt module trong `.env` thì dừng luôn container của module đó; lương nằm trong `hrm-service`
nên chỉ ẩn được.

- **Cấu hình.** `infra/.env`: `ECAP_MODULES=crm,inventory,hrm,payroll,accounting` và
  `COMPOSE_PROFILES=${ECAP_MODULES}`. `crm-service`, `hrm-service`, `inventory-service`, `accounting-service` có
  `profiles` cùng tên; Gateway `depends_on` các service này với `required: false`. Bản demo dùng
  `COMPOSE_PROFILES=${ECAP_MODULES},demo` (`infra/.env.demo`).
- **Danh sách dùng chung.** `parseEnabledModules()` (`packages/common-dto/src/constants/modules.constant.ts`) bỏ tên
  lạ, tự tắt `payroll` khi thiếu `hrm`; chuỗi rỗng nghĩa là tắt hết module tuỳ chọn. Web có bản ESM riêng
  (`apps/web/src/hooks/useModules.ts`) vì gói CJS `common-dto` không nạp được trong Vite.
- **Gateway.** Nhóm route mang `modules` trong `proxy-routes.config.ts`: CRM (`crm`), HRM (`hrm`), lương/hợp đồng/
  nghỉ việc (`hrm` + `payroll`), Kho (`inventory`), `customer-purchases` (`inventory` + `crm`), kế toán
  (`accounting`). Nhóm có module tắt trả `503 GATEWAY_MODULE_DISABLED` kèm header `x-module-disabled`
  (`module-disabled.handler.ts`) thay vì proxy tới container không tồn tại. `GET /api/v1/modules` (cần JWT) trả
  `{enabled: [...]}`.
- **Web.** Menu, lối tắt tạo nhanh, nhóm quyền trong ma trận vai trò, thẻ Phân tích (doanh thu cần `inventory` +
  `crm`, pipeline cần `crm`), widget nghỉ phép, gợi ý "Hẹn lịch nghỉ" trong chat, thẻ đăng ký khuôn mặt và lịch sử
  mua của khách lọc theo module. Route của module tắt bọc `ModuleGate`: chờ truy vấn `/modules` xong rồi mới hiện
  trang hoặc thông báo "Module này chưa được bật", nên mở thẳng URL không gọi API bị 503.
- **Chat bot** bỏ tool HRM (`get_my_leave_balance`, `get_my_attendance_today`) khi `hrm` tắt.
- **Seed demo** (`scripts/seed-modules.js`) bỏ qua dữ liệu của module tắt.
- **nginx của web** phân giải lại tên `gateway` mỗi 10 giây (`resolver 127.0.0.11`, `proxy_pass $gateway_upstream`):
  đổi `ECAP_MODULES` làm Gateway được tạo lại với IP mới, trước đây nginx giữ IP cũ và trả 502 cho tới khi khởi động
  lại web.

RAM lúc rảnh đo được: `crm-service` ~63 MiB, `inventory-service` ~60, `hrm-service` ~100, `accounting-service` ~64.

**Giới hạn.** Áp dụng cho cả bản cài đặt, không theo tổ chức. Cờ `--profile` trên dòng lệnh thay thế
`COMPOSE_PROFILES`; dừng hệ thống dùng `docker compose --profile "*" down`, gỡ module đã tắt bằng
`docker compose rm -sf <service>`. Ứng dụng di động chưa đọc `/modules` nên nhận 503.

Kiểm thử: gateway 60, common-dto 3, chat bot 49, web 223 test; tsc sạch. Chạy thật: bật đủ 5 module mọi API 200; tắt
`crm` và `inventory` thì API trả 503 `GATEWAY_MODULE_DISABLED`, menu, trang, ma trận quyền và thẻ Phân tích ẩn đúng,
không có lỗi 5xx trên giao diện, không lỗi Kafka; tắt `hrm` thì lương tự tắt, chat bot không gọi tool nghỉ phép;
Gateway tạo lại thì web nối lại sau khoảng 4 giây.
