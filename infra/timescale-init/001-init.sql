-- 2026-07-18: Khoi tao schema TimescaleDB cho Analytics Service.
-- Theo Technical_Spec.md muc 3.6 va muc 5 (fact tables + continuous aggregates).
-- Script nay duoc TimescaleDB image tu dong chay 1 lan khi container khoi tao lan dau
-- (co che docker-entrypoint-initdb.d, ke thua tu image postgres).

CREATE EXTENSION IF NOT EXISTS timescaledb;

-- ============================================================
-- Fact table: su kien Task/Project (nguon: project-task.events)
-- ============================================================
CREATE TABLE IF NOT EXISTS fact_task_events (
  time             TIMESTAMPTZ      NOT NULL,
  event_id         UUID             NOT NULL,
  organization_id  UUID             NOT NULL,
  event_type       TEXT             NOT NULL,
  project_id       UUID,
  task_id          UUID,
  from_status      TEXT,
  to_status        TEXT,
  actor_id         UUID,
  -- 28/07/2026: nguoi duoc GAN (assignee) cho task - chi co gia tri o event `task.assigned`
  -- (TaskAssignedPayload.assigneeId), NULL o cac event khac (vd task.created/task.status_changed
  -- khong co truong nay). KHAC voi actor_id (nguoi THUC HIEN hanh dong). Phuc vu KPI theo phong
  -- ban: JOIN voi dim_user ben duoi de biet 1 task duoc gan cho user thuoc phong ban nao.
  assignee_id      UUID,
  -- 24/09/2026: han hoan thanh (Task.dueDate) TAI THOI DIEM TAO task - chi co gia tri o event
  -- `task.created` (TaskCreatedPayload.dueDate), NULL o cac event khac. Phuc vu drill-down "task
  -- qua han" (AnalyticsService.getDrillDown()). GIOI HAN DA BIET: khong cap nhat neu doi han sau
  -- qua PATCH /tasks/:id (PATCH khong phat event rieng cho thay doi field thuong).
  due_date         TIMESTAMPTZ,
  PRIMARY KEY (time, event_id)
);
SELECT create_hypertable('fact_task_events', by_range('time'), if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_fact_task_events_org ON fact_task_events (organization_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_fact_task_events_project ON fact_task_events (project_id, time DESC);

-- ============================================================
-- 28/07/2026: Bang lookup: phong ban HIEN TAI cua tung user (nguon: iam.events, event
-- USER_REGISTERED/USER_DEPARTMENT_CHANGED - xem packages/common-dto/src/events/event-types.ts).
-- KHONG phai hypertable (khong co chieu thoi gian, khong goi create_hypertable) - day la bang
-- "dimension" thuan, chi giu TRANG THAI HIEN TAI (khong phai lich su) nen 1 dong/user, cap nhat
-- bang UPSERT (xem FactWriterService.upsertUserDepartment()). Phuc vu KPI theo phong ban:
-- AnalyticsService.computeSummary()/getTaskStatusBreakdown()/getProjectProgress() JOIN
-- fact_task_events.assignee_id -> dim_user.user_id -> dim_user.department_id.
--
-- QUAN TRONG: script nay CHI chay 1 lan luc container TimescaleDB khoi tao TREN VOLUME MOI (xem
-- ghi chu dau file) nen KHONG tu ap dung cho database dev/staging DANG CHAY san co du lieu.
-- apps/analytics-service/src/database/schema-bootstrap.ts chay LAI dung DDL nay (CREATE TABLE/
-- INDEX IF NOT EXISTS, an toan idempotent) ngay luc ung dung khoi dong de tu "cham" schema nay
-- vao database dang chay ma khong can 1 buoc migration thu cong - giu 2 noi nay LUON dong bo khi
-- sua doi.
-- ============================================================
CREATE TABLE IF NOT EXISTS dim_user (
  user_id          UUID             PRIMARY KEY,
  organization_id  UUID             NOT NULL,
  department_id    UUID,
  updated_at       TIMESTAMPTZ      NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_dim_user_org ON dim_user (organization_id);

-- ============================================================
-- 23/09/2026: Bang lookup: nguoi phu trach HIEN TAI cua tung phong ban (nguon: iam.events, event
-- DEPARTMENT_MANAGER_CHANGED - xem packages/common-dto/src/events/event-types.ts). Phuc vu scoping
-- "Manager chi thay Hoat dong gan day cua phong ban minh phu trach" (AnalyticsService.getRecentActivity()).
-- Giu dong bo voi apps/analytics-service/src/database/schema-bootstrap.ts (xem ghi chu dau file).
-- ============================================================
CREATE TABLE IF NOT EXISTS dim_department_manager (
  department_id    UUID             PRIMARY KEY,
  organization_id  UUID             NOT NULL,
  manager_id       UUID,
  updated_at       TIMESTAMPTZ      NOT NULL DEFAULT now(),
  last_event_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_dim_department_manager_org_manager ON dim_department_manager (organization_id, manager_id);

-- ============================================================
-- Fact table: su kien Document (nguon: document.events)
-- ============================================================
CREATE TABLE IF NOT EXISTS fact_document_events (
  time             TIMESTAMPTZ      NOT NULL,
  event_id         UUID             NOT NULL,
  organization_id  UUID             NOT NULL,
  event_type       TEXT             NOT NULL,
  file_id          UUID,
  folder_id        UUID,
  actor_id         UUID,
  PRIMARY KEY (time, event_id)
);
SELECT create_hypertable('fact_document_events', by_range('time'), if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_fact_document_events_org ON fact_document_events (organization_id, time DESC);

-- ============================================================
-- 15/10/2026: Fact table: giao dich "gan mat hang cho khach hang" (nguon: inventory.events, event
-- customer_purchase.created - xem packages/common-dto/src/events/event-types.ts). NGUON DU LIEU
-- CHINH cho phan tich xu huong thi truong (Technical_Spec.md muc 22): san pham/danh muc ban chay,
-- doanh thu theo thoi gian. unit_price la gia SNAPSHOT tai thoi diem giao dich (khong doi theo gia
-- san pham hien tai), dam bao bao cao lich su luon chinh xac.
--
-- CHI customer_purchase.created duoc ghi vao day - KHONG ghi product.created/product.deleted (khong
-- phu hop schema "fact giao dich", van duoc ghi vao fact_user_activity nhu moi event khac) VA KHONG
-- ghi ca customer_purchase.deleted (xoa 1 giao dich la hoan tac - khong co y nghia "tru di" trong
-- tinh toan xu huong o quy mo do an nay, khac TASK_DELETED/PROJECT_DELETED cua fact_task_events van
-- con hop schema "su kien vong doi thuc the" nen van duoc ghi). Quyet dinh toi gian co chu dich -
-- ClaudeRule.md muc 8.
-- ============================================================
CREATE TABLE IF NOT EXISTS fact_product_sales (
  time             TIMESTAMPTZ      NOT NULL,
  event_id         UUID             NOT NULL,
  organization_id  UUID             NOT NULL,
  event_type       TEXT             NOT NULL,
  purchase_id      UUID,
  product_id       UUID,
  category_id      UUID,
  customer_id      UUID,
  quantity         INT,
  unit_price       NUMERIC(14,2),
  actor_id         UUID,
  PRIMARY KEY (time, event_id)
);
SELECT create_hypertable('fact_product_sales', by_range('time'), if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_fact_product_sales_org ON fact_product_sales (organization_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_fact_product_sales_product ON fact_product_sales (product_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_fact_product_sales_category ON fact_product_sales (category_id, time DESC);

-- ============================================================
-- Fact table: hoat dong nguoi dung tong quat (moi event tu cac topic Consumer dang subscribe -
-- xem KafkaConsumerService.startConsuming(), 15/10/2026 them inventory.events thanh topic thu 4)
-- Phuc vu "Hoat dong gan day (real-time)" tren Dashboard (Wireframe.md muc 3)
-- ============================================================
CREATE TABLE IF NOT EXISTS fact_user_activity (
  time             TIMESTAMPTZ      NOT NULL,
  event_id         UUID             NOT NULL,
  organization_id  UUID             NOT NULL,
  event_type       TEXT             NOT NULL,
  producer         TEXT             NOT NULL,
  actor_id         UUID,
  payload          JSONB,
  PRIMARY KEY (time, event_id)
);
SELECT create_hypertable('fact_user_activity', by_range('time'), if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_fact_user_activity_org ON fact_user_activity (organization_id, time DESC);

-- ============================================================
-- 24/10/2026: Chat bot noi bo (Technical_Spec.md muc 23) - bang THUONG (khong phai hypertable), hoi
-- thoai CA NHAN theo (organization_id, user_id) + bo dem tran cau hoi/ngay. Dong bo voi
-- bootstrapChatbotSchema() trong apps/analytics-service/src/database/schema-bootstrap.ts.
-- ============================================================
CREATE TABLE IF NOT EXISTS chatbot_conversations (
  id               UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  UUID             NOT NULL,
  user_id          UUID             NOT NULL,
  title            TEXT,
  created_at       TIMESTAMPTZ      NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ      NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chatbot_conversations_owner ON chatbot_conversations (organization_id, user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS chatbot_messages (
  id               UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  UUID             NOT NULL REFERENCES chatbot_conversations(id) ON DELETE CASCADE,
  role             TEXT             NOT NULL CHECK (role IN ('user', 'assistant')),
  content          TEXT             NOT NULL,
  tool_calls       JSONB,
  citations        JSONB,
  created_at       TIMESTAMPTZ      NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chatbot_messages_conversation ON chatbot_messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS chatbot_daily_usage (
  user_id          UUID             NOT NULL,
  usage_date       DATE             NOT NULL,
  organization_id  UUID             NOT NULL,
  question_count   INT              NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date)
);

-- 11/12/2026: phan tich nen (live-analysis/) - dong bo voi bootstrapLiveAnalysisSchema() (schema-bootstrap.ts).
CREATE TABLE IF NOT EXISTS analysis_snapshots (
  organization_id  UUID             NOT NULL,
  scope_key        TEXT             NOT NULL,
  payload          JSONB            NOT NULL,
  generated_at     TIMESTAMPTZ      NOT NULL,
  last_viewed_at   TIMESTAMPTZ      NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, scope_key)
);

CREATE TABLE IF NOT EXISTS ml_predictions (
  organization_id  UUID             PRIMARY KEY,
  payload          JSONB            NOT NULL,
  generated_at     TIMESTAMPTZ      NOT NULL
);

-- ============================================================
-- Continuous aggregate: tong hop task theo ngay (daily_task_summary)
-- Theo Technical_Spec.md muc 3.6 va muc 4.4
--
-- 25/08/2026: fix code review Major (phat hien qua dot ra soat toan du an lan 3) - `time_bucket()`
-- KHONG truyen tham so timezone se gop nhom theo NGAY UTC, mau thuan quy uoc GMT+7 xuyen suot du
-- an (vd apps/hrm-service/src/attendance/attendance-date.util.ts, apps/web/src/lib/utils.ts).
-- Hoat dong xay ra 00:00-06:59 gio VN (17:00-23:59 UTC hom truoc) bi gan NHAM sang ngay hom truoc
-- tren bieu do xu huong Dashboard. Tham so timezone thu 3 (ho tro on dinh tu TimescaleDB 2.9+,
-- image dung o day la latest-pg16) buoc bucket gop theo ngay/tuan GMT+7 truoc khi quy doi lai UTC
-- de luu tru. CHI ap dung cho ban cai dat MOI (xem ghi chu dau file - script nay khong tu chay lai
-- tren volume da co du lieu); moi truong dev/staging dang chay san can DROP + tao lai 3
-- materialized view nay thu cong (khong co migration runner - xem schema-bootstrap.ts).
-- ============================================================
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_task_summary
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 day', time, 'Asia/Ho_Chi_Minh')                                             AS bucket,
  organization_id,
  project_id,
  count(*) FILTER (WHERE event_type = 'task.created')                                        AS tasks_created,
  count(*) FILTER (WHERE event_type = 'task.status_changed' AND to_status = 'DONE')           AS tasks_completed,
  count(*) FILTER (WHERE event_type = 'task.assigned')                                        AS tasks_assigned
FROM fact_task_events
GROUP BY bucket, organization_id, project_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy('daily_task_summary',
  start_offset => INTERVAL '3 days',
  end_offset   => INTERVAL '1 hour',
  schedule_interval => INTERVAL '1 hour',
  if_not_exists => TRUE
);

-- ============================================================
-- Continuous aggregate: tien do du an theo tuan (weekly_project_progress)
-- ============================================================
CREATE MATERIALIZED VIEW IF NOT EXISTS weekly_project_progress
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 week', time, 'Asia/Ho_Chi_Minh')                                            AS bucket,
  organization_id,
  project_id,
  count(*) FILTER (WHERE event_type = 'task.created')                                        AS tasks_created,
  count(*) FILTER (WHERE event_type = 'task.status_changed' AND to_status = 'DONE')           AS tasks_completed
FROM fact_task_events
GROUP BY bucket, organization_id, project_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy('weekly_project_progress',
  start_offset => INTERVAL '3 weeks',
  end_offset   => INTERVAL '1 hour',
  schedule_interval => INTERVAL '1 hour',
  if_not_exists => TRUE
);

-- ============================================================
-- Continuous aggregate: hoat dong tai lieu theo ngay (daily_document_activity)
-- ============================================================
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_document_activity
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 day', time, 'Asia/Ho_Chi_Minh')                                             AS bucket,
  organization_id,
  count(*) FILTER (WHERE event_type = 'document.uploaded')                                   AS files_uploaded,
  count(*) FILTER (WHERE event_type = 'document.shared')                                      AS files_shared
FROM fact_document_events
GROUP BY bucket, organization_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy('daily_document_activity',
  start_offset => INTERVAL '3 days',
  end_offset   => INTERVAL '1 hour',
  schedule_interval => INTERVAL '1 hour',
  if_not_exists => TRUE
);

-- ============================================================
-- 15/10/2026: Continuous aggregate: xu huong ban hang theo ngay, gop theo danh muc + san pham
-- (daily_product_sales_summary) - Technical_Spec.md muc 22. revenue = sum(quantity * unit_price),
-- dung gia SNAPSHOT luu san trong fact_product_sales (khong JOIN lai bang products cua Inventory
-- Service - database-per-service, khong co FK xuyen service).
-- ============================================================
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_product_sales_summary
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 day', time, 'Asia/Ho_Chi_Minh')                                             AS bucket,
  organization_id,
  category_id,
  product_id,
  sum(quantity) FILTER (WHERE event_type = 'customer_purchase.created')                       AS units_sold,
  sum(quantity * unit_price) FILTER (WHERE event_type = 'customer_purchase.created')          AS revenue
FROM fact_product_sales
GROUP BY bucket, organization_id, category_id, product_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy('daily_product_sales_summary',
  start_offset => INTERVAL '3 days',
  end_offset   => INTERVAL '1 hour',
  schedule_interval => INTERVAL '1 hour',
  if_not_exists => TRUE
);
