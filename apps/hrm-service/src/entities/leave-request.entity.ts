import { Column, Entity, Index } from 'typeorm';
import { LeaveRequestStatus, LeaveType } from '@app/common-dto';
import { AppBaseEntity } from '../common/base.entity';

/** Yeu cau nghi phep - Technical_Spec.md muc 17, Wireframe.md muc 13. */
@Entity('leave_requests')
export class LeaveRequest extends AppBaseEntity {
  @Index()
  @Column({ name: 'organization_id' })
  organizationId: string;

  // User song o database rieng cua IAM Service - microservice khong dung FK xuyen service/DB.
  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  // 10/12/2026: nghi nua ngay - ngay dau chi nghi buoi chieu / ngay cuoi chi nghi buoi sang (xem leave-days.util.ts).
  @Column({ name: 'start_afternoon', type: 'boolean', default: false })
  startAfternoon: boolean;

  @Column({ name: 'end_morning', type: 'boolean', default: false })
  endMorning: boolean;

  @Column({ type: 'text' })
  reason: string;

  // 04/11/2026: loai nghi tach khoi tien to `reason`; don cu duoc suy lai luc khoi dong (LeaveTypeBackfillService).
  @Column({ name: 'leave_type', type: 'enum', enum: LeaveType, default: LeaveType.ANNUAL })
  leaveType: LeaveType;

  @Column({ type: 'enum', enum: LeaveRequestStatus, default: LeaveRequestStatus.PENDING })
  status: LeaveRequestStatus;

  @Column({ name: 'approver_id', type: 'uuid', nullable: true })
  approverId?: string | null;

  @Column({ name: 'decision_note', type: 'text', nullable: true })
  decisionNote?: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt?: Date | null;

  // 10/12/2026: thoi diem nguoi nop tu huy (status CANCELLED) - tach rieng de khong ghi de thong tin duyet cu.
  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt?: Date | null;
}
