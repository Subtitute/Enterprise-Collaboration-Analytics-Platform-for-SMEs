# Sơ đồ ERD: Notification Service

> Cơ sở dữ liệu: `mongodb` (MongoDB 7) · 4 collection · 0 khoá ngoại · đối chiếu với schema đang chạy ngày 07/11/2026.

Thông báo cho người dùng, bản sao thành viên tổ chức và trưởng phòng để biết gửi cho ai, cùng hàng đợi sự kiện lỗi (dead letter). Dữ liệu là document MongoDB: không có khoá ngoại, `_id` là ObjectId.

## 1. Sơ đồ

```mermaid
erDiagram
  notifications {
    ObjectId _id PK
    string eventId
    string organizationId "→ IAM.organizations"
    string userId "→ IAM.users"
    string type
    string title
    string message
    object payload
    boolean isRead
    date createdAt
  }
  org_members {
    ObjectId _id PK
    string organizationId "→ IAM.organizations"
    string userId "→ IAM.users"
    boolean isActive
    string departmentId "NULL; → IAM.departments"
    date createdAt
    date updatedAt
  }
  department_managers {
    ObjectId _id PK
    string organizationId "→ IAM.organizations"
    string departmentId "→ IAM.departments"
    string managerId "NULL; → IAM.users"
    date createdAt
    date updatedAt
  }
  failed_events {
    ObjectId _id PK
    string eventId "NULL"
    string eventType "NULL"
    string organizationId "NULL; → IAM.organizations"
    string sourceService
    string sourceTopic
    string errorType "MALFORMED_JSON/INVALID_ENVELOPE/PERMANENT_DATA_ERROR/RETRY_EXHAUSTED"
    string errorMessage
    int attempts
    string rawPayload
    date failedAt
    date createdAt
    date updatedAt
  }
```

## 2. Chỉ mục duy nhất

- `notifications`: `UNIQUE (eventId, userId)`, nên một sự kiện Kafka giao lại không tạo thông báo trùng.
- `org_members`: `UNIQUE (organizationId, userId)`.
- `department_managers`: `UNIQUE (organizationId, departmentId)`, mỗi phòng ban một trưởng phòng.

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.departments` | `org_members.departmentId`, `department_managers.departmentId` |
| `IAM.organizations` | `notifications.organizationId`, `org_members.organizationId`, `department_managers.organizationId`, `failed_events.organizationId` |
| `IAM.users` | `notifications.userId`, `org_members.userId`, `department_managers.managerId` |

## 4. Kiểm tra logic

- Bốn collection độc lập, không tham chiếu lẫn nhau; mọi id trỏ sang IAM dưới dạng chuỗi.
- Chỉ mục duy nhất `(eventId, userId)` làm khoá chống trùng cho cơ chế giao ít nhất một lần của Kafka.
- `failed_events` giữ nguyên `rawPayload` để có thể xem và phát lại sự kiện lỗi.
