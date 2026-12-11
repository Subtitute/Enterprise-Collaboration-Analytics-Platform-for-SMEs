import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * 10/12/2026: thay khoa `login-attempts:<email>` tren Redis. Dem so lan dang nhap sai theo email trong cua
 * so co dinh; het cua so thi lan sai tiep theo dem lai tu 1 (xem LoginThrottleService).
 */
@Entity('login_attempts')
export class LoginAttempt {
  @PrimaryColumn({ type: 'varchar', length: 320 })
  email: string;

  @Column({ type: 'int' })
  attempts: number;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
