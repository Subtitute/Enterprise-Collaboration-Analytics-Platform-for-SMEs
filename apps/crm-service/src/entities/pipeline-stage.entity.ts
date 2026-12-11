import { Column, Entity, Index } from 'typeorm';
import { DealStage } from '@app/common-dto';
import { AppBaseEntity } from '../common/base.entity';

/** 10/12/2026: loai giai doan - dang theo (OPEN) hoac ket thuc (WON thang, LOST thua). */
export type PipelineStageKind = 'OPEN' | 'WON' | 'LOST';

/**
 * 10/12/2026: giai doan cua 1 quy trinh ban hang. Moi quy trinh co dung 1 giai doan WON va 1 LOST (ke toan va ty le
 * chot dua vao day) va it nhat 1 giai doan OPEN. `probability` (0-100) dung du bao doanh thu theo pipeline.
 * `legacyStage` noi giai doan voi gia tri DealStage cu (quy trinh mac dinh) de API/su kien cu van dung.
 */
@Entity('pipeline_stages')
@Index('idx_pipeline_stages_pipeline', ['pipelineId', 'sortOrder'])
export class PipelineStage extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'pipeline_id', type: 'uuid' })
  pipelineId: string;

  @Column({ length: 80 })
  name: string;

  @Column({ type: 'varchar', length: 8, default: 'OPEN' })
  kind: PipelineStageKind;

  @Column({ type: 'int', default: 0 })
  probability: number;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'legacy_stage', type: 'varchar', length: 20, nullable: true })
  legacyStage: DealStage | null;
}
