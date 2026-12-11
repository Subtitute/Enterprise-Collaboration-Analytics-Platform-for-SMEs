# Sơ đồ ERD: Document Service

> Cơ sở dữ liệu: `document_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 11 bảng · 6 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Cây thư mục, tệp và phiên bản, chia sẻ tệp/thư mục cho người dùng hoặc phòng ban, các đoạn văn bản kèm vector nhúng cho Trợ lý tìm kiếm tài liệu (`document_chunks.embedding`, mảng `real[]` 384 chiều của model `multilingual-e5-small` chạy trong ml-service, không dùng pgvector) và thùng rác. Ba bảng `*_refs` là bản sao đọc từ Kafka: dự án, thành viên dự án và phòng ban của người dùng.

## 1. Sơ đồ

```mermaid
erDiagram
  document_chunks {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid file_id FK
    int chunk_index
    text content
    real[] embedding
  }
  file_metas {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid folder_id FK "NULL"
    varchar file_name
    varchar mime_type
    bigint size_bytes
    varchar object_key
    int current_version
    uuid uploaded_by_user_id "→ IAM.users"
    int rag_indexed_version "NULL"
    int rag_extract_attempt_version "NULL"
    varchar rag_embedding_model "NULL"
  }
  file_shares {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid file_id FK
    uuid shared_with_user_id "NULL; → IAM.users"
    uuid shared_with_department_id "NULL; → IAM.departments"
    enum permission "VIEW/EDIT"
    uuid shared_by_user_id "→ IAM.users"
  }
  file_versions {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid file_id FK
    int version_number
    varchar object_key
    bigint size_bytes
    uuid uploaded_by_user_id "→ IAM.users"
  }
  folder_shares {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid folder_id FK
    uuid shared_with_user_id "NULL; → IAM.users"
    uuid shared_with_department_id "NULL; → IAM.departments"
    uuid shared_by_user_id "→ IAM.users"
  }
  folders {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid parent_folder_id FK "NULL"
    varchar name
    uuid created_by_user_id "→ IAM.users"
    enum visibility "organization/restricted"
    uuid project_id "NULL; → project_refs (không FK)"
  }
  project_member_refs {
    uuid project_id PK "→ project_refs (không FK)"
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
  }
  project_refs {
    uuid project_id PK "→ PT.projects"
    uuid organization_id "→ IAM.organizations"
    uuid lead_user_id "NULL; → IAM.users"
    uuid created_by_user_id "NULL; → IAM.users"
  }
  user_department_refs {
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
    uuid department_id "NULL; → IAM.departments"
  }
  trash_items {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    varchar entity_type "file/folder (ứng dụng)"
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
  file_metas ||--o{ document_chunks : "file_id"
  folders |o--o{ file_metas : "folder_id"
  file_metas ||--o{ file_shares : "file_id"
  file_metas ||--o{ file_versions : "file_id"
  folders ||--o{ folder_shares : "folder_id"
  folders |o--o{ folders : "parent_folder_id"
  project_refs |o..o{ folders : "project_id"
  project_refs ||..o{ project_member_refs : "project_id"
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `file_shares`: `UNIQUE (file_id, shared_with_user_id)`
- `file_versions`: `UNIQUE (file_id, version_number)`
- `project_member_refs`: `PRIMARY KEY (project_id, user_id)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.departments` | `file_shares.shared_with_department_id`, `folder_shares.shared_with_department_id`, `user_department_refs.department_id` |
| `IAM.organizations` | `document_chunks.organization_id`, `file_metas.organization_id`, `folders.organization_id`, `project_member_refs.organization_id`, `project_refs.organization_id`, `trash_items.organization_id`, `user_department_refs.organization_id` |
| `IAM.users` | `file_metas.uploaded_by_user_id`, `file_shares.shared_with_user_id`, `file_shares.shared_by_user_id`, `file_versions.uploaded_by_user_id`, `folder_shares.shared_with_user_id`, `folder_shares.shared_by_user_id`, `folders.created_by_user_id`, `project_member_refs.user_id`, `project_refs.lead_user_id`, `project_refs.created_by_user_id`, `trash_items.deleted_by`, `trash_items.restored_by`, `user_department_refs.user_id` |
| `PT.projects` | `project_refs.project_id` |

## 4. Kiểm tra logic

- `folders.parent_folder_id` tự tham chiếu (CASCADE) tạo cây thư mục. `file_metas.folder_id` là SET NULL để tệp lên thư mục gốc khi chỉ xoá thư mục; khi xoá cả cây, `FoldersService.remove()` xoá tệp tường minh trong một giao dịch và phát `document.deleted` cho từng tệp, nên không còn tệp mồ côi.
- `file_versions`, `file_shares`, `document_chunks` CASCADE theo tệp; `UNIQUE (file_id, version_number)` bảo đảm số phiên bản không trùng.
- `file_metas.rag_embedding_model` ghi model đã dùng để nhúng tệp; khác model hiện tại của ml-service thì job lập chỉ mục tự nhúng lại, và tìm kiếm chỉ dùng đoạn của đúng model hiện tại. `rag_indexed_version` và `rag_extract_attempt_version` theo dõi phiên bản đã lập chỉ mục và lần trích xuất đang chạy.
- **Nên bổ sung:** `file_shares` có `UNIQUE (file_id, shared_with_user_id)` nhưng `folder_shares` không có ràng buộc tương ứng; hiện chống trùng bằng truy vấn kiểm tra trước trong `FoldersService` (có thể lọt khi hai yêu cầu đến cùng lúc). Dữ liệu hiện tại: 0 dòng trùng. Cả hai bảng đều chưa chặn trùng chia sẻ theo phòng ban vì NULL không bị tính trùng trong ràng buộc duy nhất.
- `folders.project_id` và `project_member_refs.project_id` trỏ tới bản sao `project_refs`, không đặt khoá ngoại vì sự kiện Kafka có thể đến không theo thứ tự. Dữ liệu hiện tại: 0 dòng treo.
- `trash_items` là thùng rác của riêng service này: trước khi xoá, service chụp bản ghi kèm dữ liệu con vào `snapshot` trong cùng giao dịch, khôi phục được tới `purge_after` (mặc định 30 ngày, `TRASH_RETENTION_DAYS`), sau đó tự xoá hẳn (`status` PURGED). `entity_id` không có khoá ngoại vì bản ghi gốc đã bị xoá.
