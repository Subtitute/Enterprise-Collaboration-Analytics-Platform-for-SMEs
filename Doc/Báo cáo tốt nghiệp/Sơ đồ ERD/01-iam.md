# Sơ đồ ERD: IAM Service

> Cơ sở dữ liệu: `postgres-iam` (PostgreSQL 16) · 12 bảng · 10 khoá ngoại · đối chiếu với schema đang chạy ngày 07/11/2026.

Định danh và phân quyền: tổ chức (tenant), phòng ban, người dùng, vai trò, quyền, token đăng nhập và nhật ký thay đổi. Đây là nguồn gốc của `organization_id`, `user_id` và `department_id` mà mọi service khác tham chiếu tới.

## 1. Sơ đồ

```mermaid
erDiagram
  departments {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id FK
    varchar name
    uuid manager_id "NULL; → users (không FK)"
  }
  organizations {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar name
    varchar tax_code "NULL"
    boolean is_active
    boolean is_system
  }
  password_reset_tokens {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid user_id FK
    timestamptz expires_at
    timestamptz used_at "NULL"
    varchar purpose
  }
  permissions {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar key UK
    varchar description "NULL"
  }
  refresh_tokens {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid user_id FK
    timestamptz expires_at
  }
  role_permission_change_logs {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ organizations (không FK)"
    varchar role_id "→ roles (không FK)"
    varchar role_name
    uuid actor_id "→ users (không FK)"
    jsonb previous_permission_keys
    jsonb new_permission_keys
  }
  role_permissions {
    uuid role_id PK, FK
    uuid permission_id PK, FK
  }
  roles {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id FK
    varchar name
  }
  user_profile_change_logs {
    uuid id PK
    uuid organization_id "→ organizations (không FK)"
    uuid target_user_id "→ users (không FK)"
    uuid actor_id "→ users (không FK)"
    text[] changed_fields
    timestamptz created_at
  }
  user_roles {
    uuid user_id PK, FK
    uuid role_id PK, FK
  }
  users {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id FK
    uuid department_id FK "NULL"
    varchar email UK
    varchar full_name
    varchar password_hash
    boolean is_active
    boolean is_super_admin
    varchar phone_number "NULL"
    varchar employee_code "NULL"
    varchar avatar_object_key "NULL"
    timestamptz avatar_updated_at "NULL"
  }
  outbox_events
  organizations ||--o{ departments : "organization_id"
  users |o..o{ departments : "manager_id"
  users ||--o{ password_reset_tokens : "user_id"
  users ||--o{ refresh_tokens : "user_id"
  roles ||..o{ role_permission_change_logs : "role_id"
  users ||..o{ role_permission_change_logs : "actor_id"
  roles ||--o{ role_permissions : "role_id"
  permissions ||--o{ role_permissions : "permission_id"
  organizations ||--o{ roles : "organization_id"
  users ||..o{ user_profile_change_logs : "target_user_id"
  users ||..o{ user_profile_change_logs : "actor_id"
  users ||--o{ user_roles : "user_id"
  roles ||--o{ user_roles : "role_id"
  organizations ||--o{ users : "organization_id"
  departments |o--o{ users : "department_id"
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `role_permissions`: `PRIMARY KEY (role_id, permission_id)`
- `user_roles`: `PRIMARY KEY (user_id, role_id)`
- `users`: `UNIQUE (organization_id, employee_code)`

## 3. Kiểm tra logic

- Cả 10 khoá ngoại trong DB đều khớp với quan hệ `@ManyToOne`/`@ManyToMany` của entity; 2 bảng nối `user_roles`, `role_permissions` do `@JoinTable` sinh ra, khoá chính ghép từ hai khoá ngoại nên quan hệ người dùng–vai trò và vai trò–quyền là nhiều-nhiều.
- `users.email` là duy nhất trên toàn hệ thống (một email thuộc đúng một tổ chức, đăng nhập bằng email không cần chọn tổ chức); `employee_code` duy nhất trong phạm vi tổ chức.
- Xoá tổ chức kéo theo phòng ban, vai trò, người dùng (CASCADE). Xoá phòng ban đặt `users.department_id` về NULL. Xoá vai trò hoặc quyền đang được gán bị DB chặn (`user_roles.role_id`, `role_permissions.permission_id` là NO ACTION), đúng ý đồ không để người dùng mất quyền ngầm.
- Hai bảng nhật ký cố ý không có khoá ngoại tới `roles`/`users` để lịch sử vẫn còn sau khi vai trò hoặc tài khoản bị xoá. Riêng `role_permission_change_logs` lưu `organization_id`, `role_id` kiểu `varchar` trong khi khoá được trỏ tới là `uuid` (xem mục 6 của README).
- **Cần sửa:** `departments.manager_id` không có khoá ngoại và `UsersService.remove()` không gỡ trưởng phòng, nên xoá vĩnh viễn một tài khoản đang là trưởng phòng sẽ để lại id treo ở đây và ở các bản sao `dim_department_manager`. Dữ liệu hiện tại: 0 dòng treo. Hướng sửa: khoá ngoại `ON DELETE SET NULL`, hoặc gỡ `manager_id` trong cùng giao dịch xoá và phát sự kiện `DEPARTMENT_MANAGER_CHANGED`.
- **Nên bổ sung:** chưa có ràng buộc duy nhất `(organization_id, name)` cho `departments` và `roles`, trong khi bộ seed tìm vai trò Org Admin theo tên. Dữ liệu hiện tại: 0 tên trùng.
