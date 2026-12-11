import { INTERNAL_SHARED_SECRET_HEADER } from '@app/common-dto';
import { REVOKED_USERS_PATH, RevokedUsersService } from './revoked-users.service';
import { isValidInternalSecret } from './internal-secret';

describe('RevokedUsersService', () => {
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = realFetch;
  });

  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  const service = () => new RevokedUsersService({ iamUrl: 'http://iam:3001', internalSecret: 's3cret' });

  it('lam moi danh sach tu iam-service kem bi mat noi bo', async () => {
    fetchMock.mockResolvedValue(ok({ userIds: ['u1', 'u2'] }));
    const s = service();
    await s.refresh();
    expect(fetchMock).toHaveBeenCalledWith(
      `http://iam:3001${REVOKED_USERS_PATH}`,
      expect.objectContaining({ headers: { [INTERNAL_SHARED_SECRET_HEADER]: 's3cret' } }),
    );
    expect(s.isRevoked('u1')).toBe(true);
    expect(s.isRevoked('u3')).toBe(false);
  });

  it('IAM loi hoac tra sai dinh dang -> giu danh sach cu', async () => {
    fetchMock.mockResolvedValueOnce(ok({ userIds: ['u1'] }));
    const s = service();
    await s.refresh();
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await s.refresh();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    await s.refresh();
    fetchMock.mockResolvedValueOnce(ok({ wrong: true }));
    await s.refresh();
    expect(s.isRevoked('u1')).toBe(true);
  });

  it('tai khoan duoc kich hoat lai -> lan lam moi sau khong con trong danh sach', async () => {
    fetchMock.mockResolvedValueOnce(ok({ userIds: ['u1'] })).mockResolvedValueOnce(ok({ userIds: [] }));
    const s = service();
    await s.refresh();
    await s.refresh();
    expect(s.isRevoked('u1')).toBe(false);
  });

  it('isValidInternalSecret so khop chinh xac', () => {
    expect(isValidInternalSecret('abc', 'abc')).toBe(true);
    expect(isValidInternalSecret('abd', 'abc')).toBe(false);
    expect(isValidInternalSecret('ab', 'abc')).toBe(false);
    expect(isValidInternalSecret(undefined, 'abc')).toBe(false);
  });
});
