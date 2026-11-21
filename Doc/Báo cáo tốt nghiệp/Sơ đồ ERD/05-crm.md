# Sơ đồ ERD: CRM Service

> Cơ sở dữ liệu: `postgres-crm` (PostgreSQL 16) · 4 bảng · 1 khoá ngoại · đối chiếu với schema đang chạy ngày 07/11/2026.

Khách hàng và cơ hội bán hàng (deal) theo các giai đoạn, cùng bản sao `dim_user` để kiểm tra người phụ trách.

## 1. Sơ đồ

```mermaid
erDiagram
  customers {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    varchar name
    varchar email "NULL"
    varchar phone "NULL"
    varchar company "NULL"
    text notes "NULL"
    uuid owner_user_id "→ IAM.users"
  }
  deals {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid customer_id FK
    varchar title
    numeric value
    enum stage "NEW/CONTACTED/PROPOSAL/NEGOTIATION/WON/LOST"
    timestamptz expected_close_date "NULL"
    timestamptz closed_at "NULL"
    uuid owner_user_id "→ IAM.users"
  }
  dim_user {
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
    uuid department_id "NULL; → IAM.departments"
    timestamptz updated_at
  }
  outbox_events
  customers ||--o{ deals : "customer_id"
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.departments` | `dim_user.department_id` |
| `IAM.organizations` | `customers.organization_id`, `deals.organization_id`, `dim_user.organization_id` |
| `IAM.users` | `customers.owner_user_id`, `deals.owner_user_id`, `dim_user.user_id` |

## 3. Kiểm tra logic

- `deals.customer_id` CASCADE: xoá khách hàng xoá luôn các cơ hội của khách đó.
- Khách hàng còn được `INV.customer_purchases.customer_id` tham chiếu xuyên service. Sự kiện `customer.deleted` hiện chưa có service nào nghe, nên giao dịch mua cũ vẫn giữ id của khách đã xoá; Inventory cũng không xác thực `customer_id` khi ghi (đã ghi nhận trong Technical_Spec mục 22).
- `deals.stage` theo đúng phễu NEW → CONTACTED → PROPOSAL → NEGOTIATION → WON/LOST.
