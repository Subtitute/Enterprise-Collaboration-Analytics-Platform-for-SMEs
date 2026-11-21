# Sơ đồ ERD: Analytics Service

> Cơ sở dữ liệu: `timescaledb` (TimescaleDB, PostgreSQL 16) · 9 bảng · 1 khoá ngoại · đối chiếu với schema đang chạy ngày 07/11/2026.

Kho dữ liệu phân tích: 4 hypertable sự kiện (`fact_*`) phân vùng theo `time`, bản sao người dùng và trưởng phòng để lọc theo phạm vi, cùng lịch sử hội thoại và hạn mức theo ngày của Trợ lý ECAP. Schema tạo bằng SQL trong `schema-bootstrap.ts` và `infra/timescale-init/`, không qua TypeORM.

## 1. Sơ đồ

Các bảng chia thành 2 nhóm theo nghiệp vụ để sơ đồ không dàn thành một dải quá dài; các nhóm cộng lại đủ 9 bảng và không có quan hệ nào nối giữa hai nhóm.

### 1.1. Bảng sự kiện (hypertable)

```mermaid
erDiagram
  fact_task_events {
    timestamptz time PK
    uuid event_id PK
    uuid organization_id "→ IAM.organizations"
    text event_type
    uuid project_id "NULL; → PT.projects"
    uuid task_id "NULL; → PT.tasks"
    text from_status "NULL"
    text to_status "NULL"
    uuid actor_id "NULL; → IAM.users"
    uuid assignee_id "NULL; → IAM.users"
    timestamptz due_date "NULL"
  }
  fact_document_events {
    timestamptz time PK
    uuid event_id PK
    uuid organization_id "→ IAM.organizations"
    text event_type
    uuid file_id "NULL; → DOC.file_metas"
    uuid folder_id "NULL; → DOC.folders"
    uuid actor_id "NULL; → IAM.users"
  }
  fact_user_activity {
    timestamptz time PK
    uuid event_id PK
    uuid organization_id "→ IAM.organizations"
    text event_type
    text producer
    uuid actor_id "NULL; → IAM.users"
    jsonb payload "NULL"
  }
  fact_product_sales {
    timestamptz time PK
    uuid event_id PK
    uuid organization_id "→ IAM.organizations"
    text event_type
    uuid purchase_id "NULL; → INV.customer_purchases"
    uuid product_id "NULL; → INV.products"
    uuid category_id "NULL; → INV.product_categories"
    uuid customer_id "NULL; → CRM.customers"
    int quantity "NULL"
    numeric unit_price "NULL"
    uuid actor_id "NULL; → IAM.users"
  }
```

### 1.2. Bản sao và Trợ lý ECAP

```mermaid
erDiagram
  dim_user {
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
    uuid department_id "NULL; → IAM.departments"
    timestamptz updated_at
    timestamptz last_event_at "NULL"
  }
  dim_department_manager {
    uuid department_id PK "→ IAM.departments"
    uuid organization_id "→ IAM.organizations"
    uuid manager_id "NULL; → IAM.users"
    timestamptz updated_at
    timestamptz last_event_at "NULL"
  }
  chatbot_conversations {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    text title "NULL"
    timestamptz created_at
    timestamptz updated_at
  }
  chatbot_messages {
    uuid id PK
    uuid conversation_id FK
    text role
    text content
    jsonb tool_calls "NULL"
    jsonb citations "NULL"
    timestamptz created_at
  }
  chatbot_daily_usage {
    uuid user_id PK "→ IAM.users"
    date usage_date PK
    uuid organization_id "→ IAM.organizations"
    int question_count
  }
  chatbot_conversations ||--o{ chatbot_messages : "conversation_id"
```

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `chatbot_daily_usage`: `PRIMARY KEY (user_id, usage_date)`
- `chatbot_messages`: `CHECK (role = ANY (ARRAY['user'::text, 'assistant'::text]))`
- `fact_document_events`: `PRIMARY KEY (time, event_id)`
- `fact_product_sales`: `PRIMARY KEY (time, event_id)`
- `fact_task_events`: `PRIMARY KEY (time, event_id)`
- `fact_user_activity`: `PRIMARY KEY (time, event_id)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `CRM.customers` | `fact_product_sales.customer_id` |
| `DOC.file_metas` | `fact_document_events.file_id` |
| `DOC.folders` | `fact_document_events.folder_id` |
| `IAM.departments` | `dim_department_manager.department_id`, `dim_user.department_id` |
| `IAM.organizations` | `chatbot_conversations.organization_id`, `chatbot_daily_usage.organization_id`, `dim_department_manager.organization_id`, `dim_user.organization_id`, `fact_document_events.organization_id`, `fact_product_sales.organization_id`, `fact_task_events.organization_id`, `fact_user_activity.organization_id` |
| `IAM.users` | `chatbot_conversations.user_id`, `chatbot_daily_usage.user_id`, `dim_department_manager.manager_id`, `dim_user.user_id`, `fact_document_events.actor_id`, `fact_product_sales.actor_id`, `fact_task_events.actor_id`, `fact_task_events.assignee_id`, `fact_user_activity.actor_id` |
| `INV.customer_purchases` | `fact_product_sales.purchase_id` |
| `INV.product_categories` | `fact_product_sales.category_id` |
| `INV.products` | `fact_product_sales.product_id` |
| `PT.projects` | `fact_task_events.project_id` |
| `PT.tasks` | `fact_task_events.task_id` |

## 4. Kiểm tra logic

- Khoá chính `(time, event_id)` của mỗi hypertable vừa thoả yêu cầu của TimescaleDB (khoá duy nhất phải chứa cột phân vùng) vừa làm khoá chống ghi trùng khi Kafka giao lại sự kiện.
- Bảng sự kiện không có khoá ngoại tới `dim_user`: sự kiện có thể đến trước bản sao người dùng, và người dùng đã xoá vẫn phải giữ được số liệu cũ.
- `chatbot_messages` CASCADE theo `chatbot_conversations`, `CHECK role IN (user, assistant)`; `chatbot_daily_usage` có khoá chính `(user_id, usage_date)` nên mỗi người một dòng đếm mỗi ngày.
