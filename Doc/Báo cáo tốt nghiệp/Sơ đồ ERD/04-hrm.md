# Sơ đồ ERD: HRM Service

> Cơ sở dữ liệu: `hrm_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 25 bảng · 0 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Chấm công và yêu cầu điều chỉnh công, đơn nghỉ (cả nửa ngày), đơn làm thêm giờ, chính sách nghỉ và trần làm thêm, lịch công ty (ngày lễ, sự kiện, ngày làm bù), nhiều lịch làm việc gán theo phòng ban hoặc từng người, ca và bảng xếp ca, kỳ công và các ô công sửa tay; hợp đồng lao động và phụ lục, đơn nghỉ việc; lương (thành phần lương theo công thức, tham số pháp lý theo mốc hiệu lực, hồ sơ thuế, kỳ lương, phiếu lương). `dim_user` và `dim_departments` là bản sao người dùng và cây phòng ban từ IAM.

## 1. Sơ đồ

Các bảng chia thành 5 nhóm theo nghiệp vụ để sơ đồ không dàn thành một dải quá dài; các nhóm cộng lại đủ 25 bảng và không có quan hệ nào nối giữa hai nhóm.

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
    double check_in_latitude "NULL"
    double check_in_longitude "NULL"
    boolean check_in_is_on_site "NULL"
    timestamptz check_out_at "NULL"
    varchar check_out_photo_object_key "NULL"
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
    enum leave_type "ANNUAL/SICK/UNPAID"
    enum status "PENDING/APPROVED/REJECTED/CANCELLED"
    uuid approver_id "NULL; → IAM.users"
    text decision_note "NULL"
    timestamptz decided_at "NULL"
    timestamptz cancelled_at "NULL"
    boolean start_afternoon
    boolean end_morning
  }
  leave_policies {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id UK "→ IAM.organizations"
    int base_days_per_year
    int seniority_years_per_bonus_day
    int overtime_monthly_cap_hours
    int overtime_yearly_cap_hours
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

### 1.3. Lịch làm việc, ca và kỳ công

```mermaid
erDiagram
  work_schedules {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    smallint[] working_weekdays
    varchar work_start
    varchar work_end
    int late_grace_minutes
    int early_leave_grace_minutes
    int break_minutes
    varchar name
    boolean is_default
  }
  work_schedule_assignments {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar target_type "DEPARTMENT/USER (ứng dụng)"
    uuid target_id "→ IAM.departments hoặc IAM.users theo target_type"
    uuid schedule_id "→ work_schedules (không FK)"
  }
  shifts {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar name
    varchar code
    varchar start_time
    varchar end_time
    int break_minutes
    int late_grace_minutes
    int early_leave_grace_minutes
    boolean is_active
  }
  shift_assignments {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    date work_date
    uuid shift_id "NULL; → shifts (không FK)"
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
    varchar status "OPEN/LOCKED (ứng dụng)"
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
  shifts |o..o{ shift_assignments : "shift_id"
  work_schedules ||..o{ work_schedule_assignments : "schedule_id"
```

### 1.4. Hợp đồng, nghỉ việc và lương

```mermaid
erDiagram
  labor_contracts {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    varchar contract_number
    enum type "INDEFINITE/FIXED_TERM/PROBATION/SHORT_TERM"
    date start_date
    date end_date "NULL"
    double base_salary
    double insurance_salary
    jsonb allowances
    uuid document_id "NULL; → DOC.file_metas"
    text note "NULL"
    varchar status "ACTIVE/TERMINATED (ứng dụng)"
    date terminated_on "NULL"
    text termination_reason "NULL"
    date expiry_notified_for "NULL"
    uuid created_by "→ IAM.users"
  }
  contract_appendices {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid contract_id "→ labor_contracts (không FK)"
    varchar organization_id "→ IAM.organizations"
    varchar appendix_number
    date effective_date
    double base_salary "NULL"
    double insurance_salary "NULL"
    jsonb allowances "NULL"
    date end_date "NULL"
    uuid document_id "NULL; → DOC.file_metas"
    text note "NULL"
    uuid created_by "→ IAM.users"
  }
  offboarding_requests {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    uuid requested_by "→ IAM.users"
    text reason
    date requested_last_day
    date last_working_date "NULL"
    enum status "PENDING/REJECTED/CANCELLED/HANDOVER/SETTLING/COMPLETED"
    uuid approver_id "NULL; → IAM.users"
    text decision_note "NULL"
    timestamptz decided_at "NULL"
    jsonb handover_items
    timestamptz handover_completed_at "NULL"
    double severance_amount "NULL"
    double unused_leave_days "NULL"
    double unused_leave_amount "NULL"
    text settlement_note "NULL"
    timestamptz completed_at "NULL"
    uuid completed_by "NULL; → IAM.users"
  }
  salary_components {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    varchar code
    varchar name
    enum kind "EARNING/DEDUCTION/EMPLOYER/INFO"
    text formula
    boolean taxable
    int sort_order
    boolean active
  }
  payroll_parameters {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    varchar code
    date effective_from
    double value
    text description "NULL"
  }
  payroll_profiles {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    int dependents
    varchar tax_code "NULL"
  }
  payroll_runs {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    int year
    int month
    varchar status "DRAFT/LOCKED (ứng dụng)"
    jsonb totals
    jsonb missing_contract_user_ids "mảng id → IAM.users"
    timestamptz calculated_at "NULL"
    uuid calculated_by "NULL; → IAM.users"
    timestamptz locked_at "NULL"
    uuid locked_by "NULL; → IAM.users"
  }
  payslips {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid run_id "→ payroll_runs (không FK)"
    varchar organization_id "→ IAM.organizations"
    uuid user_id "→ IAM.users"
    uuid contract_id "→ labor_contracts (không FK)"
    jsonb variables
    jsonb manual_inputs
    jsonb lines
    double gross
    double taxable_income
    double deductions
    double net
    double employer_cost
  }
  labor_contracts ||..o{ contract_appendices : "contract_id"
  payroll_runs ||..o{ payslips : "run_id"
  labor_contracts ||..o{ payslips : "contract_id"
```

### 1.5. Bản sao, thùng rác và outbox

```mermaid
erDiagram
  dim_user {
    uuid user_id PK "→ IAM.users"
    uuid organization_id "→ IAM.organizations"
    uuid department_id "NULL; → IAM.departments"
    date joined_at "NULL"
    boolean is_active
    timestamptz updated_at
  }
  dim_departments {
    uuid department_id PK "→ IAM.departments"
    uuid organization_id "→ IAM.organizations"
    uuid parent_id "NULL; → IAM.departments"
  }
  trash_items {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    varchar entity_type "calendar_event/payroll_parameter/payroll_run/salary_component (ứng dụng)"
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
```

Bảng `outbox_events` chỉ hiện tên; cấu trúc dùng chung ở [README](README.md#4-bảng-outbox_events-dùng-chung).

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `attendances`: `UNIQUE (organization_id, user_id, work_date)`
- `payroll_parameters`: `UNIQUE (organization_id, code, effective_from)`
- `payroll_profiles`: `UNIQUE (organization_id, user_id)`
- `payroll_runs`: `UNIQUE (organization_id, year, month)`
- `payslips`: `UNIQUE (run_id, user_id)`
- `salary_components`: `UNIQUE (organization_id, code)`
- `shift_assignments`: `UNIQUE (organization_id, user_id, work_date)`
- `shifts`: `UNIQUE (organization_id, code)`
- `timesheet_entries`: `UNIQUE (organization_id, user_id, work_date)`
- `timesheet_periods`: `UNIQUE (organization_id, year, month)`
- `work_schedule_assignments`: `UNIQUE (organization_id, target_type, target_id)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `DOC.file_metas` | `contract_appendices.document_id`, `labor_contracts.document_id` |
| `IAM.departments` | `dim_departments.department_id`, `dim_departments.parent_id`, `dim_user.department_id`, `work_schedule_assignments.target_id` |
| `IAM.organizations` | `attendance_adjustments.organization_id`, `attendances.organization_id`, `calendar_events.organization_id`, `contract_appendices.organization_id`, `dim_departments.organization_id`, `dim_user.organization_id`, `labor_contracts.organization_id`, `leave_balance_adjustments.organization_id`, `leave_policies.organization_id`, `leave_requests.organization_id`, `offboarding_requests.organization_id`, `overtime_requests.organization_id`, `payroll_parameters.organization_id`, `payroll_profiles.organization_id`, `payroll_runs.organization_id`, `payslips.organization_id`, `salary_components.organization_id`, `shift_assignments.organization_id`, `shifts.organization_id`, `timesheet_entries.organization_id`, `timesheet_periods.organization_id`, `trash_items.organization_id`, `work_schedule_assignments.organization_id`, `work_schedules.organization_id` |
| `IAM.users` | `attendance_adjustments.user_id`, `attendance_adjustments.approver_id`, `attendances.user_id`, `calendar_events.created_by_user_id`, `contract_appendices.created_by`, `dim_user.user_id`, `labor_contracts.user_id`, `labor_contracts.created_by`, `leave_balance_adjustments.user_id`, `leave_balance_adjustments.created_by_user_id`, `leave_requests.user_id`, `leave_requests.approver_id`, `offboarding_requests.user_id`, `offboarding_requests.requested_by`, `offboarding_requests.approver_id`, `offboarding_requests.completed_by`, `overtime_requests.user_id`, `overtime_requests.approver_id`, `payroll_profiles.user_id`, `payroll_runs.missing_contract_user_ids`, `payroll_runs.calculated_by`, `payroll_runs.locked_by`, `payslips.user_id`, `shift_assignments.user_id`, `timesheet_entries.user_id`, `timesheet_entries.updated_by_user_id`, `timesheet_periods.locked_by_user_id`, `timesheet_periods.unlocked_by_user_id`, `trash_items.deleted_by`, `trash_items.restored_by`, `work_schedule_assignments.target_id` |

## 4. Kiểm tra logic

- Không có khoá ngoại nào: tham chiếu chủ yếu là người dùng ở IAM. Sáu tham chiếu nội bộ (`attendance_id`, `contract_id` của phụ lục và phiếu lương, `run_id`, `shift_id`, `schedule_id`) cũng không có khoá ngoại; service kiểm tra khi ghi. Dữ liệu hiện tại: 0 dòng mồ côi ở cả sáu.
- `UNIQUE (organization_id, user_id, work_date)` trên `attendances`, `timesheet_entries` và `shift_assignments`: mỗi người một bản ghi chấm công, tối đa một ô sửa tay và một ca mỗi ngày (`shift_id` NULL là ngày được xếp nghỉ).
- `work_schedules` không còn duy nhất theo tổ chức: một tổ chức có nhiều lịch, service giữ một lịch `is_default`. Lịch được gán qua `work_schedule_assignments` (duy nhất theo `(organization_id, target_type, target_id)`, nên mỗi phòng ban hoặc người có tối đa một lịch riêng). Lịch của một người: lịch gán riêng → lịch của phòng ban gần nhất theo `dim_departments` → lịch mặc định.
- `leave_policies` duy nhất theo tổ chức (quan hệ 1-1 với `IAM.organizations`), giữ cả trần làm thêm theo tháng và năm. `leave_requests.start_afternoon`/`end_morning` biểu diễn nghỉ nửa ngày ở hai đầu khoảng; `cancelled_at` đi kèm trạng thái CANCELLED.
- `timesheet_periods` và `payroll_runs` duy nhất theo `(organization_id, year, month)`: mỗi tháng một kỳ công và một kỳ lương; `payslips` duy nhất theo `(run_id, user_id)`. Kỳ công và kỳ lương liên hệ với chấm công, đơn từ theo khoảng ngày của tháng, không qua cột khoá; khoá kỳ được kiểm tra ở tầng service.
- `payroll_parameters` duy nhất theo `(organization_id, code, effective_from)`: mỗi tham số pháp lý (lương cơ sở, tỷ lệ bảo hiểm, giảm trừ gia cảnh...) có nhiều mốc hiệu lực, phiếu lương dùng mốc còn hiệu lực trong tháng. `salary_components` duy nhất theo `(organization_id, code)` vì công thức tham chiếu thành phần khác bằng mã.
- Hợp đồng và phụ lục chỉ giữ `document_id` của bản PDF lưu ở Document Service. Phiếu lương giữ `variables`, `lines` đã tính (JSONB) để kỳ đã khoá không đổi khi công thức hay tham số đổi về sau.
- Đơn điều chỉnh công và đơn làm thêm giờ có trạng thái PENDING/APPROVED/REJECTED; đơn nghỉ phép có thêm CANCELLED. Đơn nghỉ việc không có APPROVED: duyệt chuyển PENDING sang HANDOVER (bàn giao), rồi SETTLING (quyết toán), rồi COMPLETED; từ PENDING cũng có thể REJECTED hoặc CANCELLED. `approver_id` NULL khi đơn chưa được xử lý.
- `trash_items` là thùng rác của riêng service này: trước khi xoá, service chụp bản ghi kèm dữ liệu con vào `snapshot` trong cùng giao dịch, khôi phục được tới `purge_after` (mặc định 30 ngày, `TRASH_RETENTION_DAYS`), sau đó tự xoá hẳn (`status` PURGED). `entity_id` không có khoá ngoại vì bản ghi gốc đã bị xoá.
