# Sơ đồ ERD: HRM Service

> Cơ sở dữ liệu: `postgres-hrm` (PostgreSQL 16) · 12 bảng · 0 khoá ngoại · đối chiếu với schema đang chạy ngày 07/11/2026.

Chấm công và yêu cầu điều chỉnh công, đơn nghỉ, đơn làm thêm giờ, chính sách và điều chỉnh số dư nghỉ, lịch công ty (ngày lễ, sự kiện, ngày làm bù), lịch làm việc, kỳ công và các ô công sửa tay. `dim_user` là bản sao người dùng (có `joined_at`, `is_active`) để tính bảng công đúng người đang làm.

## 1. Sơ đồ

Các bảng chia thành 4 nhóm theo nghiệp vụ để sơ đồ không dàn thành một dải quá dài; các nhóm cộng lại đủ 12 bảng và không có quan hệ nào nối giữa hai nhóm.

### 1.1. Chấm công và làm thêm giờ

```mermaid
erDiagram
  attendances {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    date work_date
    timestamptz check_in_at
    varchar check_in_photo_object_key
    timestamptz check_out_at "NULL"
    varchar check_out_photo_object_key "NULL"
    double check_in_latitude "NULL"
    double check_in_longitude "NULL"
    boolean check_in_is_on_site "NULL"
    double check_out_latitude "NULL"
    double check_out_longitude "NULL"
    boolean check_out_is_on_site "NULL"
    double check_in_face_match_score "NULL"
    boolean check_in_face_matched "NULL"
    double check_out_face_match_score "NULL"
    boolean check_out_face_matched "NULL"
  }
  attendance_adjustments {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid attendance_id "→ attendances (không FK)"
    uuid user_id "→ IAM.users"
    date work_date
    timestamptz original_check_in_at "NULL"
    timestamptz original_check_out_at "NULL"
    timestamptz proposed_check_in_at
    timestamptz proposed_check_out_at
    text reason
    enum status "PENDING/APPROVED/REJECTED"
    uuid approver_id "NULL; → IAM.users"
    text decision_note "NULL"
    timestamptz decided_at "NULL"
  }
  overtime_requests {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    date work_date
    varchar ot_start
    varchar ot_end
    enum multiplier_type "WEEKDAY/WEEKEND/HOLIDAY"
    double multiplier
    double estimated_hours
    text reason
    enum status "PENDING/APPROVED/REJECTED"
    uuid approver_id "NULL; → IAM.users"
    text decision_note "NULL"
    timestamptz decided_at "NULL"
  }
  attendances ||..o{ attendance_adjustments : "attendance_id"
```

### 1.2. Nghỉ phép

```mermaid
erDiagram
  leave_requests {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    date start_date
    date end_date
    text reason
    enum status "PENDING/APPROVED/REJECTED"
    uuid approver_id "NULL; → IAM.users"
    text decision_note "NULL"
    timestamptz decided_at "NULL"
    enum leave_type "ANNUAL/SICK/UNPAID"
  }
  leave_policies {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id UK "→ IAM.organizations"
    int base_days_per_year
    int seniority_years_per_bonus_day
  }
  leave_balance_adjustments {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    int year
    int days
    text note
    uuid created_by_user_id "→ IAM.users"
  }
```

### 1.3. Lịch làm việc và kỳ công

```mermaid
erDiagram
  work_schedules {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id UK "→ IAM.organizations"
    smallint[] working_weekdays
    varchar work_start
    varchar work_end
    int late_grace_minutes
    int early_leave_grace_minutes
    int break_minutes
  }
  calendar_events {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    varchar title
    text description "NULL"
    enum type "HOLIDAY/EVENT/MAKEUP_WORKDAY"
    date start_date
    date end_date
    uuid created_by_user_id "→ IAM.users"
    smallint created_by_rank
  }
  timesheet_periods {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    int year
    int month
    varchar status
    timestamptz locked_at "NULL"
    uuid locked_by_user_id "NULL; → IAM.users"
    timestamptz unlocked_at "NULL"
    uuid unlocked_by_user_id "NULL; → IAM.users"
    text unlock_reason "NULL"
    jsonb snapshot "NULL"
  }
  timesheet_entries {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    date work_date
    enum symbol "X/Q/LN/P/OM/KL/L/V"
    text note
    uuid updated_by_user_id "→ IAM.users"
  }
```

### 1.4. Bản sao người dùng và outbox

```mermaid
erDiagram
  dim_user {
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
    uuid department_id "NULL; → IAM.departments"
    timestamptz updated_at
    date joined_at "NULL"
    boolean is_active
  }
  outbox_events
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `attendances`: `UNIQUE (organization_id, user_id, work_date)`
- `timesheet_entries`: `UNIQUE (organization_id, user_id, work_date)`
- `timesheet_periods`: `UNIQUE (organization_id, year, month)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.departments` | `dim_user.department_id` |
| `IAM.organizations` | `attendance_adjustments.organization_id`, `attendances.organization_id`, `calendar_events.organization_id`, `dim_user.organization_id`, `leave_balance_adjustments.organization_id`, `leave_policies.organization_id`, `leave_requests.organization_id`, `overtime_requests.organization_id`, `timesheet_entries.organization_id`, `timesheet_periods.organization_id`, `work_schedules.organization_id` |
| `IAM.users` | `attendance_adjustments.user_id`, `attendance_adjustments.approver_id`, `attendances.user_id`, `calendar_events.created_by_user_id`, `dim_user.user_id`, `leave_balance_adjustments.user_id`, `leave_balance_adjustments.created_by_user_id`, `leave_requests.user_id`, `leave_requests.approver_id`, `overtime_requests.user_id`, `overtime_requests.approver_id`, `timesheet_entries.user_id`, `timesheet_entries.updated_by_user_id`, `timesheet_periods.locked_by_user_id`, `timesheet_periods.unlocked_by_user_id` |

## 4. Kiểm tra logic

- Không có khoá ngoại: gần như mọi tham chiếu là người dùng ở IAM. Tham chiếu nội bộ duy nhất `attendance_adjustments.attendance_id → attendances` cũng không có khoá ngoại; bản ghi chấm công không có API xoá nên chưa sinh dòng mồ côi (kiểm tra: 0).
- `UNIQUE (organization_id, user_id, work_date)` trên `attendances` và `timesheet_entries`: mỗi người một bản ghi chấm công và tối đa một ô sửa tay mỗi ngày.
- `leave_policies` và `work_schedules` duy nhất theo tổ chức (quan hệ 1-1 với `IAM.organizations`); `timesheet_periods` duy nhất theo `(organization_id, year, month)`: mỗi tháng một kỳ công.
- Kỳ công liên hệ với `attendances`, `timesheet_entries` và các đơn theo khoảng ngày của tháng, không qua cột khoá, nên sơ đồ không vẽ đường giữa các bảng này. Khoá kỳ được kiểm tra ở tầng service (`PeriodLockService.assertOpen`).
- Các đơn dùng chung trạng thái PENDING/APPROVED/REJECTED; `approver_id` NULL khi đơn chưa được xử lý.
