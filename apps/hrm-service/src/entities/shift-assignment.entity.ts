import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/**
 * 11/12/2026: bang xep ca - 1 dong/nguoi/ngay: co `shiftId` = lam ca do (ngay do thanh ngay phai lam, ke ca cuoi tuan);
 * `shiftId` null = nghi (ngay lam theo lich thanh ngay nghi). Khong co dong = theo lich lam viec cua nguoi do.
 */
@Entity('shift_assignments')
@Index('uq_shift_assignment_day', ['organizationId', 'userId', 'workDate'], { unique: true })
export class ShiftAssignment extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'work_date', type: 'date' })
  workDate: string;

  @Column({ name: 'shift_id', type: 'uuid', nullable: true })
  shiftId: string | null;
}
