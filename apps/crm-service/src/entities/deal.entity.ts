import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { DealStage } from '@app/common-dto';
import { AppBaseEntity } from '../common/base.entity';
import { numericTransformer } from '../common/numeric.transformer';
import { Customer } from './customer.entity';
import { PipelineStage } from './pipeline-stage.entity';

/** Co hoi ban hang (deal pipeline, Kanban) - Technical_Spec.md muc 16, Wireframe.md muc 12. */
@Entity('deals')
export class Deal extends AppBaseEntity {
  @Index()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Index()
  @Column({ name: 'customer_id' })
  customerId: string;

  @ManyToOne(() => Customer, (customer) => customer.deals, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @Column()
  title: string;

  // 22/08/2026: transformer - Postgres `numeric` ve dang string qua driver `pg`, thieu transformer
  // khien GET /deals tra ve value la string, sai hop dong kieu voi DTO/FE (Deal.value: number).
  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numericTransformer })
  value: number;

  // 10/12/2026: gia tri cu, nay la "ket qua" (WON/LOST khi chot) - giai doan that la `stageId` (quy trinh tu cau hinh).
  @Column({ type: 'enum', enum: DealStage, default: DealStage.NEW })
  stage: DealStage;

  // 10/12/2026: quy trinh va giai doan tu cau hinh; null = deal cu chua gan (PipelinesService.ensureDefault gan).
  @Index()
  @Column({ name: 'pipeline_id', type: 'uuid', nullable: true })
  pipelineId: string | null;

  @Index()
  @Column({ name: 'stage_id', type: 'uuid', nullable: true })
  stageId: string | null;

  @ManyToOne(() => PipelineStage, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'stage_id' })
  pipelineStage?: PipelineStage | null;

  @Column({ name: 'expected_close_date', type: 'timestamptz', nullable: true })
  expectedCloseDate?: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt?: Date | null;

  // User song o database rieng cua IAM Service - microservice khong dung FK xuyen service/DB.
  @Column({ name: 'owner_user_id', type: 'uuid' })
  ownerUserId: string;
}
