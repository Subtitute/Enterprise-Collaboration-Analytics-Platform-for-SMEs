import { Account } from '../entities/account.entity';
import { Invoice } from '../entities/invoice.entity';
import { Voucher } from '../entities/voucher.entity';
import { VoucherLine } from '../entities/voucher-line.entity';
import { ORG, fakeManager } from '../testing/fakes';
import { AccountingTrashHandlers } from './accounting-trash';

// 11/12/2026: kiem thu khoi phuc tu thung rac cua ke toan.

type Restore = (manager: unknown, item: Record<string, unknown>) => Promise<void>;

function handlers() {
  const registered = new Map<string, Restore>();
  const trashService = { register: jest.fn((type: string, h: { restore: Restore }) => registered.set(type, h.restore)) };
  new AccountingTrashHandlers(trashService as never).onModuleInit();
  return {
    types: () => [...registered.keys()],
    restore: (type: string, manager: unknown, item: Record<string, unknown>) => {
      const fn = registered.get(type);
      if (!fn) throw new Error(`chua dang ky ${type}`);
      return fn(manager, item);
    },
  };
}

describe('AccountingTrashHandlers', () => {
  it('dang ky du 4 loai', () => {
    expect(handlers().types()).toEqual(['voucher', 'voucher_dismissed', 'invoice', 'account']);
  });

  it('chung tu nhap tay khoi phuc kem dong dinh khoan', async () => {
    const manager = fakeManager();
    await handlers().restore('voucher', manager, { snapshot: { voucher: { id: 'v-1' }, lines: [{ id: 'l-1' }] } });
    expect(manager.insert).toHaveBeenCalledWith(Voucher, [{ id: 'v-1' }]);
    expect(manager.insert).toHaveBeenCalledWith(VoucherLine, [{ id: 'l-1' }]);
  });

  it('chung tu tu sinh da bo tro lai nhap', async () => {
    const manager = fakeManager();
    await handlers().restore('voucher_dismissed', manager, { entityId: 'v-2', organizationId: ORG });
    expect(manager.update).toHaveBeenCalledWith(Voucher, { id: 'v-2', organizationId: ORG, status: 'DISMISSED' }, { status: 'DRAFT' });
  });

  it('hoa don va tai khoan khoi phuc nguyen ban ghi', async () => {
    const manager = fakeManager();
    const registered = handlers();
    await registered.restore('invoice', manager, { snapshot: { invoice: { id: 'i-1' } } });
    await registered.restore('account', manager, { snapshot: { account: { id: 'a-1' } } });
    expect(manager.insert).toHaveBeenCalledWith(Invoice, [{ id: 'i-1' }]);
    expect(manager.insert).toHaveBeenCalledWith(Account, [{ id: 'a-1' }]);
  });
});
