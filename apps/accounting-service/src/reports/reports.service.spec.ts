import { DataSource } from 'typeorm';
import { ChartService } from '../chart/chart.service';
import { ORG, QueryRoutes, fakeDataSource, fakeManager, fakeRepo, tt133Chart } from '../testing/fakes';
import { ReportsService } from './reports.service';

// 11/12/2026: kiem thu so sach va bao cao - nhat ky chung, so cai so du luy ke, can doi phat sinh, cong no, B01/B02.

const factRows = [
  { account_code: '1111', partner_id: null, opening: '1000', debit: '500', credit: '200' },
  { account_code: '131', partner_id: 'p-1', opening: '300', debit: '100', credit: '0' },
  { account_code: '131', partner_id: 'p-2', opening: '-50', debit: '0', credit: '0' },
  { account_code: '131', partner_id: 'p-3', opening: '0', debit: '0', credit: '0' },
  { account_code: '4111', partner_id: null, opening: '-1250', debit: '0', credit: '0' },
  { account_code: '5111', partner_id: null, opening: '0', debit: '0', credit: '600' },
  { account_code: '6422', partner_id: null, opening: '0', debit: '200', credit: '0' },
];

function setup(routes: QueryRoutes = []) {
  const manager = fakeManager([...routes, ['GROUP BY account_code, partner_id', factRows]]);
  const partnerRepo = fakeRepo({ find: jest.fn(async () => [{ id: 'p-1', code: 'KH0002', name: 'An Gia' }, { id: 'p-2', code: 'KH0001', name: 'Bình Minh' }]) });
  const ds = fakeDataSource(manager, { Partner: partnerRepo });
  const chartService = { chartIndex: jest.fn(async () => tt133Chart()) };
  const service = new ReportsService(ds as unknown as DataSource, chartService as unknown as ChartService);
  return { manager, partnerRepo, service };
}

describe('ReportsService', () => {
  it('facts loc theo dau so tai khoan va bo ket chuyen khi can', async () => {
    const { manager, service } = setup();
    const facts = await service.facts(ORG, '2026-11-01', '2026-11-30', true, '131');
    expect(facts[1]).toEqual({ accountCode: '131', partnerId: 'p-1', openingNet: 300, debit: 100, credit: 0 });
    const [sql, params] = manager.query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain(`IN ('NORMAL')`);
    expect(params).toEqual([ORG, '2026-11-01', '2026-11-30', '131%']);
  });

  it('journal phan trang theo dong dinh khoan', async () => {
    const { manager, service } = setup([
      ['COUNT(*) AS total', [{ total: '41' }]],
      ['LIMIT $4 OFFSET $5', [{ voucher_id: 'v-1', date: '2026-11-05', number: 'PT2026-0001', type: 'RECEIPT', description: 'Thu', line_description: null, debit_account: '1111', credit_account: '131', amount: '1000' }]],
    ]);
    const res = await service.journal(ORG, '2026-11-01', '2026-11-30', 3, 20);
    expect(res.data[0]).toMatchObject({ voucherId: 'v-1', debitAccount: '1111', amount: 1000 });
    expect(res.meta.total).toBe(41);
    expect((manager.query.mock.calls[1] as unknown[])[1]).toEqual([ORG, '2026-11-01', '2026-11-30', 20, 40]);
  });

  it('ledger tinh so du luy ke theo doi tuong', async () => {
    const { manager, service } = setup([
      ['AS net FROM ledger_entries', [{ net: '100' }]],
      ['UNION ALL', [
        { voucher_id: 'v-1', date: '2026-11-02', number: 'BH2026-0001', description: 'Bán', counter_account: '5111', partner_id: 'p-1', debit: '500', credit: '0' },
        { voucher_id: 'v-2', date: '2026-11-09', number: 'PT2026-0001', description: 'Thu', counter_account: '1111', partner_id: 'p-1', debit: '0', credit: '450' },
      ]],
    ]);
    const res = await service.ledger(ORG, '131', '2026-11-01', '2026-11-30', 'p-1');
    expect(res).toMatchObject({ openingBalance: 100, totalDebit: 500, totalCredit: 450, closingBalance: 150, partnerId: 'p-1' });
    expect(res.rows.map((r) => r.balance)).toEqual([600, 150]);
    expect((manager.query.mock.calls[1] as unknown[])[0]).toContain('l.debit_partner_id = $5');
  });

  it('ledger khong co phat sinh', async () => {
    const { service } = setup([['AS net FROM ledger_entries', []]]);
    await expect(service.ledger(ORG, '1111', '2026-11-01', '2026-11-30')).resolves.toMatchObject({ openingBalance: 0, rows: [], closingBalance: 0, partnerId: null });
  });

  it('trialBalance can doi', async () => {
    const { service } = setup();
    const res = await service.trialBalance(ORG, '2026-11-01', '2026-11-30');
    expect(res.totals.debit).toBe(res.totals.credit);
    expect(res.from).toBe('2026-11-01');
  });

  it('partnerBalances gop theo doi tuong, bo dong rong, sap theo ma', async () => {
    const { partnerRepo, service } = setup([['GROUP BY account_code, partner_id', factRows.filter((r) => r.account_code === '131')]]);
    const res = await service.partnerBalances(ORG, '131', '2026-11-01', '2026-11-30');
    expect(res.rows).toEqual([
      expect.objectContaining({ partnerCode: 'KH0001', openingDebit: 0, openingCredit: 50, closingCredit: 50 }),
      expect.objectContaining({ partnerCode: 'KH0002', partnerName: 'An Gia', openingDebit: 300, debit: 100, closingDebit: 400 }),
    ]);
    expect(partnerRepo.find).toHaveBeenCalledTimes(1);
  });

  it('partnerBalances khong tra cuu doi tuong khi chi co dong khong gan doi tuong', async () => {
    const { partnerRepo, service } = setup([['GROUP BY account_code, partner_id', [{ account_code: '334', partner_id: null, opening: '0', debit: '0', credit: '10' }]]]);
    const res = await service.partnerBalances(ORG, '334', '2026-11-01', '2026-11-30');
    expect(res.rows).toEqual([expect.objectContaining({ partnerId: null, partnerCode: null, closingCredit: 10 })]);
    expect(partnerRepo.find).not.toHaveBeenCalled();
  });

  it('balanceSheet kem cot dau nam', async () => {
    const { manager, service } = setup();
    const res = await service.balanceSheet(ORG, '2026-11-30');
    expect(res).toMatchObject({ date: '2026-11-30' });
    expect(res.lines.every((l) => 'previousAmount' in l)).toBe(true);
    expect((manager.query.mock.calls[1] as unknown[])[1]).toEqual([ORG, '2026-01-01', '2025-12-31']);
  });

  it('incomeStatement so voi cung ky nam truoc (29/02 -> 28/02)', async () => {
    const { manager, service } = setup();
    const res = await service.incomeStatement(ORG, '2028-02-01', '2028-02-29');
    expect(res).toMatchObject({ from: '2028-02-01', to: '2028-02-29' });
    expect((manager.query.mock.calls[1] as unknown[])[1]).toEqual([ORG, '2027-02-01', '2027-02-28']);
  });
});
