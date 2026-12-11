import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

/**
 * 10/12/2026: chuyen tu MongoDB (collection `notifications`) sang PostgreSQL - he thong chi con 1 loai CSDL.
 * Giu dung cac truong client dang doc (id, type, title, message, payload, isRead, createdAt).
 * Idempotent theo (eventId, userId): 1 su kien fan-out cho nhieu nguoi nhan, moi nguoi 1 dong.
 */
@Entity('notifications')
@Unique('uq_notifications_event_user', ['eventId', 'userId'])
@Index('idx_notifications_inbox', ['organizationId', 'userId', 'isRead', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'event_id', type: 'varchar', length: 64 })
  eventId: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 100 })
  type: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  payload: Record<string, unknown>;

  @Column({ name: 'is_read', default: false })
  isRead: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
