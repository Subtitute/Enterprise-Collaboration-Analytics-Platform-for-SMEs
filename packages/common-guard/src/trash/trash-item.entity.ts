import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** 10/12/2026: trang thai muc trong thung rac - giu lai sau khi khoi phuc/xoa han de lam nhat ky xoa. */
export type TrashStatus = 'IN_TRASH' | 'RESTORED' | 'PURGED';

/**
 * 10/12/2026: thung rac + nhat ky xoa, moi service 1 bang trong database cua chinh no. Xoa = chup du lieu (kem du lieu
 * con) vao `snapshot` roi xoa that; khoi phuc = ghi lai dung ban chup (giu nguyen id). Het han thi xoa han (snapshot
 * bi bo, dong van giu de tra cuu ai xoa gi, luc nao).
 */
@Entity('trash_items')
@Index('idx_trash_items_org_status', ['organizationId', 'status', 'deletedAt'])
export class TrashItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'entity_type', length: 40 })
  entityType: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'jsonb', nullable: true })
  snapshot: Record<string, unknown> | null;

  @Column({ name: 'deleted_by', type: 'uuid', nullable: true })
  deletedBy: string | null;

  @CreateDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date;

  @Column({ name: 'purge_after', type: 'timestamptz' })
  purgeAfter: Date;

  @Column({ type: 'varchar', length: 12, default: 'IN_TRASH' })
  status: TrashStatus;

  @Column({ name: 'restored_by', type: 'uuid', nullable: true })
  restoredBy: string | null;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt: Date | null;
}
