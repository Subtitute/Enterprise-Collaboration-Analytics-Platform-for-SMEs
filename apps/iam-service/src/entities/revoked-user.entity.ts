import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * 10/12/2026: thay khoa `blacklist:user:<id>` tren Redis. Tai khoan bi vo hieu hoa, bi xoa hoac thuoc to chuc
 * bi khoa duoc ghi vao day TRONG CUNG giao dich voi thao tac goc, het han cung luc access token cuoi cung
 * con hieu luc. Gateway va cac server WebSocket doc qua GET /api/v1/internal/revoked-users.
 * Khong khoa ngoai toi users: tai khoan da xoa van can nam trong danh sach toi khi token het han.
 */
@Entity('revoked_users')
export class RevokedUser {
  @PrimaryColumn('uuid', { name: 'user_id' })
  userId: string;

  @Index()
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
