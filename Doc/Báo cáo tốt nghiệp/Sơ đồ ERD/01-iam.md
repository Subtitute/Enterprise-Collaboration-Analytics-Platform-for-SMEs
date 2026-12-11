# Sơ đồ ERD: IAM Service

> Cơ sở dữ liệu: `iam_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 15 bảng · 10 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Định danh và phân quyền: tổ chức (tenant), cây phòng ban, người dùng, vai trò kèm phạm vi dữ liệu, quyền, token đăng nhập và nhật ký thay đổi; hai bảng bảo mật đăng nhập thay cho Redis cũ (`login_attempts` đếm lần đăng nhập sai, `revoked_users` danh sách tài khoản bị thu hồi phiên) và thùng rác. Đây là nguồn gốc của `organization_id`, `user_id` và `department_id` mà mọi service khác tham chiếu tới.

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
    uuid parent_id "NULL; → departments (không FK)"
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
    varchar data_scope "organization/department/self (ứng dụng)"
    varchar system_key "NULL"
    varchar description "NULL"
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
    varchar job_title "NULL"
    varchar avatar_object_key "NULL"
    timestamptz avatar_updated_at "NULL"
  }
  login_attempts {
    varchar email PK
    int attempts
    timestamptz expires_at
  }
  revoked_users {
    uuid user_id PK "→ users (không FK)"
    timestamptz expires_at
  }
  trash_items {
    uuid id PK
    uuid organization_id "→ organizations (không FK)"
    varchar entity_type "department/role (ứng dụng)"
    uuid entity_id "id bản ghi gốc đã xoá"
    varchar title
    jsonb snapshot "NULL"
    uuid deleted_by "NULL; → users (không FK)"
    timestamptz deleted_at
    timestamptz purge_after
    varchar status "IN_TRASH/RESTORED/PURGED (ứng dụng)"
    uuid restored_by "NULL; → users (không FK)"
    timestamptz finished_at "NULL"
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
  departments |o..o{ departments : "parent_id"
  users ||..o| revoked_users : "user_id"
  users |o..o{ trash_items : "deleted_by"
  users |o..o{ trash_items : "restored_by"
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
- `departments.parent_id` tạo cây phòng ban, không có khoá ngoại; `DepartmentsService` kiểm tra phòng cha cùng tổ chức và chặn vòng lặp khi đổi phòng cha. Dữ liệu hiện tại: 0 phòng cha treo.
- `roles.data_scope` (organization/department/self) quyết định phạm vi dữ liệu của vai trò; người giữ nhiều vai trò nhận phạm vi rộng nhất. `system_key` NULL là vai trò doanh nghiệp tự tạo (sửa, xoá được).
- `revoked_users` không có khoá ngoại tới `users` vì tài khoản đã xoá vẫn phải nằm trong danh sách tới khi access token cuối cùng hết hạn (`expires_at`). `login_attempts` khoá theo email, đếm lần sai trong một cửa sổ cố định.
- Hai bảng nhật ký cố ý không có khoá ngoại tới `roles`/`users` để lịch sử vẫn còn sau khi vai trò hoặc tài khoản bị xoá. Riêng `role_permission_change_logs` lưu `organization_id`, `role_id` kiểu `varchar` trong khi khoá được trỏ tới là `uuid` (xem mục 6 của README).
- `trash_items` là thùng rác của riêng service này: trước khi xoá, service chụp bản ghi kèm dữ liệu con vào `snapshot` trong cùng giao dịch, khôi phục được tới `purge_after` (mặc định 30 ngày, `TRASH_RETENTION_DAYS`), sau đó tự xoá hẳn (`status` PURGED). `entity_id` không có khoá ngoại vì bản ghi gốc đã bị xoá.
- **Cần sửa:** `departments.manager_id` không có khoá ngoại và `UsersService.remove()` không gỡ trưởng phòng, nên xoá vĩnh viễn một tài khoản đang là trưởng phòng sẽ để lại id treo ở đây và ở các bản sao trưởng phòng. Dữ liệu hiện tại: 0 dòng treo. Hướng sửa: khoá ngoại `ON DELETE SET NULL`, hoặc gỡ `manager_id` trong cùng giao dịch xoá người dùng và phát sự kiện đổi trưởng phòng.
- **Nên bổ sung:** chưa có ràng buộc duy nhất `(organization_id, name)` cho `departments` và `roles`. Dữ liệu hiện tại: 0 tên trùng.
