import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

const logger = new Logger('SchemaBootstrap');

/**
 * 28/07/2026: DDL idempotent "tu cham" (self-heal) schema TimescaleDB cho tinh nang KPI theo
 * phong ban (dim_user + fact_task_events.assignee_id) - duoc goi tu app.module.ts
 * (`dataSourceFactory` cua TypeOrmModule.forRootAsync) NGAY SAU KHI DataSource ket noi thanh
 * cong, TRUOC KHI DataSource duoc tra ve cho Nest DI container.
 *
 * VI SAO CAN CA NOI NAY LAN infra/timescale-init/001-init.sql CUNG CHUA 1 DDL:
 *  - infra/timescale-init/001-init.sql CHI duoc TimescaleDB image tu dong chay 1 LAN DUY NHAT
 *    (co che docker-entrypoint-initdb.d) khi container khoi tao TREN 1 VOLUME HOAN TOAN MOI - noi
 *    do CHI phuc vu fresh-install/tai lieu hoa schema, KHONG bao gio tu chay lai tren volume da
 *    co du lieu.
 *  - Moi truong dev/staging cua do an nay da co TimescaleDB dang chay san VOI DU LIEU (volume
 *    KHONG con "moi" nen sua 001-init.sql khong tu dong ap dung) - can 1 buoc DDL THEM chay
 *    ngay trong code ung dung, dung CREATE TABLE/INDEX IF NOT EXISTS va ALTER TABLE ADD COLUMN
 *    IF NOT EXISTS (Postgres ho tro ca 2, an toan goi lai nhieu lan/idempotent) de database dang
 *    chay "bat kip" schema moi ngay lan restart tiep theo MA KHONG can 1 buoc migration thu cong
 *    (do an nay khong co migration runner that - xem ghi chu app.module.ts).
 *
 * Sua doi schema o day PHAI dong bo voi infra/timescale-init/001-init.sql (giu 2 noi cung 1 DDL).
 *
 * dim_user la bang lookup THUAN (user_id -> phong ban HIEN TAI), KHONG phai hypertable - KHONG
 * goi create_hypertable() cho bang nay vi no khong co chieu thoi gian (time dimension).
 *
 * 26/08/2026 (fix audit - Minor/Major, dim_user upsert khong co "guard" chong event den SAI THU
 * TU): bo sung cot `last_event_at` (luu event.occurredAt cua lan upsert GAN NHAT ap dung THANH
 * CONG - khac `updated_at` van la thoi diem ghi theo dong ho he thong) - xem ghi chu chi tiet tai
 * FactWriterService.upsertUserDepartment() (fact-writer.service.ts). Dung ALTER TABLE ADD COLUMN
 * IF NOT EXISTS (khong phai CREATE TABLE lai) vi dim_user co the DA TON TAI tu truoc ban fix nay
 * tren moi truong dev/staging dang chay - dong bo voi cach fact_task_events.assignee_id da duoc
 * them ben duoi.
 */
export async function bootstrapDepartmentKpiSchema(dataSource: DataSource): Promise<void> {
  await dataSource.query(`
    CREATE TABLE IF NOT EXISTS dim_user (
      user_id          UUID             PRIMARY KEY,
      organization_id  UUID             NOT NULL,
      department_id    UUID,
      updated_at       TIMESTAMPTZ      NOT NULL DEFAULT now()
    )
  `);
  await dataSource.query(`
    CREATE INDEX IF NOT EXISTS idx_dim_user_org ON dim_user (organization_id)
  `);
  // 26/08/2026: xem ghi chu Fix ordering o tren - dung NULLABLE (khong DEFAULT now()) vi cac hang
  // dim_user DA TON TAI truoc ban fix nay chua tung co 1 event.occurredAt nao duoc ghi nhan; NULL
  // duoc upsertUserDepartment() coi la "chua co moc so sanh" nen event tiep theo bat ky LUON duoc
  // ap dung (tuong duong hanh vi last-write-wins CU cho toi khi co it nhat 1 lan ghi MOI).
  await dataSource.query(`
    ALTER TABLE dim_user ADD COLUMN IF NOT EXISTS last_event_at TIMESTAMPTZ
  `);
  await dataSource.query(`
    ALTER TABLE fact_task_events ADD COLUMN IF NOT EXISTS assignee_id UUID
  `);
  // 24/09/2026: due_date - dong bo voi infra/timescale-init/001-init.sql (xem ghi chu tai do).
  await dataSource.query(`
    ALTER TABLE fact_task_events ADD COLUMN IF NOT EXISTS due_date TIMESTAMPTZ
  `);
  // 23/09/2026: dim_department_manager - bang lookup THUAN (department_id -> nguoi phu trach
  // HIEN TAI), cung mau voi dim_user o tren (last_event_at de chong event den sai thu tu - xem
  // FactWriterService.upsertDepartmentManager()). Phuc vu scoping "Manager chi thay Hoat dong gan
  // day cua phong ban minh phu trach" (AnalyticsService.getRecentActivity()).
  await dataSource.query(`
    CREATE TABLE IF NOT EXISTS dim_department_manager (
      department_id    UUID             PRIMARY KEY,
      organization_id  UUID             NOT NULL,
      manager_id       UUID,
      updated_at       TIMESTAMPTZ      NOT NULL DEFAULT now(),
      last_event_at    TIMESTAMPTZ
    )
  `);
  await dataSource.query(`
    CREATE INDEX IF NOT EXISTS idx_dim_department_manager_org_manager ON dim_department_manager (organization_id, manager_id)
  `);
  logger.log(
    'Da kiem tra/tao xong schema KPI theo phong ban (dim_user + dim_user.last_event_at, fact_task_events.assignee_id/due_date, dim_department_manager).',
  );
}

/**
 * 15/10/2026: tu cham (self-heal) hypertable fact_product_sales (Inventory Service - Danh muc san
 * pham + Kho, Technical_Spec.md muc 22) tren moi truong dev/staging DANG CHAY SAN (volume KHONG
 * con "moi" nen infra/timescale-init/001-init.sql khong tu chay lai - xem ghi chu dau file nay va
 * tai 001-init.sql, DDL PHAI giu dong bo giua 2 noi).
 *
 * KHONG tu tao continuous aggregate `daily_product_sales_summary` o day - mirror dung gioi han da
 * ghi nhan tu truoc cho daily_task_summary/weekly_project_progress/daily_document_activity (xem
 * chu thich tai 001-init.sql): materialized view CHI duoc tao qua script fresh-install, moi truong
 * dang chay san can DROP + tao lai thu cong (khong co migration runner that su trong du an nay).
 */
export async function bootstrapProductSalesSchema(dataSource: DataSource): Promise<void> {
  await dataSource.query(`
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
    )
  `);
  await dataSource.query(`
    SELECT create_hypertable('fact_product_sales', by_range('time'), if_not_exists => TRUE)
  `);
  await dataSource.query(`
    CREATE INDEX IF NOT EXISTS idx_fact_product_sales_org ON fact_product_sales (organization_id, time DESC)
  `);
  await dataSource.query(`
    CREATE INDEX IF NOT EXISTS idx_fact_product_sales_product ON fact_product_sales (product_id, time DESC)
  `);
  await dataSource.query(`
    CREATE INDEX IF NOT EXISTS idx_fact_product_sales_category ON fact_product_sales (category_id, time DESC)
  `);
  logger.log('Da kiem tra/tao xong hypertable fact_product_sales (Inventory Service).');
}

/**
 * 24/10/2026: bang cua Chat bot noi bo (Technical_Spec.md muc 23, xem chatbot/) - bang THUONG (KHONG
 * phai hypertable: du lieu hoi thoai khong phai chuoi su kien phan tich theo thoi gian). Dat trong
 * TimescaleDB san co cua analytics-service thay vi 1 Postgres/container moi (tai nguyen Docker han
 * che). Hoi thoai la CA NHAN (organization_id + user_id) - moi truy van o ChatbotService deu loc
 * theo CA 2 cot. chatbot_daily_usage: bo dem so cau hoi/ngay (GMT+7) cho tran han ngach.
 *
 * DDL PHAI giu dong bo voi infra/timescale-init/001-init.sql (xem ghi chu dau file nay).
 */
export async function bootstrapChatbotSchema(dataSource: DataSource): Promise<void> {
  await dataSource.query(`
    CREATE TABLE IF NOT EXISTS chatbot_conversations (
      id               UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id  UUID             NOT NULL,
      user_id          UUID             NOT NULL,
      title            TEXT,
      created_at       TIMESTAMPTZ      NOT NULL DEFAULT now(),
      updated_at       TIMESTAMPTZ      NOT NULL DEFAULT now()
    )
  `);
  await dataSource.query(`
    CREATE INDEX IF NOT EXISTS idx_chatbot_conversations_owner ON chatbot_conversations (organization_id, user_id, updated_at DESC)
  `);
  await dataSource.query(`
    CREATE TABLE IF NOT EXISTS chatbot_messages (
      id               UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id  UUID             NOT NULL REFERENCES chatbot_conversations(id) ON DELETE CASCADE,
      role             TEXT             NOT NULL CHECK (role IN ('user', 'assistant')),
      content          TEXT             NOT NULL,
      tool_calls       JSONB,
      citations        JSONB,
      created_at       TIMESTAMPTZ      NOT NULL DEFAULT now()
    )
  `);
  await dataSource.query(`
    CREATE INDEX IF NOT EXISTS idx_chatbot_messages_conversation ON chatbot_messages (conversation_id, created_at)
  `);
  await dataSource.query(`
    CREATE TABLE IF NOT EXISTS chatbot_daily_usage (
      user_id          UUID             NOT NULL,
      usage_date       DATE             NOT NULL,
      organization_id  UUID             NOT NULL,
      question_count   INT              NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, usage_date)
    )
  `);
  logger.log('Da kiem tra/tao xong bang Chat bot noi bo (chatbot_conversations, chatbot_messages, chatbot_daily_usage).');
}

/**
 * 11/12/2026: phan tich nen (live-analysis/). analysis_snapshots: ban nhan xet moi nhat theo pham vi ('org' hoac id
 * phong ban), last_viewed_at de chi lam moi pham vi con duoc xem. ml_predictions: ket qua du bao moi nhat ml-service
 * phat qua ml.events. Bang thuong (khong phai hypertable). DDL PHAI giu dong bo voi infra/timescale-init/001-init.sql.
 */
export async function bootstrapLiveAnalysisSchema(dataSource: DataSource): Promise<void> {
  await dataSource.query(`
    CREATE TABLE IF NOT EXISTS analysis_snapshots (
      organization_id  UUID             NOT NULL,
      scope_key        TEXT             NOT NULL,
      payload          JSONB            NOT NULL,
      generated_at     TIMESTAMPTZ      NOT NULL,
      last_viewed_at   TIMESTAMPTZ      NOT NULL DEFAULT now(),
      PRIMARY KEY (organization_id, scope_key)
    )
  `);
  await dataSource.query(`
    CREATE TABLE IF NOT EXISTS ml_predictions (
      organization_id  UUID             PRIMARY KEY,
      payload          JSONB            NOT NULL,
      generated_at     TIMESTAMPTZ      NOT NULL
    )
  `);
  logger.log('Da kiem tra/tao xong bang phan tich nen (analysis_snapshots, ml_predictions).');
}

/** 29/11/2026: 4 continuous aggregate tao trong infra/timescale-init/001-init.sql. */
export const CONTINUOUS_AGGREGATES = [
  'daily_task_summary',
  'weekly_project_progress',
  'daily_document_activity',
  'daily_product_sales_summary',
] as const;

/**
 * 29/11/2026: lam moi TOAN BO lich su cua 4 continuous aggregate moi lan khoi dong. Chinh sach trong 001-init.sql chi
 * lam moi cua so [now - 3 ngay (3 tuan voi weekly), now - 1 gio] moi gio, nen ngay nao roi vao luc stack tat qua 3
 * ngay, va su kien ghi lui ngay (giao dich mua co purchasedAt trong qua khu, du lieu seed), KHONG BAO GIO duoc tong
 * hop. Do thuc te 29/11/2026: daily_product_sales_summary thieu 26/52 giao dich, daily_document_activity thieu ngay
 * 04/11. refresh_continuous_aggregate() chi tinh vung chua tong hop/bi danh dau thay doi nen goi lai van nhanh.
 * Moi aggregate loi rieng thi chi canh bao, khong chan khoi dong. Han che con lai: giao dich nhap lui qua 3 ngay luc
 * service dang chay chi duoc tong hop o lan khoi dong sau. Khong chay trong transaction (TimescaleDB khong cho phep).
 */
export async function refreshContinuousAggregates(dataSource: DataSource): Promise<void> {
  let refreshed = 0;
  for (const view of CONTINUOUS_AGGREGATES) {
    try {
      await dataSource.query(`CALL refresh_continuous_aggregate($1, NULL, now() - INTERVAL '1 hour')`, [view]);
      refreshed += 1;
    } catch (error) {
      logger.warn(`Khong lam moi duoc continuous aggregate ${view}: ${(error as Error).message}`);
    }
  }
  logger.log(`Da lam moi ${refreshed}/${CONTINUOUS_AGGREGATES.length} continuous aggregate (toan bo lich su toi 1 gio truoc).`);
}
