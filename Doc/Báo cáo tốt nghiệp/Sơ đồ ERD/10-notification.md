# Sơ đồ ERD: Notification Service

> Cơ sở dữ liệu: `notification_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 4 bảng · 0 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Thông báo cho người dùng, bản sao thành viên tổ chức và cây trưởng phòng để biết gửi cho ai, cùng hàng đợi sự kiện lỗi (dead letter). Dữ liệu nằm ở PostgreSQL như các service khác.

## 1. Sơ đồ

```mermaid
erDiagram
  department_managers {
    uuid organization_id PK "→ IAM.organizations"
    uuid department_id PK "→ IAM.departments"
    uuid manager_id "NULL; → IAM.users"
    uuid parent_id "NULL; → IAM.departments"
  }
  failed_events {
    uuid id PK
    varchar event_id "NULL"
    varchar event_type "NULL"
    varchar organization_id "NULL; → IAM.organizations"
    varchar source_service
    varchar source_topic
    varchar error_type "MALFORMED_JSON/INVALID_ENVELOPE/PERMANENT_DATA_ERROR/RETRY_EXHAUSTED (ứng dụng)"
    text error_message
    int attempts
    text raw_payload
    timestamptz failed_at
    timestamptz created_at
  }
  notifications {
    uuid id PK
    varchar event_id
    uuid organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    varchar type
    text title
    text message
    jsonb payload
    boolean is_read
    timestamptz created_at
  }
  org_members {
    uuid organization_id PK "→ IAM.organizations"
    uuid user_id PK "→ IAM.users"
    boolean is_active
    uuid department_id "NULL; → IAM.departments"
  }
```

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `department_managers`: `PRIMARY KEY (organization_id, department_id)`
- `notifications`: `UNIQUE (event_id, user_id)`
- `org_members`: `PRIMARY KEY (organization_id, user_id)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.departments` | `department_managers.department_id`, `department_managers.parent_id`, `org_members.department_id` |
| `IAM.organizations` | `department_managers.organization_id`, `failed_events.organization_id`, `notifications.organization_id`, `org_members.organization_id` |
| `IAM.users` | `department_managers.manager_id`, `notifications.user_id`, `org_members.user_id` |

## 4. Kiểm tra logic

- Bốn bảng độc lập, không tham chiếu lẫn nhau; mọi id trỏ sang IAM, không có khoá ngoại.
- `UNIQUE (event_id, user_id)` của `notifications` làm khoá chống trùng cho cơ chế giao ít nhất một lần của Kafka.
- `org_members` có khoá chính `(organization_id, user_id)`; `department_managers` có khoá chính `(organization_id, department_id)`, mỗi phòng ban một trưởng phòng. `parent_id` để lần ngược cây phòng ban, lấy chuỗi trưởng phòng từ gần tới xa (bỏ qua phòng chưa có trưởng, tối đa 20 cấp) khi báo đơn cần duyệt.
- `failed_events` giữ nguyên `raw_payload` để có thể xem và phát lại sự kiện lỗi; `event_id`, `event_type`, `organization_id` NULL khi thông điệp hỏng tới mức không đọc được.
