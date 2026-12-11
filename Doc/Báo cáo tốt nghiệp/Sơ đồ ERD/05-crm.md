# Sơ đồ ERD: CRM Service

> Cơ sở dữ liệu: `crm_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 7 bảng · 1 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Khách hàng, quy trình bán hàng do doanh nghiệp tự cấu hình (quy trình và giai đoạn kèm xác suất chốt), cơ hội bán hàng (deal), thùng rác, cùng bản sao `dim_user` để kiểm tra người phụ trách.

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
    uuid pipeline_id "NULL; → sales_pipelines (không FK)"
    uuid stage_id "NULL; → pipeline_stages (không FK)"
  }
  dim_user {
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
    uuid department_id "NULL; → IAM.departments"
    timestamptz updated_at
  }
  pipeline_stages {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    uuid pipeline_id "→ sales_pipelines (không FK)"
    varchar name
    varchar kind "OPEN/WON/LOST (ứng dụng)"
    int probability
    int sort_order
    varchar legacy_stage "NULL"
  }
  sales_pipelines {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar name
    text description "NULL"
    boolean is_active
    boolean is_default
    int sort_order
  }
  trash_items {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    varchar entity_type "customer/deal (ứng dụng)"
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
  customers ||--o{ deals : "customer_id"
  sales_pipelines ||..o{ pipeline_stages : "pipeline_id"
  sales_pipelines |o..o{ deals : "pipeline_id"
  pipeline_stages |o..o{ deals : "stage_id"
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.departments` | `dim_user.department_id` |
| `IAM.organizations` | `customers.organization_id`, `deals.organization_id`, `dim_user.organization_id`, `pipeline_stages.organization_id`, `sales_pipelines.organization_id`, `trash_items.organization_id` |
| `IAM.users` | `customers.owner_user_id`, `deals.owner_user_id`, `dim_user.user_id`, `trash_items.deleted_by`, `trash_items.restored_by` |

## 3. Kiểm tra logic

- `deals.customer_id` CASCADE: xoá khách hàng xoá luôn các cơ hội của khách đó; trước khi xoá, khách hàng và các deal được chụp vào `trash_items`, và mỗi deal được phát `deal.deleted` riêng.
- Giai đoạn thật của deal là `stage_id` (giai đoạn trong quy trình tự cấu hình); `pipeline_id`, `stage_id` không có khoá ngoại (`createForeignKeyConstraints: false`). NULL là deal cũ chưa gán, `PipelinesService.ensureDefault` gán vào quy trình mặc định. Dữ liệu hiện tại: 0 deal trỏ tới quy trình hay giai đoạn không còn.
- Cột enum cũ `deals.stage` vẫn được ghi đồng bộ từ giai đoạn mới (`legacyStageOf()`): giai đoạn có `kind` WON/LOST cho WON/LOST, giai đoạn đang mở cho giá trị `legacy_stage` (mặc định NEW), để API và sự kiện cũ vẫn đúng. `pipeline_stages.kind` (OPEN/WON/LOST) cho biết giai đoạn đang mở, chốt thắng hay chốt thua.
- Khách hàng còn được `INV.customer_purchases.customer_id` tham chiếu xuyên service. Sự kiện `customer.deleted` hiện chưa có service nào nghe, nên giao dịch mua cũ vẫn giữ id của khách đã xoá; Inventory cũng không xác thực `customer_id` khi ghi (đã ghi nhận trong Technical_Spec mục 22).
- `trash_items` là thùng rác của riêng service này: trước khi xoá, service chụp bản ghi kèm dữ liệu con vào `snapshot` trong cùng giao dịch, khôi phục được tới `purge_after` (mặc định 30 ngày, `TRASH_RETENTION_DAYS`), sau đó tự xoá hẳn (`status` PURGED). `entity_id` không có khoá ngoại vì bản ghi gốc đã bị xoá.
