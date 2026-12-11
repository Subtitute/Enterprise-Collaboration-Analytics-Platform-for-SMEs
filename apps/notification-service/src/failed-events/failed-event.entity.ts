import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { DeadLetterErrorType } from '@app/common-dto';

/**
 * 28/07/2026: ban ghi Dead Letter Queue cho man hinh "Danh sach su kien loi".
 * 10/12/2026: chuyen tu MongoDB (collection `failed_events`) sang PostgreSQL. eventId/organizationId de dang
 * chuoi (khong phai uuid) vi message loi co the chua gia tri bat ky, ke ca null khi khong doc duoc JSON.
 */
@Entity('failed_events')
export class FailedEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'event_id', type: 'varchar', length: 100, nullable: true })
  eventId: string | null;

  @Column({ name: 'event_type', type: 'varchar', length: 100, nullable: true })
  eventType: string | null;

  @Index('idx_failed_events_org')
  @Column({ name: 'organization_id', type: 'varchar', length: 100, nullable: true })
  organizationId: string | null;

  @Column({ name: 'source_service', type: 'varchar', length: 100 })
  sourceService: string;

  @Column({ name: 'source_topic', type: 'varchar', length: 200 })
  sourceTopic: string;

  @Column({ name: 'error_type', type: 'varchar', length: 50 })
  errorType: DeadLetterErrorType;

  @Column({ name: 'error_message', type: 'text' })
  errorMessage: string;

  @Column({ type: 'int' })
  attempts: number;

  @Column({ name: 'raw_payload', type: 'text' })
  rawPayload: string;

  @Index('idx_failed_events_failed_at')
  @Column({ name: 'failed_at', type: 'timestamptz' })
  failedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
