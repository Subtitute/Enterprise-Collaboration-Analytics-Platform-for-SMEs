import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FiscalPeriod } from '../entities/fiscal-period.entity';
import { LedgerEntry } from '../entities/ledger-entry.entity';
import { AccountingSettings } from '../entities/accounting-settings.entity';
import { ChartService } from '../chart/chart.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { ORG, USER, QueryRoutes, defaultSettings, fakeDataSource, fakeManager, fakeRepo, tt133Chart } from '../testing/fakes';
import { PeriodsService, lastDayOf } from './periods.service';

// 11/12/2026: kiem thu ky ke toan - khoa so lan luot kem ket chuyen, mo lai ky, so du dau ky.

const movements = [
  { account_code: '5111', debit: '0', credit: '1000' },
  { account_code: '6422', debit: '300', credit: '0' },
];

function setup(routes: QueryRoutes = []) {
  const manager = fakeManager([
    ...routes,
    ['COUNT(*) FILTER', [{ month: '2026-11', posted: '3', drafts: '1' }]],
    ['COUNT(*) AS n', [{ n: '0' }]],
    ['GROUP BY account_code', movements],
  ]);
  const periodRepo = fakeRepo({ find: jest.fn(async () => [{ month: '2026-10', status: 'CLOSED', closedAt: new Date(0), closingVoucherId: 'v-10' }]) });
  const entryRepo = fakeRepo({ find: jest.fn(async () => [{ accountCode: '1111', partnerId: null, debit: 500, credit: 0 }]) });
  const ds = fakeDataSource(manager, { FiscalPeriod: periodRepo, LedgerEntry: entryRepo });
  const chartService = { getSettings: jest.fn(async () => defaultSettings({ openingDate: '2026-01-01' })), chartIndex: jest.fn(async () => tt133Chart()) };
  const vouchersService = { createSystemVoucher: jest.fn(async () => ({ id: 'v-kc' })), voidInTx: jest.fn(async () => undefined) };
  const service = new PeriodsService(ds as unknown as DataSource, chartService as unknown as ChartService, vouchersService as unknown as VouchersService);
  return { manager, service, vouchersService };
}

describe('lastDayOf', () => {
  it.each([
    ['2026-02', '2026-02-28'],
    ['2028-02', '2028-02-29'],
    ['2026-12', '2026-12-31'],
  ])('%s -> %s', (month, day) => expect(lastDayOf(month)).toBe(day));
});

describe('PeriodsService', () => {
  it('list gop thang co chung tu va thang da khoa, moi nhat truoc', async () => {
    const { service } = setup();
    await expect(service.list(ORG)).resolves.toEqual([
      { month: '2026-11', status: 'OPEN', closedAt: null, closingVoucherId: null, posted: 3, drafts: 1 },
      { month: '2026-10', status: 'CLOSED', closedAt: new Date(0), closingVoucherId: 'v-10', posted: 0, drafts: 0 },
    ]);
  });

  describe('close', () => {
    it('ket chuyen 5xx/6xx ve 911 va lai ve 4212', async () => {
      const { manager, service, vouchersService } = setup();
      await service.close(ORG, '2026-11', USER);
      const input = (vouchersService.createSystemVoucher.mock.calls[0] as unknown[])[2] as { lines: Array<{ debitAccount: string; creditAccount: string; amount: number }>; date: string };
      expect(input.date).toBe('2026-11-30');
      expect(input.lines).toEqual(expect.arrayContaining([
        expect.objectContaining({ debitAccount: '5111', creditAccount: '911', amount: 1000 }),
        expect.objectContaining({ debitAccount: '911', creditAccount: '6422', amount: 300 }),
        expect.objectContaining({ debitAccount: '911', creditAccount: '4212', amount: 700 }),
      ]));
      expect(manager.save).toHaveBeenCalledWith(FiscalPeriod, expect.objectContaining({ month: '2026-11', status: 'CLOSED', closingVoucherId: 'v-kc' }));
    });

    it('thang 1 chuyen loi nhuan nam truoc sang 4211', async () => {
      const { service, vouchersService } = setup([['AS profit', [{ profit: '250' }]]]);
      await service.close(ORG, '2027-01', USER);
      const input = (vouchersService.createSystemVoucher.mock.calls[0] as unknown[])[2] as { lines: unknown[] };
      expect(input.lines).toContainEqual(expect.objectContaining({ debitAccount: '4212', creditAccount: '4211', amount: 250 }));
    });

    it('khong phat sinh thi chi danh dau khoa so', async () => {
      const { manager, service, vouchersService } = setup([['GROUP BY account_code', []]]);
      await service.close(ORG, '2026-12', USER);
      expect(vouchersService.createSystemVoucher).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(FiscalPeriod, expect.objectContaining({ closingVoucherId: null }));
    });

    it('tu choi ky da khoa', async () => {
      const { manager, service } = setup();
      manager.findOne.mockResolvedValue({ status: 'CLOSED' });
      await expect(service.close(ORG, '2026-11', USER)).rejects.toBeInstanceOf(ConflictException);
    });

    it('phai khoa ky truoc do', async () => {
      const { service } = setup([['NOT EXISTS', [{ month: '2026-09' }]]]);
      await expect(service.close(ORG, '2026-11', USER)).rejects.toMatchObject({ response: expect.objectContaining({ errorParams: { month: '2026-09' } }) });
    });

    it('con chung tu nhap thi khong khoa', async () => {
      const { service } = setup([['COUNT(*) AS n', [{ n: '2' }]]]);
      await expect(service.close(ORG, '2026-11', USER)).rejects.toMatchObject({ response: expect.objectContaining({ errorParams: { month: '2026-11', count: 2 } }) });
    });
  });

  describe('reopen', () => {
    it('mo lai ky va huy but toan ket chuyen', async () => {
      const { manager, service, vouchersService } = setup();
      manager.findOne.mockResolvedValue({ status: 'CLOSED', closingVoucherId: 'v-kc' });
      await service.reopen(ORG, '2026-11', USER);
      expect(manager.update).toHaveBeenCalledWith(FiscalPeriod, { organizationId: ORG, month: '2026-11' }, { status: 'OPEN', closingVoucherId: null });
      expect(vouchersService.voidInTx).toHaveBeenCalledWith(manager, ORG, 'v-kc', 'Mở lại kỳ 2026-11', USER, true);
    });

    it('ky khong co but toan ket chuyen', async () => {
      const { manager, service, vouchersService } = setup();
      manager.findOne.mockResolvedValue({ status: 'CLOSED', closingVoucherId: null });
      await service.reopen(ORG, '2026-12', USER);
      expect(vouchersService.voidInTx).not.toHaveBeenCalled();
    });

    it('tu choi ky chua khoa hoac con ky sau dang khoa', async () => {
      const { manager, service } = setup([['ORDER BY month DESC', [{ month: '2026-12' }]]]);
      await expect(service.reopen(ORG, '2026-11', USER)).rejects.toBeInstanceOf(ConflictException);
      manager.findOne.mockResolvedValue({ status: 'CLOSED' });
      await expect(service.reopen(ORG, '2026-11', USER)).rejects.toMatchObject({ response: expect.objectContaining({ errorParams: { month: '2026-12' } }) });
    });
  });

  describe('so du dau ky', () => {
    it('getOpening tra ve ngay va cac dong', async () => {
      const { service } = setup();
      await expect(service.getOpening(ORG)).resolves.toEqual({ date: '2026-01-01', lines: [{ accountCode: '1111', partnerId: null, debit: 500, credit: 0 }] });
    });

    it('setOpening thay toan bo va bo dong bang 0', async () => {
      const { manager, service } = setup();
      manager.count.mockResolvedValue(1);
      await service.setOpening(ORG, {
        date: '2026-01-01',
        lines: [
          { accountCode: '1111', debit: 500 },
          { accountCode: '131', partnerId: 'p-1', debit: 200 },
          { accountCode: '4111', credit: 700 },
          { accountCode: '1121', debit: 0, credit: 0 },
        ],
      } as never);
      expect(manager.delete).toHaveBeenCalledWith(LedgerEntry, { organizationId: ORG, kind: 'OPENING' });
      expect((manager.insert.mock.calls[0] as unknown[])[1]).toHaveLength(3);
      expect(manager.update).toHaveBeenCalledWith(AccountingSettings, { organizationId: ORG }, { openingDate: '2026-01-01' });
    });

    it('xoa het so du dau khi gui danh sach rong', async () => {
      const { manager, service } = setup();
      await service.setOpening(ORG, { date: '2026-01-01', lines: [] } as never);
      expect(manager.insert).not.toHaveBeenCalled();
    });

    it('tu choi khi da co ky khoa so', async () => {
      const { manager, service } = setup();
      manager.exists.mockResolvedValue(true);
      await expect(service.setOpening(ORG, { date: '2026-01-01', lines: [] } as never)).rejects.toBeInstanceOf(ConflictException);
    });

    it('tu choi so du lech va doi tuong ngoai to chuc', async () => {
      const { manager, service } = setup();
      await expect(service.setOpening(ORG, { date: '2026-01-01', lines: [{ accountCode: '1111', debit: 1 }] } as never)).rejects.toBeInstanceOf(BadRequestException);
      manager.count.mockResolvedValue(0);
      const lines = [{ accountCode: '131', partnerId: 'p-9', debit: 5 }, { accountCode: '4111', credit: 5 }];
      await expect(service.setOpening(ORG, { date: '2026-01-01', lines } as never)).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
