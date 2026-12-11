import { UnauthorizedException } from '@nestjs/common';
import { INTERNAL_SHARED_SECRET_HEADER } from '@app/common-dto';
import { RevokedUser } from '../entities/revoked-user.entity';
import { RevocationService } from './revocation.service';
import { InternalRevokedUsersController } from './internal-revoked-users.controller';

// 10/12/2026: thu hoi tai khoan va dem dang nhap sai chuyen tu Redis sang Postgres cua IAM.
describe('RevocationService', () => {
  function build() {
    const repo = { find: jest.fn().mockResolvedValue([{ userId: 'u1' }]), findOne: jest.fn(), delete: jest.fn() };
    const dataSource = { getRepository: jest.fn(() => repo), query: jest.fn() };
    const configService = { get: jest.fn(() => '15m') };
    const service = new RevocationService(dataSource as never, configService as never);
    const manager = { delete: jest.fn(), upsert: jest.fn() };
    return { service, dataSource, repo, manager };
  }

  it('thu hoi: het han cung luc access token cuoi cung (15 phut), don ban ghi da het han', async () => {
    const { service, manager } = build();
    const before = Date.now();
    await service.revokeUsers(manager as never, ['u1', 'u2']);

    expect(manager.delete).toHaveBeenCalledWith(RevokedUser, expect.anything());
    const [entity, rows, conflict] = manager.upsert.mock.calls[0];
    expect(entity).toBe(RevokedUser);
    expect(conflict).toEqual(['userId']);
    expect(rows.map((row: { userId: string }) => row.userId)).toEqual(['u1', 'u2']);
    const ttl = rows[0].expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThanOrEqual(15 * 60_000);
    expect(ttl).toBeLessThan(15 * 60_000 + 5_000);
  });

  it('danh sach rong -> khong ghi gi', async () => {
    const { service, manager } = build();
    await service.revokeUsers(manager as never, []);
    await service.restoreUsers(manager as never, []);
    expect(manager.upsert).not.toHaveBeenCalled();
    expect(manager.delete).not.toHaveBeenCalled();
  });

  it('dem dang nhap sai: 1 cau UPSERT nguyen tu, tra ve so lan hien tai', async () => {
    const { service, dataSource } = build();
    dataSource.query.mockResolvedValue([{ attempts: 3 }]);
    await expect(service.recordFailedLogin('a@x.vn', 900)).resolves.toBe(3);
    expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT (email)'), ['a@x.vn', 900]);
  });

  it('endpoint noi bo: sai bi mat -> 401; dung bi mat -> danh sach', async () => {
    const { service } = build();
    const controller = new InternalRevokedUsersController(service);
    process.env.INTERNAL_SHARED_SECRET = 'test-secret';
    await expect(controller.list('wrong')).rejects.toThrow(UnauthorizedException);
    await expect(controller.list('test-secret')).resolves.toEqual({ userIds: ['u1'] });
    expect(INTERNAL_SHARED_SECRET_HEADER).toBe('x-internal-secret');
    delete process.env.INTERNAL_SHARED_SECRET;
  });
});
