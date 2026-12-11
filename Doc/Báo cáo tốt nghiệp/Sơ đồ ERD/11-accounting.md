# Sơ đồ ERD: Accounting Service

> Cơ sở dữ liệu: `accounting_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 12 bảng · 1 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Kế toán sổ kép theo Thông tư 133: hệ thống tài khoản, đối tượng công nợ, chứng từ và dòng định khoản, sổ cái, hoá đơn bán hàng, tài khoản ngân hàng và dòng sao kê để đối chiếu, kỳ kế toán theo tháng, bộ đếm số chứng từ, cấu hình của doanh nghiệp và thùng rác. Service chỉ nghe sự kiện (CRM, Inventory, HRM) để sinh chứng từ nháp, không phát sự kiện nên không có bảng outbox.

## 1. Sơ đồ

Các bảng chia thành 2 nhóm theo nghiệp vụ để sơ đồ không dàn thành một dải quá dài; các nhóm cộng lại đủ 12 bảng và không có quan hệ nào nối giữa hai nhóm.

### 1.1. Sổ cái, chứng từ, hoá đơn, ngân hàng

```mermaid
erDiagram
  accounts {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar code
    varchar name
    varchar balance_side "DEBIT/CREDIT/BOTH/NONE (ứng dụng)"
    boolean tracks_partner
    boolean is_active
    boolean is_system
  }
  partners {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar code
    varchar name
    varchar kind "CUSTOMER/SUPPLIER/EMPLOYEE/OTHER (ứng dụng)"
    varchar tax_code "NULL"
    varchar address "NULL"
    varchar phone "NULL"
    varchar email "NULL"
    varchar external_ref "NULL; → CRM.customers hoặc IAM.users theo kind"
    boolean is_active
  }
  vouchers {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar type "RECEIPT/PAYMENT/BANK_IN/BANK_OUT/SALES/PURCHASE/GENERAL/CLOSING (ứng dụng)"
    varchar number "NULL"
    date voucher_date
    varchar description
    uuid partner_id "NULL; → partners (không FK)"
    varchar status "DRAFT/POSTED/VOID/DISMISSED (ứng dụng)"
    varchar source "MANUAL/INVOICE/INVENTORY/CRM/PAYROLL/BANK/CLOSING (ứng dụng)"
    varchar source_ref "NULL; → invoices, bank_statement_lines (không FK) hoặc HRM.payroll_runs theo source"
    uuid invoice_id "NULL; → invoices (không FK)"
    numeric total_amount
    uuid created_by "NULL; → IAM.users"
    uuid posted_by "NULL; → IAM.users"
    timestamptz posted_at "NULL"
    uuid voided_by "NULL; → IAM.users"
    timestamptz voided_at "NULL"
    varchar void_reason "NULL"
  }
  voucher_lines {
    uuid id PK
    uuid voucher_id FK
    int line_no
    varchar debit_account "→ accounts.code (không FK)"
    varchar credit_account "→ accounts.code (không FK)"
    numeric amount
    uuid debit_partner_id "NULL; → partners (không FK)"
    uuid credit_partner_id "NULL; → partners (không FK)"
    varchar description "NULL"
  }
  ledger_entries {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    uuid voucher_id "NULL; → vouchers (không FK)"
    date entry_date
    varchar account_code "→ accounts.code (không FK)"
    uuid partner_id "NULL; → partners (không FK)"
    numeric debit
    numeric credit
    varchar kind "NORMAL/CLOSING/OPENING (ứng dụng)"
  }
  invoices {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar series
    int number "NULL"
    date invoice_date
    date due_date "NULL"
    uuid partner_id "→ partners (không FK)"
    varchar buyer_name
    varchar buyer_tax_code "NULL"
    varchar buyer_address "NULL"
    jsonb lines
    varchar revenue_account "→ accounts.code (không FK)"
    numeric subtotal
    numeric vat_amount
    numeric total
    varchar status "DRAFT/ISSUED/CANCELLED (ứng dụng)"
    uuid voucher_id "NULL; → vouchers (không FK)"
    varchar source "MANUAL/CRM/INVENTORY (ứng dụng)"
    varchar source_ref "NULL; → CRM.deals hoặc INV.customer_purchases theo source"
    varchar note "NULL"
    uuid created_by "NULL; → IAM.users"
    uuid issued_by "NULL; → IAM.users"
    timestamptz issued_at "NULL"
    uuid cancelled_by "NULL; → IAM.users"
    timestamptz cancelled_at "NULL"
    varchar cancel_reason "NULL"
  }
  bank_accounts {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid organization_id "→ IAM.organizations"
    varchar name
    varchar account_number
    varchar bank_name
    varchar ledger_account "→ accounts.code (không FK)"
    boolean is_active
  }
  bank_statement_lines {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    uuid bank_account_id "→ bank_accounts (không FK)"
    uuid import_id "mã lần nhập sao kê, sinh khi nhập"
    date line_date
    varchar description
    numeric amount
    varchar reference "NULL"
    varchar fingerprint
    varchar status "UNMATCHED/MATCHED/IGNORED (ứng dụng)"
    uuid voucher_id "NULL; → vouchers (không FK)"
    timestamptz created_at
  }
  fiscal_periods {
    uuid organization_id PK "→ IAM.organizations"
    varchar month PK
    varchar status "OPEN/CLOSED (ứng dụng)"
    uuid closing_voucher_id "NULL; → vouchers (không FK)"
    uuid closed_by "NULL; → IAM.users"
    timestamptz closed_at "NULL"
  }
  vouchers ||--o{ voucher_lines : "voucher_id"
  partners |o..o{ vouchers : "partner_id"
  invoices |o..o{ vouchers : "invoice_id"
  accounts ||..o{ voucher_lines : "debit_account"
  accounts ||..o{ voucher_lines : "credit_account"
  partners |o..o{ voucher_lines : "debit_partner_id"
  partners |o..o{ voucher_lines : "credit_partner_id"
  vouchers |o..o{ ledger_entries : "voucher_id"
  accounts ||..o{ ledger_entries : "account_code"
  partners |o..o{ ledger_entries : "partner_id"
  partners ||..o{ invoices : "partner_id"
  vouchers |o..o{ invoices : "voucher_id"
  accounts ||..o{ invoices : "revenue_account"
  accounts ||..o{ bank_accounts : "ledger_account"
  bank_accounts ||..o{ bank_statement_lines : "bank_account_id"
  vouchers |o..o| bank_statement_lines : "voucher_id"
  vouchers |o..o{ fiscal_periods : "closing_voucher_id"
```

### 1.2. Cấu hình, số chứng từ và thùng rác

```mermaid
erDiagram
  accounting_settings {
    uuid organization_id PK "→ IAM.organizations"
    varchar company_name
    varchar tax_code
    varchar address
    varchar phone
    varchar bank_info
    varchar invoice_series
    numeric default_vat_rate
    date opening_date "NULL"
    jsonb account_mapping
    timestamptz updated_at
  }
  voucher_sequences {
    uuid organization_id PK "→ IAM.organizations"
    varchar prefix PK
    int year PK
    int last_no
  }
  trash_items {
    uuid id PK
    uuid organization_id "→ IAM.organizations"
    varchar entity_type "account/invoice/voucher/voucher_dismissed (ứng dụng)"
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
```

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `accounts`: `UNIQUE (organization_id, code)`
- `bank_accounts`: `UNIQUE (organization_id, account_number)`
- `bank_statement_lines`: `UNIQUE (organization_id, bank_account_id, fingerprint)`; `UNIQUE (voucher_id) WHERE (voucher_id IS NOT NULL)`
- `fiscal_periods`: `PRIMARY KEY (organization_id, month)`
- `invoices`: `UNIQUE (organization_id, series, number) WHERE (number IS NOT NULL)`; `UNIQUE (organization_id, source, source_ref) WHERE (source_ref IS NOT NULL)`
- `partners`: `UNIQUE (organization_id, kind, external_ref) WHERE (external_ref IS NOT NULL)`; `UNIQUE (organization_id, code)`
- `voucher_sequences`: `PRIMARY KEY (organization_id, prefix, year)`
- `vouchers`: `UNIQUE (organization_id, number) WHERE (number IS NOT NULL)`; `UNIQUE (organization_id, source, source_ref) WHERE (source_ref IS NOT NULL)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `CRM.customers` | `partners.external_ref` |
| `CRM.deals` | `invoices.source_ref` |
| `HRM.payroll_runs` | `vouchers.source_ref` |
| `IAM.organizations` | `accounting_settings.organization_id`, `accounts.organization_id`, `bank_accounts.organization_id`, `bank_statement_lines.organization_id`, `fiscal_periods.organization_id`, `invoices.organization_id`, `ledger_entries.organization_id`, `partners.organization_id`, `trash_items.organization_id`, `voucher_sequences.organization_id`, `vouchers.organization_id` |
| `IAM.users` | `fiscal_periods.closed_by`, `invoices.created_by`, `invoices.issued_by`, `invoices.cancelled_by`, `partners.external_ref`, `trash_items.deleted_by`, `trash_items.restored_by`, `vouchers.created_by`, `vouchers.posted_by`, `vouchers.voided_by` |
| `INV.customer_purchases` | `invoices.source_ref` |

## 4. Kiểm tra logic

- Khoá ngoại duy nhất là `voucher_lines.voucher_id` (CASCADE): dòng định khoản thuộc về chứng từ. Các tham chiếu nội bộ còn lại không có khoá ngoại, service kiểm tra khi ghi. Dữ liệu hiện tại: 0 dòng mồ côi ở cả 16 tham chiếu.
- Tài khoản được tham chiếu bằng số hiệu (`accounts.code`, duy nhất trong tổ chức) chứ không bằng id, đúng cách kế toán ghi sổ; `accounts` không xoá được khi đã phát sinh (tài khoản hệ thống `is_system` chỉ tắt được).
- Chứng từ nháp (DRAFT) chưa có số; khi ghi sổ (POSTED), `number` được cấp từ `voucher_sequences` (khoá chính `(organization_id, prefix, year)`, tiền tố theo loại: PT, PC, BC, BN, BH, MH, NVK, KC) và sinh các dòng `ledger_entries`. Chứng từ đã ghi sổ chỉ huỷ được (VOID), không sửa; chứng từ tự sinh bị bỏ qua có trạng thái DISMISSED.
- `ledger_entries.voucher_id` NULL là số dư đầu kỳ (`kind` OPENING); bút toán kết chuyển cuối kỳ có `kind` CLOSING để báo cáo kết quả kinh doanh loại ra.
- `UNIQUE (organization_id, source, source_ref)` (khi `source_ref` khác NULL) trên `vouchers` và `invoices`: mỗi sự kiện nguồn (deal thắng, giao dịch mua, kỳ lương, dòng sao kê, hoá đơn) sinh tối đa một chứng từ hoặc hoá đơn, nên Kafka giao lại không tạo trùng.
- `invoices.number` cấp khi phát hành, duy nhất theo `(organization_id, series, number)`; hoá đơn phát hành sinh chứng từ bán hàng (`voucher_id`), chứng từ đó trỏ ngược lại qua `invoice_id`.
- `bank_statement_lines` chống nhập trùng sao kê bằng `UNIQUE (organization_id, bank_account_id, fingerprint)`; `voucher_id` duy nhất khi khác NULL, nên một dòng sao kê khớp tối đa một chứng từ và ngược lại.
- `fiscal_periods` có khoá chính `(organization_id, month)`; không có dòng nghĩa là kỳ đang mở. Khoá sổ (CLOSED) ghi chứng từ kết chuyển `closing_voucher_id` và chặn ghi sổ vào kỳ đó.
- `partners.external_ref` nối đối tượng công nợ với bản ghi gốc (khách hàng CRM, người dùng IAM), duy nhất theo `(organization_id, kind, external_ref)` để chứng từ tự sinh luôn tìm đúng một đối tượng.
- `trash_items` là thùng rác của riêng service này: trước khi xoá, service chụp bản ghi kèm dữ liệu con vào `snapshot` trong cùng giao dịch, khôi phục được tới `purge_after` (mặc định 30 ngày, `TRASH_RETENTION_DAYS`), sau đó tự xoá hẳn (`status` PURGED). `entity_id` không có khoá ngoại vì bản ghi gốc đã bị xoá.
