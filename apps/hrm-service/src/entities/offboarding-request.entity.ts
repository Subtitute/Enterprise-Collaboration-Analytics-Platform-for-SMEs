import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/**
 * 10/12/2026: quy trinh nghi viec: PENDING (don cho duyet) -> HANDOVER (da duyet, dang ban giao) ->
 * SETTLING (ban giao xong, cho chot luong cuoi) -> COMPLETED. REJECTED/CANCELLED la trang thai dong.
 */
export enum OffboardingStatus {
  PENDING = 'PENDING',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
  HANDOVER = 'HANDOVER',
  SETTLING = 'SETTLING',
  COMPLETED = 'COMPLETED',
}

export interface HandoverItem {
  title: string;
  /** Nguoi nhan ban giao. */
  assigneeId?: string | null;
  done: boolean;
  note?: string | null;
}

@Entity('offboarding_requests')
export class OffboardingRequest extends AppBaseEntity {
  @Index()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Nguoi lap don - chinh nhan vien, hoac nhan su lap thay. */
  @Column({ name: 'requested_by', type: 'uuid' })
  requestedBy: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ name: 'requested_last_day', type: 'date' })
  requestedLastDay: string;

  /** Ngay lam viec cuoi duoc chot khi duyet. */
  @Column({ name: 'last_working_date', type: 'date', nullable: true })
  lastWorkingDate?: string | null;

  @Column({ type: 'enum', enum: OffboardingStatus, default: OffboardingStatus.PENDING })
  status: OffboardingStatus;

  @Column({ name: 'approver_id', type: 'uuid', nullable: true })
  approverId?: string | null;

  @Column({ name: 'decision_note', type: 'text', nullable: true })
  decisionNote?: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt?: Date | null;

  @Column({ name: 'handover_items', type: 'jsonb', default: () => `'[]'` })
  handoverItems: HandoverItem[];

  @Column({ name: 'handover_completed_at', type: 'timestamptz', nullable: true })
  handoverCompletedAt?: Date | null;

  @Column({ name: 'severance_amount', type: 'double precision', nullable: true })
  severanceAmount?: number | null;

  @Column({ name: 'unused_leave_days', type: 'double precision', nullable: true })
  unusedLeaveDays?: number | null;

  @Column({ name: 'unused_leave_amount', type: 'double precision', nullable: true })
  unusedLeaveAmount?: number | null;

  @Column({ name: 'settlement_note', type: 'text', nullable: true })
  settlementNote?: string | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt?: Date | null;

  @Column({ name: 'completed_by', type: 'uuid', nullable: true })
  completedBy?: string | null;
}
