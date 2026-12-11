import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import type { BalanceSide } from '../ledger/chart-catalog';

/** 10/12/2026: he thong tai khoan cua 1 to chuc (nap san theo TT133, ke toan sua duoc). */
@Entity('accounts')
@Index(['organizationId', 'code'], { unique: true })
export class Account extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'balance_side', type: 'varchar', length: 10 })
  balanceSide: BalanceSide;

  @Column({ name: 'tracks_partner', default: false })
  tracksPartner: boolean;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  /** Tai khoan nap san tu danh muc chuan - khong xoa duoc, chi ngung dung. */
  @Column({ name: 'is_system', default: false })
  isSystem: boolean;
}
