# Sơ đồ ERD: Inventory Service

> Cơ sở dữ liệu: `inventory_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 8 bảng · 6 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Danh mục và sản phẩm, kho, tồn kho theo từng kho, phiếu nhập/xuất/điều chỉnh, giao dịch mua của khách hàng và thùng rác.

## 1. Sơ đồ

```mermaid
erDiagram
  customer_purchases {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid customer_id "→ CRM.customers"
    uuid product_id FK
    uuid warehouse_id "NULL; → warehouses (không FK)"
    int quantity
    numeric unit_price_at_purchase
    date purchased_at
    text note "NULL"
    uuid actor_user_id "→ IAM.users"
  }
  product_categories {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    varchar name
    text description "NULL"
  }
  products {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid category_id FK
    varchar name
    varchar sku
    text description "NULL"
    numeric unit_price
    varchar image_object_key "NULL"
    uuid created_by_user_id "→ IAM.users"
  }
  stock_movements {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid warehouse_id FK
    uuid product_id FK
    enum type "IN/OUT/ADJUSTMENT"
    int quantity_delta
    text note "NULL"
    uuid actor_user_id "→ IAM.users"
  }
  warehouse_stocks {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid warehouse_id FK
    uuid product_id FK
    int quantity
  }
  warehouses {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    varchar name
    text address "NULL"
  }
  trash_items {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    varchar entity_type "customer_purchase/product/product_category/warehouse (ứng dụng)"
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
  products ||--o{ customer_purchases : "product_id"
  warehouses |o..o{ customer_purchases : "warehouse_id"
  product_categories ||--o{ products : "category_id"
  warehouses ||--o{ stock_movements : "warehouse_id"
  products ||--o{ stock_movements : "product_id"
  warehouses ||--o{ warehouse_stocks : "warehouse_id"
  products ||--o{ warehouse_stocks : "product_id"
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `products`: `UNIQUE (organization_id, sku)`
- `warehouse_stocks`: `CHECK (quantity >= 0)`; `UNIQUE (warehouse_id, product_id)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `CRM.customers` | `customer_purchases.customer_id` |
| `IAM.organizations` | `customer_purchases.organization_id`, `product_categories.organization_id`, `products.organization_id`, `stock_movements.organization_id`, `trash_items.organization_id`, `warehouse_stocks.organization_id`, `warehouses.organization_id` |
| `IAM.users` | `customer_purchases.actor_user_id`, `products.created_by_user_id`, `stock_movements.actor_user_id`, `trash_items.deleted_by`, `trash_items.restored_by` |

## 4. Kiểm tra logic

- `UNIQUE (organization_id, sku)` cho sản phẩm; `UNIQUE (warehouse_id, product_id)` cùng `CHECK (quantity >= 0)` bảo đảm mỗi sản phẩm một dòng tồn mỗi kho và tồn không âm.
- `products.category_id` và `customer_purchases.product_id` là RESTRICT: không xoá được danh mục còn sản phẩm hay sản phẩm đã có giao dịch, giữ lịch sử cho phân tích.
- **Cần cân nhắc:** kho chỉ xoá được khi tồn bằng 0 (`WarehousesService.remove`), nhưng xoá kho CASCADE luôn `stock_movements` của kho đó; lịch sử nhập xuất nay còn trong `snapshot` của thùng rác tới hạn tự xoá. `customer_purchases.warehouse_id` không có khoá ngoại nên sẽ trỏ tới kho không còn. Dữ liệu hiện tại: 0 dòng treo. Hướng sửa: xoá mềm kho, hoặc khoá ngoại `SET NULL` cho `customer_purchases.warehouse_id`.
- `trash_items` là thùng rác của riêng service này: trước khi xoá, service chụp bản ghi kèm dữ liệu con vào `snapshot` trong cùng giao dịch, khôi phục được tới `purge_after` (mặc định 30 ngày, `TRASH_RETENTION_DAYS`), sau đó tự xoá hẳn (`status` PURGED). `entity_id` không có khoá ngoại vì bản ghi gốc đã bị xoá.
