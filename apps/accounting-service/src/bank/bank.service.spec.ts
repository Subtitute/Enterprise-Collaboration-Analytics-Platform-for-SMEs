import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BankAccount, BankStatementLine } from '../entities/bank.entity';
import { ChartService } from '../chart/chart.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { ORG, USER, QueryRoutes, fakeDataSource, fakeManager, fakeQueryBuilder, fakeRepo, tt133Chart } from '../testing/fakes';
import { BankService } from './bank.service';

// 11/12/2026: kiem thu ngan hang - nhap sao ke, tu dong khop, goi y ung vien, lap bao co/bao no, doi chieu.

const account = { id: 'b-1', organizationId: ORG, name: 'VCB', ledgerAccount: '1121' };
const csv = 'Ngày giao dịch;Số tham chiếu;Nội dung;Ghi nợ;Ghi có\n01/12/2026;FT001;KH A thanh toan;;11.000.000\n02/12/2026;FT002;Tra tien NCC;5.000.000;\n';
const movementRows = [
  { voucher_id: 'v-1', number: 'BC2026-0001', date: '2026-12-02', description: 'Thu KH A', net: '11000000' },
  { voucher_id: 'v-2', number: 'BN2026-0001', date: '2026-12-02', description: 'Trả NCC', net: '-5000000' },
  { voucher_id: 'v-3', number: 'BN2026-0002', date: '2026-12-03', description: 'Trả NCC', net: '-5000000' },
];
const statementLine = (overrides: Record<string, unknown> = {}) => ({ id: 'l-1', bankAccountId: 'b-1', lineDate: '2026-12-01', amount: 11_000_000, description: 'KH A thanh toan', status: 'UNMATCHED', ...overrides });

function setup(routes: QueryRoutes = []) {
  const manager = fakeManager([
    ...routes,
    ['SUM(e.debit - e.credit)', movementRows],
    ['voucher_id IS NOT NULL', []],
  ]);
  const bankRepo = fakeRepo();
  const lineRepo = fakeRepo();
  const ds = fakeDataSource(manager, { BankAccount: bankRepo, BankStatementLine: lineRepo });
  const chartService = { chartIndex: jest.fn(async () => tt133Chart()) };
  const vouchersService = { createSystemVoucher: jest.fn(async () => ({ id: 'v-new' })) };
  const service = new BankService(ds as unknown as DataSource, chartService as unknown as ChartService, vouchersService as unknown as VouchersService);
  const withRows = (line: Record<string, unknown> | null, bank: Record<string, unknown> | null = account) =>
    manager.findOne.mockImplementation(async (entity: unknown) => (entity === BankAccount ? bank : line));
  return { manager, ds, bankRepo, lineRepo, service, vouchersService, withRows };
}

describe('BankService', () => {
  describe('tai khoan ngan hang', () => {
    it('listAccounts sap theo ten', async () => {
      const { bankRepo, service } = setup();
      await service.listAccounts(ORG);
      expect(bankRepo.find).toHaveBeenCalledWith({ where: { organizationId: ORG }, order: { name: 'ASC' } });
    });

    it('createAccount gan voi tai khoan chi tiet 112x', async () => {
      const { bankRepo, service } = setup();
      await service.createAccount(ORG, { name: ' VCB ', bankName: ' Vietcombank ', accountNumber: '0011', ledgerAccount: '1121' } as never);
      expect(bankRepo.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'VCB', bankName: 'Vietcombank', accountNumber: '0011' }));
    });

    it('createAccount tu choi tai khoan tong hop va so tai khoan trung', async () => {
      const { bankRepo, service } = setup();
      await expect(service.createAccount(ORG, { ledgerAccount: '112' } as never)).rejects.toBeInstanceOf(BadRequestException);
      bankRepo.exists.mockResolvedValue(true);
      await expect(service.createAccount(ORG, { ledgerAccount: '1121', accountNumber: '0011' } as never)).rejects.toBeInstanceOf(ConflictException);
    });

    it('updateAccount doi ten, ngan hang, trang thai', async () => {
      const { bankRepo, service, withRows } = setup();
      withRows(null, { ...account });
      await service.updateAccount(ORG, 'b-1', { name: ' ACB ', bankName: ' Á Châu ', isActive: false } as never);
      expect(bankRepo.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'ACB', bankName: 'Á Châu', isActive: false }));
    });

    it('bao khong tim thay tai khoan', async () => {
      const { service } = setup();
      await expect(service.updateAccount(ORG, 'x', {} as never)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('importStatement', () => {
    it('bo qua dong trung va tu dong khop', async () => {
      const { ds, manager, service, withRows } = setup();
      withRows(null);
      const qb = fakeQueryBuilder({ raw: [{ id: 'l-1' }] });
      ds.createQueryBuilder.mockReturnValue(qb);
      manager.find.mockResolvedValue([statementLine()]);
      const res = await service.importStatement(ORG, { bankAccountId: 'b-1', content: csv } as never);
      expect(res).toEqual({ imported: 1, skipped: 1, autoMatched: 1 });
      expect(qb.values).toHaveBeenCalledWith([
        expect.objectContaining({ bankAccountId: 'b-1', amount: 11_000_000, fingerprint: '2026-12-01|11000000|FT001|KH A thanh toan' }),
        expect.objectContaining({ amount: -5_000_000 }),
      ]);
    });

    it('bao loi CSV khong doc duoc', async () => {
      const { service, withRows } = setup();
      withRows(null);
      await expect(service.importStatement(ORG, { bankAccountId: 'b-1', content: 'Noi dung,So tien\nabc,100' } as never)).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('autoMatch', () => {
    it('chi khop khi ca hai ben la ung vien duy nhat', async () => {
      const { manager, service, withRows } = setup();
      withRows(null);
      manager.find.mockResolvedValue([statementLine(), statementLine({ id: 'l-2', lineDate: '2026-12-02', amount: -5_000_000 })]);
      await expect(service.autoMatch(ORG, 'b-1')).resolves.toBe(1);
      expect(manager.update).toHaveBeenCalledTimes(1);
      expect(manager.update).toHaveBeenCalledWith(BankStatementLine, { id: 'l-1' }, { status: 'MATCHED', voucherId: 'v-1' });
    });

    it('khong co dong chua khop', async () => {
      const { service, withRows } = setup();
      withRows(null);
      await expect(service.autoMatch(ORG, 'b-1')).resolves.toBe(0);
    });
  });

  it('listLines kem toi da 5 ung vien cho dong chua khop', async () => {
    const { ds, service, withRows } = setup();
    withRows(null);
    const qb = fakeQueryBuilder({ many: [statementLine({ id: 'l-2', lineDate: '2026-12-02', amount: -5_000_000 }), statementLine({ id: 'l-3', status: 'MATCHED' })] });
    ds.getRepository.mockReturnValue({ createQueryBuilder: () => qb });
    const lines = await service.listLines(ORG, { bankAccountId: 'b-1', status: 'UNMATCHED', from: '2026-12-01', to: '2026-12-31' } as never);
    expect(lines[0].candidates.map((c) => c.voucherId)).toEqual(['v-2', 'v-3']);
    expect(lines[1].candidates).toEqual([]);
    expect(qb.andWhere).toHaveBeenCalledTimes(3);
  });

  it('listLines khong tinh ung vien khi moi dong da xu ly', async () => {
    const { ds, manager, service, withRows } = setup();
    withRows(null);
    ds.getRepository.mockReturnValue({ createQueryBuilder: () => fakeQueryBuilder({ many: [statementLine({ status: 'IGNORED' })] }) });
    await service.listLines(ORG, { bankAccountId: 'b-1' } as never);
    expect(manager.query).not.toHaveBeenCalledWith(expect.stringContaining('SUM(e.debit - e.credit)'), expect.anything());
  });

  describe('match', () => {
    it('khop thu cong voi ung vien hop le', async () => {
      const { manager, service, withRows } = setup();
      withRows(statementLine({ id: 'l-2', lineDate: '2026-12-02', amount: -5_000_000 }));
      await service.match(ORG, 'l-2', 'v-3');
      expect(manager.update).toHaveBeenCalledWith(BankStatementLine, { id: 'l-2' }, { status: 'MATCHED', voucherId: 'v-3' });
    });

    it('tu choi chung tu khong khop, dong da xu ly hoac khong ton tai', async () => {
      const { service, withRows } = setup();
      withRows(statementLine());
      await expect(service.match(ORG, 'l-1', 'v-2')).rejects.toBeInstanceOf(BadRequestException);
      withRows(statementLine({ status: 'MATCHED' }));
      await expect(service.match(ORG, 'l-1', 'v-1')).rejects.toBeInstanceOf(ConflictException);
      withRows(null);
      await expect(service.match(ORG, 'l-1', 'v-1')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('setStatus bo qua dong chua khop va dat lai', async () => {
    const { lineRepo, service, withRows } = setup();
    withRows(statementLine());
    await service.setStatus(ORG, 'l-1', 'IGNORED');
    expect(lineRepo.update).toHaveBeenCalledWith({ id: 'l-1' }, { status: 'IGNORED', voucherId: null });
    withRows(statementLine({ status: 'MATCHED' }));
    await service.setStatus(ORG, 'l-1', 'UNMATCHED');
    await expect(service.setStatus(ORG, 'l-1', 'IGNORED')).rejects.toBeInstanceOf(ConflictException);
  });

  describe('createVoucher', () => {
    it('tien vao lap bao co No 112 / Co doi ung', async () => {
      const { manager, service, vouchersService, withRows } = setup();
      withRows(statementLine());
      await service.createVoucher(ORG, 'l-1', { counterAccount: '131', partnerId: 'p-1', description: '  ' } as never, USER);
      expect(vouchersService.createSystemVoucher).toHaveBeenCalledWith(manager, ORG, expect.objectContaining({
        type: 'BANK_IN',
        description: 'KH A thanh toan',
        source: 'BANK',
        sourceRef: 'l-1',
        lines: [{ debitAccount: '1121', creditAccount: '131', amount: 11_000_000 }],
      }));
      expect(manager.update).toHaveBeenCalledWith(BankStatementLine, { id: 'l-1' }, { status: 'MATCHED', voucherId: 'v-new' });
    });

    it('tien ra lap bao no No doi ung / Co 112', async () => {
      const { manager, service, vouchersService, withRows } = setup();
      withRows(statementLine({ amount: -300, description: '' }));
      await service.createVoucher(ORG, 'l-1', { counterAccount: '6422' } as never, USER);
      expect(vouchersService.createSystemVoucher).toHaveBeenCalledWith(manager, ORG, expect.objectContaining({
        type: 'BANK_OUT',
        description: 'Tiền ra tài khoản',
        lines: [{ debitAccount: '6422', creditAccount: '1121', amount: 300 }],
      }));
    });
  });

  it('summary doi chieu sao ke voi so sach', async () => {
    const { service, withRows } = setup([
      ['AS inflow', [{ inflow: '100', outflow: '40', unmatched: '2' }]],
      ['SUM(debit) AS debit', [{ debit: '90', credit: '40' }]],
    ]);
    withRows(null);
    await expect(service.summary(ORG, 'b-1', '2026-12-01', '2026-12-31')).resolves.toEqual({
      bankAccountId: 'b-1', from: '2026-12-01', to: '2026-12-31', statementIn: 100, statementOut: 40, booksIn: 90, booksOut: 40, difference: 10, unmatched: 2,
    });
  });

  it('summary khi chua co so lieu', async () => {
    const { service, withRows } = setup([['AS inflow', []], ['SUM(debit) AS debit', []]]);
    withRows(null);
    await expect(service.summary(ORG, 'b-1', '2026-12-01', '2026-12-31')).resolves.toMatchObject({ statementIn: 0, booksOut: 0, difference: 0, unmatched: 0 });
  });
});
