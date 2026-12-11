import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/**
 * 10/12/2026: quy trinh ban hang (pipeline) tu cau hinh - moi doanh nghiep co nhieu quy trinh (vd ban le, du an),
 * bat/tat duoc; dung 1 quy trinh mac dinh cho deal tao khong chon quy trinh.
 */
@Entity('sales_pipelines')
@Index('idx_sales_pipelines_org', ['organizationId', 'sortOrder'])
export class SalesPipeline extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'is_default', default: false })
  isDefault: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}
