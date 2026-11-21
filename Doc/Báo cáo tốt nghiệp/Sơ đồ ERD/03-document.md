# Sơ đồ ERD: Document Service

> Cơ sở dữ liệu: `postgres-doc` (PostgreSQL 16) · 10 bảng · 6 khoá ngoại · đối chiếu với schema đang chạy ngày 07/11/2026.

Cây thư mục, tệp và phiên bản, chia sẻ tệp/thư mục cho người dùng hoặc phòng ban, và các đoạn văn bản kèm vector nhúng (`document_chunks.embedding`, mảng `real[]` 768 chiều, không dùng pgvector) cho Trợ lý tìm kiếm tài liệu. Ba bảng `*_refs` là bản sao đọc từ Kafka: dự án, thành viên dự án và phòng ban của người dùng.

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
| `IAM.organizations` | `document_chunks.organization_id`, `file_metas.organization_id`, `folders.organization_id`, `project_member_refs.organization_id`, `project_refs.organization_id`, `user_department_refs.organization_id` |
| `IAM.users` | `file_metas.uploaded_by_user_id`, `file_shares.shared_with_user_id`, `file_shares.shared_by_user_id`, `file_versions.uploaded_by_user_id`, `folder_shares.shared_with_user_id`, `folder_shares.shared_by_user_id`, `folders.created_by_user_id`, `project_member_refs.user_id`, `project_refs.lead_user_id`, `project_refs.created_by_user_id`, `user_department_refs.user_id` |
| `PT.projects` | `project_refs.project_id` |

## 4. Kiểm tra logic

- `folders.parent_folder_id` tự tham chiếu (CASCADE) tạo cây thư mục. `file_metas.folder_id` là SET NULL để tệp lên thư mục gốc khi chỉ xoá thư mục; khi xoá cả cây, `FoldersService.remove()` xoá tệp tường minh trong một giao dịch và phát `document.deleted` cho từng tệp, nên không còn tệp mồ côi.
- `file_versions`, `file_shares`, `document_chunks` CASCADE theo tệp; `UNIQUE (file_id, version_number)` bảo đảm số phiên bản không trùng.
- **Nên bổ sung:** `file_shares` có `UNIQUE (file_id, shared_with_user_id)` nhưng `folder_shares` không có ràng buộc tương ứng; hiện chống trùng bằng truy vấn kiểm tra trước trong `FoldersService` (có thể lọt khi hai yêu cầu đến cùng lúc). Dữ liệu hiện tại: 0 dòng trùng. Cả hai bảng đều chưa chặn trùng chia sẻ theo phòng ban vì NULL không bị so trùng.
- `folders.project_id` và `project_member_refs.project_id` trỏ tới bản sao `project_refs`, không đặt khoá ngoại vì sự kiện Kafka có thể đến không theo thứ tự.
