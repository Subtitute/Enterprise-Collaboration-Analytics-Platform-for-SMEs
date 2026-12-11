import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, In, LessThanOrEqual, MoreThan } from 'typeorm';
import { RevokedUser } from '../entities/revoked-user.entity';
import { LoginAttempt } from '../entities/login-attempt.entity';
import { parseDurationMs } from '../common/duration.util';

/**
 * 10/12/2026: bo Redis - thu hoi tai khoan va dem dang nhap sai luu trong Postgres cua IAM.
 *
 * - Thu hoi ghi chung giao dich voi thao tac goc (vo hieu hoa, xoa, khoa to chuc) nen khong con truong hop
 *   "DB da doi nhung ghi blacklist that bai" nhu khi dung Redis.
 * - Dem dang nhap sai dung 1 cau lenh UPSERT nguyen tu (thay Lua script INCR + EXPIRE).
 */
@Injectable()
export class RevocationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  /** Thoi han access token - thu hoi chi can song toi khi token cuoi cung cap truoc do het han. */
  private accessTokenTtlMs(): number {
    return parseDurationMs(this.configService.get<string>('jwt.accessExpiresIn') ?? '15m');
  }

  async revokeUsers(manager: EntityManager, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    const expiresAt = new Date(Date.now() + this.accessTokenTtlMs());
    // Don ban ghi da het han ngay luc ghi - bang luon nho, khong can job rieng.
    await manager.delete(RevokedUser, { expiresAt: LessThanOrEqual(new Date()) });
    await manager.upsert(
      RevokedUser,
      userIds.map((userId) => ({ userId, expiresAt })),
      ['userId'],
    );
  }

  async restoreUsers(manager: EntityManager, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    await manager.delete(RevokedUser, { userId: In(userIds) });
  }

  async listRevokedUserIds(): Promise<string[]> {
    const rows = await this.dataSource
      .getRepository(RevokedUser)
      .find({ select: { userId: true }, where: { expiresAt: MoreThan(new Date()) } });
    return rows.map((row) => row.userId);
  }

  async failedLoginAttempts(email: string): Promise<number> {
    const row = await this.dataSource
      .getRepository(LoginAttempt)
      .findOne({ where: { email, expiresAt: MoreThan(new Date()) } });
    return row?.attempts ?? 0;
  }

  /** Tang bo dem trong cua so `windowSeconds`; cua so cu da het thi bat dau lai tu 1. Tra ve so lan hien tai. */
  async recordFailedLogin(email: string, windowSeconds: number): Promise<number> {
    const rows: Array<{ attempts: number }> = await this.dataSource.query(
      `INSERT INTO login_attempts (email, attempts, expires_at)
       VALUES ($1, 1, now() + make_interval(secs => $2))
       ON CONFLICT (email) DO UPDATE SET
         attempts = CASE WHEN login_attempts.expires_at <= now() THEN 1 ELSE login_attempts.attempts + 1 END,
         expires_at = CASE WHEN login_attempts.expires_at <= now() THEN EXCLUDED.expires_at ELSE login_attempts.expires_at END
       RETURNING attempts`,
      [email, windowSeconds],
    );
    return Number(rows[0]?.attempts ?? 0);
  }

  async resetFailedLogins(email: string): Promise<void> {
    await this.dataSource.getRepository(LoginAttempt).delete({ email });
  }
}
