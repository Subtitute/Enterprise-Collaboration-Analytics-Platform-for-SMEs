# Sơ đồ ERD: tổng quan toàn hệ thống

> Mức khái niệm · 37 thực thể chính của 11 cơ sở dữ liệu · đối chiếu với schema đang chạy ngày 11/12/2026.

Sơ đồ này chỉ giữ các thực thể nghiệp vụ chính và các liên kết giữa chúng, không ghi thuộc tính. Tiền tố cho biết thực thể thuộc service nào: `IAM`, `PT` (Project-Task), `DOC` (Document), `HRM`, `CRM`, `INV` (Inventory), `MSG` (Messaging), `NOTI` (Notification), `ANA` (Analytics), `ML`, `ACC` (Accounting). Cột và ràng buộc đầy đủ nằm ở sơ đồ chi tiết của từng service.

## 1. Sơ đồ

```mermaid
erDiagram
  direction LR
  IAM_organizations ||--o{ IAM_departments : "organization_id"
  IAM_organizations ||--o{ IAM_users : "organization_id"
  IAM_departments |o--o{ IAM_users : "department_id"
  IAM_users }o--o{ IAM_roles : "user_roles"
  IAM_roles }o--o{ IAM_permissions : "role_permissions"
  PT_projects ||--o{ PT_tasks : "project_id"
  IAM_users }o..o{ PT_projects : ""
  IAM_users }o..o{ PT_tasks : ""
  DOC_folders |o--o{ DOC_file_metas : "folder_id"
  PT_projects |o..o{ DOC_folders : "project_id"
  IAM_users ||..o{ DOC_file_metas : ""
  IAM_users ||..o{ HRM_attendances : ""
  IAM_users ||..o{ HRM_leave_requests : ""
  IAM_users ||..o{ HRM_overtime_requests : ""
  IAM_organizations ||..o{ HRM_timesheet_periods : "organization_id"
  IAM_users ||..o{ HRM_labor_contracts : ""
  HRM_payroll_runs ||..o{ HRM_payslips : "run_id"
  HRM_labor_contracts ||..o{ HRM_payslips : "contract_id"
  IAM_users ||..o{ CRM_customers : ""
  CRM_customers ||--o{ CRM_deals : "customer_id"
  CRM_sales_pipelines |o..o{ CRM_deals : "pipeline_id"
  CRM_customers ||..o{ INV_customer_purchases : "customer_id"
  INV_products ||--o{ INV_customer_purchases : "product_id"
  INV_products ||--o{ INV_warehouse_stocks : "product_id"
  INV_warehouses ||--o{ INV_warehouse_stocks : "warehouse_id"
  IAM_users }o..o{ MSG_conversations : ""
  MSG_conversations ||..o{ MSG_messages : "conversation_id"
  IAM_users ||..o{ NOTI_notifications : ""
  PT_tasks |o..o{ ANA_fact_task_events : "task_id"
  INV_customer_purchases |o..o{ ANA_fact_product_sales : "purchase_id"
  IAM_users ||..o{ ANA_chatbot_conversations : ""
  IAM_users ||..o| ML_face_enrollments : ""
  CRM_deals ||..o| ML_fact_deals : "deal_id"
  ACC_vouchers ||--o{ ACC_voucher_lines : "voucher_id"
  ACC_vouchers |o..o{ ACC_ledger_entries : "voucher_id"
  ACC_accounts ||..o{ ACC_ledger_entries : "account_code"
  ACC_partners |o..o{ ACC_vouchers : "partner_id"
  ACC_invoices |o..o{ ACC_vouchers : "invoice_id"
  CRM_customers |o..o| ACC_partners : "external_ref"
  CRM_deals |o..o| ACC_invoices : "source_ref"
  INV_customer_purchases |o..o| ACC_invoices : "source_ref"
  HRM_payroll_runs |o..o| ACC_vouchers : "source_ref"
```

## 2. Các liên kết không ghi nhãn

Các đường nét đứt từ `IAM_users` không ghi nhãn để tránh chồng chữ; cột tương ứng như sau.

| Thực thể | Cột trỏ tới `IAM_users` | Bản số |
|---|---|---|
| `PT_projects` | `project_members.user_id` (bảng nối) | nhiều-nhiều |
| `PT_tasks` | `task_assignees.user_id` (bảng nối) | nhiều-nhiều |
| `DOC_file_metas` | `uploaded_by_user_id` | một người tải lên nhiều tệp |
| `HRM_attendances`, `HRM_leave_requests`, `HRM_overtime_requests` | `user_id` | một người có nhiều bản ghi |
| `HRM_labor_contracts` | `user_id` | một người có nhiều hợp đồng theo thời gian |
| `CRM_customers` | `owner_user_id` | một người phụ trách nhiều khách hàng |
| `MSG_conversations` | `conversation_participants.user_id` (bảng nối) | nhiều-nhiều |
| `NOTI_notifications` | `user_id` | một người nhận nhiều thông báo |
| `ANA_chatbot_conversations` | `user_id` | một người có nhiều hội thoại với Trợ lý |
| `ML_face_enrollments` | `user_id` (khoá chính) | mỗi người tối đa một khuôn mặt đã đăng ký |

## 3. Đọc sơ đồ

- Nét liền là khoá ngoại có trong cơ sở dữ liệu, nên chỉ xuất hiện giữa hai bảng của cùng một service. Nét đứt là tham chiếu bằng id không có khoá ngoại, gồm mọi liên kết giữa hai service (mỗi service có cơ sở dữ liệu riêng) và một số liên kết trong cùng service, ví dụ `MSG_conversations`–`MSG_messages`, `HRM_payroll_runs`–`HRM_payslips`.
- Hai đường nhiều-nhiều nét liền trong IAM thể hiện hai bảng nối `user_roles` và `role_permissions`, mỗi bảng có hai khoá ngoại.
- Gần như mọi bảng nghiệp vụ đều có `organization_id` trỏ về `IAM_organizations`; sơ đồ chỉ vẽ ba liên kết đại diện.
- `ANA_fact_task_events` và `ANA_fact_product_sales` là bảng sự kiện: mỗi sự kiện Kafka về một công việc hay một giao dịch mua sinh một dòng mới, nên quan hệ là một-nhiều. `ML_fact_deals` thì ngược lại, mỗi cơ hội bán hàng một dòng (khoá chính `deal_id`), cập nhật theo sự kiện.
- Kế toán nhận sự kiện từ ba service khác để sinh chứng từ nháp: deal thắng và giao dịch mua sinh hoá đơn (`ACC_invoices.source_ref`), kỳ lương khoá sinh chứng từ lương (`ACC_vouchers.source_ref`), khách hàng CRM thành đối tượng công nợ (`ACC_partners.external_ref`). Ràng buộc duy nhất `(organization_id, source, source_ref)` làm mỗi nguồn sinh tối đa một bản ghi, nên các liên kết này là một-một.
