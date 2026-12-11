# Sơ đồ ERD hệ thống ECAP

> Cập nhật 11/12/2026 · 11 cơ sở dữ liệu trên một server PostgreSQL 16 (115 bảng, 1033 cột, 30 khoá ngoại) · sinh từ schema đang chạy, đối chiếu với mã nguồn.

Mỗi service có cơ sở dữ liệu riêng, nên mỗi service có một sơ đồ chi tiết; sơ đồ tổng quan nối các thực thể chính của các service với nhau. Các cơ sở dữ liệu cùng nằm trên một server PostgreSQL (container `postgres`, image TimescaleDB) nhưng tách biệt: service này không đọc được bảng của service kia. Sơ đồ viết bằng Mermaid (GitHub hiển thị trực tiếp); thư mục `png/` chứa ảnh cùng nội dung để chèn vào báo cáo.

## 1. Danh mục sơ đồ

| Tệp | Service | Cơ sở dữ liệu | Bảng | Khoá ngoại | Tham chiếu logic trong DB |
|---|---|---|---|---|---|
| [00-tong-quan.md](00-tong-quan.md) | Toàn hệ thống (mức khái niệm) | Tất cả | 37 thực thể | | |
| [01-iam.md](01-iam.md) | IAM | `iam_db` | 15 | 10 | 9 |
| [02-project-task.md](02-project-task.md) | Project-Task | `project_task_db` | 9 | 5 | 0 |
| [03-document.md](03-document.md) | Document | `document_db` | 11 | 6 | 2 |
| [04-hrm.md](04-hrm.md) | HRM | `hrm_db` | 25 | 0 | 6 |
| [05-crm.md](05-crm.md) | CRM | `crm_db` | 7 | 1 | 3 |
| [06-inventory.md](06-inventory.md) | Inventory | `inventory_db` | 8 | 6 | 1 |
| [07-messaging.md](07-messaging.md) | Messaging | `messaging_db` | 3 | 0 | 2 |
| [08-analytics.md](08-analytics.md) | Analytics | `analytics_db` | 11 | 1 | 0 |
| [09-ml.md](09-ml.md) | ML | `ml_db` | 10 | 0 | 0 |
| [10-notification.md](10-notification.md) | Notification | `notification_db` | 4 | 0 | 0 |
| [11-accounting.md](11-accounting.md) | Accounting | `accounting_db` | 12 | 1 | 16 |

Gateway và Web không có cơ sở dữ liệu riêng. Cột "Tham chiếu logic trong DB" đếm các đường nét đứt: tham chiếu bằng id giữa hai bảng cùng cơ sở dữ liệu nhưng không có khoá ngoại.

## 2. Cách đọc sơ đồ

- **Bản số (ký hiệu chân chim):** `||` đúng một, `|o` không hoặc một, `o{` không hoặc nhiều, `o|` không hoặc một ở phía bảng con (cột khoá ngoại là duy nhất). Phía bảng cha là `||` khi cột khoá ngoại NOT NULL và `|o` khi cột cho phép NULL.
- **Nét liền:** khoá ngoại có thật trong cơ sở dữ liệu, kèm tên cột trên đường nối.
- **Nét đứt:** tham chiếu bằng id trong cùng cơ sở dữ liệu nhưng không có khoá ngoại.
- **Mỗi dòng thuộc tính:** kiểu, tên cột, khoá (`PK` khoá chính, `FK` khoá ngoại, `UK` duy nhất một cột), ghi chú. Ràng buộc nhiều cột (`UNIQUE`, `CHECK`, khoá chính ghép, chỉ mục duy nhất có điều kiện `WHERE`) liệt kê ngay dưới mỗi sơ đồ.
- **Ghi chú cột:** `NULL` là cột cho phép rỗng, không ghi gì là NOT NULL; `A/B/C` là các giá trị của kiểu enum trong cơ sở dữ liệu; `A/B/C (ứng dụng)` là tập giá trị của cột `varchar`/`text` do mã nguồn kiểm (kiểu TypeScript đóng), cơ sở dữ liệu không chặn; `→ IAM.users` là tham chiếu sang bảng `users` của service IAM (tiền tố `PT`, `DOC`, `HRM`, `CRM`, `INV`, `ACC` tương tự); `(không FK)` là tham chiếu trong cùng cơ sở dữ liệu nhưng không có khoá ngoại.
- Để sơ đồ dễ đọc, không vẽ đường cho `organization_id` (có ở hầu hết bảng) và cho các cột trỏ sang service khác; các tham chiếu này nằm ở ghi chú cột và ở bảng "Tham chiếu sang service khác" của từng trang.

## 3. Nguyên tắc chung

- **Mỗi service một cơ sở dữ liệu:** không có khoá ngoại xuyên service. Một service chỉ lưu id của đối tượng thuộc service khác.
- **Bản sao đọc:** khi cần kiểm tra hoặc hiển thị dữ liệu của service khác, service tự giữ một bản sao, cập nhật từ sự kiện Kafka.

| Service | Bảng bản sao | Nguồn |
|---|---|---|
| Project-Task, CRM | `dim_user` | `IAM.users` |
| HRM | `dim_user`, `dim_departments` | `IAM.users`, `IAM.departments.parent_id` |
| Analytics, ML | `dim_user`, `dim_department_manager` | `IAM.users`, `IAM.departments.manager_id` |
| ML | `fact_task_events`, `fact_attendance`, `fact_deals`, `fact_sales` | sự kiện của Project-Task, HRM, CRM, Inventory |
| Document | `project_refs`, `project_member_refs` | `PT.projects`, `PT.project_members` |
| Document | `user_department_refs` | `IAM.users.department_id` |
| Notification | `org_members`, `department_managers` | `IAM.users`, `IAM.departments` (`manager_id`, `parent_id`) |

- **Không đặt khoá ngoại tới bản sao:** sự kiện có thể đến không theo thứ tự, nên bảng nghiệp vụ không có khoá ngoại tới `dim_user` hay `*_refs`.
- **Thùng rác:** IAM, Project-Task, Document, HRM, CRM, Inventory và Accounting mỗi service có bảng `trash_items` riêng, chụp bản ghi trước khi xoá để khôi phục trong 30 ngày.

## 4. Bảng `outbox_events` dùng chung

Sáu service IAM, Project-Task, Document, HRM, CRM, Inventory có bảng `outbox_events` giống hệt nhau, nên sơ đồ của từng service chỉ hiện tên bảng. Service ghi sự kiện vào bảng này trong cùng giao dịch với dữ liệu nghiệp vụ, sau đó sự kiện được đẩy lên Kafka; `event_id` duy nhất để bên nhận bỏ qua sự kiện trùng. Messaging và Accounting không phát sự kiện nên không có bảng này.

```mermaid
erDiagram
  outbox_events {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar event_id UK
    varchar event_type
    varchar organization_id "→ IAM.organizations"
    varchar producer
    jsonb payload
    timestamptz occurred_at
    boolean published
  }
```

## 5. Phương pháp kiểm tra

1. **Lấy schema thật:** đọc `information_schema`, `pg_constraint`, `pg_indexes`, `pg_enum` của 11 cơ sở dữ liệu ngày 11/12/2026. Sơ đồ chi tiết sinh từ dữ liệu này, nên mỗi cột (đúng thứ tự), kiểu, NULL, khoá và ràng buộc khớp với cơ sở dữ liệu đang chạy; một bước kiểm tra tự động xác nhận cả 115 bảng, 1033 cột và 30 khoá ngoại đều có mặt trong sơ đồ.
2. **Đối chiếu với mã nguồn:** 9 service NestJS tạo schema từ 85 entity TypeORM bằng `synchronize`, nên schema thật chính là entity (2 bảng nối do `@JoinTable` sinh). Analytics (`schema-bootstrap.ts`, `infra/timescale-init`) và ML (`app/db.py`) tạo schema bằng SQL viết tay, nên lấy trực tiếp từ cơ sở dữ liệu. Tập giá trị ghi `(ứng dụng)` và các tham chiếu không có khoá ngoại lấy từ kiểu và service trong mã nguồn.
3. **Kiểm tra sơ đồ:** cả 12 trang dựng được bằng Mermaid, không lỗi cú pháp. Với sơ đồ chia nhóm, mỗi bảng thuộc đúng một nhóm và không có quan hệ nào nối giữa hai nhóm.
4. **Kiểm tra dữ liệu:** truy vấn dữ liệu demo tìm dòng mồ côi ở 39 tham chiếu không có khoá ngoại trong cùng cơ sở dữ liệu và dòng trùng ở các chỗ chưa có ràng buộc duy nhất. 38 tham chiếu trả về 0 dòng; riêng `role_permission_change_logs.role_id` có 1 dòng trỏ tới vai trò đã xoá, đúng ý đồ giữ lịch sử của bảng nhật ký (chi tiết ở mục "Kiểm tra logic" của từng trang).

## 6. Kết quả kiểm tra logic

Các quan hệ, bản số và hành vi khi xoá (CASCADE, SET NULL, RESTRICT) đều khớp với nghiệp vụ, trừ các điểm dưới đây. Những điểm này chưa sửa vì đều thay đổi schema.

| Mức | Vị trí | Vấn đề | Hướng sửa |
|---|---|---|---|
| Cần sửa | IAM `departments.manager_id` | Không có khoá ngoại; xoá vĩnh viễn tài khoản đang là trưởng phòng để lại id treo ở IAM và ở các bản sao trưởng phòng | Khoá ngoại `ON DELETE SET NULL`, hoặc gỡ trưởng phòng trong cùng giao dịch xoá và phát sự kiện đổi trưởng phòng |
| Nên thống nhất | `organization_id` ở 8 cơ sở dữ liệu | 41 cột kiểu `varchar` (kể cả 6 bảng outbox), 56 cột kiểu `uuid` cho cùng một khoá tổ chức; `role_permission_change_logs.role_id` cũng là `varchar` | Đổi về `uuid` để cơ sở dữ liệu kiểm tra định dạng và so sánh không cần ép kiểu |
| Nên bổ sung | HRM (6), CRM (3), Accounting (16) tham chiếu nội bộ | Bảng con trỏ tới bảng cha cùng cơ sở dữ liệu (phiếu lương → kỳ lương, dòng định khoản → tài khoản, deal → pipeline...) nhưng không có khoá ngoại, chỉ service kiểm tra khi ghi | Thêm khoá ngoại: RESTRICT cho tài khoản, đối tượng, hợp đồng; CASCADE cho phiếu lương theo kỳ, giai đoạn theo pipeline |
| Cần cân nhắc | Inventory `warehouses` | Xoá kho (khi tồn bằng 0) xoá luôn lịch sử nhập xuất của kho; `customer_purchases.warehouse_id` trỏ tới kho không còn | Xoá mềm kho, hoặc khoá ngoại `SET NULL` |
| Nên bổ sung | Document `folder_shares` | Thiếu `UNIQUE (folder_id, shared_with_user_id)` như `file_shares`; cả hai bảng chưa chặn trùng chia sẻ theo phòng ban | Thêm ràng buộc duy nhất cho cả chia sẻ theo người và theo phòng ban |
| Nên bổ sung | Messaging `conversation_id` | Hai bảng con không có khoá ngoại tới `conversations` dù cùng cơ sở dữ liệu | Khoá ngoại CASCADE trước khi có chức năng xoá cuộc trò chuyện |
| Nên bổ sung | IAM `departments`, `roles` | Không có `UNIQUE (organization_id, name)` | Thêm ràng buộc duy nhất theo tổ chức |
| Giới hạn đã biết | CRM → Inventory, Accounting | Sự kiện `customer.deleted` chưa có service nào nghe; giao dịch mua và đối tượng công nợ giữ id khách hàng đã xoá | Bên nhận nghe sự kiện và đánh dấu bản ghi, hoặc giữ bản sao khách hàng |

## 7. Dùng trong báo cáo

`png/` có 12 ảnh cùng tên với các trang (độ phân giải gấp đôi). Sơ đồ HRM, Analytics, ML và Accounting được xếp theo nhóm trong một ảnh. Khi schema thay đổi, cần đọc lại schema thật và dựng lại cả trang lẫn ảnh, vì sơ đồ không tự cập nhật theo mã nguồn.
