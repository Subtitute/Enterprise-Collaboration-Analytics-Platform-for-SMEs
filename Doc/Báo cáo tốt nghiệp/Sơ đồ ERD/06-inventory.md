# Sơ đồ ERD: Inventory Service

> Cơ sở dữ liệu: `postgres-inventory` (PostgreSQL 16) · 7 bảng · 6 khoá ngoại · đối chiếu với schema đang chạy ngày 07/11/2026.

Danh mục và sản phẩm, kho, tồn kho theo từng kho, phiếu nhập/xuất/điều chỉnh và giao dịch mua của khách hàng.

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
- `warehouse_stocks`: `UNIQUE (warehouse_id, product_id)`; `CHECK (quantity >= 0)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `CRM.customers` | `customer_purchases.customer_id` |
| `IAM.organizations` | `customer_purchases.organization_id`, `product_categories.organization_id`, `products.organization_id`, `stock_movements.organization_id`, `warehouse_stocks.organization_id`, `warehouses.organization_id` |
| `IAM.users` | `customer_purchases.actor_user_id`, `products.created_by_user_id`, `stock_movements.actor_user_id` |

## 4. Kiểm tra logic

- `UNIQUE (organization_id, sku)` cho sản phẩm; `UNIQUE (warehouse_id, product_id)` cùng `CHECK (quantity >= 0)` bảo đảm mỗi sản phẩm một dòng tồn mỗi kho và tồn không âm.
- `products.category_id` và `customer_purchases.product_id` là RESTRICT: không xoá được danh mục còn sản phẩm hay sản phẩm đã có giao dịch, giữ lịch sử cho phân tích.
- **Cần cân nhắc:** kho chỉ xoá được khi tồn bằng 0 (`WarehousesService.remove`), nhưng xoá kho CASCADE luôn `stock_movements` của kho đó, tức mất lịch sử nhập xuất; `customer_purchases.warehouse_id` không có khoá ngoại nên sẽ trỏ tới kho không còn. Dữ liệu hiện tại: 0 dòng treo. Hướng sửa: xoá mềm kho, hoặc khoá ngoại `SET NULL` cho `customer_purchases.warehouse_id`.
