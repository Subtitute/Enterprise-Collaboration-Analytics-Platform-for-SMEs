import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/**
 * 11/12/2026: ca lam viec (vd ca sang 06:00-14:00, ca dem 22:00-06:00). Gio ket thuc <= gio bat dau nghia la ca qua nua
 * dem, tinh sang ngay hom sau. Ca chi dung khi xep cho tung nguoi theo ngay (ShiftAssignment).
 */
@Entity('shifts')
@Index('uq_shift_code', ['organizationId', 'code'], { unique: true })
export class Shift extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ length: 80 })
  name: string;

  /** Ky hieu ngan hien tren bang xep ca, vd "S", "C", "Đ". */
  @Column({ length: 8 })
  code: string;

  @Column({ name: 'start_time', type: 'varchar', length: 5 })
  startTime: string;

  @Column({ name: 'end_time', type: 'varchar', length: 5 })
  endTime: string;

  @Column({ name: 'break_minutes', type: 'int', default: 0 })
  breakMinutes: number;

  @Column({ name: 'late_grace_minutes', type: 'int', default: 0 })
  lateGraceMinutes: number;

  @Column({ name: 'early_leave_grace_minutes', type: 'int', default: 0 })
  earlyLeaveGraceMinutes: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;
}
