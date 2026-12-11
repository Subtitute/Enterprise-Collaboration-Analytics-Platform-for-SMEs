# Sơ đồ ERD: Messaging Service

> Cơ sở dữ liệu: `messaging_db` trên server PostgreSQL 16 dùng chung (container `postgres`, image TimescaleDB) · 3 bảng · 0 khoá ngoại · đối chiếu với schema đang chạy ngày 11/12/2026.

Cuộc trò chuyện (riêng hoặc nhóm), thành viên và tin nhắn. Service này không phát sự kiện Kafka nên không có bảng outbox.

## 1. Sơ đồ

```mermaid
erDiagram
  conversation_participants {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid conversation_id "→ conversations (không FK)"
    uuid user_id "→ IAM.users"
    timestamptz joined_at
    timestamptz last_read_at "NULL"
  }
  conversations {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    varchar organization_id "→ IAM.organizations"
    enum type "DIRECT/GROUP"
    varchar name "NULL"
    uuid created_by "→ IAM.users"
  }
  messages {
    uuid id PK
    timestamptz created_at
    timestamptz updated_at
    uuid conversation_id "→ conversations (không FK)"
    uuid sender_id "→ IAM.users"
    text body
    timestamptz deleted_at "NULL"
  }
  conversations ||..o{ conversation_participants : "conversation_id"
  conversations ||..o{ messages : "conversation_id"
```

## 2. Ràng buộc nhiều cột và ràng buộc kiểm tra

- `conversation_participants`: `UNIQUE (conversation_id, user_id)`

## 3. Tham chiếu sang service khác (không có khoá ngoại)

| Trỏ tới | Cột |
|---|---|
| `IAM.organizations` | `conversations.organization_id` |
| `IAM.users` | `conversation_participants.user_id`, `conversations.created_by`, `messages.sender_id` |

## 4. Kiểm tra logic

- `UNIQUE (conversation_id, user_id)`: một người chỉ là thành viên một lần trong mỗi cuộc trò chuyện.
- **Nên bổ sung:** `messages.conversation_id` và `conversation_participants.conversation_id` cùng DB với `conversations` nhưng không có khoá ngoại. Hiện chưa có API xoá cuộc trò chuyện nên chưa có dòng mồ côi (kiểm tra: 0); nếu thêm chức năng xoá thì cần khoá ngoại CASCADE.
- Tin nhắn xoá mềm qua `deleted_at`, nên lịch sử trò chuyện vẫn nguyên thứ tự.
