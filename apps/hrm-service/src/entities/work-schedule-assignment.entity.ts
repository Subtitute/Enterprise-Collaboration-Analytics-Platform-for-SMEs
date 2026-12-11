import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/** 11/12/2026: gan lich lam viec cho 1 phong ban (ap ca phong con chua co lich rieng) hoac 1 nguoi (uu tien hon phong). */
export type ScheduleTargetType = 'DEPARTMENT' | 'USER';

@Entity('work_schedule_assignments')
@Index('uq_schedule_assignment_target', ['organizationId', 'targetType', 'targetId'], { unique: true })
export class WorkScheduleAssignment extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'target_type', type: 'varchar', length: 12 })
  targetType: ScheduleTargetType;

  @Column({ name: 'target_id', type: 'uuid' })
  targetId: string;

  @Column({ name: 'schedule_id', type: 'uuid' })
  scheduleId: string;
}
