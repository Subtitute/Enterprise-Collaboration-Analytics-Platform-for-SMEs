# Sơ đồ ERD: Project-Task Service

> Cơ sở dữ liệu: `project_task_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 9 bảng · 5 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Dự án, thành viên dự án, công việc, người được giao, bình luận, lịch sử chuyển trạng thái và thùng rác. `dim_user` là bản sao người dùng từ IAM, đồng bộ qua Kafka, dùng để kiểm tra phạm vi phòng ban mà không gọi sang IAM.

## 1. Sơ đồ

```mermaid
erDiagram
  dim_user {
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
    uuid department_id "NULL; → IAM.departments"
    timestamptz updated_at
  }
  project_members {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid project_id FK
    uuid user_id "→ IAM.users"
    uuid added_by_user_id "→ IAM.users"
  }
  projects {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    varchar name
    text description "NULL"
    timestamptz due_date "NULL"
    enum status "ACTIVE/COMPLETED/ARCHIVED"
    enum priority "LOW/MEDIUM/HIGH/URGENT"
    uuid lead_user_id "NULL; → IAM.users"
    uuid created_by_user_id "→ IAM.users"
  }
  task_assignees {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid task_id FK
    uuid user_id "→ IAM.users"
  }
  task_comments {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid task_id FK
    uuid author_user_id "→ IAM.users"
    text content
  }
  task_status_histories {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid task_id FK
    varchar organization_id "→ IAM.organizations"
    enum from_status "TODO/DOING/DONE"
    enum to_status "TODO/DOING/DONE"
    uuid actor_id "→ IAM.users"
    timestamptz changed_at
  }
  tasks {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid project_id FK
    varchar title
    text description "NULL"
    enum status "TODO/DOING/DONE"
    timestamptz due_date "NULL"
    uuid created_by_user_id "→ IAM.users"
  }
  trash_items {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    varchar entity_type "project/task (ứng dụng)"
    uuid entity_id "id bản ghi gốc đã xoá"
    varchar title
    jsonb snapshot "NULL"
    uuid deleted_by "NULL; → IAM.users"
    timestamptz deleted_at
    timestamptz purge_after
    varchar status "IN_TRASH/RESTORED/PURGED (ứng dụng)"
    uuid restored_by "NULL; → IAM.users"
    timestamptz finished_at "NULL"
  }
  outbox_events
  projects ||--o{ project_members : "project_id"
  tasks ||--o{ task_assignees : "task_id"
  tasks ||--o{ task_comments : "task_id"
  tasks ||--o{ task_status_histories : "task_id"
  projects ||--o{ tasks : "project_id"
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `project_members`: `UNIQUE (project_id, user_id)`
- `task_assignees`: `UNIQUE (task_id, user_id)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.departments` | `dim_user.department_id` |
| `IAM.organizations` | `dim_user.organization_id`, `projects.organization_id`, `task_status_histories.organization_id`, `tasks.organization_id`, `trash_items.organization_id` |
| `IAM.users` | `dim_user.user_id`, `project_members.user_id`, `project_members.added_by_user_id`, `projects.lead_user_id`, `projects.created_by_user_id`, `task_assignees.user_id`, `task_comments.author_user_id`, `task_status_histories.actor_id`, `tasks.created_by_user_id`, `trash_items.deleted_by`, `trash_items.restored_by` |

## 4. Kiểm tra logic

- 5 khoá ngoại đều CASCADE từ `projects` xuống `tasks`, `project_members` và từ `tasks` xuống người được giao, bình luận, lịch sử: xoá dự án xoá toàn bộ dữ liệu con trong service này. Trước khi xoá, dự án và công việc được chụp vào `trash_items`; mỗi công việc bị xoá theo dự án được phát `task.deleted` riêng, nên Analytics và ML loại đúng số liệu.
- `UNIQUE (project_id, user_id)` và `UNIQUE (task_id, user_id)` ngăn thêm trùng thành viên và người được giao; dự án–người dùng, công việc–người dùng là quan hệ nhiều-nhiều qua hai bảng này.
- `task_status_histories.from_status`/`to_status` dùng cùng tập giá trị với `tasks.status` (TODO/DOING/DONE).
- Cột người dùng chỉ là UUID trỏ sang IAM (database-per-service, không có khoá ngoại xuyên DB).
- `trash_items` là thùng rác của riêng service này: trước khi xoá, service chụp bản ghi kèm dữ liệu con vào `snapshot` trong cùng giao dịch, khôi phục được tới `purge_after` (mặc định 30 ngày, `TRASH_RETENTION_DAYS`), sau đó tự xoá hẳn (`status` PURGED). `entity_id` không có khoá ngoại vì bản ghi gốc đã bị xoá.
